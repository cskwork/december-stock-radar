import { revalidateTag, unstable_cache } from 'next/cache';
import { after } from 'next/server';
import research from '@/data/research.json';
import seed from '@/data/market-seed.json';
import { collectMarket } from './collect';
import type { MarketSnapshot, Stock } from './types';

const TAG = 'december-market';
/** Next applies a tag expiry only when the request ends, and a remote cache needs a moment more to see it. */
const EXPIRY_SETTLE_MS = 1_000;

const collect = collectMarket.bind(null, research.stocks as Stock[], seed as MarketSnapshot);
const given = async (snapshot: MarketSnapshot) => snapshot;

// Next adds the callback's source text to the cache key, and each route bundle minifies an arrow function
// differently, which gave the page, the API and the cron separate caches. Pass bound functions only: they all print
// the same, so every `shared(...)` reads and writes one entry.
const shared = (source: () => Promise<MarketSnapshot>) => unstable_cache(
  source,
  // Bump the version when the snapshot shape, the price basis or the news rules change, so a deploy never serves the old one for a day.
  ['december-market-v4'],
  { revalidate: 86400, tags: [TAG] },
);

export const getMarket = shared(collect);

/**
 * Collects now and makes the result the shared entry.
 * An entry written in the same request as the expiry can count as older than it and be dropped, so the collected
 * snapshot is stored after the response, once the expiry has been applied. Guarded by scripts/check-cron-cache.mjs.
 */
export async function refreshMarket(): Promise<MarketSnapshot> {
  const snapshot = await collect();
  revalidateTag(TAG, { expire: 0 });
  after(async () => {
    await new Promise(resolve => setTimeout(resolve, EXPIRY_SETTLE_MS));
    await shared(given.bind(null, snapshot))();
  });
  return snapshot;
}
