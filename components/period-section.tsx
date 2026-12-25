import { ChevronDown } from 'lucide-react';
import PriceChart from '@/components/price-chart';
import { SourceLine } from '@/components/quote-text';
import { formatDay, formatPercent, formatPrice } from '@/lib/format';
import { OBSERVATION_START } from '@/lib/horizon';
import { dailyPriceUrl } from '@/lib/links';
import { percentChange, type PeriodRecord } from '@/lib/period';
import type { MarketItem, Stock } from '@/lib/types';

type Props = { stock: Stock; item?: MarketItem; record: PeriodRecord | null; horizon: string };

/** The observed half of an entry: what the price did since the watch began. */
export default function PeriodSection({ stock, item, record, horizon }: Props) {
  if (!record) return <div className="period">
    <h3 className="entry-part">관찰 기간의 기록</h3>
    <p className="caution-text period-note">일별 종가를 아직 확인하지 못했습니다. 확인되지 않은 값은 표시하지 않습니다.</p>
  </div>;
  const currency = stock.market === 'US' ? 'USD' : 'KRW';
  const newestFirst = [...record.closes].reverse();
  return <div className="period">
    <h3 className="entry-part">관찰 기간의 기록<small>{formatDay(record.start.date)}~{formatDay(record.latest.date)}</small></h3>
    <PriceChart stock={stock} record={record} currency={currency} start={OBSERVATION_START} horizon={horizon} reviewedAt={stock.reviewedAt}/>
    <SourceLine what="시작일 종가와 일별 종가" href={dailyPriceUrl(stock)} collectedAt={item?.historyError ? null : item?.quote?.collectedAt}/>
    <table className="period-facts"><tbody>
      <tr><th scope="row">가장 높은 종가</th><td>{formatPrice(record.high.close, currency)}<small>{formatDay(record.high.date)}</small></td></tr>
      <tr><th scope="row">가장 낮은 종가</th><td>{formatPrice(record.low.close, currency)}<small>{formatDay(record.low.date)}</small></td></tr>
      <tr><th scope="row">고점 이후 최대 하락</th><td>{formatPercent(record.maxDrawdownPercent, 1)}</td></tr>
    </tbody></table>
    {item?.historyError && <p className="caution-text period-note">일별 종가 수집이 지연돼 {formatDay(record.latest.date)}까지의 기록을 보여줍니다.</p>}
    <details className="close-table">
      <summary>일별 종가 {newestFirst.length}거래일 보기 <ChevronDown size={16} aria-hidden="true"/></summary>
      <div className="close-scroll" tabIndex={0} role="region" aria-label={`${stock.name} 일별 종가 표`}><table>
        <thead><tr><th scope="col">거래일</th><th scope="col">종가</th><th scope="col">시작 대비</th></tr></thead>
        <tbody>{newestFirst.map(bar => <tr key={bar.date}><th scope="row">{formatDay(bar.date)}</th><td>{formatPrice(bar.close, currency)}</td><td>{formatPercent(percentChange(record.start.close, bar.close), 1)}</td></tr>)}</tbody>
      </table></div>
    </details>
    <p className="period-note">거래일은 현지 날짜입니다. {stock.market === 'KR' ? '종가는 정규장 종가이며, 정규장 전후의 시간외 거래는 넣지 않습니다.' : '마지막 값이 장중에 수집됐다면 그 시각의 가격입니다.'}</p>
  </div>;
}
