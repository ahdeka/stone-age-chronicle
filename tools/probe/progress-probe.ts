// 진행 화면 측정 (S3-B-d-2, docs/plan/s3-ui-b.md §8.0 d-2). 실행: npx tsx tools/probe/progress-probe.ts [--sizes 1366x650,...] [--only <이름>]
// 개발 서버(Vite)와 헤드리스 Chrome을 이 스크립트 안에서 열고, 끝에서 둘 다 닫는다(오류가 나도 finally에서).
// Chrome DevTools Protocol(WebSocket, Node 내장)로 실제 시간 · 실제 키 입력(Input.dispatchKeyEvent)으로 돈다.
//
// 경우마다(프리셋 · 시드 · 먼저 보낸 턴 · 고를 전략) 한 크기에서:
//   1. 명령 화면에서 키보드만으로 명령을 보내고(숫자 · Enter) 진행 → (사건이면 숫자 · Enter) → 정산판 → (Enter) 다음 턴까지 간다
//      (S3-B-f-2: 정산판에서 한 번 재고 큰 버튼에 Enter. 다음 턴 첫 사건이 있으면 사건 화면을 지나 명령 화면에 닿으면 끝).
//      설정: 속도 보통 · "한 순씩 넘기기"(글이 다 나오면 Space로 다음 단계 — 자동으로 넘어가기를 기다리지 않으려고).
//   2. 단계마다: 새 단계가 시작된 뒤 300ms 동안 지금 단계 글이 통째로 보인 적이 있는가(보인 글 / 전문의 가장 큰 비율),
//      그다음 Space(글 바로 보기)로 글을 다 내고 화면을 잰다(src/ui/dev/measure.ts: 페이지 스크롤 · 잘림 · 화면 밖 · 가장 작은 글자 ·
//      한 줄 글자 수 · 계절 턴 서술 속 숫자 · 이야기 칸 넘침).
//   3. 턴 내내: 지난 단계 글 노드가 지워지거나 글이 바뀐 횟수(MutationObserver), 띠 그림 겹 수의 가장 큰 값.
// 사건 화면(S3-B-e-2): 열릴 때마다 한 번 재고(아치 · 줄임 · 본문 넘침 · 버튼 보임), 잠기지 않은 첫 선택지 번호 → Enter.
//   --shots <폴더>: 사건 화면을 그 폴더에 e2-<경우>-<n>-<폭>.png로 찍는다 (애도처럼 주소 인자로 열 수 없는 사건의 캡처).
//   --prefix <앞자리>: 캡처 이름 앞자리(기본 e2). --zoom: 선택지 부분을 3배로 한 장 더(<앞자리>-<경우>-<n>-zoom-<폭>.png).
// --tree (S3-B-g-1): 발전 나무 탭만 본다 — 명령 화면에서 T로 열림 · 처음 초점 칸 · 방향키 · 열린 동안 아래 화면 키 막힘 · Esc / T로 닫힘,
//   명령판 연구 칸 "발전 나무에서 보기"와 정산판 연구 줄이 그 칸으로 여는지, 열렸을 때 화면 측정(칸 12개 · 넘침 · 단추).
// --tour (S3-B-g-2): 키보드만으로 한 바퀴 — ① 타이틀(Enter = 새로 시작) → 서막(재고, Enter = 건너뛰기, 재고, Enter = 첫 달) →
//   1년차 3월 → 4월(첫 갈래 사건) → 5월 → 6월 명령 화면(C-1-1: 5월까지 보냄), ② ?turns=10으로 1년차 1월 → 2월 → 2월 정산판 → 넘어가기 화면 → 2년차 봄 → 여름 명령 화면.
//   화면마다(타이틀 · 서막 둘 · 명령 · 진행 단계 · 사건 · 정산판 · 넘어가기) 페이지 스크롤 · 잘림 · 화면 밖 · 가장 작은 글자를 잰다.
// --wait (S3-C-4): 기다리기만 하는 턴 — 설정 "한 순씩 넘기기" 끔(속도 보통 · 쉬는 시간 보통), 명령은 키보드로 보내고 진행 화면에서는 아무 키도 누르지 않는다.
//   마지막 단계 끝에 "결과 보기"가 나타난 뒤 저절로 정산판이 열리는지 · 걸린 시간(기대 = 순 사이 쉬는 시간 × 2 = 1800ms),
//   막대가 반쯤 찼을 때 재고(--shots면 <앞자리>-<경우>-end-<폭>.png), 화면마다 누른 키 수(명령 · 진행 · 사건 · 정산판).
//   사건 없는 보통 턴을 찾으려고 후보 시드를 차례로 보고, 사건이 없던 첫 경우를 쓴다.
// 그리고 300자 시험 글(?fill=300) × 초입 · 한가운데 · 끝자락을 움직임 줄이기로 세워 1366×650에서 지금 단계가 이야기 칸 안에 다 보이는지.

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';

const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => existsSync(p));
const args = process.argv.slice(2);
const flag = (name: string, dflt: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1]! : dflt;
};
const sizes = flag('--sizes', '1366x650,1536x695,1920x950')
  .split(',')
  .map((s) => s.split('x').map(Number) as [number, number]);
const only = flag('--only', '');
const shots = flag('--shots', '');
/** 사건 화면 캡처 파일 이름 앞자리 (기본 e2) */
const prefix = flag('--prefix', 'e2');
/** 사건 화면 선택지 부분을 3배로 확대해 한 장 더 찍는다 (작은 메달 확인용, S3-B-f) */
const zoom = args.includes('--zoom');
/** 발전 나무 탭만 본다 (S3-B-g-1) */
const treeOnly = args.includes('--tree');
/** 키보드만으로 한 바퀴 (S3-B-g-2) */
const tour = args.includes('--tour');
/** 선택 흐름만 본다 (S3-C-1-1) */
const flowOnly = args.includes('--flow');
/** 땅 위 정보창 키보드만 본다 (S3-C-2-2) */
const landOnly = args.includes('--land');
/** 기다리기만 해서 정산판까지 (S3-C-4) */
const waitOnly = args.includes('--wait');
/** --wait 후보: 봄 시작 시드 몇 개 (사건 없는 턴을 찾는다) */
const WAIT_CASES: Case[] = ['probe-w1', 'probe-w2', 'probe-w3', 'probe-w4', 'probe-w5', 'probe-w6'].map((seed) => ({ name: `wait-${seed}`, query: `seed=${seed}` }));

/** 한 바퀴 경우: raw = ?go=1 없이 타이틀부터, turns = 다음 턴 명령 화면에 몇 번 닿을 때까지 */
const TOUR: (Case & { raw?: boolean; turns: number })[] = [
  { name: 'tour-title-y1', query: 'seed=tour-a', raw: true, turns: 3 },
  { name: 'tour-y1feb-y2', query: 'seed=tour-b&turns=10', turns: 3 },
];

interface Case {
  name: string;
  query: string;
}

/** year2_spring 시드 셋 × 봄 · 여름 · 가을 + year1_feb + year2_cave */
const CASES: Case[] = [
  ...['a', 'b', 'c'].flatMap((seed) =>
    ([
      ['spring', 0],
      ['summer', 1],
      ['autumn', 2],
    ] as const).map(([season, turns]) => ({ name: `y2-${seed}-${season}`, query: `preset=year2_spring&seed=probe-${seed}${turns ? `&turns=${turns}` : ''}` })),
  ),
  { name: 'year1_feb', query: 'preset=year1_feb&seed=probe-a' },
  { name: 'year2_cave', query: 'preset=year2_cave&seed=probe-a' },
  // 사건 화면 (S3-B-e-2): 계승(월초) · 4월 첫 갈래(월초, 봄 시작 1턴 뒤) · 대사냥 중순 사건과 남은 고기 처리(늦가을 시작)
  { name: 'ev-chief', query: 'preset=chief_succession&seed=probe-a' },
  { name: 'ev-branch', query: 'seed=probe-a&turns=1' },
  { name: 'ev-hunt', query: 'preset=grey_river_autumn&seed=probe-a&pick=reindeer_big_hunt' },
  // 작은 일 (S3-C-3): 봄 시작 3월 명령 화면에 월초 사건으로 띄운 깊어지는 기침(가운데 한 사람 + 인용 줄) — 키보드만으로 지나 정산 · 다음 턴까지
  { name: 'ev-small', query: 'seed=probe-a&force=elder_cough' },
];

/** 300자 시험 글: 1366×650에서 단계마다 */
const FILL_CASES: Case[] = (['early', 'mid', 'late'] as const).flatMap((stage) => [
  { name: `fill300-y2-${stage}`, query: `preset=year2_spring&seed=probe-a&stage=${stage}&fill=300&pick=season_forest_hunt` },
  { name: `fill300-y1-${stage}`, query: `preset=year1_feb&seed=probe-a&stage=${stage}&fill=300` },
]);

// ── 아주 작은 CDP 손잡이 ──
class Cdp {
  private id = 0;
  private wait = new Map<number, (v: { result?: unknown; error?: { message: string } }) => void>();
  constructor(private ws: WebSocket) {
    ws.addEventListener('message', (e) => {
      const m = JSON.parse(String(e.data));
      if (m.id && this.wait.has(m.id)) {
        this.wait.get(m.id)!(m);
        this.wait.delete(m.id);
      }
    });
  }
  static async open(url: string): Promise<Cdp> {
    const ws = new WebSocket(url);
    await new Promise((ok, no) => {
      ws.addEventListener('open', ok, { once: true });
      ws.addEventListener('error', no, { once: true });
    });
    return new Cdp(ws);
  }
  send<T = unknown>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((ok, no) =>
      this.wait.set(id, (m) => {
        if (m.error) no(new Error(`${method}: ${m.error.message}`));
        else ok(m.result as T);
      }),
    );
  }
  async eval<T = unknown>(expr: string): Promise<T> {
    const r = await this.send<{ result: { value?: T }; exceptionDetails?: { text: string; exception?: { description?: string } } }>('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(`eval: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
    return r.result.value as T;
  }
  close() {
    this.ws.close();
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const KEYS: Record<string, { key: string; code: string; keyCode: number; text?: string }> = {
  ' ': { key: ' ', code: 'Space', keyCode: 32, text: ' ' },
  Enter: { key: 'Enter', code: 'Enter', keyCode: 13, text: '\r' },
  Tab: { key: 'Tab', code: 'Tab', keyCode: 9 },
  t: { key: 't', code: 'KeyT', keyCode: 84, text: 't' },
  Escape: { key: 'Escape', code: 'Escape', keyCode: 27 },
  ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 },
  ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 },
  ...Object.fromEntries([1, 2, 3, 4].map((n) => [String(n), { key: String(n), code: `Digit${n}`, keyCode: 48 + n, text: String(n) }])),
};

async function press(cdp: Cdp, k: string) {
  const d = KEYS[k]!;
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: d.key, code: d.code, windowsVirtualKeyCode: d.keyCode, ...(d.text ? { text: d.text } : {}) });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: d.key, code: d.code, windowsVirtualKeyCode: d.keyCode });
}

/** 누르고 있는 키 (autoRepeat): 고르기 · 보내기에서 무시되어야 한다 (S3-C-1-1) */
async function pressRepeat(cdp: Cdp, k: string) {
  const d = KEYS[k]!;
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: d.key, code: d.code, windowsVirtualKeyCode: d.keyCode, autoRepeat: true, ...(d.text ? { text: d.text } : {}) });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: d.key, code: d.code, windowsVirtualKeyCode: d.keyCode });
}

/** 명령 화면 상태 (흐름 확인): 화면 · 열린 칸 · 칸마다 상태 · 눌린 카드 수 · 큰 버튼 · 포커스 */
const FLOW = String.raw`(() => {
  const screen = document.querySelector('[data-screen]')?.dataset.screen ?? null;
  const st = document.querySelector('[data-cards]');
  const secs = Object.fromEntries([...document.querySelectorAll('section[data-section]')].map((x) => [x.dataset.section, x.dataset.stepState]));
  const go = document.querySelector('[data-go]');
  const sg = document.querySelector('[data-cards-go]');
  const a = document.activeElement;
  const pressedCard = st ? st.querySelector('[data-card][aria-pressed=true]') : null;
  return {
    screen,
    step: st ? st.dataset.cards : null,
    secs,
    pressed: st ? st.querySelectorAll('[data-card][aria-pressed=true]').length : 0,
    pressedId: pressedCard ? pressedCard.dataset.card : null,
    go: go ? go.dataset.go : null,
    stageGo: sg ? sg.dataset.cardsGo : null,
    stageGoOff: sg ? sg.disabled : null,
    focus: a ? (a.dataset.go ? 'go' : a.dataset.cardsGo ? 'stagego' : a.dataset.card ? 'card:' + a.dataset.card : a.hasAttribute('data-cards-title') ? 'title' : a.tagName) : null,
    unpicked: !!document.querySelector('[data-unpicked]'),
  };
})()`;

/**
 * 선택 흐름 (S3-C-1-1, S3-C-1-2에서 고침, --flow): 세 칸이 확인되기 전에는 어떤 길(클릭 · 숫자 · Enter)로도 보내지 않는다,
 * 누르고 있는 키는 무시. S3-C-1-2: 카드를 고르면 판에 남는다(다른 숫자 = 바꿈), 판 큰 버튼은 고르기 전 흐림 · 고르면 다음 칸 · 마지막 칸이면 보냄,
 * "바꾸기"로 연 칸은 "확인"(다 골랐으면 판을 닫음). 큰 일에서 식량으로 바꾸면 마을 일 확인이 풀림(대신 고르지 않음), 첫 포커스(제목).
 */
async function flowCase(cdp: Cdp, port: number, w: number, h: number): Promise<string[]> {
  const bad: string[] = [];
  const at = `${w}x${h}`;
  type F = { screen: string | null; step: string | null; secs: Record<string, string>; pressed: number; pressedId: string | null; go: string | null; stageGo: string | null; stageGoOff: boolean | null; focus: string | null; unpicked: boolean };
  const get = () => cdp.eval<F>(FLOW);
  const key = async (k: string, repeat = false) => {
    if (repeat) await pressRepeat(cdp, k);
    else await press(cdp, k);
    await sleep(400);
  };
  const click = async (sel: string) => {
    await cdp.eval(`document.querySelector(${JSON.stringify(sel)})?.click(); true`);
    await sleep(400);
  };
  /** 고를 수 있는 카드 번호 (n번째, 0부터) */
  const pickable = (n: number) => cdp.eval<number>(`(() => { const all = [...document.querySelectorAll('[data-cards] [data-card]')]; const ok = all.map((c, i) => [c, i]).filter(([c]) => !c.hasAttribute('aria-disabled') && c.getAttribute('data-row') !== 'reindeer_big_hunt'); return ok.length ? ok[Math.min(${n}, ok.length - 1)][1] : -1; })()`);
  await setup(cdp, port, w, h, 'preset=year2_spring&seed=probe-a', true);
  let f = await get();
  if (f.screen !== 'command' || f.step) bad.push(`${at}: 처음 명령 화면이 아니거나 카드 판이 열려 있음 ${JSON.stringify(f)}`);
  // Enter 넷: 첫 번째는 다음 할 단계를 열고(제목에 포커스), 그다음은 판 큰 버튼(흐림)이라 아무것도 하지 않는다
  const first = f.go;
  for (let i = 0; i < 4; i++) await key('Enter');
  f = await get();
  if (f.screen !== 'command' || f.step !== first || f.focus !== 'title' || f.pressed || f.stageGoOff !== true) bad.push(`${at}: Enter 연타 뒤 ${JSON.stringify(f)}`);
  // 요약판 큰 버튼 셋 · 판 큰 버튼 셋 (흐림)
  for (let i = 0; i < 3; i++) await click('[data-go]');
  for (let i = 0; i < 3; i++) await click('[data-cards-go]');
  f = await get();
  if (f.screen !== 'command' || f.pressed) bad.push(`${at}: 고르기 전 큰 버튼으로 보내지거나 골라짐 ${JSON.stringify(f)}`);
  // 누르고 있는 숫자 키
  await key('1', true);
  f = await get();
  if (f.pressed) bad.push(`${at}: 누르고 있는 숫자 키로 골라짐`);
  // 칸마다: 숫자 하나 → 판에 남음 · 판 큰 버튼에 포커스, 다른 숫자 → 바뀜, 마지막 칸 전에는 Enter = 다음 칸(보내지 않음)
  for (let guard = 0; guard < 10; guard++) { // 여는 Enter 1 + 칸마다 숫자 · Enter 2 × 3 = 7
    f = await get();
    if (!f.step) break;
    const step = f.step;
    const a = await pickable(0);
    const b = await pickable(1);
    await key(String(a + 1));
    f = await get();
    if (f.step !== step || f.pressed !== 1 || f.focus !== 'stagego' || f.stageGoOff) bad.push(`${at}: ${step} 숫자로 고른 뒤 ${JSON.stringify(f)}`);
    if (b !== a) {
      const before = f.pressedId;
      await key(String(b + 1));
      f = await get();
      if (f.step !== step || f.pressed !== 1 || f.pressedId === before) bad.push(`${at}: ${step} 다른 숫자로 바꾸지 못함 ${JSON.stringify(f)}`);
    }
    if (f.stageGo === 'send') break;
    await click('[data-go]');
    if ((await get()).screen !== 'command') bad.push(`${at}: ${step}에서 요약판 큰 버튼으로 보내짐`);
    await key('Enter');
    f = await get();
    if (f.screen !== 'command' || f.step === step || f.focus !== 'title') bad.push(`${at}: ${step}에서 Enter 뒤 다음 칸이 아님 ${JSON.stringify(f)}`);
  }
  f = await get();
  if (f.stageGo !== 'send' || f.stageGoOff) bad.push(`${at}: 마지막 칸 판 큰 버튼이 보내기가 아님 ${JSON.stringify(f)}`);
  // 누르고 있는 Enter는 보내지 않는다
  await key('Enter', true);
  if ((await get()).screen !== 'command') bad.push(`${at}: 누르고 있는 Enter로 보내짐`);
  // "바꾸기": 식량 칸 줄을 누르면 판 큰 버튼은 "확인", 누르면(다 골랐으므로) 판이 닫히고 요약판 큰 버튼에 포커스
  await click('section[data-section=food] > button');
  f = await get();
  if (f.step !== 'food' || f.stageGo !== 'confirm' || f.focus !== 'stagego') bad.push(`${at}: 바꾸기로 연 식량 칸 ${JSON.stringify(f)}`);
  await key('Enter');
  f = await get();
  if (f.step || f.go !== 'send' || f.focus !== 'go' || f.screen !== 'command') bad.push(`${at}: 확인 뒤 판이 닫히고 큰 버튼에 포커스가 아님 ${JSON.stringify(f)}`);
  // 한 번 누르면 보낸다
  await key('Enter');
  await sleep(600);
  if ((await get()).screen === 'command') bad.push(`${at}: 다 고른 뒤 Enter로 보내지지 않음`);
  // 마지막 칸에서 판 큰 버튼으로 바로 보내기 (다음 판)
  await setup(cdp, port, w, h, 'preset=year2_spring&seed=probe-b', true);
  for (let guard = 0; guard < 10; guard++) { // 여는 Enter 1 + 칸마다 숫자 · Enter 2 × 3 = 7
    f = await get();
    if (f.screen !== 'command') break;
    if (!f.step) await key('Enter');
    else if (f.stageGoOff) await key(String((await pickable(0)) + 1));
    else await key('Enter');
  }
  await sleep(600);
  if ((await get()).screen === 'command') bad.push(`${at}: 판 큰 버튼(마지막 칸)으로 보내지지 않음`);
  // 큰 일에서 식량으로 (늦가을 시작, 대사냥): 마을 일 확인이 풀리고 까닭 줄, 마을 일 카드는 눌려 있지 않음
  await setup(cdp, port, w, h, 'preset=grey_river_autumn&seed=probe-a&cards=food', true);
  await click('[data-cards] [data-row=reindeer_big_hunt]');
  f = await get();
  if (f.secs['village'] !== 'skipped' || f.step !== 'food' || f.stageGo !== 'send') bad.push(`${at}: 큰 일을 고른 뒤 ${JSON.stringify(f)}`);
  const nonBig = await pickable(0);
  await cdp.eval(`document.querySelectorAll('[data-cards] [data-card]')[${nonBig}]?.click(); true`);
  await sleep(400);
  f = await get();
  if (f.secs['village'] !== 'todo' || !f.unpicked || f.stageGo !== 'village') bad.push(`${at}: 큰 일에서 식량으로 바꾼 뒤 마을 일 ${f.secs['village']} · 까닭 줄 ${f.unpicked} · 판 큰 버튼 ${f.stageGo}`);
  await key('Enter');
  f = await get();
  if (f.step !== 'village' || f.pressed) bad.push(`${at}: 마을 일이 저절로 골라졌거나 칸이 아님 ${JSON.stringify(f)}`);
  if (f.step === 'village' && f.focus !== 'title') bad.push(`${at}: 마을 일 칸 첫 포커스 ${f.focus}`);
  console.log(`  [흐름 ${at}] ${bad.filter((b) => b.startsWith(at)).length ? '문제 있음' : '통과'}`);
  return bad;
}


/** 페이지 안 관찰기: 지난 단계 노드 지워짐 · 글 바뀜, 띠 그림 겹 수, 새 단계 300ms 안에 보인 글 비율 */
const PAGE_PROBE = String.raw`(() => {
  const st = { removedPast: [], changedPast: 0, removedArticles: 0, maxStrips: 0, phases: [], measures: [] };
  window.__pst = st;
  const mo = new MutationObserver((recs) => {
    for (const r of recs) {
      const t = r.target.nodeType === 1 ? r.target : r.target.parentElement;
      if (!t || !t.closest) continue;
      const art = t.closest('article[data-phase]');
      if (r.type === 'childList') {
        for (const n of r.removedNodes) {
          // 진행 화면을 떠나며(결과 화면으로) 통째로 내려가는 것은 세지 않는다
          if (n.nodeType === 1 && (n.matches('article[data-phase]') || n.querySelector('article[data-phase]')) && document.querySelector('[data-screen=progress]')) st.removedArticles++;
        }
        if (art && !art.hasAttribute('data-live') && r.removedNodes.length) {
          for (const n of r.removedNodes) st.removedPast.push(art.dataset.phase + ':' + (n.nodeType === 3 ? 'text ' + (n.textContent || '').slice(0, 20) : n.nodeName));
        }
      } else if (r.type === 'characterData' && art && !art.hasAttribute('data-live') && r.oldValue !== r.target.nodeValue) st.changedPast++;
    }
  });
  mo.observe(document.body, { subtree: true, childList: true, characterData: true, characterDataOldValue: true });
  let now = null;
  let t0 = 0;
  let cur = null;
  const tick = () => {
    const pv = document.querySelector('[data-screen=progress]');
    if (pv) {
      st.maxStrips = Math.max(st.maxStrips, pv.querySelectorAll('[data-strip-layer]').length);
      const n = pv.querySelector('[data-mark=now]');
      const slot = n ? n.textContent : null;
      if (slot !== now) {
        now = slot;
        t0 = performance.now();
        cur = { slot, maxRatio: 0, samples: 0 };
        st.phases.push(cur);
      }
      if (cur && performance.now() - t0 <= 300) {
        const live = pv.querySelector('article[data-live]');
        const full = pv.querySelector('[data-fit=story] > .visually-hidden');
        const shown = live ? [...live.querySelectorAll('h2 [class*=headText], p')].map((e) => e.textContent || '').join(' ').length : 0;
        const total = full ? (full.textContent || '').length : 1;
        cur.maxRatio = Math.max(cur.maxRatio, total ? shown / total : 0);
        cur.samples++;
      } else if (cur) cur.window = true;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})()`;

/** 지금 화면 상태 (키보드로 무엇을 누를지 고르려고) */
const STATUS = String.raw`(() => {
  const dialog = !!document.querySelector('[role=dialog][aria-modal=true]');
  const screen = document.querySelector('[data-screen]')?.dataset.screen ?? null;
  const open = document.querySelector('section[data-section] > button[aria-expanded=true]')?.parentElement?.dataset.section ?? null;
  const btns = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim());
  const st = window.__pst;
  const cur = st && st.phases[st.phases.length - 1];
  const focus = (document.activeElement && document.activeElement.textContent || '').trim().slice(0, 20);
  return { dialog, screen, open, btns, windowDone: !!(cur && cur.window), focus };
})()`;

/** 카드 판 (S3-C-1-1): 열린 칸 · 그 칸 상태 · 고를 수 있는 첫 카드 */
const CARDS = String.raw`(() => {
  const st = document.querySelector('[data-cards]');
  if (!st) return { step: null, state: null, first: -1 };
  const step = st.dataset.cards;
  const sec = document.querySelector('section[data-section="' + step + '"]');
  const cards = [...st.querySelectorAll('[data-card]')];
  return { step, state: sec ? sec.dataset.stepState : null, first: cards.findIndex((c) => !c.hasAttribute('aria-disabled')) };
})()`;

interface RunResult {
  name: string;
  size: string;
  reached: string[];
  keys: number;
  phases: { slot: string; maxRatio: number; samples: number }[];
  removedPast: string[];
  changedPast: number;
  removedArticles: number;
  maxStrips: number;
  measures: Measure[];
  /** 흐름에서 찾은 문제 (S3-C-1-2 서막 등) */
  problems: string[];
  error?: string;
  /** --wait (S3-C-4): 화면마다 누른 키 · "결과 보기"가 나타난 뒤 정산판까지 ms · 사건 수 */
  wait?: { keysBy: Record<string, number>; toBoardMs?: number; events: number };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Measure = any;

const SETTINGS = { speed: 'normal', reduceMotion: false, fontScale: 1, stepByStep: true, autoDelay: 'normal' };

async function setup(cdp: Cdp, port: number, w: number, h: number, query: string, reduced: boolean, raw = false, settings: object = SETTINGS) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }] });
  await cdp.send('Page.navigate', { url: `http://localhost:${port}/` });
  await sleep(400);
  await cdp.eval(`localStorage.clear(); localStorage.setItem('sac.settings', ${JSON.stringify(JSON.stringify(settings))}); true`);
  await cdp.send('Page.navigate', { url: `http://localhost:${port}/?${raw ? '' : 'go=1&'}probe=1&${query}` });
  // 그림 · 글꼴이 들어올 때까지
  for (let i = 0; i < 100; i++) {
    await sleep(150);
    const ok = await cdp.eval<boolean>(`!!document.querySelector('[data-screen]') && !!window.__measure && document.fonts.status === 'loaded'`).catch(() => false);
    if (ok) break;
  }
  await sleep(300);
}

async function playCase(cdp: Cdp, port: number, c: Case, w: number, h: number, opts: { raw?: boolean; turns?: number; wait?: boolean } = {}): Promise<RunResult> {
  const res: RunResult = { name: c.name, size: `${w}x${h}`, reached: [], keys: 0, phases: [], removedPast: [], changedPast: 0, removedArticles: 0, maxStrips: 0, measures: [], problems: [] };
  const turns = opts.turns ?? 1;
  await setup(cdp, port, w, h, c.query, false, opts.raw, opts.wait ? { ...SETTINGS, stepByStep: false } : SETTINGS);
  await cdp.eval(PAGE_PROBE);
  const wait = opts.wait ? { keysBy: {} as Record<string, number>, events: 0, endAt: 0, toBoardMs: undefined as number | undefined } : undefined;
  let where = '';
  const key = async (k: string) => {
    res.keys++;
    if (wait) wait.keysBy[where] = (wait.keysBy[where] ?? 0) + 1;
    await press(cdp, k);
    await sleep(120);
  };
  let lastPhaseMeasured = -1;
  let tabs = 0;
  let dialogTries = 0;
  let boardDone = false;
  let turnsDone = 0;
  let commandMeasured = false;
  const seen = new Set<string>();
  const once = async (at: string) => {
    if (seen.has(at)) return;
    seen.add(at);
    await sleep(500); // 글꼴 · 움직임
    res.measures.push({ at, ...(await cdp.eval<Measure>('window.__measure()')) });
    if (shots) {
      mkdirSync(shots, { recursive: true });
      const shot = await cdp.send<{ data: string }>('Page.captureScreenshot', { format: 'png' });
      const file = join(shots, `${prefix}-${c.name}-${at.replace(/\s+/g, '-')}-${w}.png`);
      writeFileSync(file, Buffer.from(shot.data, 'base64'));
      console.log('찍음', file);
    }
  };
  const started = Date.now();
  try {
    while (Date.now() - started < 60_000 + turns * 90_000) {
      const s = await cdp.eval<{ dialog: boolean; screen: string | null; open: string | null; btns: string[]; windowDone: boolean; focus: string }>(STATUS);
      if (s.screen && res.reached[res.reached.length - 1] !== (s.dialog ? `${s.screen}+결정` : s.screen)) res.reached.push(s.dialog ? `${s.screen}+결정` : s.screen);
      where = s.dialog ? '사건' : s.screen === 'command' ? '명령' : s.screen === 'progress' ? '진행' : s.screen === 'result' ? '정산판' : (s.screen ?? '');
      // --wait: 정산판이 저절로 열린 시각
      if (wait && s.screen === 'result' && wait.endAt && wait.toBoardMs === undefined) wait.toBoardMs = Date.now() - wait.endAt;
      // 한 바퀴 (S3-B-g-2): 타이틀 · 서막 · 넘어가기
      if (s.screen === 'title') {
        await once('타이틀');
        await key('Enter');
        await sleep(500);
        continue;
      }
      if (s.screen === 'intro') {
        // S3-C-1-2: 시작 버튼 자리는 처음부터 있다(보이지 않음) — 끝은 data-intro-done으로 본다
        const done = await cdp.eval<{ done: boolean; lines: number; goShown: boolean; focusGo: boolean }>(
          `(() => { const g = document.querySelector('[data-intro-go]'); const b = g && g.querySelector('button'); return { done: !!document.querySelector('[data-intro-done]'), lines: document.querySelectorAll('[data-intro-line]').length, goShown: !!g && getComputedStyle(g).visibility !== 'hidden', focusGo: !!b && document.activeElement === b }; })()`,
        );
        if (!done.done) {
          await sleep(1200);
          await once('서막 글');
          await key('Enter'); // 건너뛰기
          await sleep(1200); // 버튼이 나타나는 움직임
          // 누르고 있는 Enter로는 시작하지 않는다
          await pressRepeat(cdp, 'Enter');
          await sleep(400);
          const after = await cdp.eval<{ screen: string | null }>(`({ screen: document.querySelector('[data-screen]')?.dataset.screen ?? null })`);
          if (after.screen !== 'intro') res.problems.push('서막: 누르고 있는 Enter로 시작됨');
          continue;
        }
        if (done.lines !== 4 || !done.goShown || !done.focusGo) res.problems.push(`서막 끝: 네 줄 ${done.lines} · 버튼 보임 ${done.goShown} · 버튼 포커스 ${done.focusGo}`);
        await once('서막 끝');
        await key('Enter'); // 첫 달을 시작한다 (처음 포커스)
        await sleep(500);
        continue;
      }
      if (s.screen === 'year') {
        await once(`넘어가기 ${turnsDone + 1}`);
        await key('Enter');
        await sleep(500);
        continue;
      }
      if (s.screen === 'result') {
        // 정산판 (S3-B-f-2): 한 번 재고(줄임 단계 · 넘침 · 큰 버튼), 큰 버튼(처음 포커스)에 Enter
        if (!boardDone) {
          boardDone = true;
          await sleep(500); // 줄임 단계 · 글꼴
          res.measures.push({ at: turns > 1 ? `정산판 ${turnsDone + 1}` : '정산판', ...(await cdp.eval<Measure>('window.__measure()')) });
          if (shots) {
            mkdirSync(shots, { recursive: true });
            const shot = await cdp.send<{ data: string }>('Page.captureScreenshot', { format: 'png' });
            const file = join(shots, `${prefix}-${c.name}-board-${w}.png`);
            writeFileSync(file, Buffer.from(shot.data, 'base64'));
            console.log('찍음', file);
          }
        }
        await key('Enter');
        await sleep(300);
        continue;
      }
      if (boardDone && s.screen === 'command' && !s.dialog) {
        res.reached.push('다음 턴');
        turnsDone++;
        if (turnsDone >= turns) {
          await once(`명령 ${turnsDone + 1}`);
          break;
        }
        boardDone = false;
        commandMeasured = false;
        continue;
      }
      if (s.dialog) {
        // 사건 화면 (EventView, S3-B-e-2): 한 번 재고, 잠기지 않은 첫 선택지의 번호 → Enter (키보드만)
        const ev = await cdp.eval<{ event: boolean; first: number; title: string }>(
          `(() => { const v = document.querySelector('[data-screen=event]'); const opts = v ? [...v.querySelectorAll('[data-option]')] : []; return { event: !!v, first: opts.findIndex((o) => !o.hasAttribute('aria-disabled')), title: v?.querySelector('h1')?.textContent ?? '' }; })()`,
        );
        if (ev.event && res.reached[res.reached.length - 1] !== `사건 ${ev.title}`) {
          res.reached.push(`사건 ${ev.title}`);
          if (wait) wait.events++;
          await sleep(400); // 줄임 단계 · 글꼴
          res.measures.push({ at: `사건 ${ev.title}`, ...(await cdp.eval<Measure>('window.__measure()')) });
          if (shots) {
            mkdirSync(shots, { recursive: true });
            const n = res.reached.filter((x) => x.startsWith('사건 ')).length;
            const shot = await cdp.send<{ data: string }>('Page.captureScreenshot', { format: 'png' });
            const file = join(shots, `${prefix}-${c.name}-${n}-${w}.png`);
            writeFileSync(file, Buffer.from(shot.data, 'base64'));
            console.log('찍음', file);
            if (zoom) {
              const box = await cdp.eval<{ x: number; y: number; width: number; height: number } | null>(
                `(() => { const o = [...document.querySelectorAll('[data-screen=event] [data-option]')]; if (!o.length) return null; const r = o.map((e) => e.getBoundingClientRect()); const x = Math.min(...r.map((b) => b.left)), y = Math.min(...r.map((b) => b.top)); return { x, y, width: Math.max(...r.map((b) => b.right)) - x, height: Math.max(...r.map((b) => b.bottom)) - y }; })()`,
              );
              if (box) {
                const z = await cdp.send<{ data: string }>('Page.captureScreenshot', { format: 'png', clip: { ...box, scale: 3 } });
                const zf = join(shots, `${prefix}-${c.name}-${n}-zoom-${w}.png`);
                writeFileSync(zf, Buffer.from(z.data, 'base64'));
                console.log('찍음', zf);
              }
            }
          }
        }
        await key(String(ev.first >= 0 ? ev.first + 1 : (dialogTries++ % 4) + 1));
        await key('Enter');
        await sleep(300);
        continue;
      }
      if (s.screen === 'command') {
        if (!commandMeasured && opts.turns) {
          commandMeasured = true;
          await once(`명령 ${turnsDone + 1}`);
        }
        if (s.btns.some((b) => b.startsWith('결정하기'))) {
          // 월초 사건: 키보드로 "결정하기"까지 옮겨 간다 (Tab)
          if (s.focus.startsWith('결정하기')) await key('Enter');
          else if (tabs++ < 60) await key('Tab');
          continue;
        }
        // 카드 판 (S3-C-1-1): 닫혀 있으면 Enter = 큰 버튼(다음 할 단계를 엶 / 다 골랐으면 보냄).
        // 열려 있으면 그 칸이 아직이면 고를 수 있는 첫 카드 번호(고르고 다음 칸으로), 이미 골랐으면 Enter(다음 칸)
        const cs = await cdp.eval<{ step: string | null; state: string | null; first: number }>(CARDS);
        if (cs.step) {
          await once(`카드 ${turnsDone + 1} ${cs.step}`);
          if (cs.state === 'todo' && cs.first >= 0) await key(String(cs.first + 1));
          else await key('Enter');
          await sleep(350);
          continue;
        }
        await key('Enter');
        await sleep(250);
        continue;
      }
      if (s.screen === 'progress' && wait) {
        // 키를 누르지 않고 기다린다. "결과 보기"가 나타나면 시각을 적고, 막대가 반쯤 찼을 때(900ms) 한 번 재고 찍는다
        if (!wait.endAt && (await cdp.eval<boolean>(`!!document.querySelector('[data-progress-result]')`))) {
          wait.endAt = Date.now();
          await sleep(900);
          const meter = await cdp.eval<string | null>(`(() => { const f = document.querySelector('[data-meter] > span'); return f ? f.style.transform : null; })()`);
          res.measures.push({ at: `진행 끝 막대 ${meter ?? '-'}`, ...(await cdp.eval<Measure>('window.__measure()')) });
          if (shots) {
            mkdirSync(shots, { recursive: true });
            const shot = await cdp.send<{ data: string }>('Page.captureScreenshot', { format: 'png' });
            const file = join(shots, `${prefix}-${c.name}-end-${w}.png`);
            writeFileSync(file, Buffer.from(shot.data, 'base64'));
            console.log('찍음', file);
          }
          continue;
        }
        await sleep(50);
        continue;
      }
      if (s.screen === 'progress') {
        const pst = await cdp.eval<{ phases: { slot: string }[] }>('window.__pst');
        const idx = pst.phases.length - 1;
        if (!s.windowDone) {
          await sleep(60);
          continue;
        }
        if (s.btns.includes('글 바로 보기') && !s.btns.includes('이어서 보기') && !s.btns.includes('결과 보기') && !s.btns.includes('결정하기')) {
          await key(' ');
          continue;
        }
        if (s.btns.includes('결정하기')) {
          await sleep(400); // 결정 창이 저절로 열린다 (decideOpen × 배율)
          continue;
        }
        if (idx !== lastPhaseMeasured) {
          lastPhaseMeasured = idx;
          await sleep(500); // 접힘 · 띠 그림 바뀜이 끝나게
          res.measures.push({ at: pst.phases[idx]?.slot, ...(await cdp.eval<Measure>('window.__measure()')) });
        }
        await key(' ');
        await sleep(150);
        continue;
      }
      await sleep(150);
    }
  } catch (e) {
    res.error = String(e);
  }
  const pst = await cdp.eval<Omit<RunResult, 'name' | 'size' | 'reached' | 'keys' | 'measures'>>('window.__pst').catch(() => undefined);
  if (pst) Object.assign(res, { phases: pst.phases, removedPast: pst.removedPast, changedPast: pst.changedPast, removedArticles: pst.removedArticles, maxStrips: pst.maxStrips });
  if (wait) res.wait = { keysBy: wait.keysBy, events: wait.events, ...(wait.toBoardMs !== undefined ? { toBoardMs: wait.toBoardMs } : {}) };
  return res;
}

async function fillCase(cdp: Cdp, port: number, c: Case): Promise<Measure> {
  await setup(cdp, port, 1366, 650, c.query, true);
  await sleep(600);
  return { name: c.name, ...(await cdp.eval<Measure>('window.__measure()')) };
}

function summary(m: Measure): string {
  const pr = m.progress ?? {};
  const lc = `한 줄 폭 ${pr.lineEm ?? '-'}em(${pr.lineW ?? ''})${pr.lineChars ? ` (실제 글자 띄어쓰기 포함 ${pr.lineChars.min}~${pr.lineChars.max} · 가운데 ${pr.lineChars.median}, ${pr.lineChars.lines}줄)` : ''}`;
  const base = `${m.at ?? ''} 스크롤 ${m.scroll.x}×${m.scroll.y} · 잘림 ${m.clipped.length} · 밖 ${m.outside.length} · 글자 ${m.minFont}px`;
  // 사건 화면 (S3-B-e-2): 아치 · 줄임 · 본문 넘침 · 버튼 보임
  if (m.tree) return `${base} · 나무 줄임 ${m.tree.fit} · 칸 ${m.tree.cellsShown}/${m.tree.cells} · 자세히 넘침 ${m.tree.detailOver} · 판 넘침 ${m.tree.boardOver} · 단추 ${m.tree.setShown ? '보임' : '안 보임'}`;
  if (m.board) return `${base} · 줄임 ${m.board.fit} · 있었던 일 넘침 ${m.board.happenedOver} · 장부 넘침 ${m.board.ledgerOver} · 사람 넘침 ${m.board.peopleOver} · 펼침 ${m.board.open.join('/') || '-'} · 큰 버튼 ${m.board.nextShown ? '보임' : '안 보임'}`;
  if (m.event) return `${base} · 무게 ${m.event.weight ?? '-'} · 아치 ${m.event.cast} · 줄임 ${m.event.fit} · 본문 ${m.event.bodyH}px 넘침 ${m.event.bodyOver}px · 버튼 ${m.event.optionsShown}/${m.event.options} · 확정 ${m.event.confirmShown ? '보임' : '안 보임'} · 한 줄 ${m.event.lineEm ?? '-'}em`;
  // 진행 화면이 아닌 곳 (타이틀 · 서막 · 명령 · 넘어가기, S3-B-g-2): 명령판 줄임 · 상황 글 줄 수만
  if (!m.progress) return `${base}${m.fit !== undefined ? ` · 명령판 줄임 ${m.fit}` : ''}${m.briefLines !== undefined ? ` · 상황 글 ${m.briefLines}줄` : ''}`;
  return `${base} · ${lc} · 숫자 ${pr.digits?.length ?? 0} · 띠 ${pr.strips} · 이야기 넘침 ${pr.storyOver}px`;
}

/**
 * 땅 위 정보창 (S3-C-2-2, 계획 §10 C-2 ⑤): Tab으로 땅 이름 · 부족 깃발 · 표식 · 무리 아이콘에 닿으면 정보창(#land-info)이 뜨고,
 * Esc로 닫히며(포커스는 그대로), 정보창이 화면 안 · 상단 띠 아래에 있다. 마우스를 깃발에 올려도 뜬다.
 * 명령 화면(봄 시작: 땅 이름 셋 · 깃발 · 표식 둘)과 진행 화면(1년차 2월 중순: 무리 아이콘).
 */
async function landCase(cdp: Cdp, port: number, w: number, h: number): Promise<string[]> {
  const bad: string[] = [];
  const at = `${w}x${h}`;
  const FOCUS = String.raw`(() => {
    const a = document.activeElement;
    if (!a || !a.dataset) return null;
    const kind = a.dataset.flag !== undefined ? 'flag' : a.dataset.mark !== undefined ? 'mark' : a.dataset.region !== undefined ? 'region' : a.dataset.party !== undefined ? 'party' : null;
    const info = document.getElementById('land-info');
    const r = info ? info.getBoundingClientRect() : null;
    return { kind, id: a.dataset.mark || a.dataset.region || a.dataset.flag || a.dataset.party || '', info: info ? info.textContent : null, box: r ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null, desc: a.getAttribute('aria-describedby') };
  })()`;
  const key = async (k: string) => {
    await press(cdp, k);
    await sleep(150);
  };
  type F = { kind: string | null; id: string; info: string | null; box: { l: number; t: number; r: number; b: number } | null; desc: string | null } | null;
  const walk = async (want: string[], label: string) => {
    const seen = new Map<string, string>();
    let escOk = false;
    for (let i = 0; i < 45; i++) {
      await key('Tab');
      const f = await cdp.eval<F>(FOCUS);
      if (!f?.kind) continue;
      if (!f.info) bad.push(`${at} ${label}: ${f.kind} ${f.id}에 포커스했는데 정보창이 없음`);
      else {
        if (f.desc !== 'land-info') bad.push(`${at} ${label}: ${f.kind} ${f.id} aria-describedby 없음`);
        if (f.box && (f.box.l < 0 || f.box.r > w || f.box.t < 54 || f.box.b > h)) bad.push(`${at} ${label}: ${f.kind} ${f.id} 정보창이 화면 밖 · 상단 띠 위 ${JSON.stringify(f.box)}`);
        if (!seen.has(f.kind)) {
          seen.set(f.kind, `${f.id}: ${f.info}`);
          if (shots) {
            mkdirSync(shots, { recursive: true });
            const shot = await cdp.send<{ data: string }>('Page.captureScreenshot', { format: 'png' });
            const file = join(shots, `${prefix}-${label === '명령' ? 'cmd' : 'prog'}-${f.kind}-${w}.png`);
            writeFileSync(file, Buffer.from(shot.data, 'base64'));
            console.log('찍음', file);
          }
        }
      }
      if (f.kind === 'mark' && !escOk) {
        await key('Escape');
        const g = await cdp.eval<F>(FOCUS);
        if (g?.info) bad.push(`${at} ${label}: Esc로 정보창이 안 닫힘`);
        if (g?.id !== f.id) bad.push(`${at} ${label}: Esc 뒤 포커스가 옮겨감`);
        escOk = true;
      }
    }
    for (const k of want) if (!seen.has(k)) bad.push(`${at} ${label}: Tab으로 ${k}에 닿지 못함`);
    for (const [k, v] of seen) console.log(`  [땅 ${at} ${label}] ${k} · ${v}`);
    if (want.includes('mark') && !escOk) bad.push(`${at} ${label}: Esc를 재지 못함`);
  };
  await setup(cdp, port, w, h, 'seed=a', true);
  await walk(['region', 'flag', 'mark'], '명령');
  // 마우스를 깃발에 올리면
  await cdp.eval(`document.activeElement && document.activeElement.blur(); true`);
  const fb = await cdp.eval<{ x: number; y: number } | null>(`(() => { const f = document.querySelector('[data-flag]'); if (!f) return null; const r = f.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 12 }; })()`);
  if (fb) {
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: fb.x, y: fb.y });
    await sleep(200);
    const info = await cdp.eval<string | null>(`document.getElementById('land-info')?.textContent ?? null`);
    if (!info) bad.push(`${at}: 깃발에 마우스를 올려도 정보창이 없음`);
    console.log(`  [땅 ${at} 마우스] 깃발 · ${info}`);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: h - 5 });
  } else bad.push(`${at}: 깃발이 없음`);
  await setup(cdp, port, w, h, 'preset=year1_feb&seed=probe-a&stage=mid', true);
  await walk(['flag', 'party'], '진행');
  // 안개 걷힘 (S3-C-2-3): 지난번 상황 화면에서 굴이 "모름"이었고 지금은 "가 봄" — 상황 화면이 나타난 뒤 500ms 쉬고 1.5초에 걸쳐 걷히고 빛 고리
  const COVER = `(() => { const g = document.querySelector('[data-fog] [filter="url(#land-fog-cover)"]') && [...document.querySelectorAll('[data-fog]')].find((x) => x.querySelector('circle')); if (!g) return null; const c = g.querySelector('g'); return { stage: g.dataset.fog, op: Number(getComputedStyle(c).opacity), ring: !!document.querySelector('[data-revealed=north_cave]') }; })()`;
  await setup(cdp, port, w, h, 'save=s3b-play-y5winter.json&at=4:plan&fogfrom=north_cave:unknown', false);
  const r0 = await cdp.eval<{ stage: string; op: number; ring: boolean } | null>(COVER);
  await sleep(2300);
  const r1 = await cdp.eval<{ stage: string; op: number; ring: boolean } | null>(COVER);
  console.log(`  [땅 ${at} 걷힘] 처음 ${JSON.stringify(r0)} · 2.3초 뒤 ${JSON.stringify(r1)}`);
  if (!r0 || !r1) bad.push(`${at}: 걷힘을 재지 못함`);
  else {
    if (!(r0.op > 0.2)) bad.push(`${at}: 상황 화면이 나타났을 때 굴이 이미 걷혀 있음 (${r0.op})`);
    if (r1.stage !== 'visited' || r1.op > 0.02) bad.push(`${at}: 2.3초 뒤에도 안 걷힘 ${JSON.stringify(r1)}`);
    if (!r1.ring && !r0.ring) bad.push(`${at}: 걷힌 자리 빛 고리 없음`);
  }
  return bad;
}

/** 발전 나무 탭 (S3-B-g-1): 키보드 · 링크 · 측정. 문제 글 목록을 돌려준다 */
async function treeCase(cdp: Cdp, port: number, w: number, h: number): Promise<string[]> {
  const bad: string[] = [];
  const at = `${w}x${h}`;
  const TREE = String.raw`(() => {
    const tr = document.querySelector('[data-screen=tree]');
    if (!tr) return null;
    const on = tr.querySelector('[data-cell][aria-pressed=true]');
    return { sel: on ? on.dataset.cell : null, focus: document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.cell || null : null, lane: on ? [...on.parentElement.children].indexOf(on) : -1 };
  })()`;
  const OPEN = `document.querySelector('section[data-section] > button[aria-expanded=true]')?.parentElement?.dataset.section ?? null`;
  const key = async (k: string) => {
    await press(cdp, k);
    await sleep(200);
  };
  // 연구 목표가 있는 봄 (명령판 연구 카드 · 정산판 연구 줄이 칸을 가리키게)
  await setup(cdp, port, w, h, 'preset=year2_spring&seed=probe-a&research=grain_meadow', true);
  const before = await cdp.eval<string | null>(OPEN);
  await key('t');
  const t0 = await cdp.eval<{ sel: string | null; focus: string | null; lane: number } | null>(TREE);
  if (!t0) return [`${at}: T로 나무가 열리지 않음`];
  if (!t0.sel || t0.focus !== t0.sel) bad.push(`${at}: 처음 초점 ${t0.focus} · 고른 칸 ${t0.sel}`);
  const m: Measure = await cdp.eval('window.__measure()');
  console.log(`  [나무 ${at}] 처음 칸 ${t0.sel} · ${summary({ ...m, at: '나무' })}`);
  if (!m.tree || m.tree.cellsShown < m.tree.cells || m.tree.detailOver || m.tree.boardOver || !m.tree.setShown || !m.tree.researchShown) bad.push(`${at}: 나무 측정 ${JSON.stringify(m.tree)}`);
  if (m.scroll.x || m.scroll.y || m.clipped.length || m.outside.length || m.minFont < 13) bad.push(`${at}: 스크롤 · 잘림 · 화면 밖 · 글자`);
  await key('ArrowRight');
  const t1 = await cdp.eval<{ sel: string | null; lane: number } | null>(TREE);
  if (!t1 || (t0.lane < 3 && t1.lane !== t0.lane + 1)) bad.push(`${at}: 오른쪽 방향키 ${t0.lane} 다음 ${t1?.lane}`);
  await key('ArrowDown');
  const t2 = await cdp.eval<{ sel: string | null } | null>(TREE);
  if (!t2 || t2.sel === t1?.sel) bad.push(`${at}: 아래 방향키로 칸이 안 바뀜`);
  // 열린 동안 아래 화면(명령판)의 숫자 키 · Enter가 먹지 않아야 한다
  await key('2');
  await key('Escape');
  if (await cdp.eval(TREE)) bad.push(`${at}: Esc로 안 닫힘`);
  const after = await cdp.eval<string | null>(OPEN);
  if (after !== before) bad.push(`${at}: 나무가 열린 동안 아래 명령판이 바뀜 (${before} 다음 ${after})`);
  // 명령판 연구 칸 "발전 나무에서 보기": 고른 연구 카드의 칸으로
  await cdp.eval(`document.querySelector('section[data-section=research] > button')?.click(); true`);
  await sleep(250);
  const want = await cdp.eval<string | null>(`document.querySelector('[data-research-card][aria-pressed=true]')?.dataset.researchCard ?? null`);
  const clicked = await cdp.eval<boolean>(`(() => { const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').trim() === '발전 나무에서 보기'); if (!b) return false; b.click(); return true; })()`);
  await sleep(250);
  const t3 = await cdp.eval<{ sel: string | null } | null>(TREE);
  if (!clicked) bad.push(`${at}: 명령판에 "발전 나무에서 보기"가 없음`);
  else if (!t3 || (want && want !== 'rest' && t3.sel !== want)) bad.push(`${at}: 명령판 링크 ${want} 대신 ${t3?.sel}`);
  if (t3) {
    await key('t');
    if (await cdp.eval(TREE)) bad.push(`${at}: T로 안 닫힘`);
  }
  // 정산판 연구 줄
  await setup(cdp, port, w, h, 'preset=year2_spring&seed=probe-a&research=grain_meadow&stage=result', true);
  const line = await cdp.eval<string>(`document.querySelector('[data-board-research]')?.textContent ?? ''`);
  await cdp.eval(`document.querySelector('[data-board-research]')?.click(); true`);
  await sleep(250);
  const t4 = await cdp.eval<{ sel: string | null } | null>(TREE);
  const name = t4?.sel ? await cdp.eval<string>(`document.querySelector('[data-cell=${t4.sel}] span[class*=cellName]')?.textContent ?? ''`) : '';
  if (!t4) bad.push(`${at}: 정산판 연구 줄로 나무가 안 열림`);
  else if (!name || !line.includes(name)) bad.push(`${at}: 정산판 연구 줄 "${line}"과 고른 칸 ${name} 다름`);
  console.log(`  [나무 ${at}] 방향키 ${t0.sel} 다음 ${t1?.sel} 다음 ${t2?.sel} · 명령판 링크 ${want} 열림 ${t3?.sel} · 정산판 "${line.slice(0, 30)}" 열림 ${t4?.sel}`);
  return bad;
}

async function main() {
  if (!CHROME) throw new Error('Chrome을 찾지 못했다');
  const port = 5198;
  const dport = 9333;
  const server = await createServer({ server: { port, strictPort: true }, logLevel: 'error' });
  await server.listen();
  const profile = mkdtempSync(join(tmpdir(), 'pprobe-'));
  const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${dport}`, `--user-data-dir=${profile}`, '--window-size=1920,1080', 'about:blank'], { stdio: 'ignore' });
  let cdp: Cdp | undefined;
  const t0 = Date.now();
  const bad: string[] = [];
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
    cdp = await Cdp.open(target.webSocketDebuggerUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    if (tour) {
      for (const c of TOUR.filter((x) => !only || x.name.includes(only))) {
        for (const [w, h] of sizes) {
          const r = await playCase(cdp, port, c, w, h, { turns: c.turns, ...(c.raw ? { raw: true } : {}) });
          console.log(`\n[${r.name} ${r.size}] 지나간 화면 ${r.reached.join(' > ')} · 키 ${r.keys}번${r.error ? ` · 오류 ${r.error}` : ''}`);
          console.log(`  지난 단계 노드 지워짐 ${r.removedPast.length} · 글 바뀜 ${r.changedPast} · 덩이 지워짐 ${r.removedArticles} · 띠 그림 겹 최대 ${r.maxStrips}`);
          for (const m of r.measures) console.log('  ', summary(m));
          const why: string[] = [];
          if (r.error) why.push(r.error);
          why.push(...r.problems);
          if (r.reached.filter((x) => x === '다음 턴').length < c.turns) why.push(`다음 턴 ${r.reached.filter((x) => x === '다음 턴').length}/${c.turns}`);
          if (c.raw && !(r.reached.includes('title') && r.reached.includes('intro'))) why.push('타이틀 · 서막을 지나지 않음');
          if (!c.raw && !r.reached.includes('year')) why.push('넘어가기 화면을 지나지 않음');
          if (r.removedPast.length || r.changedPast || r.removedArticles) why.push('지난 단계 노드 바뀜');
          for (const m of r.measures) {
            if (m.scroll.x || m.scroll.y) why.push(`${m.at} 페이지 스크롤`);
            if (m.clipped.length) why.push(`${m.at} 잘림 ${m.clipped.join(' / ')}`);
            if (m.outside.length) why.push(`${m.at} 화면 밖 ${m.outside.join(' / ')}`);
            if (m.minFont < 13) why.push(`${m.at} 글자 ${m.minFont}px`);
            if (m.board && (!m.board.nextShown || m.board.ledgerOver || m.board.peopleOver)) why.push(`${m.at} 정산판 ${JSON.stringify(m.board)}`);
            if (m.event && (m.event.optionsShown < m.event.options || !m.event.confirmShown)) why.push(`${m.at} 사건 버튼`);
          }
          if (why.length) bad.push(`${r.name} ${r.size}: ${why.join(' · ')}`);
        }
      }
    }
    if (treeOnly) {
      for (const [w, h] of sizes) bad.push(...(await treeCase(cdp, port, w, h)));
    }
    if (flowOnly) {
      for (const [w, h] of sizes) bad.push(...(await flowCase(cdp, port, w, h)));
    }
    if (landOnly) {
      for (const [w, h] of sizes) bad.push(...(await landCase(cdp, port, w, h)));
    }
    if (waitOnly) {
      // 사건 없는 보통 턴: 후보 시드를 첫 크기에서 차례로 보고, 사건이 없던 첫 시드를 세 크기 모두에
      let pick: Case | undefined;
      for (const c of WAIT_CASES) {
        const [w, h] = sizes[0]!;
        const r = await playCase(cdp, port, c, w, h, { wait: true });
        console.log(`  후보 ${c.name}: 사건 ${r.wait?.events ?? '-'}`);
        if (r.wait && r.wait.events === 0 && r.reached.includes('result')) {
          pick = c;
          break;
        }
      }
      if (!pick) bad.push('--wait: 사건 없는 턴을 찾지 못함');
      for (const [w, h] of pick ? sizes : []) {
        const r = await playCase(cdp, port, pick!, w, h, { wait: true });
        const k = r.wait!.keysBy;
        console.log(`\n[${r.name} ${r.size}] 지나간 화면 ${r.reached.join(' > ')} · 키 ${r.keys}번 (${Object.entries(k).map(([a, n]) => `${a} ${n}`).join(' · ')}) · "결과 보기" 뒤 정산판까지 ${r.wait!.toBoardMs ?? '-'}ms${r.error ? ` · 오류 ${r.error}` : ''}`);
        for (const m of r.measures) console.log('  ', summary(m));
        const why: string[] = [];
        if (!r.reached.includes('result')) why.push('정산판까지 못 감');
        else if (r.reached[r.reached.length - 1] !== '다음 턴') why.push('정산판에서 다음 턴으로 못 감');
        if (k['진행']) why.push(`진행 화면에서 키 ${k['진행']}번`);
        if ((k['정산판'] ?? 0) !== 1) why.push(`정산판 키 ${k['정산판'] ?? 0}번`);
        if (r.wait!.toBoardMs === undefined || r.wait!.toBoardMs < 1500 || r.wait!.toBoardMs > 2600) why.push(`정산판까지 ${r.wait!.toBoardMs}ms (기대 약 1800)`);
        for (const m of r.measures) {
          if (m.scroll.x || m.scroll.y) why.push(`${m.at} 페이지 스크롤`);
          if (m.clipped.length) why.push(`${m.at} 잘림 ${m.clipped.join(' / ')}`);
          if (m.outside.length) why.push(`${m.at} 화면 밖 ${m.outside.join(' / ')}`);
          if (m.minFont < 13) why.push(`${m.at} 글자 ${m.minFont}px`);
        }
        if (why.length) bad.push(`${r.name} ${r.size}: ${why.join(' · ')}`);
      }
    }
    for (const c of CASES.filter((x) => !treeOnly && !tour && !flowOnly && !landOnly && !waitOnly && (!only || x.name.includes(only)))) {
      for (const [w, h] of sizes) {
        const r = await playCase(cdp, port, c, w, h);
        const ratios = r.phases.map((p) => `${p.slot} ${p.maxRatio.toFixed(2)}`).join(' · ');
        console.log(`\n[${r.name} ${r.size}] 지나간 화면 ${r.reached.join(' > ')} · 키 ${r.keys}번${r.error ? ` · 오류 ${r.error}` : ''}`);
        console.log(`  300ms 안에 보인 글 비율: ${ratios} · 지난 단계 노드 지워짐 ${r.removedPast.length} · 글 바뀜 ${r.changedPast} · 덩이 지워짐 ${r.removedArticles} · 띠 그림 겹 최대 ${r.maxStrips}`);
        for (const m of r.measures) console.log('  ', summary(m));
        // 판정
        const why: string[] = [];
        if (!r.reached.includes('result')) why.push('정산판까지 못 감');
        else if (r.reached[r.reached.length - 1] !== '다음 턴') why.push('정산판에서 다음 턴으로 못 감');
        if (r.phases.some((p) => p.maxRatio >= 0.999)) why.push('300ms 안에 글이 통째로 보임');
        if (r.removedPast.length || r.changedPast || r.removedArticles) why.push('지난 단계 노드 바뀜');
        if (r.maxStrips > 2) why.push('띠 그림 3장 이상');
        for (const m of r.measures) {
          if (m.scroll.x || m.scroll.y) why.push(`${m.at} 페이지 스크롤`);
          if (m.clipped.length) why.push(`${m.at} 잘림 ${m.clipped.join(' / ')}`);
          if (m.outside.length) why.push(`${m.at} 화면 밖 ${m.outside.join(' / ')}`);
          if (m.minFont < 13) why.push(`${m.at} 글자 ${m.minFont}px`);
          if (m.progress?.digits?.length) why.push(`${m.at} 서술 속 숫자 ${m.progress.digits.join(' / ')}`);
          if (m.progress?.lineEm !== undefined && m.progress.lineEm < 32) why.push(`${m.at} 한 줄 폭 ${m.progress.lineEm}em`);
          if (m.event && (m.event.optionsShown < m.event.options || !m.event.confirmShown)) why.push(`${m.at} 버튼 ${m.event.optionsShown}/${m.event.options} · 확정 ${m.event.confirmShown}`);
          if (m.board) {
            if (!m.board.nextShown) why.push('정산판 큰 버튼 안 보임');
            if (m.board.ledgerOver || m.board.peopleOver) why.push(`정산판 넘침 장부 ${m.board.ledgerOver} · 사람 ${m.board.peopleOver}`);
            if (w >= 1536 && m.board.ledgerFit > 2) why.push(`정산판 장부 줄임 ${m.board.ledgerFit} (1536 · 1920은 2까지)`);
          }
        }
        if (why.length) bad.push(`${r.name} ${r.size}: ${why.join(' · ')}`);
      }
    }
    if (!treeOnly && !tour && !flowOnly && !landOnly && !waitOnly && (!only || only.startsWith('fill'))) {
      console.log('\n[300자 시험 글 · 1366×650 · 움직임 줄이기]');
      for (const c of FILL_CASES.filter((x) => !only || x.name.includes(only))) {
        const m = await fillCase(cdp, port, c);
        console.log(`  ${m.name}: ${summary(m)} · 안쪽 스크롤 ${m.scrollers.join(', ') || '없음'}`);
        if (m.progress?.storyParts) console.log(`    ${m.progress.storyParts.join(' | ')}`);
        if (m.progress?.storyOver > 0) bad.push(`${m.name}: 이야기 칸 넘침 ${m.progress.storyOver}px`);
        if (m.scroll.x || m.scroll.y || m.clipped.length || m.outside.length) bad.push(`${m.name}: 스크롤 · 잘림 · 화면 밖`);
      }
    }
  } finally {
    cdp?.close();
    chrome.kill();
    await server.close();
    await sleep(300);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  console.log(`\n걸린 시간 ${Math.round((Date.now() - t0) / 1000)}초`);
  console.log(bad.length ? `\n문제 ${bad.length}:\n${bad.map((x) => `  - ${x}`).join('\n')}` : '\n문제 없음');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
