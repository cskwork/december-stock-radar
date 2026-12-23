'use client';

import { useEffect, useState } from 'react';
import { ArrowUp, ArrowUpRight, ChevronDown, Clock3, Info, RefreshCw } from 'lucide-react';
import PeriodComparison from '@/components/period-comparison';
import StockEntry from '@/components/stock-entry';
import StockLedger from '@/components/stock-ledger';
import { ageInDays, ageOfInstant, isMarketSnapshot, mergeRefresh, quoteDelayed, snapshotDelayed } from '@/lib/freshness';
import { formatInstant } from '@/lib/format';
import { horizonProgress, OBSERVATION_START, resolveStockId } from '@/lib/horizon';
import { arrangeStocks, type LedgerSort, type MarketFilter } from '@/lib/ledger';
import { isStale } from '@/lib/normalize';
import { periodRecord } from '@/lib/period';
import type { MarketSnapshot, Stock } from '@/lib/types';

type Research = { reviewedAt: string; horizon: string; brief: string; reviewNote: string; history: { date: string; text: string }[]; stocks: Stock[] };

function stockUrl(id: string, firstId: string) {
  const url = new URL(window.location.href);
  if (id === firstId) url.searchParams.delete('stock'); else url.searchParams.set('stock', id);
  return `${url.pathname}${url.search}`;
}
// Matches the 47.5em phone breakpoint in globals.css (em follows the reader's text size).
const isPhone = () => window.matchMedia('(max-width: 47.5em)').matches;
// Longer than the server's own 60 s limit, so the server answers first when it can.
const REFRESH_TIMEOUT_MS = 65_000;

export default function Dashboard({ research, snapshot, initialStock, renderedAt }: { research: Research; snapshot: MarketSnapshot; initialStock?: string; renderedAt: string }) {
  const ids = research.stocks.map(s => s.id);
  const firstId = ids[0];
  const linked = Boolean(initialStock && ids.includes(initialStock));
  const [market, setMarket] = useState<MarketFilter>('ALL');
  const [selected, setSelected] = useState(() => resolveStockId(initialStock, ids));
  const [sort, setSort] = useState<LedgerSort>('rank');
  const [mobileOpen, setMobileOpen] = useState(linked);
  const [current, setCurrent] = useState(snapshot);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMessage, setRefreshMessage] = useState('');
  // Starts from the server's clock so the first client render matches the HTML.
  const [now, setNow] = useState(() => new Date(renderedAt));

  const horizon = horizonProgress(OBSERVATION_START, research.horizon, now);
  const progress = Math.round((horizon.elapsedDays / horizon.totalDays) * 100);
  const items = new Map(current.items.map(i => [i.id, i]));
  const records = new Map(research.stocks.map(s => [s.id, periodRecord(items.get(s.id)?.history, { start: OBSERVATION_START, horizon: research.horizon, reviewedAt: s.reviewedAt })]));
  // A delayed quote shows no daily change, so it is not sorted by a number the reader cannot see.
  const changes = new Map(research.stocks.map(s => [s.id, { day: quoteDelayed(items.get(s.id), now) ? null : items.get(s.id)?.quote?.changePercent ?? null, period: records.get(s.id)?.changePercent ?? null }]));
  const stocks = arrangeStocks(research.stocks, market, sort, changes);
  const stock = research.stocks.find(s => s.id === selected)!;
  const incomplete = snapshotDelayed(current, now);
  const analysisOld = isStale(research.reviewedAt, now);
  const analysisAge = ageInDays(research.reviewedAt, now);
  const countIn = (value: MarketFilter) => arrangeStocks(research.stocks, value, 'rank', changes).length;
  const counts = { ALL: countIn('ALL'), US: countIn('US'), KR: countIn('KR') };

  useEffect(() => {
    // Back/forward move between opened entries.
    function onPop() {
      const requested = new URLSearchParams(window.location.search).get('stock');
      const id = resolveStockId(requested, ids);
      setSelected(id);
      setMobileOpen(Boolean(requested && ids.includes(requested)));
      setMarket(m => (m === 'ALL' || research.stocks.find(s => s.id === id)?.market === m ? m : 'ALL'));
    }
    // A tab left open overnight must not keep yesterday's ages and D-day.
    function onVisible() { if (document.visibilityState === 'visible') setNow(new Date()); }
    window.addEventListener('popstate', onPop);
    document.addEventListener('visibilitychange', onVisible);
    // A shared link to one entry lands on that entry on phones too.
    if (linked && isPhone()) document.getElementById('stock-detail')?.scrollIntoView({ behavior: 'instant', block: 'start' });
    return () => { window.removeEventListener('popstate', onPop); document.removeEventListener('visibilitychange', onVisible); };
    // Runs once: ids and research are static for the page lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The desktop pane scrolls on its own: a newly opened entry starts at its name, not where the last one was left.
  useEffect(() => { document.getElementById('stock-detail')?.scrollTo({ top: 0, behavior: 'instant' }); }, [selected]);

  function open(id: string, mode: 'push' | 'replace' = 'push') {
    setSelected(id);
    const next = stockUrl(id, firstId);
    if (next !== `${window.location.pathname}${window.location.search}`) window.history[mode === 'push' ? 'pushState' : 'replaceState'](null, '', next);
  }
  function filter(value: MarketFilter) {
    setMarket(value);
    if (value !== 'ALL' && stock.market !== value) open(research.stocks.find(s => s.market === value)!.id, 'replace');
  }
  function openAndShow(id: string) {
    open(id); setMobileOpen(true);
    requestAnimationFrame(() => {
      const detail = document.getElementById('stock-detail');
      detail?.scrollIntoView({ behavior: 'instant', block: 'start' });
      detail?.focus({ preventScroll: true });
    });
  }
  function openFromLedger(id: string) {
    // On desktop the entry pane is already beside the ledger, so focus stays on the row.
    if (isPhone()) openAndShow(id); else { open(id); setMobileOpen(true); }
  }
  function openFromComparison(id: string) {
    if (!stocks.some(s => s.id === id)) setMarket('ALL');
    openAndShow(id);
  }
  function closeDetail() {
    setMobileOpen(false);
    document.querySelector<HTMLButtonElement>(`[data-stock-id="${selected}"]`)?.focus();
  }
  async function refresh() {
    setRefreshing(true); setRefreshMessage('');
    try {
      const response = await fetch('/api/market', { signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const received: unknown = await response.json();
      if (!isMarketSnapshot(received, ids)) throw new Error('Unexpected snapshot');
      const next = mergeRefresh(current, received);
      const checkedAt = new Date();
      setCurrent(next); setNow(checkedAt);
      setRefreshMessage(snapshotDelayed(next, checkedAt) ? '다시 확인했지만 일부 자료는 새로 수집되지 않았습니다. 그 자료는 확인된 값 중 더 최근 것을 보여줍니다.'
        : next.collectedAt === current.collectedAt ? '이미 가장 최근에 수집한 자료입니다. 자료는 하루에 한 번 수집합니다.'
        : '새로 수집된 자료를 반영했습니다.');
    } catch {
      setRefreshMessage(navigator.onLine ? '자료를 불러오지 못했습니다. 표시 중인 자료는 유지됩니다. 잠시 후 다시 확인해 주세요.' : '인터넷에 연결돼 있지 않습니다. 표시 중인 자료는 유지됩니다.');
    } finally { setRefreshing(false); }
  }

  return <>
    <a className="skip-link" href="#watchlist">관찰목록으로 건너뛰기</a>
    <header className="cover">
      <div className="cover-inner">
        <div className="cover-bar">
          <a href="/" className="brand" aria-label="12월의 관찰목록 홈"><span className="brand-mark">12</span><span>12월의 관찰목록</span></a>
          <span className="daily-label"><Clock3 size={15} aria-hidden="true"/> 주가·뉴스 매일 아침 수집</span>
        </div>
        <div className="cover-body">
          <section className="intro" aria-labelledby="page-title">
            <h1 id="page-title">연말까지 지켜볼, <span>10종목.</span></h1>
            <p>미국과 한국 종목이 실제로 어떻게 움직였는지 근거와 함께 기록합니다. 투자 권유가 아닙니다.</p>
          </section>
          <figure className="cover-photo" aria-hidden="true">
            <img src="/images/fieldbook-cover.webp" width="560" height="620" alt="" fetchPriority="high"/>
          </figure>
          <div className="horizon" role="group" aria-label="관찰 기한">
            <span className="horizon-label">관찰 기한 <strong>2026. 12. 31</strong></span>
            <span className="dday">{horizon.ended ? '종료' : `D-${horizon.daysLeft}`}</span>
            <span className="sr-only">{horizon.ended ? '관찰 기한이 끝났습니다.' : `기한까지 ${horizon.daysLeft}일 남았습니다.`}</span>
            <progress className="window" max={100} value={progress} aria-hidden="true"/>
            <span className="window-caption">9월 8일 시작 · {horizon.ended ? '12월 31일 종료' : `${horizon.elapsedDays}일째 관찰`}</span>
          </div>
        </div>
      </div>
    </header>
    <main className="shell">
      <section className="brief" aria-label="최근 분석 요약"><strong className="tape-label">관찰 포인트</strong><p>{research.brief}<small>{analysisAge} 검토 기록</small></p><a href="#method">선정 기준 <ArrowUpRight size={16} aria-hidden="true"/></a></section>
      <div className="freshness">
        <div className="stamps">
          <span className={`stamp ${incomplete ? 'stamp-delayed' : ''}`}><Clock3 size={14} aria-hidden="true"/>{incomplete ? '최근 수집 시도' : '시세·뉴스 수집'} {formatInstant(current.collectedAt, true)} · {ageOfInstant(current.collectedAt, now)}</span>
          <span className={`stamp ${analysisOld ? 'stamp-delayed' : ''}`}>분석 검토 {formatInstant(research.reviewedAt)} · {analysisAge}{analysisOld ? ' · 재검토 대기' : ''}</span>
          <span className="stamp-note">수집·검토 시각은 한국 기준</span>
        </div>
        <button onClick={refresh} disabled={refreshing} className="text-button"><RefreshCw size={14} className={refreshing ? 'spin' : ''} aria-hidden="true"/>{refreshing ? '확인 중' : '최신 자료 확인'}</button>
      </div>
      <div role="status" className="status-message">{refreshMessage}</div>
      {(incomplete || horizon.ended) && <div className="notice"><Info size={17} aria-hidden="true"/><p>{horizon.ended ? '관찰 기한이 지났습니다. 관찰 기간의 기록은 2026년 12월 31일 종가에서 멈추며, 분석은 당시의 전망을 남긴 자료입니다.' : '일부 자료의 수집이 지연됐습니다. 종목별 기준 시각과 이전 자료 표시를 확인해 주세요.'}</p></div>}
      <div className="workspace">
        {/* On desktop the entry pane follows the keyboard; on phones Enter opens it. */}
        <StockLedger stocks={stocks} counts={counts} items={items} records={records} now={now} selected={selected} market={market} sort={sort}
          onFilter={filter} onSort={setSort} onOpen={openFromLedger} onMove={id => { if (!isPhone()) open(id, 'replace'); }}/>
        <StockEntry stock={stock} item={items.get(stock.id)} record={records.get(stock.id) ?? null} horizon={research.horizon} now={now} open={mobileOpen} onClose={closeDetail}/>
      </div>
      <PeriodComparison stocks={research.stocks} records={records} selected={selected} ended={horizon.ended} onOpen={openFromComparison}/>
      <section id="method" className="method"><div><h2>숫자보다, 근거를 먼저.</h2><p>상승 여력과 12월까지 확인할 수 있는 사업 진척을 함께 봅니다. 순위는 정성적 관찰 우선순위이며, 확정 수익률이나 목표주가를 뜻하지 않습니다.</p><p>미국 주가는 달러, 한국 주가는 원화입니다. 환율·세금·배당을 반영한 투자 수익률과 다릅니다. 개인의 자산·손실 감내 수준을 반영한 자문은 아닙니다.</p></div><div><h3>갱신은 이렇게 구분합니다.</h3><dl><div><dt>주가·뉴스</dt><dd>매일 오전 8~9시 수집 예정. 휴장일에는 최근 거래일 가격을 표시합니다.</dd></div><div><dt>분석 근거</dt><dd>공식 자료를 다시 검토했을 때만 바뀝니다. 마지막 전체 검토일은 {formatInstant(research.reviewedAt)}({analysisAge})입니다.</dd></div></dl><p className="method-note">주가와 뉴스는 서버에서 자동으로 수집합니다. 분석은 자동으로 고쳐지지 않으며, 검토가 늦어지면 이전 검토 날짜와 지난 일수를 그대로 표시합니다.</p></div></section>
      <details className="review-log"><summary>최근 검토 기록 <ChevronDown size={16} aria-hidden="true"/></summary><p>{research.reviewNote}</p>{research.history.slice(0, 7).map((h, i) => <div key={`${h.date}-${i}`}><time>{h.date}</time><p>{h.text}</p></div>)}</details>
      <footer><span className="footer-brand">12월의 관찰목록</span><span>미국 {counts.US} · 한국 {counts.KR} · 2026년 12월까지</span><a href="#page-title">맨 위로 <ArrowUp size={13} aria-hidden="true"/></a></footer>
    </main>
  </>;
}
