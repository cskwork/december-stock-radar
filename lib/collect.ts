import { XMLParser } from 'fast-xml-parser';
import { OBSERVATION_START, seoulDate } from './horizon.ts';
import { regularBars, regularQuote } from './korea.ts';
import { newsNames } from './news.ts';
import { normalizeHistory, normalizeNews, normalizeQuote } from './normalize.ts';
import type { MarketItem, MarketSnapshot, Stock } from './types.ts';

const HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; DecemberRadar/1.0)', Accept: 'application/json, application/xml, text/xml' };
const REQUEST_BUDGET_MS = 12_000;

/** One retry for a transient failure. Both attempts share one time budget, so a slow provider cannot double the wait. */
async function request(url: string): Promise<Response> {
  const signal = AbortSignal.timeout(REQUEST_BUDGET_MS);
  const attempt = async () => {
    const response = await fetch(url, { headers: HEADERS, cache: 'no-store', signal });
    if (!response.ok) throw new Error(`HTTP ${response.status} from ${new URL(url).host}`);
    return response;
  };
  return attempt().catch(error => { if (signal.aborted) throw error; return attempt(); });
}

function quoteUrl(stock: Stock): string {
  return stock.market === 'US' ? `https://api.stock.naver.com/stock/${stock.providerCode}/basic` : `https://m.stock.naver.com/api/stock/${stock.symbol}/basic`;
}
function usHistoryUrl(stock: Stock, now: Date): string {
  const day = (iso: string) => `${iso.replaceAll('-', '')}0000`;
  return `https://api.stock.naver.com/chart/foreign/item/${stock.providerCode}/day?startDateTime=${day(OBSERVATION_START)}&endDateTime=${day(seoulDate(now))}`;
}
const KR_PAGE = 100; // The provider's maximum.
const KR_MAX_PAGES = 5;
/** Rows of the daily table that the site links as its source, newest first, back to the observation start. */
async function fetchKoreanRows(stock: Stock) {
  const rows: Record<string, unknown>[] = [];
  let cursor = '';
  for (let page = 0; page < KR_MAX_PAGES; page++) {
    const url = `https://m.stock.naver.com/front-api/stock/domestic/price/list?code=${stock.symbol}&size=${KR_PAGE}${cursor && `&cursor=${encodeURIComponent(cursor)}`}`;
    const { result } = await (await request(url)).json();
    if (!Array.isArray(result?.items) || !result.items.length) throw new Error('Invalid daily table');
    rows.push(...result.items);
    if (String(rows.at(-1)?.tradingDateKst) <= OBSERVATION_START || !result.hasNext || !result.cursor) break;
    cursor = result.cursor;
  }
  return rows;
}
/** The quote and the closes a reader sees. The history is proven against the quote exactly as the provider sent it. */
function fetchPrices(stock: Stock, now: Date) {
  const basic = request(quoteUrl(stock)).then(r => r.json());
  const sent = basic.then(data => normalizeQuote(data, stock, now));
  if (stock.market === 'US') {
    const bars = request(usHistoryUrl(stock, now)).then(r => r.json());
    return { quote: sent, history: Promise.all([bars, sent]).then(([rows, quote]) => normalizeHistory(rows, quote, OBSERVATION_START, now)) };
  }
  const bars = Promise.all([fetchKoreanRows(stock), basic]).then(([rows, data]) => regularBars(rows, data.stockExchangeType, now));
  const history = Promise.all([bars, sent]).then(([rows, quote]) => normalizeHistory(rows, quote, OBSERVATION_START, now));
  // Waits for the proven history, because a close may come from it.
  const quote = Promise.all([basic, sent, bars, history]).then(([data, raw, rows]) => regularQuote(raw, rows, data.stockExchangeType, now));
  return { quote, history };
}
function newsUrl(stock: Stock): string {
  const query = `(${newsNames(stock).map(name => `"${name}"`).join(' OR ')}) 주가 when:14d`;
  return `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=ko&gl=KR&ceid=KR:ko`;
}
async function fetchNews(stock: Stock) {
  const parsed = new XMLParser({ ignoreAttributes: false }).parse(await (await request(newsUrl(stock))).text());
  if (!parsed.rss?.channel) throw new Error('Invalid news feed');
  return normalizeNews(parsed.rss.channel.item, stock);
}

export async function collectStock(stock: Stock, fallback?: MarketItem, now = new Date()): Promise<MarketItem> {
  const prices = fetchPrices(stock, now);
  const [quote, history, news] = await Promise.allSettled([prices.quote, prices.history, fetchNews(stock)]);
  return {
    id: stock.id,
    quote: quote.status === 'fulfilled' ? quote.value : fallback?.quote || null,
    news: news.status === 'fulfilled' ? news.value : fallback?.news || [],
    history: history.status === 'fulfilled' ? history.value : fallback?.history || [],
    quoteError: quote.status === 'rejected', newsError: news.status === 'rejected', historyError: history.status === 'rejected',
    newsCollectedAt: news.status === 'fulfilled' ? new Date().toISOString() : fallback?.newsCollectedAt || null,
  };
}
export async function collectMarket(stocks: Stock[], fallback?: MarketSnapshot): Promise<MarketSnapshot> {
  const items: MarketItem[] = [];
  // Small bounded batches avoid flooding the data providers.
  for (let i = 0; i < stocks.length; i += 3) {
    items.push(...await Promise.all(stocks.slice(i, i + 3).map(s => collectStock(s, fallback?.items.find(f => f.id === s.id)))));
  }
  return { collectedAt: new Date().toISOString(), items };
}
