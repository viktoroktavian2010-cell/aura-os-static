import type { VoiceHistory, VoiceSource, VoiceStatus } from '../db/types';
import { auraUseCases } from '../db/useCases';
import type { ParsedCommand } from './commandParser';

export interface CommandResult {
  status: VoiceStatus;
  replyText: string;
  parsedIntent: Record<string, unknown> | null;
  confirmLabel?: string;
  confirm?: () => Promise<string>;
}

export async function runCommand(command: ParsedCommand): Promise<CommandResult> {
  if (command.kind === 'unknown') return { status: 'clarification', replyText: 'Не распознал команду. Попробуйте: «добавь воду 250 мл», «расход кофе 1250 USD» или «открой покупки».', parsedIntent: null };
  if (command.kind === 'dashboard_control') {
    const action = command.action;
    const replyText = action.type === 'weather.open' ? 'Открываю подробный прогноз на главном экране.'
      : action.type === 'weather.close' ? 'Свернула подробный прогноз.'
      : action.type === 'summary.open' ? 'Открываю сводку дня на главном экране.'
      : action.type === 'summary.close' ? 'Закрываю сводку дня.'
      : action.type === 'dashboard.reset' ? 'Возвращаюсь на главный экран и сбрасываю фокус.'
      : action.type === 'menu.open' ? 'Открываю меню быстрых действий.'
      : action.type === 'menu.close' ? 'Закрываю меню быстрых действий.'
      : action.type === 'activity.period' ? `Показываю активность за ${action.days} дней на главном экране.`
      : action.type === 'widget.clear-focus' ? 'Сняла выделение с карточки главного экрана.'
      : `Выделяю карточку «${({ weather: 'Погода', health: 'Здоровье', finance: 'Финансы', analytics: 'Аналитика', 'day-center': 'Центр дня', shopping: 'Покупки', household: 'Быт', sphere: 'Aura' } as const)[action.widget]}».`;
    return { status: 'completed', replyText, parsedIntent: { type: 'dashboard_control', action } };
  }
  if (command.kind === 'navigate') return { status: 'completed', replyText: `Открываю раздел «${command.screen}».`, parsedIntent: { type: 'navigate', screen: command.screen } };
  if (command.kind === 'add_water') {
    if (!command.amountMl) return { status: 'clarification', replyText: 'Сколько миллилитров воды записать? Введите целое число, например 250.', parsedIntent: { type: 'add_water' } };
    if (command.amountMl < 1 || command.amountMl > 5000) return { status: 'clarification', replyText: 'Уточните объём воды от 1 до 5000 мл.', parsedIntent: { type: 'add_water' } };
    await auraUseCases.addWater(command.amountMl);
    return { status: 'completed', replyText: `Записано ${command.amountMl} мл воды.`, parsedIntent: { type: 'add_water', amountMl: command.amountMl } };
  }
  if (command.kind === 'transaction') {
    if (!command.title || !command.amountMinor) return { status: 'clarification', replyText: !command.title ? 'Как назвать операцию? Например: «расход кофе 1250 USD».' : 'Укажите целую сумму в минимальных единицах валюты, например 1250.', parsedIntent: { type: command.transactionKind, title: command.title, currency: command.currency } };
    await auraUseCases.createTransaction({ kind: command.transactionKind, title: command.title, amountMinor: command.amountMinor, currency: command.currency ?? 'USD' });
    return { status: 'completed', replyText: `${command.transactionKind === 'income' ? 'Доход' : 'Расход'} «${command.title}» сохранён: ${command.amountMinor} ${command.currency ?? 'USD'} в единицах хранения.`, parsedIntent: { type: command.transactionKind, title: command.title, amountMinor: command.amountMinor, currency: command.currency ?? 'USD' } };
  }
  const transactions = await auraUseCases.listTransactions();
  const target = transactions.filter(row => row.kind === 'expense').sort((a,b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))[0];
  if (!target) return { status: 'clarification', replyText: 'В журнале пока нет расходов для удаления.', parsedIntent: { type: 'delete_last_transaction' } };
  return {
    status: 'needs_confirmation',
    replyText: `Удалить последний расход «${target.title}» на ${target.amountMinor} ${target.currency} в единицах хранения?`,
    parsedIntent: { type: 'delete_transaction', id: target.id },
    confirmLabel: 'Удалить расход',
    confirm: async () => { await auraUseCases.deleteTransaction(target.id); return `Расход «${target.title}» удалён.`; }
  };
}

export function createVoiceHistory(rawText: string, source: VoiceSource, result: CommandResult): Omit<VoiceHistory, 'id'> {
  return { source, rawText: rawText.trim(), parsedIntent: result.parsedIntent, status: result.status, replyText: result.replyText, createdAt: new Date().toISOString() };
}
