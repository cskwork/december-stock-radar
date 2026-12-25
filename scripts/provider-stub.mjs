// Preloaded into `next start` by check-cron-cache.mjs. Answers the data providers locally, so the check needs no network.
import { appendFileSync, readFileSync } from 'node:fs';
import { OBSERVATION_START } from '../lib/horizon.ts';

const { stocks } = JSON.parse(readFileSync(new URL('../data/research.json', import.meta.url), 'utf8'));
const PRICE = 1234;
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = String(input?.url ?? input);
  if (!/naver\.com|news\.google\.com/.test(url)) return realFetch(input, init);
  appendFileSync(process.env.STUB_CALLS, `${url}\n`);
  if (readFileSync(process.env.STUB_MODE, 'utf8') === 'down') return new Response('down', { status: 503 });
  if (url.includes('news.google.com')) return new Response('<rss><channel><title>stub</title></channel></rss>');
  const today = new Date().toISOString();
  if (url.includes('/chart/')) return Response.json([OBSERVATION_START, today.slice(0, 10)].map(day => ({ localDate: day.replaceAll('-', ''), closePrice: PRICE })));
  if (url.includes('/price/list')) return Response.json({ result: { hasNext: false, items: [new Date(Date.now() - 86_400_000).toISOString().slice(0, 10), OBSERVATION_START].map(day => ({ tradingDateKst: day, regularMarketClosingPrice: String(PRICE), regularMarketChangeRate: '0' })) } });
  const stock = stocks.find(s => url.includes(`/${s.market === 'US' ? s.providerCode : s.symbol}/`));
  return Response.json({ symbolCode: stock.symbol, itemCode: stock.symbol, closePrice: PRICE, fluctuationsRatio: 0, localTradedAt: today, marketStatus: 'CLOSE' });
};
