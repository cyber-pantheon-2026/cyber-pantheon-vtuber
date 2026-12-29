import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Box,
  Bug,
  Camera,
  ChevronDown,
  Download,
  Image as ImageIcon,
  Layers,
  MousePointer2,
  Play,
  Radio,
  RotateCcw,
  Sliders,
  Sparkles,
  Upload,
  Video,
} from 'lucide-react';
import {
  ActionPresetId,
  BackgroundConfig,
  BackgroundMode,
  CameraConfig,
  CharacterId,
  DebugConfig,
  DEFAULT_BACKGROUND,
  DEFAULT_CAMERA,
  DEFAULT_DEBUG,
  DEFAULT_EXTRAS,
  DEFAULT_OVERRIDES,
  DEFAULT_RIG,
  EXPRESSION_PRESETS,
  ExpressionOverrides,
  ExpressionPresetId,
  FaceRigState,
  Locale,
  OutfitId,
  PetOutfitId,
  PropId,
  ShaderPresetId,
  ShadingMode,
  StudioExtrasConfig,
  StudioMode,
  TrackingSource,
} from '../types';
import { Translations } from '../i18n';
import {
  computeDemoRig,
  computeMouseRig,
  startWebcamFaceTracking,
  WebcamTrackerHandle,
} from '../engine/tracking';
import { generateRoomId, ObsHostBroadcaster, SyncStatus } from '../engine/obsSync';
import { Stage2D } from './Stage2D';
import { Stage3D } from './Stage3D';
import { EmoteOverlay } from './EmoteOverlay';
import { DebugOverlay } from './DebugOverlay';
import { ObsModal } from './ObsModal';

interface StudioWorkspaceProps {
  t: Translations;
  locale: Locale;
  onLocaleChange: (l: Locale) => void;
  studioMode: StudioMode;
  onStudioModeChange: (m: StudioMode) => void;
  character: CharacterId;
  onBackToLauncher: () => void;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
}

type MobileTab = 'track' | 'expr' | 'bg' | 'cam';

export const StudioWorkspace: React.FC<StudioWorkspaceProps> = ({
  t,
  locale,
  onLocaleChange,
  studioMode,
  onStudioModeChange,
  character,
  onBackToLauncher,
  canInstallPwa,
  onInstallPwa,
}) => {
  const [trackingSource, setTrackingSource] = useState<TrackingSource>('mouse');
  const [webcamBusy, setWebcamBusy] = useState(false);
  const [webcamNotice, setWebcamNotice] = useState<string | null>(null);

  const [overrides, setOverrides] = useState<ExpressionOverrides>({ ...DEFAULT_OVERRIDES });
  const [activePreset, setActivePreset] = useState<ExpressionPresetId>('neutral');
  const [background, setBackground] = useState<BackgroundConfig>({ ...DEFAULT_BACKGROUND });
  const [camera, setCamera] = useState<CameraConfig>({ ...DEFAULT_CAMERA });
  const [debug, setDebug] = useState<DebugConfig>({ ...DEFAULT_DEBUG });
  const [extras, setExtras] = useState<StudioExtrasConfig>({ ...DEFAULT_EXTRAS });
  const [debugOpen, setDebugOpen] = useState(true);
  const [rightTab, setRightTab] = useState<'expr' | 'stage' | 'wardrobe' | 'debug'>('stage');
  const [rightSubTab, setRightSubTab] = useState<string>('cam');
  const [rebindingId, setRebindingId] = useState<string | null>(null);
  const [hotkeys, setHotkeys] = useState<Record<string, string>>(() => {
    const defaults: Record<string, string> = {
      'expr:neutral': '1',
      'expr:smile': '2',
      'expr:wink': '3',
      'expr:surprised': '4',
      'expr:blush': '5',
      'expr:hype': '6',
      'expr:gloom': '7',
      'expr:angry': '8',
      'act:wave': 'q',
      'act:bounce': 'w',
      'act:cheer': 'e',
      'act:nod': 'r',
      'act:spin': 't',
    };
    try {
      const saved = localStorage.getItem('cp-vtuber-hotkeys-v4');
      if (saved) return { ...defaults, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return defaults;
  });

  const [roomId, setRoomId] = useState<string>(() => generateRoomId());
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');
  const [obsOpen, setObsOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<MobileTab>('expr');
  const [customModelUrl, setCustomModelUrl] = useState<string | null>(null);
  const [customModelName, setCustomModelName] = useState<string | null>(null);
  const modelInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (customModelUrl) URL.revokeObjectURL(customModelUrl);
    };
  }, [customModelUrl]);

  const handleModelFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const nextUrl = URL.createObjectURL(file);
    setCustomModelUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextUrl;
    });
    setCustomModelName(file.name);
    e.target.value = '';
  };

  const handleResetCustomModel = () => {
    setCustomModelUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setCustomModelName(null);
  };

  // High-frequency refs so render loop runs at 60fps without React re-renders
  const baseRigRef = useRef<FaceRigState>({ ...DEFAULT_RIG });
  const combinedRigRef = useRef<FaceRigState>({ ...DEFAULT_RIG });
  const overridesRef = useRef<ExpressionOverrides>(overrides);
  overridesRef.current = overrides;
  const activePresetRef = useRef<ExpressionPresetId>(activePreset);
  activePresetRef.current = activePreset;
  const studioMetaRef = useRef({ studioMode, character, background, camera, extras });
  studioMetaRef.current = { studioMode, character, background, camera, extras };

  const webcamHandleRef = useRef<WebcamTrackerHandle | null>(null);
  const broadcasterRef = useRef<ObsHostBroadcaster | null>(null);

  // OBS Host Broadcaster lifecycle
  useEffect(() => {
    const host = new ObsHostBroadcaster(roomId, setSyncStatus);
    broadcasterRef.current = host;
    return () => {
      host.destroy();
      broadcasterRef.current = null;
    };
  }, [roomId]);

  // Mouse tracking listener
  useEffect(() => {
    if (trackingSource !== 'mouse') return;
    const onMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      baseRigRef.current = computeMouseRig(nx, ny);
    };
    window.addEventListener('pointermove', onMove);
    return () => window.removeEventListener('pointermove', onMove);
  }, [trackingSource]);

  // Demo tracking loop
  useEffect(() => {
    if (trackingSource !== 'demo') return;
    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      baseRigRef.current = computeDemoRig((now - start) / 1000);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [trackingSource]);

  // Stop webcam when leaving webcam mode or unmounting
  useEffect(() => {
    return () => {
      if (webcamHandleRef.current) {
        webcamHandleRef.current.stop();
        webcamHandleRef.current = null;
      }
    };
  }, []);

  const handleSelectTracking = useCallback(
    async (src: TrackingSource) => {
      setWebcamNotice(null);
      if (src !== 'webcam') {
        if (webcamHandleRef.current) {
          webcamHandleRef.current.stop();
          webcamHandleRef.current = null;
        }
        setTrackingSource(src);
        return;
      }

      setWebcamBusy(true);
      const handle = await startWebcamFaceTracking(
        (rig) => {
          baseRigRef.current = rig;
        },
        () => {
          setWebcamNotice(t.trackingWebcamFallback);
          setTrackingSource('mouse');
        }
      );
      setWebcamBusy(false);

      if (handle) {
        webcamHandleRef.current = handle;
        setTrackingSource('webcam');
      }
    },
    [t.trackingWebcamFallback]
  );

  // Merge base rig + expression overrides + broadcast to OBS Receiver at ~35fps
  useEffect(() => {
    let rafId = 0;
    const loop = () => {
      const base = baseRigRef.current;
      const ov = overridesRef.current;
      const merged: FaceRigState = {
        headYaw: base.headYaw,
        headPitch: base.headPitch,
        headRoll: base.headRoll,
        eyeLookX: base.eyeLookX,
        eyeLookY: base.eyeLookY,
        eyeBlinkLeft: Math.min(1, Math.max(base.eyeBlinkLeft, ov.blinkLeft)),
        eyeBlinkRight: Math.min(1, Math.max(base.eyeBlinkRight, ov.blinkRight)),
        mouthOpen: Math.min(1, Math.max(base.mouthOpen, ov.mouthOpen)),
        mouthSmile: Math.min(1, Math.max(base.mouthSmile, ov.smile)),
        surprised: Math.min(1, Math.max(base.surprised, ov.surprised)),
        blush: Math.min(1, Math.max(base.blush, ov.blush)),
        sparkle: Math.min(1, Math.max(base.sparkle, ov.sparkle)),
        angry: ov.angry ?? 0,
        gloom: ov.gloom ?? 0,
        activePreset: activePresetRef.current,
      };
      combinedRigRef.current = merged;

      if (broadcasterRef.current) {
        const meta = studioMetaRef.current;
        broadcasterRef.current.send({
          type: 'state',
          timestamp: Date.now(),
          studioMode: meta.studioMode,
          character: meta.character,
          rig: merged,
          physicsBounce: ov.physicsBounce,
          background: meta.background,
          camera: meta.camera,
          extras: meta.extras,
        });
      }

      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Apply expression preset
  const applyPreset = useCallback((id: ExpressionPresetId) => {
    setActivePreset(id);
    setOverrides((prev) => ({
      ...prev,
      ...EXPRESSION_PRESETS[id],
    }));
  }, []);

  const toggleAction = useCallback((act: ActionPresetId) => {
    setExtras((prev) => ({ ...prev, action: prev.action === act ? 'none' : act }));
  }, []);

  // Custom Rebindable Keyboard Hotkeys (Expressions + Actions!)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toLowerCase();
      if (rebindingId) {
        e.preventDefault();
        if (key !== 'escape') {
          setHotkeys((prev) => {
            const next = { ...prev, [rebindingId]: key };
            try {
              localStorage.setItem('cp-vtuber-hotkeys-v4', JSON.stringify(next));
            } catch {
              // ignore
            }
            return next;
          });
        }
        setRebindingId(null);
        return;
      }
      for (const [bindId, boundKey] of Object.entries(hotkeys)) {
        if (boundKey.toLowerCase() === key) {
          if (bindId.startsWith('expr:')) {
            applyPreset(bindId.slice(5) as ExpressionPresetId);
          } else if (bindId.startsWith('act:')) {
            toggleAction(bindId.slice(4) as ActionPresetId);
          }
          break;
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [applyPreset, toggleAction, hotkeys, rebindingId]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setBackground((prev) => ({ ...prev, mode: 'image', imageDataUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const presetList: { id: ExpressionPresetId; keyNum: string; label: string }[] = [
    { id: 'neutral', keyNum: '1', label: t.presetNeutral },
    { id: 'smile', keyNum: '2', label: t.presetSmile },
    { id: 'wink', keyNum: '3', label: t.presetWink },
    { id: 'surprised', keyNum: '4', label: t.presetSurprised },
    { id: 'blush', keyNum: '5', label: t.presetBlush },
    { id: 'hype', keyNum: '6', label: t.presetHype },
    { id: 'gloom', keyNum: '7', label: t.presetGloom },
    { id: 'angry', keyNum: '8', label: t.presetAngry },
  ];

  const bgModes: { id: BackgroundMode; label: string; swatchClass: string }[] = [
    { id: 'transparent', label: t.bgTransparent, swatchClass: 'swatch-checker' },
    { id: 'green', label: t.bgGreen, swatchClass: 'swatch-green' },
    { id: 'magenta', label: t.bgMagenta, swatchClass: 'swatch-magenta' },
    { id: 'solid', label: t.bgSolid, swatchClass: 'swatch-solid' },
    { id: 'image', label: t.bgImage, swatchClass: 'swatch-image' },
  ];

  const renderTrackingControls = () => (
    <div className="panel-section">
      <div className="panel-title">
        <Video size={14} />
        <span>{t.trackingTitle}</span>
      </div>
      <div className="segmented-col">
        <button
          type="button"
          data-testid="track-mouse-btn"
          className={`seg-btn ${trackingSource === 'mouse' ? 'active' : ''}`}
          onClick={() => handleSelectTracking('mouse')}
        >
          <MousePointer2 size={15} />
          <span>{t.trackingMouse}</span>
        </button>
        <button
          type="button"
          data-testid="track-demo-btn"
          className={`seg-btn ${trackingSource === 'demo' ? 'active' : ''}`}
          onClick={() => handleSelectTracking('demo')}
        >
          <Play size={15} />
          <span>{t.trackingDemo}</span>
        </button>
        <button
          type="button"
          data-testid="track-webcam-btn"
          className={`seg-btn ${trackingSource === 'webcam' ? 'active' : ''}`}
          onClick={() => handleSelectTracking('webcam')}
          disabled={webcamBusy}
        >
          <Camera size={15} />
          <span>{webcamBusy ? t.trackingStarting : t.trackingWebcam}</span>
        </button>
      </div>
      <p className="panel-hint">
        {trackingSource === 'mouse'
          ? t.trackingHintMouse
          : trackingSource === 'demo'
          ? t.trackingHintDemo
          : t.trackingHintWebcam}
      </p>
      {webcamNotice && <div className="notice-banner">{webcamNotice}</div>}
    </div>
  );

  const renderExpressionsControls = () => (
    <>
      <div className="panel-section">
        <div className="panel-title">
          <Sparkles size={14} />
          <span>{t.expressionsTitle}</span>
        </div>
        <div className="preset-grid">
          {presetList.map((p) => (
            <button
              key={p.id}
              type="button"
              data-testid={`preset-${p.id}`}
              className={`preset-btn ${activePreset === p.id ? 'active' : ''}`}
              onClick={() => applyPreset(p.id)}
            >
              <kbd>{p.keyNum}</kbd>
              <span>{p.label}</span>
            </button>
          ))}
        </div>
        <p className="panel-hint">{t.hotkeyHint}</p>
      </div>

      <div className="panel-section">
        <div className="panel-title-row">
          <div className="panel-title">
            <Sliders size={14} />
            <span>{t.slidersTitle}</span>
          </div>
          <button
            type="button"
            className="btn-link"
            onClick={() => {
              setActivePreset('neutral');
              setOverrides({ ...DEFAULT_OVERRIDES });
            }}
          >
            <RotateCcw size={12} />
            <span>{t.resetExpressions}</span>
          </button>
        </div>
        <div className="sliders-list">
          {(
            [
              ['smile', t.sliderSmile, 0, 1, 0.05],
              ['mouthOpen', t.sliderMouth, 0, 1, 0.05],
              ['blinkRight', t.sliderBlinkR, 0, 1, 0.05],
              ['blinkLeft', t.sliderBlinkL, 0, 1, 0.05],
              ['surprised', t.sliderSurprised, 0, 1, 0.05],
              ['blush', t.sliderBlush, 0, 1, 0.05],
              ['physicsBounce', t.sliderBounce, 0, 2, 0.1],
              ['sparkle', t.sliderSparkle, 0, 1, 0.05],
            ] as const
          ).map(([key, label, min, max, step]) => (
            <label key={key} className="slider-row">
              <div className="slider-head">
                <span>{label}</span>
                <span>{Math.round(overrides[key] * 100)}%</span>
              </div>
              <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={overrides[key]}
                onChange={(e) =>
                  setOverrides((prev) => ({ ...prev, [key]: parseFloat(e.target.value) }))
                }
              />
            </label>
          ))}
        </div>
      </div>
    </>
  );

  const renderBackgroundControls = () => (
    <div className="panel-section">
      <div className="panel-title">
        <ImageIcon size={14} />
        <span>{t.backgroundTitle}</span>
      </div>
      <div className="bg-grid">
        {bgModes.map((b) => (
          <button
            key={b.id}
            type="button"
            data-testid={`bg-${b.id}`}
            className={`bg-chip ${background.mode === b.id ? 'active' : ''}`}
            onClick={() => setBackground((prev) => ({ ...prev, mode: b.id }))}
          >
            <span
              className={`bg-swatch ${b.swatchClass}`}
              style={b.id === 'solid' ? { background: background.solidColor } : undefined}
            />
            <span>{b.label}</span>
          </button>
        ))}
      </div>

      {background.mode === 'solid' && (
        <div className="color-picker-row">
          <input
            type="color"
            value={background.solidColor}
            onChange={(e) => setBackground((prev) => ({ ...prev, solidColor: e.target.value }))}
          />
          <span className="mono">{background.solidColor.toUpperCase()}</span>
        </div>
      )}

      {background.mode === 'image' && (
        <div className="upload-row">
          <label className="btn-ghost upload-btn">
            <Upload size={14} />
            <span>{t.uploadBgImage}</span>
            <input type="file" accept="image/*" hidden onChange={handleImageUpload} />
          </label>
          {background.imageDataUrl && (
            <button
              type="button"
              className="btn-link"
              onClick={() => setBackground((prev) => ({ ...prev, imageDataUrl: null }))}
            >
              {t.clearBgImage}
            </button>
          )}
        </div>
      )}
    </div>
  );

  const renderCameraControls = () => (
    <div className="panel-section">
      <div className="panel-title-row">
        <div className="panel-title">
          <Camera size={14} />
          <span>{t.cameraTitle}</span>
        </div>
        <button
          type="button"
          className="btn-link"
          onClick={() => setCamera({ ...DEFAULT_CAMERA })}
        >
          <RotateCcw size={12} />
          <span>{t.cameraReset}</span>
        </button>
      </div>
      <div className="preset-grid" style={{ marginBottom: '0.65rem' }}>
        <button
          type="button"
          className="preset-btn"
          data-testid="cam-preset-full"
          onClick={() => setCamera({ zoom: 1.0, panX: 0, panY: 0 })}
        >
          <span>{t.cameraPresetFull}</span>
        </button>
        <button
          type="button"
          className="preset-btn"
          data-testid="cam-preset-upper"
          onClick={() => setCamera({ zoom: 1.95, panX: 0, panY: 0.48 })}
        >
          <span>{t.cameraPresetUpper}</span>
        </button>
      </div>
      <div className="sliders-list">
        <label className="slider-row">
          <div className="slider-head">
            <span>{t.cameraZoom}</span>
            <span>{Math.round(camera.zoom * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.35}
            max={2.4}
            step={0.05}
            value={camera.zoom}
            onChange={(e) => setCamera((c) => ({ ...c, zoom: parseFloat(e.target.value) }))}
          />
        </label>
        <label className="slider-row">
          <div className="slider-head">
            <span>{t.cameraPanX}</span>
            <span>{Math.round(camera.panX * 100)}%</span>
          </div>
          <input
            type="range"
            min={-1.0}
            max={1.0}
            step={0.02}
            value={camera.panX}
            onChange={(e) => setCamera((c) => ({ ...c, panX: parseFloat(e.target.value) }))}
          />
        </label>
        <label className="slider-row">
          <div className="slider-head">
            <span>{t.cameraPanY}</span>
            <span>{Math.round(camera.panY * 100)}%</span>
          </div>
          <input
            type="range"
            min={-1.0}
            max={1.0}
            step={0.02}
            value={camera.panY}
            onChange={(e) => setCamera((c) => ({ ...c, panY: parseFloat(e.target.value) }))}
          />
        </label>
      </div>
      <p className="panel-hint">{t.cameraHint}</p>

      {studioMode === '3d' && (
        <div style={{ marginTop: '0.85rem', paddingTop: '0.75rem', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          <input
            ref={modelInputRef}
            type="file"
            accept=".vrm,.glb,.gltf"
            style={{ display: 'none' }}
            onChange={handleModelFileChange}
            data-testid="custom-model-input"
          />
          <button
            type="button"
            className="btn-secondary"
            style={{ width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem' }}
            onClick={() => modelInputRef.current?.click()}
            data-testid="load-custom-model-btn"
          >
            <Upload size={14} />
            <span>{t.loadModelBtn}</span>
          </button>
          {customModelName && (
            <div style={{ marginTop: '0.45rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', fontSize: '0.78rem', color: '#cbd5e1' }}>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{customModelName}</span>
              <button type="button" className="btn-link" onClick={handleResetCustomModel}>
                {t.resetModelBtn}
              </button>
            </div>
          )}
          <p className="panel-hint" style={{ marginTop: '0.4rem' }}>{t.customModelHint}</p>
        </div>
      )}
    </div>
  );

  return (
    <div className="studio-shell" data-testid="studio-workspace">
      <header className="studio-topbar">
        <div className="topbar-left">
          <button
            type="button"
            className="btn-ghost btn-compact"
            onClick={onBackToLauncher}
            data-testid="back-to-launcher-btn"
          >
            <ArrowLeft size={15} />
            <span className="hide-sm">{t.backToLauncher}</span>
          </button>

          <div className="mode-pill-toggle" role="group">
            <button
              type="button"
              data-testid="switch-2d-btn"
              className={studioMode === '2d' ? 'active' : ''}
              onClick={() => onStudioModeChange('2d')}
            >
              <Layers size={14} />
              <span>{t.mode2dShort}</span>
            </button>
            <button
              type="button"
              data-testid="switch-3d-btn"
              className={studioMode === '3d' ? 'active' : ''}
              onClick={() => onStudioModeChange('3d')}
            >
              <Box size={14} />
              <span>{t.mode3dShort}</span>
            </button>
          </div>
        </div>

        <div className="topbar-right">
          <button
            type="button"
            className="btn-obs"
            data-testid="open-obs-btn"
            onClick={() => setObsOpen(true)}
          >
            <Radio size={14} />
            <span>{t.obsButton}</span>
          </button>

          {canInstallPwa && (
            <button type="button" className="btn-ghost btn-compact hide-sm" onClick={onInstallPwa}>
              <Download size={14} />
              <span>{t.installPwa}</span>
            </button>
          )}

          <div className="lang-switcher" role="group" aria-label={t.langLabel}>
            {(['zh-TW', 'en', 'ja'] as Locale[]).map((l) => (
              <button
                key={l}
                type="button"
                className={`lang-btn ${locale === l ? 'active' : ''}`}
                onClick={() => onLocaleChange(l)}
              >
                {l === 'zh-TW' ? '繁中' : l === 'en' ? 'EN' : '日本語'}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="studio-body">
        {/* Desktop Left Dock */}
        <aside className="dock-left">
          {renderTrackingControls()}
          <div className="panel-divider" />
          <div className="panel-section">
            <div className="panel-title">
              <Sparkles size={14} />
              <span>{t.expressionsTitle}</span>
            </div>
            <div className="preset-grid" data-testid="custom-hotkey-menu">
              {presetList.map((p) => {
                const bindId = `expr:${p.id}`;
                const boundKey = (hotkeys[bindId] || p.keyNum).toUpperCase();
                return (
                  <div key={p.id} style={{ display: 'flex', gap: 3 }}>
                    <button
                      type="button"
                      data-testid={`dock-preset-${p.id}`}
                      className={`preset-btn ${activePreset === p.id ? 'active' : ''}`}
                      style={{ flex: 1 }}
                      onClick={() => applyPreset(p.id)}
                    >
                      <span>{p.label}</span>
                    </button>
                    <button
                      type="button"
                      title={locale === 'en' ? 'Click to rebind hotkey' : '點擊自訂快捷鍵'}
                      data-testid={`rebind-${p.id}`}
                      className={`preset-btn ${rebindingId === bindId ? 'active' : ''}`}
                      style={{ width: 32, padding: '4px 2px', justifyContent: 'center' }}
                      onClick={() => setRebindingId(rebindingId === bindId ? null : bindId)}
                    >
                      <kbd>{rebindingId === bindId ? '…' : boundKey}</kbd>
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="panel-title" style={{ marginTop: 10 }}>
              <Play size={13} />
              <span>{locale === 'en' ? 'Action Hotkeys' : locale === 'ja' ? 'アクション設定' : '動作快捷鍵'}</span>
            </div>
            <div className="preset-grid" style={{ marginTop: 6 }}>
              {(
                [
                  { id: 'wave', label: locale === 'en' ? 'Wave' : '揮手' },
                  { id: 'bounce', label: locale === 'en' ? 'Bounce' : '彈跳' },
                  { id: 'cheer', label: locale === 'en' ? 'Cheer' : '歡呼' },
                  { id: 'nod', label: locale === 'en' ? 'Nod' : '點頭' },
                  { id: 'spin', label: locale === 'en' ? 'Spin' : '轉身' },
                ] as { id: ActionPresetId; label: string }[]
              ).map((act) => {
                const bindId = `act:${act.id}`;
                const boundKey = (hotkeys[bindId] || '').toUpperCase();
                return (
                  <div key={act.id} style={{ display: 'flex', gap: 3 }}>
                    <button
                      type="button"
                      data-testid={`dock-action-${act.id}`}
                      className={`preset-btn ${extras.action === act.id ? 'active' : ''}`}
                      style={{ flex: 1 }}
                      onClick={() => toggleAction(act.id)}
                    >
                      <span>{act.label}</span>
                    </button>
                    <button
                      type="button"
                      className={`preset-btn ${rebindingId === bindId ? 'active' : ''}`}
                      style={{ width: 32, padding: '4px 2px', justifyContent: 'center' }}
                      onClick={() => setRebindingId(rebindingId === bindId ? null : bindId)}
                    >
                      <kbd>{rebindingId === bindId ? '…' : boundKey}</kbd>
                    </button>
                  </div>
                );
              })}
            </div>
            <p className="panel-hint">
              {rebindingId
                ? locale === 'en'
                  ? 'Press any key to bind (ESC to cancel)...'
                  : '請按下任意鍵完成綁定（ESC 取消）…'
                : t.hotkeyHint}
            </p>
          </div>
        </aside>

        {/* Center Stage */}
        <main
          className={`stage-viewport ${background.mode === 'transparent' ? 'stage-checker' : ''}`}
          data-bg-mode={background.mode}
        >
          {studioMode === '2d' ? (
            <Stage2D
              rigRef={combinedRigRef}
              physicsBounce={overrides.physicsBounce}
              background={background}
              camera={camera}
              debug={debug}
              extras={extras}
              onCameraChange={setCamera}
            />
          ) : (
            <Stage3D
              rigRef={combinedRigRef}
              physicsBounce={overrides.physicsBounce}
              background={background}
              camera={camera}
              debug={debug}
              extras={extras}
              modelUrl={customModelUrl}
              onCameraChange={setCamera}
            />
          )}

          <EmoteOverlay preset={activePreset} camera={camera} studioMode={studioMode} />
          <DebugOverlay
            visible={Boolean(debug.showDebugViewer)}
            trackingSource={trackingSource}
            rigRef={combinedRigRef}
            bodyPose={extras.bodyPose}
            videoEl={null}
          />

          <div className="stage-overlay-pill">
            <span className={`live-dot ${trackingSource === 'webcam' ? 'cam' : ''}`} />
            <span>{t.charGeminiName}</span>
            <span>·</span>
            <span>{studioMode === '2d' ? t.mode2dShort : t.mode3dShort}</span>
          </div>
        </main>

        {/* Desktop Right Multi-Category Tab + Sub-Tab Inspector */}
        <aside className="dock-right">
          <div
            data-testid="right-category-tabs"
            style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 4, marginBottom: 10 }}
          >
            {(
              [
                { id: 'expr', label: locale === 'en' ? 'Face' : '表情動作', defSub: 'contour' },
                { id: 'stage', label: locale === 'en' ? 'Stage' : '舞台光影', defSub: 'cam' },
                { id: 'wardrobe', label: locale === 'en' ? 'Items' : '換裝寵物', defSub: 'pet' },
                { id: 'debug', label: 'Debug', defSub: 'debug' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                data-testid={`rtab-${tab.id}`}
                className={`preset-btn ${rightTab === tab.id ? 'active' : ''}`}
                style={{ padding: '6px 4px', fontSize: 11, justifyContent: 'center' }}
                onClick={() => {
                  setRightTab(tab.id);
                  setRightSubTab(tab.defSub);
                }}
              >
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {rightTab === 'stage' && (
            <>
              <div style={{ display: 'flex', gap: 4, marginBottom: 10 }}>
                {[
                  { id: 'cam', label: locale === 'en' ? 'BG & Cam' : '背景鏡頭' },
                  { id: 'light', label: locale === 'en' ? 'Lighting' : '打光色溫' },
                  { id: 'shader', label: 'Shader' },
                ].map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    className={`preset-btn ${rightSubTab === sub.id ? 'active' : ''}`}
                    style={{ flex: 1, fontSize: 11, justifyContent: 'center' }}
                    onClick={() => setRightSubTab(sub.id)}
                  >
                    <span>{sub.label}</span>
                  </button>
                ))}
              </div>
              {rightSubTab === 'cam' && (
                <>
                  {renderBackgroundControls()}
                  <div className="panel-divider" />
                  {renderCameraControls()}
                </>
              )}
              {rightSubTab === 'light' && (
                <div className="panel-section">
                  <label className="slider-row">
                    <span>{locale === 'en' ? 'Key Light' : '主光強度'}</span>
                    <span>{Math.round(extras.lighting.keyIntensity * 100)}%</span>
                  </label>
                  <input
                    type="range"
                    min={0.4}
                    max={2.0}
                    step={0.05}
                    value={extras.lighting.keyIntensity}
                    onChange={(e) =>
                      setExtras((p) => ({ ...p, lighting: { ...p.lighting, keyIntensity: Number(e.target.value) } }))
                    }
                  />
                  <label className="slider-row">
                    <span>{locale === 'en' ? 'Rim Light' : '輪廓補光'}</span>
                    <span>{Math.round(extras.lighting.rimIntensity * 100)}%</span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={2.0}
                    step={0.05}
                    value={extras.lighting.rimIntensity}
                    onChange={(e) =>
                      setExtras((p) => ({ ...p, lighting: { ...p.lighting, rimIntensity: Number(e.target.value) } }))
                    }
                  />
                  <label className="slider-row">
                    <span>{locale === 'en' ? 'Color Temp' : '暖冷色溫'}</span>
                    <span>{Math.round(extras.lighting.warmth * 100)}</span>
                  </label>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.05}
                    value={extras.lighting.warmth}
                    onChange={(e) =>
                      setExtras((p) => ({ ...p, lighting: { ...p.lighting, warmth: Number(e.target.value) } }))
                    }
                  />
                </div>
              )}
              {rightSubTab === 'shader' && (
                <div className="panel-section">
                  <div className="preset-grid">
                    {(
                      [
                        { id: 'standard', label: 'Standard' },
                        { id: 'anime_toon', label: 'Anime Toon' },
                        { id: 'cyber_neon', label: 'Cyber Neon' },
                        { id: 'soft_pastel', label: 'Soft Pastel' },
                      ] as { id: ShaderPresetId; label: string }[]
                    ).map((sh) => (
                      <button
                        key={sh.id}
                        type="button"
                        className={`preset-btn ${extras.lighting.shaderPreset === sh.id ? 'active' : ''}`}
                        onClick={() =>
                          setExtras((p) => ({ ...p, lighting: { ...p.lighting, shaderPreset: sh.id } }))
                        }
                      >
                        <span>{sh.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {rightTab === 'expr' && (
            <>
              <div style={{ display: 'flex', gap: 4, marginBottom: 10 }}>
                {[
                  { id: 'contour', label: locale === 'en' ? 'Face Contour' : '臉部輪廓' },
                  { id: 'body', label: locale === 'en' ? 'Body Pose' : '肢體動作' },
                ].map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    className={`preset-btn ${rightSubTab === sub.id ? 'active' : ''}`}
                    style={{ flex: 1, fontSize: 11, justifyContent: 'center' }}
                    onClick={() => setRightSubTab(sub.id)}
                  >
                    <span>{sub.label}</span>
                  </button>
                ))}
              </div>
              {rightSubTab === 'contour' ? (
                <div className="panel-section">
                  <label className="slider-row">
                    <span>{locale === 'en' ? '2D Pseudo-3D Squeeze' : '2D 偽 3D 擠壓強度'}</span>
                    <span>{Math.round(extras.contour.squashStrength * 100)}%</span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={2}
                    step={0.05}
                    value={extras.contour.squashStrength}
                    onChange={(e) =>
                      setExtras((p) => ({ ...p, contour: { ...p.contour, squashStrength: Number(e.target.value) } }))
                    }
                  />
                  <label className="slider-row">
                    <span>{locale === 'en' ? 'Cheek Width' : '臉頰寬度'}</span>
                    <span>{Math.round(extras.contour.cheekWidth * 100)}%</span>
                  </label>
                  <input
                    type="range"
                    min={0.85}
                    max={1.15}
                    step={0.01}
                    value={extras.contour.cheekWidth}
                    onChange={(e) =>
                      setExtras((p) => ({ ...p, contour: { ...p.contour, cheekWidth: Number(e.target.value) } }))
                    }
                  />
                  <label className="slider-row">
                    <span>{locale === 'en' ? 'Eye Scale' : '雙眼比例'}</span>
                    <span>{Math.round(extras.contour.eyeScale * 100)}%</span>
                  </label>
                  <input
                    type="range"
                    min={0.85}
                    max={1.25}
                    step={0.02}
                    value={extras.contour.eyeScale}
                    onChange={(e) =>
                      setExtras((p) => ({ ...p, contour: { ...p.contour, eyeScale: Number(e.target.value) } }))
                    }
                  />
                </div>
              ) : (
                <div className="panel-section">
                  <button
                    type="button"
                    className={`preset-btn ${extras.bodyPose.fullBodyMocap ? 'active' : ''}`}
                    style={{ width: '100%', marginBottom: 8 }}
                    onClick={() =>
                      setExtras((p) => ({
                        ...p,
                        bodyPose: { ...p.bodyPose, fullBodyMocap: !p.bodyPose.fullBodyMocap },
                      }))
                    }
                  >
                    <span>
                      {locale === 'en' ? 'VRM Full-Body Mocap' : 'VRM 全身動捕聯動'}:{' '}
                      {extras.bodyPose.fullBodyMocap ? 'ON' : 'OFF'}
                    </span>
                  </button>
                  <label className="slider-row">
                    <span>{locale === 'en' ? 'Left Arm Raise' : '左手舉起'}</span>
                    <span>{Math.round(extras.bodyPose.leftArmRaise * 100)}%</span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={extras.bodyPose.leftArmRaise}
                    onChange={(e) =>
                      setExtras((p) => ({ ...p, bodyPose: { ...p.bodyPose, leftArmRaise: Number(e.target.value) } }))
                    }
                  />
                  <label className="slider-row">
                    <span>{locale === 'en' ? 'Right Arm Raise' : '右手舉起'}</span>
                    <span>{Math.round(extras.bodyPose.rightArmRaise * 100)}%</span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={extras.bodyPose.rightArmRaise}
                    onChange={(e) =>
                      setExtras((p) => ({ ...p, bodyPose: { ...p.bodyPose, rightArmRaise: Number(e.target.value) } }))
                    }
                  />
                  <label className="slider-row">
                    <span>{locale === 'en' ? 'Body Lean X' : '身體傾側'}</span>
                    <span>{Math.round(extras.bodyPose.bodyLeanX * 100)}%</span>
                  </label>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.05}
                    value={extras.bodyPose.bodyLeanX}
                    onChange={(e) =>
                      setExtras((p) => ({ ...p, bodyPose: { ...p.bodyPose, bodyLeanX: Number(e.target.value) } }))
                    }
                  />
                </div>
              )}
            </>
          )}

          {rightTab === 'wardrobe' && (
            <>
              <div style={{ display: 'flex', gap: 4, marginBottom: 10 }}>
                {[
                  { id: 'outfit', label: locale === 'en' ? 'Outfit' : '2D 換裝' },
                  { id: 'prop', label: locale === 'en' ? 'Props' : '小道具' },
                  { id: 'pet', label: locale === 'en' ? 'Pet' : '氫基米 Pet' },
                ].map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    data-testid={`rsub-${sub.id}`}
                    className={`preset-btn ${rightSubTab === sub.id ? 'active' : ''}`}
                    style={{ flex: 1, fontSize: 11, justifyContent: 'center' }}
                    onClick={() => setRightSubTab(sub.id)}
                  >
                    <span>{sub.label}</span>
                  </button>
                ))}
              </div>
              {rightSubTab === 'outfit' && (
                <div className="panel-section">
                  <div className="preset-grid">
                    {(
                      [
                        { id: 'default', label: locale === 'en' ? 'Starlight' : '星光原版' },
                        { id: 'school', label: locale === 'en' ? 'Academy' : '學院水手' },
                        { id: 'cyber', label: locale === 'en' ? 'Cyberpunk' : '賽博霓虹' },
                        { id: 'maid', label: locale === 'en' ? 'Classic Maid' : '典雅女僕' },
                      ] as { id: OutfitId; label: string }[]
                    ).map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        className={`preset-btn ${extras.outfit === o.id ? 'active' : ''}`}
                        onClick={() => setExtras((p) => ({ ...p, outfit: o.id }))}
                      >
                        <span>{o.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {rightSubTab === 'prop' && (
                <div className="panel-section">
                  <div className="preset-grid">
                    {(
                      [
                        { id: 'none', label: locale === 'en' ? 'None' : '無道具' },
                        { id: 'mic', label: '🎤 麥克風' },
                        { id: 'wand', label: '🪄 星光杖' },
                        { id: 'coffee', label: '🧋 珍珠奶茶' },
                        { id: 'fish', label: '🐟 小魚乾' },
                      ] as { id: PropId; label: string }[]
                    ).map((pr) => (
                      <button
                        key={pr.id}
                        type="button"
                        className={`preset-btn ${extras.prop === pr.id ? 'active' : ''}`}
                        onClick={() => setExtras((p) => ({ ...p, prop: pr.id }))}
                      >
                        <span>{pr.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {rightSubTab === 'pet' && (
                <div className="panel-section">
                  <button
                    type="button"
                    data-testid="toggle-hydrogen-pet"
                    className={`preset-btn ${extras.pet === 'hydrogen' ? 'active' : ''}`}
                    style={{ width: '100%', marginBottom: 8 }}
                    onClick={() =>
                      setExtras((p) => ({ ...p, pet: p.pet === 'hydrogen' ? 'none' : 'hydrogen' }))
                    }
                  >
                    <span>
                      🫧 {locale === 'en' ? 'Hydrogen-chan Pet' : '氫基米陪伴寵物'}:{' '}
                      {extras.pet === 'hydrogen' ? 'ON' : 'OFF'}
                    </span>
                  </button>
                  <div className="panel-title" style={{ marginBottom: 6 }}>
                    <span>{locale === 'en' ? 'Pet Accessories' : '寵物裝扮'}</span>
                  </div>
                  <div className="preset-grid">
                    {(
                      [
                        { id: 'none', label: locale === 'en' ? 'None' : '無' },
                        { id: 'crown', label: '👑 小皇冠' },
                        { id: 'glasses', label: '🕶️ 酷墨鏡' },
                        { id: 'bow', label: '🎀 蝴蝶結' },
                        { id: 'wizard', label: '🧙 巫師帽' },
                      ] as { id: PetOutfitId; label: string }[]
                    ).map((po) => (
                      <button
                        key={po.id}
                        type="button"
                        className={`preset-btn ${extras.petOutfit === po.id ? 'active' : ''}`}
                        onClick={() => setExtras((p) => ({ ...p, petOutfit: po.id }))}
                      >
                        <span>{po.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {rightTab === 'debug' && (
          <div className="panel-section">
            <button
              type="button"
              data-testid="debug-viewer-toggle"
              className={`preset-btn ${debug.showDebugViewer ? 'active' : ''}`}
              style={{ width: '100%', marginBottom: 8 }}
              onClick={() => setDebug((d) => ({ ...d, showDebugViewer: !d.showDebugViewer }))}
            >
              <span>
                🎥 {locale === 'en' ? 'On-Canvas Camera & Joint Debug' : '畫面疊加鏡頭與關節點 Debug'}
              </span>
            </button>
            <button
              type="button"
              className="panel-title-row"
              data-testid="debug-panel-toggle"
              onClick={() => setDebugOpen((o) => !o)}
              style={{
                width: '100%',
                background: 'none',
                border: 'none',
                padding: 0,
                cursor: 'pointer',
                color: 'inherit',
              }}
            >
              <div className="panel-title">
                <Bug size={14} />
                <span>
                  {locale === 'en'
                    ? 'Debug Inspector'
                    : locale === 'ja'
                    ? 'デバッグインスペクター'
                    : '除錯檢視面板 (Debug)'}
                </span>
              </div>
              <ChevronDown
                size={14}
                style={{
                  transform: debugOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                  transition: 'transform 0.18s ease',
                }}
              />
            </button>

            {debugOpen && (
              <div style={{ marginTop: '0.65rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <div className="preset-grid">
                  <button
                    type="button"
                    data-testid="debug-wireframe-btn"
                    className={`preset-btn ${debug.showWireframe ? 'active' : ''}`}
                    onClick={() => setDebug((d) => ({ ...d, showWireframe: !d.showWireframe }))}
                  >
                    <span>{locale === 'en' ? 'Wireframe' : locale === 'ja' ? 'ワイヤーフレーム' : '線框模式'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="debug-rigging-btn"
                    className={`preset-btn ${debug.showRigging ? 'active' : ''}`}
                    onClick={() => setDebug((d) => ({ ...d, showRigging: !d.showRigging }))}
                  >
                    <span>{locale === 'en' ? 'Rig / Bones' : locale === 'ja' ? 'ボーン表示' : '骨骼可視化'}</span>
                  </button>
                </div>

                <div className="preset-grid">
                  {(['lit', 'unlit', 'normal', 'wireframe'] as ShadingMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      data-testid={`debug-shading-${m}`}
                      className={`preset-btn ${debug.shadingMode === m ? 'active' : ''}`}
                      onClick={() => setDebug((d) => ({ ...d, shadingMode: m }))}
                    >
                      <span>{m.toUpperCase()}</span>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  data-testid="debug-texinfo-btn"
                  className={`preset-btn ${debug.showTextureInfo ? 'active' : ''}`}
                  style={{ width: '100%', justifyContent: 'center' }}
                  onClick={() => setDebug((d) => ({ ...d, showTextureInfo: !d.showTextureInfo }))}
                >
                  <span>
                    {locale === 'en'
                      ? 'Mesh & Texture HUD'
                      : locale === 'ja'
                      ? 'メッシュ・テクスチャ情報'
                      : '顯示網格與貼圖資訊 HUD'}
                  </span>
                </button>
              </div>
            )}
          </div>
          )}
          {rightTab === 'expr' && (
          <>
          <div className="panel-divider" />
          <div className="panel-section">
            <div className="panel-title-row">
              <div className="panel-title">
                <Sliders size={14} />
                <span>{t.slidersTitle}</span>
              </div>
              <button
                type="button"
                className="btn-link"
                onClick={() => {
                  setActivePreset('neutral');
                  setOverrides({ ...DEFAULT_OVERRIDES });
                }}
              >
                <RotateCcw size={12} />
                <span>{t.resetExpressions}</span>
              </button>
            </div>
            <div className="sliders-list">
              {(
                [
                  ['smile', t.sliderSmile, 0, 1, 0.05],
                  ['mouthOpen', t.sliderMouth, 0, 1, 0.05],
                  ['blinkRight', t.sliderBlinkR, 0, 1, 0.05],
                  ['blinkLeft', t.sliderBlinkL, 0, 1, 0.05],
                  ['surprised', t.sliderSurprised, 0, 1, 0.05],
                  ['blush', t.sliderBlush, 0, 1, 0.05],
                  ['physicsBounce', t.sliderBounce, 0, 2, 0.1],
                  ['sparkle', t.sliderSparkle, 0, 1, 0.05],
                ] as const
              ).map(([key, label, min, max, step]) => (
                <label key={key} className="slider-row">
                  <div className="slider-head">
                    <span>{label}</span>
                    <span>{Math.round(overrides[key] * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={overrides[key]}
                    onChange={(e) =>
                      setOverrides((prev) => ({ ...prev, [key]: parseFloat(e.target.value) }))
                    }
                  />
                </label>
              ))}
            </div>
          </div>
          </>
          )}
        </aside>
      </div>

      {/* Mobile Bottom Sheet Controls */}
      <section className="mobile-drawer">
        <div className="mobile-tabs">
          {(
            [
              ['expr', t.mobileTabExpr],
              ['track', t.mobileTabTrack],
              ['bg', t.mobileTabBg],
              ['cam', t.mobileTabCam],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={mobileTab === id ? 'active' : ''}
              onClick={() => setMobileTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="mobile-drawer-body">
          {mobileTab === 'track' && renderTrackingControls()}
          {mobileTab === 'expr' && renderExpressionsControls()}
          {mobileTab === 'bg' && renderBackgroundControls()}
          {mobileTab === 'cam' && renderCameraControls()}
        </div>
      </section>

      {obsOpen && (
        <ObsModal
          t={t}
          roomId={roomId}
          studioMode={studioMode}
          syncStatus={syncStatus}
          onRegenerateRoom={() => setRoomId(generateRoomId())}
          onSwitchGreenScreen={() => setBackground((prev) => ({ ...prev, mode: 'green' }))}
          onClose={() => setObsOpen(false)}
        />
      )}
    </div>
  );
};
