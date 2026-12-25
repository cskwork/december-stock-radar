import type { NewsItem, Stock } from './types.ts';

type Named = Pick<Stock, 'name' | 'englishName' | 'aliases'>;
export const newsNames = (stock: Named): string[] => [...new Set([stock.name, stock.englishName, ...(stock.aliases ?? [])])];

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Spacing varies between publishers ("로켓랩", "로켓 랩"); the name must not be the tail of another company's ("하나마이크론"). */
const namePattern = (stock: Named) => `(?<![A-Za-z0-9가-힣])(?:${newsNames(stock).map(name => escape(name).replace(/\s+/g, '\\s*').replace(/([가-힣])(?=[가-힣])/g, '$1\\s?')).join('|')})(?![A-Za-z0-9])`;

const KO_MOVE = '하락|상승|급락|급등|반등|폭락|폭등|약세|강세|내렸|내린|올랐|오른|떨어[진졌져]|후퇴|뛴|뛰어|신저가|신고가|낙폭';
const EN_MOVE = 'sinks?|soars?|slides?|slips?|falls?|fell|drops?|plunges?|tumbles?|jumps?|rises?|rose|rall(?:y|ies)|surges?|gains?|climbs?|is (?:down|up)';

const FORECAST = /전망|가능성|려면|목표\s?주?가|price target/i;

export function namesStock(title: string, stock: Named): boolean {
  return new RegExp(namePattern(stock), 'i').test(title);
}
/** A headline about this stock's own price move. Forecasts, conditions and price targets are not moves. */
export function isPriceMove(title: string, stock: Named): boolean {
  if (FORECAST.test(title)) return false;
  const name = namePattern(stock);
  return new RegExp(`${name}[^·…]{0,6}주가.*(?:${KO_MOVE})|${name}(?:\\([A-Z]+\\))?[,은는이가]?\\s*(?:[\\d.]+%대?\\s*)?(?:${KO_MOVE})|${name}(?: (?:stock|shares))? (?:${EN_MOVE})\\b`, 'i').test(title);
}

/** Automatic ticks such as "주가 상승 중" repeat the number already on screen. */
const TICK = /주가\s*(?:[\d,.]+(?:원|%)\s*)?(?:상승|하락)\s*(?:중|후 장마감)$/;
/** The headline itself offers a cause. */
const REASON = /이유|왜|때문|\b(?:as|after|amid|on)\b/i;
const FRESH_DAYS = 5;
/**
 * Headlines that name the stock, newest first. The ones that explain or report its recent price move are chosen first,
 * Korean before English;
 * ticks and forecasts are kept only when nothing better is left.
 * A search feed also returns market round-ups and promotions that never mention the company; those are dropped.
 */
export function pickNews(news: NewsItem[], stock: Named, now: Date, limit = 3): NewsItem[] {
  const score = (n: NewsItem) => {
    if (TICK.test(n.title) || FORECAST.test(n.title)) return -1;
    const korean = /[가-힣]/.test(n.title) ? 1 : 0;
    const fresh = now.getTime() - Date.parse(n.publishedAt) <= FRESH_DAYS * 86_400_000;
    return (fresh && isPriceMove(n.title, stock) ? (REASON.test(n.title) ? 4 : 2) : 0) + korean;
  };
  return news.filter(n => namesStock(n.title, stock)).sort((a, b) => score(b) - score(a) || b.publishedAt.localeCompare(a.publishedAt)).slice(0, limit)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}
