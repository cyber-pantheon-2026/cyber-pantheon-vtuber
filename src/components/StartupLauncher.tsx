import React from 'react';
import { Box, CheckCircle2, Layers, Lock, Sparkles, ArrowRight, Download } from 'lucide-react';
import { CharacterId, Locale, StudioMode } from '../types';
import { Translations } from '../i18n';

interface StartupLauncherProps {
  t: Translations;
  locale: Locale;
  onLocaleChange: (l: Locale) => void;
  selectedMode: StudioMode;
  onSelectMode: (m: StudioMode) => void;
  selectedChar: CharacterId;
  onSelectChar: (c: CharacterId) => void;
  onEnterStudio: () => void;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
}

export const StartupLauncher: React.FC<StartupLauncherProps> = ({
  t,
  locale,
  onLocaleChange,
  selectedMode,
  onSelectMode,
  selectedChar,
  onSelectChar,
  onEnterStudio,
  canInstallPwa,
  onInstallPwa,
}) => {
  return (
    <div className="launcher-screen" data-testid="startup-launcher">
      <div className="launcher-bg-glow" />

      <header className="launcher-header">
        <div className="brand-lockup">
          <div className="brand-icon">
            <Sparkles size={18} />
          </div>
          <div>
            <div className="brand-title">{t.appName}</div>
            <div className="brand-sub">{t.studioSubtitle}</div>
          </div>
        </div>

        <div className="header-actions">
          {canInstallPwa && (
            <button className="btn-ghost" onClick={onInstallPwa} type="button">
              <Download size={15} />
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

      <main className="launcher-main">
        <div className="launcher-hero">
          <span className="pill-badge">{t.launcherBadge}</span>
          <h1>{t.launcherTitle}</h1>
          <p>{t.launcherDesc}</p>
        </div>

        <section className="launcher-section">
          <h2 className="section-label">{t.step1Title}</h2>
          <div className="mode-grid">
            <button
              type="button"
              data-testid="choose-mode-2d"
              className={`mode-card ${selectedMode === '2d' ? 'selected' : ''}`}
              onClick={() => onSelectMode('2d')}
            >
              <div className="mode-card-top">
                <div className="mode-icon mode-icon-2d">
                  <Layers size={24} />
                </div>
                <span className="mode-tag">{t.mode2dTag}</span>
              </div>
              <div className="mode-card-title">{t.mode2dTitle}</div>
              <p className="mode-card-desc">{t.mode2dDesc}</p>
              {selectedMode === '2d' && (
                <div className="selected-check">
                  <CheckCircle2 size={18} />
                </div>
              )}
            </button>

            <button
              type="button"
              data-testid="choose-mode-3d"
              className={`mode-card ${selectedMode === '3d' ? 'selected' : ''}`}
              onClick={() => onSelectMode('3d')}
            >
              <div className="mode-card-top">
                <div className="mode-icon mode-icon-3d">
                  <Box size={24} />
                </div>
                <span className="mode-tag">{t.mode3dTag}</span>
              </div>
              <div className="mode-card-title">{t.mode3dTitle}</div>
              <p className="mode-card-desc">{t.mode3dDesc}</p>
              {selectedMode === '3d' && (
                <div className="selected-check">
                  <CheckCircle2 size={18} />
                </div>
              )}
            </button>
          </div>
        </section>

        <section className="launcher-section">
          <h2 className="section-label">{t.step2Title}</h2>
          <div className="char-grid">
            <button
              type="button"
              data-testid="choose-char-gemini"
              className={`char-card ${selectedChar === 'gemini' ? 'selected' : ''}`}
              onClick={() => onSelectChar('gemini')}
            >
              <div className="char-thumb-wrap">
                <img
                  src="./assets/gemini_concept_v2.png"
                  alt={t.charGeminiName}
                  className="char-thumb"
                />
              </div>
              <div className="char-info">
                <div className="char-info-top">
                  <span className="char-name">{t.charGeminiName}</span>
                  <span className="status-chip ready">{t.charGeminiTag}</span>
                </div>
                <div className="char-alias">{t.charGeminiAlias}</div>
                <p className="char-desc">{t.charGeminiDesc}</p>
              </div>
            </button>

            <div className="char-card locked" aria-disabled="true">
              <div className="char-locked-icon">
                <Lock size={22} />
              </div>
              <div className="char-info">
                <div className="char-info-top">
                  <span className="char-name">Claude / ChatGPT / Grok</span>
                  <span className="status-chip soon">{t.comingSoon}</span>
                </div>
                <div className="char-alias">V2 Roster</div>
              </div>
            </div>
          </div>
        </section>

        <div className="launcher-footer">
          <button
            type="button"
            data-testid="enter-studio-btn"
            className="btn-primary btn-lg"
            onClick={onEnterStudio}
          >
            <span>{t.enterStudio}</span>
            <ArrowRight size={18} />
          </button>
        </div>
      </main>
    </div>
  );
};
