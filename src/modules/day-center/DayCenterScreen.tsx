import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { dayCenterUseCases, shouldSuggestMorningPracticeRelief } from '../../core/db/dayCenter';
import { auraUseCases } from '../../core/db/useCases';
import type { DayMode, MealType, TaskPriority } from '../../core/db/types';
import { dayCenterCopy } from '../../core/i18n/dayCenter';
import { playAuraContextualScenario, type AuraContextScenario, type AuraDayVoiceContext } from '../../core/voice/voicePlayback';
import { useResource } from '../../shared/utils/useResource';
import { ChartCard, ErrorState, GlassCard, GoldButton, ProgressRing } from '../../shared/ui';
import { ScreenHeading } from '../../shared/ui/ScreenHeading';

const load = async () => Promise.all([dayCenterUseCases.snapshot(), auraUseCases.getSettings()]);
type QuickType = 'task' | 'reminder' | 'shopping';
type TypeChoice = 'auto' | QuickType;
const detectType = (text: string): QuickType => {
  if (/напомни|напоминан|remind/i.test(text)) return 'reminder';
  if (/купить|покупк|продукт|buy |shopping/i.test(text)) return 'shopping';
  return 'task';
};
const parseIngredients = (raw: string) => raw.split(/[;,\n]/).map(part => part.trim()).filter(Boolean).map(part => {
  const match = part.match(/^(.+?)\s+(\d+(?:[.,]\d+)?)\s*([^\s]+)$/);
  if (!match) throw new Error(`Не удалось разобрать ингредиент «${part}». Формат: продукт количество единица.`);
  return { name: match[1].trim(), quantityPerServing: Number(match[2].replace(',', '.')), unit: match[3].trim() };
});
const mealKeys: Record<MealType, 'breakfast' | 'lunch' | 'dinner' | 'snack'> = { breakfast: 'breakfast', lunch: 'lunch', dinner: 'dinner', snack: 'snack' };
const modeKeys: Record<DayMode, 'morning' | 'focus' | 'evening' | 'recovery'> = { morning: 'morning', focus: 'focus', evening: 'evening', recovery: 'recovery' };
const priorities: TaskPriority[] = ['high', 'medium', 'low'];

export function DayCenterScreen({ revision }: { revision: number }) {
  const resource = useResource(load, revision);
  const [notice, setNotice] = useState('');
  const [quickText, setQuickText] = useState('');
  const [typeChoice, setTypeChoice] = useState<TypeChoice>('auto');
  const [goalLink, setGoalLink] = useState('');
  const [mood, setMood] = useState('3');
  const [energy, setEnergy] = useState('3');
  const [mealType, setMealType] = useState<MealType>('breakfast');
  const [mealTitle, setMealTitle] = useState('');
  const [servings, setServings] = useState('1');
  const [ingredientsText, setIngredientsText] = useState('');
  const [stockName, setStockName] = useState('');
  const [stockQuantity, setStockQuantity] = useState('');
  const [stockUnit, setStockUnit] = useState('г');
  const [insight, setInsight] = useState('');
  const data = resource.data?.[0];
  const locale = resource.data?.[1]?.locale ?? 'ru';
  const t = dayCenterCopy[locale];
  const detectedType = typeChoice === 'auto' ? detectType(quickText) : typeChoice;
  const pendingTasks = data?.tasks.filter(task => task.status === 'open') ?? [];
  const completedTasks = data?.tasks.filter(task => task.status === 'done') ?? [];
  const reliefNeeded = Boolean(data && ((data.state.energy !== null && data.state.energy <= 2) || shouldSuggestMorningPracticeRelief(data.state)));
  const linkedGoalSteps = useMemo(() => data?.goals.flatMap(goal => goal.steps.filter(step => !step.completed).map(step => ({ goalId: goal.id, stepId: step.id, label: `${goal.title} · ${step.title}` }))) ?? [], [data?.goals]);

  useEffect(() => {
    if (!data) return;
    const scenario: AuraContextScenario = data.state.mode === 'morning' ? 'morning' : data.state.mode === 'evening' ? 'evening' : 'focus';
    const context: AuraDayVoiceContext = {
      mode: data.state.mode,
      energy: data.state.energy,
      waterMl: data.state.waterMl,
      morningMovementCompleted: data.state.morningMovementCompleted,
      morningBreathingCompleted: data.state.morningBreathingCompleted,
      pendingTaskTitles: data.tasks.filter(task => task.status === 'open').slice(0, 2).map(task => task.title),
      openTaskCount: data.tasks.filter(task => task.status === 'open').length,
      completedTaskCount: data.tasks.filter(task => task.status === 'done').length,
      pendingReminderTitles: data.reminders.map(reminder => reminder.title),
      plannedMealCount: data.meals.length,
      completedMealCount: data.meals.filter(meal => Boolean(meal.completedAt)).length
    };
    void playAuraContextualScenario(scenario, locale, context).then(result => setInsight(result.line)).catch(() => undefined);
  }, [data, locale]);

  useEffect(() => {
    if (data) { setMood(String(data.state.mood ?? 3)); setEnergy(String(data.state.energy ?? 3)); }
  }, [data?.state.mood, data?.state.energy]);

  useEffect(() => {
    const refresh = () => { void dayCenterUseCases.refreshAutomaticMode().catch(() => undefined); };
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  if (resource.error) return <><ScreenHeading eyebrow={t.eyebrow} title={t.title} description={t.description}/><ErrorState message={resource.error} onRetry={resource.retry}/></>;

  const action = async (operation: () => Promise<unknown>, message: string = t.saved): Promise<boolean> => {
    try { await operation(); setNotice(message); return true; }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Не удалось сохранить.'); return false; }
  };

  const showContextualLine = async (scenario: AuraContextScenario, extra: Partial<AuraDayVoiceContext> = {}) => {
    if (!data) return;
    const context: AuraDayVoiceContext = {
      mode: data.state.mode, energy: data.state.energy, waterMl: data.state.waterMl,
      morningMovementCompleted: data.state.morningMovementCompleted, morningBreathingCompleted: data.state.morningBreathingCompleted,
      pendingTaskTitles: pendingTasks.slice(0, 2).map(task => task.title), openTaskCount: pendingTasks.length,
      completedTaskCount: completedTasks.length, pendingReminderTitles: data.reminders.map(reminder => reminder.title),
      plannedMealCount: data.meals.length, completedMealCount: data.meals.filter(meal => Boolean(meal.completedAt)).length,
      shoppingItemNames: data.shoppingItems.map(item => item.name), ...extra
    };
    const result = await playAuraContextualScenario(scenario, locale, context);
    setInsight(result.line);
  };

  const updateReminder = async (reminder: NonNullable<typeof data>['reminders'][number], kind: 'done' | 'snoozed') => {
    const succeeded = await action(
      () => kind === 'done' ? dayCenterUseCases.completeReminder(reminder.id) : dayCenterUseCases.snoozeReminder(reminder.id, 30),
      kind === 'done' ? (locale === 'en' ? 'Reminder completed.' : 'Напоминание выполнено.') : t.snooze
    );
    if (succeeded) await showContextualLine('reminders_state', { reminderTitle: reminder.title, reminderAction: kind });
  };

  const submitQuick = async (event: FormEvent) => {
    event.preventDefault();
    const text = quickText.trim(); if (!text) return;
    const title = text.replace(/^(?:напомни(?:ть)?(?: мне)?|remind me to|купи|купить|добавь в покупки|buy)\s*/i, '').trim() || text;
    const link = goalLink ? goalLink.split('::') : [];
    if (detectedType === 'shopping') await action(() => auraUseCases.addShoppingItem(title, 1, 'шт.'), locale === 'en' ? 'Added to shopping list.' : 'Добавлено в список покупок.');
    else if (detectedType === 'reminder') await action(() => dayCenterUseCases.createReminder(title), locale === 'en' ? 'Reminder added with a linked day task.' : 'Напоминание создано и связано с шагом дня.');
    else await action(() => dayCenterUseCases.addDailyTask(title, { goalId: link[0] || null, goalStepId: link[1] || null }), locale === 'en' ? 'Task added.' : 'Задача добавлена.');
    setQuickText(''); setGoalLink(''); setTypeChoice('auto');
  };

  const submitMeal = async (event: FormEvent) => {
    event.preventDefault();
    try {
      const parsed = parseIngredients(ingredientsText);
      await dayCenterUseCases.addMeal({ mealType, title: mealTitle, servings: Number(servings), ingredients: parsed });
      setMealTitle(''); setIngredientsText(''); setServings('1'); setNotice(t.saved);
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Не удалось запланировать блюдо.'); }
  };
  const submitStock = async (event: FormEvent) => {
    event.preventDefault();
    await action(() => dayCenterUseCases.addPantryStock(stockName, Number(stockQuantity), stockUnit));
    setStockName(''); setStockQuantity('');
  };
  const deferRest = async () => {
    if (!data) return;
    const rest = pendingTasks.slice(2);
    await action(async () => { for (const task of rest) await dayCenterUseCases.deferTask(task.id); }, locale === 'en' ? 'The remaining tasks were moved to tomorrow.' : 'Остальные открытые задачи перенесены на завтра.');
  };
  const modeLabels = [
    { id: 'morning' as const, label: t.morning }, { id: 'focus' as const, label: t.focus },
    { id: 'evening' as const, label: t.evening }, { id: 'recovery' as const, label: t.recovery }
  ];

  return <>
    <ScreenHeading eyebrow={t.eyebrow} title={t.title} description={t.description}/>
    {resource.loading || !data ? <div className="loading-state" role="status" aria-live="polite">{locale === 'en' ? 'Loading your day…' : 'Загружаем ваш день…'}</div> : <>
      <div className="day-center-grid">
        <GlassCard className="panel-padding day-center-mode"><div className="day-center-card-head"><div><span className="eyebrow">{t.mode}</span><h2 className="section-title">{t[modeKeys[data.state.mode]]}</h2></div><ProgressRing value={completedTasks.length} max={data.tasks.length || 1} label={`${completedTasks.length} / ${data.tasks.length}`}/></div>
          <div className="day-center-mode__choices">{modeLabels.map(mode => <button key={mode.id} className={`day-center-mode__choice ${data.state.mode === mode.id ? 'is-active' : ''}`} aria-pressed={data.state.mode === mode.id} onClick={() => void action(() => dayCenterUseCases.setMode(mode.id), t.saved)}>{mode.label}</button>)}</div>
          <button className="day-center-auto" onClick={() => void action(() => dayCenterUseCases.setMode(data.state.mode, true), t.automatic)}>{t.automatic}</button><p className="field-hint">{t.weatherNote}</p>
        </GlassCard>
        <GlassCard className="panel-padding"><h2 className="section-title">{t.water}</h2><div className="day-center-metric"><strong>{data.state.waterMl}</strong><span>мл</span></div><GoldButton onClick={() => void action(() => dayCenterUseCases.addWater(250))}>{t.addWater}</GoldButton></GlassCard>
        <GlassCard className="panel-padding"><h2 className="section-title">{t.mood} · {t.energy}</h2><label className="field-label">{t.mood}<select className="field" value={mood} onChange={event => setMood(event.target.value)}>{[1,2,3,4,5].map(value => <option key={value}>{value}</option>)}</select></label><label className="field-label">{t.energy}<select className="field" value={energy} onChange={event => setEnergy(event.target.value)}>{[1,2,3,4,5].map(value => <option key={value}>{value}</option>)}</select></label><GoldButton variant="secondary" onClick={() => void action(async () => { await dayCenterUseCases.setWellbeing('mood', Number(mood)); await dayCenterUseCases.setWellbeing('energy', Number(energy)); })}>{t.rate}</GoldButton></GlassCard>
      </div>
      {insight && <GlassCard className="day-center-insight" role="status"><span className="eyebrow">{t.insight}</span><p>{insight}</p><small>{t.fallback}</small></GlassCard>}
      {notice && <p className="notice" role="status">{notice}</p>}
      {reliefNeeded && <GlassCard className="day-center-relief"><div><h2>{t.reliefTitle}</h2><p>{t.reliefText}</p></div><div className="day-center-focus-list">{pendingTasks.slice(0,2).map(task => <span key={task.id}>{task.title}</span>)}</div>{pendingTasks.length > 2 && <GoldButton variant="secondary" onClick={() => void deferRest()}>{t.deferRest}</GoldButton>}</GlassCard>}
      <div className="section-grid day-center-grid--lower">
        <GlassCard className="panel-padding"><h2 className="section-title">{t.morningPractice}</h2><div className="day-center-practice"><label><input type="checkbox" checked={data.state.morningMovementCompleted} onChange={() => { if (!data.state.morningMovementCompleted) void action(() => dayCenterUseCases.markMorningMovement()); }}/>{t.movement}</label><span className="field-hint">{data.state.morningMovementCompleted ? '✓' : '·'}</span></div><div className="day-center-practice"><span>{t.breathing}</span><GoldButton variant="secondary" disabled={data.state.morningBreathingCompleted} onClick={() => void action(async () => { await auraUseCases.completeBreathingSession('Дыхание · Центр дня', 60, 4); if (data.state.morningPracticeSkipped) await dayCenterUseCases.clearMorningPracticeSkip(); })}>{data.state.morningBreathingCompleted ? t.breathingDone : t.breathing}</GoldButton></div>{(!data.state.morningMovementCompleted || !data.state.morningBreathingCompleted) && (data.state.morningPracticeSkipped ? <p className="field-hint">{t.practiceSkipped}</p> : <GoldButton variant="quiet" onClick={() => void dayCenterUseCases.skipMorningPractice().catch(error => setNotice(error instanceof Error ? error.message : 'Не удалось сохранить.'))}>{t.skipPractice}</GoldButton>)}</GlassCard>
        <GlassCard className="panel-padding"><h2 className="section-title">{t.quickTitle}</h2><form className="form-stack" onSubmit={submitQuick}><div className="day-center-type-switch">{(['auto','task','reminder','shopping'] as TypeChoice[]).map(choice => <button type="button" key={choice} className={typeChoice === choice ? 'is-active' : ''} aria-pressed={typeChoice === choice} onClick={() => setTypeChoice(choice)}>{choice === 'auto' ? t.autoTask : t[choice]}</button>)}</div><label className="field-label">Быстрый ввод<input className="field" value={quickText} onChange={event => setQuickText(event.target.value)} placeholder={t.placeholder} maxLength={180}/></label><small className="field-hint">{t[detectedType]}</small>{detectedType === 'task' && linkedGoalSteps.length > 0 && <label className="field-label">Связать с шагом цели<select className="field" value={goalLink} onChange={event => setGoalLink(event.target.value)}><option value="">Не связывать</option>{linkedGoalSteps.map(step => <option key={`${step.goalId}::${step.stepId}`} value={`${step.goalId}::${step.stepId}`}>{step.label}</option>)}</select></label>}<GoldButton type="submit" disabled={!quickText.trim()}>{t.add}</GoldButton></form></GlassCard>
      </div>
      <div className="section-grid day-center-grid--lower">
        <GlassCard className="panel-padding"><div className="day-center-card-head"><h2 className="section-title">{t.tasks}</h2><span>{completedTasks.length}/{data.tasks.length}</span></div>{!data.tasks.length ? <p className="field-hint">{t.noTasks}</p> : <ul className="row-list">{data.tasks.map(task => <li className={`data-row ${task.status === 'done' ? 'is-checked' : ''}`} key={task.id}><label className="day-center-task"><input type="checkbox" checked={task.status === 'done'} onChange={() => void action(() => task.status === 'done' ? Promise.resolve() : dayCenterUseCases.completeTask(task.id))}/><span><strong>{task.title}</strong><small>{task.deferredFrom ? `${t.defer} · ${task.day}` : task.day}</small></span></label>{task.status === 'open' && <div className="day-center-task__actions"><select className="field" aria-label={t.priority} value={task.priority} onChange={event => void action(() => dayCenterUseCases.updateTaskPriority(task.id, event.target.value as TaskPriority))}>{priorities.map(priority => <option key={priority} value={priority}>{t[priority]}</option>)}</select><GoldButton variant="quiet" onClick={() => void action(() => dayCenterUseCases.deferTask(task.id))}>{t.defer}</GoldButton><GoldButton variant="secondary" onClick={() => void action(() => dayCenterUseCases.completeTask(task.id))}>{t.done}</GoldButton></div>}</li>)}</ul>}</GlassCard>
        <GlassCard className="panel-padding"><h2 className="section-title">{t.reminders}</h2>{!data.reminders.length ? <p className="field-hint">{t.noReminders}</p> : <ul className="row-list">{data.reminders.map(reminder => <li className="data-row" key={reminder.id}><div><strong>{reminder.title}</strong><small>{new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'ru-RU', { hour: '2-digit', minute: '2-digit' }).format(new Date(reminder.dueAt))}{reminder.snoozedUntil ? ' · ' + t.snooze : ''}</small></div><div className="form-actions"><GoldButton variant="secondary" onClick={() => void updateReminder(reminder, 'done')}>{t.done}</GoldButton><GoldButton variant="quiet" onClick={() => void updateReminder(reminder, 'snoozed')}>{t.snooze}</GoldButton></div></li>)}</ul>}</GlassCard>
      </div>
      <ChartCard title={t.meals} description={locale === 'en' ? 'Ingredients are multiplied by planned servings; consumed meals also create a nutrition health record.' : 'Ингредиенты умножаются на число порций; отметка блюда создаёт запись питания в журнале здоровья.'}>
        <div className="section-grid"><form className="form-stack" onSubmit={submitMeal}><div className="form-row"><label className="field-label">Приём пищи<select className="field" value={mealType} onChange={event => setMealType(event.target.value as MealType)}>{Object.entries(mealKeys).map(([key,label]) => <option value={key} key={key}>{t[label]}</option>)}</select></label><label className="field-label">Количество<input className="field" type="number" min="1" max="20" value={servings} onChange={event => setServings(event.target.value)} aria-label={t.servings}/></label></div><label className="field-label">Блюдо<input className="field" value={mealTitle} onChange={event => setMealTitle(event.target.value)} placeholder={t.mealTitle} required/></label><label className="field-label">Ингредиенты на одну порцию<input className="field" value={ingredientsText} onChange={event => setIngredientsText(event.target.value)} placeholder={t.ingredients} required/></label><GoldButton type="submit">{t.addMeal}</GoldButton></form><div className="form-stack"><form className="form-row" onSubmit={submitStock}><label className="field-label">Продукт<input className="field" value={stockName} onChange={event => setStockName(event.target.value)} placeholder={t.stockName} required/></label><label className="field-label">Количество<input className="field" type="number" min="0.1" step="any" value={stockQuantity} onChange={event => setStockQuantity(event.target.value)} placeholder={t.stockQuantity} required/></label><label className="field-label">Единица<input className="field" value={stockUnit} onChange={event => setStockUnit(event.target.value)} placeholder={t.stockUnit} required/></label><GoldButton type="submit">{t.addStock}</GoldButton></form><div className="day-center-stock-list">{data.pantry.map(item => <span key={item.id}>{item.name}: {item.quantity} {item.unit}</span>)}</div><GoldButton variant="secondary" onClick={() => void action(async () => { const result = await dayCenterUseCases.addMissingMealNeedsToShopping(); setNotice(locale === 'en' ? `${result.positions} shopping positions updated from ${result.plannedMeals} meals.` : `Обновлено позиций покупок: ${result.positions} · блюд в плане: ${result.plannedMeals}.`); await showContextualLine('nutrition_shopping', { shoppingAdded: result.positions, plannedMealCount: result.plannedMeals }); })}>{t.addNeeds}</GoldButton></div></div>
        {data.meals.length ? <ul className="row-list day-center-meals">{data.meals.map(meal => <li className="data-row" key={meal.id}><div><strong>{t[mealKeys[meal.mealType]]}: {meal.title}</strong><small>{meal.servings} · {meal.ingredients.map(item => `${item.name} ${item.quantityPerServing * meal.servings} ${item.unit}`).join(' · ')}</small></div><GoldButton variant={meal.completedAt ? 'quiet' : 'secondary'} disabled={Boolean(meal.completedAt)} onClick={() => void action(() => dayCenterUseCases.completeMeal(meal.id))}>{meal.completedAt ? t.mealDone : t.markMeal}</GoldButton></li>)}</ul> : <p className="field-hint">{t.noMeals}</p>}
      </ChartCard>
    </>}
  </>;
}
