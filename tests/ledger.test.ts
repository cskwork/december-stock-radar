import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { arrangeStocks, groupByTheme } from '../lib/ledger.ts';
import type { Stock } from '../lib/types.ts';
const stocks = JSON.parse(readFileSync(new URL('../data/research.json', import.meta.url), 'utf8')).stocks as Stock[];
const ids = (list: Stock[]) => list.map(s => s.id);

test('market filter and editorial rank keep the ledger order without mutating the source', () => {
  const before = ids(stocks);
  assert.deepEqual(ids(arrangeStocks(stocks, 'KR', 'rank', new Map())), ['alteogen', 'hynix', 'hanmi']);
  assert.equal(arrangeStocks(stocks, 'US', 'rank', new Map()).length, 7);
  assert.deepEqual(ids(stocks), before);
});
test('sorting uses the chosen period, keeps zero as a value and puts unknown values last both ways', () => {
  const changes = new Map([
    ['alteogen', { day: 0, period: -30 }],
    ['hynix', { day: -2, period: null }],
    ['hanmi', { day: null, period: 5 }],
  ]);
  assert.deepEqual(ids(arrangeStocks(stocks, 'KR', 'gain', changes)), ['alteogen', 'hynix', 'hanmi']);
  assert.deepEqual(ids(arrangeStocks(stocks, 'KR', 'loss', changes)), ['hynix', 'alteogen', 'hanmi']);
  assert.deepEqual(ids(arrangeStocks(stocks, 'KR', 'period-gain', changes)), ['hanmi', 'alteogen', 'hynix']);
  assert.deepEqual(ids(arrangeStocks(stocks, 'KR', 'period-loss', changes)), ['alteogen', 'hanmi', 'hynix']);
});
test('every tracked stock belongs to a named theme, and an unknown sector stays visible', () => {
  assert.deepEqual(groupByTheme(stocks).map(g => [g.name, g.stocks.length]), [['AI·반도체', 7], ['바이오', 1], ['우주', 2]]);
  assert.deepEqual(groupByTheme([{ ...stocks[0], sector: '새 분야' }]).map(g => g.name), ['기타']);
});
