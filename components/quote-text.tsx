import { ArrowDown, ArrowUp, ArrowUpRight } from 'lucide-react';
import { formatInstant, formatPercent, formatPrice } from '@/lib/format';
import type { Quote } from '@/lib/types';

export function Price({ quote }: { quote?: Quote | null }) {
  return <>{quote ? formatPrice(quote.price, quote.currency) : '미확인'}</>;
}
/** Signed percentage. Red up and blue down follow the Korean market convention; the arrow and sign repeat it without color. */
export function Change({ value, digits = 2, missing = '등락 미확인' }: { value?: number | null; digits?: number; missing?: string }) {
  if (value == null) return <span className="change neutral">{missing}</span>;
  // Judge the number as shown, so "0.0%" never carries an arrow.
  const shown = Number(value.toFixed(digits));
  const direction = shown > 0 ? 'up' : shown < 0 ? 'down' : 'neutral';
  const Arrow = shown > 0 ? ArrowUp : ArrowDown;
  return <span className={`change ${direction}`}>{direction !== 'neutral' && <Arrow size={13} aria-hidden="true"/>}{formatPercent(value, digits)}</span>;
}
/** Where a group of numbers came from, as a link to the provider's own page. */
export function SourceLine({ what, href, collectedAt }: { what: string; href: string; collectedAt?: string | null }) {
  return <p className="source-line">{what} 출처: <a href={href} target="_blank" rel="noopener noreferrer">Npay 증권 <ArrowUpRight size={14} aria-hidden="true"/></a>{collectedAt && <> · <span className="nowrap">{formatInstant(collectedAt, true)} 수집</span></>}</p>;
}
