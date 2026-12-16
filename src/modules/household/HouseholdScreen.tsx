import { useState, type FormEvent } from 'react';
import { dayCenterUseCases } from '../../core/db/dayCenter';
import { eventBus } from '../../core/events/eventBus';
import type { MealType } from '../../core/db/types';
import { useResource } from '../../shared/utils/useResource';
import { EmptyState, ErrorState, GlassCard, GoldButton } from '../../shared/ui';
import { ScreenHeading } from '../../shared/ui/ScreenHeading';

const load = () => dayCenterUseCases.snapshot();
const mealLabels: Record<MealType, string> = { breakfast: 'Завтрак', lunch: 'Обед', dinner: 'Ужин', snack: 'Перекус' };
const mealOrder: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];
const timeFormat = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' });

/** «Быт»: everything about running the household today — meals, pantry stock and home reminders. */
export function HouseholdScreen({ revision }: { revision: number }) {
  const resource = useResource(load, revision);
  const [name, setName] = useState(''); const [quantity, setQuantity] = useState('1'); const [unit, setUnit] = useState('шт');
  const [notice, setNotice] = useState(''); const [busy, setBusy] = useState(false);
  const go = (screen: string) => {
    const path = screen === 'dashboard' ? '/' : `/${screen}`;
    if (window.location.pathname !== path) window.history.pushState({ screen }, '', path);
    eventBus.emit('NAVIGATION_REQUESTED', { screen });
  };

  const addStock = async (event: FormEvent) => {
    event.preventDefault();
    const amount = Number(quantity.replace(',', '.'));
    if (!name.trim()) { setNotice('Введите название продукта.'); return; }
    if (!Number.isFinite(amount) || amount <= 0) { setNotice('Количество должно быть больше нуля.'); return; }
    setBusy(true); setNotice('');
    try {
      await dayCenterUseCases.addPantryStock(name.trim(), amount, unit.trim() || 'шт');
      setName(''); setQuantity('1'); setNotice('Запас обновлён.');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Не удалось сохранить запас.'); }
    finally { setBusy(false); }
  };

  const heading = <ScreenHeading eyebrow="AURA / БЫТ" title="Быт" description="Питание на сегодня, домашние запасы и напоминания — в одном месте." />;
  if (resource.error) return <>{heading}<ErrorState message={resource.error} onRetry={resource.retry} /></>;
  const data = resource.data;
  const meals = data ? [...data.meals].sort((a, b) => mealOrder.indexOf(a.mealType) - mealOrder.indexOf(b.mealType)) : [];

  return <>{heading}
    <div className="section-grid household-grid">
      <GlassCard className="panel-padding">
        <h2 className="section-title">Питание сегодня<span>{meals.filter(meal => meal.completedAt).length}/{meals.length}</span></h2>
        {resource.loading && !data ? <div className="loading-state">Загрузка…</div> : !meals.length
          ? <EmptyState title="Меню не составлено" description="Запланируйте приёмы пищи в Центре дня — недостающие продукты можно сразу добавить в покупки." actionLabel="Открыть Центр дня" onAction={() => go('day-center')} icon="household" />
          : <ul className="row-list">{meals.map(meal => <li className="data-row" key={meal.id}><div><strong>{meal.title}</strong><small>{mealLabels[meal.mealType]} · порций: {meal.servings}</small></div><span className="data-row__trailing">{meal.completedAt ? 'Готово' : 'В плане'}</span></li>)}</ul>}
      </GlassCard>

      <GlassCard className="panel-padding">
        <h2 className="section-title">Кладовая<span>{data?.pantry.length ?? 0}</span></h2>
        <form className="inline-form household-form" onSubmit={addStock} aria-label="Добавить продукт в кладовую">
          <input className="field" value={name} onChange={event => setName(event.target.value)} maxLength={60} placeholder="Продукт" aria-label="Продукт" />
          <input className="field" value={quantity} onChange={event => setQuantity(event.target.value)} inputMode="decimal" aria-label="Количество" />
          <input className="field" value={unit} onChange={event => setUnit(event.target.value)} maxLength={12} aria-label="Единица" />
          <GoldButton type="submit" disabled={busy}>Добавить</GoldButton>
        </form>
        {notice && <p className="field-hint" role="status">{notice}</p>}
        {!data?.pantry.length ? <p className="field-hint">Запасов пока нет. Добавленные продукты учитываются при планировании еды.</p>
          : <ul className="row-list">{data.pantry.map(item => <li className="data-row" key={item.id}><div><strong>{item.name}</strong></div><span className="data-row__trailing">{item.quantity} {item.unit}</span></li>)}</ul>}
      </GlassCard>

      <GlassCard className="panel-padding">
        <h2 className="section-title">Напоминания<span>{data?.reminders.length ?? 0}</span></h2>
        {!data?.reminders.length ? <p className="field-hint">На сегодня напоминаний нет.</p>
          : <ul className="row-list">{data.reminders.slice(0, 8).map(item => <li className="data-row" key={item.id}><div><strong>{item.title}</strong></div><span className="data-row__trailing">{timeFormat.format(new Date(item.dueAt))}</span></li>)}</ul>}
        <div className="form-actions" style={{ marginTop: 14 }}>
          <GoldButton variant="secondary" onClick={() => go('shopping')}>Список покупок</GoldButton>
          <GoldButton variant="quiet" onClick={() => go('day-center')}>Центр дня</GoldButton>
        </div>
      </GlassCard>
    </div></>;
}
