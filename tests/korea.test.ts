import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { collectStock } from '../lib/collect.ts';
import { quoteBasis } from '../lib/format.ts';
import { dailyPriceUrl } from '../lib/links.ts';
import type { MarketSnapshot, Stock } from '../lib/types.ts';

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const hynix = (read('../data/research.json').stocks as Stock[]).find(s => s.id === 'hynix')!;

// Observed on 2026-12-25. `closingPrice` is the last after-market trade; the source page shows the regular close as 종가.
const row = (tradingDateKst: string, closingPrice: string, regularMarketClosingPrice: string, regularMarketChangeRate: string) => ({ tradingDateKst, closingPrice, regularMarketClosingPrice, regularMarketChangeRate });
const rows = [
  row('2026-12-24', '1175000', '1178000', '0.08'), row('2026-12-23', '1187000', '1177000', '-0.42'), row('2026-12-22', '1170000', '1182000', '-5.21'),
  row('2026-12-21', '1247000', '1247000', '1.80'), row('2026-12-18', '1224000', '1225000', '0.08'), row('2026-12-17', '1245000', '1224000', '4.08'),
  row('2026-09-08', '1793000', '1793000', '0.56'), row('2026-09-07', '1783000', '1783000', '0.00'),
];
const evening = { closePrice: '1,175,000', fluctuationsRatio: '-0.17', localTradedAt: '2026-12-24T20:20:24+09:00', marketStatus: 'CLOSE' };

async function collect(basic: Record<string, unknown>, table: object[], now: string, pageSize = 100) {
  const real = globalThis.fetch;
  const listed: string[] = [];
  globalThis.fetch = async input => {
    const url = String(input);
    if (url.includes('/basic')) return Response.json({ itemCode: hynix.symbol, stockExchangeType: { startTime: '0900', endTime: '1530' }, ...basic });
    if (url.includes('/price/list')) {
      listed.push(url);
      const from = Number(new URL(url).searchParams.get('cursor') ?? 0);
      return Response.json({ result: { items: table.slice(from, from + pageSize), hasNext: from + pageSize < table.length, cursor: String(from + pageSize) } });
    }
    return new Response('<rss><channel><title>none</title></channel></rss>');
  };
  try { return { item: await collectStock(hynix, undefined, new Date(now)), listed }; } finally { globalThis.fetch = real; }
}

test('a Korean close is the regular close that the linked source page shows', async () => {
  const { item } = await collect(evening, rows, '2026-12-25T03:00:00Z');
  assert.deepEqual(item.history?.map(bar => bar.close), [1793000, 1224000, 1225000, 1247000, 1182000, 1177000, 1178000]);
  assert.equal(item.quote?.price, 1178000);
  assert.equal(item.quote?.changePercent, 0.08);
  assert.equal(item.quote?.tradedAt, '2026-12-24T06:30:00.000Z');
  assert.equal(item.quote?.sourceUrl, dailyPriceUrl(hynix));
  assert.match(quoteBasis(item.quote!), /정규장 종가/);
});
test('before the open and after the close the regular close stays; the live price shows only while the session runs', async () => {
  const today = [row('2026-12-24', '1171000', '1171000', '-0.51'), ...rows.slice(1)];
  const early = await collect({ ...evening, closePrice: '1,190,000', fluctuationsRatio: '1.10', localTradedAt: '2026-12-24T08:00:30+09:00', marketStatus: 'OPEN' }, today, '2026-12-23T23:01:00Z');
  assert.equal(early.item.quote?.price, 1177000);
  assert.equal(early.item.history?.at(-1)?.date, '2026-12-23');
  const live = await collect({ ...evening, closePrice: '1,171,000', fluctuationsRatio: '-0.51', localTradedAt: '2026-12-24T11:00:00+09:00', marketStatus: 'OPEN' }, today, '2026-12-24T02:00:30Z');
  assert.equal(live.item.quote?.price, 1171000);
  assert.equal(quoteBasis(live.item.quote!), '장중 수집값');
  assert.equal(live.item.history?.at(-1)?.date, '2026-12-23', 'an unfinished day is not a close');
  const after = await collect({ ...evening, localTradedAt: '2026-12-24T16:10:00+09:00' }, rows, '2026-12-24T07:10:30Z');
  assert.equal(after.item.quote?.price, 1178000);
});
test('the daily table is read back to the start, and a table of another stock is rejected', async () => {
  const paged = await collect(evening, rows, '2026-12-25T03:00:00Z', 3);
  assert.equal(paged.listed.length, 3);
  assert.equal(paged.item.history?.[0].date, '2026-09-08');
  const other = await collect(evening, rows.map(r => ({ ...r, regularMarketClosingPrice: '165100' })), '2026-12-25T03:00:00Z');
  assert.ok(other.item.quoteError && other.item.historyError && other.item.quote === null);
});
test('the committed Korean quotes agree with their own daily closes', () => {
  const korean = (read('../data/market-seed.json') as MarketSnapshot).items.filter(i => i.quote?.currency === 'KRW');
  assert.equal(korean.length, 3);
  for (const { id, quote, history } of korean) {
    if (quote!.marketStatus !== 'CLOSE') continue;
    const [before, last] = history!.slice(-2);
    assert.equal(quote!.price, last.close, id);
    assert.ok(Math.abs((last.close / before.close - 1) * 100 - quote!.changePercent!) < 0.01, id);
  }
});
