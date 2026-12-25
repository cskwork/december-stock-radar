import { dailyPriceUrl } from './links.ts';
import { pickNews } from './news.ts';
import type { DailyClose, NewsItem, Quote, Stock } from './types.ts';

export function numberValue(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !value.trim()) return null;
  const n = Number(String(value).replaceAll(',', ''));
  return Number.isFinite(n) ? n : null;
}
export function normalizeQuote(data: Record<string, any>, stock: Stock, now = new Date()): Quote {
  const identity = stock.market === 'US' ? data.symbolCode : data.itemCode;
  if (identity !== stock.symbol) throw new Error('Quote identity mismatch');
  const currency = stock.market === 'US' ? 'USD' : 'KRW';
  if (data.currencyType?.code && data.currencyType.code !== currency) throw new Error('Currency mismatch');
  const price = numberValue(data.closePrice);
  const tradedAt = new Date(data.localTradedAt);
  if (!price || price <= 0 || !Number.isFinite(tradedAt.getTime()) || tradedAt.getTime() > now.getTime() + 300_000) throw new Error('Invalid price or quote date');
  return {
    price, changePercent: numberValue(data.fluctuationsRatio), currency,
    tradedAt: tradedAt.toISOString(), collectedAt: now.toISOString(), marketStatus: String(data.marketStatus || 'UNKNOWN'),
    sourceUrl: stock.market === 'US' ? `https://m.stock.naver.com/worldstock/stock/${stock.providerCode}/total` : dailyPriceUrl(stock),
  };
}
const RECENT_BARS = 5;
const IDENTITY_TOLERANCE = 0.01;
const near = (a: number, b: number) => Math.abs(a - b) <= Math.abs(b) * IDENTITY_TOLERANCE;

/**
 * Daily closes from `start` on, oldest first.
 * The chart feed does not say which stock it describes, so it is accepted only when a recent bar
 * agrees with a quote that already proved its identity (its price, or the previous close it implies).
 */
export function normalizeHistory(data: unknown, quote: Quote, start: string, now = new Date()): DailyClose[] {
  if (!Array.isArray(data)) throw new Error('Invalid price history');
  const latestDay = now.toISOString().slice(0, 10);
  const byDate = new Map<string, number>();
  for (const bar of data) {
    const date = String(bar?.localDate ?? '').replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
    const close = numberValue(bar?.closePrice);
    // Regular trading never opens before the same date begins in UTC, so a later date is not a real close yet.
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || !close || close <= 0 || date < start || date > latestDay) continue;
    byDate.set(date, close);
  }
  const closes = [...byDate].map(([date, close]) => ({ date, close })).sort((a, b) => a.date.localeCompare(b.date));
  const previousClose = quote.changePercent === null || quote.changePercent <= -100 ? null : quote.price / (1 + quote.changePercent / 100);
  const proven = closes.slice(-RECENT_BARS).some(bar => near(bar.close, quote.price) || (previousClose !== null && near(bar.close, previousClose)));
  if (!proven) throw new Error('Price history does not match the quote');
  return closes;
}
export function safeUrl(value: unknown): string | null {
  try { const u = new URL(String(value)); return u.protocol === 'https:' ? u.href : null; } catch { return null; }
}
export function normalizeNews(items: any, stock: Stock, now = new Date()): NewsItem[] {
  const input = Array.isArray(items) ? items : items ? [items] : [];
  const seen = new Set<string>();
  const rows: NewsItem[] = input.flatMap((item: any) => {
    const url = safeUrl(item.link);
    const publishedAt = new Date(item.pubDate);
    const source = typeof item.source === 'object' ? item.source['#text'] : item.source;
    const publisher = typeof source === 'string' ? source : '뉴스 원문';
    const text = typeof item.title === 'string' ? item.title.replace(/<[^>]*>/g, '').trim() : '';
    // The feed repeats the publisher at the end of every title.
    const title = text.endsWith(` - ${publisher}`) ? text.slice(0, -publisher.length - 3).trim() : text;
    if (!url || !title || seen.has(title) || !Number.isFinite(publishedAt.getTime()) || publishedAt > now || now.getTime() - publishedAt.getTime() > 14 * 86400000) return [];
    seen.add(title);
    return [{ title, url, publisher, publishedAt: publishedAt.toISOString() }];
  });
  return pickNews(rows, stock, now);
}
export function isStale(timestamp: string | null, now = new Date()): boolean {
  return !timestamp || !Number.isFinite(Date.parse(timestamp)) || now.getTime() - Date.parse(timestamp) > 36 * 3600000;
}
