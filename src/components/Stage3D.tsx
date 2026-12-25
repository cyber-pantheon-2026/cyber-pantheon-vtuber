import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { BackgroundConfig, CameraConfig, FaceRigState } from '../types';
import { createPhysicsState, stepPhysics } from '../engine/physics';

interface Stage3DProps {
  rigRef: React.MutableRefObject<FaceRigState>;
  physicsBounce: number;
  background: BackgroundConfig;
  camera: CameraConfig;
  onCameraChange?: (next: CameraConfig) => void;
  interactive?: boolean;
}

function createHairGradientTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#7DD3FC'); // airy sky blue at crown
  grad.addColorStop(0.28, '#93B4FD'); // starry blue-lavender
  grad.addColorStop(0.62, '#C4B5FD'); // dreamy lavender
  grad.addColorStop(1.0, '#F9A8D4'); // sakura pink tips
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createEyeTexture(irisColorHex: string, glowHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Sclera
  ctx.fillStyle = '#FFFDFD';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle top shadow on sclera
  const scleraShadow = ctx.createLinearGradient(0, 0, 0, 110);
  scleraShadow.addColorStop(0, 'rgba(130, 120, 165, 0.25)');
  scleraShadow.addColorStop(1, 'rgba(130, 120, 165, 0)');
  ctx.fillStyle = scleraShadow;
  ctx.fillRect(0, 0, 256, 110);

  // Iris outer dark ring
  ctx.beginPath();
  ctx.ellipse(128, 134, 72, 82, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#332238';
  ctx.fill();

  // Main iris gradient
  const irisGrad = ctx.createLinearGradient(128, 56, 128, 214);
  irisGrad.addColorStop(0, '#3D274A');
  irisGrad.addColorStop(0.45, irisColorHex);
  irisGrad.addColorStop(1, glowHex);
  ctx.beginPath();
  ctx.ellipse(128, 134, 65, 75, 0, 0, Math.PI * 2);
  ctx.fillStyle = irisGrad;
  ctx.fill();

  // Pupil
  ctx.beginPath();
  ctx.ellipse(128, 132, 26, 32, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#24162E';
  ctx.fill();

  // Bottom crescent glow
  ctx.beginPath();
  ctx.ellipse(128, 174, 38, 18, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.fill();

  // Main specular highlight
  ctx.beginPath();
  ctx.ellipse(98, 98, 18, 22, -0.25, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  // Secondary starlight dot
  ctx.beginPath();
  ctx.arc(158, 162, 10, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStarMesh(radius: number, depth: number, color: number): THREE.Mesh {
  const shape = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.32;
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008 });
  geo.center();
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.35,
    metalness: 0.5,
    roughness: 0.25,
  });
  return new THREE.Mesh(geo, mat);
}

export const Stage3D: React.FC<Stage3DProps> = ({
  rigRef,
  physicsBounce,
  background,
  camera,
  onCameraChange,
  interactive = true,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const physRef = useRef(createPhysicsState());
  const propsRef = useRef({ physicsBounce, background, camera });
  propsRef.current = { physicsBounce, background, camera };
  const orbitRef = useRef({ yaw: 0, pitch: 0 });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const cam3d = new THREE.PerspectiveCamera(32, Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight), 0.1, 50);
    cam3d.position.set(0, 0.25, 4.3);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.setAttribute('data-testid', 'stage-3d-canvas');
    renderer.domElement.className = 'stage-canvas';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Anime Studio Lighting (soft key + lavender rim + warm fill)
    const hemi = new THREE.HemisphereLight(0xf6f3ff, 0x3b3366, 1.35);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xfff7f2, 1.35);
    keyLight.position.set(2.2, 3.0, 4.0);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0xa78bfa, 0.95);
    rimLight.position.set(-2.6, 2.0, -2.2);
    scene.add(rimLight);

    // Materials
    const hairTex = createHairGradientTexture();
    const skinMat = new THREE.MeshToonMaterial({ color: 0xfdece6 });
    const hairMat = new THREE.MeshToonMaterial({ map: hairTex });
    const innerEarMat = new THREE.MeshToonMaterial({ color: 0xfbcfe8 });
    const navyMat = new THREE.MeshToonMaterial({ color: 0x31346e });
    const whiteMat = new THREE.MeshToonMaterial({ color: 0xf8f9ff });
    const lavenderBowMat = new THREE.MeshToonMaterial({ color: 0xc4b5fd });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf6d38b,
      emissive: 0x7c5a18,
      emissiveIntensity: 0.28,
      metalness: 0.72,
      roughness: 0.22,
    });

    // Root avatar group
    const avatarRoot = new THREE.Group();
    scene.add(avatarRoot);

    // --- BODY (Starry Navy & White Ruffled Outfit) ---
    const bodyGroup = new THREE.Group();
    avatarRoot.add(bodyGroup);

    // Neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.32, 20), skinMat);
    neck.position.set(0, -0.34, 0);
    bodyGroup.add(neck);

    // High navy starry collar with gold trim
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.185, 0.16, 20), navyMat);
    collar.position.set(0, -0.39, 0);
    bodyGroup.add(collar);
    const collarTrim = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.014, 10, 28), goldMat);
    collarTrim.rotation.x = Math.PI / 2;
    collarTrim.position.set(0, -0.32, 0);
    bodyGroup.add(collarTrim);

    // Upper chest / shoulders
    const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 18), skinMat);
    shoulders.scale.set(1.22, 0.72, 0.65);
    shoulders.position.set(0, -0.62, -0.02);
    bodyGroup.add(shoulders);

    // Navy corset bodice
    const bodice = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.56, 24), navyMat);
    bodice.scale.set(1.08, 1, 0.72);
    bodice.position.set(0, -0.84, 0);
    bodyGroup.add(bodice);

    // Chest diamond white cutout + gold star emblem
    const chestStar = createStarMesh(0.11, 0.025, 0xfde68a);
    chestStar.position.set(0, -0.66, 0.22);
    bodyGroup.add(chestStar);

    // Lavender waist ribbon & bow
    const waistBand = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.27, 0.14, 24), lavenderBowMat);
    waistBand.scale.set(1.08, 1, 0.76);
    waistBand.position.set(0, -1.08, 0);
    bodyGroup.add(waistBand);

    const bowLeft = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 12), lavenderBowMat);
    bowLeft.rotation.z = Math.PI / 2 + 0.25;
    bowLeft.position.set(-0.12, -1.08, 0.23);
    bodyGroup.add(bowLeft);
    const bowRight = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 12), lavenderBowMat);
    bowRight.rotation.z = -Math.PI / 2 - 0.25;
    bowRight.position.set(0.12, -1.08, 0.23);
    bodyGroup.add(bowRight);

    // Starry ruffled skirt flare
    const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.68, 0.72, 28, 1, true), navyMat);
    skirt.position.set(0, -1.46, 0);
    bodyGroup.add(skirt);
    const skirtRuffle = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.06, 12, 32), whiteMat);
    skirtRuffle.rotation.x = Math.PI / 2;
    skirtRuffle.position.set(0, -1.78, 0);
    bodyGroup.add(skirtRuffle);

    // Detached white puffed sleeves
    for (const side of [-1, 1]) {
      const sleeve = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.62, 16), whiteMat);
      sleeve.position.set(side * 0.48, -0.96, 0.02);
      sleeve.rotation.z = side * 0.24;
      bodyGroup.add(sleeve);
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.032, 10, 20), navyMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.set(side * 0.54, -1.24, 0.02);
      bodyGroup.add(cuff);
    }

    // Fluffy blue-lavender-pink gradient cat tail
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -1.15, -0.18),
      new THREE.Vector3(0.45, -1.32, -0.32),
      new THREE.Vector3(0.86, -1.15, -0.2),
      new THREE.Vector3(1.02, -0.82, -0.08),
    ]);
    const tailMesh = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 24, 0.085, 12, false), hairMat);
    bodyGroup.add(tailMesh);

    // --- HEAD GROUP ---
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.26, 0);
    avatarRoot.add(headGroup);

    // Anime sculpted head
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.54, 32, 28), skinMat);
    headMesh.scale.set(0.98, 1.02, 0.94);
    headGroup.add(headMesh);

    // --- HETEROCHROMIA EYES (Right = Rose-Pink #FB7299, Left = Amber-Gold #FBBF24) ---
    const rightEyeTex = createEyeTexture('#FB7299', '#FFD1E6'); // viewer's left
    const leftEyeTex = createEyeTexture('#FBBF24', '#FEF08A');  // viewer's right

    const eyeGeo = new THREE.CircleGeometry(0.145, 28);
    const rightEye = new THREE.Mesh(eyeGeo, new THREE.MeshBasicMaterial({ map: rightEyeTex }));
    rightEye.position.set(-0.205, -0.02, 0.495);
    rightEye.rotation.y = -0.18;
    headGroup.add(rightEye);

    const leftEye = new THREE.Mesh(eyeGeo, new THREE.MeshBasicMaterial({ map: leftEyeTex }));
    leftEye.position.set(0.205, -0.02, 0.495);
    leftEye.rotation.y = 0.18;
    headGroup.add(leftEye);

    // Upper eyelashes + animated eyelids
    const lashMat = new THREE.MeshBasicMaterial({ color: 0x3b2838 });
    const lidMat = new THREE.MeshToonMaterial({ color: 0xfdece6 });

    const makeEyelid = (side: -1 | 1) => {
      const grp = new THREE.Group();
      grp.position.set(side * 0.205, 0.115, 0.506);
      grp.rotation.y = side * 0.18;
      const lid = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.28), lidMat);
      lid.position.set(0, -0.14, 0);
      grp.add(lid);
      const lash = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.034, 0.02), lashMat);
      lash.position.set(0, -0.26, 0.008);
      grp.add(lash);
      grp.scale.y = 0.05;
      headGroup.add(grp);
      return grp;
    };
    const rightLid = makeEyelid(-1);
    const leftLid = makeEyelid(1);

    // Cheek blush planes
    const blushMat = new THREE.MeshBasicMaterial({
      color: 0xfb7299,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const blushRight = new THREE.Mesh(new THREE.CircleGeometry(0.088, 20), blushMat);
    blushRight.scale.set(1.25, 0.72, 1);
    blushRight.position.set(-0.27, -0.17, 0.48);
    blushRight.rotation.y = -0.32;
    headGroup.add(blushRight);

    const blushLeft = new THREE.Mesh(new THREE.CircleGeometry(0.088, 20), blushMat);
    blushLeft.scale.set(1.25, 0.72, 1);
    blushLeft.position.set(0.27, -0.17, 0.48);
    blushLeft.rotation.y = 0.32;
    headGroup.add(blushLeft);

    // Natural anime mouth (NO :3 cat mouth!)
    const mouthGroup = new THREE.Group();
    mouthGroup.position.set(0, -0.245, 0.502);
    headGroup.add(mouthGroup);

    const mouthOpenMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.064, 20),
      new THREE.MeshBasicMaterial({ color: 0xa6445d })
    );
    mouthOpenMesh.scale.set(1.0, 0.15, 1);
    mouthGroup.add(mouthOpenMesh);

    // --- HAIR (Long Wavy Blue-Lavender-Pink Gradient + Side Buns + Ahoge) ---
    // Back/top hair cap tilted behind the forehead so eyes & face stay 100% clear
    const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.575, 28, 24, 0, Math.PI * 2, 0, Math.PI * 0.48), hairMat);
    hairCrown.position.set(0, 0.06, -0.07);
    hairCrown.rotation.x = -0.42;
    headGroup.add(hairCrown);

    // Delicate front anime bangs resting strictly above the brow line
    const bangSpecs = [
      { x: -0.34, y: 0.32, z: 0.34, h: 0.34, r: 0.09, rz: 0.22 },
      { x: -0.18, y: 0.38, z: 0.44, h: 0.28, r: 0.085, rz: 0.1 },
      { x: 0.0, y: 0.39, z: 0.47, h: 0.3, r: 0.085, rz: 0 },
      { x: 0.18, y: 0.38, z: 0.44, h: 0.28, r: 0.085, rz: -0.1 },
      { x: 0.34, y: 0.32, z: 0.34, h: 0.34, r: 0.09, rz: -0.22 },
    ];
    for (const b of bangSpecs) {
      const bang = new THREE.Mesh(new THREE.ConeGeometry(b.r, b.h, 10), hairMat);
      bang.rotation.x = Math.PI + 0.12;
      bang.rotation.z = b.rz;
      bang.position.set(b.x, b.y, b.z);
      headGroup.add(bang);
    }

    // Side framing hair locks along cheeks
    for (const side of [-1, 1]) {
      const sideLock = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.72, 10), hairMat);
      sideLock.rotation.x = Math.PI;
      sideLock.rotation.z = side * 0.12;
      sideLock.position.set(side * 0.47, -0.08, 0.24);
      headGroup.add(sideLock);
    }

    // Side hair buns (double buns)
    for (const side of [-1, 1]) {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 16), hairMat);
      bun.position.set(side * 0.56, 0.25, -0.02);
      headGroup.add(bun);
    }

    // Bouncy curved ahoge
    const ahogeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.58, 0.02),
      new THREE.Vector3(-0.08, 0.78, 0.04),
      new THREE.Vector3(0.1, 0.86, 0.02),
      new THREE.Vector3(0.16, 0.72, 0.01),
    ]);
    const ahoge = new THREE.Mesh(new THREE.TubeGeometry(ahogeCurve, 18, 0.032, 8, false), hairMat);
    headGroup.add(ahoge);

    // Fluffy blue-purple cat ears with pink-white inner ears
    const earGroupL = new THREE.Group();
    const earGroupR = new THREE.Group();
    for (const [side, grp] of [[-1, earGroupR], [1, earGroupL]] as const) {
      grp.position.set(side * 0.35, 0.48, 0.02);
      grp.rotation.z = -side * 0.34;
      const outer = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.38, 12), hairMat);
      outer.scale.set(1, 1, 0.55);
      outer.position.y = 0.15;
      grp.add(outer);
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.26, 10), innerEarMat);
      inner.scale.set(1, 1, 0.45);
      inner.position.set(0, 0.13, 0.045);
      grp.add(inner);
      headGroup.add(grp);
    }

    // Gemini Four-Pointed Star Hairclip on her left side (viewer's right)
    const hairClip = createStarMesh(0.17, 0.035, 0xd8d4ff);
    hairClip.position.set(0.46, 0.22, 0.26);
    hairClip.rotation.y = 0.45;
    headGroup.add(hairClip);

    // Long wavy back & side flowing hair group (driven by spring physics)
    const hairBackGroup = new THREE.Group();
    hairBackGroup.position.set(0, 0.18, -0.22);
    headGroup.add(hairBackGroup);

    for (let i = -3; i <= 3; i++) {
      const waveCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(i * 0.16, 0.1, -0.05),
        new THREE.Vector3(i * 0.22, -0.45, -0.18),
        new THREE.Vector3(i * 0.28 + Math.sin(i) * 0.08, -1.05, -0.12),
        new THREE.Vector3(i * 0.32, -1.62, -0.02),
      ]);
      const strand = new THREE.Mesh(new THREE.TubeGeometry(waveCurve, 20, 0.115, 10, false), hairMat);
      hairBackGroup.add(strand);
    }

    // --- FLOATING CHAMPAGNE-GOLD STARRY TIARA CROWN (NOT a plain angel halo!) ---
    const tiaraGroup = new THREE.Group();
    tiaraGroup.position.set(0, 0.92, 0.02);
    headGroup.add(tiaraGroup);

    const tiaraBaseRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.016, 10, 36), goldMat);
    tiaraBaseRing.rotation.x = Math.PI / 2;
    tiaraGroup.add(tiaraBaseRing);

    // 5-peak jeweled tiara arches
    for (let i = 0; i < 5; i++) {
      const angle = ((i - 2) / 5) * Math.PI * 1.1;
      const peakH = i === 2 ? 0.22 : i === 1 || i === 3 ? 0.16 : 0.11;
      const peak = new THREE.Mesh(new THREE.ConeGeometry(0.042, peakH, 6), goldMat);
      peak.position.set(Math.sin(angle) * 0.28, peakH * 0.5, Math.cos(angle) * 0.28);
      tiaraGroup.add(peak);
    }
    const tiaraCenterStar = createStarMesh(0.085, 0.02, 0xfef08a);
    tiaraCenterStar.position.set(0, 0.18, 0.29);
    tiaraGroup.add(tiaraCenterStar);

    // Orbiting 3D star sparkles
    const sparklesGroup = new THREE.Group();
    avatarRoot.add(sparklesGroup);
    const sparkleMeshes = [
      createStarMesh(0.075, 0.015, 0xfde68a),
      createStarMesh(0.06, 0.015, 0x93c5fd),
      createStarMesh(0.065, 0.015, 0xf9a8d4),
      createStarMesh(0.055, 0.015, 0xddd6fe),
    ];
    sparkleMeshes.forEach((m) => sparklesGroup.add(m));

    // Resize observer
    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      cam3d.aspect = w / h;
      cam3d.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Pointer orbit / wheel zoom
    let dragging = false;
    let sx = 0;
    let sy = 0;
    let startYaw = 0;
    let startPitch = 0;

    const onDown = (e: PointerEvent) => {
      if (!interactive) return;
      dragging = true;
      sx = e.clientX;
      sy = e.clientY;
      startYaw = orbitRef.current.yaw;
      startPitch = orbitRef.current.pitch;
      renderer.domElement.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      orbitRef.current.yaw = Math.max(-0.9, Math.min(0.9, startYaw + (e.clientX - sx) * 0.006));
      orbitRef.current.pitch = Math.max(-0.45, Math.min(0.45, startPitch + (e.clientY - sy) * 0.005));
    };
    const onUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };
    const onWheel = (e: WheelEvent) => {
      if (!interactive || !onCameraChange) return;
      e.preventDefault();
      const nextZoom = Math.max(0.55, Math.min(2.4, propsRef.current.camera.zoom - e.deltaY * 0.0012));
      onCameraChange({ ...propsRef.current.camera, zoom: Number(nextZoom.toFixed(2)) });
    };

    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerup', onUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    // Animation loop
    let rafId = 0;
    let lastTime = performance.now();

    const animate = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      const { physicsBounce: bounce, camera: cam } = propsRef.current;
      const rig = rigRef.current;
      const phys = stepPhysics(physRef.current, rig, bounce, dt);

      // Camera framing (keeps entire floating tiara crown + upper body framed cleanly)
      cam3d.position.set(
        -cam.panX * 2.2,
        0.18 + cam.panY * 1.8,
        5.15 / Math.max(0.5, cam.zoom)
      );
      cam3d.lookAt(-cam.panX * 2.2, 0.06 + cam.panY * 1.8, 0);

      // Avatar breathing + orbit
      avatarRoot.position.y = 0.08 + phys.breath * 0.035 * bounce;
      avatarRoot.rotation.y = orbitRef.current.yaw + phys.smoothedYaw * 0.14;
      avatarRoot.rotation.x = orbitRef.current.pitch;

      // Head tracking
      headGroup.rotation.y = phys.smoothedYaw * 0.52;
      headGroup.rotation.x = -phys.smoothedPitch * 0.36;
      headGroup.rotation.z = -phys.smoothedRoll * 0.34;

      // Eye blink + gaze
      const blinkR = Math.min(1, Math.max(rig.eyeBlinkRight, phys.autoBlink));
      const blinkL = Math.min(1, Math.max(rig.eyeBlinkLeft, phys.autoBlink));
      rightLid.scale.y = 0.06 + blinkR * 0.96;
      leftLid.scale.y = 0.06 + blinkL * 0.96;

      rightEye.position.x = -0.205 + rig.eyeLookX * 0.022;
      rightEye.position.y = -0.02 + rig.eyeLookY * 0.018;
      leftEye.position.x = 0.205 + rig.eyeLookX * 0.022;
      leftEye.position.y = -0.02 + rig.eyeLookY * 0.018;

      // Natural anime mouth (NO :3)
      const mOpen = Math.min(1, Math.max(rig.mouthOpen, rig.surprised * 0.72));
      mouthOpenMesh.scale.x = 0.75 + rig.mouthSmile * 0.55 - rig.surprised * 0.22;
      mouthOpenMesh.scale.y = 0.14 + mOpen * 1.05;

      // Blush
      blushMat.opacity = rig.blush * 0.52;

      // Secondary spring physics: hair waves, cat ears, floating tiara, cat tail
      hairBackGroup.rotation.z = phys.hairSwayX * 0.22;
      hairBackGroup.rotation.x = phys.hairBounceY * 0.15;

      earGroupL.rotation.z = -0.34 - phys.earTwitch * 0.22;
      earGroupR.rotation.z = 0.34 + phys.earTwitch * 0.22;

      tiaraGroup.position.y = 0.92 + Math.sin(phys.time * 2.5) * 0.045 * bounce;
      tiaraGroup.rotation.y = Math.sin(phys.time * 0.8) * 0.25;

      tailMesh.rotation.z = Math.sin(phys.time * 2.2) * 0.14 * bounce + phys.hairSwayX * 0.18;

      // Orbiting star sparkles
      sparkleMeshes.forEach((m, i) => {
        const a = phys.time * (0.75 + i * 0.15) + i * 1.6;
        const radius = 0.95 + (i % 2) * 0.22;
        m.position.set(Math.cos(a) * radius, 0.55 + Math.sin(a * 1.3) * 0.38, Math.sin(a) * 0.45);
        m.rotation.z = phys.time * 1.2;
        const s = (0.55 + rig.sparkle * 0.75) * (0.75 + 0.25 * Math.sin(phys.time * 3 + i));
        m.scale.setScalar(s);
      });

      renderer.render(scene, cam3d);
      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerup', onUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      hairTex.dispose();
      rightEyeTex.dispose();
      leftEyeTex.dispose();
      renderer.dispose();
    };
  }, [rigRef, interactive, onCameraChange]);

  const bgStyle: React.CSSProperties =
    background.mode === 'green'
      ? { background: '#00FF00' }
      : background.mode === 'magenta'
      ? { background: '#FF00FF' }
      : background.mode === 'solid'
      ? { background: background.solidColor }
      : background.mode === 'image' && background.imageDataUrl
      ? {
          backgroundImage: `url(${background.imageDataUrl})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }
      : { background: 'transparent' };

  return <div ref={containerRef} className="stage-3d-wrap" style={bgStyle} />;
};
