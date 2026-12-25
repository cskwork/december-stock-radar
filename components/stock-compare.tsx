import { Info } from 'lucide-react';
import { Change, Price, SourceLine } from '@/components/quote-text';
import { ageInDays, quoteDelayed } from '@/lib/freshness';
import { formatDay, formatInstant, formatPercent, quoteBasis } from '@/lib/format';
import { seoulDate } from '@/lib/horizon';
import { isStale } from '@/lib/normalize';
import { recentMove, type PeriodRecord } from '@/lib/period';
import type { MarketItem, Stock } from '@/lib/types';
import { splitWatch } from '@/lib/watch';

type Entry = { stock: Stock; item?: MarketItem; record: PeriodRecord | null };
type Props = { pair: [Entry, Entry]; now: Date; onOpen: (id: string) => void };

/** Two stocks on one page: the same facts in the same order, observed first and opinion after. */
export default function StockCompare({ pair, now, onOpen }: Props) {
  const today = seoulDate(now);
  const row = (label: string, value: (entry: Entry) => React.ReactNode, text = false) => <div className={`compare-row ${text ? 'compare-text' : ''}`} role="row">
    <span role="rowheader">{label}</span>
    {pair.map(entry => <div key={entry.stock.id} role="cell">{text && <b className="compare-name">{entry.stock.name}</b>}{value(entry)}</div>)}
  </div>;
  const oldest = pair.map(e => e.stock.reviewedAt).sort()[0];
  return <div className="compare">
    <h2>{pair[0].stock.name}<span> · </span>{pair[1].stock.name}</h2>
    <p className="english-name">두 종목을 같은 항목으로 나란히 봅니다.</p>
    <div role="table" aria-label={`${pair[0].stock.name}, ${pair[1].stock.name} 비교`}>
      <div className="compare-row compare-heads" role="row"><span role="columnheader" className="sr-only">항목</span>{pair.map(({ stock }) => <div key={stock.id} role="columnheader">{stock.name}</div>)}</div>
      {row('최근 주가', ({ item }) => <><strong><Price quote={item?.quote}/></strong><small>{item?.quote ? `${formatInstant(item.quote.tradedAt, true)} · ${quoteBasis(item.quote)}` : '시세 미확인'}{item?.quote && quoteDelayed(item, now) && ' · 이전 자료'}</small></>)}
      {row('전일 대비', ({ item }) => quoteDelayed(item, now) ? <span className="change neutral">이전 자료라 표시하지 않음</span> : <Change value={item?.quote?.changePercent}/>)}
      {row('최근 5거래일', ({ record }) => <Change value={record && recentMove(record.closes)?.changePercent} digits={1} missing="기록 부족"/>)}
      {row('관찰 시작(9월 8일) 대비', ({ record }) => <Change value={record?.changePercent} digits={1} missing="기록 없음"/>)}
      {row('고점 이후 최대 하락', ({ record }) => record ? <strong>{formatPercent(record.maxDrawdownPercent, 1)}</strong> : <span className="change neutral">기록 없음</span>)}
      {row('위험', ({ stock }) => <strong>{stock.riskLevel}</strong>)}
      {row('관찰 순위', ({ stock }) => <strong>{stock.rank}위</strong>)}
      {isStale(oldest, now) && <div className="notice"><Info size={17} aria-hidden="true"/><p>관찰 순위와 아래 내용은 <strong>{ageInDays(oldest, now)}({formatDay(oldest)})에 검토한 의견</strong>입니다. 그 뒤의 주가는 반영하지 않았습니다.</p></div>}
      {row('눈여겨본 점', ({ stock }) => <p>{stock.summary}</p>, true)}
      {row('전망이 틀릴 수 있는 이유', ({ stock }) => <p>{stock.risk}</p>, true)}
      {row('앞으로 확인할 것', ({ stock }) => <ul>{splitWatch(stock.watch, today).next.map(w => <li key={w.text}>{w.text}</li>)}</ul>, true)}
    </div>
    <div className="compare-open">{pair.map(({ stock }) => <button key={stock.id} className="text-button" onClick={() => onOpen(stock.id)}>{stock.name} 자세히 보기</button>)}</div>
    {pair.map(({ stock, item }) => item?.quote && <SourceLine key={stock.id} what={`${stock.name} 가격`} href={item.quote.sourceUrl} collectedAt={item.quote.collectedAt}/>)}
  </div>;
}
