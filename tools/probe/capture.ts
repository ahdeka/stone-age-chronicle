// 화면 캡처 (S3-B 단계 보고용). 실행: npx tsx tools/probe/capture.ts <이름=주소인자> ... [--out 폴더] [--sizes 1366x650,1536x695,1920x950]
// 예: npx tsx tools/probe/capture.ts b-land-spring="?dev=land&season=spring" --out docs/design/ui-b/review
// --measure: 찍은 뒤 같은 화면을 ?measure=1로 한 번 더 열어 페이지 스크롤 · 잘린 요소 · 화면 밖 요소를 잰다 (src/ui/dev/measure.ts)
// 개발 서버(Vite)를 이 스크립트 안에서 열고, 헤드리스 Chrome의 --screenshot으로 한 장씩 찍은 뒤 서버를 닫는다
// (끝나지 않는 명령을 따로 띄우지 않는다 — CLAUDE.md 작업 규칙). prefers-reduced-motion을 켜고 찍는다.
// --cdp (S3-B-e): --screenshot 대신 Chrome DevTools Protocol로 찍고 잰다 — 안쪽 화면을 크기 그대로 맞추고(Emulation),
// 글꼴이 들어온 뒤 2초 기다려 찍는다. --screenshot(가상 시간)은 visibility가 바뀐 패널을 바뀌기 전 모습으로 찍는 일이 있었다
// (사건 화면 뒤 진행 화면 패널이 비쳐 보임 — 실제 Chrome에서는 숨겨져 있음, CDP로 확인).

import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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
const useCdp = args.includes('--cdp');
if (useCdp) args.splice(args.indexOf('--cdp'), 1);
// --motion (S3-C-1-2, --cdp만): 움직임 줄이기를 켜지 않고 찍는다 — 서막 타자 중 모습 (글꼴이 들어온 뒤 2초)
const motion = args.includes('--motion');
if (motion) args.splice(args.indexOf('--motion'), 1);
// --font 1|2|3 (S3-C-1-2, --cdp만): 설정의 글자 크기 (3 = 아주 크게)를 페이지를 열기 전에 넣는다
const font = flag('--font', '');
const out = resolve(flag('--out', 'docs/design/ui-b/review'));
const sizes = flag('--sizes', '1366x650,1536x695,1920x950')
  .split(',')
  .map((s) => s.split('x').map(Number) as [number, number]);
const shots = args.map((a) => {
  const i = a.indexOf('=');
  return { name: a.slice(0, i), query: a.slice(i + 1) };
});

/** ?measure=1 화면을 --dump-dom으로 열어 src/ui/dev/measure.ts의 결과를 읽는다 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function measureAt(port: number, profile: string, q: string, w: number, h: number): Promise<any | undefined> {
  const { stdout } = await run(
    CHROME!,
    ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-prefers-reduced-motion', `--user-data-dir=${profile}`, `--window-size=${w},${h}`, '--virtual-time-budget=8000', '--dump-dom', `http://localhost:${port}/${q}`],
    { timeout: 60_000, maxBuffer: 64 * 1024 * 1024 },
  );
  const m = /<pre id="dev-measure"[^>]*>([\s\S]*?)<\/pre>/.exec(stdout);
  return m ? JSON.parse(m[1]!.replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')) : undefined;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function report(r: any, w: number, h: number) {
  if (!r) console.log('  잼: 결과 없음');
  else {
    console.log(`  잼 ${w}×${h} (안쪽 ${r.w}×${r.h}): 페이지 스크롤 ${r.scroll.x}×${r.scroll.y} · 잘림 ${r.clipped.length}${r.ellipsis?.length ? ` (말줄임 ${r.ellipsis.length})` : ''} · 화면 밖 ${r.outside.length} · 가장 작은 글자 ${r.minFont}px${r.small.length ? ` (${r.small.join(', ')})` : ''}${r.briefLines !== undefined ? ` · 상황 글 ${r.briefLines}줄` : ''}${r.fit !== undefined ? ` · 요약판 줄임 ${r.fit}` : ''}${r.cards ? ` · 카드 판 ${r.cards.step} 카드 ${r.cards.shown}/${r.cards.n} 줄임 ${r.cards.fit} 그림 ${r.cards.pic}px 카드 넘침 ${r.cards.cardOver} 줄 넘침 ${r.cards.rowOver} 조언 줄 ${r.cards.advice ? '보임' : '없음'} 큰 버튼 ${r.cards.go ? '보임' : '안 보임'}` : ''}${r.tree ? ` · 나무 줄임 ${r.tree.fit} 칸 ${r.tree.cellsShown}/${r.tree.cells} 자세히 넘침 ${r.tree.detailOver} 판 넘침 ${r.tree.boardOver} 단추 ${r.tree.setShown ? '보임' : '안 보임'} 연구 목표 ${r.tree.researchShown ? '보임' : '안 보임'}` : ''}${r.board ? ` · 정산판 줄임 ${r.board.fit} 있었던 일 넘침 ${r.board.happenedOver} 장부 넘침 ${r.board.ledgerOver} 사람 넘침 ${r.board.peopleOver} 펼침 ${r.board.open.join('/') || '-'} 큰 버튼 ${r.board.nextShown ? '보임' : '안 보임'} 장부 글자 겹침 ${r.board.overlap?.length ? r.board.overlap.join(', ') : 0}` : ''}${r.event ? ` · 사건 ${r.event.weight ?? '-'} ${r.event.cast} 줄임 ${r.event.fit} 본문 ${r.event.bodyH}px(넘침 ${r.event.bodyOver}) 한 줄 ${r.event.lineEm ?? '-'}em 버튼 ${r.event.optionsShown}/${r.event.options} 확정 ${r.event.confirmShown ? '보임' : '안 보임'}` : ''}${r.quotes ? ` · 말 칸 폭 ${r.quotes.em.join('/')}em${r.quotes.lineChars ? ` 꽉 찬 줄 ${r.quotes.lineChars.min}~${r.quotes.lineChars.max}자(${r.quotes.lineChars.lines}줄)` : ''}` : ''} · 안쪽 스크롤 ${r.scrollers.join(', ') || '없음'}`);
    for (const x of [...r.clipped.map((c: string) => `잘림 ${c}`), ...r.outside.map((c: string) => `밖 ${c}`)]) console.log('    ', x);
  }
}

const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

/** --cdp: 아주 작은 CDP 손잡이로 찍고 잰다 (progress-probe.ts와 같은 방식) */
async function mainCdp(port: number) {
  const dport = 9335;
  const profile = mkdtempSync(join(tmpdir(), 'capc-'));
  const chrome = spawn(CHROME!, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${dport}`, `--user-data-dir=${profile}`, '--window-size=1920,1080', 'about:blank'], { stdio: 'ignore' });
  try {
    let target: { webSocketDebuggerUrl: string } | undefined;
    for (let i = 0; i < 50 && !target; i++) {
      await sleep(200);
      target = await fetch(`http://127.0.0.1:${dport}/json/list`)
        .then((r) => r.json() as Promise<{ type: string; webSocketDebuggerUrl: string }[]>)
        .then((l) => l.find((x) => x.type === 'page'))
        .catch(() => undefined);
    }
    if (!target) throw new Error('Chrome 페이지에 붙지 못했다');
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((ok, no) => {
      ws.addEventListener('open', ok, { once: true });
      ws.addEventListener('error', no, { once: true });
    });
    let id = 0;
    const wait = new Map<number, (m: { result?: unknown; error?: { message: string } }) => void>();
    ws.addEventListener('message', (e) => {
      const m = JSON.parse(String(e.data));
      if (m.id && wait.has(m.id)) {
        wait.get(m.id)!(m);
        wait.delete(m.id);
      }
    });
    const send = <T,>(method: string, params: Record<string, unknown> = {}) =>
      new Promise<T>((ok, no) => {
        const n = ++id;
        wait.set(n, (m) => (m.error ? no(new Error(`${method}: ${m.error.message}`)) : ok(m.result as T)));
        ws.send(JSON.stringify({ id: n, method, params }));
      });
    const evaluate = async <T,>(expression: string) => (await send<{ result: { value?: T } }>('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value as T;
    await send('Page.enable');
    if (!motion) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    if (font) await send('Page.addScriptToEvaluateOnNewDocument', { source: `try { const k = 'sac.settings'; const s = JSON.parse(localStorage.getItem(k) || '{}'); s.fontScale = ${Number(font)}; localStorage.setItem(k, JSON.stringify(s)); } catch {}` });
    for (const { name, query } of shots) {
      for (const [w, h] of sizes) {
        await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
        const q = query.includes('?') ? `${query}&probe=1` : '?probe=1';
        await send('Page.navigate', { url: `http://localhost:${port}/${q}` });
        // 그려지고 글꼴이 들어올 때까지
        for (let i = 0; i < 60; i++) {
          await sleep(250);
          if (await evaluate<boolean>("document.readyState === 'complete' && document.fonts.status === 'loaded' && !!document.querySelector('[data-screen]')")) break;
        }
        await sleep(2000);
        const shot = await send<{ data: string }>('Page.captureScreenshot', { format: 'png' });
        const file = join(out, `${name}-${w}.png`);
        writeFileSync(file, Buffer.from(shot.data, 'base64'));
        console.log('찍음', file);
        if (doMeasure) report(await evaluate('window.__measure ? window.__measure() : undefined'), w, h);
      }
    }
    ws.close();
  } finally {
    chrome.kill();
    await sleep(300);
    rmSync(profile, { recursive: true, force: true });
  }
}

async function main() {
  if (!CHROME) throw new Error('Chrome을 찾지 못했다');
  if (shots.length === 0) throw new Error('찍을 화면이 없다: <이름>=<주소인자>');
  mkdirSync(out, { recursive: true });
  const port = 5199;
  const server = await createServer({ server: { port, strictPort: true }, logLevel: 'error' });
  await server.listen();
  if (useCdp) {
    try {
      await mainCdp(port);
    } finally {
      await server.close();
    }
    return;
  }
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
          // --dump-dom 창은 틀만큼(약 18×96px) 안쪽 화면이 작다: 한 번 재어 차이만큼 창을 키워 다시 잰다
          // (S3-B-c-2에서 찾음 — c-1 측정은 1366×650이 아니라 1348×554였다)
          let r = await measureAt(port, profile, q, w, h);
          if (r && (r.w !== w || r.h !== h)) r = await measureAt(port, profile, q, w + (w - r.w), h + (h - r.h));
          report(r, w, h);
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
