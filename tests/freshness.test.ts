import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ageInDays, ageOfInstant, isMarketSnapshot, mergeRefresh, newsDelayed, quoteDelayed, snapshotDelayed } from '../lib/freshness.ts';
import { describeMove, formatDay, formatPercent, formatPrice } from '../lib/format.ts';
import type { MarketItem } from '../lib/types.ts';

const now = new Date('2026-12-23T12:00:00Z');
const fresh = '2026-12-23T11:00:00Z';
const item: MarketItem = {
  id: 'crwv', news: [], newsCollectedAt: fresh, quoteError: false, newsError: false,
  quote: { price: 52.27, changePercent: -4.72, currency: 'USD', tradedAt: '2026-12-22T21:00:00Z', collectedAt: fresh, marketStatus: 'CLOSE', sourceUrl: 'https://example.com' },
};

test('ages count Korean calendar days and never go negative', () => {
  assert.equal(ageInDays('2026-09-15', now), '99일 전');
  assert.equal(ageInDays('2026-12-23', now), '오늘');
  // 23:00 UTC on the 22nd is already the 23rd in Korea.
  assert.equal(ageInDays('2026-12-22T23:00:00Z', now), '오늘');
  assert.equal(ageInDays('2027-01-02', now), '오늘');
});
test('collection age moves from minutes to hours to days', () => {
  assert.equal(ageOfInstant('2026-12-23T11:59:40Z', now), '방금');
  assert.equal(ageOfInstant('2026-12-23T12:00:20Z', now), '방금');
  assert.equal(ageOfInstant('2026-12-23T11:15:00Z', now), '45분 전');
  assert.equal(ageOfInstant('2026-12-22T13:00:00Z', now), '23시간 전');
  assert.equal(ageOfInstant('2026-12-20T13:00:00Z', now), '3일 전');
  assert.equal(ageOfInstant('not a date', now), '시각 미확인');
});
test('any failed or old component marks the snapshot delayed; snapshots without history still work', () => {
  assert.equal(snapshotDelayed({ collectedAt: fresh, items: [item] }, now), false);
  assert.equal(snapshotDelayed({ collectedAt: fresh, items: [{ ...item, historyError: true }] }, now), true);
  assert.equal(quoteDelayed({ ...item, quote: null }, now), true);
  assert.equal(quoteDelayed(undefined, now), true);
  assert.equal(newsDelayed({ ...item, newsCollectedAt: '2026-12-20T00:00:00Z' }, now), true);
});
test('a malformed or partial response never replaces the data on screen', () => {
  assert.equal(isMarketSnapshot({ collectedAt: fresh, items: [item] }, ['crwv']), true);
  assert.equal(isMarketSnapshot({ collectedAt: fresh, items: [item] }, ['crwv', 'nbis']), false);
  assert.equal(isMarketSnapshot({ collectedAt: 'x', items: [item] }, ['crwv']), false);
  assert.equal(isMarketSnapshot({ collectedAt: fresh, items: [null] }, ['crwv']), false);
  assert.equal(isMarketSnapshot(null, ['crwv']), false);
  assert.equal(isMarketSnapshot({ error: 'x' }, ['crwv']), false);
});
test('malformed nested fields are rejected before they can crash the page', () => {
  const accepts = (change: object) => isMarketSnapshot({ collectedAt: fresh, items: [{ ...item, ...change }] }, ['crwv']);
  const news = { title: 'a', url: 'https://example.com', publisher: 'b', publishedAt: fresh };
  assert.equal(accepts({ quote: null, history: [{ date: '2026-12-22', close: 1 }], historyError: false, news: [news] }), true);
  for (const bad of [{ quote: {} }, { quote: undefined }, { quote: { ...item.quote, price: '52' } }, { history: 'x' }, { history: [null] }, { history: [{ date: '2026-12-22', close: 0 }] },
    { news: [null] }, { news: [{ ...news, url: 'javascript:alert(1)' }] }, { newsCollectedAt: 'x' }, { quoteError: undefined }]) assert.equal(accepts(bad), false, JSON.stringify(bad));
});
test('a failed component keeps the newer data on screen and stays flagged', () => {
  const old = '2026-12-20T11:00:00Z';
  const news = (title: string) => [{ title, url: 'https://example.com', publisher: 'p', publishedAt: old }];
  const shown: MarketItem = { ...item, news: news('new'), history: [{ date: '2026-12-22', close: 9 }], historyError: false };
  const fallback: MarketItem = { ...item, quote: { ...item.quote!, price: 1, collectedAt: old }, news: news('old'), newsCollectedAt: old, history: [{ date: '2026-12-19', close: 1 }], quoteError: true, newsError: true, historyError: true };
  const later = '2026-12-23T11:30:00Z';
  const merge = (a: MarketItem, b: MarketItem, at = later) => mergeRefresh({ collectedAt: fresh, items: [a] }, { collectedAt: at, items: [b] }).items[0];

  assert.deepEqual(merge(shown, fallback), { ...shown, quoteError: true, newsError: true, historyError: true });
  // Each component is decided on its own.
  assert.deepEqual(merge(shown, { ...fallback, quoteError: false }), { ...shown, quote: fallback.quote, newsError: true, historyError: true });
  // A fallback newer than the screen is still an improvement, and so is any successful collection.
  assert.deepEqual(merge(fallback, { ...shown, quoteError: true, newsError: true, historyError: true }), { ...shown, quoteError: true, newsError: true, historyError: true });
  assert.deepEqual(merge(shown, { ...shown, history: [{ date: '2026-12-22', close: 8 }] }).history, [{ date: '2026-12-22', close: 8 }]);
  // A whole snapshot older than the screen changes nothing.
  assert.deepEqual(merge(shown, fallback, old), shown);
});
test('moves read as a Korean sentence', () => {
  assert.equal(describeMove(-29.46), '29.5% 내렸습니다'); assert.equal(describeMove(3), '3.0% 올랐습니다'); assert.equal(describeMove(-0.04), '거의 같습니다');
});
test('prices keep their currency and percentages never show a signed zero', () => {
  assert.equal(formatPrice(1187000, 'KRW'), '1,187,000원'); assert.equal(formatPrice(52.2, 'USD'), '$52.20');
  assert.equal(formatPercent(-0.04, 1), '0.0%'); assert.equal(formatPercent(3), '+3.00%'); assert.equal(formatPercent(-4.72), '-4.72%');
  assert.equal(formatDay('2026-09-08'), '9월 8일');
});
