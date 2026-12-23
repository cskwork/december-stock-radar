import { ArrowDown, ArrowUp } from 'lucide-react';
import { formatPercent, formatPrice } from '@/lib/format';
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
