import React, { useEffect, useMemo, useState } from 'react';
import { CharacterId, Locale, StudioMode } from './types';
import { TRANSLATIONS } from './i18n';
import { StartupLauncher } from './components/StartupLauncher';
import { StudioWorkspace } from './components/StudioWorkspace';
import { ReceiverView } from './components/ReceiverView';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function detectInitialLocale(): Locale {
  try {
    const saved = localStorage.getItem('cp-vtuber-locale') as Locale | null;
    if (saved && saved in TRANSLATIONS) return saved;
  } catch {
    // ignore storage errors
  }
  const nav = (navigator.language || 'zh-TW').toLowerCase();
  if (nav.startsWith('ja')) return 'ja';
  if (nav.startsWith('en')) return 'en';
  return 'zh-TW';
}

export const App: React.FC = () => {
  const urlParams = useMemo(() => new URLSearchParams(window.location.search), []);
  const isReceiver = urlParams.get('mode') === 'receiver';
  const receiverRoom = (urlParams.get('room') || 'STUDIO').toUpperCase();
  const receiverInitialMode: StudioMode = urlParams.get('studioMode') === '3d' ? '3d' : '2d';

  const [locale, setLocale] = useState<Locale>(detectInitialLocale);
  const [phase, setPhase] = useState<'launcher' | 'studio'>('launcher');
  const [studioMode, setStudioMode] = useState<StudioMode>('2d');
  const [character, setCharacter] = useState<CharacterId>('gemini');
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const t = TRANSLATIONS[locale];

  // Sync HTML lang + title
  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = t.appName;
    try {
      localStorage.setItem('cp-vtuber-locale', locale);
    } catch {
      // ignore
    }
  }, [locale, t.appName]);

  // Register PWA service worker with immediate update activation & capture install prompt
  useEffect(() => {
    if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
      navigator.serviceWorker
        .register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => reg.update().catch(() => undefined))
        .catch(() => undefined);
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  if (isReceiver) {
    return (
      <ReceiverView
        t={t}
        roomId={receiverRoom}
        initialStudioMode={receiverInitialMode}
      />
    );
  }

  if (phase === 'launcher') {
    return (
      <StartupLauncher
        t={t}
        locale={locale}
        onLocaleChange={setLocale}
        selectedMode={studioMode}
        onSelectMode={setStudioMode}
        selectedChar={character}
        onSelectChar={setCharacter}
        onEnterStudio={() => setPhase('studio')}
        canInstallPwa={Boolean(installPrompt)}
        onInstallPwa={handleInstallPwa}
      />
    );
  }

  return (
    <StudioWorkspace
      t={t}
      locale={locale}
      onLocaleChange={setLocale}
      studioMode={studioMode}
      onStudioModeChange={setStudioMode}
      character={character}
      onBackToLauncher={() => setPhase('launcher')}
      canInstallPwa={Boolean(installPrompt)}
      onInstallPwa={handleInstallPwa}
    />
  );
};

export default App;
