import Dashboard from '@/components/dashboard';
import research from '@/data/research.json';
import { getMarket } from '@/lib/market';
import type { Stock } from '@/lib/types';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export default async function Page({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const [snapshot, params] = await Promise.all([getMarket(), searchParams]);
  const search = new URLSearchParams(Object.entries(params).flatMap(([key, value]) => (typeof value === 'string' ? [[key, value]] : [])));
  return <Dashboard research={{ ...research, stocks: research.stocks as Stock[] }} snapshot={snapshot} initialSearch={search.toString()} renderedAt={new Date().toISOString()} />;
}
