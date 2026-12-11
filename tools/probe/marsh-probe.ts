// 늪가 판정 측정 (S2-e-3 1단계, docs/plan/s2-e.md §6.1.1 — 수치를 넣기 전에 보고하고 멈춤).
// 늪가 콘텐츠가 아직 없으므로, sim과 같은 판(sim-<i>)을 돌리며 턴이 끝날 때마다 상태를 복제해 다음 턴 시작까지만 넘겨 보고
// "marsh_demand가 열릴 수 있는 첫 턴"(늪가 못 만남 · 계절 턴 · 가을 · 겨울 · 게임 달 ≥ 19 · (넘침 또는 게임 달 ≥ 31))의 상태를 모은다.
// 실제 판은 바꾸지 않는다(복제본에만 nextMonth). 약탈(marsh_raid)은 요구 다음 턴 · 그다음 턴의 상태로 어림한다(요구의 피해는 반영하지 않음).
// 쓰는 법: npx tsx tools/probe/marsh-probe.ts <sure|random> [판 100] [턴 28] [시드 앞말 sim]
import { readFileSync, writeFileSync } from 'node:fs';
import { chapters } from '../../src/data/registry';
import { playGame } from '../lib/sim';
import { applyCommand, band, cohesionBand, monthDef, present, tierProbabilities, type GameState, type Tier } from '../../src/engine';
import { neighborPower } from '../../src/engine/world/neighbors';

const def = chapters['ch1']!.definition;
const pos = process.argv.slice(2).filter((x) => !x.startsWith('--'));
const strategy = (pos[0] ?? 'sure') as 'sure' | 'random';
const games = Number(pos[1] ?? 100);
const turns = Number(pos[2] ?? 28);
const prefix = pos[3] ?? 'sim';
const NB = def.balance.neighbors;

interface Snap {
  seed: string;
  month: number;
  overflow: boolean;
  adults: number;
  cohesion: number;
  band: string;
  watch: boolean;
  spear: boolean;
  fence: boolean;
  enemy: number;
}

const snapOf = (s: GameState, seed: string): Snap => ({
  seed,
  month: s.month,
  overflow: s.neighborVisit.overflow,
  adults: present(s).filter((p) => band(def, s, p) === 'adult' && p.ailments.length === 0).length,
  cohesion: s.cohesion,
  band: cohesionBand(def, s.cohesion),
  watch: s.flags['watch'] !== undefined,
  spear: s.tech['spear_thrower']?.status === 'done',
  fence: s.tech['cave_fortify']?.status === 'done' || s.tech['camp_fortify']?.status === 'done',
  enemy: neighborPower(def, s, 'marsh_folk'),
});

// --save=파일: 모은 상태를 적는다 / --from=파일: sim을 돌리지 않고 적어 둔 상태로 안만 다시 계산
const flag = (k: string) => process.argv.find((x) => x.startsWith(`--${k}=`))?.slice(k.length + 3);
let demand: Snap[] = [];
let raid1: Snap[] = [];
let raid2: Snap[] = [];
let ended = 0;
const t0 = Date.now();
const from = flag('from');
if (from) ({ demand, raid1, raid2, ended } = JSON.parse(readFileSync(from, 'utf8')) as { demand: Snap[]; raid1: Snap[]; raid2: Snap[]; ended: number });
for (let i = 0; i < (from ? 0 : games); i++) {
  const seed = `${prefix}-${i}`;
  let found = -1; // 요구 상태를 찾은 턴 (다음 턴 시작)
  playGame(def, seed, strategy, turns, undefined, undefined, (s) => {
    if (s.step !== 'settlement') return;
    const c = structuredClone(s);
    applyCommand(def, c, { type: 'nextMonth' });
    if (c.step === 'ended') return;
    if (found >= 0) {
      if (c.turn === found + 1) raid1.push(snapOf(c, seed));
      if (c.turn === found + 2) raid2.push(snapOf(c, seed));
      return;
    }
    if (c.work.turn.kind !== 'season') return;
    const season = monthDef(def, c).season;
    if (season !== 'autumn' && season !== 'winter') return;
    if (c.month < 19) return;
    if (!c.neighborVisit.overflow && c.month < NB.unmetByMonth['marsh_folk']!) return;
    found = c.turn;
    demand.push(snapOf(c, seed));
  });
  if (found < 0) ended++;
}
const save = flag('save');
if (save) writeFileSync(save, JSON.stringify({ demand, raid1, raid2, ended }));

// ── 판정 모형 ────────────────────────────────────────────
interface Model {
  name: string;
  /** 상대 힘: 범위(정수 고르게) — 범위를 바꾸는 안은 판의 시드 값 대신 이 범위 전체로 평균 */
  range?: [number, number];
  difficulty: number;
  /** 성인 한 사람의 몫 (지금 1) */
  adultsWeight?: number;
  cohesion: Record<string, number>;
  spear: number;
  fence: number;
  watch: number;
}
const BASE: Model = { name: '지금 (12~18 · 난이도 0 · 결속 단단함 +2 / 보통 · 흔들림 0 / 무너짐 −3)', difficulty: 0, cohesion: { firm: 2, normal: 0, shaky: 0, broken: -3 }, spear: 4, fence: 6, watch: 2 };

type Opt = 'confront' | 'spear' | 'fence';
const basePower = (x: Snap, m: Model) => x.adults * (m.adultsWeight ?? 1) + (m.cohesion[x.band] ?? 0) + (x.watch ? m.watch : 0);
const powerOf = (x: Snap, m: Model, o: Opt) => basePower(x, m) + (o === 'spear' ? m.spear : o === 'fence' ? m.fence : 0);

/** 상태 하나의 등급 확률 (닫힌 식) — 상대 힘은 판의 시드 값, 범위를 준 안은 그 범위 고르게 */
function probs(x: Snap, m: Model, o: Opt): Record<Tier, number> {
  const enemies = m.range ? Array.from({ length: m.range[1] - m.range[0] + 1 }, (_, k) => m.range![0] + k) : [x.enemy];
  const acc: Record<Tier, number> = { triumph: 0, success: 0, costly: 0, failure: 0, disaster: 0 };
  for (const e of enemies) {
    const p = tierProbabilities(powerOf(x, m, o) - e - m.difficulty, def.balance.tier);
    for (const t of Object.keys(acc) as Tier[]) acc[t] += p[t] / enemies.length;
  }
  return acc;
}
function avg(xs: Snap[], m: Model, o: Opt): Record<Tier, number> {
  const acc: Record<Tier, number> = { triumph: 0, success: 0, costly: 0, failure: 0, disaster: 0 };
  for (const x of xs) {
    const p = probs(x, m, o);
    for (const t of Object.keys(acc) as Tier[]) acc[t] += p[t] / xs.length;
  }
  return acc;
}

const pc = (v: number) => `${(v * 100).toFixed(0)}%`;
const qs = (vs: number[]) => {
  if (!vs.length) return '-';
  const s = [...vs].sort((a, b) => a - b);
  const q = (p: number) => s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))]!;
  return `${Math.round(q(0.1))} · ${Math.round(q(0.5))} · ${Math.round(q(0.9))}`;
};
function monthLabel(m: number): string {
  const y = Math.floor((m - 1) / 12) + 1;
  return `${y}년차 ${['봄', '여름', '가을', '겨울'][Math.floor(((m - 1) % 12) / 3)]}`;
}
const count = <T extends string | number>(xs: T[]) => xs.reduce<Record<string, number>>((a, k) => ((a[String(k)] = (a[String(k)] ?? 0) + 1), a), {});

function row(label: string, xs: Snap[], m: Model, o: Opt) {
  const p = avg(xs, m, o);
  return `| ${label} | ${xs.length} | ${pc(p.triumph)} | ${pc(p.success)} | ${pc(p.costly)} | ${pc(p.failure)} | ${pc(p.disaster)} | **${pc(p.triumph + p.success)}** | ${pc(p.triumph + p.success + p.costly)} |`;
}

console.log(`# 늪가 판정 측정 · ${strategy} · ${games}판 · ${turns}턴 · 시드 ${prefix} · ${((Date.now() - t0) / 1000).toFixed(1)}초`);
console.log(`요구가 열릴 수 있는 판 ${demand.length} / ${games} (못 연 판 ${ended})`);
const ov = demand.filter((x) => x.overflow);
const nov = demand.filter((x) => !x.overflow);
console.log(`넘침으로 ${ov.length} · 넘침 없이(게임 달 ≥ 31) ${nov.length}`);
console.log('열린 때:', count(demand.map((x) => monthLabel(x.month))));
for (const [label, xs] of [['전체', demand], ['넘침', ov], ['넘침 없음', nov], ['약탈 어림 +1턴', raid1], ['약탈 어림 +2턴', raid2]] as const) {
  if (!xs.length) continue;
  console.log(`\n## ${label} (${xs.length})`);
  console.log(`일할 수 있는 성인 p10 · p50 · p90: ${qs(xs.map((x) => x.adults))}`);
  console.log(`결속 p10 · p50 · p90: ${qs(xs.map((x) => x.cohesion))} · 구간 ${JSON.stringify(count(xs.map((x) => x.band)))}`);
  console.log(`기본 힘(성인 + 결속 보정 + 망보기) p10 · p50 · p90: ${qs(xs.map((x) => basePower(x, BASE)))}`);
  console.log(`투창기 있음 ${pc(xs.filter((x) => x.spear).length / xs.length)} · 울타리(굴 · 야영지 다지기) 있음 ${pc(xs.filter((x) => x.fence).length / xs.length)} · 망보기 깃발 ${xs.filter((x) => x.watch).length}`);
  console.log(`상대 숨은 힘 p10 · p50 · p90: ${qs(xs.map((x) => x.enemy))} · ${JSON.stringify(count(xs.map((x) => x.enemy)))}`);
  console.log(`차(기본 힘 − 상대) p10 · p50 · p90: ${qs(xs.map((x) => basePower(x, BASE) - x.enemy))}`);
}

// ── 범위 후보 (2026-12-11 사용자 결정: 안 A 구조 — 성인 몫 0.5 · 결속 단단함 +2 / 보통 0 / 흔들림 0 / 무너짐 −1,
//    겁주기 +2 · 울타리 +3. 목표: 맞선다 복종(대가 있는 성공 이상) 55~65% · 큰 실패 12~18% (sure 전체),
//    넘침 · 넘침 없음은 전체에서 ±10%p 안. 겁주기 복종 75~85%) ─────
const A_COH = { firm: 2, normal: 0, shaky: 0, broken: -1 };
const A: Model = { ...BASE, name: '', adultsWeight: 0.5, cohesion: A_COH, spear: 2, fence: 3 };
const ranges: [number, number][] = [[7, 9], [8, 9], [8, 10], [8, 11], [9, 10], [9, 11], [9, 12], [10, 11], [10, 12], [11, 13]];
const cands: Model[] = [{ ...BASE, name: '지금 (성인 몫 1 · 12~18 · 무너짐 −3 · 겁주기 +4 · 울타리 +6)' }, ...ranges.map((r) => ({ ...A, name: `안 A · 상대 ${r.join('~')}`, range: r }))];
const win = (xs: Snap[], m: Model, o: Opt) => {
  const p = avg(xs, m, o);
  return { win: p.triumph + p.success + p.costly, dis: p.disaster, sp: p.triumph + p.success };
};
const cell = (xs: Snap[], m: Model, o: Opt) => {
  if (!xs.length) return '-';
  const w = win(xs, m, o);
  return `${pc(w.win)} / ${pc(w.dis)}`;
};
console.log('\n## 범위 후보 (칸: 복종 = 대가 있는 성공 이상 / 큰 실패. 울타리는 물러남 = 대가 있는 성공 이상)');
console.log('| 안 | 맞선다 sure 전체 | 넘침 | 넘침 없음 | 겁주기 | 울타리 | 복수 +1턴 | 복수 +2턴 | 목표 |');
console.log('|---|---|---|---|---|---|---|---|---|');
const fit: Model[] = [];
for (const m of cands) {
  const all = win(demand, m, 'confront');
  const o = win(ov, m, 'confront');
  const n = win(nov, m, 'confront');
  const ok = all.win >= 0.55 && all.win <= 0.65 && all.dis >= 0.12 && all.dis <= 0.18 && Math.abs(o.win - all.win) <= 0.1 && Math.abs(n.win - all.win) <= 0.1;
  if (ok && m !== cands[0]) fit.push(m);
  console.log(`| ${m.name} | ${cell(demand, m, 'confront')} | ${cell(ov, m, 'confront')} | ${cell(nov, m, 'confront')} | ${cell(demand, m, 'spear')} | ${cell(demand, m, 'fence')} | ${cell(raid1, m, 'confront')} | ${cell(raid2, m, 'confront')} | ${ok ? '듦' : ''} |`);
}
for (const m of fit) {
  console.log(`\n### ${m.name}`);
  console.log(`기본 힘 p10 · p50 · p90: ${qs(demand.map((x) => basePower(x, m)))}`);
  console.log('| 선택지 · 상태 | 상태 수 | 큰 성공 | 성공 | 대가 있는 성공 | 실패 | 큰 실패 | 성공 이상 | 대가 있는 성공 이상 |');
  console.log('|---|---|---|---|---|---|---|---|---|');
  console.log(row('맞선다 · 전체', demand, m, 'confront'));
  console.log(row('맞선다 · 넘침', ov, m, 'confront'));
  console.log(row('맞선다 · 넘침 없음', nov, m, 'confront'));
  for (const v of [2, 3]) console.log(row(`멀리서 겁주기 (+${v})`, demand, { ...m, spear: v }, 'spear'));
  for (const v of [2, 3]) console.log(row(`울타리 안 (+${v})`, demand, { ...m, fence: v }, 'fence'));
  console.log(row('복수한다 (약탈 +1턴)', raid1, m, 'confront'));
  console.log(row('복수한다 (약탈 +2턴)', raid2, m, 'confront'));
}
