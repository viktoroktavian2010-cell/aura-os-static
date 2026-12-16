import { useEffect, useRef, useState, type FormEvent } from 'react';
import { eventBus } from '../core/events/eventBus';
import { auraUseCases } from '../core/db/useCases';
import type { AppSettings } from '../core/db/types';
import { verifyPin } from '../core/db/pinSecurity';
import { useUiStore, type ScreenId } from '../core/store/uiStore';
import { Sidebar, BottomNavigation, GoldButton } from '../shared/ui';
import { DashboardScreen } from '../modules/dashboard/DashboardScreen';
import { HealthScreen } from '../modules/health/HealthScreen';
import { FinanceScreen } from '../modules/finance/FinanceScreen';
import { AnalyticsScreen } from '../modules/analytics/AnalyticsScreen';
import { VoiceAssistantScreen } from '../modules/voice-assistant/VoiceAssistantScreen';
import { useDashboardControlStore } from '../modules/dashboard/dashboardControlStore';
import { ShoppingScreen } from '../modules/shopping/ShoppingScreen';
import { GoalsScreen } from '../modules/goals/GoalsScreen';
import { SettingsScreen } from '../modules/settings/SettingsScreen';
import { DayCenterScreen } from '../modules/day-center/DayCenterScreen';
import { HouseholdScreen } from '../modules/household/HouseholdScreen';

type AppScreenProps = { revision: number; onPlayAuraIntroduction?: (onComplete?: () => void) => void; isAuraGreetingPlaying?: boolean; savedUserName?: string };
const screens: Record<ScreenId, (props: AppScreenProps) => JSX.Element> = {
  dashboard: DashboardScreen, health: HealthScreen, finance: FinanceScreen, analytics: AnalyticsScreen,
  'voice-assistant': VoiceAssistantScreen, shopping: ShoppingScreen, goals: GoalsScreen, settings: SettingsScreen, 'day-center': DayCenterScreen, household: HouseholdScreen
};
const pathToScreen: Record<string, ScreenId> = {
  '/': 'dashboard', '/dashboard': 'dashboard', '/health': 'health', '/finance': 'finance',
  '/analytics': 'analytics', '/voice-assistant': 'voice-assistant', '/shopping': 'shopping', '/day-center': 'day-center',
  '/goals': 'goals', '/settings': 'settings', '/household': 'household'
};

export function App() {
  const activeScreen = useUiStore(state => state.activeScreen);
  const sidebarCollapsed = useUiStore(state => state.sidebarCollapsed);
  const moreMenuOpen = useUiStore(state => state.moreMenuOpen);
  const isLocked = useUiStore(state => state.isLocked);
  const setLocked = useUiStore(state => state.setLocked);
  const navigate = useUiStore(state => state.navigate);
  const toggleSidebar = useUiStore(state => state.toggleSidebar);
  const toggleMoreMenu = useUiStore(state => state.toggleMoreMenu);
  const [revision, setRevision] = useState(0);
  const [securityReady, setSecurityReady] = useState(false);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [savedUserName, setSavedUserName] = useState(() => {
    try { return window.localStorage.getItem('aura.profile.userName')?.trim() ?? ''; }
    catch { return ''; }
  });
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [pinBusy, setPinBusy] = useState(false);
  const [auraGreetingPlaying, setAuraGreetingPlaying] = useState(false);
  const greetingAudioRef = useRef<HTMLAudioElement | null>(null);
  const backgroundAudioRef = useRef<HTMLAudioElement | null>(null);
  const greetingPlaybackLock = useRef(false);
  const Screen = screens[activeScreen];
  const handleNavigate = (screen: ScreenId) => {
    const path = screen === 'dashboard' ? '/' : `/${screen}`;
    if (window.location.pathname !== path) window.history.pushState({ screen }, '', path);
    navigate(screen);
  };

  const playAuraIntroduction = (onComplete?: () => void) => {
    // A persisted profile is already onboarded: never replay first-run audio.
    if (savedUserName || settings?.userName?.trim()) return;
    if (greetingPlaybackLock.current) return;
    greetingPlaybackLock.current = true;
    const baseUrl = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`;
    const greetingAudio = new Audio(`${baseUrl}audio/aura-onboarding-first-greeting.mp3`);
    greetingAudio.volume = 1;
    greetingAudioRef.current = greetingAudio;

    let finished = false;
    const finishGreeting = (completed: boolean) => {
      if (finished) return;
      finished = true;
      greetingPlaybackLock.current = false;
      setAuraGreetingPlaying(false);
      if (completed && !settings?.userName) onComplete?.();
    };
    greetingAudio.addEventListener('ended', () => finishGreeting(true), { once: true });
    greetingAudio.addEventListener('error', () => finishGreeting(false), { once: true });

    let backgroundAudio = backgroundAudioRef.current;
    if (!backgroundAudio) {
      backgroundAudio = new Audio(`${baseUrl}audio/aura-hypno-bg.mp3`);
      backgroundAudio.loop = true;
      backgroundAudio.volume = 0.18;
      backgroundAudioRef.current = backgroundAudio;
    }

    setAuraGreetingPlaying(true);
    if (backgroundAudio.paused) void backgroundAudio.play().catch(() => {});
    void greetingAudio.play().catch(() => finishGreeting(false));
  };

  useEffect(() => {
    const fromPath = () => { const screen = pathToScreen[window.location.pathname]; if (screen) navigate(screen); };
    fromPath();
    window.addEventListener('popstate', fromPath);
    const unsubscribe = [
      eventBus.on('HEALTH_LOG_CREATED', () => setRevision(value => value + 1)), eventBus.on('HEALTH_LOG_UPDATED', () => setRevision(value => value + 1)), eventBus.on('HEALTH_LOG_DELETED', () => setRevision(value => value + 1)),
      eventBus.on('BREATHING_COMPLETED', () => setRevision(value => value + 1)), eventBus.on('TRANSACTION_CREATED', () => setRevision(value => value + 1)), eventBus.on('TRANSACTION_UPDATED', () => setRevision(value => value + 1)), eventBus.on('TRANSACTION_DELETED', () => setRevision(value => value + 1)),
      eventBus.on('FINANCE_CATEGORY_CHANGED', () => setRevision(value => value + 1)), eventBus.on('BUDGET_CHANGED', () => setRevision(value => value + 1)), eventBus.on('BUDGET_DELETED', () => setRevision(value => value + 1)), eventBus.on('SAVINGS_UPDATED', () => setRevision(value => value + 1)), eventBus.on('SAVINGS_DELETED', () => setRevision(value => value + 1)),
      eventBus.on('SHOPPING_ITEM_ADDED', () => setRevision(value => value + 1)), eventBus.on('SHOPPING_ITEM_TOGGLED', () => setRevision(value => value + 1)), eventBus.on('SHOPPING_ITEM_UPDATED', () => setRevision(value => value + 1)), eventBus.on('SHOPPING_ITEM_DELETED', () => setRevision(value => value + 1)), eventBus.on('SHOPPING_LIST_CHANGED', () => setRevision(value => value + 1)),
      eventBus.on('GOAL_CREATED', () => setRevision(value => value + 1)), eventBus.on('GOAL_UPDATED', () => setRevision(value => value + 1)), eventBus.on('GOAL_DELETED', () => setRevision(value => value + 1)), eventBus.on('VOICE_ENTRY_CREATED', () => setRevision(value => value + 1)),
      eventBus.on('MEAL_PLAN_CHANGED', () => setRevision(value => value + 1)), eventBus.on('PANTRY_CHANGED', () => setRevision(value => value + 1)), eventBus.on('DAILY_TASK_CHANGED', () => setRevision(value => value + 1)), eventBus.on('REMINDER_CHANGED', () => setRevision(value => value + 1)), eventBus.on('DAY_CENTER_CHANGED', () => setRevision(value => value + 1)),
      eventBus.on('BACKUP_IMPORTED', () => { setRevision(value => value + 1); void auraUseCases.getSettings().then(next => { setSettings(next); setLocked(Boolean(next.pinHash)); }); }),
      eventBus.on('SETTINGS_UPDATED', ({ settings: next }) => { setRevision(value => value + 1); setSettings(next); if (!next.pinHash) setLocked(false); }),
      // Global router for commands: Aura (voice) and the voice screen ask for a screen, the app navigates.
      eventBus.on('NAVIGATION_REQUESTED', ({ screen }) => {
        if (!Object.prototype.hasOwnProperty.call(screens, screen)) return;
        const target = screen as ScreenId;
        const path = target === 'dashboard' ? '/' : `/${target}`;
        if (window.location.pathname !== path) window.history.pushState({ screen: target }, '', path);
        navigate(target);
      }),
      eventBus.on('DASHBOARD_CONTROL_REQUESTED', ({ action, replyText }) => {
        if (window.location.pathname !== '/') window.history.pushState({ screen: 'dashboard' }, '', '/');
        navigate('dashboard');
        useDashboardControlStore.getState().applyVoiceAction(action, replyText);
      }),
    ];
    return () => { unsubscribe.forEach(off => off()); window.removeEventListener('popstate', fromPath); };
  }, [navigate, setLocked]);

  useEffect(() => {
    const baseUrl = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`;
    const backgroundAudio = new Audio(`${baseUrl}audio/aura-hypno-bg.mp3`);
    backgroundAudio.loop = true;
    backgroundAudio.volume = 0.18;
    backgroundAudio.preload = 'auto';
    backgroundAudioRef.current = backgroundAudio;

    const retryIfBlocked = () => {
      if (backgroundAudio.paused) void backgroundAudio.play().catch(() => {});
    };
    const onSpeechStart = () => {
      // Stop TTS first: its end event restores the normal music volume.
      // Apply ducking afterwards so the music stays quiet while the user speaks.
      window.dispatchEvent(new Event('aura:stop-voice-playback'));
      const greeting = greetingAudioRef.current;
      if (greeting && !greeting.paused) { greeting.pause(); greeting.currentTime = 0; }
      greetingPlaybackLock.current = false;
      setAuraGreetingPlaying(false);
      backgroundAudio.volume = 0.045;
    };
    const onSpeechEnd = () => { backgroundAudio.volume = 0.18; };
    const onAssistantAudioStart = () => { backgroundAudio.volume = 0.045; };
    const onAssistantAudioEnd = () => { backgroundAudio.volume = 0.18; };
    window.addEventListener('aura:speech-start', onSpeechStart);
    window.addEventListener('aura:speech-end', onSpeechEnd);
    window.addEventListener('aura:assistant-audio-start', onAssistantAudioStart);
    window.addEventListener('aura:assistant-audio-end', onAssistantAudioEnd);
    window.addEventListener('pointerdown', retryIfBlocked, { capture: true });
    window.addEventListener('keydown', retryIfBlocked, { capture: true });
    window.addEventListener('touchstart', retryIfBlocked, { capture: true, passive: true });
    void backgroundAudio.play().catch(() => {});

    return () => {
      window.removeEventListener('pointerdown', retryIfBlocked, true);
      window.removeEventListener('keydown', retryIfBlocked, true);
      window.removeEventListener('touchstart', retryIfBlocked, true);
      window.removeEventListener('aura:speech-start', onSpeechStart);
      window.removeEventListener('aura:speech-end', onSpeechEnd);
      window.removeEventListener('aura:assistant-audio-start', onAssistantAudioStart);
      window.removeEventListener('aura:assistant-audio-end', onAssistantAudioEnd);
      greetingAudioRef.current?.pause();
      backgroundAudio.pause();
      if (backgroundAudioRef.current === backgroundAudio) backgroundAudioRef.current = null;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    void auraUseCases.getSettings().then(next => {
      if (!alive) return;
      let cachedName = '';
      try { cachedName = window.localStorage.getItem('aura.profile.userName')?.trim() ?? ''; } catch { /* Storage can be unavailable. */ }
      const resolvedName = next.userName?.trim() || cachedName;
      const resolvedSettings = resolvedName ? { ...next, userName: resolvedName } : next;
      setSettings(resolvedSettings);
      setSavedUserName(resolvedName);
      if (resolvedName) {
        try { window.localStorage.setItem('aura.profile.userName', resolvedName); } catch { /* IndexedDB remains the persistent source of truth. */ }
      }
      setLocked(Boolean(next.pinHash));
      setSecurityReady(true);

      if (resolvedName) {
        if (!next.userName?.trim()) {
          void auraUseCases.updateSettings({ userName: resolvedName }).catch(() => {});
        }
      }
    }).catch(() => {
      if (alive) {
        setSecurityReady(true);
      }
    });
    return () => { alive = false; };
  }, [setLocked]);

  useEffect(() => {
    if (!settings?.pinHash || !settings.pinSalt || settings.autoLockMinutes <= 0 || isLocked) return;
    let timer = window.setTimeout(() => setLocked(true), settings.autoLockMinutes * 60_000);
    const resetTimer = () => { window.clearTimeout(timer); timer = window.setTimeout(() => setLocked(true), settings.autoLockMinutes * 60_000); };
    window.addEventListener('pointerdown', resetTimer); window.addEventListener('keydown', resetTimer); window.addEventListener('touchstart', resetTimer);
    return () => { window.clearTimeout(timer); window.removeEventListener('pointerdown', resetTimer); window.removeEventListener('keydown', resetTimer); window.removeEventListener('touchstart', resetTimer); };
  }, [settings, isLocked, setLocked]);

  const unlock = async (event: FormEvent) => {
    event.preventDefault();
    if (!settings?.pinHash || !settings.pinSalt) { setLocked(false); return; }
    setPinBusy(true); setPinError('');
    const valid = await verifyPin(pinInput, settings.pinSalt, settings.pinHash);
    setPinBusy(false);
    if (valid) { setPinInput(''); setLocked(false); } else { setPinError('Неверный PIN. Попробуйте ещё раз.'); setPinInput(''); }
  };

  if (!securityReady) return <div className="lock-screen"><p className="eyebrow">OBSIDIAN GOLD · AURA OS</p><p className="lock-screen__hint">Подготовка локальной защиты…</p></div>;
  if (isLocked && settings?.pinHash) return <div className="lock-screen"><form className="lock-card" onSubmit={unlock}><span className="brand-mark" aria-hidden="true">A</span><p className="eyebrow">OBSIDIAN GOLD · AURA OS</p><h1>Интерфейс заблокирован</h1><p className="lock-screen__hint">Введите локальный PIN, чтобы продолжить. Данные IndexedDB не зашифрованы этим PIN.</p><label className="field-label">PIN-код<input className="field" type="password" inputMode="numeric" autoComplete="current-password" autoFocus value={pinInput} onChange={event => setPinInput(event.target.value)} /></label>{pinError && <p role="alert" className="notice">{pinError}</p>}<GoldButton type="submit" disabled={pinBusy || pinInput.length < 4}>{pinBusy ? 'Проверяем…' : 'Разблокировать'}</GoldButton></form></div>;

  return <div className="app-shell">
    <Sidebar active={activeScreen} collapsed={sidebarCollapsed} onNavigate={handleNavigate} onToggle={toggleSidebar} />
    <div className="app-frame"><main className="app-main" id="main-content"><Screen revision={revision} onPlayAuraIntroduction={playAuraIntroduction} isAuraGreetingPlaying={auraGreetingPlaying} savedUserName={savedUserName} /></main>
      <footer className="app-footer"><span>Obsidian Gold · Aura OS</span><span>Ваши записи остаются на этом устройстве</span></footer>
    </div>
    <BottomNavigation active={activeScreen} moreOpen={moreMenuOpen} onNavigate={handleNavigate} onToggleMore={toggleMoreMenu} />
  </div>;
}
