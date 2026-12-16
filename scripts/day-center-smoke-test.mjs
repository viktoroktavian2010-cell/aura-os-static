import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

await import('fake-indexeddb/auto');
const { default: Dexie } = await import('dexie');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cache = resolve(root, 'node_modules/.cache/aura-day-center-tests');
await mkdir(cache, { recursive: true });
const compile = async (entry, name) => {
  const outfile = resolve(cache, `${name}.mjs`);
  await build({ entryPoints: [resolve(root, entry)], bundle: true, platform: 'node', format: 'esm', packages: 'external', define: { 'import.meta.env.BASE_URL': '"/"', __AURA_PUBLIC_AUDIO_FILES__: '[]' }, outfile });
  return import(`${pathToFileURL(outfile).href}?v=${Date.now()}-${Math.random()}`);
};
const schemaV1 = {
  healthLogs: 'id, type, date, createdAt, updatedAt', breathingSessions: 'id, technique, completedAt',
  financeTransactions: 'id, kind, categoryId, date, currency, createdAt, updatedAt', financeCategories: 'id, name, kind, isCustom, createdAt',
  budgets: 'id, categoryId, period, startDate, endDate, updatedAt', savingsAccounts: 'id, isReserve, currency, updatedAt',
  shoppingLists: 'id, title, archived, createdAt, updatedAt', shoppingItems: 'id, listId, checked, category, order, createdAt',
  goals: 'id, status, priority, targetDate, linkedSavingId, createdAt, updatedAt', voiceHistory: 'id, source, status, createdAt', appSettings: 'id, locale, updatedAt'
};
const schemaV2 = {
  ...schemaV1, mealPlans: 'id, day, mealType, completedAt, updatedAt', pantryItems: 'id, name, updatedAt',
  dailyTasks: 'id, day, status, priority, goalId, updatedAt', reminders: 'id, dueAt, status, taskId, snoozedUntil, updatedAt',
  dayCenterStates: 'id, day, mode, updatedAt'
};
const { AuraDatabase } = await compile('src/core/db/db.ts', 'db');
const { addLocalDays, localDateFromDayKey, localDayKey, localDayKeyFor } = await compile('src/core/db/schema.ts', 'schema');
const blankName = `aura-test-blank-${Date.now()}`;
const oldName = `aura-test-v1-${Date.now()}`;
const legacyDate = new Date().toISOString();

function testLocalCalendarHelpers() {
  const midnight = new Date(2026, 5, 1, 0, 5);
  assert.equal(localDayKey(midnight), '2026-06-01', 'local midnight must keep the user calendar day');
  assert.equal(localDayKey(localDateFromDayKey('2026-06-01')), '2026-06-01', 'day keys must round-trip at local midnight');
  assert.equal(localDateFromDayKey('2026-06-01').getHours(), 0, 'day-key parsing must not use UTC midnight');
  assert.equal(addLocalDays('2026-06-01', -1), '2026-05-31');
  assert.equal(addLocalDays('2026-06-01', 1), '2026-06-02');
  assert.equal(localDayKeyFor(new Date('2026-06-01T01:00:00.000Z'), '2026-05-31'), '2026-05-31', 'explicit stored local day must win over UTC conversion');
}

async function testFreshMigration() {
  const db = new AuraDatabase(blankName);
  await db.open();
  assert.equal(db.verno, 2);
  assert.deepEqual(new Set(db.tables.map(table => table.name)), new Set(Object.keys(schemaV2)));
  assert.equal(await db.dayCenterStates.count(), 0, 'fresh migration should not fabricate historical state');
  await db.close();
  await db.delete();
}

async function testPrefilledMigration() {
  const legacy = new Dexie(oldName);
  legacy.version(1).stores(schemaV1);
  await legacy.open();
  await legacy.table('healthLogs').add({ id: 'old-water', type: 'water', date: legacyDate, value: 375, unit: 'ml', note: '', createdAt: legacyDate, updatedAt: legacyDate });
  await legacy.table('healthLogs').add({ id: 'old-mood', type: 'mood', date: legacyDate, value: 4, unit: 'из 5', note: '', meta: { dayCenterScale: 5 }, createdAt: legacyDate, updatedAt: legacyDate });
  await legacy.table('healthLogs').add({ id: 'old-energy', type: 'energy', date: legacyDate, value: 2, unit: 'из 5', note: '', meta: { dayCenterScale: 5 }, createdAt: legacyDate, updatedAt: legacyDate });
  await legacy.table('breathingSessions').add({ id: 'old-breath', technique: 'box', durationSec: 60, cyclesCompleted: 4, completedAt: legacyDate });
  await legacy.table('goals').add({ id: 'old-goal', title: 'Existing goal', description: '', category: 'personal', status: 'active', priority: 'medium', startDate: null, targetDate: null, linkedSavingId: null, steps: [{ id: 'old-step', title: 'Existing step', completed: false, order: 0 }], createdAt: legacyDate, updatedAt: legacyDate });
  await legacy.close();

  const upgraded = new AuraDatabase(oldName);
  await upgraded.open();
  assert.equal(upgraded.verno, 2);
  assert.equal(await upgraded.healthLogs.count(), 3, 'health records must survive');
  assert.equal(await upgraded.breathingSessions.count(), 1, 'breathing records must survive');
  assert.equal((await upgraded.goals.get('old-goal'))?.steps[0]?.id, 'old-step', 'goal steps must survive');
  const dayKey = localDayKey();
  const state = await upgraded.dayCenterStates.get(dayKey);
  assert.ok(state, 'migration should seed today state');
  assert.equal(state.waterMl, 375);
  assert.equal(state.mood, 4);
  assert.equal(state.energy, 2);
  assert.equal(state.morningBreathingCompleted, true);
  await upgraded.close();
  await upgraded.delete();
}

async function testDayFlows() {
  const db = new Dexie('obsidian-gold-aura-os');
  db.version(2).stores(schemaV2);
  await db.open();
  await db.transaction('rw', db.goals, db.shoppingLists, db.shoppingItems, async () => {
    await db.goals.put({ id: 'goal-link', title: 'Goal', description: '', category: 'personal', status: 'active', priority: 'high', startDate: null, targetDate: null, linkedSavingId: null, steps: [{ id: 'step-link', title: 'Step', completed: false, order: 0 }], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    await db.shoppingLists.put({ id: 'list-active', title: 'Active', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), archived: false });
    await db.shoppingItems.put({ id: 'milk-listed', listId: 'list-active', name: 'Milk', quantity: 100, unit: 'ml', category: 'Food', estimatedPriceMinor: null, currency: 'USD', checked: false, order: 0, createdAt: new Date().toISOString() });
    await db.shoppingItems.put({ id: 'rice-purchased', listId: 'list-active', name: 'Rice', quantity: 1000, unit: 'g', category: 'Food', estimatedPriceMinor: null, currency: 'USD', checked: true, order: 1, createdAt: new Date().toISOString() });
  });
  const [{ dayCenterUseCases, shouldSuggestMorningPracticeRelief }, { repositories }] = await Promise.all([
    compile('src/core/db/dayCenter.ts', 'dayCenter'), compile('src/core/db/repositories.ts', 'repositories')
  ]);
  const today = localDayKey();
  try {
    await dayCenterUseCases.addPantryStock('Flour', 600, 'g');
    const meal = await dayCenterUseCases.addMeal({ day: today, mealType: 'lunch', title: 'Soup', servings: 2, ingredients: [
      { name: 'Flour', quantityPerServing: 500, unit: 'g' }, { name: 'Milk', quantityPerServing: 400, unit: 'ml' }, { name: 'Rice', quantityPerServing: 500, unit: 'g' }
    ] });
    await dayCenterUseCases.addMeal({ day: addLocalDays(today, 1), mealType: 'dinner', title: 'Tomorrow oats', servings: 1, ingredients: [{ name: 'Oats', quantityPerServing: 40, unit: 'g' }] });
    const reconcile1 = await dayCenterUseCases.addMissingMealNeedsToShopping(1);
    assert.equal(reconcile1.positions, 2);
    assert.equal(reconcile1.plannedMeals, 1, 'one-day window includes today but not tomorrow');
    const lines = await db.shoppingItems.where('listId').equals('list-active').toArray();
    assert.equal(lines.find(item => item.name === 'Flour')?.quantity, 400, JSON.stringify({ lines, allLists: await db.shoppingLists.toArray(), pantry: await db.pantryItems.toArray() }));
    assert.equal(lines.find(item => item.name === 'Milk')?.quantity, 800);
    assert.equal(lines.filter(item => item.name.toLowerCase() === 'rice').length, 1, 'checked purchased line must not be duplicated');
    assert.equal(lines.find(item => item.name === 'Rice')?.quantity, 1000, 'checked purchased quantity covers meal demand');
    assert.equal((await dayCenterUseCases.addMissingMealNeedsToShopping(1)).positions, 0, 'repeat reconciliation must not create duplicates');
    assert.equal(await db.shoppingItems.where('listId').equals('list-active').count(), 3);
    const twoDayReconcile = await dayCenterUseCases.addMissingMealNeedsToShopping(2);
    assert.equal(twoDayReconcile.plannedMeals, 2);
    assert.equal((await db.shoppingItems.where('listId').equals('list-active').toArray()).find(item => item.name === 'Oats')?.quantity, 40);
    assert.equal((await dayCenterUseCases.addMissingMealNeedsToShopping(2)).positions, 0, 'two-day reconciliation must also be idempotent');

    const task = await dayCenterUseCases.addDailyTask('Finish goal step', { goalId: 'goal-link', goalStepId: 'step-link' });
    await dayCenterUseCases.completeTask(task.id);
    const goal = await db.goals.get('goal-link');
    assert.equal(goal?.steps[0]?.completed, true);
    assert.ok(goal?.steps[0]?.completedAt);

    const reminder = await dayCenterUseCases.createReminder('Take a break');
    const snoozed = await dayCenterUseCases.snoozeReminder(reminder.id, 30);
    assert.ok(Date.parse(snoozed.dueAt) - Date.now() > 29 * 60_000);
    await dayCenterUseCases.completeReminder(reminder.id);
    assert.equal((await db.reminders.get(reminder.id))?.status, 'done');
    assert.equal((await db.dailyTasks.get(reminder.taskId))?.status, 'done');

    await dayCenterUseCases.addWater(250);
    await dayCenterUseCases.setWellbeing('energy', 2);
    const autoState = await dayCenterUseCases.setMode('morning', true);
    assert.equal(autoState.mode, 'recovery', 'low energy should switch automatic mode to recovery');
    const incompletePractice = { morningMovementCompleted: false, morningBreathingCompleted: false, morningPracticeSkipped: false };
    assert.equal(shouldSuggestMorningPracticeRelief(incompletePractice, 10), false, 'unfinished practice before 11:00 is not an urgent relief prompt');
    assert.equal(shouldSuggestMorningPracticeRelief(incompletePractice, 11), true, 'unfinished practice after 11:00 may prompt relief');
    assert.equal(shouldSuggestMorningPracticeRelief({ ...incompletePractice, morningPracticeSkipped: true }, 11), false, 'explicit skip suppresses practice-based relief');
    await dayCenterUseCases.skipMorningPractice();
    assert.equal((await dayCenterUseCases.snapshot()).state.morningPracticeSkipped, true);
    await dayCenterUseCases.markMorningMovement();
    assert.equal((await dayCenterUseCases.snapshot()).state.morningPracticeSkipped, false, 'resuming practice clears the skip flag');
    await db.breathingSessions.add({ id: 'today-breath', technique: 'box', durationSec: 60, cyclesCompleted: 4, completedAt: new Date().toISOString() });
    await dayCenterUseCases.completeMeal(meal.id);
    assert.equal(await db.healthLogs.where('type').equals('nutrition').count(), 1);
    assert.equal((await db.pantryItems.toArray()).find(item => item.name === 'Flour')?.quantity, 0);
    assert.equal(await dayCenterUseCases.claimVoiceCooldown('smoke-test', 20), true);
    assert.equal(await dayCenterUseCases.claimVoiceCooldown('smoke-test', 20), false, 'voice line cooldown should suppress repeats');

    const analytics = await repositories.analytics.comparePeriods(30);
    const activity = analytics.current.dayActivity.find(day => day.date === today);
    assert.ok(activity, JSON.stringify({ today, dates: analytics.current.dayActivity.map(day => day.date).slice(-4) }));
    assert.equal(analytics.current.dayActivity.length, 30, 'daily activity chart must receive 30 local-day buckets');
    assert.equal(analytics.current.health.daily.length, 30, 'health chart must receive 30 local-day buckets');
    assert.equal(analytics.current.dayActivity[0].date, addLocalDays(today, -29), 'first bucket is 29 local days before today');
    assert.equal(analytics.current.dayActivity.at(-1).date, today, 'last bucket includes the current local day');
    assert.equal(activity.tasks, 2, 'task and completed reminder task count once each');
    assert.equal(activity.goalSteps, 1, 'linked goal step counts once');
    assert.equal(activity.reminders, 1);
    assert.equal(activity.meals, 1);
    assert.equal(activity.waterMl, 250);
    assert.equal(activity.practices, 2, 'morning movement and breathing session both contribute to practice analytics');
    assert.ok(analytics.current.health.daily.at(-1).count > 0, 'current-day health bar includes filled records for today');
    const { createBackup, validateBackupText, restoreBackup } = await compile('src/core/db/backup.ts', 'backup');
    const newBackup = await createBackup();
    const decoded = JSON.parse(newBackup);
    assert.equal(decoded.version, 2);
    assert.equal(Object.keys(decoded.tables).length, 16);
    const validatedNew = await validateBackupText(newBackup);
    assert.equal(validatedNew.counts.dailyTasks, 2);
    await restoreBackup(newBackup);
    assert.equal(await db.dailyTasks.count(), 2, 'v2 restore should restore day-center rows');
    assert.equal(await db.mealPlans.count(), 2);

    const legacyTables = Object.fromEntries(['healthLogs','breathingSessions','financeTransactions','financeCategories','budgets','savingsAccounts','shoppingLists','shoppingItems','goals','voiceHistory','appSettings'].map(name => [name, []]));
    legacyTables.healthLogs = [{ id: 'legacy-backup-log', type: 'water', date: legacyDate, value: 100, unit: 'ml', createdAt: legacyDate, updatedAt: legacyDate }];
    const unsignedLegacy = { format: 'obsidian-gold-aura-os-backup', version: 1, createdAt: legacyDate, tables: legacyTables };
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(unsignedLegacy)));
    const checksum = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
    const legacyBackup = JSON.stringify({ ...unsignedLegacy, checksum });
    const legacyValidation = await validateBackupText(legacyBackup);
    assert.equal(legacyValidation.counts.healthLogs, 1);
    await restoreBackup(legacyBackup);
    assert.equal(await db.healthLogs.count(), 1, 'legacy restore should preserve old health rows');
    assert.equal(await db.healthLogs.get('legacy-backup-log') !== undefined, true);
    assert.equal(await db.dailyTasks.count(), 0, 'legacy import should initialize new tables empty');
    assert.equal(await db.dayCenterStates.count(), 0);
    console.log('PASS: fresh v1->v2 database; populated v1->v2 migration preserves records and seeds state; meal/pantry/shopping idempotency; task-goal linkage; reminder snooze/done; wellbeing/water/practice/meal analytics; voice cooldown; v2 backup export/restore; legacy v1 backup import.');
  } finally {
    await Promise.all(db.tables.map(table => table.clear()));
    db.close();
  }
}

try {
  testLocalCalendarHelpers();
  await testFreshMigration();
  await testPrefilledMigration();
  const voice = await compile('src/core/voice/voicePlayback.ts', 'voicePlayback');
  const manifest = JSON.parse(await readFile(resolve(root, 'docs/aura-voice-manifest.json'), 'utf8'));
  assert.ok(manifest.lines.some(line => line.id === 'onboarding.first_greeting'), 'existing first-greeting manifest line must remain available');
  assert.ok(manifest.lines.some(line => line.id === 'onboarding.returning_greeting'), 'existing returning-greeting manifest line must remain available');
  assert.equal(existsSync(resolve(root, 'public/audio/ru/ElevenLabs_audio_composition_2026-11-30T16_48_30.mp3')), false, 'reference greeting MP3 is absent and must not be fabricated');
  assert.equal(existsSync(resolve(root, 'public/audio/ru/.gitkeep')), true, 'empty RU audio directory marker must remain');
  assert.equal(existsSync(resolve(root, 'public/audio/en/.gitkeep')), true, 'empty EN audio directory marker must remain');
  const context = { mode: 'focus', energy: 2, waterMl: 500, morningMovementCompleted: false, morningBreathingCompleted: true, pendingTaskTitles: ['Prepare report'], openTaskCount: 3, completedTaskCount: 2, pendingReminderTitles: ['Call Alex'], plannedMealCount: 2, completedMealCount: 1, shoppingAdded: 1, shoppingItemNames: ['Oats'] };
  assert.match(voice.buildAuraContextLine('morning', 'ru', context), /энергия сейчас — 2 из 5/i);
  assert.match(voice.buildAuraContextLine('focus', 'ru', context), /Prepare report/);
  assert.match(voice.buildAuraContextLine('nutrition_shopping', 'ru', context), /добавлено позиций: 1/);
  assert.match(voice.buildAuraContextLine('reminders_state', 'ru', { reminderTitle: 'Call Alex', reminderAction: 'snoozed' }), /отложено на 30 минут/);
  assert.match(voice.buildAuraContextLine('reminders_state', 'en', { reminderTitle: 'Call Alex', reminderAction: 'done' }), /marked done/);
  assert.match(voice.buildAuraContextLine('evening', 'en', context), /500 millilitres/);
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  try {
    if (previousWindow) delete globalThis.window;
    assert.equal(await voice.playAuraVoiceLine('onboarding.first_greeting', 'ru'), 'text-only', 'headless greeting must safely fall back to readable text');
    const values = new Map();
    Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage: { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) } } });
    const first = await voice.playAuraContextualScenario('morning', 'ru', context, 60_000);
    const second = await voice.playAuraContextualScenario('morning', 'ru', context, 60_000);
    assert.equal(first.result, 'text-only', 'missing browser speech API must return text without throwing');
    assert.equal(second.result, 'suppressed', 'same situational line must be suppressed during cooldown');
    assert.equal(first.line, second.line);
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else delete globalThis.window;
  }
  await testDayFlows();
} finally {
  await rm(cache, { recursive: true, force: true });
}
