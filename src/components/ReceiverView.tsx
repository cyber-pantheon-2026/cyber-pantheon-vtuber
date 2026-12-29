import React, { useEffect, useRef, useState } from 'react';
import {
  BackgroundConfig,
  CameraConfig,
  DEFAULT_BACKGROUND,
  DEFAULT_CAMERA,
  DEFAULT_EXTRAS,
  DEFAULT_RIG,
  ExpressionPresetId,
  FaceRigState,
  StudioExtrasConfig,
  StudioMode,
} from '../types';
import { ObsReceiverClient } from '../engine/obsSync';
import { computeDemoRig } from '../engine/tracking';
import { Translations } from '../i18n';
import { Stage2D } from './Stage2D';
import { Stage3D } from './Stage3D';
import { EmoteOverlay } from './EmoteOverlay';

interface ReceiverViewProps {
  t: Translations;
  roomId: string;
  initialStudioMode: StudioMode;
}

export const ReceiverView: React.FC<ReceiverViewProps> = ({
  t,
  roomId,
  initialStudioMode,
}) => {
  const rigRef = useRef<FaceRigState>({ ...DEFAULT_RIG });
  const [studioMode, setStudioMode] = useState<StudioMode>(initialStudioMode);
  const [physicsBounce, setPhysicsBounce] = useState(1.0);
  const [background, setBackground] = useState<BackgroundConfig>({
    ...DEFAULT_BACKGROUND,
    mode: 'transparent',
  });
  const [camera, setCamera] = useState<CameraConfig>({ ...DEFAULT_CAMERA });
  const [extras, setExtras] = useState<StudioExtrasConfig>({ ...DEFAULT_EXTRAS });
  const [activePreset, setActivePreset] = useState<ExpressionPresetId>('neutral');
  const [connected, setConnected] = useState(false);

  // Make html/body strictly transparent for OBS Browser Source alpha capture
  useEffect(() => {
    document.documentElement.classList.add('receiver-transparent');
    document.body.classList.add('receiver-transparent');
    return () => {
      document.documentElement.classList.remove('receiver-transparent');
      document.body.classList.remove('receiver-transparent');
    };
  }, []);

  // Connect BroadcastChannel + WebRTC PeerJS receiver
  useEffect(() => {
    const client = new ObsReceiverClient(
      roomId,
      (packet) => {
        rigRef.current = packet.rig;
        setStudioMode(packet.studioMode);
        setPhysicsBounce(packet.physicsBounce);
        setCamera(packet.camera);
        if (packet.extras) setExtras(packet.extras);
        setActivePreset(packet.rig.activePreset ?? 'neutral');
        // Keep transparent by default unless host explicitly chooses chroma/image
        setBackground(packet.background);
      },
      (isConn) => setConnected(isConn)
    );

    return () => client.destroy();
  }, [roomId]);

  // Gentle idle animation while waiting for host packets so OBS preview is immediately alive
  useEffect(() => {
    if (connected) return;
    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const sec = (now - start) / 1000;
      const demo = computeDemoRig(sec * 0.65);
      rigRef.current = { ...demo, mouthOpen: 0 };
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [connected]);

  return (
    <div className="receiver-root" data-testid="receiver-view">
      {studioMode === '2d' ? (
        <Stage2D
          rigRef={rigRef}
          physicsBounce={physicsBounce}
          background={background}
          camera={camera}
          extras={extras}
          interactive={false}
        />
      ) : (
        <Stage3D
          rigRef={rigRef}
          physicsBounce={physicsBounce}
          background={background}
          camera={camera}
          extras={extras}
          interactive={false}
        />
      )}

      <EmoteOverlay preset={activePreset} camera={camera} studioMode={studioMode} />

      {!connected && (
        <div className="receiver-hud" data-testid="receiver-status">
          <span className="receiver-dot" />
          <span>{t.receiverBadge}</span>
          <span className="receiver-sep">·</span>
          <span>{roomId}</span>
          <span className="receiver-sep">·</span>
          <span>{t.receiverWaiting}</span>
        </div>
      )}
    </div>
  );
};
