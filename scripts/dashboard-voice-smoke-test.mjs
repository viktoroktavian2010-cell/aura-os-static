import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { mkdir, rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cache = resolve(root, 'node_modules/.cache/aura-dashboard-voice-tests');
await mkdir(cache, { recursive: true });

try {
  await build({
    entryPoints: [
      resolve(root, 'src/core/commands/commandParser.ts'),
      resolve(root, 'src/core/commands/commandDispatcher.ts'),
      resolve(root, 'src/core/events/eventBus.ts'),
      resolve(root, 'src/core/db/db.ts'),
      resolve(root, 'src/core/voice/auraVoiceInput.ts'),
      resolve(root, 'src/core/voice/voicePlayback.ts'),
      resolve(root, 'src/modules/dashboard/dashboardControlStore.ts')
    ],
    bundle: true,
    splitting: true,
    platform: 'node',
    format: 'esm',
    packages: 'external',
    define: { __AURA_PUBLIC_AUDIO_FILES__: '[]' },
    outdir: cache,
    outExtension: { '.js': '.mjs' }
  });

  const [
    { parseCommand },
    { dispatchCommand, resolveClarification },
    { eventBus },
    { db },
    { auraVoice },
    { playAuraVoiceLine },
    { useDashboardControlStore }
  ] = await Promise.all([
    import(`${pathToFileURL(resolve(cache, 'core/commands/commandParser.mjs')).href}?test=${Date.now()}`),
    import(`${pathToFileURL(resolve(cache, 'core/commands/commandDispatcher.mjs')).href}?test=${Date.now()}`),
    import(`${pathToFileURL(resolve(cache, 'core/events/eventBus.mjs')).href}?test=${Date.now()}`),
    import(`${pathToFileURL(resolve(cache, 'core/db/db.mjs')).href}?test=${Date.now()}`),
    import(`${pathToFileURL(resolve(cache, 'core/voice/auraVoiceInput.mjs')).href}?test=${Date.now()}`),
    import(`${pathToFileURL(resolve(cache, 'core/voice/voicePlayback.mjs')).href}?test=${Date.now()}`),
    import(`${pathToFileURL(resolve(cache, 'modules/dashboard/dashboardControlStore.mjs')).href}?test=${Date.now()}`)
  ]);

  assert.equal(await playAuraVoiceLine('onboarding.quick_greeting', 'ru'), 'text-only');

  assert.deepEqual(parseCommand('открой погоду'), { kind: 'dashboard_control', action: { type: 'weather.open' } });
  assert.deepEqual(parseCommand('закрий прогноз'), { kind: 'dashboard_control', action: { type: 'weather.close' } });
  assert.deepEqual(parseCommand('відкрий меню швидких дій'), { kind: 'dashboard_control', action: { type: 'menu.open' } });
  assert.deepEqual(parseCommand('сховай меню'), { kind: 'dashboard_control', action: { type: 'menu.close' } });
  assert.deepEqual(parseCommand('покажи зведення дня'), { kind: 'dashboard_control', action: { type: 'summary.open' } });
  assert.deepEqual(parseCommand('закрой сводку дня'), { kind: 'dashboard_control', action: { type: 'summary.close' } });
  assert.deepEqual(parseCommand('зосередься на задачах'), { kind: 'dashboard_control', action: { type: 'summary.open' } });
  assert.deepEqual(parseCommand('сфокусируйся на финансах'), { kind: 'dashboard_control', action: { type: 'widget.focus', widget: 'finance' } });
  assert.deepEqual(parseCommand('відкрий картку розкладу'), { kind: 'dashboard_control', action: { type: 'summary.open' } });
  assert.deepEqual(parseCommand('фокус на погоді'), { kind: 'dashboard_control', action: { type: 'weather.open' } });
  assert.deepEqual(parseCommand('покажи меню быстрых действий'), { kind: 'dashboard_control', action: { type: 'menu.open' } });
  assert.deepEqual(parseCommand('покажи аналитику за 30 дней'), { kind: 'dashboard_control', action: { type: 'activity.period', days: 30 } });
  assert.deepEqual(parseCommand('покажи аналітику за 7 днів'), { kind: 'dashboard_control', action: { type: 'activity.period', days: 7 } });
  assert.deepEqual(parseCommand('show activity for 7 days'), { kind: 'dashboard_control', action: { type: 'activity.period', days: 7 } });
  assert.deepEqual(parseCommand('убери фокус'), { kind: 'dashboard_control', action: { type: 'widget.clear-focus' } });
  assert.deepEqual(parseCommand('на главную'), { kind: 'dashboard_control', action: { type: 'dashboard.reset' } });
  assert.deepEqual(parseCommand('додому'), { kind: 'dashboard_control', action: { type: 'dashboard.reset' } });
  assert.deepEqual(parseCommand('закрыть'), { kind: 'dashboard_control', action: { type: 'dashboard.reset' } });
  assert.deepEqual(parseCommand('открой покупки'), { kind: 'navigate', screen: 'shopping' });
  assert.deepEqual(parseCommand('відкрий завдання'), { kind: 'navigate', screen: 'day-center' });
  assert.deepEqual(parseCommand('добавь воду 250 мл'), { kind: 'add_water', amountMl: 250 });
  assert.deepEqual(parseCommand('додай витрата кава 1250 USD'), { kind: 'transaction', transactionKind: 'expense', title: 'кава', amountMinor: 1250, currency: 'USD' });
  assert.deepEqual(parseCommand('додай витрата кава 1250 UAH'), { kind: 'transaction', transactionKind: 'expense', title: 'кава', amountMinor: 1250, currency: 'UAH' });
  assert.deepEqual(parseCommand('додай витрата кава 1250 гривень'), { kind: 'transaction', transactionKind: 'expense', title: 'кава', amountMinor: 1250, currency: 'UAH' });
  assert.deepEqual(parseCommand('додай витрата кава 1250 гривнями'), { kind: 'transaction', transactionKind: 'expense', title: 'кава', amountMinor: 1250, currency: 'UAH' });
  assert.deepEqual(parseCommand('додай витрата кава 1250 RUB'), { kind: 'unknown' });
  assert.deepEqual(resolveClarification({ kind: 'transaction', transactionKind: 'expense', title: 'coffee' }, '1250 гривень'), { kind: 'transaction', transactionKind: 'expense', title: 'coffee', amountMinor: 1250, currency: 'UAH' });
  assert.deepEqual(resolveClarification({ kind: 'transaction', transactionKind: 'expense', title: 'coffee' }, '1250 RUB'), { kind: 'unknown' });
  assert.deepEqual(parseCommand('Открой погоду.'), { kind: 'dashboard_control', action: { type: 'weather.open' } });
  assert.deepEqual(parseCommand('Аура, покажи мне погоду!'), { kind: 'dashboard_control', action: { type: 'weather.open' } });
  assert.deepEqual(parseCommand('будь ласка, покажи погоду!'), { kind: 'dashboard_control', action: { type: 'weather.open' } });
  assert.deepEqual(parseCommand('відкрий погоду, будь ласка!'), { kind: 'dashboard_control', action: { type: 'weather.open' } });
  assert.deepEqual(parseCommand('Покажи аналитику за 7 дней…'), { kind: 'dashboard_control', action: { type: 'activity.period', days: 7 } });
  assert.deepEqual(parseCommand('“Show me the weather.”'), { kind: 'dashboard_control', action: { type: 'weather.open' } });
  assert.deepEqual(parseCommand('Hey Aura, open menu!'), { kind: 'dashboard_control', action: { type: 'menu.open' } });
  assert.deepEqual(parseCommand('Please, show me the weather.'), { kind: 'dashboard_control', action: { type: 'weather.open' } });
  assert.deepEqual(parseCommand('открой, пожалуйста, меню ещё'), { kind: 'dashboard_control', action: { type: 'menu.open' } });
  assert.deepEqual(parseCommand('“На главную!”'), { kind: 'dashboard_control', action: { type: 'dashboard.reset' } });

  const store = useDashboardControlStore;
  const observedVoiceActions = [];
  const unsubscribe = eventBus.on('DASHBOARD_CONTROL_REQUESTED', ({ action, replyText }) => {
    observedVoiceActions.push(action);
    store.getState().applyVoiceAction(action, replyText);
  });
  const voice = text => dispatchCommand({ text, source: 'voice', locale: 'ru', interactive: false });

  await voice('Аура, покажи мне погоду!');
  assert.equal(store.getState().isExpanded, true);
  assert.equal(store.getState().focusedWidget, 'weather');
  await voice('закрий прогноз');
  assert.equal(store.getState().isExpanded, false);
  await voice('Hey Aura, open menu!');
  assert.equal(store.getState().isMoreOpen, true);
  await voice('сховай меню');
  assert.equal(store.getState().isMoreOpen, false);
  await voice('Аура, будь ласка, покажи зведення дня!');
  assert.equal(store.getState().isDaySummaryOpen, true);
  assert.equal(store.getState().focusedWidget, 'day-center');
  await voice('close daily summary.');
  assert.equal(store.getState().isDaySummaryOpen, false);
  await voice('сфокусируйся на финансах');
  assert.equal(store.getState().focusedWidget, 'finance');
  await voice('Домой!!!');
  assert.equal(store.getState().isExpanded, false);
  assert.equal(store.getState().isMoreOpen, false);
  assert.equal(store.getState().focusedWidget, null);
  assert.equal(store.getState().isDaySummaryOpen, false);
  assert.equal(observedVoiceActions.length, 8);
  unsubscribe();

  store.getState().applyVoiceAction({ type: 'activity.period', days: 30 }, 'Активность за месяц.');
  assert.equal(store.getState().summaryDays, 30);
  assert.equal(store.getState().focusedWidget, 'analytics');
  store.getState().applyVoiceAction({ type: 'widget.focus', widget: 'health' }, 'Выделяю здоровье.');
  assert.equal(store.getState().focusedWidget, 'health');
  assert.equal(store.getState().voiceStatus, 'Выделяю здоровье.');
  store.getState().applyVoiceAction({ type: 'widget.clear-focus' }, 'Выделение снято.');
  assert.equal(store.getState().focusedWidget, null);

  const originalWindow = globalThis.window;
  const originalNavigator = globalThis.navigator;
  class MockRecognition {
    static latest;
    static instances = [];
    lang = '';
    interimResults = false;
    maxAlternatives = 1;
    continuous = false;
    onspeechstart = null;
    onresult = null;
    onerror = null;
    onend = null;
    started = false;
    startCalls = 0;
    stopCalls = 0;
    constructor() { MockRecognition.latest = this; MockRecognition.instances.push(this); }
    start() { this.started = true; this.startCalls += 1; }
    stop() { this.stopCalls += 1; this.onend?.(); }
  }
  try {
    Object.defineProperty(globalThis, 'window', { configurable: true, value: { dispatchEvent: () => true } });
    const unsupportedCalls = [];
    assert.equal(await auraVoice.start({ locale: 'uk', onTranscript() {}, onError: error => unsupportedCalls.push(error), onEnd: () => unsupportedCalls.push('end') }), false);
    assert.match(unsupportedCalls[0], /не поддерживается/i);
    assert.equal(unsupportedCalls[1], 'end');

    Object.defineProperty(globalThis, 'window', { configurable: true, value: { SpeechRecognition: MockRecognition, dispatchEvent: () => true } });
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) } } });
    let ended = 0;
    assert.equal(await auraVoice.start({ locale: 'uk', onTranscript() {}, onError(error) { throw new Error(error); }, onEnd: () => { ended += 1; } }), true);
    assert.equal(MockRecognition.latest.lang, 'uk-UA');
    assert.equal(MockRecognition.latest.started, true);
    auraVoice.stop();
    assert.equal(ended, 1);
    assert.equal(auraVoice.isListening(), false);

    const firstSessionEnds = [];
    const secondSessionEnds = [];
    await auraVoice.start({ locale: 'ru', onTranscript() {}, onError(error) { throw new Error(error); }, onEnd: () => firstSessionEnds.push('end') });
    const firstRecognition = MockRecognition.latest;
    await auraVoice.start({ locale: 'en', onTranscript() {}, onError(error) { throw new Error(error); }, onEnd: () => secondSessionEnds.push('end') });
    const secondRecognition = MockRecognition.latest;
    assert.equal(firstRecognition.stopCalls, 1);
    assert.deepEqual(firstSessionEnds, ['end']);
    assert.equal(secondRecognition.lang, 'en-US');
    assert.equal(secondRecognition.startCalls, 1);
    auraVoice.stop();
    assert.deepEqual(secondSessionEnds, ['end']);
    assert.equal(auraVoice.isListening(), false);

    let silenceError = '';
    let silenceEnded = 0;
    await auraVoice.start({ locale: 'uk', onTranscript() {}, onError: error => { silenceError = error; }, onEnd: () => { silenceEnded += 1; } });
    MockRecognition.latest.onerror?.({ error: 'no-speech' });
    assert.match(silenceError, /не услышала голос/i);
    assert.equal(silenceEnded, 1);
    assert.equal(auraVoice.isListening(), false);

    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: { getUserMedia: async () => { throw new DOMException('denied', 'NotAllowedError'); } } } });
    const deniedCalls = [];
    assert.equal(await auraVoice.start({ locale: 'ru', onTranscript() {}, onError: error => deniedCalls.push(error), onEnd: () => deniedCalls.push('end') }), false);
    assert.match(deniedCalls[0], /доступ к микрофону запрещён/i);
    assert.equal(deniedCalls[1], 'end');
    assert.equal(auraVoice.isListening(), false);
  } finally {
    auraVoice.stop();
    if (originalWindow === undefined) delete globalThis.window;
    else Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow });
    if (originalNavigator === undefined) delete globalThis.navigator;
    else Object.defineProperty(globalThis, 'navigator', { configurable: true, value: originalNavigator });
  }

  db.close();
  await db.delete();
  console.log('PASS: RU/UK/EN command parsing and transcript normalization, dispatcher-to-Zustand updates, recognition double-start/manual-stop/no-speech cleanup, unsupported-browser and denied-microphone fallback, and uk-UA recognition locale.');
} finally {
  await rm(cache, { recursive: true, force: true });
}
