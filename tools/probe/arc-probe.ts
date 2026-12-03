// 줄기 열림 측정 (S2-d 계획안, docs/plan/s2-d.md §0 · §1): 지금 관계 판정으로 줄기 열림 조건(믿음 · 등 돌림에 두 판정 머묾)이 닿는 판 비율.
// 엔진을 바꾸지 않고 sim 콜백(playGame onTurnEnd)으로만 잰다. 판 시드는 arc-<i>.
// 쓰는 법: npx tsx tools/probe/arc-probe.ts <sure|random> [판 수 100] [턴 수 28] ['[아샤 좋아함에서 뺄 BondRef JSON 배열]']
//   예: npx tsx tools/probe/arc-probe.ts sure 100 28 '[{"branch":"seed"}]'
// "미리 알림 두 번" 죽음 예상치(§2)는 이 스크립트에 더해 engine/effects/apply.ts killPerson에 임시 globalThis 스위치를 넣고 쟀다(풀리는 조건 없음 = 위쪽 한계). 그 스위치는 저장소에 없다.
import { chapters } from '../../src/data/registry';
import { playGame } from '../lib/sim';
import type { GameState } from '../../src/engine';

const base = chapters['ch1']!.definition;
const drop = process.argv[5];
const def = structuredClone(base);
if (drop) { const list = (JSON.parse(drop) as unknown[]).map((x) => JSON.stringify(x)); const seat = def.seats.find((x) => x.id === 'seed')!; const before = seat.likes!.length; seat.likes = seat.likes!.filter((l) => !list.includes(JSON.stringify(l))); if (seat.likes.length !== before - list.length) throw new Error('drop ' + drop); }
const strategy = (process.argv[2] ?? 'sure') as 'sure' | 'random';
const games = Number(process.argv[3] ?? 100);
const turns = Number(process.argv[4] ?? 28);
const seats = def.seats.map((s) => s.id);
type K = 'trust' | 'turned' | 'hurt';
const opened: Record<string, Record<K, { y1: number; s1: number; s2: number; firstTurn: number[] }>> = {};
for (const s of seats) opened[s] = { trust: { y1: 0, s1: 0, s2: 0, firstTurn: [] }, turned: { y1: 0, s1: 0, s2: 0, firstTurn: [] }, hurt: { y1: 0, s1: 0, s2: 0, firstTurn: [] } };
const perGame: number[] = [];
const warn2: number[] = [];
let warnGames = 0;
const advisorDeaths: Record<string, number> = {};
let ashaSeed = 0; let ashaSeedY2 = 0; const ashaSeedTurn: number[] = [];
for (let g = 0; g < games; g++) {
  const seen = new Set<string>();
  let got = false; let gotY2 = false;
  let maxWarn = 0;
  let prevAdvisors = new Map<string, string>();
  playGame(def, `arc-${g}`, strategy, turns, undefined, undefined, (s: GameState) => {
    for (const seat of seats) {
      const b = s.bonds[seat];
      if (!b) continue;
      if (seat === 'elder') maxWarn = Math.max(maxWarn, b.warnings);
      for (const k of ['trust', 'turned', 'hurt'] as K[]) {
        if (k === 'hurt' ? b.level !== 'hurt' && b.level !== 'turned' : b.level !== k) continue;
        const o = opened[seat]![k];
        // 1년차 (달 턴): 1단계까지 — 머묾 1 이상을 "1년차에 1단계"로 본다
        if (s.work.turn.kind === 'month' && b.stayed >= 1 && !seen.has(`${seat}.${k}.y1`)) { seen.add(`${seat}.${k}.y1`); o.y1++; }
        if (b.stayed >= 1 && !seen.has(`${seat}.${k}.1`)) { seen.add(`${seat}.${k}.1`); o.s1++; }
        if (b.stayed >= 2 && !seen.has(`${seat}.${k}.2`)) { seen.add(`${seat}.${k}.2`); o.s2++; o.firstTurn.push(s.turn); }
      }
    }
    const ab = s.bonds['seed'];
    const tgt = s.research.target && s.research.target !== 'rest' ? def.tech.cells.find((c) => c.id === s.research.target)?.branch : undefined;
    if (!got && ab?.level === 'trust' && ab.stayed >= 2 && tgt === 'seed') { got = true; ashaSeedTurn.push(s.turn); }
    if (!gotY2 && ab?.level === 'trust' && ab.stayed >= 2 && s.work.turn.kind === 'season' && (s.tech['grain_meadow']?.status === 'done' || s.tech['grinding_stone']?.status === 'done') && tgt === 'seed') gotY2 = true;
    const now = new Map<string, string>();
    for (const p of Object.values(s.people)) if (p.alive && p.advisor) now.set(p.advisor.seat, p.id);
    for (const [seat, id] of prevAdvisors) if (!s.people[id]!.alive) { const c = s.people[id]!.cause ?? '?'; advisorDeaths[c] = (advisorDeaths[c] ?? 0) + 1; void seat; }
    prevAdvisors = now;
  });
  if (got) ashaSeed++; if (gotY2) ashaSeedY2++;
  perGame.push([...seen].filter((x) => x.endsWith('.2') && !x.includes('.hurt.')).length);
  warn2.push(maxWarn);
  if (maxWarn >= 2) warnGames++;
}
const pct = (n: number) => `${Math.round((n / games) * 100)}%`;
const p50 = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : '-');
console.log(`${strategy} ${games}판 ${turns}턴`);
console.log('drop', drop ?? '-');
for (const s of seats) for (const k of ['trust', 'turned', 'hurt'] as K[]) {
  const o = opened[s]![k];
  console.log(`${s.padEnd(12)} ${k.padEnd(7)} 1년차 1단계 ${pct(o.y1).padStart(4)} · 머묾1 ${pct(o.s1).padStart(4)} · 머묾2(열림) ${pct(o.s2).padStart(4)} · 첫 열림 턴 p50 ${p50(o.firstTurn)}`);
}
console.log(`한 판 관계 줄기 수(머묾2) p50 ${p50(perGame)} · 분포 ${JSON.stringify(perGame.reduce((m, x) => ((m[x] = (m[x] ?? 0) + 1), m), {} as Record<number, number>))}`);
console.log(`아샤 믿음 2판정 + 씨앗 갈래 연구 중: ${pct(ashaSeed)} (첫 턴 p50 ${p50(ashaSeedTurn)}) · 계절 턴 + 갈돌 켜짐 + 씨앗 연구 중: ${pct(ashaSeedY2)}`);
console.log(`케른 경고 셈 2 이상 판 ${pct(warnGames)} · 최대 경고 p50 ${p50(warn2)}`);
console.log(`조언자 죽음 (까닭별, 100판 합): ${JSON.stringify(advisorDeaths)}`);
