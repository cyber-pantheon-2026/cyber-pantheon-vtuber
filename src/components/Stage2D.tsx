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

// Calibrated normalized coordinates on 848x1264 gemini_concept_v2.png
const FACE_CAL = {
  eyeRightU: 391 / 848, // viewer's left (rose-pink)
  eyeLeftU: 457 / 848,  // viewer's right (amber-gold)
  eyeV: 212 / 1264,
  eyeW: 38 / 848,
  eyeH: 25 / 1264,
  mouthU: 424 / 848,
  mouthV: 248 / 1264,
  cheekRightU: 378 / 848,
  cheekLeftU: 470 / 848,
  cheekV: 232 / 1264,
  tiaraU: 424 / 848,
  tiaraV: 52 / 1264,
  neckV: 275 / 1264,
};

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
  const charImgRef = useRef<HTMLImageElement | null>(null);
  const physRef = useRef(createPhysicsState());
  const propsRef = useRef({ physicsBounce, background, camera });
  propsRef.current = { physicsBounce, background, camera };

  // Load Gemini RGBA portrait
  useEffect(() => {
    const img = new Image();
    img.src = './assets/gemini_concept_v2.png';
    img.onload = () => {
      charImgRef.current = img;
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
        panX: Math.max(-0.5, Math.min(0.5, startPanX + dx)),
        panY: Math.max(-0.5, Math.min(0.5, startPanY + dy)),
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
      const nextZoom = Math.max(0.55, Math.min(2.4, propsRef.current.camera.zoom + delta));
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

  // Main render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    const render = (now: number) => {
      const dt = (now - lastTime) / 1000;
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

      const charImg = charImgRef.current;
      if (charImg) {
        const imgAspect = charImg.width / charImg.height;
        // Frame upper-to-full body nicely like VTube Studio (default zoom frames waist-up/full)
        const baseH = ch * 1.18 * cam.zoom;
        const baseW = baseH * imgAspect;
        const centerX = cw * (0.5 + cam.panX);
        const centerY = ch * (0.56 + cam.panY);

        const breathY = phys.breath * (ch * 0.006) * bounce;
        const breathScaleY = 1 + phys.breath * 0.008 * bounce;
        const breathScaleX = 1 - phys.breath * 0.004 * bounce;
        const headShiftX = phys.smoothedYaw * baseW * 0.028;
        const headShiftY = -phys.smoothedPitch * baseH * 0.022 + phys.hairBounceY * baseH * 0.015;
        const tiltRad = phys.smoothedRoll * 0.12 + phys.smoothedYaw * 0.03;

        ctx.save();
        ctx.translate(centerX, centerY + breathY);
        ctx.rotate(tiltRad);
        ctx.scale(breathScaleX, breathScaleY);

        // Smooth continuous 2.5D Live2D-style horizontal mesh deformation (zero seams on green screen)
        const slices = 32;
        const srcSliceH = charImg.height / slices;
        const dstSliceH = baseH / slices;

        const smoothstep = (edge0: number, edge1: number, x: number) => {
          const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
          return t * t * (3 - 2 * t);
        };

        for (let i = 0; i < slices; i++) {
          const v = (i + 0.5) / slices;
          const tiaraWeight = 1 - smoothstep(0.05, 0.11, v);
          const bodyT = smoothstep(FACE_CAL.neckV - 0.03, 0.95, v);

          const offsetX =
            headShiftX * (1 + tiaraWeight * 0.12 - bodyT * 0.68) +
            phys.hairSwayX * baseW * (0.008 + tiaraWeight * 0.006 + Math.sin(bodyT * Math.PI) * 0.016);
          const offsetY =
            headShiftY * (1 + tiaraWeight * 0.06 - bodyT * 0.8) +
            tiaraWeight * Math.sin(phys.time * 2.6) * baseH * 0.005 * bounce;
          const sliceScaleX =
            1 - Math.abs(phys.smoothedYaw) * 0.03 * (1 - bodyT) + Math.sin(bodyT * Math.PI) * phys.breath * 0.005;

          const dw = baseW * sliceScaleX;
          const dx = -dw / 2 + offsetX;
          const dy = -baseH / 2 + i * dstSliceH + offsetY;

          ctx.drawImage(
            charImg,
            0,
            Math.max(0, i * srcSliceH - 1),
            charImg.width,
            srcSliceH + 2.5,
            dx,
            dy - 0.8,
            dw,
            dstSliceH + 2.6
          );
        }

        // Compute calibrated face anchor in local character space
        const headLocalX = headShiftX + phys.hairSwayX * baseW * 0.008;
        const headLocalY = headShiftY;
        const faceScaleX = 1 - Math.abs(phys.smoothedYaw) * 0.035;
        const toLocalX = (u: number) => (u - 0.5) * baseW * faceScaleX + headLocalX;
        const toLocalY = (v: number) => (v - 0.5) * baseH + headLocalY;

        // 2. Soft cheek blush overlay
        if (rig.blush > 0.02) {
          const blushR = baseW * 0.036;
          for (const u of [FACE_CAL.cheekRightU, FACE_CAL.cheekLeftU]) {
            const bx = toLocalX(u);
            const by = toLocalY(FACE_CAL.cheekV);
            const grad = ctx.createRadialGradient(bx, by, 1, bx, by, blushR);
            grad.addColorStop(0, `rgba(251, 114, 153, ${0.46 * rig.blush})`);
            grad.addColorStop(1, 'rgba(251, 114, 153, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.ellipse(bx, by, blushR * 1.2, blushR * 0.75, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // 3. Dynamic eye blink + starlight gaze glint (Right = rose-pink, Left = amber-gold)
        const blinkRight = Math.min(1, Math.max(rig.eyeBlinkRight, phys.autoBlink));
        const blinkLeft = Math.min(1, Math.max(rig.eyeBlinkLeft, phys.autoBlink));

        const eyes = [
          {
            u: FACE_CAL.eyeRightU,
            blink: blinkRight,
            tint: '#FF9EC2',
            isRight: true,
          },
          {
            u: FACE_CAL.eyeLeftU,
            blink: blinkLeft,
            tint: '#FFE08A',
            isRight: false,
          },
        ];

        for (const eye of eyes) {
          const ex = toLocalX(eye.u);
          const ey = toLocalY(FACE_CAL.eyeV);
          const ew = FACE_CAL.eyeW * baseW * faceScaleX;
          const eh = FACE_CAL.eyeH * baseH;

          // Subtle gaze sparkle glint when eye is open
          if (eye.blink < 0.65) {
            const gx = ex + rig.eyeLookX * ew * 0.14;
            const gy = ey - rig.eyeLookY * eh * 0.14;
            const glintAlpha = (1 - eye.blink) * (0.35 + rig.sparkle * 0.45);
            drawFourPointStar(ctx, gx - ew * 0.14, gy - eh * 0.14, ew * 0.15, ew * 0.05, '#FFFFFF', glintAlpha);
            drawFourPointStar(ctx, gx + ew * 0.16, gy + eh * 0.16, ew * 0.09, ew * 0.03, eye.tint, glintAlpha * 0.85);
          }

          // Smooth eyelid blink mask + curved anime lash arc
          if (eye.blink > 0.04) {
            const lidH = eh * 1.15 * eye.blink;
            ctx.save();
            ctx.fillStyle = '#FCEAE4';
            ctx.beginPath();
            ctx.ellipse(ex, ey - eh * 0.5 + lidH * 0.48, ew * 0.58, Math.max(2, lidH * 0.65), 0, 0, Math.PI * 2);
            ctx.fill();

            // Upper lash curve descending
            ctx.strokeStyle = '#3B2838';
            ctx.lineWidth = Math.max(1.8, baseW * 0.0042);
            ctx.lineCap = 'round';
            const lashY = ey - eh * 0.42 + eh * 0.65 * eye.blink;
            const smileCurve = rig.mouthSmile * eh * 0.22 * eye.blink;
            ctx.beginPath();
            ctx.moveTo(ex - ew * 0.48, lashY + smileCurve * 0.5);
            ctx.quadraticCurveTo(ex, lashY - smileCurve - eh * 0.08 * (1 - eye.blink), ex + ew * 0.48, lashY + smileCurve * 0.5);
            ctx.stroke();
            ctx.restore();
          }
        }

        // 4. Dynamic natural anime mouth (STRICTLY NO :3 cat mouth!)
        const mouthOpen = Math.min(1, Math.max(rig.mouthOpen, rig.surprised * 0.72));
        const mx = toLocalX(FACE_CAL.mouthU);
        const my = toLocalY(FACE_CAL.mouthV);
        const mw = baseW * 0.028 * faceScaleX;

        if (mouthOpen > 0.06 || rig.mouthSmile > 0.45) {
          ctx.save();
          // Soft skin cover over static resting line
          ctx.fillStyle = '#FCEAE4';
          ctx.beginPath();
          ctx.ellipse(mx, my, mw * 0.82, Math.max(3, baseH * 0.007), 0, 0, Math.PI * 2);
          ctx.fill();

          if (mouthOpen > 0.08) {
            const mh = baseH * (0.005 + mouthOpen * 0.015);
            const widthScale = rig.surprised > 0.5 ? 0.62 : 0.75 + rig.mouthSmile * 0.35;
            // Inner mouth
            ctx.fillStyle = '#9E475C';
            ctx.beginPath();
            ctx.ellipse(mx, my + mh * 0.22, mw * widthScale * 0.65, mh * 0.78, 0, 0, Math.PI * 2);
            ctx.fill();
            // Soft tongue highlight
            ctx.fillStyle = '#F28CA3';
            ctx.beginPath();
            ctx.ellipse(mx, my + mh * 0.52, mw * widthScale * 0.42, mh * 0.36, 0, 0, Math.PI * 2);
            ctx.fill();
            // Crisp upper anime mouth outline
            ctx.strokeStyle = '#6B3647';
            ctx.lineWidth = Math.max(1.2, baseW * 0.0022);
            ctx.beginPath();
            ctx.ellipse(mx, my + mh * 0.22, mw * widthScale * 0.65, mh * 0.78, 0, 0, Math.PI * 2);
            ctx.stroke();
          } else {
            // Gentle happy anime curve smile (never :3)
            const curveDepth = baseH * (0.003 + rig.mouthSmile * 0.005);
            ctx.strokeStyle = '#6B3647';
            ctx.lineWidth = Math.max(1.4, baseW * 0.0024);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(mx - mw * 0.55, my - curveDepth * 0.25);
            ctx.quadraticCurveTo(mx, my + curveDepth, mx + mw * 0.55, my - curveDepth * 0.25);
            ctx.stroke();
          }
          ctx.restore();
        }

        // 5. Orbiting champagne-gold four-pointed star sparkles around floating tiara & hair
        const sparkleIntensity = 0.25 + rig.sparkle * 0.75;
        const tiaraX = toLocalX(FACE_CAL.tiaraU);
        const tiaraY = toLocalY(FACE_CAL.tiaraV);
        const stars = [
          { angle: phys.time * 0.9, rx: baseW * 0.24, ry: baseH * 0.045, r: baseW * 0.016, color: '#FDE68A' },
          { angle: phys.time * 0.9 + 2.1, rx: baseW * 0.28, ry: baseH * 0.06, r: baseW * 0.013, color: '#93C5FD' },
          { angle: phys.time * 0.9 + 4.2, rx: baseW * 0.22, ry: baseH * 0.05, r: baseW * 0.014, color: '#F9A8D4' },
          { angle: -phys.time * 0.7 + 1.0, rx: baseW * 0.34, ry: baseH * 0.14, r: baseW * 0.012, color: '#DDD6FE' },
        ];
        for (const s of stars) {
          const sx = tiaraX + Math.cos(s.angle) * s.rx;
          const sy = tiaraY + baseH * 0.04 + Math.sin(s.angle) * s.ry;
          const pulse = 0.55 + 0.45 * Math.sin(phys.time * 3.5 + s.angle);
          drawFourPointStar(ctx, sx, sy, s.r * (0.8 + rig.sparkle * 0.5), s.r * 0.28, s.color, pulse * sparkleIntensity);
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
