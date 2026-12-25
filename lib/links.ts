import { dayNumber } from './horizon.ts';
import type { Stock } from './types.ts';

/** The provider's own table of daily closes for this stock. */
export function dailyPriceUrl(stock: Stock): string {
  return stock.market === 'US' ? `https://m.stock.naver.com/worldstock/stock/${stock.providerCode}/price` : `https://m.stock.naver.com/domestic/stock/${stock.symbol}/price`;
}
/** News search around one trading day: the day before through the day after. */
export function dayNewsUrl(stock: Stock, isoDate: string): string {
  const shift = (days: number) => new Date((dayNumber(isoDate) + days) * 86_400_000).toISOString().slice(0, 10);
  // "before" excludes its own date.
  const query = `${stock.name} after:${shift(-1)} before:${shift(2)}`;
  return `https://news.google.com/search?q=${encodeURIComponent(query)}&hl=ko&gl=KR&ceid=KR:ko`;
}
