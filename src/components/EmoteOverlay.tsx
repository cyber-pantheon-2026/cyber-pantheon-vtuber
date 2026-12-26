import React from 'react';
import { CameraConfig, ExpressionPresetId, StudioMode } from '../types';

interface EmoteOverlayProps {
  preset: ExpressionPresetId;
  camera?: CameraConfig;
  studioMode?: StudioMode;
}

export const EmoteOverlay: React.FC<EmoteOverlayProps> = ({ preset, camera, studioMode = '3d' }) => {
  if (preset === 'neutral') return null;

  const panX = camera?.panX ?? 0;
  const panY = camera?.panY ?? 0;
  const zoom = camera?.zoom ?? 1;
  const clampedScale = Math.max(0.55, Math.min(1.65, studioMode === '2d' ? zoom * 0.78 : zoom));

  // In 2D 1024x1792 full-body portrait, head sits at -32% from center -> lock emotes mathematically to head!
  const anchorStyle: React.CSSProperties =
    studioMode === '2d'
      ? {
          top: `${50 + panY * 100 - 31 * zoom}%`,
          left: `${50 + panX * 100}%`,
          transform: `translate(-50%, -50%) scale(${clampedScale})`,
        }
      : {
          transform: `translate(calc(-50% + ${panX * 100}%), calc(-50% + ${panY * 100}%)) scale(${clampedScale})`,
        };

  return (
    <div className={`emote-overlay emote-${preset}`} data-testid="emote-overlay" aria-hidden="true">
      <div className="emote-anchor" style={anchorStyle}>
      {preset === 'smile' && (
        <>
          <svg className="emote-item emote-star-1" viewBox="0 0 48 48" width="34" height="34">
            <path
              d="M24 2 L28.5 18.5 L45 23 L28.5 27.5 L24 44 L19.5 27.5 L3 23 L19.5 18.5 Z"
              fill="#FDE68A"
              stroke="#F59E0B"
              strokeWidth="2"
            />
          </svg>
          <svg className="emote-item emote-note-1" viewBox="0 0 48 48" width="32" height="32">
            <path
              d="M18 35 V12 L38 8 V30"
              fill="none"
              stroke="#FB7299"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <ellipse cx="14" cy="36" rx="6" ry="4.5" fill="#FB7299" />
            <ellipse cx="34" cy="31" rx="6" ry="4.5" fill="#FB7299" />
          </svg>
        </>
      )}

      {preset === 'wink' && (
        <>
          <svg className="emote-item emote-heart-1" viewBox="0 0 48 48" width="40" height="40">
            <path
              d="M24 41 C24 41 6 29.5 6 16.8 C6 10.8 10.6 6.5 16 6.5 C19.8 6.5 22.7 8.8 24 11.5 C25.3 8.8 28.2 6.5 32 6.5 C37.4 6.5 42 10.8 42 16.8 C42 29.5 24 41 24 41 Z"
              fill="#FF7AA2"
              stroke="#FFFFFF"
              strokeWidth="2.5"
            />
          </svg>
          <svg className="emote-item emote-star-2" viewBox="0 0 48 48" width="28" height="28">
            <path
              d="M24 3 L28 19 L44 23 L28 27 L24 43 L20 27 L4 23 L20 19 Z"
              fill="#FBBF24"
              stroke="#FFFFFF"
              strokeWidth="2"
            />
          </svg>
        </>
      )}

      {preset === 'surprised' && (
        <>
          <svg className="emote-item emote-sweat" viewBox="0 0 40 56" width="36" height="50">
            <path
              d="M20 4 C20 4 35 26 35 37 C35 45.5 28.3 52 20 52 C11.7 52 5 45.5 5 37 C5 26 20 4 20 4 Z"
              fill="#7DD3FC"
              stroke="#0284C7"
              strokeWidth="2.8"
            />
            <ellipse cx="14" cy="35" rx="3.5" ry="6" fill="#FFFFFF" opacity="0.85" transform="rotate(-14 14 35)" />
          </svg>
          <svg className="emote-item emote-bang" viewBox="0 0 48 56" width="38" height="44">
            <path
              d="M21 6 L27 6 L25.5 34 L22.5 34 Z"
              fill="#FDE047"
              stroke="#DC2626"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <circle cx="24" cy="45" r="4.5" fill="#FDE047" stroke="#DC2626" strokeWidth="2.5" />
          </svg>
        </>
      )}

      {preset === 'blush' && (
        <>
          <div className="emote-blush-glow" />
          <svg className="emote-item emote-heart-1" viewBox="0 0 48 48" width="34" height="34">
            <path
              d="M24 41 C24 41 6 29.5 6 16.8 C6 10.8 10.6 6.5 16 6.5 C19.8 6.5 22.7 8.8 24 11.5 C25.3 8.8 28.2 6.5 32 6.5 C37.4 6.5 42 10.8 42 16.8 C42 29.5 24 41 24 41 Z"
              fill="#FB7185"
              stroke="#FFF1F2"
              strokeWidth="2.4"
            />
          </svg>
          <svg className="emote-item emote-heart-2" viewBox="0 0 48 48" width="26" height="26">
            <path
              d="M24 41 C24 41 6 29.5 6 16.8 C6 10.8 10.6 6.5 16 6.5 C19.8 6.5 22.7 8.8 24 11.5 C25.3 8.8 28.2 6.5 32 6.5 C37.4 6.5 42 10.8 42 16.8 C42 29.5 24 41 24 41 Z"
              fill="#FDA4AF"
              stroke="#FFF1F2"
              strokeWidth="2.4"
            />
          </svg>
        </>
      )}

      {preset === 'hype' && (
        <>
          <svg className="emote-item emote-star-1" viewBox="0 0 48 48" width="44" height="44">
            <path
              d="M24 2 L28.5 18.5 L45 23 L28.5 27.5 L24 44 L19.5 27.5 L3 23 L19.5 18.5 Z"
              fill="#FBBF24"
              stroke="#FFFFFF"
              strokeWidth="2.4"
            />
          </svg>
          <svg className="emote-item emote-star-2" viewBox="0 0 48 48" width="34" height="34">
            <path
              d="M24 2 L28.5 18.5 L45 23 L28.5 27.5 L24 44 L19.5 27.5 L3 23 L19.5 18.5 Z"
              fill="#FB7299"
              stroke="#FFFFFF"
              strokeWidth="2.4"
            />
          </svg>
          <svg className="emote-item emote-star-3" viewBox="0 0 48 48" width="26" height="26">
            <path
              d="M24 2 L28.5 18.5 L45 23 L28.5 27.5 L24 44 L19.5 27.5 L3 23 L19.5 18.5 Z"
              fill="#60A5FA"
              stroke="#FFFFFF"
              strokeWidth="2.2"
            />
          </svg>
        </>
      )}

      {preset === 'gloom' && (
        <div className="emote-gloom-veil">
          <svg className="emote-gloom-lines" viewBox="0 0 260 120" width="240" height="110">
            <line x1="36" y1="8" x2="36" y2="96" stroke="#60A5FA" strokeWidth="5" strokeLinecap="round" opacity="0.72" />
            <line x1="72" y1="18" x2="72" y2="112" stroke="#818CF8" strokeWidth="4" strokeLinecap="round" opacity="0.65" />
            <line x1="188" y1="14" x2="188" y2="104" stroke="#818CF8" strokeWidth="4" strokeLinecap="round" opacity="0.65" />
            <line x1="224" y1="6" x2="224" y2="92" stroke="#60A5FA" strokeWidth="5" strokeLinecap="round" opacity="0.72" />
          </svg>
        </div>
      )}

      {preset === 'angry' && (
        <svg className="emote-item emote-anger-vein" viewBox="0 0 56 56" width="46" height="46">
          <path
            d="M12 22 C18 22 22 18 22 12 M34 12 C34 18 38 22 44 22 M12 34 C18 34 22 38 22 44 M34 44 C34 38 38 34 44 34"
            fill="none"
            stroke="#EF4444"
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          <path
            d="M12 22 C18 22 22 18 22 12 M34 12 C34 18 38 22 44 22 M12 34 C18 34 22 38 22 44 M34 44 C34 38 38 34 44 34"
            fill="none"
            stroke="#FECACA"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      )}
      </div>
    </div>
  );
};
