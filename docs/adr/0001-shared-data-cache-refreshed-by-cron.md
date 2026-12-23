# 0001. Shared data cache refreshed by a daily cron

Status: accepted. Introduced in 3519e98 (2026-09-08).

## Context

The dashboard shows quotes and headlines for ten fixed stocks. Every page view would otherwise call two undocumented public providers for each stock (20 requests). That would be slow, would risk rate limits, and would let one provider hiccup break a page view. The product is a daily research view, not a trading screen (`PRODUCT.md`, `README.md`).

## Decision

- `lib/market.ts` wraps `collectMarket` in Next's `unstable_cache` with tag `december-market` and `revalidate: 86400`.
- Vercel Cron (`vercel.json`, `0 23 * * *`) calls `app/api/cron/route.ts`. The route calls `refreshMarket()`. It collects, calls `revalidateTag('december-market', { expire: 0 })`, and stores the collected snapshot in an `after()` callback one second later.
- The store must follow the expiry. Next applies a tag expiry when the request ends, together with that request's cache writes, so an entry written inside the cron request could count as older than the expiry and be dropped. Until 2026-12-23 that happened in 5 of 20 local rounds: the next reader started a second collection, or got the fallback if the providers were down. `npm run check:cache` guards the order.
- The page and `GET /api/market` only read the cache. The UI refresh button calls the same cached endpoint.
- The cached callbacks are bound functions, not arrow functions. Next puts the callback's source text in the cache key, and each route bundle minifies an arrow differently. Until 2026-12-23 the page, the API and the cron therefore had separate caches: the cron did not warm the page, and the refresh button could disagree with it.
- The cron route is protected by a bearer `CRON_SECRET`. It fails closed with 503 when the secret is unset.

## Consequences

- Upstream load is about one collection per day, plus cache misses.
- Data is up to about 24 h old by design. The UI shows collection and trade times.
- For about a second after the cron answers, the entry is expired and the new one is not stored yet. A reader in that second starts a collection of their own.
- The order was verified on the local production server. It has not been observed on Vercel's cache.
- The 24 h `revalidate` is a safety net if the cron does not run.
- The design depends on Vercel's data cache and Cron. Running elsewhere would need a different scheduler.

## Alternatives considered

- Fetch on every request (`no-store`): simpler, but adds per-view latency, ties availability to the providers, and puts more load on them.
- Static rebuild per day (redeploy only): this is already used for the editorial lane, but it needs a build for each quote refresh.
