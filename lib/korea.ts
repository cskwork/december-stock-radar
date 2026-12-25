import { dayNumber, seoulDate } from './horizon.ts';
import { numberValue } from './normalize.ts';
import type { Quote } from './types.ts';

/**
 * Korean stocks also trade before and after the regular session, and the provider's quote and chart feeds follow
 * those trades. Its daily table, which this site links as the source, calls only the regular close "종가".
 * So a Korean close here is always the regular close, and never the last after-market trade.
 */
type Row = { tradingDateKst?: unknown; regularMarketClosingPrice?: unknown; regularMarketChangeRate?: unknown };
type Bar = { localDate: string; closePrice: number; changePercent: number | null };

/** The closing auction prints at the end of the session; the daily table needs a moment to settle. */
const SETTLE_MS = 10 * 60_000;

function sessionInstant(day: string, time: unknown, fallback: string): number {
  const digits = /^\d{4}$/.test(String(time)) ? String(time) : fallback;
  return Date.parse(`${day}T${digits.slice(0, 2)}:${digits.slice(2)}:00+09:00`);
}

/** Regular closes of finished sessions, oldest first. An unfinished day has no close yet. */
export function regularBars(rows: Row[], exchange: Record<string, unknown> | undefined, now: Date): Bar[] {
  return rows.flatMap(row => {
    const localDate = String(row?.tradingDateKst ?? '');
    const closePrice = numberValue(row?.regularMarketClosingPrice);
    if (!Number.isFinite(dayNumber(localDate)) || !closePrice || closePrice <= 0) return [];
    if (now.getTime() < sessionInstant(localDate, exchange?.endTime, '1530') + SETTLE_MS) return [];
    return [{ localDate, closePrice, changePercent: numberValue(row.regularMarketChangeRate) }];
  }).sort((a, b) => a.localDate.localeCompare(b.localDate));
}

/** The live price while the regular session runs, otherwise the latest regular close with its own daily change. */
export function regularQuote(quote: Quote, bars: Bar[], exchange: Record<string, unknown> | undefined, now: Date): Quote {
  const today = seoulDate(now);
  const running = now.getTime() < sessionInstant(today, exchange?.endTime, '1530') + SETTLE_MS
    && Date.parse(quote.tradedAt) >= sessionInstant(today, exchange?.startTime, '0900');
  if (running) return quote;
  const latest = bars.at(-1);
  if (!latest) throw new Error('No regular close');
  return {
    ...quote, price: latest.closePrice, changePercent: latest.changePercent, marketStatus: 'CLOSE',
    tradedAt: new Date(sessionInstant(latest.localDate, exchange?.endTime, '1530')).toISOString(),
  };
}
