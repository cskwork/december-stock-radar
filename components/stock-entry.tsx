import { ArrowUpRight, Check, ExternalLink, Info, X } from 'lucide-react';
import PeriodSection from '@/components/period-section';
import { Change, Price } from '@/components/quote-text';
import { ageInDays, newsDelayed, quoteDelayed } from '@/lib/freshness';
import { describeMove, formatDay, formatInstant } from '@/lib/format';
import { isStale } from '@/lib/normalize';
import type { PeriodRecord } from '@/lib/period';
import type { MarketItem, Stock } from '@/lib/types';

const MARKET_STATUS: Record<string, string> = { OPEN: '장중 수집값', CLOSE: '장 마감 기준' };

type Props = { stock: Stock; item?: MarketItem; record: PeriodRecord | null; horizon: string; now: Date; open: boolean; onClose: () => void };

export default function StockEntry({ stock, item, record, horizon, now, open, onClose }: Props) {
  const quote = item?.quote;
  const reviewed = stock.reviewedAt.replaceAll('-', '.');
  return <section id="stock-detail" tabIndex={-1} className={`detail ${open ? 'mobile-open' : ''}`} aria-label={`${stock.name} 분석`}>
    <button className="mobile-back text-button" onClick={onClose}><X size={18} aria-hidden="true"/> 상세 접기</button>
    <div className="detail-content" key={stock.id}>
      <div className="entry-head">
        <span className="entry-no">No.{String(stock.rank).padStart(2, '0')}</span>
        <span className="market-tag">{stock.market === 'US' ? '미국 · NASDAQ' : '한국'}<span> / </span>{stock.symbol}</span>
        <span className={`risk-tag ${stock.riskLevel === '매우 높음' ? 'risk-very-high' : ''}`}>위험 {stock.riskLevel}</span>
      </div>
      <h2>{stock.name}<a href={quote?.sourceUrl || stock.sources[0].url} target="_blank" rel="noopener noreferrer" aria-label={`${stock.name} ${quote ? '시세' : '분석'} 원문 새 창`}><ArrowUpRight size={22} aria-hidden="true"/></a></h2><p className="english-name">{stock.englishName}</p>
      <div className="observed">
        <h3 className="entry-part">관찰한 것<small>시세 · 수집값</small></h3>
        <div className="detail-quote"><strong><Price quote={quote}/></strong><Change value={quote?.changePercent}/></div>
        <p className="quote-time">{quote ? <>{formatInstant(quote.tradedAt, true)} 기준 · {MARKET_STATUS[quote.marketStatus] ?? '최근 제공값'} · Npay 증권</> : '시세를 확인하지 못했습니다.'}{quote && quoteDelayed(item, now) && <span className="caution-text"> · 이전 수집 자료</span>}</p>
      </div>
      <PeriodSection stock={stock} item={item} record={record} horizon={horizon}/>
      <h3 className="entry-part">해석한 것<small>{reviewed} 검토 · 의견</small></h3>
      {isStale(stock.reviewedAt, now) && <div className="notice"><Info size={17} aria-hidden="true"/><p>
        <strong>{ageInDays(stock.reviewedAt, now)}에 검토한 의견입니다.</strong>{' '}
        {record?.sinceReview && <>검토 직전 종가({formatDay(record.sinceReview.base.date)})와 비교하면 주가는 {describeMove(record.sinceReview.changePercent)}. </>}
        본문에 적힌 일정은 이미 지났을 수 있습니다.
      </p></div>}
      <p className="thesis-heading">{stock.summary}</p>
      <div className="research-block"><div className="section-icon positive"><ArrowUpRight size={17} aria-hidden="true"/></div><div><h4>상승을 기대하는 이유</h4><p>{stock.thesis}</p></div></div>
      <div className="research-block"><div className="section-icon caution"><Info size={17} aria-hidden="true"/></div><div><h4>전망이 틀릴 수 있는 이유</h4><p>{stock.risk}</p></div></div>
      <div className="watch-next"><Check size={17} aria-hidden="true"/><div><h4>다음에 확인할 것</h4><p>{stock.watch}</p></div></div>
      <div className="source-section"><div className="section-heading"><h3>분석의 근거</h3><span>{reviewed} 검토</span></div>{stock.sources.map(source => <a key={source.url} className="source-link" href={source.url} target="_blank" rel="noopener noreferrer"><span>{source.title}<small>{source.date.replaceAll('-', '.')}</small></span><ExternalLink size={15} aria-hidden="true"/></a>)}</div>
      <News item={item} now={now}/>
    </div>
  </section>;
}

function News({ item, now }: { item?: MarketItem; now: Date }) {
  const delayed = newsDelayed(item, now);
  const news = item?.news ?? [];
  const collectedAt = item?.newsCollectedAt;
  return <div className="news-section">
    <div className="section-heading"><h3>최근 뉴스</h3><span>제목만 수집 · 분석과 구분</span></div>
    {delayed && <p className="caution-text">뉴스 수집이 지연됐습니다. {news.length > 0 && collectedAt ? `${formatInstant(collectedAt)}에 수집한 제목을 보여줍니다(${ageInDays(collectedAt, now)}).` : '다음 수집에서 다시 확인합니다.'}</p>}
    {news.map(entry => <a key={entry.url} className="news-link" href={entry.url} target="_blank" rel="noopener noreferrer"><span>{entry.title}<small>{entry.publisher} · {formatInstant(entry.publishedAt)}</small></span><ArrowUpRight size={16} aria-hidden="true"/></a>)}
    {!news.length && !delayed && <div className="empty-news"><img src="/images/empty-page.webp" width="112" height="112" alt="" loading="lazy"/><p>최근 14일 안의 관련 기사를 찾지 못했습니다. 위의 공식 자료를 확인해 주세요.</p></div>}
  </div>;
}
