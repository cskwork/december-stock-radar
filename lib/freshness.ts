import { dayNumber, seoulDate } from './horizon.ts';
import { isStale, safeUrl } from './normalize.ts';
import type { DailyClose, MarketItem, MarketSnapshot, NewsItem, Quote } from './types.ts';

export function quoteDelayed(item: MarketItem | undefined, now: Date): boolean {
  return !item?.quote || item.quoteError || isStale(item.quote.collectedAt, now);
}
export function newsDelayed(item: MarketItem | undefined, now: Date): boolean {
  return !item || item.newsError || isStale(item.newsCollectedAt, now);
}
export function snapshotDelayed(snapshot: MarketSnapshot, now: Date): boolean {
  return snapshot.items.some(i => quoteDelayed(i, now) || newsDelayed(i, now) || i.historyError);
}

/** Korean calendar days between a date or instant and now. Never negative. */
export function daysSince(value: string, now: Date): number {
  const day = value.length === 10 ? value : seoulDate(new Date(value));
  return Math.max(0, dayNumber(seoulDate(now)) - dayNumber(day));
}
export function ageInDays(value: string, now: Date): string {
  const days = daysSince(value, now);
  return days === 0 ? '오늘' : `${days}일 전`;
}
/** Age of a collection run: minutes, then hours, then calendar days. */
export function ageOfInstant(value: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - Date.parse(value)) / 60_000);
  if (!Number.isFinite(minutes)) return '시각 미확인';
  if (minutes < 1) return '방금';
  if (minutes < 60) return `${minutes}분 전`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}시간 전`;
  return `${Math.max(1, daysSince(value, now))}일 전`;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const isInstant = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value));
const isPrice = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value > 0;
const isFlag = (value: unknown) => typeof value === 'boolean';

function isQuote(value: unknown): value is Quote {
  return isRecord(value) && isPrice(value.price) && (value.changePercent === null || Number.isFinite(value.changePercent))
    && (value.currency === 'USD' || value.currency === 'KRW') && isInstant(value.tradedAt) && isInstant(value.collectedAt)
    && typeof value.marketStatus === 'string' && safeUrl(value.sourceUrl) !== null;
}
function isClose(value: unknown): value is DailyClose {
  return isRecord(value) && typeof value.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.date) && isInstant(value.date) && isPrice(value.close);
}
function isNewsItem(value: unknown): value is NewsItem {
  return isRecord(value) && typeof value.title === 'string' && typeof value.publisher === 'string' && isInstant(value.publishedAt) && safeUrl(value.url) !== null;
}
function isMarketItem(value: unknown): value is MarketItem {
  return isRecord(value) && typeof value.id === 'string' && isFlag(value.quoteError) && isFlag(value.newsError)
    && (value.quote === null || isQuote(value.quote))
    && Array.isArray(value.news) && value.news.every(isNewsItem) && (value.newsCollectedAt === null || isInstant(value.newsCollectedAt))
    && (value.history === undefined || (Array.isArray(value.history) && value.history.every(isClose)))
    && (value.historyError === undefined || isFlag(value.historyError));
}

/** Guards the client against replacing good data with a malformed or partial response. */
export function isMarketSnapshot(value: unknown, ids: string[]): value is MarketSnapshot {
  if (!isRecord(value) || !isInstant(value.collectedAt) || !Array.isArray(value.items) || !value.items.every(isMarketItem)) return false;
  const items = value.items;
  return items.length === ids.length && ids.every(id => items.some(i => i.id === id));
}

const lastDay = (item: MarketItem) => item.history?.at(-1)?.date ?? '';
const time = (value: string | null | undefined) => (value ? Date.parse(value) : 0);

/**
 * What to show after a refresh. A failed component arrives as the deployed fallback, which can be older than what the
 * reader already sees. The newer of the two stays, and the error flag stays with it.
 */
export function mergeRefresh(shown: MarketSnapshot, incoming: MarketSnapshot): MarketSnapshot {
  if (time(incoming.collectedAt) < time(shown.collectedAt)) return shown;
  return { ...incoming, items: incoming.items.map(next => {
    const item = shown.items.find(i => i.id === next.id);
    if (!item) return next;
    const merged = { ...next };
    if (next.quoteError && time(item.quote?.collectedAt) > time(next.quote?.collectedAt)) merged.quote = item.quote;
    // On the same last day the shown record wins: only the older fallback carries the flag.
    if (next.historyError && lastDay(item) && lastDay(item) >= lastDay(next)) merged.history = item.history;
    if (next.newsError && time(item.newsCollectedAt) > time(next.newsCollectedAt)) { merged.news = item.news; merged.newsCollectedAt = item.newsCollectedAt; }
    return merged;
  }) };
}
