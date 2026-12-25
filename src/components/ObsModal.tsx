import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Radio, RefreshCw, X, Monitor } from 'lucide-react';
import { Translations } from '../i18n';
import { SyncStatus } from '../engine/obsSync';
import { StudioMode } from '../types';

interface ObsModalProps {
  t: Translations;
  roomId: string;
  studioMode: StudioMode;
  syncStatus: SyncStatus;
  onRegenerateRoom: () => void;
  onSwitchGreenScreen: () => void;
  onClose: () => void;
}

export const ObsModal: React.FC<ObsModalProps> = ({
  t,
  roomId,
  studioMode,
  syncStatus,
  onRegenerateRoom,
  onSwitchGreenScreen,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  const receiverUrl = `${baseUrl}?mode=receiver&room=${encodeURIComponent(roomId)}&studioMode=${studioMode}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(receiverUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback select
      const input = document.getElementById('obs-receiver-url-input') as HTMLInputElement | null;
      if (input) {
        input.select();
        document.execCommand('copy');
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      }
    }
  };

  const statusText =
    syncStatus === 'webrtc-connected'
      ? t.obsStatusWebrtcConnected
      : syncStatus === 'webrtc-ready'
      ? t.obsStatusWebrtcReady
      : syncStatus === 'local'
      ? t.obsStatusLocal
      : t.obsStatusOffline;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" data-testid="obs-modal">
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h3>{t.obsModalTitle}</h3>
            <p className="modal-sub">{t.obsModalSubtitle}</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t.close}>
            <X size={18} />
          </button>
        </div>

        <div className="obs-status-bar">
          <div className={`obs-dot ${syncStatus}`} />
          <Radio size={14} />
          <span>{statusText}</span>
          <span className="obs-room-pill">
            {t.obsRoomCode}: <strong>{roomId}</strong>
          </span>
          <button type="button" className="btn-xs" onClick={onRegenerateRoom}>
            <RefreshCw size={12} />
            <span>{t.obsRegenerate}</span>
          </button>
        </div>

        <div className="obs-url-block">
          <label htmlFor="obs-receiver-url-input">{t.obsReceiverUrl}</label>
          <div className="obs-url-row">
            <input
              id="obs-receiver-url-input"
              data-testid="obs-receiver-url-input"
              type="text"
              readOnly
              value={receiverUrl}
            />
            <button type="button" className="btn-primary" onClick={handleCopy}>
              {copied ? <Check size={15} /> : <Copy size={15} />}
              <span>{copied ? t.obsCopied : t.obsCopyUrl}</span>
            </button>
            <a
              href={receiverUrl}
              target="_blank"
              rel="noreferrer"
              className="btn-ghost"
              data-testid="obs-open-preview"
            >
              <ExternalLink size={15} />
              <span>{t.obsOpenPreview}</span>
            </a>
          </div>
        </div>

        <div className="obs-methods">
          <div className="obs-method-box">
            <h4>{t.obsMethodATitle}</h4>
            <ol>
              {t.obsMethodASteps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </div>

          <div className="obs-method-box">
            <h4>{t.obsMethodBTitle}</h4>
            <ol>
              {t.obsMethodBSteps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
            <button
              type="button"
              className="btn-green-quick"
              onClick={() => {
                onSwitchGreenScreen();
                onClose();
              }}
            >
              <Monitor size={14} />
              <span>{t.obsUseGreenScreenBtn}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
