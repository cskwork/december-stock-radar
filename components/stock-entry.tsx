import { ArrowUpRight, Check, ExternalLink, Info } from 'lucide-react';
import PeriodSection from '@/components/period-section';
import { Change, Price } from '@/components/quote-text';
import { ageInDays, newsDelayed, quoteDelayed } from '@/lib/freshness';
import { describeMove, formatDay, formatInstant, quoteBasis } from '@/lib/format';
import { seoulDate } from '@/lib/horizon';
import { isPriceMove } from '@/lib/news';
import { isStale } from '@/lib/normalize';
import { recentMove, type PeriodRecord } from '@/lib/period';
import { termsFor } from '@/lib/terms';
import type { MarketItem, Stock } from '@/lib/types';
import { splitWatch } from '@/lib/watch';

type Props = { stock: Stock; item?: MarketItem; record: PeriodRecord | null; horizon: string; now: Date };

export default function StockEntry({ stock, item, record, horizon, now }: Props) {
  const quote = item?.quote;
  const reviewed = stock.reviewedAt.replaceAll('-', '.');
  const old = isStale(stock.reviewedAt, now);
  const watch = splitWatch(stock.watch, seoulDate(now));
  const terms = termsFor(stock);
  return <>
    <div className="entry-head">
      <span className="entry-no">순위 {stock.rank}위</span>
      <span className="market-tag">{stock.market === 'US' ? '미국 · NASDAQ' : '한국'}<span> / </span>{stock.symbol}</span>
      <span className={`risk-tag ${stock.riskLevel === '매우 높음' ? 'risk-very-high' : ''}`}>위험 {stock.riskLevel}</span>
    </div>
    <h2>{stock.name}</h2><p className="english-name">{stock.englishName} · {stock.sector}</p>
    <div className="observed">
      <h3 className="entry-part">관찰한 것<small>시세 · 수집값</small></h3>
      <div className="detail-quote"><strong><Price quote={quote}/></strong><span><Change value={quote?.changePercent}/>{quote && <small>전일 대비</small>}</span></div>
      <p className="quote-time">{quote ? <>{formatInstant(quote.tradedAt, true)} 기준 · {quoteBasis(quote)} · <a href={quote.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label={`Npay 증권에서 ${stock.name} 시세 보기, 새 창`}>Npay 증권 <ArrowUpRight size={14} aria-hidden="true"/></a></> : '시세를 확인하지 못했습니다.'}{quote && quoteDelayed(item, now) && <span className="caution-text"> · 이전 수집 자료</span>}</p>
    </div>
    <News stock={stock} item={item} record={record} now={now}/>
    <PeriodSection stock={stock} item={item} record={record} horizon={horizon}/>
    <h3 className="entry-part">해석한 것<small>{reviewed} 검토 · 의견</small></h3>
    {old && <div className="notice"><Info size={17} aria-hidden="true"/><p>
      <strong>{ageInDays(stock.reviewedAt, now)}에 검토한 의견입니다.</strong>{' '}
      {record?.sinceReview && <>검토 직전 종가({formatDay(record.sinceReview.base.date)})와 비교하면 주가는 {describeMove(record.sinceReview.changePercent)}. </>}
      그 뒤의 움직임은 반영하지 않았습니다.
    </p></div>}
    <p className="thesis-heading">{stock.summary}</p>
    <div className="research-block"><div className="section-icon positive"><ArrowUpRight size={17} aria-hidden="true"/></div><div><h4>{old ? `${formatDay(stock.reviewedAt)}에 상승을 기대한 이유` : '상승을 기대하는 이유'}</h4><p>{stock.thesis}</p></div></div>
    <div className="research-block"><div className="section-icon caution"><Info size={17} aria-hidden="true"/></div><div><h4>전망이 틀릴 수 있는 이유</h4><p>{stock.risk}</p></div></div>
    <div className="watch-next"><Check size={17} aria-hidden="true"/><div><h4>앞으로 확인할 것</h4>
      {watch.next.length ? <ul>{watch.next.map(w => <li key={w.text}>{w.text}</li>)}</ul> : <p>남은 확인 항목이 없습니다. 다음 검토에서 다시 정합니다.</p>}
    </div></div>
    {watch.past.length > 0 && <div className="watch-past"><h4>날짜가 지난 일정 <span>결과 미확인</span></h4><ul>{watch.past.map(w => <li key={w.text}>{w.text}</li>)}</ul></div>}
    {terms.length > 0 && <dl className="terms"><dt className="terms-title">낱말 풀이</dt>{terms.map(t => <div key={t.word}><dt>{t.word}</dt><dd>{t.meaning}</dd></div>)}</dl>}
    <div className="source-section"><div className="section-heading"><h3>분석의 근거</h3><span>{reviewed} 검토</span></div>{stock.sources.map(source => <a key={source.url} className="source-link" href={source.url} target="_blank" rel="noopener noreferrer"><span>{source.title}<small>{source.date.replaceAll('-', '.')}</small></span><ExternalLink size={15} aria-hidden="true"/></a>)}</div>
  </>;
}

/** What moved lately and what was written about it. The site does not claim a cause it has not checked. */
function News({ stock, item, record, now }: { stock: Stock; item?: MarketItem; record: PeriodRecord | null; now: Date }) {
  const delayed = newsDelayed(item, now);
  const news = item?.news ?? [];
  const collectedAt = item?.newsCollectedAt;
  const move = record && recentMove(record.closes);
  const aboutMove = news.some(n => isPriceMove(n.title, stock));
  return <div className="news-section">
    <h3 className="entry-part">최근 움직임과 관련 기사</h3>
    <p className="news-lead">{move && <><strong>{formatDay(move.latest.date)}까지 5거래일 동안 {describeMove(move.changePercent)}.</strong> </>}
      {news.length > 0 && (aboutMove ? '움직인 이유는 직접 확인하지 않았습니다. 주가를 다룬 기사를 먼저 골라 최근 순으로 보여줍니다.' : '움직인 이유는 확인하지 못했습니다. 아래는 이 회사를 제목에 적은 기사입니다.')}</p>
    {delayed && <p className="caution-text">뉴스 수집이 지연됐습니다. {news.length > 0 && collectedAt ? `${formatInstant(collectedAt)}에 수집한 제목을 보여줍니다(${ageInDays(collectedAt, now)}).` : '다음 수집에서 다시 확인합니다.'}</p>}
    {news.map(entry => <a key={entry.url} className="news-link" href={entry.url} target="_blank" rel="noopener noreferrer"><span>{entry.title}<small>{entry.publisher} · <span className="nowrap">Google 뉴스 등록 {formatInstant(entry.publishedAt)}</span></small></span><ArrowUpRight size={16} aria-hidden="true"/></a>)}
    {!news.length && !delayed && <div className="empty-news"><img src="/images/empty-page.webp" width="112" height="112" alt="" loading="lazy"/><p>최근 14일 안에 이 회사를 제목에 적은 기사를 찾지 못했습니다. 아래의 공식 자료를 확인해 주세요.</p></div>}
  </div>;
}
