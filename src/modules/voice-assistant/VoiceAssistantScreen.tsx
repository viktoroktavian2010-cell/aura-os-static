import { memo, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { AppSettings, VoiceHistory } from '../../core/db/types';
import type { ParsedCommand } from '../../core/commands/commandParser';
import type { CommandResult } from '../../core/commands/commandRegistry';
import { dispatchCommand } from '../../core/commands/commandDispatcher';
import { auraUseCases } from '../../core/db/useCases';
import { useUiStore } from '../../core/store/uiStore';
import { useResource } from '../../shared/utils/useResource';
import { EmptyState, ErrorState, GlassCard, GoldButton, VoiceControl } from '../../shared/ui';
import { ScreenHeading } from '../../shared/ui/ScreenHeading';
import { formatDate } from '../../shared/utils/format';
import { ru } from '../../core/i18n/ru';
import { en } from '../../core/i18n/en';
import { getAuraVoiceLine, playAuraContextualScenario, playAuraVoiceLine } from '../../core/voice/voicePlayback';
import { dayCenterUseCases } from '../../core/db/dayCenter';

interface SpeechResultLike { 0: { transcript: string } }
interface SpeechEventLike { results: ArrayLike<SpeechResultLike>; resultIndex?: number }
interface RecognitionLike { lang: string; interimResults: boolean; maxAlternatives: number; continuous?: boolean; onspeechstart?: (() => void) | null; onresult: ((event: SpeechEventLike) => void) | null; onerror: ((event: { error: string }) => void) | null; onend: (() => void) | null; start: () => void; stop: () => void }
type RecognitionConstructor = new () => RecognitionLike;
const loadHistory = () => auraUseCases.listVoiceHistory();
const HISTORY_PAGE = 30;

// Memoized so typing in the textarea does not re-render (and re-layout) the whole history on every keystroke.
const HistoryList = memo(function HistoryList({ entries }: { entries: VoiceHistory[] }) {
  const [limit, setLimit] = useState(HISTORY_PAGE);
  const visible = useMemo(() => entries.slice(0, limit), [entries, limit]);
  return <><ul className="row-list">{visible.map(entry => <li className="data-row" key={entry.id}><div><strong>{entry.rawText}</strong><small>{entry.source === 'voice' ? 'Голос' : 'Текст'} · {formatDate(entry.createdAt)} · {entry.status === 'needs_confirmation' ? 'Ожидает подтверждения' : entry.replyText}</small></div></li>)}</ul>{entries.length > limit && <GoldButton type="button" variant="quiet" onClick={() => setLimit(value => value + HISTORY_PAGE)}>Показать ещё ({entries.length - limit})</GoldButton>}</>;
});

function readCachedUserName(): string {
  try { return window.localStorage.getItem('aura.profile.userName')?.trim() ?? ''; }
  catch { return ''; }
}

async function verifyMicrophoneAccess(): Promise<void> {
  if (!navigator.mediaDevices?.getUserMedia) return;
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  stream.getTracks().forEach(track => track.stop());
}

export function VoiceAssistantScreen({ revision }: { revision: number }) {
  const resource = useResource(loadHistory, revision);
  const [draft, setDraft] = useState(''); const [listening, setListening] = useState(false); const [source, setSource] = useState<VoiceHistory['source']>('text');
  const [notice, setNotice] = useState(''); const [clarification, setClarification] = useState<ParsedCommand | null>(null);
  const [confirmation, setConfirmation] = useState<{ result: CommandResult; entry: VoiceHistory } | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null); const [settingsLoaded, setSettingsLoaded] = useState(false); const shouldListenRef = useRef(false); const [nameDraft, setNameDraft] = useState(''); const [greetingPlayed, setGreetingPlayed] = useState(false);
  const [dayVoiceLine, setDayVoiceLine] = useState('');
  const recognition = useRef<RecognitionLike | null>(null); const greeted = useRef(false);
  const settingsRef = useRef<{ settings: AppSettings | null; loaded: boolean }>({ settings: null, loaded: false });
  const setPhase = useUiStore(s => s.setAuraPhase);
  const browser = window as Window & { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
  const Constructor = browser.SpeechRecognition ?? browser.webkitSpeechRecognition; const supported = Boolean(Constructor);
  settingsRef.current = { settings, loaded: settingsLoaded };
  const voiceLocale = settings?.locale ?? 'ru';
  const storedUserName = settings?.userName?.trim() ?? '';
  const personalizedPrompt = storedUserName
    ? voiceLocale === 'en' ? `Hello, ${storedUserName}, what tasks do you have for me?` : `Здравствуй, ${storedUserName}, какие задачи передо мной стоят?`
    : '';
  const welcomeText = getAuraVoiceLine('onboarding.first_greeting', voiceLocale)?.text ?? (voiceLocale === 'en' ? en.onboardingGreeting : ru.onboardingGreeting);
  const greetingAudioNote = voiceLocale === 'en'
    ? 'If a manifest MP3 is unavailable, this greeting remains text-only. Browser speech synthesis is disabled.'
    : 'Если MP3 из манифеста недоступен, приветствие остаётся текстовым. Синтез речи браузера отключён.';
  const prepareDaySummary = async () => {
    try {
      const day = await dayCenterUseCases.snapshot();
      const scenario = day.state.mode === 'morning' ? 'morning' : day.state.mode === 'evening' ? 'evening' : 'focus';
      const result = await playAuraContextualScenario(scenario, voiceLocale, {
        mode: day.state.mode,
        energy: day.state.energy,
        waterMl: day.state.waterMl,
        morningMovementCompleted: day.state.morningMovementCompleted,
        morningBreathingCompleted: day.state.morningBreathingCompleted,
        pendingTaskTitles: day.tasks.filter(task => task.status === 'open').slice(0, 2).map(task => task.title),
        openTaskCount: day.tasks.filter(task => task.status === 'open').length,
        completedTaskCount: day.tasks.filter(task => task.status === 'done').length,
        pendingReminderTitles: day.reminders.map(reminder => reminder.title),
        plannedMealCount: day.meals.length,
        completedMealCount: day.meals.filter(meal => Boolean(meal.completedAt)).length
      });
      setDayVoiceLine(result.line);
    } catch {
      setDayVoiceLine(voiceLocale === 'en' ? 'Your day summary is available as text; voice playback is currently unavailable.' : 'Сводка дня доступна в текстовом виде; голосовое воспроизведение сейчас недоступно.');
    }
  };

  useEffect(() => {
    let alive = true;
    void auraUseCases.getSettings().then(async value => {
      if (!alive) return;
      // IndexedDB settings are the source of truth; localStorage is a legacy
      // cache used only to recover a name saved by older onboarding versions.
      const userName = value.userName?.trim() || readCachedUserName() || null;
      const loadedSettings = { ...value, userName };
      setSettings(loadedSettings);
      setNameDraft(userName ?? '');
      setSettingsLoaded(true);

      // Reconcile a legacy cached name into settings so future launches read it
      // from the same persistent store. Never show onboarding while this runs.
      if (userName && !value.userName?.trim()) {
        try { await auraUseCases.updateSettings({ userName }); } catch { /* Cached name still prevents onboarding this session. */ }
      }

      // A saved name means onboarding is complete: show the personalized
      // active prompt immediately and never replay the introduction.
      if (userName) {
        setGreetingPlayed(true);
        greeted.current = true;
        return;
      }

      // Only users without a saved name receive the first-time introduction.
      if (greeted.current) return;
      greeted.current = true;
      const result = await playAuraVoiceLine('onboarding.first_greeting', value.locale);
      if (alive) setGreetingPlayed(result !== 'text-only');
    }).catch(error => {
      if (!alive) return;
      setSettingsLoaded(true);
      setNotice(error instanceof Error ? error.message : 'Не удалось загрузить настройки Aura.');
    });
    return () => { alive = false; };
  }, [revision]);

  // Stop dictation only when the screen unmounts, not on every data revision
  // (each saved command bumps `revision` and used to kill the microphone).
  useEffect(() => () => { shouldListenRef.current = false; recognition.current?.stop(); useUiStore.getState().setListening(false); }, []);

  const saveName = async (value: string) => { const name = value.trim().replace(/^(?:меня\s+зовут|моё\s+имя|мое\s+имя|зови\s+меня|называй\s+меня|я|my\s+name\s+is|call\s+me|i\s+am|i'm)\s+/iu, '').replace(/[,.!?;:].*$/u, '').replace(/\s+/g, ' ').slice(0, 60); if (!name) { setNotice(voiceLocale === 'en' ? 'Please type or say your name.' : 'Напишите или произнесите своё имя.'); return; } try { try { window.localStorage.setItem('aura.profile.userName', name); } catch { /* Storage may be disabled. */ } const updated = await auraUseCases.updateSettings({ userName: name }); setSettings(updated); setNameDraft(name); greeted.current = true; setGreetingPlayed(true); setNotice(voiceLocale === 'en' ? `Lovely to meet you, ${name}. Your name is saved on this device.` : `Рада знакомству, ${name}. Имя сохранено только на этом устройстве.`); } catch (error) { setNotice(error instanceof Error ? error.message : (voiceLocale === 'en' ? 'Could not save your name.' : 'Не удалось сохранить имя.')); } };

  const toggle = () => {
    if (listening) { shouldListenRef.current = false; recognition.current?.stop(); setListening(false); useUiStore.getState().setListening(false); setPhase('Idle'); return; }
    if (!Constructor) { setNotice('Распознавание речи не поддерживается этим браузером. Используйте текстовый ввод.'); return; }
    let instance: RecognitionLike;
    try { instance = new Constructor(); } catch { setNotice('Не удалось запустить распознавание речи. Используйте текстовый ввод.'); setListening(false); useUiStore.getState().setListening(false); return; }
    const deviceLocales = [navigator.language, ...(navigator.languages ?? [])].map(locale => locale.toLowerCase());
    instance.lang = settings?.locale === 'en' ? 'en-US' : deviceLocales.some(locale => locale.startsWith('uk')) ? 'uk-UA' : 'ru-RU'; instance.interimResults = false; instance.maxAlternatives = 1; instance.continuous = true; instance.onspeechstart = () => window.dispatchEvent(new Event('aura:speech-start'));
    instance.onresult = event => {
      const parts: string[] = [];
      for (let index = event.resultIndex ?? 0; index < event.results.length; index += 1) { const text = event.results[index]?.[0]?.transcript?.trim(); if (text) parts.push(text); }
      const transcript = parts.join(' ').trim(); if (!transcript) return;
      const { settings: current, loaded } = settingsRef.current;
      setSource('voice');
      if (loaded && !current?.userName) { setNameDraft(transcript); void saveName(transcript); }
      else if (current?.userName) { setDraft(old => `${old}${old ? ' ' : ''}${transcript}`); setNotice('Речь распознана. Проверьте текст и отправьте команду.'); }
    };
    instance.onerror = event => { window.dispatchEvent(new Event('aura:speech-end')); shouldListenRef.current = false; const reason = event.error === 'not-allowed' || event.error === 'service-not-allowed' ? 'Доступ к микрофону запрещён. Разрешите микрофон в настройках браузера или используйте текстовый ввод.' : `Ошибка распознавания речи: ${event.error}. Можно продолжить текстом.`; setNotice(reason); setListening(false); useUiStore.getState().setListening(false); setPhase('Error'); window.setTimeout(() => setPhase('Idle'), 1300); };
    instance.onend = () => { window.dispatchEvent(new Event('aura:speech-end')); if (shouldListenRef.current) { window.setTimeout(() => { try { instance.start(); } catch { shouldListenRef.current = false; setListening(false); useUiStore.getState().setListening(false); setPhase('Idle'); } }, 250); return; } setListening(false); useUiStore.getState().setListening(false); if (useUiStore.getState().auraPhase === 'Listening') setPhase('Idle'); };
    recognition.current = instance; shouldListenRef.current = true; setNotice(''); setListening(true); useUiStore.getState().setListening(true); setPhase('Listening'); void (async () => { try { await verifyMicrophoneAccess(); if (!shouldListenRef.current) return; instance.start(); } catch (error) { shouldListenRef.current = false; setListening(false); useUiStore.getState().setListening(false); setPhase('Error'); const denied = error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError'); setNotice(denied ? 'Доступ к микрофону запрещён. Разрешите микрофон для этого сайта в настройках браузера.' : 'Микрофон недоступен. Проверьте подключение и разрешения или используйте текстовый ввод.'); } })();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setPhase('Processing');
    setNotice('');
    // Same dispatcher as the Aura sphere: one parser, one executor, one history, one router.
    const outcome = await dispatchCommand({ text: draft, source, locale: voiceLocale === 'en' ? 'en' : 'ru', clarification, interactive: true });
    setNotice(outcome.replyText);
    if (!outcome.ok) { setPhase('Error'); window.setTimeout(() => setPhase('Idle'), 1300); return; }
    setClarification(outcome.clarification);
    setDraft('');
    if (outcome.status === 'needs_confirmation' && outcome.result && outcome.entry) setConfirmation({ result: outcome.result, entry: outcome.entry });
    setPhase(outcome.status === 'clarification' ? 'Idle' : 'Success');
    window.setTimeout(() => setPhase('Idle'), 1100);
  };
  const confirmAction = async () => { if (!confirmation?.result.confirm) return; setPhase('Processing'); try { const replyText = await confirmation.result.confirm(); await auraUseCases.updateVoiceEntry({ ...confirmation.entry, status: 'completed', replyText }); setNotice(replyText); setConfirmation(null); setPhase('Success'); window.setTimeout(() => setPhase('Idle'), 1000); } catch (error) { setNotice(error instanceof Error ? error.message : 'Подтверждённое действие не выполнено.'); setPhase('Error'); window.setTimeout(() => setPhase('Idle'), 1300); } };

  if (resource.error) return <><ScreenHeading eyebrow="AURA / VOICE" title="Голосовой помощник" description="История команд хранится локально; аудиозаписи не сохраняются."/><ErrorState message={resource.error} onRetry={resource.retry}/></>;
  return <><ScreenHeading eyebrow="AURA / VOICE" title="Голосовой помощник" description="Локальный голосовой и текстовый помощник с историей команд."/>
    {settingsLoaded && !storedUserName && <GlassCard className="panel-padding onboarding-card"><h2 className="section-title">{(settings?.locale ?? 'ru') === 'en' ? en.onboardingTitle : ru.onboardingTitle}</h2><p className="onboarding-greeting">{welcomeText}</p>{!greetingPlayed && <p className="field-hint">{greetingAudioNote} {(settings?.locale ?? 'ru') === 'en' ? en.audioFallback : 'Приветствие можно прочитать, а имя — ввести вручную.'}</p>}<div className="onboarding-name"><label className="field-label">{(settings?.locale ?? 'ru') === 'en' ? en.onboardingNameLabel : ru.onboardingNameLabel}<input className="field" value={nameDraft} maxLength={60} onChange={e => setNameDraft(e.target.value)} onKeyDown={e => { if(e.key==='Enter'){e.preventDefault();void saveName(nameDraft);} }} placeholder={(settings?.locale ?? 'ru') === 'en' ? 'Your name' : 'Ваше имя'} /></label><div className="form-actions"><GoldButton type="button" onClick={() => void saveName(nameDraft)}>{(settings?.locale ?? 'ru') === 'en' ? en.onboardingNameSave : ru.onboardingNameSave}</GoldButton><GoldButton type="button" variant="secondary" onClick={toggle}>{listening ? '…' : (settings?.locale ?? 'ru') === 'en' ? en.onboardingSpeakName : ru.onboardingSpeakName}</GoldButton></div></div></GlassCard>}
    {personalizedPrompt && <p className="field-hint voice-personal-greeting" role="status" aria-live="polite">{personalizedPrompt}</p>}
    <GlassCard className="panel-padding"><h2 className="section-title">{voiceLocale === 'en' ? 'A short update about today' : 'Коротко о сегодняшнем дне'}</h2>{dayVoiceLine && <p className="onboarding-greeting" role="status">{dayVoiceLine}</p>}<p className="field-hint">{greetingAudioNote}</p><GoldButton variant="secondary" onClick={() => void prepareDaySummary()}>{voiceLocale === 'en' ? 'Prepare day summary' : 'Подготовить сводку дня'}</GoldButton></GlassCard>
    <div className="voice-layout"><GlassCard className="panel-padding"><h2 className="section-title">Новая команда</h2><VoiceControl listening={listening} supported={supported} onToggle={toggle}/>{!supported && <p className="field-hint">Web Speech API недоступен: текстовый ввод работает без микрофона.</p>}
      <form className="form-stack" style={{ marginTop: 16 }} onSubmit={submit}><label className="field-label">Текст команды<textarea className="field" rows={4} value={draft} onChange={e => { setDraft(e.target.value); setSource('text'); setNotice(''); }} maxLength={1000} placeholder={clarification ? 'Ответьте на уточняющий вопрос…' : 'Например: добавь воду 250 мл, расход кофе 1250 USD, открой покупки'}/></label>{notice && <p className="notice" role="status">{notice}</p>}<div className="form-actions"><GoldButton type="submit" disabled={!draft.trim()}>{clarification ? 'Ответить' : 'Выполнить команду'}</GoldButton>{clarification && <GoldButton type="button" variant="quiet" onClick={() => { setClarification(null); setDraft(''); setNotice('Уточнение отменено.'); }}>Отмена</GoldButton>}</div></form>
      {confirmation && <div className="notice" role="alert"><p>{confirmation.result.replyText}</p><div className="form-actions"><GoldButton variant="danger" onClick={() => void confirmAction()}>{confirmation.result.confirmLabel ?? 'Подтвердить'}</GoldButton><GoldButton variant="quiet" onClick={() => { const entry=confirmation.entry; void auraUseCases.updateVoiceEntry({ ...entry, status:'received', replyText:'Действие отменено пользователем.' }); setConfirmation(null); setNotice('Действие отменено.'); }}>Отмена</GoldButton></div></div>}</GlassCard>
      <GlassCard className="panel-padding"><h2 className="section-title">История диалога</h2>{resource.loading ? <div className="loading-state">Загрузка…</div> : !resource.data?.length ? <EmptyState title="Нет записей" description="Текстовые и распознанные команды появятся здесь. Аудио не записывается." icon="voice-assistant"/> : <HistoryList entries={resource.data}/>}</GlassCard></div></>;
}
