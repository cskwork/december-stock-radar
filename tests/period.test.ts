import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthStarts, nearestCloseIndex, niceTicks, percentChange, periodRecord } from '../lib/period.ts';

const window = { start: '2026-09-08', horizon: '2026-12-31', reviewedAt: '2026-09-15' };
const bars = (...rows: [string, number][]) => rows.map(([date, close]) => ({ date, close }));

test('period record measures from the first close to the latest observed close', () => {
  const r = periodRecord(bars(['2026-09-08', 100], ['2026-09-14', 120], ['2026-09-15', 90], ['2026-12-22', 60]), window)!;
  assert.equal(r.changePercent.toFixed(4), '-40.0000');
  assert.deepEqual([r.high.date, r.low.date], ['2026-09-14', '2026-12-22']);
  assert.equal(r.maxDrawdownPercent.toFixed(4), '-50.0000');
});
test('change since the review starts at the last close known that morning, not at the review day close', () => {
  const r = periodRecord(bars(['2026-09-08', 100], ['2026-09-14', 120], ['2026-09-15', 90], ['2026-12-22', 60]), window)!;
  assert.equal(r.sinceReview?.base.date, '2026-09-14');
  assert.equal(r.sinceReview?.changePercent.toFixed(4), '-50.0000');
  const sameDay = periodRecord(bars(['2026-09-08', 100], ['2026-09-14', 120]), window)!;
  assert.equal(sameDay.sinceReview, null);
});
test('the record freezes at the horizon even when trading continues', () => {
  const r = periodRecord(bars(['2026-09-08', 100], ['2026-12-31', 110], ['2027-01-04', 900]), window)!;
  assert.equal(r.latest.date, '2026-12-31'); assert.equal(r.high.close, 110); assert.equal(r.closes.length, 2);
});
test('missing, single-day or late-starting history gives no record instead of a wrong one', () => {
  assert.equal(periodRecord(undefined, window), null);
  assert.equal(periodRecord([], window), null);
  assert.equal(periodRecord(bars(['2026-09-08', 100]), window), null);
  assert.equal(periodRecord(bars(['2026-10-20', 100], ['2026-10-21', 101]), window), null);
});
test('a flat or rising price has no drawdown', () => {
  assert.equal(periodRecord(bars(['2026-09-08', 100], ['2026-09-09', 100], ['2026-09-10', 105]), window)!.maxDrawdownPercent, 0);
  assert.equal(percentChange(80, 100).toFixed(4), '25.0000');
});
test('pointing at a weekend picks the nearest close, and out-of-range pointers clamp', () => {
  const closes = bars(['2026-09-11', 1], ['2026-09-14', 2], ['2026-09-15', 3]);
  const day = (d: string) => Date.parse(d) / 86_400_000;
  assert.equal(nearestCloseIndex(closes, day('2026-09-12')), 0);
  assert.equal(nearestCloseIndex(closes, day('2026-09-13')), 1);
  assert.equal(nearestCloseIndex(closes, day('2026-01-01')), 0);
  assert.equal(nearestCloseIndex(closes, day('2027-01-01')), 2);
});
test('axis values are round, cover the data and include zero when the data crosses it', () => {
  assert.deepEqual(niceTicks(-57.3, 14.2, 5), [-60, -40, -20, 0, 20]);
  for (const [min, max] of [[52.27, 99.83], [1_166_000, 1_856_000], [0.1, 0.13], [70, 70]]) {
    const ticks = niceTicks(min, max, 3);
    assert.ok(ticks[0] <= min && ticks[ticks.length - 1] >= max && ticks.length >= 2 || min === max, `${min}..${max} -> ${ticks}`);
  }
});
test('month labels cover only months that begin inside the window', () => {
  assert.deepEqual(monthStarts('2026-09-08', '2026-12-31'), ['2026-10-01', '2026-11-01', '2026-12-01']);
});
