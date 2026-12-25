import type { WatchItem } from './types.ts';

/** Splits what to check next: items whose scheduled day (Korean calendar) is over are history, not something to wait for. */
export function splitWatch(items: WatchItem[], today: string): { next: WatchItem[]; past: WatchItem[] } {
  const isPast = (item: WatchItem) => Boolean(item.due && item.due < today);
  return { next: items.filter(i => !isPast(i)), past: items.filter(isPast) };
}
