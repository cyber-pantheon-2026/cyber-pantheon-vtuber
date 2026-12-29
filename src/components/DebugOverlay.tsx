import React, { useEffect, useRef } from 'react';
import { BodyPoseConfig, FaceRigState, TrackingSource } from '../types';

interface DebugOverlayProps {
  visible: boolean;
  trackingSource: TrackingSource;
  rigRef: React.MutableRefObject<FaceRigState>;
  bodyPose: BodyPoseConfig;
  videoEl: HTMLVideoElement | null;
}

/**
 * Wave 4 On-Canvas Toggleable Debug Viewer:
 * Overlays Live Camera Feed + real-time Face & Body Joint Landmark Skeleton directly over the model canvas!
 */
export const DebugOverlay: React.FC<DebugOverlayProps> = ({
  visible,
  trackingSource,
  rigRef,
  bodyPose,
  videoEl,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!visible) return undefined;
    let rafId = 0;

    const draw = () => {
      const c = canvasRef.current;
      if (c) {
        const ctx = c.getContext('2d');
        if (ctx) {
          const w = c.width;
          const h = c.height;
          ctx.clearRect(0, 0, w, h);

          // 1. Live Camera Feed background (mirrored) when webcam is active
          if (videoEl && videoEl.readyState >= 2) {
            ctx.save();
            ctx.translate(w, 0);
            ctx.scale(-1, 1);
            ctx.globalAlpha = 0.72;
            ctx.drawImage(videoEl, 0, 0, w, h);
            ctx.restore();
          } else {
            ctx.fillStyle = 'rgba(8, 12, 28, 0.78)';
            ctx.fillRect(0, 0, w, h);
          }

          // 2. Real-time Face & Body Joint Landmark Skeleton
          const rig = rigRef.current;
          const cx = w * 0.5 + rig.headYaw * 24;
          const cy = h * 0.34 - rig.headPitch * 16;

          ctx.save();
          // Torso & Arm Skeleton
          const shoulderY = h * 0.62;
          const hipY = h * 0.92;
          const lShoulderX = w * 0.5 - 32 + bodyPose.bodyLeanX * 14;
          const rShoulderX = w * 0.5 + 32 + bodyPose.bodyLeanX * 14;
          const lHandX = lShoulderX - 24;
          const lHandY = shoulderY + 34 - bodyPose.leftArmRaise * 64;
          const rHandX = rShoulderX + 24;
          const rHandY = shoulderY + 34 - bodyPose.rightArmRaise * 64;

          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(cx, cy + 16);
          ctx.lineTo(w * 0.5, shoulderY);
          ctx.lineTo(w * 0.5, hipY);
          ctx.moveTo(lHandX, lHandY);
          ctx.lineTo(lShoulderX, shoulderY);
          ctx.lineTo(rShoulderX, shoulderY);
          ctx.lineTo(rHandX, rHandY);
          ctx.stroke();

          // Face contour & eye/mouth landmarks
          ctx.strokeStyle = '#a78bfa';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(cx, cy, 22, 26, rig.headRoll * 0.5, 0, Math.PI * 2);
          ctx.stroke();

          const joints: Array<[number, number, string]> = [
            [cx - 9, cy - 4, rig.eyeBlinkRight > 0.5 ? '#f43f5e' : '#4ade80'],
            [cx + 9, cy - 4, rig.eyeBlinkLeft > 0.5 ? '#f43f5e' : '#4ade80'],
            [cx, cy + 2, '#facc15'],
            [cx, cy + 11 + rig.mouthOpen * 6, '#fb7185'],
            [lShoulderX, shoulderY, '#38bdf8'],
            [rShoulderX, shoulderY, '#38bdf8'],
            [lHandX, lHandY, '#fde047'],
            [rHandX, rHandY, '#fde047'],
          ];
          for (const [jx, jy, col] of joints) {
            ctx.fillStyle = col;
            ctx.beginPath();
            ctx.arc(jx, jy, 3.2, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.fillStyle = '#e2e8f0';
          ctx.font = '600 10px ui-monospace, monospace';
          ctx.fillText(
            `SRC:${trackingSource.toUpperCase()} Y:${rig.headYaw.toFixed(2)} P:${rig.headPitch.toFixed(2)} M:${rig.mouthOpen.toFixed(2)}`,
            8,
            14
          );
          ctx.restore();
        }
      }
      rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [visible, trackingSource, rigRef, bodyPose, videoEl]);

  if (!visible) return null;

  return (
    <div
      data-testid="debug-viewer-overlay"
      style={{
        position: 'absolute',
        top: 12,
        left: 12,
        zIndex: 45,
        width: 224,
        borderRadius: 12,
        overflow: 'hidden',
        border: '1px solid rgba(56, 189, 248, 0.55)',
        background: 'rgba(6, 10, 24, 0.85)',
        boxShadow: '0 10px 28px rgba(0,0,0,0.55)',
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          padding: '4px 8px',
          fontSize: 10,
          fontWeight: 700,
          color: '#38bdf8',
          background: 'rgba(15, 23, 42, 0.9)',
          borderBottom: '1px solid rgba(56, 189, 248, 0.25)',
        }}
      >
        🎥 LIVE CAMERA & JOINT TRACKING DEBUG
      </div>
      <canvas ref={canvasRef} width={224} height={152} style={{ display: 'block', width: '100%', height: 'auto' }} />
    </div>
  );
};
