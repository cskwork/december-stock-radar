# Architecture

## Components

| Path | Role |
|---|---|
| `app/page.tsx` | Server component (`force-dynamic`). Reads `getMarket()` and `data/research.json`, computes the observation countdown, and renders the dashboard. |
| `components/dashboard.tsx` | Client component that owns the state: selected stock, comparison, market filter and sort (all in the address, see `lib/view.ts`), the current snapshot, and the refresh button that calls `GET /api/market`. |
| `components/stock-ledger.tsx` | The ten rows, filter, sort and arrow-key movement. |
| `components/stock-entry.tsx`, `period-section.tsx`, `price-chart.tsx` | One open entry: quote, recent move and headlines, period record with chart and table, dated analysis, sources. |
| `components/stock-compare.tsx` | Two stocks side by side in the entry pane. |
| `components/period-comparison.tsx` | All ten stocks on one percentage scale, grouped by theme. |
| `app/api/market/route.ts` | Public read endpoint. Returns the cached snapshot with `Cache-Control: no-store`, so the HTTP response is not cached but the data cache is. |
| `app/api/cron/route.ts` | Daily refresh. Checks the bearer secret, then calls `refreshMarket()`. Returns counts and the failed ids. The status is 503 if the quote, news or daily closes of any stock failed. |
| `lib/market.ts` | `getMarket = unstable_cache(collectMarket(...), ['december-market-v4'], { revalidate: 86400, tags: ['december-market'] })`. `refreshMarket()` collects, expires the entry, and stores the new snapshot after the response. |
| `lib/collect.ts` | Fetches a quote, the daily closes and a news feed for each stock with `Promise.allSettled`. Stocks are processed in batches of 3, each request gets one retry inside a single 12 s budget, and a failed component falls back per stock. |
| `lib/korea.ts` | Regular-session closes and quote for Korean stocks. |
| `lib/normalize.ts` | Pure validation and normalization of quotes, daily closes and RSS items, plus `isStale` (36 h). |
| `lib/period.ts` | Pure rules for the observation window: change since the start and since the review, high, low, largest fall, plus chart scale helpers. |
| `lib/ledger.ts` | Pure filter, sort, up/down standing and theme grouping. |
| `lib/view.ts` | Pure reading and writing of the address (`stock`, `vs`, `market`, `sort`) and of the stored list order. |
| `lib/news.ts` | Which headlines name the stock, which report its own price move, and which three are kept. |
| `lib/watch.ts`, `lib/terms.ts`, `lib/links.ts` | Past versus upcoming schedule items, short word meanings, provider and day-news links. |
| `lib/freshness.ts` | Which data counts as delayed, how old it is, the guard for `/api/market` responses, and the merge that keeps newer on-screen data when a component failed. |
| `lib/auth.ts` | Constant-time bearer comparison. |
| `lib/horizon.ts` | Pure helpers: Seoul calendar day, D-day progress to `research.horizon`, ledger keyboard movement. |
| `scripts/refresh-seed.ts` | Runs the same `collectMarket` locally and rewrites `data/market-seed.json`. Exits 1 if any quote failed. |
| `scripts/check-cron-cache.mjs` | Runs the production build with stubbed providers (`provider-stub.mjs`) and fails if a reader misses the cron's snapshot. |
| `data/research.json` | Editorial data: `horizon`, `brief`, `history`, and ten `stocks` with `rank`, `thesis`, `risk`, `watch` (items with an optional `due` day), `reviewedAt`, optional headline `aliases`, and dated `sources`. |
| `data/market-seed.json` | The last committed market snapshot, bundled with the deploy and used as the fallback. |

## Data flow

1. **Scheduled refresh.** Vercel Cron (`vercel.json`, `0 23 * * *` UTC = 08:00 KST) calls `GET /api/cron` with `Authorization: Bearer $CRON_SECRET`.
2. The route calls `refreshMarket()`, which runs `collectMarket(research.stocks, seed)` and expires the `december-market` tag. About a second after the response it stores the snapshot as the shared entry.
3. For each stock, `collectStock` fetches three things in parallel:
   - Quote: US stocks use `https://api.stock.naver.com/stock/<providerCode>/basic`; KR stocks use `https://m.stock.naver.com/api/stock/<symbol>/basic`.
   - Daily closes, US: `https://api.stock.naver.com/chart/foreign/item/<code>/day` from 2026-09-08 to today.
   - Daily closes, KR: `https://m.stock.naver.com/front-api/stock/domestic/price/list?code=<symbol>&size=100`, followed by cursor back to 2026-09-08. This is the table the site links as its source. Only `regularMarketClosingPrice` of finished sessions is used; `closingPrice` and the chart feed include after-market trades.
   - The KR quote feed also follows after-market trades. Outside the regular session `lib/korea.ts` replaces its price, change and time with the latest regular close from that table.
   - News: a Google News RSS search for the company's names and `주가 when:14d` (ko/KR).
4. `normalizeQuote` checks the response's identity (`symbolCode` or `itemCode` must equal the requested symbol). It also checks the currency (USD/KRW), that the price is positive, and that the trade time is no more than 5 minutes in the future. It records `tradedAt` and `collectedAt` separately.
   `normalizeHistory` then accepts the daily closes only if a recent bar agrees with that validated quote.
5. `normalizeNews` keeps `https:` links only, removes markup, and drops duplicate titles, future items, and items older than 14 days. `pickNews` then drops titles that do not name the company and keeps 3, choosing recent price-move headlines first.
6. The snapshot `{ collectedAt, items[] }` is stored in the Next data cache. Page renders and `/api/market` read it until the next revalidation or the 24 h fallback expiry.
7. **Editorial lane.** This lane is separate and runs outside this repo's runtime. A scheduled review that follows `DAILY_REVIEW.md` edits `data/research.json` from primary sources (IR, SEC, DART). It runs `npm run refresh:seed`, `npm test`, and `npm run build`, then redeploys.

## External dependencies

- Naver stock JSON endpoints (public, unauthenticated, undocumented).
- Google News RSS (public, unauthenticated).
- Vercel: hosting, Cron, and the Next.js data cache (region `icn1`).
- npm packages: `next` 16.5.3, `react` 19.2.4, `fast-xml-parser` (RSS), `lucide-react` (icons).

## Secrets

- `CRON_SECRET` is the only secret. It is read on the server in `app/api/cron/route.ts` and never sent to the client.
- The data providers need no API key.
- `.env*` is git-ignored, except for `.env.example`.

## Failure handling

| Failure | Behavior | Where |
|---|---|---|
| A provider times out or returns non-2xx, or the RSS is invalid | That component falls back to the seed value. `quoteError`/`newsError`/`historyError` is set to `true`, and the old `collectedAt`/`newsCollectedAt` is kept. | `lib/collect.ts` |
| A quote for the wrong symbol or currency, a future time, or a non-positive price | `normalizeQuote` throws, which leads to the fallback above. | `lib/normalize.ts` |
| Daily closes that do not agree with the validated quote | `normalizeHistory` throws and the fallback closes are shown up to their own last date. With no closes at all, the entry says so and shows no number. | `lib/normalize.ts`, `lib/period.ts` |
| A refresh returns a failed component | The browser keeps the on-screen quote, closes or news if they are newer than the fallback, and still marks the component as failed. A malformed response changes nothing. | `mergeRefresh`, `isMarketSnapshot` in `lib/freshness.ts` |
| Data older than 36 h by collection time | The UI labels the quote "이전 자료" and shows an "incomplete" notice. Weekends do not count as failures because staleness uses collection time, not trade time. | `isStale`, `components/dashboard.tsx` |
| Analysis older than 36 h | A separate "analysis old" flag. | `components/dashboard.tsx` (`analysisOld`) |
| Any stock failed during cron | The route returns 503 with the `failed` ids, which shows in the Vercel cron logs. | `app/api/cron/route.ts` |
| `CRON_SECRET` unset | The route returns 503 and does not refresh (fail closed). | `app/api/cron/route.ts` |
| A render error | The `app/error.tsx` retry screen. | `app/error.tsx` |

The fallback is the seed that was **deployed**, not the last successful server-side quote. After a long outage, the screen shows the deploy-time values with their original dates.
