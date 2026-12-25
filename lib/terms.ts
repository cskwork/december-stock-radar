import type { Stock } from './types.ts';

/** Short meanings for words the analysis uses without explaining. */
const TERMS: { word: string; pattern: RegExp; meaning: string }[] = [
  { word: 'HBM', pattern: /HBM/, meaning: '메모리 칩을 여러 층으로 쌓아 속도를 높인 부품입니다. AI 반도체 옆에 붙여 쓰며, 뒤의 숫자는 세대를 뜻합니다.' },
  { word: 'TC본더', pattern: /TC본더/, meaning: '열과 압력으로 메모리 칩을 쌓아 붙이는 장비입니다.' },
  { word: '수주잔고', pattern: /수주잔고/, meaning: '주문은 받았지만 아직 매출로 잡히지 않은 금액입니다.' },
  { word: '가동률', pattern: /가동률/, meaning: '갖춘 설비 가운데 실제로 돌아가는 비율입니다.' },
  { word: '공매도', pattern: /공매도/, meaning: '주식을 빌려서 먼저 팔고 나중에 되사는 거래입니다.' },
  { word: '피하주사', pattern: /피하주사/, meaning: '혈관 대신 피부 아래에 놓는 주사입니다. 정맥주사보다 맞는 시간이 짧습니다.' },
  { word: 'MI450·Helios', pattern: /MI450|Helios/, meaning: 'AMD의 AI 반도체(MI450)와 그 반도체를 묶은 서버 장비(Helios)입니다.' },
  { word: 'Vera Rubin', pattern: /Vera Rubin/, meaning: '엔비디아의 차세대 AI 반도체 제품군입니다.' },
  { word: 'Neutron', pattern: /Neutron/, meaning: '로켓랩이 개발하고 있는 중형 로켓입니다.' },
  { word: 'Electron', pattern: /Electron/, meaning: '로켓랩이 이미 쓰고 있는 소형 로켓입니다.' },
];
export function termsFor(stock: Pick<Stock, 'summary' | 'thesis' | 'risk' | 'watch'>): { word: string; meaning: string }[] {
  const text = [stock.summary, stock.thesis, stock.risk, ...stock.watch.map(w => w.text)].join(' ');
  return TERMS.filter(t => t.pattern.test(text)).map(({ word, meaning }) => ({ word, meaning }));
}
