import { Change } from '@/components/quote-text';
import { formatDay, formatPercent } from '@/lib/format';
import { groupByTheme } from '@/lib/ledger';
import { niceTicks, percentChange, type PeriodRecord } from '@/lib/period';
import type { Stock } from '@/lib/types';

type Records = Map<string, PeriodRecord | null>;
type Props = { stocks: Stock[]; records: Records; selected: string; ended: boolean; onOpen: (id: string) => void };

const lowPercent = (r: PeriodRecord) => percentChange(r.start.close, r.low.close);
const highPercent = (r: PeriodRecord) => percentChange(r.start.close, r.high.close);

function countMoves(stocks: Stock[], records: Records) {
  const changes = stocks.map(s => records.get(s.id)?.changePercent).filter(c => c !== undefined);
  return { up: changes.filter(c => c > 0).length, down: changes.filter(c => c < 0).length, unknown: stocks.length - changes.length };
}
function groupSummary(stocks: Stock[], records: Records) {
  const { up, down, unknown } = countMoves(stocks, records);
  return `오름 ${up} · 내림 ${down}${unknown ? ` · 기록 없음 ${unknown}` : ''}`;
}

/** Every stock on one percentage scale: closing low to high as a bar, the latest close as a dot. */
export default function PeriodComparison({ stocks, records, selected, ended, onOpen }: Props) {
  const known = [...records.values()].filter(r => r !== null);
  if (!known.length) return null;
  const ticks = niceTicks(Math.min(...known.map(lowPercent)), Math.max(...known.map(highPercent)), 5);
  const min = ticks[0]; const range = ticks[ticks.length - 1] - min;
  // Inset so the outermost axis labels stay inside the plot.
  const x = (percent: number) => `${4 + ((percent - min) / range) * 92}%`;
  const groups = groupByTheme(stocks);
  const largest = groups.reduce((a, b) => b.stocks.length > a.stocks.length ? b : a);
  const moves = countMoves(stocks, records);
  // Markets close on different days, and a failed collection can leave one stock behind.
  const lastDays = known.map(r => r.latest.date).sort();
  const [firstLast, latest] = [lastDays[0], lastDays[lastDays.length - 1]];
  const until = ended ? '관찰 기간이 끝난 시점까지의 종가' : firstLast === latest ? `${formatDay(latest)}까지의 종가` : `종목별 마지막 종가(${formatDay(firstLast)}~${formatDay(latest)})`;

  function row(stock: Stock) {
    const record = records.get(stock.id);
    const label = record
      ? `${stock.name} 상세 보기, 최근 ${formatPercent(record.changePercent, 1)}, 최저 ${formatPercent(lowPercent(record), 1)}, 최고 ${formatPercent(highPercent(record), 1)}`
      : `${stock.name} 상세 보기, 기록 없음`;
    return <li key={stock.id}><button className={`comparison-row ${stock.id === selected ? 'selected' : ''}`} onClick={() => onOpen(stock.id)} aria-label={label}>
      <strong>{stock.name}</strong>
      <svg width="100%" height="28" aria-hidden="true" focusable="false">
        {ticks.map(tick => <line key={tick} className={tick === 0 ? 'range-zero' : 'chart-grid'} x1={x(tick)} x2={x(tick)} y1="0" y2="28"/>)}
        {record && <line className="range-bar" x1={x(lowPercent(record))} x2={x(highPercent(record))} y1="14" y2="14"/>}
        {record && <circle className={`range-dot ${record.changePercent > 0 ? 'up' : record.changePercent < 0 ? 'down' : ''}`} cx={x(record.changePercent)} cy="14" r="6"/>}
      </svg>
      <Change value={record?.changePercent} digits={1} missing="기록 없음"/>
    </button></li>;
  }

  return <section className="comparison" aria-labelledby="comparison-title">
    <div className="comparison-intro">
      <div><h2 id="comparison-title">같은 위험에 함께 움직였을까요?</h2>
      <p>{stocks.length}종목 중 {largest.stocks.length}종목이 {largest.name} 업황에 연결돼 있습니다. {until}로 보면 오른 종목은 {moves.up}개, 내린 종목은 {moves.down}개입니다.{moves.unknown > 0 && ` 기록을 확인하지 못한 종목은 ${moves.unknown}개입니다.`}</p></div>
      <div><ul className="comparison-keys">
        <li><svg width="28" height="12" aria-hidden="true"><line className="range-bar" x1="0" x2="28" y1="6" y2="6"/></svg>기간 중 최저~최고 종가</li>
        <li><svg width="12" height="12" aria-hidden="true"><circle className="range-dot up" cx="6" cy="6" r="5"/></svg>최근 종가(오름)</li>
        <li><svg width="12" height="12" aria-hidden="true"><circle className="range-dot down" cx="6" cy="6" r="5"/></svg>최근 종가(내림)</li>
      </ul>
      <p className="period-note">각 종목의 현지 통화 종가로 계산했습니다. 환율·세금·배당은 반영하지 않습니다.</p></div>
    </div>
    <div className="comparison-chart">
      <div className="comparison-axis" aria-hidden="true"><span>관찰 시작 대비</span><svg width="100%" height="20">{ticks.map(tick => <text key={tick} x={x(tick)} y="14" textAnchor="middle">{tick > 0 ? `+${tick}` : tick}%</text>)}</svg></div>
      {groups.map(group => <div key={group.name} className="comparison-group">
        <h3>{group.name}<small>{groupSummary(group.stocks, records)}</small></h3>
        <ul>{group.stocks.map(row)}</ul>
      </div>)}
    </div>
  </section>;
}
