import type { Stock } from './types.ts';

export type MarketFilter = 'ALL' | 'US' | 'KR';
export type LedgerSort = 'rank' | 'gain' | 'loss' | 'period-gain' | 'period-loss';
export type StockChange = { day: number | null; period: number | null };

/** Filtered and ordered copy of the ledger. Stocks without the sorted value go last in either direction. */
export function arrangeStocks(stocks: Stock[], market: MarketFilter, sort: LedgerSort, changes: Map<string, StockChange>): Stock[] {
  const shown = stocks.filter(s => market === 'ALL' || s.market === market);
  if (sort === 'rank') return shown.sort((a, b) => a.rank - b.rank);
  const key = sort.startsWith('period') ? 'period' : 'day';
  const direction = sort.endsWith('gain') ? -1 : 1;
  const value = (s: Stock) => changes.get(s.id)?.[key] ?? null;
  return shown.sort((a, b) => {
    const av = value(a); const bv = value(b);
    if (av === null || bv === null) return av === bv ? a.rank - b.rank : av === null ? 1 : -1;
    return direction * (av - bv) || a.rank - b.rank;
  });
}

export type Standing = { up: number; down: number; unknown: number; best: { name: string; change: number } | null; worst: { name: string; change: number } | null };
/** Where a group of stocks stands since the watch began. */
export function periodStanding(stocks: Stock[], changes: Map<string, StockChange>): Standing {
  const known = stocks.flatMap(s => { const change = changes.get(s.id)?.period; return change == null ? [] : [{ name: s.name, change }]; });
  const ordered = [...known].sort((a, b) => b.change - a.change);
  return {
    up: known.filter(k => k.change > 0).length, down: known.filter(k => k.change < 0).length, unknown: stocks.length - known.length,
    best: ordered[0] ?? null, worst: ordered.at(-1) ?? null,
  };
}

const THEMES = [
  { name: 'AI·반도체', sectors: ['AI 클라우드', 'AI 메모리', 'AI 반도체', '반도체 장비'] },
  { name: '바이오', sectors: ['바이오 플랫폼'] },
  { name: '우주', sectors: ['위성통신', '우주 인프라'] },
];
export type ThemeGroup = { name: string; stocks: Stock[] };

/** Stocks exposed to the same business cycle, in rank order. An unlisted sector stays visible under "기타". */
export function groupByTheme(stocks: Stock[]): ThemeGroup[] {
  const themeOf = (s: Stock) => THEMES.find(t => t.sectors.includes(s.sector))?.name ?? '기타';
  return [...THEMES.map(t => t.name), '기타']
    .map(name => ({ name, stocks: stocks.filter(s => themeOf(s) === name).sort((a, b) => a.rank - b.rank) }))
    .filter(group => group.stocks.length > 0);
}
