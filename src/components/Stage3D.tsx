import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRM, VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import {
  BackgroundConfig,
  CameraConfig,
  DebugConfig,
  DEFAULT_DEBUG,
  DEFAULT_EXTRAS,
  FaceRigState,
  StudioExtrasConfig,
} from '../types';
import { createPhysicsState, stepPhysics } from '../engine/physics';
import { applyVrmFullBodyPose } from '../engine/vrmMocapSolver';

const VRM_ASSET_VER = '7.1';
const DEFAULT_VRM_URL = `./assets/models/gemini_vtuber.vrm?v=${VRM_ASSET_VER}`;
const DEFAULT_GLB_URL = `./assets/models/gemini_vtuber.glb?v=${VRM_ASSET_VER}`;

interface Stage3DProps {
  rigRef: React.MutableRefObject<FaceRigState>;
  physicsBounce: number;
  background: BackgroundConfig;
  camera: CameraConfig;
  debug?: DebugConfig;
  extras?: StudioExtrasConfig;
  modelUrl?: string | null;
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

function createFourPointStarTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    // Soft bloom halo around the star (alpha-safe additive glow compatible with OBS transparency)
    const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 56);
    glow.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
    glow.addColorStop(0.28, 'rgba(255, 248, 220, 0.55)');
    glow.addColorStop(0.65, 'rgba(255, 230, 180, 0.14)');
    glow.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size, size);

    // Crisp 4-point Gemini star core
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? 44 : 10;
      const angle = (i * Math.PI) / 4 - Math.PI / 2;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface TiaraStarParticle {
  sprite: THREE.Sprite;
  baseAngle: number;
  orbitSpeed: number;
  radius: number;
  yOffset: number;
  bobSpeed: number;
  bobAmp: number;
  baseScale: number;
  twinklePhase: number;
}

export const Stage3D: React.FC<Stage3DProps> = ({
  rigRef,
  physicsBounce,
  background,
  camera,
  debug = DEFAULT_DEBUG,
  extras = DEFAULT_EXTRAS,
  modelUrl,
  onCameraChange,
  interactive = true,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const physRef = useRef(createPhysicsState());
  const propsRef = useRef({ physicsBounce, background, camera, debug, extras });
  propsRef.current = { physicsBounce, background, camera, debug, extras };
  const orbitRef = useRef({ yaw: camera.orbitYaw ?? 0, pitch: camera.orbitPitch ?? 0 });
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [activeFormat, setActiveFormat] = useState<'vrm' | 'glb' | 'none'>('none');
  const [meshStats, setMeshStats] = useState<{ meshes: number; tris: number; mats: number; textures: number } | null>(null);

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

    // miHoYo-inspired bright anime color pipeline: ACESFilmicToneMapping with calibrated exposure
    // preserves vibrant pastel MToon skin while keeping OBS alpha:true transparency 100% intact
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.domElement.setAttribute('data-testid', 'stage-3d-canvas');
    renderer.domElement.className = 'stage-canvas';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // miHoYo-style soft anime studio lighting (warm frontal beauty key + sky/rose hemi + lavender rim)
    const ambient = new THREE.AmbientLight(0xfffaff, 0.52);
    scene.add(ambient);

    const hemi = new THREE.HemisphereLight(0xffffff, 0xfce7f3, 0.82);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff9f5, 1.18);
    keyLight.position.set(0.35, 0.45, 4.5);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xfdf2f8, 0.35);
    fillLight.position.set(-2.2, 0.6, 2.8);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xc4b5fd, 0.68);
    rimLight.position.set(-0.6, 2.2, -3.5);
    scene.add(rimLight);

    const modelPivot = new THREE.Group();
    scene.add(modelPivot);

    // Floating 4-point champagne-gold & pastel-starlight stardust VFX orbiting the tiara
    const starTex = createFourPointStarTexture();
    const tiaraSparkleGroup = new THREE.Group();
    modelPivot.add(tiaraSparkleGroup);
    const sparkleColors = [0xfde68a, 0xfffbeb, 0xf9a8d4, 0x93c5fd, 0xd8b4fe];
    const tiaraParticles: TiaraStarParticle[] = [];
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.SpriteMaterial({
        map: starTex,
        color: sparkleColors[i % sparkleColors.length],
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      tiaraSparkleGroup.add(sprite);
      tiaraParticles.push({
        sprite,
        baseAngle: (i / 16) * Math.PI * 2,
        orbitSpeed: 0.28 + (i % 4) * 0.09,
        radius: 0.13 + (i % 5) * 0.032,
        yOffset: -0.02 + ((i * 7) % 10) * 0.015,
        bobSpeed: 1.5 + (i % 5) * 0.35,
        bobAmp: 0.012 + (i % 3) * 0.006,
        baseScale: 0.024 + (i % 4) * 0.009,
        twinklePhase: i * 1.37,
      });
    }
    const tiaraWorldPos = new THREE.Vector3(0, 1.58, 0);

    // Active VRM instance (null when falling back to plain GLB)
    let activeVrm: VRM | null = null;
    let loadedRoot: THREE.Object3D | null = null;
    let springControlledObjects = new Set<THREE.Object3D>();

    // Fallback GLB rig handles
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

    // Framing parameters auto-calibrated from bounding box (1:1 synced with Stage2D Full-Body default)
    const frameRef = {
      height: 1.63,
      targetY: 0.85,
      baseDist: 3.5,
    };

    // Debug state handles for 3D Wireframe, SkeletonHelper, and Material Shading override
    let skeletonHelper: THREE.SkeletonHelper | null = null;
    const originalMaterials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
    const normalDebugMat = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
    const unlitDebugCache = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
    let lastShadingKey = '';

    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));

    const bindLoadedGltf = (gltf: GLTF) => {
      if (disposed) return;

      const vrm = (gltf.userData?.vrm as VRM | undefined) ?? null;
      activeVrm = vrm;
      const root = vrm ? vrm.scene : gltf.scene;
      loadedRoot = root;

      if (vrm) {
        // VRMUtils.rotateVRM0 aligns VRM 0.x (-Z forward) to +Z forward; VRM 1.0 is already +Z forward
        VRMUtils.rotateVRM0(vrm);

        // Relax T-pose into natural anime A-pose via VRM normalized humanoid bones
        const leftUpperArm = vrm.humanoid?.getNormalizedBoneNode('leftUpperArm');
        const rightUpperArm = vrm.humanoid?.getNormalizedBoneNode('rightUpperArm');
        const leftLowerArm = vrm.humanoid?.getNormalizedBoneNode('leftLowerArm');
        const rightLowerArm = vrm.humanoid?.getNormalizedBoneNode('rightLowerArm');
        if (leftUpperArm) {
          leftUpperArm.rotation.z = -1.12;
          leftUpperArm.rotation.x = 0.05;
        }
        if (rightUpperArm) {
          rightUpperArm.rotation.z = 1.12;
          rightUpperArm.rotation.x = 0.05;
        }
        if (leftLowerArm) {
          leftLowerArm.rotation.z = -0.12;
          leftLowerArm.rotation.y = 0.1;
        }
        if (rightLowerArm) {
          rightLowerArm.rotation.z = 0.12;
          rightLowerArm.rotation.y = -0.1;
        }

        // Track SpringBone-managed nodes so manual fallback anims don't fight SpringBone physics
        springControlledObjects = new Set<THREE.Object3D>();
        if (vrm.springBoneManager) {
          vrm.springBoneManager.joints.forEach((joint) => {
            if (joint.bone) springControlledObjects.add(joint.bone);
          });
        }

        // Apply initial normalized pose before measuring bounds
        vrm.update(0);
      } else {
        // Pure GLB / MMD models face -Z by default -> rotate 180deg to face camera (+Z)
        root.rotation.y = Math.PI;
      }

      modelPivot.add(root);

      // Center horizontally on X/Z, place feet at Y=0
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      root.position.x -= center.x;
      root.position.z -= center.z;
      root.position.y -= box.min.y;

      // Frame FULL BODY at zoom=1.0, panY=0 so 2D <-> 3D Full Body & Upper Body presets match 1:1!
      const h = Math.max(0.5, size.y);
      frameRef.height = h;
      frameRef.targetY = h * 0.52;
      frameRef.baseDist = h * 2.15;

      // Collect mesh stats & cache original materials for Debug Inspector shading/wireframe switching
      let meshCount = 0;
      let triCount = 0;
      const matSet = new Set<THREE.Material>();
      const texSet = new Set<THREE.Texture>();

      // Traverse scene for frustum culling, fallback GLB MToon-like brighten, and custom bones
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.frustumCulled = false;
          meshCount += 1;
          const geom = mesh.geometry;
          if (geom) {
            triCount += geom.index ? geom.index.count / 3 : (geom.attributes.position?.count || 0) / 3;
          }
          originalMaterials.set(mesh, mesh.material);
          const allMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          allMats.forEach((m) => {
            if (!m) return;
            matSet.add(m);
            const anyM = m as unknown as Record<string, unknown>;
            if (anyM.map instanceof THREE.Texture) texSet.add(anyM.map);
            if (anyM.normalMap instanceof THREE.Texture) texSet.add(anyM.normalMap);
            if (anyM.emissiveMap instanceof THREE.Texture) texSet.add(anyM.emissiveMap);
          });

          if (!vrm) {
            if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
              faceMeshes.push(mesh);
            }
            // Bright MToon-like pastel finish for pure GLB fallback under NoToneMapping
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            mats.forEach((m) => {
              if (m && (m as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
                const std = m as THREE.MeshStandardMaterial;
                std.roughness = Math.max(std.roughness, 0.85);
                std.metalness = Math.min(std.metalness, 0.08);
                if (std.map && !std.emissiveMap) {
                  std.emissiveMap = std.map;
                  std.emissive = new THREE.Color(0xffffff);
                  std.emissiveIntensity = 0.22;
                }
                std.needsUpdate = true;
              }
            });
          }
        }

        const name = obj.name || '';
        const save = (): BoneRest => ({
          bone: obj,
          rot: obj.rotation.clone(),
          pos: obj.position.clone(),
        });

        // Custom Gemini accessory bones (tiara levitation: supports both v5 Gem_Tiara & v6 VRoid Gem_TiaraCrown)
        if (name === 'Gem_Tiara' || name === 'Gem_TiaraCrown') bones.tiara = save();
        else if (name === 'Gem_CatEar_L' && !springControlledObjects.has(obj)) bones.earL = save();
        else if (name === 'Gem_CatEar_R' && !springControlledObjects.has(obj)) bones.earR = save();
        else if (name === 'Gem_Tail_01' && !springControlledObjects.has(obj)) bones.tail1 = save();
        else if (name === 'Gem_Tail_02' && !springControlledObjects.has(obj)) bones.tail2 = save();
        else if (name === 'Gem_Tail_03' && !springControlledObjects.has(obj)) bones.tail3 = save();
        else if (name === 'Gem_Tail_04' && !springControlledObjects.has(obj)) bones.tail4 = save();

        if (!vrm) {
          if (name === 'J_Bip_C_Head' || (!bones.head && /^(mixamorig:)?head$/i.test(name))) bones.head = save();
          else if (name === 'J_Bip_C_Neck' || (!bones.neck && /^(mixamorig:)?neck$/i.test(name))) bones.neck = save();
          else if (
            name === 'J_Bip_C_UpperChest' ||
            (!bones.chest && (name === 'J_Bip_C_Chest' || /^(mixamorig:)?(upperchest|chest|spine2)$/i.test(name)))
          )
            bones.chest = save();
          else if (name === 'J_Adj_L_FaceEye' || (!bones.eyeL && /left.?eye$/i.test(name))) bones.eyeL = save();
          else if (name === 'J_Adj_R_FaceEye' || (!bones.eyeR && /right.?eye$/i.test(name))) bones.eyeR = save();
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
        }
      });

      // Build SkeletonHelper for Debug Rigging overlay
      try {
        skeletonHelper = new THREE.SkeletonHelper(root);
        skeletonHelper.visible = false;
        const skelMat = skeletonHelper.material as THREE.LineBasicMaterial;
        if (skelMat) {
          skelMat.depthTest = false;
          skelMat.transparent = true;
          skelMat.opacity = 0.92;
        }
        skeletonHelper.renderOrder = 999;
        modelPivot.add(skeletonHelper);
      } catch {
        skeletonHelper = null;
      }

      setMeshStats({
        meshes: meshCount,
        tris: Math.round(triCount),
        mats: matSet.size,
        textures: texSet.size,
      });
      setActiveFormat(vrm ? 'vrm' : 'glb');
      setLoadState('ready');
    };

    const loadModelWithFallback = () => {
      setLoadState('loading');
      setActiveFormat('none');

      if (modelUrl) {
        loader.load(
          modelUrl,
          bindLoadedGltf,
          undefined,
          () => {
            if (!disposed) setLoadState('error');
          }
        );
        return;
      }

      // Default priority: try gemini_vtuber.vrm first, smoothly fall back to gemini_vtuber.glb
      loader.load(
        DEFAULT_VRM_URL,
        bindLoadedGltf,
        undefined,
        () => {
          if (disposed) return;
          loader.load(
            DEFAULT_GLB_URL,
            bindLoadedGltf,
            undefined,
            () => {
              if (!disposed) setLoadState('error');
            }
          );
        }
      );
    };

    loadModelWithFallback();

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

    const setVrmExpr = (vrm: VRM, name: string, value: number) => {
      const em = vrm.expressionManager;
      if (!em) return;
      em.setValue(name, Math.max(0, Math.min(1, value)));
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
      startYaw = propsRef.current.camera.orbitYaw ?? orbitRef.current.yaw;
      startPitch = propsRef.current.camera.orbitPitch ?? orbitRef.current.pitch;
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
        const nextYaw = Number(Math.max(-1.4, Math.min(1.4, startYaw + (e.clientX - sx) * 0.006)).toFixed(3));
        const nextPitch = Number(Math.max(-0.45, Math.min(0.45, startPitch + (e.clientY - sy) * 0.005)).toFixed(3));
        orbitRef.current.yaw = nextYaw;
        orbitRef.current.pitch = nextPitch;
        if (onCameraChange) {
          onCameraChange({
            ...propsRef.current.camera,
            orbitYaw: nextYaw,
            orbitPitch: nextPitch,
          });
        }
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

    let rafId = 0;
    let lastTime = performance.now();

    const animate = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const { physicsBounce: bounce, camera: cam, debug: dbg, extras: ext } = propsRef.current;
      const rig = rigRef.current;
      const phys = stepPhysics(physRef.current, rig, bounce, dt);
      const t = phys.time;

      // Sync Debug Inspector overlays (SkeletonHelper, Shading Mode, Wireframe)
      if (skeletonHelper) {
        skeletonHelper.visible = Boolean(dbg.showRigging);
      }
      const wireActive = Boolean(dbg.showWireframe || dbg.shadingMode === 'wireframe');
      const shadingKey = `${dbg.shadingMode}|${wireActive ? 1 : 0}`;
      if (loadedRoot && shadingKey !== lastShadingKey) {
        lastShadingKey = shadingKey;
        originalMaterials.forEach((origMat, mesh) => {
          if (dbg.shadingMode === 'normal') {
            normalDebugMat.wireframe = wireActive;
            mesh.material = normalDebugMat;
          } else if (dbg.shadingMode === 'unlit') {
            let unlit = unlitDebugCache.get(mesh);
            if (!unlit) {
              const makeBasic = (m: THREE.Material) => {
                const anyM = m as unknown as { map?: THREE.Texture; color?: THREE.Color };
                return new THREE.MeshBasicMaterial({
                  map: anyM.map || null,
                  color: anyM.color ? anyM.color.clone() : new THREE.Color(0xffffff),
                  side: THREE.DoubleSide,
                });
              };
              unlit = Array.isArray(origMat) ? origMat.map(makeBasic) : makeBasic(origMat);
              unlitDebugCache.set(mesh, unlit);
            }
            const arr = Array.isArray(unlit) ? unlit : [unlit];
            arr.forEach((m) => {
              (m as THREE.MeshBasicMaterial).wireframe = wireActive;
            });
            mesh.material = unlit;
          } else {
            mesh.material = origMat;
            const arr = Array.isArray(origMat) ? origMat : [origMat];
            arr.forEach((m) => {
              if ('wireframe' in m) {
                (m as THREE.MeshStandardMaterial).wireframe = wireActive;
              }
            });
          }
        });
      }

      // Camera framing (1:1 synced with Stage2D: zoom=1, panY=0 -> Full Body; zoom=1.95, panY=0.48 -> Upper Body)
      const dist = frameRef.baseDist / Math.max(0.35, cam.zoom);
      const lookX = -cam.panX * (frameRef.height * 0.65);
      const lookY = frameRef.targetY + cam.panY * (frameRef.height * 0.58);
      cam3d.position.set(lookX, lookY + 0.03, dist);
      cam3d.lookAt(lookX, lookY, 0);

      // Orbit (100% synced from CameraConfig -> OBS Receiver rotates 1:1 with Studio!) + subtle breathing lift
      const syncedYaw = cam.orbitYaw ?? orbitRef.current.yaw;
      const syncedPitch = cam.orbitPitch ?? orbitRef.current.pitch;
      orbitRef.current.yaw = syncedYaw;
      orbitRef.current.pitch = syncedPitch;
      modelPivot.rotation.y = syncedYaw + (ext.action === 'spin' ? Math.sin(t * 3.5) * 0.35 : 0);
      modelPivot.rotation.x = syncedPitch;
      modelPivot.position.y = phys.breath * 0.008 * bounce + (ext.action === 'bounce' ? Math.abs(Math.sin(t * 7.5)) * 0.06 : 0);

      const blinkL = Math.min(1, Math.max(rig.eyeBlinkLeft, phys.autoBlink));
      const blinkR = Math.min(1, Math.max(rig.eyeBlinkRight, phys.autoBlink));
      const mOpen = Math.min(1, Math.max(rig.mouthOpen, rig.surprised * 0.72));
      const angryVal = rig.angry ?? 0;
      const gloomVal = rig.gloom ?? 0;

      if (activeVrm) {
        // Native VRM humanoid tracking (VRM 0.x & 1.0 normalized bone space)
        const vrmHead = activeVrm.humanoid?.getNormalizedBoneNode('head');
        const vrmNeck = activeVrm.humanoid?.getNormalizedBoneNode('neck');
        const vrmChest =
          activeVrm.humanoid?.getNormalizedBoneNode('upperChest') ||
          activeVrm.humanoid?.getNormalizedBoneNode('chest');
        const vrmEyeL = activeVrm.humanoid?.getNormalizedBoneNode('leftEye');
        const vrmEyeR = activeVrm.humanoid?.getNormalizedBoneNode('rightEye');

        if (vrmChest) {
          vrmChest.rotation.y = phys.smoothedYaw * 0.14;
          vrmChest.rotation.x = phys.breath * 0.025 * bounce + gloomVal * 0.1;
          vrmChest.rotation.z = -phys.smoothedRoll * 0.06;
        }
        if (vrmNeck) {
          vrmNeck.rotation.y = phys.smoothedYaw * 0.22;
          vrmNeck.rotation.x = -phys.smoothedPitch * 0.16 + gloomVal * 0.08;
          vrmNeck.rotation.z = -phys.smoothedRoll * 0.14;
        }
        if (vrmHead) {
          vrmHead.rotation.y = phys.smoothedYaw * 0.34;
          vrmHead.rotation.x = -phys.smoothedPitch * 0.24 + gloomVal * 0.12;
          vrmHead.rotation.z = -phys.smoothedRoll * 0.22;
        }
        if (vrmEyeL) {
          vrmEyeL.rotation.y = rig.eyeLookX * 0.18;
          vrmEyeL.rotation.x = -rig.eyeLookY * 0.14;
        }
        if (vrmEyeR) {
          vrmEyeR.rotation.y = rig.eyeLookX * 0.18;
          vrmEyeR.rotation.x = -rig.eyeLookY * 0.14;
        }

        // Native VRM expressionManager blendshapes (strictly prevent happy + blink double-stacking!)
        const isWink = Math.abs(blinkL - blinkR) > 0.35;
        const rawHappy = rig.mouthSmile * (1 - angryVal) * (1 - gloomVal);
        // Wink uses single-eye blink + smiling mouth (ih/ee/aa) with happy=0 so eyelids never sink inward
        const safeHappy = isWink ? 0 : rawHappy;
        // When happy > 0.25, happy already closes/curves eyelids -> attenuate blinkL/blinkR to 0
        const blinkAtten = safeHappy > 0.25 ? 0 : safeHappy > 0.1 ? 1 - (safeHappy - 0.1) / 0.15 : 1;
        const safeBlinkL = isWink ? blinkL : blinkL * blinkAtten;
        const safeBlinkR = isWink ? blinkR : blinkR * blinkAtten;

        setVrmExpr(activeVrm, 'blinkLeft', safeBlinkL);
        setVrmExpr(activeVrm, 'blinkRight', safeBlinkR);
        setVrmExpr(activeVrm, 'aa', mOpen * (1 - rig.surprised * 0.45));
        setVrmExpr(activeVrm, 'oh', rig.surprised * 0.72 + mOpen * 0.22);
        setVrmExpr(activeVrm, 'ih', isWink ? Math.max(0.45, rig.mouthSmile * 0.55) : rig.mouthSmile * 0.3 * (1 - mOpen * 0.5));
        setVrmExpr(activeVrm, 'ou', 0);
        setVrmExpr(activeVrm, 'ee', isWink ? rig.mouthSmile * 0.35 : mOpen * rig.mouthSmile * 0.28);
        setVrmExpr(activeVrm, 'happy', safeHappy);
        setVrmExpr(activeVrm, 'surprised', rig.surprised);
        setVrmExpr(activeVrm, 'angry', angryVal);
        setVrmExpr(activeVrm, 'sad', gloomVal);

        // Wave 4 VRM 1.0 Full-Body Mocap & Action Pose Solver (54-bone normalized quaternion slerp)
        applyVrmFullBodyPose(activeVrm, rig, ext.bodyPose, ext.action, t, dt);

        // Drive real VRM SpringBone physics + normalized humanoid + expressions
        activeVrm.update(dt * Math.max(0.25, bounce));
      } else {
        // Fallback pure GLB bone + morph driver
        if (bones.chest) {
          bones.chest.bone.rotation.y = bones.chest.rot.y + phys.smoothedYaw * 0.14;
          bones.chest.bone.rotation.x = bones.chest.rot.x + phys.breath * 0.025 * bounce + gloomVal * 0.08;
          bones.chest.bone.rotation.z = bones.chest.rot.z - phys.smoothedRoll * 0.06;
        }
        if (bones.neck) {
          bones.neck.bone.rotation.y = bones.neck.rot.y + phys.smoothedYaw * 0.22;
          bones.neck.bone.rotation.x = bones.neck.rot.x - phys.smoothedPitch * 0.16 + gloomVal * 0.08;
          bones.neck.bone.rotation.z = bones.neck.rot.z - phys.smoothedRoll * 0.14;
        }
        if (bones.head) {
          bones.head.bone.rotation.y = bones.head.rot.y + phys.smoothedYaw * 0.34;
          bones.head.bone.rotation.x = bones.head.rot.x - phys.smoothedPitch * 0.24 + gloomVal * 0.1;
          bones.head.bone.rotation.z = bones.head.rot.z - phys.smoothedRoll * 0.22;
        }

        if (bones.eyeL) {
          bones.eyeL.bone.rotation.y = bones.eyeL.rot.y + rig.eyeLookX * 0.18;
          bones.eyeL.bone.rotation.x = bones.eyeL.rot.x - rig.eyeLookY * 0.14;
        }
        if (bones.eyeR) {
          bones.eyeR.bone.rotation.y = bones.eyeR.rot.y + rig.eyeLookX * 0.18;
          bones.eyeR.bone.rotation.x = bones.eyeR.rot.x - rig.eyeLookY * 0.14;
        }

        setMorph('blink_L', blinkL);
        setMorph('blink_R', blinkR);
        setMorph('mouth_a', mOpen * (1 - rig.surprised * 0.45));
        setMorph('mouth_o', rig.surprised * 0.75 + mOpen * 0.25);
        setMorph('mouth_i', rig.mouthSmile * 0.35 * (1 - mOpen * 0.5));
        setMorph('mouth_u', 0);
        setMorph('mouth_e', mOpen * rig.mouthSmile * 0.3);
        setMorph('smile', rig.mouthSmile * (1 - angryVal) * (1 - gloomVal));
        setMorph('surprised', rig.surprised);
        setMorph('angry', angryVal);
        setMorph('brow_up', Math.max(rig.surprised * 0.85, rig.mouthSmile * 0.25) * (1 - angryVal));
        setMorph('brow_down', Math.max(angryVal * 0.95, gloomVal * 0.65));

        hairBones.forEach((hb, idx) => {
          const wave = Math.sin(t * 2.1 + idx * 0.45) * 0.03 * bounce;
          hb.bone.rotation.z = hb.rot.z + phys.hairSwayX * 0.14 + wave;
          hb.bone.rotation.x = hb.rot.x + phys.hairBounceY * 0.08;
        });
      }

      // Floating champagne-gold starry tiara levitation (both VRM & GLB)
      if (bones.tiara) {
        bones.tiara.bone.position.y = bones.tiara.pos.y + Math.sin(t * 2.4) * 0.018 * bounce;
        bones.tiara.bone.rotation.y = bones.tiara.rot.y + Math.sin(t * 0.9) * 0.16;
      }

      // Anchor & animate 4-point stardust particles around the tiara crown (auto-scales to 1.273m v6 VRoid or 1.63m)
      if (loadedRoot) {
        if (bones.tiara) {
          bones.tiara.bone.getWorldPosition(tiaraWorldPos);
          modelPivot.worldToLocal(tiaraWorldPos);
          tiaraSparkleGroup.position.set(tiaraWorldPos.x, tiaraWorldPos.y + 0.03, tiaraWorldPos.z);
        } else {
          const headNode = activeVrm?.humanoid?.getNormalizedBoneNode('head') || bones.head?.bone;
          if (headNode) {
            headNode.getWorldPosition(tiaraWorldPos);
            modelPivot.worldToLocal(tiaraWorldPos);
            tiaraSparkleGroup.position.set(tiaraWorldPos.x, tiaraWorldPos.y + frameRef.height * 0.18, tiaraWorldPos.z);
          } else {
            tiaraSparkleGroup.position.set(0, frameRef.height * 0.96, 0);
          }
        }
        const emotionBoost = 1 + rig.sparkle * 0.65 + rig.mouthSmile * 0.25;
        for (const p of tiaraParticles) {
          const ang = p.baseAngle + t * p.orbitSpeed * (0.7 + bounce * 0.3);
          p.sprite.position.set(
            Math.cos(ang) * p.radius,
            p.yOffset + Math.sin(t * p.bobSpeed + p.twinklePhase) * p.bobAmp * bounce,
            Math.sin(ang) * p.radius * 0.75
          );
          const twinkle = 0.45 + 0.55 * Math.sin(t * 3.6 + p.twinklePhase);
          const s = p.baseScale * (0.75 + twinkle * 0.45) * emotionBoost;
          p.sprite.scale.set(s, s, 1);
          (p.sprite.material as THREE.SpriteMaterial).opacity = Math.min(1, (0.35 + twinkle * 0.6) * emotionBoost);
        }
      }

      // Cat ears & articulated tail fallback (only when not SpringBone-driven)
      if (bones.earL) {
        bones.earL.bone.rotation.z =
          bones.earL.rot.z - phys.earTwitch * 0.2 * bounce - Math.sin(t * 1.9) * 0.03 * bounce;
      }
      if (bones.earR) {
        bones.earR.bone.rotation.z =
          bones.earR.rot.z + phys.earTwitch * 0.18 * bounce + Math.sin(t * 1.9 + 0.6) * 0.03 * bounce;
      }

      const tailChain = [bones.tail1, bones.tail2, bones.tail3, bones.tail4];
      tailChain.forEach((tb, idx) => {
        if (!tb) return;
        const phase = t * 2.3 - idx * 0.55;
        tb.bone.rotation.y = tb.rot.y + Math.sin(phase) * (0.12 + idx * 0.04) * bounce - phys.smoothedYaw * 0.12;
        tb.bone.rotation.x = tb.rot.x + Math.cos(phase * 0.7) * 0.05 * bounce;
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
      if (loadedRoot) {
        VRMUtils.deepDispose(loadedRoot);
      }
      normalDebugMat.dispose();
      unlitDebugCache.forEach((mat) => {
        const arr = Array.isArray(mat) ? mat : [mat];
        arr.forEach((m) => m.dispose());
      });
      starTex.dispose();
      tiaraParticles.forEach((p) => (p.sprite.material as THREE.SpriteMaterial).dispose());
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
    <div className="stage-3d-wrap" style={bgStyle} data-vrm-format={activeFormat}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      {debug.showTextureInfo && meshStats && (
        <div
          data-testid="debug-3d-hud"
          style={{
            position: 'absolute',
            top: 12,
            left: 12,
            padding: '8px 12px',
            borderRadius: 8,
            background: 'rgba(11, 15, 30, 0.85)',
            border: '1px solid rgba(251, 191, 36, 0.55)',
            color: '#fde68a',
            fontFamily: 'monospace',
            fontSize: 12,
            lineHeight: 1.55,
            pointerEvents: 'none',
            zIndex: 8,
          }}
        >
          <div>3D {activeFormat.toUpperCase()} v7.1 · Asset v{VRM_ASSET_VER}</div>
          <div>
            Meshes: {meshStats.meshes} · Tris: {meshStats.tris.toLocaleString()} · Mats: {meshStats.mats} · Tex: {meshStats.textures}
          </div>
          <div>
            Shading: {debug.shadingMode.toUpperCase()} · Wire: {debug.showWireframe ? 'ON' : 'OFF'} · Rig: {debug.showRigging ? 'ON' : 'OFF'}
          </div>
        </div>
      )}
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
          Loading 3D VRM Model...
        </div>
      )}
    </div>
  );
};
