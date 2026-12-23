import { XMLParser } from 'fast-xml-parser';
import { OBSERVATION_START, seoulDate } from './horizon.ts';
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
function historyUrl(stock: Stock, now: Date): string {
  const day = (iso: string) => `${iso.replaceAll('-', '')}0000`;
  const item = stock.market === 'US' ? `foreign/item/${stock.providerCode}` : `domestic/item/${stock.symbol}`;
  return `https://api.stock.naver.com/chart/${item}/day?startDateTime=${day(OBSERVATION_START)}&endDateTime=${day(seoulDate(now))}`;
}
function newsUrl(stock: Stock): string {
  const query = `${stock.market === 'US' ? stock.englishName : stock.name} 주식 when:14d`;
  return `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=ko&gl=KR&ceid=KR:ko`;
}
async function fetchNews(stock: Stock) {
  const parsed = new XMLParser({ ignoreAttributes: false }).parse(await (await request(newsUrl(stock))).text());
  if (!parsed.rss?.channel) throw new Error('Invalid news feed');
  return normalizeNews(parsed.rss.channel.item);
}

export async function collectStock(stock: Stock, fallback?: MarketItem): Promise<MarketItem> {
  const quoteRequest = request(quoteUrl(stock)).then(async r => normalizeQuote(await r.json(), stock));
  const barsRequest = request(historyUrl(stock, new Date())).then(r => r.json());
  // Without a validated quote there is nothing to prove the history against, so it is rejected too.
  const historyRequest = Promise.all([barsRequest, quoteRequest]).then(([bars, quote]) => normalizeHistory(bars, quote, OBSERVATION_START));
  const [quote, history, news] = await Promise.allSettled([quoteRequest, historyRequest, fetchNews(stock)]);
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
