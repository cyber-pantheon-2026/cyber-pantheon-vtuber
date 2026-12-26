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
  BackgroundConfig,
  BackgroundMode,
  CameraConfig,
  CharacterId,
  DebugConfig,
  DEFAULT_BACKGROUND,
  DEFAULT_CAMERA,
  DEFAULT_DEBUG,
  DEFAULT_OVERRIDES,
  DEFAULT_RIG,
  EXPRESSION_PRESETS,
  ExpressionOverrides,
  ExpressionPresetId,
  FaceRigState,
  Locale,
  ShadingMode,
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
  const [debugOpen, setDebugOpen] = useState(false);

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
  const studioMetaRef = useRef({ studioMode, character, background, camera });
  studioMetaRef.current = { studioMode, character, background, camera };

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

  // Keyboard hotkeys 1-8
  useEffect(() => {
    const keyMap: Record<string, ExpressionPresetId> = {
      '1': 'neutral',
      '2': 'smile',
      '3': 'wink',
      '4': 'surprised',
      '5': 'blush',
      '6': 'hype',
      '7': 'gloom',
      '8': 'angry',
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const preset = keyMap[e.key];
      if (preset) applyPreset(preset);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [applyPreset]);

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
            <div className="preset-grid">
              {presetList.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  data-testid={`dock-preset-${p.id}`}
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
              onCameraChange={setCamera}
            />
          ) : (
            <Stage3D
              rigRef={combinedRigRef}
              physicsBounce={overrides.physicsBounce}
              background={background}
              camera={camera}
              debug={debug}
              modelUrl={customModelUrl}
              onCameraChange={setCamera}
            />
          )}

          <EmoteOverlay preset={activePreset} camera={camera} studioMode={studioMode} />

          <div className="stage-overlay-pill">
            <span className={`live-dot ${trackingSource === 'webcam' ? 'cam' : ''}`} />
            <span>{t.charGeminiName}</span>
            <span>·</span>
            <span>{studioMode === '2d' ? t.mode2dShort : t.mode3dShort}</span>
          </div>
        </main>

        {/* Desktop Right Inspector */}
        <aside className="dock-right">
          {renderBackgroundControls()}
          <div className="panel-divider" />
          {renderCameraControls()}
          <div className="panel-divider" />
          {/* Collapsible 2D & 3D Debug Inspector */}
          <div className="panel-section">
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
