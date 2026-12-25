import type { LedgerSort, MarketFilter } from './ledger.ts';
import type { Stock } from './types.ts';

/** What the reader has chosen. The address carries all of it, so reload, back and a shared link keep the same screen. */
export type View = { market: MarketFilter; sort: LedgerSort; selected: string; open: boolean; versus: string | null };
export type Preference = Pick<View, 'market' | 'sort'>;

const MARKETS: readonly string[] = ['ALL', 'US', 'KR'] satisfies MarketFilter[];
const SORTS: readonly string[] = ['rank', 'gain', 'loss', 'period-gain', 'period-loss'] satisfies LedgerSort[];

const firstIn = (stocks: Stock[], market: MarketFilter) => stocks.filter(s => market === 'ALL' || s.market === market).reduce((a, b) => (b.rank < a.rank ? b : a)).id;

/** Only the ten tracked stocks and known choices are honored; anything else falls back to the default. */
export function parseView(search: string, stocks: Stock[]): View {
  const params = new URLSearchParams(search);
  const known = (id: string | null) => stocks.find(s => s.id === id);
  const requested = params.get('market')?.toUpperCase() ?? '';
  const market = (MARKETS.includes(requested) ? requested : 'ALL') as MarketFilter;
  const sort = params.get('sort') ?? '';
  const stock = known(params.get('stock'));
  const versus = known(params.get('vs'));
  return {
    // The opened stock must be visible in the list.
    market: stock && market !== 'ALL' && stock.market !== market ? 'ALL' : market,
    sort: (SORTS.includes(sort) ? sort : 'rank') as LedgerSort,
    selected: stock?.id ?? firstIn(stocks, market),
    open: Boolean(stock),
    versus: stock && versus && versus.id !== stock.id ? versus.id : null,
  };
}
/** Writes the view over the current query and leaves unrelated parameters alone. Defaults are left out. */
export function viewSearch(search: string, view: View): string {
  const params = new URLSearchParams(search);
  const put = (key: string, value: string | null) => { if (value) params.set(key, value); else params.delete(key); };
  put('stock', view.open ? view.selected : null);
  put('vs', view.open ? view.versus : null);
  put('market', view.market === 'ALL' ? null : view.market.toLowerCase());
  put('sort', view.sort === 'rank' ? null : view.sort);
  const query = params.toString();
  return query ? `?${query}` : '';
}
/** Changing the market closes a stock that the new list does not contain. */
export function withMarket(view: View, market: MarketFilter, stocks: Stock[]): View {
  const kept = market === 'ALL' || stocks.find(s => s.id === view.selected)?.market === market;
  return kept ? { ...view, market } : { ...view, market, selected: firstIn(stocks, market), open: false, versus: null };
}

/** The list order a returning reader chose last time. An address that names its own order wins. */
export function readPreference(stored: string | null, search: string): Preference | null {
  const params = new URLSearchParams(search);
  if (!stored || params.has('market') || params.has('sort')) return null;
  try {
    const { market, sort } = JSON.parse(stored) ?? {};
    return MARKETS.includes(market) && SORTS.includes(sort) ? { market, sort } : null;
  } catch { return null; }
}
