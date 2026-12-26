import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BackgroundConfig, CameraConfig, FaceRigState } from '../types';
import { createPhysicsState, stepPhysics } from '../engine/physics';

interface Stage3DProps {
  rigRef: React.MutableRefObject<FaceRigState>;
  physicsBounce: number;
  background: BackgroundConfig;
  camera: CameraConfig;
  modelUrl?: string;
  onCameraChange?: (next: CameraConfig) => void;
  interactive?: boolean;
}

interface BoneRest {
  bone: THREE.Object3D;
  rot: THREE.Euler;
  pos: THREE.Vector3;
}

function createSafeRenderer(): THREE.WebGLRenderer | null {
  try {
    return new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
  } catch {
    try {
      const canvas = document.createElement('canvas');
      const gl =
        canvas.getContext('webgl2', { alpha: true, antialias: true, preserveDrawingBuffer: true }) ||
        canvas.getContext('webgl', { alpha: true, antialias: true, preserveDrawingBuffer: true });
      if (!gl) return null;
      return new THREE.WebGLRenderer({ canvas, context: gl as WebGLRenderingContext, alpha: true });
    } catch {
      return null;
    }
  }
}

export const Stage3D: React.FC<Stage3DProps> = ({
  rigRef,
  physicsBounce,
  background,
  camera,
  modelUrl = './assets/models/gemini_vtuber.glb',
  onCameraChange,
  interactive = true,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const physRef = useRef(createPhysicsState());
  const propsRef = useRef({ physicsBounce, background, camera });
  propsRef.current = { physicsBounce, background, camera };
  const orbitRef = useRef({ yaw: 0, pitch: 0 });
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const renderer = createSafeRenderer();
    if (!renderer) {
      setLoadState('error');
      return;
    }

    let disposed = false;
    const scene = new THREE.Scene();
    const cam3d = new THREE.PerspectiveCamera(
      28,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.05,
      60
    );

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.domElement.setAttribute('data-testid', 'stage-3d-canvas');
    renderer.domElement.className = 'stage-canvas';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Bright, soft Japanese anime / MToon studio lighting (zero dark face shadows)
    const hemi = new THREE.HemisphereLight(0xffffff, 0x8b7eb8, 1.55);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffaf4, 1.35);
    keyLight.position.set(1.6, 2.4, 4.2);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xf0f4ff, 0.78);
    fillLight.position.set(-2.2, 1.5, 3.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xd8b4fe, 0.72);
    rimLight.position.set(-1.6, 2.4, -2.8);
    scene.add(rimLight);

    const modelPivot = new THREE.Group();
    scene.add(modelPivot);

    // Bound rig handles discovered on GLB load
    let faceMeshes: THREE.Mesh[] = [];
    const bones: Record<string, BoneRest | null> = {
      head: null,
      neck: null,
      chest: null,
      eyeL: null,
      eyeR: null,
      earL: null,
      earR: null,
      tiara: null,
      tail1: null,
      tail2: null,
      tail3: null,
      tail4: null,
    };
    const hairBones: BoneRest[] = [];

    // Framing parameters auto-calibrated from GLB bounding box
    const frameRef = {
      targetY: 1.22,
      baseDist: 1.75,
    };

    const loader = new GLTFLoader();
    setLoadState('loading');
    loader.load(
      modelUrl,
      (gltf) => {
        if (disposed) return;
        const root = gltf.scene;
        modelPivot.add(root);

        // VRM / MMD models face -Z by default -> rotate 180deg to face the camera (+Z)
        root.rotation.y = Math.PI;

        // Inspect bounding box & center horizontally on X/Z, feet at Y=0
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        root.position.x -= center.x;
        root.position.z -= center.z;
        root.position.y -= box.min.y;

        // Frame upper-body + head + floating tiara with generous headroom
        const h = Math.max(0.5, size.y);
        frameRef.targetY = h * 0.74;
        frameRef.baseDist = h * 1.18;

        // Bind Face morph targets + skeleton bones
        root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.frustumCulled = false;
            if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
              faceMeshes.push(mesh);
            }
            // Ensure anime materials stay bright and crisp without harsh specular blowout
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            mats.forEach((m) => {
              if (m && 'roughness' in m && typeof (m as THREE.MeshStandardMaterial).roughness === 'number') {
                const std = m as THREE.MeshStandardMaterial;
                std.roughness = Math.max(std.roughness, 0.55);
                std.metalness = Math.min(std.metalness, 0.35);
              }
            });
          }

          const name = obj.name || '';
          const save = (): BoneRest => ({
            bone: obj,
            rot: obj.rotation.clone(),
            pos: obj.position.clone(),
          });

          if (name === 'J_Bip_C_Head' || (!bones.head && /^(mixamorig:)?head$/i.test(name))) bones.head = save();
          else if (name === 'J_Bip_C_Neck' || (!bones.neck && /^(mixamorig:)?neck$/i.test(name))) bones.neck = save();
          else if (
            name === 'J_Bip_C_UpperChest' ||
            (!bones.chest && (name === 'J_Bip_C_Chest' || /^(mixamorig:)?(upperchest|chest|spine2)$/i.test(name)))
          )
            bones.chest = save();
          else if (name === 'J_Adj_L_FaceEye' || (!bones.eyeL && /left.?eye$/i.test(name))) bones.eyeL = save();
          else if (name === 'J_Adj_R_FaceEye' || (!bones.eyeR && /right.?eye$/i.test(name))) bones.eyeR = save();
          else if (name === 'Gem_CatEar_L') bones.earL = save();
          else if (name === 'Gem_CatEar_R') bones.earR = save();
          else if (name === 'Gem_Tiara') bones.tiara = save();
          else if (name === 'Gem_Tail_01') bones.tail1 = save();
          else if (name === 'Gem_Tail_02') bones.tail2 = save();
          else if (name === 'Gem_Tail_03') bones.tail3 = save();
          else if (name === 'Gem_Tail_04') bones.tail4 = save();
          else if (name === 'J_Bip_L_UpperArm' || /^(mixamorig:)?left.?upper.?arm$/i.test(name)) {
            obj.rotation.z += 1.15;
            obj.rotation.x += 0.06;
          } else if (name === 'J_Bip_R_UpperArm' || /^(mixamorig:)?right.?upper.?arm$/i.test(name)) {
            obj.rotation.z -= 1.15;
            obj.rotation.x += 0.06;
          } else if (name === 'J_Bip_L_LowerArm' || /^(mixamorig:)?left.?lower.?arm$/i.test(name)) {
            obj.rotation.z += 0.12;
            obj.rotation.y += 0.1;
          } else if (name === 'J_Bip_R_LowerArm' || /^(mixamorig:)?right.?lower.?arm$/i.test(name)) {
            obj.rotation.z -= 0.12;
            obj.rotation.y -= 0.1;
          } else if (/Hair/i.test(name) && (obj as THREE.Bone).isBone) {
            hairBones.push(save());
          }
        });

        setLoadState('ready');
      },
      undefined,
      () => {
        if (!disposed) setLoadState('error');
      }
    );

    const MORPH_ALIASES: Record<string, string[]> = {
      blink_L: ['blink_L', 'Fcl_EYE_Close_L', 'Blink_L', 'eyeBlinkLeft', 'blinkLeft'],
      blink_R: ['blink_R', 'Fcl_EYE_Close_R', 'Blink_R', 'eyeBlinkRight', 'blinkRight'],
      mouth_a: ['mouth_a', 'Fcl_MTH_A', 'A', 'aa', 'jawOpen'],
      mouth_i: ['mouth_i', 'Fcl_MTH_I', 'I', 'ih'],
      mouth_u: ['mouth_u', 'Fcl_MTH_U', 'U', 'ou'],
      mouth_e: ['mouth_e', 'Fcl_MTH_E', 'E', 'ee'],
      mouth_o: ['mouth_o', 'Fcl_MTH_O', 'O', 'oh'],
      smile: ['smile', 'Fcl_ALL_Joy', 'Joy', 'happy', 'Fcl_MTH_Fun'],
      surprised: ['surprised', 'Fcl_ALL_Surprised', 'Surprised'],
      angry: ['angry', 'Fcl_ALL_Angry', 'Angry'],
      brow_up: ['brow_up', 'Fcl_BRW_Surprised', 'browInnerUp'],
      brow_down: ['brow_down', 'Fcl_BRW_Angry', 'browDownLeft'],
    };

    const setMorph = (key: string, value: number) => {
      const clamped = Math.max(0, Math.min(1, value));
      const names = MORPH_ALIASES[key] || [key];
      for (const mesh of faceMeshes) {
        if (!mesh.morphTargetDictionary || !mesh.morphTargetInfluences) continue;
        for (const alias of names) {
          const idx = mesh.morphTargetDictionary[alias];
          if (idx !== undefined) {
            mesh.morphTargetInfluences[idx] = clamped;
            break;
          }
        }
      }
    };

    // Resize observer
    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      cam3d.aspect = w / h;
      cam3d.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Smooth pointer drag: Left Drag = Orbit, Shift+Left Drag (or Middle/Right Drag) = Pan, Wheel = Zoom
    let dragMode: 'none' | 'orbit' | 'pan' = 'none';
    let sx = 0;
    let sy = 0;
    let startYaw = 0;
    let startPitch = 0;
    let startPanX = 0;
    let startPanY = 0;

    const onDown = (e: PointerEvent) => {
      if (!interactive) return;
      const isPan = (e.button === 0 && e.shiftKey) || e.button === 1 || e.button === 2;
      dragMode = isPan ? 'pan' : 'orbit';
      sx = e.clientX;
      sy = e.clientY;
      startYaw = orbitRef.current.yaw;
      startPitch = orbitRef.current.pitch;
      startPanX = propsRef.current.camera.panX;
      startPanY = propsRef.current.camera.panY;
      renderer.domElement.style.cursor = isPan ? 'grabbing' : 'move';
      renderer.domElement.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (dragMode === 'none') return;
      if (dragMode === 'pan' && onCameraChange) {
        const dx = (e.clientX - sx) / Math.max(1, renderer.domElement.clientWidth);
        const dy = (e.clientY - sy) / Math.max(1, renderer.domElement.clientHeight);
        onCameraChange({
          ...propsRef.current.camera,
          panX: Number(Math.max(-1, Math.min(1, startPanX + dx)).toFixed(3)),
          panY: Number(Math.max(-1, Math.min(1, startPanY + dy)).toFixed(3)),
        });
      } else if (dragMode === 'orbit') {
        orbitRef.current.yaw = Math.max(-1.4, Math.min(1.4, startYaw + (e.clientX - sx) * 0.006));
        orbitRef.current.pitch = Math.max(-0.45, Math.min(0.45, startPitch + (e.clientY - sy) * 0.005));
      }
    };
    const onUp = (e: PointerEvent) => {
      if (dragMode === 'none') return;
      dragMode = 'none';
      renderer.domElement.style.cursor = '';
      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };
    const onContextMenu = (e: MouseEvent) => {
      if (interactive) e.preventDefault();
    };
    const onWheel = (e: WheelEvent) => {
      if (!interactive || !onCameraChange) return;
      e.preventDefault();
      const nextZoom = Math.max(0.35, Math.min(2.4, propsRef.current.camera.zoom - e.deltaY * 0.0012));
      onCameraChange({ ...propsRef.current.camera, zoom: Number(nextZoom.toFixed(2)) });
    };

    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerup', onUp);
    renderer.domElement.addEventListener('pointercancel', onUp);
    renderer.domElement.addEventListener('contextmenu', onContextMenu);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    // Animation loop driving real 169-bone rig + 12 Face Morph Targets
    let rafId = 0;
    let lastTime = performance.now();

    const animate = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const { physicsBounce: bounce, camera: cam } = propsRef.current;
      const rig = rigRef.current;
      const phys = stepPhysics(physRef.current, rig, bounce, dt);
      const t = phys.time;

      // Camera framing (panX/panY move character naturally in screen space)
      const dist = frameRef.baseDist / Math.max(0.35, cam.zoom);
      const lookX = -cam.panX * 1.1;
      const lookY = frameRef.targetY + cam.panY * 1.1;
      cam3d.position.set(lookX, lookY + 0.04, dist);
      cam3d.lookAt(lookX, lookY, 0);

      // Orbit + subtle breathing lift
      modelPivot.rotation.y = orbitRef.current.yaw;
      modelPivot.rotation.x = orbitRef.current.pitch;
      modelPivot.position.y = phys.breath * 0.008 * bounce;

      // Head, neck & chest tracking
      if (bones.chest) {
        bones.chest.bone.rotation.y = bones.chest.rot.y + phys.smoothedYaw * 0.14;
        bones.chest.bone.rotation.x = bones.chest.rot.x + phys.breath * 0.025 * bounce;
        bones.chest.bone.rotation.z = bones.chest.rot.z - phys.smoothedRoll * 0.06;
      }
      if (bones.neck) {
        bones.neck.bone.rotation.y = bones.neck.rot.y + phys.smoothedYaw * 0.22;
        bones.neck.bone.rotation.x = bones.neck.rot.x - phys.smoothedPitch * 0.16;
        bones.neck.bone.rotation.z = bones.neck.rot.z - phys.smoothedRoll * 0.14;
      }
      if (bones.head) {
        bones.head.bone.rotation.y = bones.head.rot.y + phys.smoothedYaw * 0.34;
        bones.head.bone.rotation.x = bones.head.rot.x - phys.smoothedPitch * 0.24;
        bones.head.bone.rotation.z = bones.head.rot.z - phys.smoothedRoll * 0.22;
      }

      // Eye bone gaze tracking
      if (bones.eyeL) {
        bones.eyeL.bone.rotation.y = bones.eyeL.rot.y + rig.eyeLookX * 0.18;
        bones.eyeL.bone.rotation.x = bones.eyeL.rot.x - rig.eyeLookY * 0.14;
      }
      if (bones.eyeR) {
        bones.eyeR.bone.rotation.y = bones.eyeR.rot.y + rig.eyeLookX * 0.18;
        bones.eyeR.bone.rotation.x = bones.eyeR.rot.x - rig.eyeLookY * 0.14;
      }

      // 12 Real Face Morph Targets (Face.baked)
      const blinkL = Math.min(1, Math.max(rig.eyeBlinkLeft, phys.autoBlink));
      const blinkR = Math.min(1, Math.max(rig.eyeBlinkRight, phys.autoBlink));
      const mOpen = Math.min(1, Math.max(rig.mouthOpen, rig.surprised * 0.72));

      setMorph('blink_L', blinkL);
      setMorph('blink_R', blinkR);
      setMorph('mouth_a', mOpen * (1 - rig.surprised * 0.45));
      setMorph('mouth_o', rig.surprised * 0.75 + mOpen * 0.25);
      setMorph('mouth_i', rig.mouthSmile * 0.35 * (1 - mOpen * 0.5));
      setMorph('mouth_u', 0);
      setMorph('mouth_e', mOpen * rig.mouthSmile * 0.3);
      setMorph('smile', rig.mouthSmile);
      setMorph('surprised', rig.surprised);
      setMorph('angry', 0);
      setMorph('brow_up', Math.max(rig.surprised * 0.85, rig.mouthSmile * 0.25));
      setMorph('brow_down', 0);

      // Cat ears spring twitch
      if (bones.earL) {
        bones.earL.bone.rotation.z = bones.earL.rot.z - phys.earTwitch * 0.2 * bounce - Math.sin(t * 1.9) * 0.03 * bounce;
      }
      if (bones.earR) {
        bones.earR.bone.rotation.z = bones.earR.rot.z + phys.earTwitch * 0.18 * bounce + Math.sin(t * 1.9 + 0.6) * 0.03 * bounce;
      }

      // Floating champagne-gold starry tiara levitation
      if (bones.tiara) {
        bones.tiara.bone.position.y = bones.tiara.pos.y + Math.sin(t * 2.4) * 0.018 * bounce;
        bones.tiara.bone.rotation.y = bones.tiara.rot.y + Math.sin(t * 0.9) * 0.16;
      }

      // 4-segment articulated cat tail wave
      const tailChain = [bones.tail1, bones.tail2, bones.tail3, bones.tail4];
      tailChain.forEach((tb, idx) => {
        if (!tb) return;
        const phase = t * 2.3 - idx * 0.55;
        tb.bone.rotation.y = tb.rot.y + Math.sin(phase) * (0.12 + idx * 0.04) * bounce - phys.smoothedYaw * 0.12;
        tb.bone.rotation.x = tb.rot.x + Math.cos(phase * 0.7) * 0.05 * bounce;
      });

      // Flowing hair secondary physics
      hairBones.forEach((hb, idx) => {
        const wave = Math.sin(t * 2.1 + idx * 0.45) * 0.03 * bounce;
        hb.bone.rotation.z = hb.rot.z + phys.hairSwayX * 0.14 + wave;
        hb.bone.rotation.x = hb.rot.x + phys.hairBounceY * 0.08;
      });

      renderer.render(scene, cam3d);
      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerup', onUp);
      renderer.domElement.removeEventListener('pointercancel', onUp);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.dispose();
    };
  }, [rigRef, interactive, onCameraChange, modelUrl]);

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

  return (
    <div className="stage-3d-wrap" style={bgStyle}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      {loadState === 'loading' && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'grid',
            placeItems: 'center',
            pointerEvents: 'none',
            color: '#e2e8f0',
            fontSize: '0.9rem',
            letterSpacing: '0.06em',
          }}
        >
          Loading 3D Model...
        </div>
      )}
    </div>
  );
};
