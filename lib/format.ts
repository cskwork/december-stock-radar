import type { Quote } from './types.ts';

/** Instants in Korean time. */
export function formatInstant(value: string, withTime = false): string {
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) return '확인 필요';
  return new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit', ...(withTime ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : {}) }).format(d);
}
/** Calendar dates (YYYY-MM-DD) without any time-zone shift: "9월 8일". */
export function formatDay(isoDate: string): string {
  const [, month, day] = isoDate.split('-').map(Number);
  return `${month}월 ${day}일`;
}
export function formatPrice(price: number, currency: Quote['currency']): string {
  const digits = currency === 'USD' ? 2 : 0;
  const amount = price.toLocaleString('ko-KR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return currency === 'USD' ? `$${amount}` : `${amount}원`;
}
/** A price move as a Korean predicate: "29.5% 내렸습니다". */
export function describeMove(value: number): string {
  const size = Math.abs(value).toFixed(1);
  return Number(size) === 0 ? '거의 같습니다' : `${size}% ${value > 0 ? '올랐습니다' : '내렸습니다'}`;
}
export function formatPercent(value: number, digits = 2): string {
  const rounded = Number(value.toFixed(digits));
  return `${rounded > 0 ? '+' : ''}${(rounded === 0 ? 0 : rounded).toFixed(digits)}%`;
}
