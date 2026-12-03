// 화면 캡처 (S3-B 단계 보고용). 실행: npx tsx tools/probe/capture.ts <이름=주소인자> ... [--out 폴더] [--sizes 1366x650,1920x950]
// 예: npx tsx tools/probe/capture.ts b-land-spring="?dev=land&season=spring" --out docs/design/ui-b/review
// --measure: 찍은 뒤 같은 화면을 ?measure=1로 한 번 더 열어 페이지 스크롤 · 잘린 요소 · 화면 밖 요소를 잰다 (src/ui/dev/measure.ts)
// 개발 서버(Vite)를 이 스크립트 안에서 열고, 헤드리스 Chrome의 --screenshot으로 한 장씩 찍은 뒤 서버를 닫는다
// (끝나지 않는 명령을 따로 띄우지 않는다 — CLAUDE.md 작업 규칙). prefers-reduced-motion을 켜고 찍는다.

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'vite';

/** 비동기로 띄운다 — 동기 호출은 같은 프로세스의 개발 서버를 멈춘다 */
const run = promisify(execFile);

const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => existsSync(p));

const args = process.argv.slice(2);
const flag = (name: string, dflt: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args.splice(i, 2)[1]! : dflt;
};
const doMeasure = args.includes('--measure');
if (doMeasure) args.splice(args.indexOf('--measure'), 1);
const out = resolve(flag('--out', 'docs/design/ui-b/review'));
const sizes = flag('--sizes', '1366x650,1920x950')
  .split(',')
  .map((s) => s.split('x').map(Number) as [number, number]);
const shots = args.map((a) => {
  const i = a.indexOf('=');
  return { name: a.slice(0, i), query: a.slice(i + 1) };
});

async function main() {
  if (!CHROME) throw new Error('Chrome을 찾지 못했다');
  if (shots.length === 0) throw new Error('찍을 화면이 없다: <이름>=<주소인자>');
  mkdirSync(out, { recursive: true });
  const port = 5199;
  const server = await createServer({ server: { port, strictPort: true }, logLevel: 'error' });
  await server.listen();
  const profile = mkdtempSync(join(tmpdir(), 'cap-'));
  try {
    for (const { name, query } of shots) {
      for (const [w, h] of sizes) {
        const file = join(out, `${name}-${w}.png`);
        await run(
          CHROME,
          [
            '--headless=new',
            '--disable-gpu',
            '--hide-scrollbars',
            '--force-prefers-reduced-motion',
            `--user-data-dir=${profile}`,
            `--window-size=${w},${h}`,
            '--virtual-time-budget=6000',
            `--screenshot=${file}`,
            `http://localhost:${port}/${query}`,
          ],
          { timeout: 60_000 },
        );
        console.log('찍음', file);
        if (doMeasure) {
          const q = query.includes('?') ? `${query}&measure=1` : `?measure=1`;
          const { stdout } = await run(
            CHROME,
            ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-prefers-reduced-motion', `--user-data-dir=${profile}`, `--window-size=${w},${h}`, '--virtual-time-budget=8000', '--dump-dom', `http://localhost:${port}/${q}`],
            { timeout: 60_000, maxBuffer: 64 * 1024 * 1024 },
          );
          const m = /<pre id="dev-measure"[^>]*>([\s\S]*?)<\/pre>/.exec(stdout);
          if (!m) console.log('  잼: 결과 없음');
          else {
            const r = JSON.parse(m[1]!.replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
            console.log(`  잼 ${w}×${h}: 페이지 스크롤 ${r.scroll.x}×${r.scroll.y} · 잘림 ${r.clipped.length} · 화면 밖 ${r.outside.length} · 안쪽 스크롤 ${r.scrollers.join(', ') || '없음'}`);
            for (const x of [...r.clipped.map((c: string) => `잘림 ${c}`), ...r.outside.map((c: string) => `밖 ${c}`)]) console.log('    ', x);
          }
        }
      }
    }
  } finally {
    await server.close();
    rmSync(profile, { recursive: true, force: true });
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
