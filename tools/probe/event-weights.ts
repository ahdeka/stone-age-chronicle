// 사건 무게 분포 (S3-C-3, docs/plan/s3-c.md §6.2): sim 판마다 열린 사건을 UI 무게 표(src/ui/b/eventWeight.ts)로 세어
// 판당 큰 위기 · 갈림길 · 작은 일 횟수의 p50 · p90을 찍는다. 엔진 무변경 — sim의 판 기록(rec.events)만 읽는다.
// 목표: 판당 큰 위기 p50 1~3 · p90 ≤ 5.
// 실행: npx tsx tools/probe/event-weights.ts [--games 100] [--turns 28] [--seed sim] [--preset id]
import { chapters, DEFAULT_CHAPTER } from '../../src/data/registry';
import { EVENT_WEIGHT, type EventWeight } from '../../src/ui/b/eventWeight';
import { playGame, type StrategyName } from '../lib/sim';

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : fallback;
}

const games = Number(arg('games', '100'));
const turns = Number(arg('turns', '28'));
const seedPrefix = arg('seed', 'sim');
const presetId = arg('preset', '') || undefined;
const def = chapters[DEFAULT_CHAPTER]!.definition;
const WEIGHTS: EventWeight[] = ['crisis', 'fork', 'small'];
const NAME: Record<EventWeight, string> = { crisis: '큰 위기', fork: '갈림길', small: '작은 일' };

const pct = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((s.length - 1) * p))] ?? 0;
};

for (const strategy of ['sure', 'random'] as StrategyName[]) {
  const t0 = Date.now();
  const per: Record<EventWeight, number[]> = { crisis: [], fork: [], small: [] };
  const byEvent: Record<string, number> = {};
  const turnsPlayed: number[] = [];
  for (let i = 0; i < games; i++) {
    const rec = playGame(def, `${seedPrefix}-${i}`, strategy, turns, presetId);
    const n: Record<EventWeight, number> = { crisis: 0, fork: 0, small: 0 };
    for (const [id, c] of Object.entries(rec.events)) {
      const w = EVENT_WEIGHT[id];
      if (!w) throw new Error(`무게 표에 없는 사건: ${id}`);
      n[w] += c;
      byEvent[id] = (byEvent[id] ?? 0) + c;
    }
    for (const w of WEIGHTS) per[w].push(n[w]);
    turnsPlayed.push(rec.turns);
  }
  console.log(`\n${strategy} · ${games}판 · ${turns}턴 (진행 턴 p50 ${pct(turnsPlayed, 0.5)}) · ${((Date.now() - t0) / 1000).toFixed(1)}초`);
  for (const w of WEIGHTS) {
    const xs = per[w];
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    console.log(`  ${NAME[w].padEnd(5)} 판당 p10 ${pct(xs, 0.1)} · p50 ${pct(xs, 0.5)} · p90 ${pct(xs, 0.9)} · 최대 ${Math.max(...xs)} · 평균 ${mean.toFixed(2)} · 0번인 판 ${xs.filter((x) => x === 0).length}`);
  }
  const crisis = per.crisis;
  const ok = pct(crisis, 0.5) >= 1 && pct(crisis, 0.5) <= 3 && pct(crisis, 0.9) <= 5;
  console.log(`  목표(큰 위기 p50 1~3 · p90 ≤ 5): ${ok ? '맞음' : '넘음'}`);
  const top = Object.entries(byEvent).sort((a, b) => b[1] - a[1]);
  for (const w of WEIGHTS) {
    const line = top.filter(([id]) => EVENT_WEIGHT[id] === w).map(([id, c]) => `${id} ${(c / games).toFixed(2)}`).join(' · ');
    console.log(`  ${NAME[w]} 사건별 판당: ${line || '-'}`);
  }
}
