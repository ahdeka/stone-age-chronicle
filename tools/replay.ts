// npm run replay -- <세이브 파일> [--games 100] [--strategy sure] [--seed sim]
// 플레이 세이브(설정의 내보내기 파일 또는 localStorage 'sac.save' 원본 — 둘 다 serialize 모양)를 명령 기록으로 다시 만들고,
// 턴 끝(정산)마다 식량 · 장작 · 결속 · 인구 · 사망 · 고른 것을 표로 찍는다. 같은 턴 수만큼 돈 시뮬레이터 판(기본 sure 100판)의
// p50을 옆에 둔다 (S1-e, ⚑ 2차 분석). 다시 만든 판이 세이브와 다르면 처음 다른 필드를 알린다.

import { readFileSync } from 'node:fs';
import { chapters } from '../src/data/registry';
import {
  applyCommand,
  calendarDate,
  createGame,
  deserialize,
  foodDays,
  population,
  replayCommands,
  totalKg,
  type ChapterDefinition,
  type GameState,
} from '../src/engine';
import { playGame, type StrategyName } from './lib/sim';

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : fallback;
}

const file = process.argv.slice(2).find((a, i, xs) => !a.startsWith('--') && !(xs[i - 1] ?? '').startsWith('--'));
if (!file) {
  console.error('사용법: npm run replay -- <세이브 파일> [--games 100] [--strategy sure]');
  process.exit(1);
}

let raw = readFileSync(file, 'utf8');
// localStorage에서 꺼낸 값이 문자열로 한 번 더 감싸여 있으면 벗긴다
if (raw.trimStart().startsWith('"')) raw = JSON.parse(raw) as string;
const loaded = deserialize(raw, (id) => chapters[id]?.definition);
if (!loaded.ok) {
  console.error('불러오기 실패:', loaded.error);
  process.exit(1);
}
const saved = loaded.state;
const def = chapters[saved.chapterId]!.definition;

interface Row {
  turn: number;
  label: string;
  picks: string;
  events: string;
  foodKg: number;
  foodDays: number;
  firewood: number;
  cohesion: number;
  pop: number;
  deaths: number;
  cells: number;
  target: string;
}

const SEASON_KO: Record<string, string> = { spring: '봄', summer: '여름', autumn: '가을', winter: '겨울' };
function rowOf(d: ChapterDefinition, s: GameState): Row {
  const h = s.history[s.history.length - 1]!;
  const date = calendarDate(d, s, h.firstMonth);
  const label = h.kind === 'month' ? `${date.year}년 ${date.number}월` : `${date.year}년 ${SEASON_KO[date.season] ?? date.season}`;
  return {
    turn: s.turn,
    label,
    picks: h.policyIds.join(' + '),
    events: s.work.events.join(' '),
    foodKg: totalKg(s.stores.food),
    foodDays: foodDays(d, s),
    firewood: s.stores.firewood,
    cohesion: s.cohesion,
    pop: population(s),
    deaths: s.work.deaths.length,
    cells: Object.values(s.tech).filter((c) => c.status === 'done').length,
    target: s.research.target ?? '-',
  };
}

// 1) 세이브 다시 만들기: nextMonth 명령 앞(= 정산 단계)마다 한 줄
const rows: Row[] = [];
const options: string[][] = [];
{
  if (!saved.commands.complete) {
    console.error('명령 기록이 처음부터 빠짐없지 않다 (세이브 v9 전) — 다시 만들 수 없다');
    process.exit(1);
  }
  const s = createGame(def, { seed: saved.seed, presetId: saved.presetId, tribeName: saved.tribeName });
  let opts: string[] = [];
  let broken = false;
  for (const [i, cmd] of saved.commands.list.entries()) {
    if (cmd.type === 'chooseOption') opts.push(cmd.optionId);
    if (cmd.type === 'nextMonth' && s.step === 'settlement') {
      rows.push(rowOf(def, s));
      options.push(opts);
      opts = [];
    }
    const err = applyCommand(def, s, cmd);
    if (err) {
      // 세이브를 만든 코드와 지금 코드가 다르면 후보 · 사건이 갈려 명령이 거부될 수 있다: 거기까지만 찍는다
      console.log(`※ 명령 ${i}(${cmd.type})이 거부됐다: ${err} — 턴 ${s.turn}에서 멈춘다 (세이브를 만든 코드와 지금 코드가 다르다)`);
      broken = true;
      break;
    }
  }
  if (!broken && (s.step === 'settlement' || s.step === 'ended')) {
    rows.push(rowOf(def, s));
    options.push(opts);
  }
  const again = replayCommands(def, saved);
  const same = again.ok && JSON.stringify(again.state) === JSON.stringify(saved);
  if (!same) {
    const diff = again.ok ? Object.keys(saved).find((k) => JSON.stringify((saved as never)[k]) !== JSON.stringify((again.state as never)[k])) : 'replay error';
    console.log(`※ 다시 만든 판이 세이브와 다르다 (처음 다른 필드: ${diff}) — 세이브를 만든 코드와 지금 코드가 다르면 생긴다`);
  } else console.log('다시 만든 판 = 세이브 (같음)');
}

// 2) 같은 턴 수만큼 시뮬레이터 판
const games = Number(arg('games', '100'));
const strategy = arg('strategy', 'sure') as StrategyName;
const seedPrefix = arg('seed', 'sim');
const turns = Math.max(rows.length, saved.turn);
const byTurn: Row[][] = Array.from({ length: turns }, () => []);
for (let i = 0; i < games; i++) {
  playGame(def, `${seedPrefix}-${i}`, strategy, turns, saved.presetId, undefined, (s) => {
    if (s.turn >= 1 && s.turn <= turns) byTurn[s.turn - 1]!.push(rowOf(def, s));
  });
}
const p50 = (xs: number[]) => (xs.length ? xs.slice().sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)]! : NaN);

const n0 = (x: number) => (Number.isFinite(x) ? String(Math.round(x)) : '-');
console.log(`\n${file} · 시드 ${saved.seed} · 프리셋 ${saved.presetId} · ${turns}턴 / ${strategy} ${games}판 p50 (턴 끝, 정산 단계)`);
console.log('| 턴 | 때 | 식량 kg (일치) | sure | 장작 kg | sure | 결속 | sure | 인구 | sure | 사망 | 칸 | 연구 | 고른 것 | 사건 선택 |');
console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const [i, r] of rows.entries()) {
  const sim = byTurn[i] ?? [];
  const sp = (f: (x: Row) => number) => p50(sim.map(f));
  console.log(
    `| ${r.turn} | ${r.label} | ${n0(r.foodKg)} (${r.foodDays.toFixed(1)}) | ${n0(sp((x) => x.foodKg))} (${sp((x) => x.foodDays).toFixed(1)}) | ${n0(r.firewood)} | ${n0(sp((x) => x.firewood))} | ${n0(r.cohesion)} | ${n0(sp((x) => x.cohesion))} | ${r.pop} | ${n0(sp((x) => x.pop))} | ${r.deaths || ''} | ${r.cells} | ${r.target} | ${r.picks} | ${[r.events, options[i]!.join(',')].filter(Boolean).join(' → ')} |`,
  );
}
