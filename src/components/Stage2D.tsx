import React, { useEffect, useRef } from 'react';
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

const ASSET_VER = '2.3';

interface Stage2DProps {
  rigRef: React.MutableRefObject<FaceRigState>;
  physicsBounce: number;
  background: BackgroundConfig;
  camera: CameraConfig;
  debug?: DebugConfig;
  extras?: StudioExtrasConfig;
  onCameraChange?: (next: CameraConfig) => void;
  interactive?: boolean;
}

interface RigBoneDef {
  parent: string | null;
  pivotX: number;
  pivotY: number;
}

interface LayerBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface LayerSpec {
  id: string;
  file: string;
  bone?: string;
  parent?: string;
  pivotX: number;
  pivotY: number;
  zIndex: number;
  defaultVisible?: boolean;
  clipTo?: string;
  physicsGroup?: string;
  meshHint?: {
    cols: number;
    rows: number;
    deform: string;
  };
  bounds?: LayerBounds;
}

interface LayersManifest {
  schemaVersion?: number;
  canvas: { width: number; height: number };
  rigBones?: Record<string, RigBoneDef>;
  layers: LayerSpec[];
}

interface LoadedLayer extends LayerSpec {
  img: HTMLImageElement;
}

interface Spring1D {
  val: number;
  vel: number;
}

interface LocalBoneTransform {
  tx: number;
  ty: number;
  rot: number;
  sx: number;
  sy: number;
}

function stepSpring(s: Spring1D, target: number, stiffness: number, damping: number, dt: number): number {
  const safeDt = Math.min(0.05, Math.max(0.001, dt));
  const force = (target - s.val) * stiffness - s.vel * damping;
  s.vel += force * safeDt;
  s.val += s.vel * safeDt;
  return s.val;
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  innerR: number,
  color: string,
  alpha: number
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 4 - Math.PI / 2;
    const px = x + Math.cos(angle) * r;
    const py = y + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draw a vertical pendulum strip deformation (root at top of bounds stays pinned,
 * lower strips sway smoothly with quadratic weight + subtle wave).
 */
function drawPendulumStrips(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  bounds: LayerBounds,
  swayPx: number,
  waveAmpPx: number,
  phase: number,
  slices = 12
) {
  const sliceH = bounds.h / slices;
  for (let i = 0; i < slices; i++) {
    const u = (i + 0.5) / slices;
    const weight = u * u;
    const dx = swayPx * weight + Math.sin(phase - u * 2.8) * waveAmpPx * weight;
    const sy = bounds.y + i * sliceH;
    // Slight 1.2px vertical overlap eliminates subpixel hairline seams between strips
    const sh = i === slices - 1 ? bounds.y + bounds.h - sy : sliceH + 1.2;
    ctx.drawImage(img, bounds.x, sy, bounds.w, sh, bounds.x + dx, sy, bounds.w, sh);
  }
}

/**
 * Draw a horizontal chain strip deformation for the cat tail (root at left stays pinned,
 * tail tip on the right waves organically).
 */
function drawTailChainStrips(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  bounds: LayerBounds,
  swayY: number,
  waveAmpY: number,
  phase: number,
  slices = 12
) {
  const sliceW = bounds.w / slices;
  for (let i = 0; i < slices; i++) {
    const u = (i + 0.5) / slices;
    const weight = Math.pow(u, 1.55);
    const dy = swayY * weight + Math.sin(phase - u * 3.1) * waveAmpY * weight;
    const sx = bounds.x + i * sliceW;
    const sw = i === slices - 1 ? bounds.x + bounds.w - sx : sliceW + 1.2;
    ctx.drawImage(img, sx, bounds.y, sw, bounds.h, sx, bounds.y + dy, sw, bounds.h);
  }
}

export const Stage2D: React.FC<Stage2DProps> = ({
  rigRef,
  physicsBounce,
  background,
  camera,
  debug = DEFAULT_DEBUG,
  extras = DEFAULT_EXTRAS,
  onCameraChange,
  interactive = true,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImgRef = useRef<HTMLImageElement | null>(null);
  const layersRef = useRef<LoadedLayer[]>([]);
  const layerMapRef = useRef<Map<string, LoadedLayer>>(new Map());
  const rigBonesRef = useRef<Record<string, RigBoneDef>>({});
  const canvasDimRef = useRef({ width: 1024, height: 1792 });
  const physRef = useRef(createPhysicsState());
  const propsRef = useRef({ physicsBounce, background, camera, debug, extras });
  propsRef.current = { physicsBounce, background, camera, debug, extras };

  // Load 31-layer Live2D v2 RGBA manifest & PNGs (cache-busted via ?v=ASSET_VER)
  useEffect(() => {
    let cancelled = false;
    const baseDir = './assets/live2d/gemini';

    fetch(`${baseDir}/layers.json?v=${ASSET_VER}`, { cache: 'no-cache' })
      .then((res) => res.json())
      .then((manifest: LayersManifest) => {
        if (cancelled) return;
        if (manifest.canvas) {
          canvasDimRef.current = manifest.canvas;
        }
        rigBonesRef.current = manifest.rigBones || {};
        const sorted = [...manifest.layers].sort((a, b) => a.zIndex - b.zIndex);
        return Promise.all(
          sorted.map(
            (spec) =>
              new Promise<LoadedLayer | null>((resolve) => {
                const img = new Image();
                img.onload = () => resolve({ ...spec, img });
                img.onerror = () => resolve(null);
                img.src = `${baseDir}/${spec.file}?v=${ASSET_VER}`;
              })
          )
        );
      })
      .then((loaded) => {
        if (cancelled || !loaded) return;
        const valid = loaded.filter((l): l is LoadedLayer => l !== null);
        layersRef.current = valid;
        const map = new Map<string, LoadedLayer>();
        valid.forEach((l) => map.set(l.id, l));
        layerMapRef.current = map;
      })
      .catch(() => {
        // Handled silently if cancelled
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Load custom background image if provided
  useEffect(() => {
    if (background.mode === 'image' && background.imageDataUrl) {
      const img = new Image();
      img.src = background.imageDataUrl;
      img.onload = () => {
        bgImgRef.current = img;
      };
    } else {
      bgImgRef.current = null;
    }
  }, [background.mode, background.imageDataUrl]);

  // Drag & wheel camera controls
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !interactive || !onCameraChange) return;

    let dragging = false;
    let startX = 0;
    let startY = 0;
    let startPanX = 0;
    let startPanY = 0;

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      startPanX = propsRef.current.camera.panX;
      startPanY = propsRef.current.camera.panY;
      canvas.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = (e.clientX - startX) / Math.max(1, canvas.clientWidth);
      const dy = (e.clientY - startY) / Math.max(1, canvas.clientHeight);
      onCameraChange({
        ...propsRef.current.camera,
        panX: Math.max(-1.0, Math.min(1.0, startPanX + dx)),
        panY: Math.max(-1.0, Math.min(1.0, startPanY + dy)),
      });
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = -e.deltaY * 0.0012;
      const nextZoom = Math.max(0.35, Math.min(2.4, propsRef.current.camera.zoom + delta));
      onCameraChange({ ...propsRef.current.camera, zoom: Number(nextZoom.toFixed(2)) });
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
    };
  }, [interactive, onCameraChange]);

  // Main 31-Layer Live2D v2 Hierarchical Bone + FFD Strip + Sclera-Clipped render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Small reusable offscreen buffer for pixel-accurate sclera-clipped pupils
    const eyeBuf = document.createElement('canvas');
    eyeBuf.width = 160;
    eyeBuf.height = 120;
    const eyeCtx = eyeBuf.getContext('2d');

    let rafId = 0;
    let lastTime = performance.now();

    // Independent 2nd-order damped springs per dynamic group
    const springs = {
      tail: { val: 0, vel: 0 },
      skirt: { val: 0, vel: 0 },
      hairBack: { val: 0, vel: 0 },
      hairFrontL: { val: 0, vel: 0 },
      hairFrontR: { val: 0, vel: 0 },
      bangs: { val: 0, vel: 0 },
      earL: { val: 0, vel: 0 },
      earR: { val: 0, vel: 0 },
      tiara: { val: 0, vel: 0 },
      eyeX: { val: 0, vel: 0 },
      eyeY: { val: 0, vel: 0 },
    };

    // Hysteresis state for crisp Hard-Cut blinking (prevents WebCam half-blink alpha ghosting)
    const eyeClosedState = { L: false, R: false };

    const render = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const ch = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }

      const { physicsBounce: bounce, background: bg, camera: cam, debug: dbg } = propsRef.current;
      const rig = rigRef.current;
      const phys = stepPhysics(physRef.current, rig, bounce, dt);

      // 1. Background fill
      ctx.clearRect(0, 0, cw, ch);
      if (bg.mode === 'green') {
        ctx.fillStyle = '#00FF00';
        ctx.fillRect(0, 0, cw, ch);
      } else if (bg.mode === 'magenta') {
        ctx.fillStyle = '#FF00FF';
        ctx.fillRect(0, 0, cw, ch);
      } else if (bg.mode === 'solid') {
        ctx.fillStyle = bg.solidColor || '#13172b';
        ctx.fillRect(0, 0, cw, ch);
      } else if (bg.mode === 'image' && bgImgRef.current) {
        const img = bgImgRef.current;
        const scale = Math.max(cw / img.width, ch / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        ctx.drawImage(img, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
      }

      const layers = layersRef.current;
      if (layers.length > 0) {
        const { width: srcW, height: srcH } = canvasDimRef.current;
        const scale = Math.min((cw * 0.94) / srcW, (ch * 0.96) / srcH) * cam.zoom;
        const centerX = cw * (0.5 + cam.panX);
        const centerY = ch * (0.5 + cam.panY);

        const yaw = phys.smoothedYaw;
        const pitch = phys.smoothedPitch;
        const roll = phys.smoothedRoll;
        const t = phys.time;

        // Step 2nd-order spring physics
        const tailVal = stepSpring(
          springs.tail,
          Math.sin(t * 2.15) * 0.14 * bounce - yaw * 0.18 * bounce,
          36,
          4.8,
          dt
        );
        const skirtVal = stepSpring(
          springs.skirt,
          -yaw * 0.11 * bounce - roll * 0.06 * bounce + Math.sin(t * 1.55) * 0.025 * bounce,
          32,
          4.6,
          dt
        );
        const hairBackVal = stepSpring(
          springs.hairBack,
          -yaw * 0.095 * bounce + Math.sin(t * 1.45) * 0.025 * bounce,
          28,
          4.2,
          dt
        );
        const hairFrontLVal = stepSpring(
          springs.hairFrontL,
          -roll * 0.12 - yaw * 0.06 + Math.sin(t * 2.3 + 0.5) * 0.022 * bounce,
          55,
          5.6,
          dt
        );
        const hairFrontRVal = stepSpring(
          springs.hairFrontR,
          -roll * 0.12 - yaw * 0.06 + Math.sin(t * 2.3 + 1.4) * 0.022 * bounce,
          55,
          5.6,
          dt
        );
        const bangsVal = stepSpring(
          springs.bangs,
          -roll * 0.09 - yaw * 0.045 + Math.sin(t * 2.6) * 0.018 * bounce,
          68,
          6.8,
          dt
        );
        const earLAngle = stepSpring(
          springs.earL,
          phys.earTwitch * 0.19 * bounce + rig.surprised * 0.08 + Math.sin(t * 1.9) * 0.02 * bounce,
          80,
          6.2,
          dt
        );
        const earRAngle = stepSpring(
          springs.earR,
          -phys.earTwitch * 0.17 * bounce - rig.surprised * 0.08 - Math.sin(t * 1.9 + 0.7) * 0.02 * bounce,
          80,
          6.2,
          dt
        );
        const tiaraSway = stepSpring(
          springs.tiara,
          -yaw * 0.06 * bounce + Math.sin(t * 1.7) * 0.03 * bounce,
          24,
          3.8,
          dt
        );
        const gazeX = stepSpring(springs.eyeX, rig.eyeLookX, 140, 16, dt);
        const gazeY = stepSpring(springs.eyeY, rig.eyeLookY, 140, 16, dt);

        const blinkL = Math.min(1, Math.max(rig.eyeBlinkLeft, phys.autoBlink));
        const blinkR = Math.min(1, Math.max(rig.eyeBlinkRight, phys.autoBlink));
        // Hysteresis Hard-Cut: close when blink > 0.58 (open < 0.42), reopen when blink < 0.48 (open > 0.52)
        if (!eyeClosedState.L && blinkL > 0.58) eyeClosedState.L = true;
        else if (eyeClosedState.L && blinkL < 0.48) eyeClosedState.L = false;

        if (!eyeClosedState.R && blinkR > 0.58) eyeClosedState.R = true;
        else if (eyeClosedState.R && blinkR < 0.48) eyeClosedState.R = false;

        const isClosedL = eyeClosedState.L;
        const isClosedR = eyeClosedState.R;
        const mouthOpen = Math.min(1, Math.max(rig.mouthOpen, rig.surprised * 0.72));

        // Active mouth ID (v2 IDs: 22..25)
        let activeMouthId = '22_mouth_closed';
        if (mouthOpen > 0.52) {
          activeMouthId = '24_mouth_open_wide';
        } else if (mouthOpen > 0.14) {
          activeMouthId = '23_mouth_open_small';
        } else if (rig.mouthSmile > 0.48) {
          activeMouthId = '25_mouth_smile';
        }

        const breathY = phys.breath * 5.2 * bounce;
        const idleSway = Math.sin(t * 1.15) * 0.012 * bounce;

        // 2. Build Hierarchical Parent-Child Bone World Matrices (root -> hip -> spine -> chest -> neck -> head)
        const rigBones = rigBonesRef.current;
        const localBones: Record<string, LocalBoneTransform> = {
          root: { tx: 0, ty: 0, rot: idleSway * 0.35, sx: 1, sy: 1 },
          hip: {
            tx: yaw * 4.5,
            ty: breathY * 0.28,
            rot: roll * 0.02 + yaw * 0.012,
            sx: 1,
            sy: 1,
          },
          // Legs anchored independently to hip with subtle weight shift -> ZERO skirt ghosting!
          leg_R: { tx: 0, ty: 0, rot: -idleSway * 0.65 - yaw * 0.01, sx: 1, sy: 1 },
          leg_L: { tx: 0, ty: 0, rot: idleSway * 0.65 - yaw * 0.01, sx: 1, sy: 1 },
          // Skirt sways independently from hip (separate from legs!)
          skirt: {
            tx: -yaw * 2.5,
            ty: breathY * 0.25,
            rot: skirtVal * 0.35,
            sx: 1 + phys.breath * 0.005 * bounce,
            sy: 1,
          },
          tail_root: {
            tx: -yaw * 3,
            ty: breathY * 0.2,
            rot: tailVal * 0.55,
            sx: 1,
            sy: 1,
          },
          spine: {
            tx: yaw * 4.2,
            ty: breathY * 0.45,
            rot: roll * 0.03 + yaw * 0.014,
            sx: 1,
            sy: 1,
          },
          chest: {
            tx: yaw * 3.5,
            ty: breathY * 0.45,
            rot: roll * 0.025 + yaw * 0.01,
            sx: 1 - phys.breath * 0.004 * bounce,
            sy: 1 + phys.breath * 0.009 * bounce,
          },
          torso: { tx: 0, ty: 0, rot: 0, sx: 1, sy: 1 },
          arm_R: {
            tx: 0,
            ty: breathY * 0.2,
            rot: 0.018 * Math.sin(t * 1.45) * bounce + roll * 0.05 - yaw * 0.02,
            sx: 1,
            sy: 1,
          },
          arm_L: {
            tx: 0,
            ty: breathY * 0.2,
            rot: -0.018 * Math.sin(t * 1.45) * bounce + roll * 0.05 - yaw * 0.02,
            sx: 1,
            sy: 1,
          },
          hair_back: {
            tx: -yaw * 6,
            ty: -pitch * 5 + phys.hairBounceY * 5,
            rot: hairBackVal * 0.5 + roll * 0.04,
            sx: 1,
            sy: 1,
          },
          neck: {
            tx: yaw * 2.5,
            ty: -pitch * 2.5,
            rot: roll * 0.035,
            sx: 1,
            sy: 1,
          },
          head: {
            tx: yaw * 9.5,
            ty: -pitch * 10.5 + phys.hairBounceY * 6.5,
            rot: roll * 0.095 + yaw * 0.015,
            sx: 1 - Math.abs(yaw) * 0.026,
            sy: 1,
          },
          ear_R: { tx: 0, ty: 0, rot: earRAngle, sx: 1, sy: 1 },
          ear_L: { tx: 0, ty: 0, rot: earLAngle, sx: 1, sy: 1 },
          hair_front_R: { tx: yaw * 2.5, ty: phys.hairBounceY * 2.5, rot: hairFrontRVal * 0.55, sx: 1, sy: 1 },
          hair_front_L: { tx: yaw * 2.5, ty: phys.hairBounceY * 2.5, rot: hairFrontLVal * 0.55, sx: 1, sy: 1 },
          bangs_center: { tx: yaw * 3.0, ty: phys.hairBounceY * 2.5, rot: bangsVal * 0.5, sx: 1, sy: 1 },
          tiara_crown: {
            tx: yaw * 4.5,
            ty: Math.sin(t * 2.5) * 8.5 * bounce,
            rot: tiaraSway - roll * 0.03,
            sx: 1,
            sy: 1,
          },
        };

        const worldMatrixCache = new Map<string, DOMMatrix>();
        const getBoneWorldMatrix = (boneName?: string): DOMMatrix => {
          if (!boneName || !rigBones[boneName]) return new DOMMatrix();
          const cached = worldMatrixCache.get(boneName);
          if (cached) return cached;

          const def = rigBones[boneName];
          const parentMat = def.parent ? getBoneWorldMatrix(def.parent) : new DOMMatrix();
          const loc = localBones[boneName] || { tx: 0, ty: 0, rot: 0, sx: 1, sy: 1 };

          const localMat = new DOMMatrix()
            .translate(def.pivotX + loc.tx, def.pivotY + loc.ty)
            .rotate((loc.rot * 180) / Math.PI)
            .scale(loc.sx, loc.sy)
            .translate(-def.pivotX, -def.pivotY);

          const world = parentMat.multiply(localMat);
          worldMatrixCache.set(boneName, world);
          return world;
        };

        const applyBoneTransform = (boneName?: string) => {
          const m = getBoneWorldMatrix(boneName);
          ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f);
        };

        const drawInBone = (
          layer: LoadedLayer,
          tx = 0,
          ty = 0,
          rot = 0,
          sx = 1,
          sy = 1,
          alpha = 1
        ) => {
          if (alpha <= 0.005) return;
          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
          applyBoneTransform(layer.bone || layer.parent);
          if (tx !== 0 || ty !== 0 || rot !== 0 || sx !== 1 || sy !== 1) {
            ctx.translate(layer.pivotX + tx, layer.pivotY + ty);
            if (rot !== 0) ctx.rotate(rot);
            if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
            ctx.drawImage(layer.img, -layer.pivotX, -layer.pivotY, srcW, srcH);
          } else {
            ctx.drawImage(layer.img, 0, 0, srcW, srcH);
          }
          ctx.restore();
        };

        const ext = propsRef.current.extras;
        const squash = ext.contour.squashStrength;
        // Wave 4 Live2D Pseudo-3D Mesh Squeeze / Perspective Deformation + 2D Actions!
        const pseudo3dScaleX = Math.cos(yaw * 0.48 * squash) * ext.contour.cheekWidth;
        const pseudo3dSkewY = yaw * 0.042 * squash;
        let actDx = ext.bodyPose.bodyLeanX * 26;
        let actDy = 0;
        let actRot = ext.bodyPose.bodyLeanX * 0.06;
        let actScaleX = 1;
        let actScaleY = 1;
        if (ext.action === 'bounce') {
          const b = Math.abs(Math.sin(t * 7.5));
          actDy = -b * 42;
          actScaleX = 1 + (0.5 - b) * 0.06;
          actScaleY = 1 - (0.5 - b) * 0.06;
        } else if (ext.action === 'wave') {
          actRot = Math.sin(t * 7) * 0.055;
        } else if (ext.action === 'cheer') {
          actDy = -Math.abs(Math.sin(t * 9)) * 28;
          actRot = Math.sin(t * 9) * 0.04;
        } else if (ext.action === 'nod') {
          actDy = Math.sin(t * 6.5) * 18;
        } else if (ext.action === 'spin') {
          actScaleX = Math.cos(t * 4.2);
          if (Math.abs(actScaleX) < 0.14) actScaleX = actScaleX < 0 ? -0.14 : 0.14;
        }

        // Apply Lighting, Outfit & Shader Preset CSS Filter on Canvas 2D context
        const filters: string[] = [];
        const bright = Math.max(0.55, Math.min(1.6, 0.45 + ext.lighting.keyIntensity * 0.5));
        filters.push(`brightness(${bright.toFixed(2)})`);
        if (ext.lighting.shaderPreset === 'anime_toon') filters.push('contrast(1.16) saturate(1.22)');
        else if (ext.lighting.shaderPreset === 'cyber_neon') filters.push('contrast(1.22) saturate(1.38) hue-rotate(-10deg)');
        else if (ext.lighting.shaderPreset === 'soft_pastel') filters.push('contrast(0.94) saturate(1.08) brightness(1.06)');
        if (ext.outfit === 'school') filters.push('hue-rotate(-18deg)');
        else if (ext.outfit === 'cyber') filters.push('hue-rotate(28deg) saturate(1.25)');
        else if (ext.outfit === 'maid') filters.push('saturate(0.75) contrast(1.08)');
        if (ext.lighting.warmth > 0.15) filters.push(`sepia(${(ext.lighting.warmth * 0.22).toFixed(2)})`);

        ctx.save();
        ctx.filter = filters.join(' ');
        ctx.translate(centerX + actDx * scale, centerY + actDy * scale);
        ctx.transform(
          scale * pseudo3dScaleX * actScaleX,
          pseudo3dSkewY * scale,
          0,
          scale * actScaleY,
          0,
          0
        );
        if (actRot !== 0) ctx.rotate(actRot);
        ctx.translate(-srcW / 2, -srcH / 2);

        const layerMap = layerMapRef.current;

        // Precision facial calibration + Wave 4 eyeScale contour slider
        const EYE_OUT_DX = 8;
        const EYE_DOWN_DY = 5;
        const BROW_DOWN_DY = 3;
        const EYE_SCALE_X = 1.12 * ext.contour.eyeScale;
        const EYE_SCALE_Y = 1.08 * ext.contour.eyeScale;

        for (const layer of layers) {
          const id = layer.id;

          if (id === '01_tail' && layer.bounds) {
            ctx.save();
            applyBoneTransform(layer.bone);
            drawTailChainStrips(
              ctx,
              layer.img,
              layer.bounds,
              tailVal * 115,
              14 * bounce,
              t * 2.5
            );
            ctx.restore();
          } else if (id === '02_hair_back' && layer.bounds) {
            ctx.save();
            applyBoneTransform(layer.bone);
            drawPendulumStrips(
              ctx,
              layer.img,
              layer.bounds,
              hairBackVal * 185,
              7.5 * bounce,
              t * 1.9
            );
            ctx.restore();
          } else if (id === '05_skirt' && layer.bounds) {
            ctx.save();
            applyBoneTransform(layer.bone);
            drawPendulumStrips(
              ctx,
              layer.img,
              layer.bounds,
              skirtVal * 135,
              5.5 * bounce,
              t * 1.75
            );
            ctx.restore();
          } else if (id === '28_hair_front_R' && layer.bounds) {
            ctx.save();
            applyBoneTransform(layer.bone);
            drawPendulumStrips(
              ctx,
              layer.img,
              layer.bounds,
              hairFrontRVal * 95,
              4.2 * bounce,
              t * 2.3 + 1.2
            );
            ctx.restore();
          } else if (id === '29_hair_front_L' && layer.bounds) {
            ctx.save();
            applyBoneTransform(layer.bone);
            drawPendulumStrips(
              ctx,
              layer.img,
              layer.bounds,
              hairFrontLVal * 95,
              4.2 * bounce,
              t * 2.3 + 0.4
            );
            ctx.restore();
          } else if (id === '30_bangs_center' && layer.bounds) {
            ctx.save();
            applyBoneTransform(layer.bone);
            drawPendulumStrips(
              ctx,
              layer.img,
              layer.bounds,
              bangsVal * 65,
              3.2 * bounce,
              t * 2.6
            );
            ctx.restore();
          } else if (id === '11_blush') {
            drawInBone(layer, 0, 0, 0, 1, 1, rig.blush);
          } else if (id === '12_eye_white_L' || id === '13_eye_white_R') {
            const isLeft = id === '12_eye_white_L';
            const isClosed = isLeft ? isClosedL : isClosedR;
            const blink = isLeft ? blinkL : blinkR;
            if (!isClosed) {
              const openY = Math.max(0.75, 1 - blink * 0.35);
              drawInBone(
                layer,
                yaw * 2.4 + (isLeft ? EYE_OUT_DX : -EYE_OUT_DX),
                EYE_DOWN_DY,
                0,
                EYE_SCALE_X,
                openY * EYE_SCALE_Y,
                1
              );
            }
          } else if (id === '14_pupil_L' || id === '15_pupil_R') {
            const isLeft = id === '14_pupil_L';
            const isClosed = isLeft ? isClosedL : isClosedR;
            const blink = isLeft ? blinkL : blinkR;
            const openY = Math.max(0.75, 1 - blink * 0.35);
            const sclera = layer.clipTo ? layerMap.get(layer.clipTo) : undefined;
            const eyeShiftX = isLeft ? EYE_OUT_DX : -EYE_OUT_DX;

            if (!isClosed && eyeCtx && sclera) {
              // Pixel-accurate sclera clipping in local offscreen buffer: pupil NEVER escapes sclera!
              const halfW = eyeBuf.width / 2;
              const halfH = eyeBuf.height / 2;
              const cx = sclera.pivotX;
              const cy = sclera.pivotY;

              eyeCtx.clearRect(0, 0, eyeBuf.width, eyeBuf.height);
              eyeCtx.save();
              eyeCtx.globalCompositeOperation = 'source-over';
              eyeCtx.translate(halfW, halfH);
              eyeCtx.scale(1, openY);
              eyeCtx.drawImage(sclera.img, -cx, -cy, srcW, srcH);

              eyeCtx.globalCompositeOperation = 'source-in';
              eyeCtx.drawImage(
                layer.img,
                -cx + gazeX * 7.8,
                -cy - gazeY * 5.6,
                srcW,
                srcH
              );
              eyeCtx.restore();

              ctx.save();
              ctx.globalAlpha = 1;
              applyBoneTransform(layer.bone || 'head');
              ctx.translate(cx + yaw * 2.4 + eyeShiftX, cy + EYE_DOWN_DY);
              ctx.scale(EYE_SCALE_X, EYE_SCALE_Y);
              ctx.drawImage(eyeBuf, -halfW, -halfH);
              ctx.restore();
            } else if (!isClosed) {
              drawInBone(
                layer,
                yaw * 2.4 + eyeShiftX + gazeX * 7.5,
                EYE_DOWN_DY - gazeY * 5.5,
                0,
                EYE_SCALE_X,
                openY * EYE_SCALE_Y,
                1
              );
            }
          } else if (id === '16_eyelid_L' || id === '17_eyelid_R') {
            const isLeft = id === '16_eyelid_L';
            const isClosed = isLeft ? isClosedL : isClosedR;
            const blink = isLeft ? blinkL : blinkR;
            if (!isClosed) {
              drawInBone(
                layer,
                yaw * 2.6 + (isLeft ? EYE_OUT_DX : -EYE_OUT_DX),
                EYE_DOWN_DY + blink * 4.5,
                0,
                EYE_SCALE_X,
                Math.max(0.82, 1 - blink * 0.25) * EYE_SCALE_Y,
                1
              );
            }
          } else if (id === '18_closed_eye_L' || id === '19_closed_eye_R') {
            const isLeft = id === '18_closed_eye_L';
            const isClosed = isLeft ? isClosedL : isClosedR;
            if (isClosed) {
              drawInBone(
                layer,
                yaw * 2.6 + (isLeft ? EYE_OUT_DX : -EYE_OUT_DX),
                EYE_DOWN_DY,
                (isLeft ? -0.025 : 0.025) * rig.mouthSmile,
                EYE_SCALE_X,
                EYE_SCALE_Y,
                1
              );
            }
          } else if (id === '20_brow_L') {
            const browDy = BROW_DOWN_DY - rig.surprised * 9 - rig.mouthSmile * 3.5 + blinkL * 2.5;
            drawInBone(layer, yaw * 2.8 + EYE_OUT_DX, browDy, -rig.surprised * 0.06, EYE_SCALE_X, 1.04);
          } else if (id === '21_brow_R') {
            const browDy = BROW_DOWN_DY - rig.surprised * 9 - rig.mouthSmile * 3.5 + blinkR * 2.5;
            drawInBone(layer, yaw * 2.8 - EYE_OUT_DX, browDy, rig.surprised * 0.06, EYE_SCALE_X, 1.04);
          } else if (
            id === '22_mouth_closed' ||
            id === '23_mouth_open_small' ||
            id === '24_mouth_open_wide' ||
            id === '25_mouth_smile'
          ) {
            if (id === activeMouthId) {
              const mScaleY =
                id === '24_mouth_open_wide'
                  ? 0.88 + mouthOpen * 0.26
                  : id === '23_mouth_open_small'
                    ? 0.85 + mouthOpen * 0.35
                    : 1;
              drawInBone(layer, yaw * 2.6, 0, 0, 1, mScaleY);
            }
          } else {
            drawInBone(layer);
          }
        }

        // Orbiting 4-point star sparkles around floating tiara (anchored to tiara_crown bone)
        const sparkleIntensity = 0.28 + rig.sparkle * 0.72;
        const tiaraMat = getBoneWorldMatrix('tiara_crown');
        const tiaraLayer = layerMap.get('31_tiara_crown');
        const tiaraPt = tiaraMat.transformPoint(
          new DOMPoint(tiaraLayer ? tiaraLayer.pivotX : 512, tiaraLayer ? tiaraLayer.pivotY : 56)
        );
        const stars = [
          { angle: t * 0.9, rx: 145, ry: 28, r: 10, color: '#FDE68A' },
          { angle: t * 0.9 + 2.1, rx: 170, ry: 36, r: 8, color: '#93C5FD' },
          { angle: t * 0.9 + 4.2, rx: 135, ry: 30, r: 9, color: '#F9A8D4' },
        ];
        for (const s of stars) {
          const sx = tiaraPt.x + Math.cos(s.angle) * s.rx;
          const sy = tiaraPt.y + Math.sin(s.angle) * s.ry;
          const pulse = 0.55 + 0.45 * Math.sin(t * 3.4 + s.angle);
          drawFourPointStar(
            ctx,
            sx,
            sy,
            s.r * (0.8 + rig.sparkle * 0.45),
            s.r * 0.28,
            s.color,
            pulse * sparkleIntensity
          );
        }

        // Debug Overlays (Wireframe Bounds/Mesh, Hierarchical Rigging Bones, Texture Info HUD)
        if (dbg.showWireframe || dbg.shadingMode === 'wireframe') {
          ctx.save();
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
          ctx.lineWidth = 2;
          for (const layer of layers) {
            if (!layer.bounds) continue;
            ctx.save();
            applyBoneTransform(layer.bone || layer.parent);
            const b = layer.bounds;
            ctx.strokeRect(b.x, b.y, b.w, b.h);
            const cols = Math.max(1, layer.meshHint?.cols ?? 2);
            const rows = Math.max(1, layer.meshHint?.rows ?? 2);
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
            ctx.lineWidth = 1;
            for (let c = 1; c < cols; c++) {
              const x = b.x + (b.w * c) / cols;
              ctx.beginPath();
              ctx.moveTo(x, b.y);
              ctx.lineTo(x, b.y + b.h);
              ctx.stroke();
            }
            for (let r = 1; r < rows; r++) {
              const y = b.y + (b.h * r) / rows;
              ctx.beginPath();
              ctx.moveTo(b.x, y);
              ctx.lineTo(b.x + b.w, y);
              ctx.stroke();
            }
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
            ctx.lineWidth = 2;
            ctx.restore();
          }
          ctx.restore();
        }

        if (dbg.showRigging) {
          ctx.save();
          const boneNames = Object.keys(rigBones);
          const worldPts = new Map<string, DOMPoint>();
          for (const name of boneNames) {
            const def = rigBones[name];
            worldPts.set(name, getBoneWorldMatrix(name).transformPoint(new DOMPoint(def.pivotX, def.pivotY)));
          }
          // Bone parent-child links
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.9)';
          ctx.lineWidth = 3;
          for (const name of boneNames) {
            const def = rigBones[name];
            if (!def.parent) continue;
            const p0 = worldPts.get(def.parent);
            const p1 = worldPts.get(name);
            if (!p0 || !p1) continue;
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
          }
          // Joint pivot circles & labels
          ctx.font = 'bold 18px monospace';
          for (const name of boneNames) {
            const pt = worldPts.get(name);
            if (!pt) continue;
            ctx.fillStyle = '#fde68a';
            ctx.strokeStyle = '#1e1b4b';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.fillText(name, pt.x + 11, pt.y + 5);
          }
          ctx.restore();
        }

        // Wave 4 Handheld 2D Props (Mic, Star Wand, Coffee, Dried Fish!)
        if (ext.prop !== 'none') {
          const propIcon =
            ext.prop === 'mic'
              ? '🎤'
              : ext.prop === 'wand'
              ? '🪄'
              : ext.prop === 'coffee'
              ? '🧋'
              : '🐟';
          const px = srcW * 0.68 + Math.sin(t * 3.2) * 8;
          const py = srcH * 0.54 + Math.cos(t * 2.8) * 10 - (ext.action === 'wave' ? 50 : 0);
          ctx.save();
          ctx.filter = 'none';
          ctx.translate(px, py);
          ctx.rotate(Math.sin(t * 3.5) * 0.14);
          ctx.font = '128px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(propIcon, 0, 0);
          ctx.restore();
        }

        // Wave 4 Floating Hydrogen-chan Pet (氫基米 Pet) + Pet Accessories (Crown / Glasses / Bow / Wizard Hat)!
        if (ext.pet === 'hydrogen') {
          const petX = srcW * 0.18 + Math.cos(t * 1.8) * 26;
          const petY = srcH * 0.42 + Math.sin(t * 2.6) * 22;
          ctx.save();
          ctx.filter = 'none';
          ctx.translate(petX, petY);
          // Soft cyan-starlight aura
          const aura = ctx.createRadialGradient(0, 0, 14, 0, 0, 96);
          aura.addColorStop(0, 'rgba(56, 189, 248, 0.48)');
          aura.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = aura;
          ctx.beginPath();
          ctx.arc(0, 0, 96, 0, Math.PI * 2);
          ctx.fill();

          // Cute chubby Hydrogen-chan slime-cat orb body
          ctx.fillStyle = '#e0f2fe';
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(0, 8, 52, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Cat ears
          ctx.beginPath();
          ctx.moveTo(-36, -26);
          ctx.lineTo(-48, -60);
          ctx.lineTo(-14, -40);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(36, -26);
          ctx.lineTo(48, -60);
          ctx.lineTo(14, -40);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Heterochromia mini eyes + blush
          ctx.fillStyle = '#fb7299';
          ctx.beginPath();
          ctx.arc(-18, 4, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.arc(18, 4, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(251, 114, 153, 0.45)';
          ctx.beginPath();
          ctx.ellipse(-28, 18, 10, 5, 0, 0, Math.PI * 2);
          ctx.ellipse(28, 18, 10, 5, 0, 0, Math.PI * 2);
          ctx.fill();
          // Pet smile
          ctx.strokeStyle = '#0369a1';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(0, 14, 8, 0.15 * Math.PI, 0.85 * Math.PI);
          ctx.stroke();

          // Pet Outfit / Accessory!
          if (ext.petOutfit !== 'none') {
            const acc =
              ext.petOutfit === 'crown'
                ? '👑'
                : ext.petOutfit === 'glasses'
                ? '🕶️'
                : ext.petOutfit === 'bow'
                ? '🎀'
                : '🧙';
            ctx.font = ext.petOutfit === 'glasses' ? '52px sans-serif' : '58px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(acc, 0, ext.petOutfit === 'glasses' ? 4 : -64);
          }
          ctx.restore();
        }

        ctx.restore();

        if (dbg.showTextureInfo) {
          ctx.save();
          const pad = 12 * dpr;
          const lines = [
            `2D Live2D v2 Rig · ${srcW}×${srcH} (v${ASSET_VER})`,
            `Layers: ${layers.length} RGBA PNGs · Bones: ${Object.keys(rigBones).length}`,
            `Shading: ${dbg.shadingMode.toUpperCase()} · Wireframe: ${dbg.showWireframe ? 'ON' : 'OFF'} · Rig: ${dbg.showRigging ? 'ON' : 'OFF'}`,
          ];
          ctx.font = `${12 * dpr}px monospace`;
          const boxW = 360 * dpr;
          const boxH = (lines.length * 18 + 18) * dpr;
          ctx.fillStyle = 'rgba(11, 15, 30, 0.84)';
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
          ctx.lineWidth = 1 * dpr;
          ctx.fillRect(pad, pad, boxW, boxH);
          ctx.strokeRect(pad, pad, boxW, boxH);
          ctx.fillStyle = '#fde68a';
          lines.forEach((ln, i) => ctx.fillText(ln, pad + 10 * dpr, pad + (20 + i * 18) * dpr));
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [rigRef]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="stage-2d-canvas"
      className="stage-canvas"
    />
  );
};
