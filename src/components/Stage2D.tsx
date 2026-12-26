import React, { useEffect, useRef } from 'react';
import { BackgroundConfig, CameraConfig, FaceRigState } from '../types';
import { createPhysicsState, stepPhysics } from '../engine/physics';

interface Stage2DProps {
  rigRef: React.MutableRefObject<FaceRigState>;
  physicsBounce: number;
  background: BackgroundConfig;
  camera: CameraConfig;
  onCameraChange?: (next: CameraConfig) => void;
  interactive?: boolean;
}

interface LayerSpec {
  id: string;
  file: string;
  pivotX: number;
  pivotY: number;
  zIndex: number;
  defaultVisible?: boolean;
}

interface LayersManifest {
  canvas: { width: number; height: number };
  layers: LayerSpec[];
}

interface LoadedLayer extends LayerSpec {
  img: HTMLImageElement;
}

interface Spring1D {
  val: number;
  vel: number;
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

export const Stage2D: React.FC<Stage2DProps> = ({
  rigRef,
  physicsBounce,
  background,
  camera,
  onCameraChange,
  interactive = true,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImgRef = useRef<HTMLImageElement | null>(null);
  const layersRef = useRef<LoadedLayer[]>([]);
  const canvasDimRef = useRef({ width: 1024, height: 1024 });
  const physRef = useRef(createPhysicsState());
  const propsRef = useRef({ physicsBounce, background, camera });
  propsRef.current = { physicsBounce, background, camera };

  // Load 23-layer Live2D RGBA manifest & PNGs
  useEffect(() => {
    let cancelled = false;
    const baseDir = './assets/live2d/gemini';

    fetch(`${baseDir}/layers.json`)
      .then((res) => res.json())
      .then((manifest: LayersManifest) => {
        if (cancelled) return;
        if (manifest.canvas) {
          canvasDimRef.current = manifest.canvas;
        }
        const sorted = [...manifest.layers].sort((a, b) => a.zIndex - b.zIndex);
        return Promise.all(
          sorted.map(
            (spec) =>
              new Promise<LoadedLayer | null>((resolve) => {
                const img = new Image();
                img.onload = () => resolve({ ...spec, img });
                img.onerror = () => resolve(null);
                img.src = `${baseDir}/${spec.file}`;
              })
          )
        );
      })
      .then((loaded) => {
        if (cancelled || !loaded) return;
        layersRef.current = loaded.filter((l): l is LoadedLayer => l !== null);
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

  // Main 23-Layer Live2D Cubism-style render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    // Independent 2nd-order damped springs per part
    const springs = {
      tail: { val: 0, vel: 0 },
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

      const { physicsBounce: bounce, background: bg, camera: cam } = propsRef.current;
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
        // Full-body friendly default scale (fit entire 1024px height cleanly; zoom out to 35% or pan freely)
        const scale = (ch * 0.96 * cam.zoom) / srcH;
        const centerX = cw * (0.5 + cam.panX);
        const centerY = ch * (0.5 + cam.panY);

        // Step per-part spring physics
        const yaw = phys.smoothedYaw;
        const pitch = phys.smoothedPitch;
        const roll = phys.smoothedRoll;
        const t = phys.time;

        const tailAngle = stepSpring(
          springs.tail,
          Math.sin(t * 2.15) * 0.14 * bounce - yaw * 0.18 * bounce,
          36,
          4.8,
          dt
        );
        const hairBackAngle = stepSpring(
          springs.hairBack,
          -yaw * 0.08 * bounce + Math.sin(t * 1.45) * 0.022 * bounce,
          28,
          4.2,
          dt
        );
        const hairFrontLAngle = stepSpring(
          springs.hairFrontL,
          -roll * 0.12 - yaw * 0.06 + Math.sin(t * 2.3 + 0.5) * 0.02 * bounce,
          55,
          5.6,
          dt
        );
        const hairFrontRAngle = stepSpring(
          springs.hairFrontR,
          -roll * 0.12 - yaw * 0.06 + Math.sin(t * 2.3 + 1.4) * 0.02 * bounce,
          55,
          5.6,
          dt
        );
        const bangsAngle = stepSpring(
          springs.bangs,
          -roll * 0.09 - yaw * 0.04 + Math.sin(t * 2.6) * 0.015 * bounce,
          68,
          6.8,
          dt
        );
        const earLAngle = stepSpring(
          springs.earL,
          phys.earTwitch * 0.18 * bounce + rig.surprised * 0.08 + Math.sin(t * 1.9) * 0.018 * bounce,
          80,
          6.2,
          dt
        );
        const earRAngle = stepSpring(
          springs.earR,
          -phys.earTwitch * 0.16 * bounce - rig.surprised * 0.08 - Math.sin(t * 1.9 + 0.7) * 0.018 * bounce,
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
        const mouthOpen = Math.min(1, Math.max(rig.mouthOpen, rig.surprised * 0.72));

        // Choose active mouth layer cleanly
        let activeMouthId = '14_mouth_closed';
        if (mouthOpen > 0.52) {
          activeMouthId = '16_mouth_open_wide';
        } else if (mouthOpen > 0.14) {
          activeMouthId = '15_mouth_open_small';
        } else if (rig.mouthSmile > 0.48) {
          activeMouthId = '17_mouth_smile';
        }

        const breathY = phys.breath * 5.5 * bounce;
        const bodyRot = roll * 0.04 + yaw * 0.018;
        const headRot = roll * 0.13 + yaw * 0.025;
        const headDx = yaw * 18;
        const headDy = -pitch * 14 + phys.hairBounceY * 9;

        // Draw helper in 1024x1024 character space around (pivotX, pivotY)
        const drawPart = (
          layer: LoadedLayer,
          tx: number,
          ty: number,
          rot = 0,
          sx = 1,
          sy = 1,
          alpha = 1
        ) => {
          if (alpha <= 0.005) return;
          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
          ctx.translate(layer.pivotX + tx, layer.pivotY + ty);
          if (rot !== 0) ctx.rotate(rot);
          if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
          ctx.drawImage(layer.img, -layer.pivotX, -layer.pivotY, srcW, srcH);
          ctx.restore();
        };

        ctx.save();
        ctx.translate(centerX, centerY);
        ctx.scale(scale, scale);
        ctx.translate(-srcW / 2, -srcH / 2);

        for (const layer of layers) {
          const id = layer.id;

          if (id === '01_tail') {
            drawPart(layer, -yaw * 8, breathY * 0.6, tailAngle);
          } else if (id === '02_hair_back') {
            drawPart(layer, -headDx * 0.42, headDy * 0.45 + breathY * 0.7, hairBackAngle + headRot * 0.35);
          } else if (id === '03_body') {
            drawPart(
              layer,
              headDx * 0.22,
              breathY,
              bodyRot,
              1 - phys.breath * 0.004 * bounce,
              1 + phys.breath * 0.009 * bounce
            );
          } else if (id === '04_neck_head_base') {
            drawPart(layer, headDx, headDy + breathY * 0.8, headRot, 1 - Math.abs(yaw) * 0.028, 1);
          } else if (id === '05_blush') {
            drawPart(layer, headDx * 1.08, headDy + breathY * 0.8, headRot, 1, 1, rig.blush);
          } else if (id === '06_eye_white_L' || id === '07_eye_white_R') {
            const blink = id === '06_eye_white_L' ? blinkL : blinkR;
            const eyeAlpha = blink >= 0.65 ? 0 : Math.max(0, 1 - blink / 0.65);
            const openY = Math.max(0.02, 1 - blink * 1.15);
            drawPart(layer, headDx * 1.12, headDy + breathY * 0.8, headRot, 1, openY, eyeAlpha);
          } else if (id === '08_pupil_L' || id === '09_pupil_R') {
            const blink = id === '08_pupil_L' ? blinkL : blinkR;
            const pupilAlpha = blink >= 0.65 ? 0 : Math.max(0, 1 - blink / 0.65);
            const openY = Math.max(0.02, 1 - blink * 1.2);
            if (pupilAlpha > 0.005) {
              // Clip pupil tightly inside the squashing eye aperture so it never peeks under the eyelid
              const clipCx = layer.pivotX + headDx * 1.12;
              const clipCy = layer.pivotY + headDy + breathY * 0.8;
              ctx.save();
              ctx.translate(clipCx, clipCy);
              ctx.rotate(headRot);
              ctx.beginPath();
              ctx.ellipse(0, 0, 34, Math.max(1.5, 24 * openY), 0, 0, Math.PI * 2);
              ctx.clip();
              ctx.rotate(-headRot);
              ctx.translate(-clipCx, -clipCy);
              drawPart(
                layer,
                headDx * 1.16 + gazeX * 8.5,
                headDy + breathY * 0.8 - gazeY * 6.5,
                headRot,
                1,
                openY,
                pupilAlpha
              );
              ctx.restore();
            }
          } else if (id === '10_eyelid_L' || id === '11_eyelid_R') {
            const isLeft = id === '10_eyelid_L';
            const blink = isLeft ? blinkL : blinkR;
            // Fade out the open-eye lash texture as the eye closes so no baked iris edge peeks through
            const openLidAlpha = blink >= 0.65 ? 0 : Math.max(0, 1 - blink / 0.62);
            if (openLidAlpha > 0.005) {
              drawPart(
                layer,
                headDx * 1.14,
                headDy + breathY * 0.8 + blink * 14,
                headRot + (isLeft ? 1 : -1) * rig.mouthSmile * 0.04 * blink,
                1,
                Math.max(0.4, 1 - blink * 0.45),
                openLidAlpha
              );
            }
            // Cross-fade in clean skin-tone eyelid cover + crisp anime curved closed eyelash line
            if (blink > 0.25) {
              const closedAlpha = Math.min(1, (blink - 0.25) / 0.35);
              const eyeCx = layer.pivotX + headDx * 1.14;
              const eyeCy = layer.pivotY + 14 + headDy + breathY * 0.8;
              ctx.save();
              ctx.globalAlpha = closedAlpha;
              ctx.translate(eyeCx, eyeCy);
              ctx.rotate(headRot + (isLeft ? -0.04 : 0.04));

              // Soft skin-tone eyelid cover matching 04_neck_head_base cheek/eye socket tone
              ctx.fillStyle = '#FFE9E0';
              ctx.beginPath();
              ctx.ellipse(0, 0, 32, 22, 0, 0, Math.PI * 2);
              ctx.fill();

              // Crisp anime closed eyelash arc (happy upward wink curve when smiling, gentle curve when neutral)
              const smileCurve = rig.mouthSmile > 0.35 ? -11 : 6;
              ctx.strokeStyle = '#3B2340';
              ctx.lineWidth = 4.6;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(-24, smileCurve < 0 ? 4 : -2);
              ctx.quadraticCurveTo(0, smileCurve, 24, smileCurve < 0 ? 4 : -2);
              ctx.stroke();

              // Subtle outer wing lash flick
              ctx.lineWidth = 3.2;
              ctx.beginPath();
              if (isLeft) {
                ctx.moveTo(20, smileCurve < 0 ? 3 : -2);
                ctx.lineTo(28, smileCurve < 0 ? -2 : -6);
              } else {
                ctx.moveTo(-20, smileCurve < 0 ? 3 : -2);
                ctx.lineTo(-28, smileCurve < 0 ? -2 : -6);
              }
              ctx.stroke();

              ctx.restore();
            }
          } else if (id === '12_brow_L') {
            const browDy = -rig.surprised * 10 - rig.mouthSmile * 4 + blinkL * 3;
            drawPart(layer, headDx * 1.15, headDy + breathY * 0.8 + browDy, headRot - rig.surprised * 0.06);
          } else if (id === '13_brow_R') {
            const browDy = -rig.surprised * 10 - rig.mouthSmile * 4 + blinkR * 3;
            drawPart(layer, headDx * 1.15, headDy + breathY * 0.8 + browDy, headRot + rig.surprised * 0.06);
          } else if (
            id === '14_mouth_closed' ||
            id === '15_mouth_open_small' ||
            id === '16_mouth_open_wide' ||
            id === '17_mouth_smile'
          ) {
            if (id === activeMouthId) {
              const mScaleY =
                id === '16_mouth_open_wide'
                  ? 0.88 + mouthOpen * 0.26
                  : id === '15_mouth_open_small'
                    ? 0.85 + mouthOpen * 0.35
                    : 1;
              drawPart(layer, headDx * 1.15, headDy + breathY * 0.8, headRot, 1, mScaleY);
            }
          } else if (id === '18_hair_front_L') {
            drawPart(layer, headDx * 1.2, headDy + breathY * 0.85, headRot + hairFrontLAngle);
          } else if (id === '19_hair_front_R') {
            drawPart(layer, headDx * 1.2, headDy + breathY * 0.85, headRot + hairFrontRAngle);
          } else if (id === '20_bangs_center') {
            drawPart(layer, headDx * 1.24, headDy + breathY * 0.85, headRot + bangsAngle);
          } else if (id === '21_ear_L') {
            drawPart(
              layer,
              -headDx * 0.42,
              headDy * 0.45 + breathY * 0.7,
              hairBackAngle + headRot * 0.35 + earLAngle
            );
          } else if (id === '22_ear_R') {
            drawPart(
              layer,
              -headDx * 0.42,
              headDy * 0.45 + breathY * 0.7,
              hairBackAngle + headRot * 0.35 + earRAngle
            );
          } else if (id === '23_tiara_crown') {
            const floatY = Math.sin(t * 2.5) * 8.5 * bounce;
            drawPart(layer, headDx * 1.28, headDy + breathY * 0.75 + floatY, headRot * 0.7 + tiaraSway);
          } else {
            drawPart(layer, headDx, headDy + breathY * 0.8, headRot);
          }
        }

        // Subtle orbiting 4-point star sparkles around floating tiara
        const sparkleIntensity = 0.22 + rig.sparkle * 0.75;
        const tiaraX = 512 + headDx * 1.28;
        const tiaraY = 92 + headDy + Math.sin(t * 2.5) * 8.5 * bounce;
        const stars = [
          { angle: t * 0.9, rx: 145, ry: 28, r: 10, color: '#FDE68A' },
          { angle: t * 0.9 + 2.1, rx: 170, ry: 36, r: 8, color: '#93C5FD' },
          { angle: t * 0.9 + 4.2, rx: 135, ry: 30, r: 9, color: '#F9A8D4' },
        ];
        for (const s of stars) {
          const sx = tiaraX + Math.cos(s.angle) * s.rx;
          const sy = tiaraY + Math.sin(s.angle) * s.ry;
          const pulse = 0.55 + 0.45 * Math.sin(t * 3.4 + s.angle);
          drawFourPointStar(ctx, sx, sy, s.r * (0.8 + rig.sparkle * 0.45), s.r * 0.28, s.color, pulse * sparkleIntensity);
        }

        ctx.restore();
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
