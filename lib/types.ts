/** One thing to check. `due` is the last scheduled day in Korea (YYYY-MM-DD), only when a source gave a date. */
export type WatchItem = { text: string; due?: string };
export type Stock = {
  id: string; rank: number; symbol: string; providerCode: string; name: string; englishName: string;
  market: 'US' | 'KR'; sector: string; riskLevel: '높음' | '매우 높음';
  summary: string; thesis: string; risk: string; watch: WatchItem[]; reviewedAt: string;
  /** Other names headlines use for the company. */
  aliases?: string[];
  sources: { title: string; url: string; date: string }[];
};
export type Quote = {
  price: number; changePercent: number | null; currency: 'USD' | 'KRW';
  tradedAt: string; collectedAt: string; marketStatus: string; sourceUrl: string;
};
export type NewsItem = { title: string; url: string; publisher: string; publishedAt: string };
/** One observed daily close. `date` is the trading day on the stock's own exchange (YYYY-MM-DD). */
export type DailyClose = { date: string; close: number };
export type MarketItem = {
  id: string; quote: Quote | null; news: NewsItem[]; quoteError: boolean; newsError: boolean; newsCollectedAt: string | null;
  /** Absent in snapshots stored before the period record existed. */
  history?: DailyClose[]; historyError?: boolean;
};
export type MarketSnapshot = { collectedAt: string; items: MarketItem[] };
