import type { VoiceHistory, VoiceSource } from '../db/types';
import { auraUseCases } from '../db/useCases';
import { eventBus } from '../events/eventBus';
import { isRubleCurrencyToken, parseSupportedCurrency } from '../currency';
import { parseCommand, type ParsedCommand } from './commandParser';
import { runCommand, type CommandResult } from './commandRegistry';

/**
 * The single entry point for every user command, spoken or typed, from any screen.
 * Aura (the sphere) and the voice assistant screen both go through here, so parsing,
 * execution, history and navigation behave identically everywhere.
 */
export interface DispatchRequest {
  text: string;
  source: VoiceSource;
  locale?: 'ru' | 'en';
  /** Pending follow-up question from a previous dispatch, if any. */
  clarification?: ParsedCommand | null;
  /** When false (no confirmation UI on this surface) destructive commands are not executed. */
  interactive?: boolean;
}

export interface DispatchOutcome {
  ok: boolean;
  status: 'completed' | 'clarification' | 'needs_confirmation' | 'conversation' | 'error';
  replyText: string;
  command: ParsedCommand | null;
  /** The command to keep asking about, or null when nothing is pending. */
  clarification: ParsedCommand | null;
  result: CommandResult | null;
  entry: VoiceHistory | null;
}

const EXAMPLES = 'Попробуйте: «добавь воду 250 мл», «расход кофе 1250 USD» или «открой покупки».';

/** Turns the user's answer to a clarifying question into a runnable command. */
export function resolveClarification(pending: ParsedCommand | null | undefined, text: string): ParsedCommand {
  // A complete new command must never be swallowed as an "answer" to the previous question.
  const fresh = parseCommand(text);
  if (fresh.kind !== 'unknown') return fresh;
  if (pending?.kind === 'add_water') {
    const amount = Number(text.trim().replace(/\s*мл$/i, ''));
    return { kind: 'add_water', amountMl: Number.isSafeInteger(amount) ? amount : undefined };
  }
  if (pending?.kind === 'transaction') {
    const normalized = text.normalize('NFKC').trim().replace(/[.,!?;:]+$/u, '');
    const match = normalized.match(/(\d+)(?:\s*([^\s]+))?/u);
    const currencyToken = match?.[2]?.replace(/[.,!?;:]+$/u, '');
    if (currencyToken && isRubleCurrencyToken(currencyToken)) return { kind: 'unknown' };
    const currency = currencyToken ? parseSupportedCurrency(currencyToken) : undefined;
    if (pending.title && !pending.amountMinor) return { ...pending, amountMinor: match ? Number(match[1]) : undefined, currency: currency ?? pending.currency };
    if (!pending.title && pending.amountMinor) return { ...pending, title: text.trim() };
    if (!pending.title && !pending.amountMinor && match) return { ...pending, title: normalized.replace(match[0], '').trim() || undefined, amountMinor: Number(match[1]), currency: currency ?? 'USD' };
  }
  return fresh;
}

export async function dispatchCommand(request: DispatchRequest): Promise<DispatchOutcome> {
  const text = request.text.trim();
  const interactive = request.interactive ?? true;
  const empty = { command: null, clarification: null, result: null, entry: null } as const;
  if (!text) return { ok: false, status: 'error', replyText: 'Команда пустая. Скажите или введите команду.', ...empty };

  try {
    const pending = request.clarification ?? null;
    const command = pending ? resolveClarification(pending, text) : parseCommand(text);

    // This build is browser-only; unrecognized text never leaves the device.
    if (!pending && command.kind === 'unknown') {
      return { ok: false, status: 'error', replyText: `Команда не распознана. ${EXAMPLES}`, command, clarification: null, result: null, entry: null };
    }

    const result = await runCommand(command);

    // Surfaces without a confirm button must not leave a half-finished destructive action behind.
    if (result.status === 'needs_confirmation' && !interactive) {
      const replyText = 'Это действие нужно подтвердить. Откройте раздел «Голос» и повторите команду там.';
      const entry = await auraUseCases.saveVoiceEntry(text, request.source, { status: 'received', replyText, parsedIntent: result.parsedIntent });
      eventBus.emit('NAVIGATION_REQUESTED', { screen: 'voice-assistant' });
      return { ok: true, status: 'clarification', replyText, command, clarification: null, result, entry };
    }

    const entry = await auraUseCases.saveVoiceEntry(text, request.source, result);
    if (command.kind === 'navigate' && result.status === 'completed') eventBus.emit('NAVIGATION_REQUESTED', { screen: command.screen });
    if (command.kind === 'dashboard_control' && result.status === 'completed') eventBus.emit('DASHBOARD_CONTROL_REQUESTED', { action: command.action, replyText: result.replyText });
    const status = result.status === 'needs_confirmation' ? 'needs_confirmation' : result.status === 'clarification' ? 'clarification' : 'completed';
    return { ok: true, status, replyText: result.replyText, command, clarification: status === 'clarification' ? command : null, result, entry };
  } catch (error) {
    return { ok: false, status: 'error', replyText: error instanceof Error ? error.message : 'Не удалось выполнить команду.', ...empty };
  }
}
