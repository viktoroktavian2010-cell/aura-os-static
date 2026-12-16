import type { DashboardVoiceAction, DashboardWidgetId } from '../events/eventTypes';
import type { ScreenId } from '../store/uiStore';
import { isRubleCurrencyToken, parseSupportedCurrency, type SupportedCurrency } from '../currency';

export type ParsedCommand =
  | { kind: 'add_water'; amountMl?: number }
  | { kind: 'transaction'; transactionKind: 'income' | 'expense'; title?: string; amountMinor?: number; currency?: SupportedCurrency }
  | { kind: 'delete_last_transaction' }
  | { kind: 'navigate'; screen: ScreenId }
  | { kind: 'dashboard_control'; action: DashboardVoiceAction }
  | { kind: 'unknown' };

const screens: Record<string, ScreenId> = {
  главная: 'dashboard', дашборд: 'dashboard', здоровье: 'health', "здоров'я": 'health', здоровя: 'health', финансы: 'finance', фінанси: 'finance', аналитика: 'analytics', аналітика: 'analytics',
  голос: 'voice-assistant', голосовий: 'voice-assistant', покупки: 'shopping', цели: 'goals', цілі: 'goals', настройки: 'settings', налаштування: 'settings',
  быт: 'household', побут: 'household', 'центр дня': 'day-center', 'центре дня': 'day-center', 'центрі дня': 'day-center', день: 'day-center', расписание: 'day-center', расписания: 'day-center', расписании: 'day-center', розклад: 'day-center', розкладі: 'day-center', задачи: 'day-center', задачах: 'day-center', завдання: 'day-center', завданнях: 'day-center',
  home: 'dashboard', dashboard: 'dashboard', health: 'health', finance: 'finance', analytics: 'analytics', voice: 'voice-assistant', shopping: 'shopping', goals: 'goals', settings: 'settings', household: 'household', 'day center': 'day-center', schedule: 'day-center', tasks: 'day-center'
};

// JS `\\b` only knows ASCII word characters, so it never matches next to Cyrillic.
// These lookarounds are the Unicode-aware replacement for word boundaries.
const WORD_START = '(?<![\\p{L}\\d])';
const WORD_END = '(?![\\p{L}\\d])';
const COMMAND_START = /^(?:открой|открыть|покажи|показать|разверни|раскрой|сверни|закрой|закрыть|скрой|show|open|expand|collapse|close|hide|focus|highlight|go|back|return|switch|set|перейди|вернись|верни|повернись|сфокусируйся|сфокусируй|выдели|подсвети|сфокусуйся|зосередься|фокус|зверни|перемкни|встанови|відкрий|відкрити|показати|розгорни|розкрий|згорни|закрий|закрити|сховай|приховай)\s/u;
const POLITE_PREFIX = /^(?:(?:please|пожалуйста|будь\s+ласка)\s+)+/u;
function normalizeCommandText(raw: string): string {
  let text = raw.normalize('NFKC').trim().toLowerCase()
    .replace(/[’‘ʼ`]/gu, "'")
    .replace(/[.,!?;:«»“”„‟…،؛؟¿¡，。！？；：]+/gu, ' ')
    .replace(/[–—]/gu, ' ')
    .replace(/\s+/gu, ' ').trim();

  // Browser transcripts often keep the spoken wake word and polite inserts.
  text = text.replace(POLITE_PREFIX, '').trim();
  text = text.replace(/^(?:(?:hey|hi|okay|ok|эй|слушай)\s+)?(?:aura|аура|ауро)\s+/u, '').trim();
  text = text.replace(POLITE_PREFIX, '').trim();

  // Remove fillers/articles only from command-like utterances, never from transaction titles.
  if (COMMAND_START.test(text)) {
    text = text.replace(/(^|\s)(?:please|пожалуйста|будь\s+ласка|me|мне|мені|the|a|an|my)(?=\s|$)/gu, '$1')
      .replace(/\s+/gu, ' ').trim();
  }
  return text;
}
const numberWords: Record<string, number> = { сто:100, двести:200, триста:300, четыреста:400, пятьсот:500, шестьсот:600, семьсот:700, восемьсот:800, девятьсот:900 };
const readAmount = (value: string | undefined) => {
  if (!value) return undefined;
  const numeric = Number(value);
  return Number.isSafeInteger(numeric) && numeric > 0 ? numeric : numberWords[value.toLowerCase()];
};

const dashboardWidgets: Record<string, DashboardWidgetId> = {
  погода: 'weather', погоде: 'weather', погоди: 'weather', погоді: 'weather', прогноз: 'weather', 'прогноз погоды': 'weather', 'прогноз погоди': 'weather', weather: 'weather', forecast: 'weather',
  здоровье: 'health', здоровья: 'health', "здоров'я": 'health', "здоров'ї": 'health', здоровя: 'health', health: 'health',
  финансы: 'finance', финансах: 'finance', фінанси: 'finance', фінансах: 'finance', finance: 'finance',
  аналитика: 'analytics', аналитику: 'analytics', аналитики: 'analytics', аналитике: 'analytics', аналітика: 'analytics', аналітику: 'analytics', аналітиці: 'analytics', analytics: 'analytics', activity: 'analytics', активность: 'analytics', активність: 'analytics', активності: 'analytics',
  'центр дня': 'day-center', 'центре дня': 'day-center', 'центрі дня': 'day-center', 'центра дня': 'day-center', день: 'day-center', 'day center': 'day-center',
  расписание: 'day-center', расписания: 'day-center', расписании: 'day-center', розклад: 'day-center', розкладу: 'day-center', розкладі: 'day-center', календарь: 'day-center', календаре: 'day-center', календар: 'day-center', календарі: 'day-center',
  задачи: 'day-center', задач: 'day-center', задачах: 'day-center', задачу: 'day-center', завдання: 'day-center', завданнями: 'day-center', завданнях: 'day-center', завдань: 'day-center', дела: 'day-center', делах: 'day-center', справи: 'day-center', справах: 'day-center', план: 'day-center',
  покупки: 'shopping', покупок: 'shopping', 'список покупок': 'shopping', shopping: 'shopping',
  быт: 'household', побут: 'household', household: 'household', 'домашние дела': 'household', 'домашні справи': 'household',
  сфера: 'sphere', аура: 'sphere', sphere: 'sphere', aura: 'sphere'
};

const lookupWidget = (value: string): DashboardWidgetId | undefined => dashboardWidgets[value.trim().replace(/\s+/g, ' ')];

function parseDashboardControl(text: string): DashboardVoiceAction | null {
  const dashboardSuffix = '(?:\\s+(?:на\\s+главной|на\\s+главном\\s+экране|на\\s+головній|на\\s+головному\\s+екрані|on\\s+the\\s+dashboard))?';
  const weather = '(?:погоду|погода|прогноз(?:\\s+(?:погоды|погоди))?|погодні\\s+дані|weather|forecast)';
  if (new RegExp(`^(?:сверни|закрой|скрой|close|hide|collapse|згорни|закрий|закрити|сховай|приховай)\\s+(?:(?:подробную|детальную|детальну)\\s+)?${weather}${dashboardSuffix}$`, 'u').test(text)) {
    return { type: 'weather.close' };
  }
  if (new RegExp(`^(?:открой|открыть|покажи|разверни|show|open|expand|відкрий|відкрити|показати|розгорни|розкрий)\\s+(?:(?:подробную|детальную|детальну)\\s+)?${weather}${dashboardSuffix}$`, 'u').test(text)) {
    return { type: 'weather.open' };
  }

  const menuTarget = '(?:меню(?:\\s+(?:ещё|еще|швидких\\s+дій|швидкі\\s+дії|быстрых\\s+действий|додаткових\\s+дій))?|ещё|еще|быстрые\\s+действия|быстрых\\s+действий|швидкі\\s+дії|швидких\\s+дій|додаткові\\s+дії|menu|more(?:\\s+actions)?|quick\\s+actions)';
  if (new RegExp(`^(?:закрой|скрой|сверни|close|hide|collapse|закрий|закрити|сховай|приховай|згорни)\\s+(?:меню\\s+)?${menuTarget}$`, 'u').test(text)) {
    return { type: 'menu.close' };
  }
  if (new RegExp(`^(?:открой|открыть|покажи|разверни|show|open|відкрий|відкрити|показати|розгорни|розкрий)\\s+(?:меню\\s+)?${menuTarget}$`, 'u').test(text)) {
    return { type: 'menu.open' };
  }

  const summary = '(?:сводку\\s+дня|сводка\\s+дня|итоги\\s+дня|ежедневную\\s+сводку|зведення\\s+дня|щоденне\\s+зведення|підсумок\\s+дня|підсумки\\s+дня|day\\s+summary|daily\\s+summary)';
  if (new RegExp(`^(?:закрой|скрой|сверни|close|hide|collapse|закрий|закрити|сховай|приховай|згорни)\\s+${summary}$`, 'u').test(text)) return { type: 'summary.close' };
  if (new RegExp(`^(?:открой|открыть|покажи|разверни|show|open|expand|відкрий|відкрити|показати|розгорни|розкрий)\\s+${summary}$`, 'u').test(text)) return { type: 'summary.open' };

  if (/^(?:(?:вернись|верни|повернись|перейди|go|back|return)\s+)?(?:на\s+главную(?:\s+страницу)?|главная|домой|на\s+головну(?:\s+сторінку)?|головну|додому|home(?:\s+screen)?|dashboard|закрыть|закрой|закрий|закрити|close)$/u.test(text)) {
    return { type: 'dashboard.reset' };
  }

  const period = text.match(/^(?:покажи|открой|переключи|установи|show|open|switch\s+to|set|показати|відкрий|перемкни|встанови)\s+(?:(?:активность|активність|аналитик(?:а|у)?|аналітик(?:а|у)?|аналитику|аналітику|сводку|зведення|summary|activity|analytics)\s+)?(?:за\s+|for\s+|на\s+)?(неделю|7\s+дней|місяць|тиждень|7\s+днів|30\s+днів|месяц|30\s+дней|week|7\s+days|month|30\s+days)$/u);
  if (period) {
    const days = /^(?:неделю|7\s+дней|тиждень|7\s+днів|week|7\s+days)$/u.test(period[1]) ? 7 : 30;
    return { type: 'activity.period', days };
  }

  if (/^(?:сними\s+выделение|убери\s+фокус|сбрось\s+фокус|очисти\s+фокус|clear\s+focus|reset\s+focus|зніми\s+виділення|прибери\s+фокус|скинь\s+фокус|очисти\s+фокус)$/u.test(text)) {
    return { type: 'widget.clear-focus' };
  }
  const focus = text.match(/^(?:сфокусируйся\s+на|сфокусируй\s+на|выдели|подсвети|focus(?:\s+on)?|highlight|сфокусуйся\s+на|зосередься\s+на|виділи|підсвіти|фокус\s+на|зверни\s+увагу\s+на)\s+(?:(?:карточку|картку|виджет|віджет)\s+)?(.+)$/u);
  if (focus) {
    const widget = lookupWidget(focus[1]);
    if (widget) return widget === 'weather' ? { type: 'weather.open' } : widget === 'day-center' ? { type: 'summary.open' } : { type: 'widget.focus', widget };
  }

  const explicitCard = text.match(/^(?:открой|открыть|разверни|раскрой|покажи|open|show|expand|відкрий|відкрити|розгорни|розкрий|показати)\s+(?:карточку|картку|виджет|віджет)\s+(.+)$/u);
  if (explicitCard) {
    const widget = lookupWidget(explicitCard[1]);
    if (widget) return widget === 'weather' ? { type: 'weather.open' } : widget === 'day-center' ? { type: 'summary.open' } : { type: 'widget.focus', widget };
  }
  return null;
}

export function parseCommand(raw: string): ParsedCommand {
  const text = normalizeCommandText(raw);
  const dashboardAction = parseDashboardControl(text);
  if (dashboardAction) return { kind: 'dashboard_control', action: dashboardAction };

  const nav = text.match(/^(?:открой|открыть|перейди в|перейди на|перейди до|покажи|показать|open|show|go to|navigate to|відкрий|відкрити|перейди до|покажи|показати)\s+(?:раздел\s+|экран\s+|страницу\s+|вкладку\s+|розділ\s+|екран\s+|сторінку\s+|вкладку\s+|section\s+|screen\s+)?(.+)$/u);
  if (nav && screens[nav[1].trim()]) return { kind: 'navigate', screen: screens[nav[1].trim()] };
  if (/^(?:удали|удалить|сотри|видали|видалити)\s+(?:последнюю|останню)?\s*(?:финансовую|фінансову)?\s*(?:операцию|операцію)$/u.test(text)) return { kind: 'delete_last_transaction' };
  const waterCommand = text.match(/^(?:добавь|добавить|запиши|записать|add|log|record|додай|додати|запиши)\s+(.+)$/u);
  if (waterCommand && /(?:вод|стакан|water|воду|склянку)/u.test(waterCommand[1])) {
    const rest = waterCommand[1];
    if (/стакан|склянк|glass/u.test(rest)) return { kind: 'add_water', amountMl: 250 };
    const amountToken = rest.match(new RegExp(`${WORD_START}(\\d+|${Object.keys(numberWords).join('|')})${WORD_END}`, 'u'));
    return { kind: 'add_water', amountMl: readAmount(amountToken?.[1]) };
  }
  const tx = text.match(new RegExp(`^(?:(?:добавь|добавить|запиши|записать|add|record|додай|додати|запиши)\\s+)?(расход|доход|expense|income|витрата|дохід)${WORD_END}\\s*(.*)$`, 'u'));
  if (tx) {
    const tokens = tx[2].split(' ').filter(Boolean);
    const last = tokens.at(-1);
    const currency = last ? parseSupportedCurrency(last) : undefined;
    if (currency) tokens.pop();
    else if (last && isRubleCurrencyToken(last)) return { kind: 'unknown' };
    const amountIndex = tokens.findLastIndex(token => readAmount(token) !== undefined);
    const amountMinor = amountIndex < 0 ? undefined : readAmount(tokens.splice(amountIndex, 1)[0]);
    const title = tokens.join(' ').trim() || undefined;
    return { kind: 'transaction', transactionKind: ['доход', 'дохід', 'income'].includes(tx[1]) ? 'income' : 'expense', title, amountMinor, currency };
  }
  return { kind: 'unknown' };
}
