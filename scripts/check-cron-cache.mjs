// Proves on a production build that readers get the snapshot the cron collected. Run after `npm run build`.
// Each round: providers up -> cron -> providers down -> API and page. A lost cron snapshot shows up as quote errors and extra calls.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

// The original fault was a race that lost roughly one snapshot in eight or more, so a few rounds are not enough.
const ROUNDS = 20;
// The cron stores its snapshot shortly after it answers (lib/market.ts).
const SETTLE_MS = 1_500;
const port = process.env.PORT ?? '3107';
const base = `http://127.0.0.1:${port}`;
const dir = mkdtempSync(join(tmpdir(), 'radar-cache-'));
const STUB_MODE = join(dir, 'mode'); const STUB_CALLS = join(dir, 'calls');
const setMode = mode => writeFileSync(STUB_MODE, mode);
const calls = () => readFileSync(STUB_CALLS, 'utf8').split('\n').length - 1;
setMode('up'); writeFileSync(STUB_CALLS, '');

const server = spawn(process.execPath, [
  '--experimental-strip-types', '--import', new URL('./provider-stub.mjs', import.meta.url).href,
  fileURLToPath(new URL('../node_modules/next/dist/bin/next', import.meta.url)), 'start', '--port', port,
], { env: { ...process.env, CRON_SECRET: 'local-check', STUB_MODE, STUB_CALLS }, stdio: ['ignore', 'ignore', 'inherit'] });

try {
  for (let i = 0; ; i++) {
    if (server.exitCode !== null) throw new Error('The server did not start. Is the port free and the build current?');
    if (await fetch(`${base}/api/cron`).then(r => r.status === 401, () => false)) break;
    assert.ok(i < 60, 'The server did not answer');
    await sleep(500);
  }
  let lost = 0;
  for (let round = 1; round <= ROUNDS; round++) {
    setMode('up');
    const cron = await fetch(`${base}/api/cron`, { headers: { authorization: 'Bearer local-check' } });
    const report = await cron.json();
    assert.equal(cron.status, 200, JSON.stringify(report));
    setMode('down');
    await sleep(SETTLE_MS);
    const before = calls();
    const snapshot = await (await fetch(`${base}/api/market`)).json();
    await (await fetch(base)).text();
    const errors = snapshot.items.filter(i => i.quoteError).length;
    const extra = calls() - before;
    const ok = errors === 0 && extra === 0 && snapshot.collectedAt === report.refreshedAt;
    if (!ok) lost++;
    console.log(`round ${round}: ${ok ? 'kept' : 'LOST'} (quote errors ${errors}, extra provider calls ${extra})`);
  }
  assert.equal(lost, 0, `${lost} of ${ROUNDS} cron snapshots never reached a reader`);
} finally {
  server.kill();
  // The stub's prices must not greet the next local `npm start`.
  rmSync(new URL('../.next/cache/fetch-cache', import.meta.url), { recursive: true, force: true });
  rmSync(dir, { recursive: true, force: true });
}
