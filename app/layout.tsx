import type { Metadata, Viewport } from 'next';
import './globals.css';
export const metadata: Metadata = {
  metadataBase: new URL('https://december-stock-radar.vercel.app'),
  title: '12월의 관찰목록 | 미국·한국 주식 10종목',
  description: '2026년 12월까지 지켜볼 미국·한국 주식 10종목. 매일 수집하는 주가와 뉴스, 관찰 시작 이후의 실제 움직임, 날짜와 출처가 있는 분석 근거를 함께 읽으세요. 투자 권유가 아닙니다.',
  robots: { index: false, follow: false },
  openGraph: { title: '12월의 관찰목록', description: '2026년 12월까지 지켜볼 미국·한국 주식 10종목의 관찰 일지', locale: 'ko_KR', type: 'website' },
};
export const viewport: Viewport = { themeColor: '#f2c200' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="ko"><body>{children}</body></html>;
}
