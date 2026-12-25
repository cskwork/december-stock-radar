'use client';

import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, Clock3, Columns2, Info, RefreshCw, X } from 'lucide-react';
import PeriodComparison from '@/components/period-comparison';
import { Price } from '@/components/quote-text';
import StockCompare from '@/components/stock-compare';
import StockEntry from '@/components/stock-entry';
import StockLedger from '@/components/stock-ledger';
import { ageInDays, ageOfInstant, isMarketSnapshot, mergeRefresh, quoteDelayed, snapshotDelayed } from '@/lib/freshness';
import { formatDay, formatInstant, formatPercent } from '@/lib/format';
import { horizonProgress, OBSERVATION_START } from '@/lib/horizon';
import { arrangeStocks, periodStanding, type LedgerSort, type MarketFilter } from '@/lib/ledger';
import { isStale } from '@/lib/normalize';
import { periodRecord } from '@/lib/period';
import type { MarketSnapshot, Stock } from '@/lib/types';
import { parseView, readPreference, viewSearch, withMarket, type View } from '@/lib/view';

type Research = { reviewedAt: string; horizon: string; brief: string; reviewNote: string; history: { date: string; text: string }[]; stocks: Stock[] };

const PREFERENCE_KEY = 'december-radar-list';
// Matches the 47.5em phone breakpoint in globals.css (em follows the reader's text size).
const isPhone = () => window.matchMedia('(max-width: 47.5em)').matches;
// Longer than the server's own 60 s limit, so the server answers first when it can.
const REFRESH_TIMEOUT_MS = 65_000;

export default function Dashboard({ research, snapshot, initialSearch, renderedAt }: { research: Research; snapshot: MarketSnapshot; initialSearch: string; renderedAt: string }) {
  const ids = research.stocks.map(s => s.id);
  const [view, setView] = useState(() => parseView(initialSearch, research.stocks));
  const { market, sort, selected, open } = view;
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
  const versus = view.versus ? research.stocks.find(s => s.id === view.versus)! : null;
  const entryOf = (s: Stock) => ({ stock: s, item: items.get(s.id), record: records.get(s.id) ?? null });
  const standing = periodStanding(research.stocks, changes);
  const lastDay = [...records.values()].flatMap(r => (r ? [r.latest.date] : [])).sort().at(-1);
  const incomplete = snapshotDelayed(current, now);
  const analysisOld = isStale(research.reviewedAt, now);
  const analysisAge = ageInDays(research.reviewedAt, now);
  const countIn = (value: MarketFilter) => arrangeStocks(research.stocks, value, 'rank', changes).length;
  const counts = { ALL: countIn('ALL'), US: countIn('US'), KR: countIn('KR') };

  function show(next: View, mode: 'push' | 'replace') {
    setView(next);
    const { pathname, search } = window.location;
    const address = `${pathname}${viewSearch(search, next)}`;
    if (address !== `${pathname}${search}`) window.history[mode === 'push' ? 'pushState' : 'replaceState'](null, '', address);
  }
  useEffect(() => {
    // Back/forward move between opened entries.
    function onPop() { setView(parseView(window.location.search, research.stocks)); }
    // A tab left open overnight must not keep yesterday's ages and D-day.
    function onVisible() { if (document.visibilityState === 'visible') setNow(new Date()); }
    window.addEventListener('popstate', onPop);
    document.addEventListener('visibilitychange', onVisible);
    let stored: string | null = null;
    try { stored = window.localStorage.getItem(PREFERENCE_KEY); } catch { /* Storage can be blocked; the default order is fine. */ }
    const preference = readPreference(stored, window.location.search);
    if (preference) {
      const next = withMarket({ ...view, sort: preference.sort }, preference.market, research.stocks);
      // A shared entry stays open even when it is outside the reader's usual market.
      show(view.open && !next.open ? { ...view, sort: preference.sort } : next, 'replace');
    }
    // A shared link to one entry lands on that entry on phones too.
    if (view.open && isPhone()) document.getElementById('stock-detail')?.scrollIntoView({ behavior: 'instant', block: 'start' });
    return () => { window.removeEventListener('popstate', onPop); document.removeEventListener('visibilitychange', onVisible); };
    // Runs once: research is static for the page lifetime and the view is read as it was first rendered.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** A newly opened entry starts at its name. The list keeps its place: beside the entry it is pinned to the window. */
  function alignDetail(focus: boolean, always = isPhone()) {
    requestAnimationFrame(() => {
      const detail = document.getElementById('stock-detail');
      if (!detail) return;
      const { top } = detail.getBoundingClientRect();
      if (always || top < 0 || top > window.innerHeight * 0.6) detail.scrollIntoView({ behavior: 'instant', block: 'start' });
      if (focus) detail.focus({ preventScroll: true });
    });
  }
  function choose(next: View) {
    show(next, 'replace');
    try { window.localStorage.setItem(PREFERENCE_KEY, JSON.stringify({ market: next.market, sort: next.sort })); } catch { /* The address still carries the choice. */ }
  }
  const filter = (value: MarketFilter) => { const next = withMarket(view, value, research.stocks); choose(next); };
  const order = (value: LedgerSort) => { const next = { ...view, sort: value }; choose(next); };
  function openStock(id: string, mode: 'push' | 'replace' = 'push') {
    show({ ...view, market: stocks.some(s => s.id === id) ? market : 'ALL', selected: id, open: true, versus: null }, mode);
  }
  function openFromLedger(id: string) {
    openStock(id);
    // Beside the entry pane, focus stays on the row so the arrow keys keep working.
    alignDetail(isPhone());
  }
  function openAndShow(id: string) { openStock(id); alignDetail(true); }
  function compareWith(id: string) {
    show({ ...view, open: true, versus: id || null }, 'push');
    alignDetail(false, true);
  }
  function closeDetail() {
    show({ ...view, open: false, versus: null }, 'replace');
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`[data-stock-id="${selected}"]`)?.focus());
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
            <p>미국과 한국 주식이 9월 8일부터 실제로 어떻게 움직였는지 매일 기록합니다. 종목을 누르면 가격, 뉴스, 분석 근거를 볼 수 있습니다. 투자 권유가 아닙니다.</p>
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
      <section className="brief" aria-label="지금까지의 움직임"><strong className="tape-label">지금까지</strong>
        <p>{lastDay && standing.best && standing.worst ? <>9월 8일부터 {formatDay(lastDay)}까지 <strong>오른 종목은 {standing.up}개, 내린 종목은 {standing.down}개</strong>입니다. {standing.best.name}({formatPercent(standing.best.change, 1)})의 등락률이 가장 높고 {standing.worst.name}({formatPercent(standing.worst.change, 1)})의 등락률이 가장 낮습니다.</> : '일별 종가를 아직 확인하지 못했습니다.'}</p>
        <div className="brief-links"><a href="#comparison">10종목 한눈에 비교 <ArrowDown size={15} aria-hidden="true"/></a><a href="#method">순위 기준 <ArrowDown size={15} aria-hidden="true"/></a></div></section>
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
          onFilter={filter} onSort={order} onOpen={openFromLedger} onMove={id => { if (!isPhone()) { openStock(id, 'replace'); alignDetail(false); } }}/>
        <section id="stock-detail" tabIndex={-1} className={`detail ${open ? 'mobile-open' : ''}`} aria-label={versus ? `${stock.name}, ${versus.name} 비교` : `${stock.name} 분석`}>
          <div className="phone-bar"><strong>{versus ? `${stock.name} · ${versus.name}` : <>{stock.name} <span><Price quote={items.get(stock.id)?.quote}/></span></>}</strong><button className="text-button" onClick={closeDetail}><X size={16} aria-hidden="true"/> 상세 접기</button></div>
          <div className="compare-bar">
            <label><Columns2 size={16} aria-hidden="true"/><span>나란히 비교</span>
              <select value={view.versus ?? ''} onChange={e => compareWith(e.target.value)} aria-label={`${stock.name}와 나란히 비교할 종목`}>
                <option value="">{versus ? '비교 끝내기' : '비교할 종목 고르기'}</option>
                {[...research.stocks].sort((a, b) => a.rank - b.rank).filter(s => s.id !== stock.id).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select><ChevronDown size={14} aria-hidden="true"/></label>
            {versus && <button className="text-button" onClick={() => compareWith('')}><X size={16} aria-hidden="true"/> 비교 끝내기</button>}
          </div>
          <div className="detail-content" key={`${stock.id}-${view.versus}`}>
            {versus ? <StockCompare pair={[entryOf(stock), entryOf(versus)]} now={now} onOpen={openAndShow}/> : <StockEntry {...entryOf(stock)} horizon={research.horizon} now={now}/>}
          </div>
        </section>
      </div>
      <PeriodComparison stocks={research.stocks} records={records} changes={changes} selected={selected} ended={horizon.ended} onOpen={openAndShow}/>
      <section id="method" className="method">
        <div>
          <h2>순위를 정한 기준</h2>
          <p>상승 여력과 12월까지 확인할 수 있는 사업 진척을 함께 살펴 정한 관찰 순서입니다. 점수나 계산식은 없습니다. 순위가 앞선다고 더 오를 종목이라는 뜻은 아니며, 확정 수익률이나 목표주가도 아닙니다.</p>
          <p>목록의 등락률은 모두 지나간 가격의 변화입니다. 미국 주가는 달러, 한국 주가는 원화이며 환율·세금·배당을 반영한 투자 수익률과 다릅니다. 개인의 자산·손실 감내 수준을 반영한 자문은 아닙니다.</p>
          <h3>갱신은 이렇게 구분합니다.</h3><dl><div><dt>주가·뉴스</dt><dd>매일 오전 8~9시 수집 예정. 휴장일에는 최근 거래일 가격을 표시합니다.</dd></div><div><dt>분석 근거</dt><dd>공식 자료를 다시 검토했을 때만 바뀝니다. 마지막 전체 검토일은 {formatInstant(research.reviewedAt)}({analysisAge})입니다. 검토가 늦어져도 자동으로 고치지 않고 지난 일수를 그대로 표시합니다.</dd></div></dl>
        </div>
        <div>
          <h3>순위별로 눈여겨본 점</h3>
          <ol className="rank-reasons">{[...research.stocks].sort((a, b) => a.rank - b.rank).map(s => <li key={s.id}><span className="rank">{String(s.rank).padStart(2, '0')}</span><p><strong>{s.name}</strong>{s.summary}</p><small>위험 {s.riskLevel}</small></li>)}</ol>
          <p className="method-note">{formatInstant(research.reviewedAt)} 검토 때의 기록입니다. 두 종목의 순서를 가른 이유는 따로 적어 두지 않았습니다.</p>
        </div>
      </section>
      <details className="review-log"><summary>최근 검토 기록 <ChevronDown size={16} aria-hidden="true"/></summary><p>{research.brief}</p><p>{research.reviewNote}</p>{research.history.slice(0, 7).map((h, i) => <div key={`${h.date}-${i}`}><time>{h.date}</time><p>{h.text}</p></div>)}</details>
      <footer><span className="footer-brand">12월의 관찰목록</span><span>미국 {counts.US} · 한국 {counts.KR} · 2026년 12월까지</span><a href="#page-title">맨 위로 <ArrowUp size={13} aria-hidden="true"/></a></footer>
    </main>
  </>;
}
