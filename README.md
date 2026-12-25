# 12월의 관찰목록 (December Watchlist)

A Korean dashboard that tracks ten US and Korean stocks through 2026-12-31. It shows daily-refreshed prices and news, what each price has actually done since the watch began on 2026-09-08, and dated, sourced watch notes. Live: https://december-stock-radar.vercel.app

## Problem

Stock-pick posts rarely keep their reasons, sources, and dates together, and they go stale quickly. This app keeps a fixed list of ten stocks (7 US, 3 KR) on one screen. Observed market data (quotes, headlines) is kept separate from the dated, source-linked analysis (`thesis`, `risk`, `watch`). Every number carries its own timestamp, and failed or stale data is labeled instead of hidden.

What a reader can do:

- Compare the ten stocks by editorial rank, daily change, or change since the watch began, filtered by market.
- Open an entry to see its price, the last five trading days, and up to three headlines that name the company, ahead of the older opinion. The site does not claim a cause for a move.
- Read its daily closes on a chart (pointer, touch or arrow keys) or as a table, with the source, the high, low and largest fall, and a news search for the chosen day.
- Put two stocks side by side in the same pane (`?stock=hynix&vs=hanmi`).
- Keep the chosen market and order: they are in the address and remembered in the browser for the next visit.
- See how far the price has moved since the analysis was last reviewed, and how many days ago that was.
- Compare all ten on one percentage scale, grouped by the business cycle they share.

## Architecture

```mermaid
flowchart LR
  subgraph Providers["Public providers (no API key)"]
    NUS["Naver stock API<br/>api.stock.naver.com<br/>(US quotes and daily closes)"]
    NKR["Naver mobile API<br/>m.stock.naver.com<br/>(KR quotes and daily table)"]
    GN["Google News RSS<br/>(14-day query)"]
  end
  CRON["Vercel Cron 23:00 UTC<br/>vercel.json"] -->|"Bearer CRON_SECRET"| RC["GET /api/cron<br/>app/api/cron/route.ts"]
  RC -->|"collect, expire, store<br/>refreshMarket()"| CACHE[("Next data cache<br/>unstable_cache, 24h<br/>lib/market.ts")]
  CACHE -->|"miss / revalidate"| COL["collectMarket<br/>lib/collect.ts<br/>batches of 3, 12s timeout"]
  COL --> NUS & NKR & GN
  COL --> NORM["normalizeQuote / normalizeHistory / normalizeNews<br/>lib/normalize.ts"]
  SEED[("data/market-seed.json<br/>last committed snapshot")] -->|"per-stock fallback"| COL
  RES[("data/research.json<br/>ranks, theses, sources")] --> PAGE
  CACHE --> PAGE["page / (server)<br/>app/page.tsx"] --> UI["Dashboard (client)<br/>components/dashboard.tsx"]
  CACHE --> API["GET /api/market"] --> UI
  REVIEW["Daily editorial review<br/>DAILY_REVIEW.md, run outside this repo"] -->|"edits + redeploy"| RES & SEED
```

There are two update lanes:

- **Market data**: quotes and headlines refresh automatically. Vercel Cron calls `/api/cron`, which collects again and replaces the shared cache entry.
- **Analysis**: theses, ranks, and sources change only through a dated manual or agent review. It follows `DAILY_REVIEW.md`, edits `data/research.json`, and redeploys.

Details are in [docs/architecture.md](docs/architecture.md).

## Key technical decisions

- **One cache, refreshed by cron.** `lib/market.ts` wraps collection in `unstable_cache` (tag `december-market`, 24h fallback). `app/api/cron/route.ts` calls `refreshMarket()`, which collects, expires the old entry, and stores the new snapshot about a second after the response. Page views then read what the cron collected. Providers are called only on a cache miss or a revalidation. See [ADR 0001](docs/adr/0001-shared-data-cache-refreshed-by-cron.md).
- **Partial failure keeps the old value and flags it.** `lib/collect.ts` uses `Promise.allSettled` for each stock. When a provider fails, the stock falls back to the committed seed and sets `quoteError`/`newsError`, keeping the original timestamps. The UI shows "이전 자료" when data is older than 36h (`isStale`). See [ADR 0002](docs/adr/0002-seed-fallback-with-visible-error-flags.md).
- **Quotes must prove their identity.** `normalizeQuote` in `lib/normalize.ts` rejects a quote whose symbol, currency, or trade time does not match the request, or whose price is not positive. `normalizeNews` keeps only `https:` links from the last 14 days, removes markup and duplicate titles, and `lib/news.ts` keeps at most 3 headlines whose title names the company, preferring those about its recent price move. See [ADR 0003](docs/adr/0003-reject-quotes-that-cannot-prove-identity.md).
- **Fail-closed cron auth.** `/api/cron` returns 503 when `CRON_SECRET` is unset and 401 on a mismatch. The comparison is constant-time (`lib/auth.ts`, `timingSafeEqual` with a length check). The only secret is server-side; the providers need no API key.
- **The ranking is editorial, not computed.** `rank` in `data/research.json` changes only with a documented reason (`DAILY_REVIEW.md`). Tests enforce 10 unique ids, ranks 1–10, `https` sources, and source dates no later than `reviewedAt`.

- **The period record is observed data only.** `lib/period.ts` measures from the first close to the latest one, stops at the horizon date, and returns nothing when the history is missing or starts late. The chart leaves the days until the horizon blank instead of projecting them.
- **Rules live outside the components.** `lib/period.ts`, `lib/ledger.ts` and `lib/freshness.ts` are pure and unit-tested. `components/dashboard.tsx` holds state and routing; the ledger, entry, chart and comparison are separate components.

## Run locally

Requires Node 22.6+ (tests use `--experimental-strip-types`; verified on Node 22.19.0).

```sh
npm ci
npm run dev          # http://localhost:3106
npm test             # offline unit tests (node:test)
npm run typecheck    # tsc --noEmit
npm run build        # next build
npm run check:cache  # after a build: readers get what the cron collected (offline)
npm run refresh:seed # live collection -> data/market-seed.json (network; exit 1 if any quote fails)
```

`/api/cron` needs `CRON_SECRET` in the environment. Without it, the route returns 503.

## Testing

`npm test` on 2026-12-25 reported **54 passed / 0 failed / 0 skipped**: collection and validation (`tests/data.test.ts`, `tests/history.test.ts`), Korean closing prices (`tests/korea.test.ts`), the period record (`tests/period.test.ts`), ledger order and themes (`tests/ledger.test.ts`), data age and the response guard (`tests/freshness.test.ts`), the address and the remembered order (`tests/view.test.ts`), headline choice, past schedules and source links (`tests/entry.test.ts`), and the countdown (`tests/horizon.test.ts`). The tests run offline; the network is stubbed by replacing `globalThis.fetch`. On the same day, `npm run typecheck` and `npm run build` passed.

`npm run check:cache` starts the production build with stubbed providers and runs 20 rounds of "cron, providers down, reader". It fails if any reader does not get the cron's snapshot. It covers the local Next.js cache, not Vercel's.

CI (`.github/workflows/ci.yml`) runs `npm ci`, the typecheck, the tests, the build, and the cache check on pushes to `main` and on pull requests.

## Limitations / next steps

- This is not real-time data. Quotes come from a once-a-day collection or a cache miss. The "refresh" button reads the same cache.
- The upstream endpoints are public and undocumented (Naver mobile/stock APIs, Google News RSS). A response shape change surfaces as `quoteError` and leaves the old value on screen. The app does not repair the data.
- The editorial lane depends on an outside scheduled agent run and a manual deploy. The repo's `data/research.json` was last committed on 2026-09-15, so the repo can lag behind production.
- In production the fallback is the seed that was deployed, not the last successful server-side quote.
- `collectMarket` batching and the React components have no automated tests.
- Korean closes are regular-session closes, the values the linked daily table calls 종가. Outside the regular session the Korean price shown is that close too, not the last after-market trade (`lib/korea.ts`).
- Period changes use local-currency closes and ignore exchange rates, tax and dividends. If a stock splits, the record relies on the provider adjusting past closes.

## Deploy

The app runs on Vercel (`vercel.json`: region `icn1`, cron `0 23 * * *`). Keep `CRON_SECRET` configured in production and never print it.

## Credits

The Pretendard font is bundled under the SIL Open Font License (`public/fonts/LICENSE.txt`). The provenance of the generated images is listed in [docs/asset-register.md](docs/asset-register.md).

## 요약 (Korean)

미국·한국 10개 종목을 2026년 말까지 관찰하는 대시보드입니다. 시세와 뉴스는 Vercel Cron(매일 23:00 UTC = 08:00 KST)이 공유 캐시를 갱신해 자동으로 바뀝니다. 분석 근거와 순위는 날짜와 출처를 붙인 별도 검토로만 바뀝니다. 수집에 실패하면 이전 값과 원래 시각을 유지한 채 실패를 표시하고, 데이터를 지어내지 않습니다.
