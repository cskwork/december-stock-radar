'use client';

import { useRef } from 'react';
import { ChevronDown, ChevronRight, Info, ListFilter } from 'lucide-react';
import { Change, Price } from '@/components/quote-text';
import { quoteDelayed } from '@/lib/freshness';
import { formatInstant, formatPercent, formatPrice } from '@/lib/format';
import { neighborId } from '@/lib/horizon';
import type { LedgerSort, MarketFilter } from '@/lib/ledger';
import type { PeriodRecord } from '@/lib/period';
import type { MarketItem, Stock } from '@/lib/types';

const FILTERS: [MarketFilter, string][] = [['ALL', '전체'], ['US', '미국'], ['KR', '한국']];
const SORTS: [LedgerSort, string][] = [
  ['rank', '관찰 우선순위'], ['gain', '전일 대비 높은 순'], ['loss', '전일 대비 낮은 순'],
  ['period-gain', '시작 대비 높은 순'], ['period-loss', '시작 대비 낮은 순'],
];

type Props = {
  stocks: Stock[]; counts: Record<MarketFilter, number>;
  items: Map<string, MarketItem>; records: Map<string, PeriodRecord | null>; now: Date;
  selected: string; market: MarketFilter; sort: LedgerSort;
  onFilter: (market: MarketFilter) => void; onSort: (sort: LedgerSort) => void;
  onOpen: (id: string) => void; onMove: (id: string) => void;
};

function rowLabel(stock: Stock, item: MarketItem | undefined, record: PeriodRecord | null | undefined, delayed: boolean) {
  const quote = item?.quote;
  return [
    `${stock.name} 상세 보기`,
    quote ? formatPrice(quote.price, quote.currency) : '시세 미확인',
    !quote ? '' : delayed ? '이전 자료' : quote.changePercent === null ? '' : `전일 대비 ${formatPercent(quote.changePercent)}`,
    record ? `관찰 시작 대비 ${formatPercent(record.changePercent, 1)}` : '',
  ].filter(Boolean).join(', ');
}

export default function StockLedger({ stocks, counts, items, records, now, selected, market, sort, onFilter, onSort, onOpen, onMove }: Props) {
  const listRef = useRef<HTMLUListElement>(null);
  function onListKey(event: React.KeyboardEvent<HTMLUListElement>) {
    const currentId = (event.target as HTMLElement).closest<HTMLElement>('[data-stock-id]')?.dataset.stockId;
    if (!currentId) return;
    const next = neighborId(stocks.map(s => s.id), currentId, event.key);
    if (!next) return;
    event.preventDefault();
    listRef.current?.querySelector<HTMLButtonElement>(`[data-stock-id="${next}"]`)?.focus();
    onMove(next);
  }
  return <section id="watchlist" className="watchlist" aria-label="10종목 비교">
    <div className="list-toolbar">
      <div className="filters" role="group" aria-label="시장 필터">{FILTERS.map(([value, label]) => <button key={value} aria-pressed={market === value} className={market === value ? 'active' : ''} onClick={() => onFilter(value)}>{label}<span>{counts[value]}</span></button>)}</div>
      <label className="sort"><ListFilter size={14} aria-hidden="true"/><span className="sr-only">종목 정렬</span><select value={sort} onChange={e => onSort(e.target.value as LedgerSort)}>{SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><ChevronDown size={13} aria-hidden="true"/></label>
    </div>
    <div className="column-labels" aria-hidden="true"><span>순위</span><span>종목 / 관심 분야</span><span className="period-label">관찰 시작 대비</span><span className="price-label">최근 주가 / 전일 대비</span></div>
    <ul className="stock-list" ref={listRef} onKeyDown={onListKey}>{stocks.map(s => {
      const item = items.get(s.id); const quote = item?.quote; const record = records.get(s.id);
      const delayed = quoteDelayed(item, now);
      return <li key={s.id}><button data-stock-id={s.id} className={`stock-row ${s.id === selected ? 'selected' : ''}`} onClick={() => onOpen(s.id)} aria-pressed={s.id === selected} aria-controls="stock-detail" aria-label={rowLabel(s, item, record, delayed)}>
        <span className="rank">{String(s.rank).padStart(2, '0')}</span>
        <span className="stock-identity"><strong>{s.name}</strong><span>{s.symbol}<span className="divider">·</span>{s.sector}</span></span>
        <span className="stock-period"><span className="period-prefix">관찰 시작 대비</span><Change value={record?.changePercent} digits={1} missing="기록 없음"/></span>
        <span className="stock-price"><strong><Price quote={quote}/></strong>{delayed ? <span className="stale-label">{quote ? `이전 자료 · ${formatInstant(quote.tradedAt)}` : '수집 실패'}</span> : <Change value={quote?.changePercent}/>}</span>
        <ChevronRight className="row-arrow" size={16} aria-hidden="true"/>
      </button></li>;
    })}</ul>
    <p className="list-footnote"><Info size={14} aria-hidden="true"/><span>모두 지나간 가격의 변화이며, 예상 상승률이 아닙니다.<span className="key-hint"> 목록에서 위·아래 방향키로 종목을 넘겨 볼 수 있습니다.</span></span></p>
  </section>;
}
