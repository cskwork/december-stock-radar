import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { collectStock } from '../lib/collect.ts';
import { normalizeHistory } from '../lib/normalize.ts';
import type { MarketItem, MarketSnapshot, Quote, Stock } from '../lib/types.ts';
const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const stock = (read('../data/research.json').stocks as Stock[])[0];

const now = new Date('2026-09-11T03:00:00Z');
const start = '2026-09-08';
const quote: Quote = { price: 94.94, changePercent: -4.9, currency: 'USD', tradedAt: '2026-09-09T20:00:00.000Z', collectedAt: now.toISOString(), marketStatus: 'CLOSE', sourceUrl: 'https://example.com' };
const feed = [{ localDate: '20260909', closePrice: 94.94 }, { localDate: '20260908', closePrice: 99.83 }];

test('history is sorted, deduplicated and limited to observed days since the start', () => {
  const rows = [...feed, { localDate: '20260909', closePrice: 94.94 }, { localDate: '20260904', closePrice: 89 }, { localDate: '20270101', closePrice: 95 },
    { localDate: '20260910', closePrice: 0 }, { localDate: '20260910', closePrice: null }, { localDate: '2026091', closePrice: 95 }, { localDate: '20261399', closePrice: 95 }, null];
  assert.deepEqual(normalizeHistory(rows, quote, start, now), [{ date: '2026-09-08', close: 99.83 }, { date: '2026-09-09', close: 94.94 }]);
});
test('history that disagrees with the validated quote is rejected', () => {
  const other = [{ localDate: '20260908', closePrice: 225.73 }, { localDate: '20260909', closePrice: 223.67 }];
  assert.throws(() => normalizeHistory(other, quote, start, now), /does not match/);
  assert.throws(() => normalizeHistory([], quote, start, now));
  assert.throws(() => normalizeHistory({ code: 'error' }, quote, start, now));
});
test('during trading the previous close implied by the quote proves the history', () => {
  const moving = { ...quote, price: 110, changePercent: (110 / 94.94 - 1) * 100 };
  assert.equal(normalizeHistory(feed, moving, start, now).length, 2);
  assert.throws(() => normalizeHistory(feed, { ...moving, changePercent: null }, start, now));
});

async function withFetch<T>(reply: (url: string) => Response, run: () => Promise<T>): Promise<T> {
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL | Request) => reply(String(url))) as typeof fetch;
  try { return await run(); } finally { globalThis.fetch = original; }
}
const live = { symbolCode: stock.symbol, closePrice: '94.94', fluctuationsRatio: '-4.90', localTradedAt: '2026-09-09T16:00:00-04:00', marketStatus: 'CLOSE' };
const rss = '<rss><channel><title>검색 결과</title></channel></rss>';
const fallback: MarketItem = { id: stock.id, quote, news: [], history: [{ date: '2026-09-08', close: 99.83 }], quoteError: false, newsError: false, newsCollectedAt: null };

test('one transient provider failure is retried', async () => {
  const seen = new Map<string, number>();
  const item = await withFetch(url => {
    const count = (seen.get(url) ?? 0) + 1; seen.set(url, count);
    if (count === 1) return new Response('busy', { status: 503 });
    return url.includes('/chart/') ? Response.json(feed) : url.includes('/basic') ? Response.json(live) : new Response(rss);
  }, () => collectStock(stock, fallback));
  assert.deepEqual([item.quoteError, item.newsError, item.historyError], [false, false, false]);
  assert.equal(item.history?.length, 2);
  assert.ok([...seen.values()].every(n => n === 2));
});
test('a failed history keeps the fallback closes and the live quote', async () => {
  const item = await withFetch(url => url.includes('/chart/') ? new Response('', { status: 500 }) : url.includes('/basic') ? Response.json(live) : new Response(rss), () => collectStock(stock, fallback));
  assert.equal(item.quoteError, false); assert.equal(item.historyError, true); assert.deepEqual(item.history, fallback.history);
});
test('a rejected quote also rejects the history it would have proved', async () => {
  const item = await withFetch(url => url.includes('/chart/') ? Response.json(feed) : url.includes('/basic') ? Response.json({ ...live, symbolCode: 'AMD' }) : new Response(rss), () => collectStock(stock));
  assert.equal(item.quoteError, true); assert.equal(item.historyError, true); assert.deepEqual(item.history, []);
});
test('the committed fallback snapshot carries a usable history for all ten stocks', () => {
  const seed = read('../data/market-seed.json') as MarketSnapshot;
  assert.equal(seed.items.length, 10);
  for (const item of seed.items) assert.ok(item.history && item.history[0].date === start && item.history.length > 1, item.id);
});
