import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { periodStanding } from '../lib/ledger.ts';
import { dailyPriceUrl, dayNewsUrl } from '../lib/links.ts';
import { isPriceMove, namesStock, pickNews } from '../lib/news.ts';
import { recentMove } from '../lib/period.ts';
import { termsFor } from '../lib/terms.ts';
import { splitWatch } from '../lib/watch.ts';
import type { Stock } from '../lib/types.ts';
const stocks = JSON.parse(readFileSync(new URL('../data/research.json', import.meta.url), 'utf8')).stocks as Stock[];
const stock = (id: string) => stocks.find(s => s.id === id)!;

test('headlines that never name the company are dropped', () => {
  for (const title of ['AI가 챙겨주는 투자루틴, 머니터링', "올해 주식부호 100명 가치 18조 늘어…'1위 이재용 39조'"]) assert.equal(namesStock(title, stock('hanmi')), false, title);
  assert.equal(namesStock('하나마이크론 주가 상승 중', stock('micron')), false);
  assert.equal(namesStock('Micronesia', stock('micron')), false);
  assert.equal(namesStock('로켓 랩(RKLB)은 공정 가치 이하일까?', stock('rklb')), true);
  assert.equal(namesStock('AST스페이스모바일 발사', stock('asts')), true);
  assert.equal(namesStock('삼성전자·SK하이닉스 주가 2%대 상승', stock('hynix')), true);
});
test('a price move is about this stock and is not a forecast', () => {
  assert.equal(isPriceMove('CoreWeave 주가, 오늘 왜 하락하나?', stock('crwv')), true);
  assert.equal(isPriceMove('AMD Slides Again as Congress Passes Chip Export Curbs', stock('amd')), true);
  assert.equal(isPriceMove('SK바이오팜·알테오젠 2%대 하락', stock('alteogen')), true);
  assert.equal(isPriceMove('CES 기대에 14% 뛴 현대차…SK하이닉스는 다시 장바구니로', stock('hynix')), false);
  assert.equal(isPriceMove('엔비디아 주가 전망: 추가 상승 가능성을 시사', stock('nvda')), false);
});
test('explained recent moves are chosen first, then plain moves, then the rest; the result reads newest first', () => {
  const now = new Date('2026-12-25T00:00:00Z');
  const item = (title: string, publishedAt: string) => ({ title, publisher: 'p', url: `https://example.com/${title.length}`, publishedAt });
  const feed = [
    item('SK하이닉스 주가 상승 중', '2026-12-24T09:00:00Z'), item('SK하이닉스, 신규 투자 발표', '2026-12-24T08:00:00Z'),
    item('SK하이닉스 주가 2% 하락', '2026-12-23T08:00:00Z'), item('SK하이닉스 주가, 오늘 왜 하락하나?', '2026-12-22T08:00:00Z'),
    item('SK하이닉스 주가 급락한 이유', '2026-12-12T08:00:00Z'), item('코스피 상승', '2026-12-24T10:00:00Z'), item('SK하이닉스 목표주가 상향', '2026-12-24T11:00:00Z'),
  ];
  const picked = (limit: number) => pickNews(feed, stock('hynix'), now, limit).map(n => n.title);
  assert.deepEqual(picked(1), ['SK하이닉스 주가, 오늘 왜 하락하나?']);
  assert.deepEqual(picked(2), ['SK하이닉스 주가 2% 하락', 'SK하이닉스 주가, 오늘 왜 하락하나?']);
  assert.deepEqual(picked(3), ['SK하이닉스, 신규 투자 발표', 'SK하이닉스 주가 2% 하락', 'SK하이닉스 주가, 오늘 왜 하락하나?']);
  assert.equal(picked(9).length, 6);
});
test('a schedule becomes past only after its Korean day is over', () => {
  const { watch } = stock('hanmi');
  assert.equal(splitWatch(watch, '2026-09-15').past.length, 0);
  assert.deepEqual(splitWatch(watch, '2026-10-12').past.map(w => w.due), ['2026-09-15']);
  const now = splitWatch(watch, '2026-12-25');
  assert.deepEqual([now.next.length, now.past.length], [1, 2]);
});
test('the recent move needs enough trading days', () => {
  const closes = [100, 90, 80, 70, 60, 50].map((close, i) => ({ date: `2026-12-0${i + 1}`, close }));
  assert.equal(recentMove(closes)?.changePercent, -50);
  assert.equal(recentMove(closes.slice(1)), null);
  assert.equal(recentMove([]), null);
});
test('the standing counts flat and unknown stocks apart', () => {
  const list = ['crwv', 'nbis', 'amd', 'nvda'].map(stock);
  const s = periodStanding(list, new Map([['crwv', { day: 1, period: -40 }], ['nbis', { day: 1, period: 0 }], ['amd', { day: 1, period: 5 }]]));
  assert.deepEqual(s, { up: 1, down: 1, unknown: 1, best: { name: 'AMD', change: 5 }, worst: { name: '코어위브', change: -40 } });
  assert.equal(periodStanding(list, new Map()).best, null);
});
test('source and news links point at the right stock and day', () => {
  assert.equal(dailyPriceUrl(stock('nvda')), 'https://m.stock.naver.com/worldstock/stock/NVDA.O/price');
  assert.equal(dailyPriceUrl(stock('hynix')), 'https://m.stock.naver.com/domestic/stock/000660/price');
  assert.equal(new URL(dayNewsUrl(stock('hynix'), '2026-10-01')).searchParams.get('q'), 'SK하이닉스 after:2026-09-30 before:2026-10-03');
});
test('unexplained words get a meaning only where they appear', () => {
  assert.deepEqual(termsFor(stock('hanmi')).map(t => t.word), ['HBM', 'TC본더', '가동률', '공매도']);
  assert.ok(!termsFor(stock('nvda')).some(t => t.word === 'HBM'));
});
