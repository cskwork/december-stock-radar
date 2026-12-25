import { dayNumber } from './horizon.ts';
import type { DailyClose } from './types.ts';

/** What the market did inside the observation window. Observed closes only: nothing here is a forecast. */
export type PeriodRecord = {
  closes: DailyClose[];
  start: DailyClose; latest: DailyClose; high: DailyClose; low: DailyClose;
  changePercent: number;
  /** Largest fall from an earlier closing high, as zero or a negative percentage. */
  maxDrawdownPercent: number;
  sinceReview: { base: DailyClose; changePercent: number } | null;
};
export type PeriodWindow = { start: string; horizon: string; reviewedAt: string };

/** A record that begins later than this after the start date would not measure "since the start". */
const START_GRACE_DAYS = 7;

export function percentChange(from: number, to: number): number {
  return (to / from - 1) * 100;
}

export function periodRecord(history: DailyClose[] | undefined, window: PeriodWindow): PeriodRecord | null {
  // Trading after the horizon does not belong to the observation, so the record freezes there.
  const closes = (history ?? []).filter(bar => bar.date >= window.start && bar.date <= window.horizon);
  if (closes.length < 2 || dayNumber(closes[0].date) - dayNumber(window.start) > START_GRACE_DAYS) return null;
  const start = closes[0];
  const latest = closes[closes.length - 1];
  let high = start; let low = start; let maxDrawdownPercent = 0;
  for (const bar of closes) {
    if (bar.close > high.close) high = bar;
    if (bar.close < low.close) low = bar;
    maxDrawdownPercent = Math.min(maxDrawdownPercent, percentChange(high.close, bar.close));
  }
  // Reviews run in the Korean morning, before either market closes that day: the last known close is an earlier day's.
  const base = closes.filter(bar => bar.date < window.reviewedAt).at(-1);
  return {
    closes, start, latest, high, low, maxDrawdownPercent,
    changePercent: percentChange(start.close, latest.close),
    sinceReview: base && base.date < latest.date ? { base, changePercent: percentChange(base.close, latest.close) } : null,
  };
}

/** Move over the last `days` trading days, or null while the record is shorter than that. */
export function recentMove(closes: DailyClose[], days = 5): { base: DailyClose; latest: DailyClose; changePercent: number } | null {
  const base = closes.at(-1 - days); const latest = closes.at(-1);
  return base && latest ? { base, latest, changePercent: percentChange(base.close, latest.close) } : null;
}

/** Index of the close nearest to a calendar day; ties go to the earlier day. */
export function nearestCloseIndex(closes: DailyClose[], day: number): number {
  let best = 0;
  closes.forEach((bar, i) => {
    if (Math.abs(dayNumber(bar.date) - day) < Math.abs(dayNumber(closes[best].date) - day)) best = i;
  });
  return best;
}

/** First days of the months that begin inside the window, for axis labels. */
export function monthStarts(start: string, horizon: string): string[] {
  const days: string[] = [];
  for (let day = dayNumber(start) + 1; day < dayNumber(horizon); day++) {
    const date = new Date(day * 86_400_000).toISOString().slice(0, 10);
    if (date.endsWith('-01')) days.push(date);
  }
  return days;
}

/** Round axis values covering min..max with about `count` steps. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  const span = max - min || Math.abs(max) || 1;
  const raw = span / count;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = magnitude * ([1, 2, 5, 10].find(m => m * magnitude >= raw) ?? 10);
  const first = Math.floor(min / step);
  const last = Math.ceil(max / step);
  return Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toPrecision(12)));
}
