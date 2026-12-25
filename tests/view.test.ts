import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseView, readPreference, viewSearch, withMarket } from '../lib/view.ts';
import type { Stock } from '../lib/types.ts';
const stocks = JSON.parse(readFileSync(new URL('../data/research.json', import.meta.url), 'utf8')).stocks as Stock[];

test('an address restores the opened stock, the comparison, the market and the order', () => {
  const search = '?stock=micron&vs=hanmi&market=us&sort=period-loss';
  const view = parseView(search, stocks);
  assert.deepEqual(view, { market: 'US', sort: 'period-loss', selected: 'micron', open: true, versus: 'hanmi' });
  assert.deepEqual(parseView(viewSearch('', view), stocks), view);
});
test('unknown or contradictory values fall back instead of hiding the opened stock', () => {
  const start = { market: 'ALL', sort: 'rank', selected: 'crwv', open: false, versus: null };
  assert.deepEqual(parseView('', stocks), start);
  assert.deepEqual(parseView('?stock=<script>&market=JP&sort=toString&vs=hanmi', stocks), start);
  assert.equal(parseView('?stock=hynix&market=us', stocks).market, 'ALL');
  assert.equal(parseView('?stock=hynix&vs=hynix', stocks).versus, null);
  assert.equal(parseView('?market=kr', stocks).selected, 'alteogen');
});
test('defaults stay out of the address and unrelated parameters survive', () => {
  assert.equal(viewSearch('?stock=nvda&sort=gain', parseView('', stocks)), '');
  assert.equal(viewSearch('?utm=a&stock=nvda', { ...parseView('', stocks), sort: 'loss' }), '?utm=a&sort=loss');
});
test('changing the market closes only a stock the new list does not contain', () => {
  const view = parseView('?stock=hynix&vs=nvda', stocks);
  assert.deepEqual(withMarket(view, 'KR', stocks), { ...view, market: 'KR' });
  assert.deepEqual(withMarket(view, 'US', stocks), { market: 'US', sort: 'rank', selected: 'crwv', open: false, versus: null });
});
test('a stored order is used only when it is valid and the address names none', () => {
  const stored = JSON.stringify({ market: 'US', sort: 'loss' });
  assert.deepEqual(readPreference(stored, '?stock=nvda'), { market: 'US', sort: 'loss' });
  assert.equal(readPreference(stored, '?sort=gain'), null);
  for (const bad of [null, '', 'null', '{', '{"market":"JP","sort":"rank"}']) assert.equal(readPreference(bad, ''), null);
});
