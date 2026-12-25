'use client';

import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Change } from '@/components/quote-text';
import { formatDay, formatPercent, formatPrice } from '@/lib/format';
import { dayNumber } from '@/lib/horizon';
import { dayNewsUrl } from '@/lib/links';
import { monthStarts, nearestCloseIndex, niceTicks, percentChange, type PeriodRecord } from '@/lib/period';
import type { Quote, Stock } from '@/lib/types';

const HEIGHT = 196;
const PAD = 14;

function axisPrice(price: number, currency: Quote['currency']) {
  if (currency === 'USD') return `$${price.toLocaleString('ko-KR')}`;
  return price >= 10_000 ? `${(price / 10_000).toLocaleString('ko-KR')}만` : price.toLocaleString('ko-KR');
}

/** Short enough to sit beside the neighbouring month label on a phone: "9.8". */
const axisDay = (isoDate: string) => isoDate.split('-').slice(1).map(Number).join('.');

type Props = { stock: Stock; record: PeriodRecord; currency: Quote['currency']; start: string; horizon: string; reviewedAt: string };

/**
 * Daily closes across the whole window. The stretch between the last close and the horizon stays blank on purpose.
 * Positions are SVG attributes in percent, because the page's CSP blocks inline styles.
 */
export default function PriceChart({ stock, record, currency, start, horizon, reviewedAt }: Props) {
  // Hover or drag previews a day; a finished press or an arrow key keeps it, so the link for that day stays reachable.
  // Scrolling the page over the chart cancels the press and keeps nothing.
  const [hovered, setHovered] = useState<number | null>(null);
  const [kept, setKept] = useState<number | null>(null);
  const picked = hovered ?? kept;
  const { closes } = record;
  const last = closes.length - 1;
  const index = Math.min(picked ?? last, last);
  const point = closes[index];
  const price = formatPrice(point.close, currency);
  const change = percentChange(record.start.close, point.close);

  const firstDay = dayNumber(start);
  const span = dayNumber(horizon) - firstDay;
  const x = (date: string) => ((dayNumber(date) - firstDay) / span) * 100;
  const ticks = niceTicks(record.low.close, record.high.close, 3);
  const top = ticks[ticks.length - 1]; const bottom = ticks[0];
  const y = (value: number) => PAD + ((top - value) / (top - bottom)) * (HEIGHT - PAD * 2);
  const line = closes.map((bar, i) => `${i ? 'L' : 'M'}${x(bar.date).toFixed(3)} ${y(bar.close).toFixed(2)}`).join('');

  function dayAt(event: React.PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    return nearestCloseIndex(closes, firstDay + ((event.clientX - box.left) / box.width) * span);
  }
  function onKey(event: React.KeyboardEvent) {
    const targets: Record<string, number> = { ArrowLeft: index - 1, ArrowDown: index - 1, ArrowRight: index + 1, ArrowUp: index + 1, PageDown: index - 5, PageUp: index + 5, Home: 0, End: last };
    if (!(event.key in targets)) return;
    event.preventDefault();
    setHovered(null); setKept(Math.max(0, Math.min(last, targets[event.key])));
  }

  return <figure className="price-chart">
    <figcaption><span>관찰 시작 대비</span><Change value={record.changePercent} digits={1}/><small>{formatDay(record.latest.date)} 기준</small></figcaption>
    <div className="chart-frame">
      <div className="chart-plot" role="slider" tabIndex={0} aria-label={`${stock.name} 일별 종가. 좌우 방향키로 날짜를 옮깁니다.`}
        aria-valuemin={0} aria-valuemax={last} aria-valuenow={index} aria-valuetext={`${formatDay(point.date)} 종가 ${price}, 시작 대비 ${formatPercent(change, 1)}`}
        onPointerMove={e => setHovered(dayAt(e))} onPointerUp={e => setKept(dayAt(e))} onPointerLeave={() => setHovered(null)} onPointerCancel={() => setHovered(null)} onKeyDown={onKey}>
        <svg width="100%" height={HEIGHT} aria-hidden="true" focusable="false">
          {ticks.map(value => <line key={value} className="chart-grid" x1="0" x2="100%" y1={y(value)} y2={y(value)}/>)}
          <line className="chart-review" x1={`${x(reviewedAt)}%`} x2={`${x(reviewedAt)}%`} y1="0" y2={HEIGHT}/>
          <line className="chart-start" x1="0" x2="100%" y1={y(record.start.close)} y2={y(record.start.close)}/>
          <svg x="0" y="0" width="100%" height={HEIGHT} viewBox={`0 0 100 ${HEIGHT}`} preserveAspectRatio="none"><path className="chart-line" d={line} vectorEffect="non-scaling-stroke"/></svg>
          {picked !== null && <line className="chart-cursor" x1={`${x(point.date)}%`} x2={`${x(point.date)}%`} y1="0" y2={HEIGHT}/>}
          <circle className="chart-dot" cx={`${x(point.date)}%`} cy={y(point.close)} r="5"/>
        </svg>
      </div>
      <svg className="chart-ticks" height={HEIGHT} aria-hidden="true" focusable="false">{ticks.map(value => <text key={value} x="8" y={y(value)} dominantBaseline="middle">{axisPrice(value, currency)}</text>)}</svg>
      <svg className="chart-months" height="22" width="100%" aria-hidden="true" focusable="false">
        <text x="0" y="16">{axisDay(start)}</text>
        {monthStarts(start, horizon).map(date => <text key={date} x={`${x(date)}%`} y="16" textAnchor="middle">{Number(date.slice(5, 7))}월</text>)}
        <text x="100%" y="16" textAnchor="end">{axisDay(horizon)}</text>
      </svg>
    </div>
    <div className="chart-reading">
      <p><strong>{formatDay(point.date)}</strong> 종가 {price} · 시작 대비 {formatPercent(change, 1)}</p>
      <a href={dayNewsUrl(stock, point.date)} target="_blank" rel="noopener noreferrer">이날 뉴스 찾기 <ArrowUpRight size={15} aria-hidden="true"/></a>
    </div>
    <ul className="chart-keys">
      <li><svg width="22" height="10" aria-hidden="true"><line className="chart-start" x1="0" x2="22" y1="5" y2="5"/></svg>시작일 종가 {formatPrice(record.start.close, currency)}</li>
      <li><svg width="6" height="14" aria-hidden="true"><line className="chart-review" x1="3" x2="3" y1="0" y2="14"/></svg>분석 검토일 {formatDay(reviewedAt)}</li>
    </ul>
  </figure>;
}
