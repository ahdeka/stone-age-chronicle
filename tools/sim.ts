// npm run sim -- --games 100 --strategy random|first|sure --turns 20 [--preset id] [--seed sim] [--at-month 12]
// --at-month n: 게임 달 n의 월초 상태(인구 · 식량 · 장작 · 결속 · 연구 · 켜진 칸 · 시설 · 지식) p50과 가장 흔한 값 (S1-c, 개발용 프리셋 근거)
// 턴: 1년차는 한 달 = 1턴(12턴), 2년차부터 한 철 = 1턴. 기본 20턴 = 1년차 + 2년. (--months는 예전 이름, --turns와 같다)
// 결과를 콘솔에 요약하고 sim-report.json에 쓴다.

import { writeFileSync } from 'node:fs';
import { chapters, DEFAULT_CHAPTER } from '../src/data/registry';
import { CAL_ORDER, playGame, summarize, type StrategyName } from './lib/sim';

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : fallback;
}

const games = Number(arg('games', '300'));
const strategy = arg('strategy', 'random') as StrategyName;
const chapterId = arg('chapter', DEFAULT_CHAPTER);
const presetId = arg('preset', '') || undefined;
const baseDef = chapters[chapterId]!.definition;
/** --bond-threshold n: 관계 판정 문턱을 이 판에서만 바꾼다 (S2-c 측정, 기본값은 balance) */
const bondThreshold = arg('bond-threshold', '');
/** --bond-max-rise n | none: 한 판정에 오르는 사람 상한을 이 판에서만 바꾼다 (S2-c2 격자 측정) */
const bondMaxRise = arg('bond-max-rise', '');
/** --trust-keep: 믿음 유지 규칙 (S2-d 안 (다))을 이 판에서만 켠다 */
const trustKeep = process.argv.includes('--trust-keep');
const bonds = { ...baseDef.balance.bonds, ...(trustKeep ? { trustKeep: true } : {}) };
if (bondThreshold) bonds.stepThreshold = Number(bondThreshold);
if (bondMaxRise === 'none') delete bonds.maxRisePerJudgment;
else if (bondMaxRise) bonds.maxRisePerJudgment = Number(bondMaxRise);
const def = { ...baseDef, balance: { ...baseDef.balance, bonds } };
const turns = Number(arg('turns', arg('months', '20')));
/** 시드 앞말: 판 i의 시드는 `${seedPrefix}-${i}` (기본 sim, 시드 묶음을 바꿔 잴 때 --seed b) */
const seedPrefix = arg('seed', 'sim');
const atMonth = arg('at-month', '') ? Number(arg('at-month', '')) : undefined;

const t0 = Date.now();
const recs = Array.from({ length: games }, (_, i) => playGame(def, `${seedPrefix}-${i}`, strategy, turns, presetId, atMonth));
const report = summarize(def, recs);
writeFileSync('sim-report.json', JSON.stringify({ chapterId, strategy, presetId, ...report }, null, 2));

const f = (x: number) => (Number.isFinite(x) ? x.toFixed(2) : '-');
const r1 = (x: number) => (Math.abs(x) < 0.05 ? '.' : x.toFixed(1));
const cell = (s: string, w = 6) => s.padStart(w);
console.log(`${chapterId} · ${strategy} · ${games}판 · ${turns}턴 · ${((Date.now() - t0) / 1000).toFixed(1)}초`);
console.log('결말:', report.endings);
console.log(`진행 턴 p10/p50/p90: ${report.turns.p10}/${report.turns.p50}/${report.turns.p90} · 달 p50 ${report.months.p50} · 첫 겨울 멸족 ${f(report.firstWinterExtinct)}`);
/** 턴 번호 → '1년차 n월' 또는 'n년차 철' (1년차는 달 턴 12개, 2년차부터 철 턴) */
const turnLabel = (t: number | null | undefined) => {
  if (t === null || t === undefined || !Number.isFinite(t)) return '-';
  if (t <= 12) return `1년차 ${((t + 1) % 12) + 1}월`;
  return `${2 + Math.floor((t - 13) / 4)}년차 ${['봄', '여름', '가을', '겨울'][(t - 13) % 4]}`;
};
console.log(`신석기: ${f(report.neolithic.rate)} · 도달 철 p10/p50/p90 ${turnLabel(report.neolithic.turnP10)} / ${turnLabel(report.neolithic.turnP50)} / ${turnLabel(report.neolithic.turnP90)}`);
console.log('과제 점이 켜진 철 p50 (켜진 판 비율):');
for (const [g, pts] of Object.entries(report.goalPoints)) console.log(`  ${g.padEnd(16)} ${pts.map((x, i) => `${'①②③'[i]} ${turnLabel(x.turnP50)} (${f(x.rate)})`).join(' · ')}`);
console.log('\n해별 (그 해에 닿은 판 기준)');
console.log(['해', '도달', '턴', '사망p50', '사망p90', '감축순', '굶주림순', '칸p10', '칸p50', '칸p90', '결속p50'].map((x, i) => (i === 0 ? x.padEnd(4) : cell(x, 8))).join(''));
for (const [yr, v] of Object.entries(report.years)) {
  console.log([`${yr}년차`.padEnd(4), f(v.reached), String(v.turnsP50), String(v.deaths.p50), String(v.deaths.p90), f(v.reducedRate), f(v.starveRate), String(v.cellsDone.p10), String(v.cellsDone.p50), String(v.cellsDone.p90), String(Math.round(v.cohesionEndP50))].map((x, i) => (i === 0 ? x : cell(x, 8))).join(''));
}
console.log('해 끝 켜진 칸 수 분포 (판 수) · 연구 쉰 턴 · 멈춘 턴 비율');
for (const [yr, v] of Object.entries(report.years)) console.log(`  ${yr}년차: ${JSON.stringify(v.cellsHist)} · 쉼 ${f(v.restRate)} · 멈춤 ${f(v.stallRate)}`);
console.log(`첫 겨울 전 사망 p50 ${report.preWinterDeaths.p50} · p90 ${report.preWinterDeaths.p90} · 사망 있는 판 ${f(report.preWinterDeaths.anyDeath)}`);
for (const [w, v] of Object.entries(report.winters)) {
  if (v.reached === 0) continue;
  console.log(
    `${w}: 도달 ${f(v.reached)} · 사망 p10/p50/p90 ${v.deaths.p10}/${v.deaths.p50}/${v.deaths.p90} · 사망 있는 판 ${f(v.anyDeath)} · 배급 감축 이상 ${f(v.hungry)} · 굶주림 ${f(v.starved)} · 최저 며칠치 p50 ${f(v.minFoodDaysP50)}`,
  );
}
console.log(['월초 식량 며칠치 p50'.padEnd(22), ...CAL_ORDER.map((c) => cell(r1(report.startFoodDaysP50[c] ?? NaN)))].join(''));
console.log('\n결속 경로 (판당 평균, 첫 해)');
console.log(['출처'.padEnd(22), ...CAL_ORDER.map((c) => cell(`${c}월`)), cell('합', 7)].join(''));
for (const [src, row] of Object.entries(report.cohesionPaths)) {
  if (Math.abs(row.total) < 0.05) continue;
  console.log([src.padEnd(22), ...CAL_ORDER.map((c) => cell(r1(row[c] ?? 0))), cell(r1(row.total), 7)].join(''));
}
console.log('\n방침 선택률 (제시 대비):', Object.fromEntries(Object.entries(report.pickRate).map(([k, v]) => [k, f(v)])));
console.log('판당 사건:', Object.fromEntries(Object.entries(report.eventsPerGame).map(([k, v]) => [k, f(v)])));
console.log('한 번도 안 나온 사건:', report.neverFired);
console.log(`평온한 달 비율: ${f(report.quietMonthRate)}`);
console.log('\n철별 마을 일 선택률 (턴 종류.철: 그 철 턴 수, 전략별 비율)');
for (const [k, v] of Object.entries(report.villagePickRate)) {
  console.log(`  ${k} (${v.turns}): ${Object.entries(v.rate).map(([id, x]) => `${id} ${f(x)}`).join(' · ')}`);
}
console.log('\n계절 턴 경제 (해.철, p50 · kg) — 일할 사람 · 무리 식량/연구/마을 일 · 수확 · 상한 것 · 먹은 양 · 필요량 · 철 끝 kg (며칠치) · 사망');
for (const [k, v] of Object.entries(report.economy)) {
  const e = v;
  const foods = Object.entries(e.foods).sort((a, b) => b[1] - a[1]).map(([id, c]) => `${id} ${c}`).join(', ');
  console.log(
    `  ${k.padEnd(10)} ${String(e.games).padStart(3)}판 · ${e.workers} · ${e.foodCrew}/${e.researchCrew}/${e.jobCrew} · ${Math.round(e.harvest)} · ${Math.round(e.spoil)} · ${Math.round(e.eaten)} · ${Math.round(e.need)} · ${Math.round(e.endKg)} (${f(e.endDays)}) · ${e.deaths}  [${foods}]`,
  );
}
const bs = report.bonds;
console.log(`
조언자 관계 (문턱 ${def.balance.bonds.stepThreshold} · 오르는 사람 상한 ${def.balance.bonds.maxRisePerJudgment ?? '없음'}) — 넷 모두 믿음 끝 ${f(bs.allTrust)} · 한 번이라도 ${f(bs.allTrustEver)} (첫 턴 p50 ${turnLabel(bs.allTrustEverTurnP50)}) · 등 돌림이 한 번이라도 ${f(bs.everTurned)} · 조언자 죽음 ${bs.advisorDeaths} (1년 안 ${bs.protectedDeaths})`);
{
  // 까닭 묶음 (S2-d-3): 케른 4-B(쇠약) · 굶주림 · 사냥(사냥 · 곰 · 할큄 · 골절) · 병(기침 · 열) · 그 밖
  const bucket = (c: string) => (c === 'weak' ? '케른 4-B' : c === 'hunger' ? '굶주림' : ['hunt', 'bear', 'claw', 'fracture'].includes(c) ? '사냥' : ['cough', 'fever'].includes(c) ? '병' : '그 밖');
  const bk: Record<string, number> = {};
  for (const [k, v] of Object.entries(bs.deathCauses)) bk[bucket(k)] = (bk[bucket(k)] ?? 0) + v;
  console.log(`  조언자 죽음 묶음: ${['케른 4-B', '굶주림', '사냥', '병', '그 밖'].map((k) => `${k} ${bk[k] ?? 0}`).join(' · ')}`);
}
console.log(`  조언자 죽음 까닭: ${Object.entries(bs.deathCauses).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ') || '없음'} · 알림 두 번 뒤 ${bs.omenedDeaths}/${bs.advisorDeaths} · 알림 준 수 ${bs.omensGiven} · 풀린 수 ${bs.omensCleared} · 어른 경고 2 닿은 판 ${f(bs.warn2.rate)} (첫 턴 p50 ${turnLabel(bs.warn2.turnP50)})`);
for (const seat of Object.keys(bs.end)) {
  const order = ['trust', 'follow', 'normal', 'hurt', 'turned', 'empty'];
  const dist = order.filter((k) => bs.end[seat]![k]).map((k) => `${k} ${bs.end[seat]![k]}`).join(' · ');
  console.log(`  ${seat.padEnd(12)} 끝: ${dist} | 움직인 판정 ${f(bs.movedRate[seat]!)} | 처음 믿음 ${turnLabel(bs.firstTrust[seat]!.turnP50)} (${f(bs.firstTrust[seat]!.rate)}) · 처음 등 돌림 ${turnLabel(bs.firstTurned[seat]!.turnP50)} (${f(bs.firstTurned[seat]!.rate)})`);
}
const as = report.arcs;
console.log(`
줄기${trustKeep ? ' (믿음 유지 규칙 켬)' : ''} — 한 판 열린 줄기 p50 ${as.perGameP50} · 관계 열림 조건에 닿은 수 p50 ${as.reachPerGameP50} · 밀려 장면으로 지나감 ${f(as.passedShare)} · 화해 ${as.reconciled} · 1년차 장면이 나온 판 ${f(as.y1SceneGames)}`);
for (const [id, v] of Object.entries(as.opened)) {
  const dep = as.departed[id]!;
  console.log(`  ${id.padEnd(16)} 열림 ${f(v.rate)} (첫 턴 p50 ${turnLabel(v.turnP50)}) · 1년차 첫 장면 ${f(as.y1Scene[id]!.rate)} (p50 ${turnLabel(as.y1Scene[id]!.turnP50)}) · 화해 ${f(as.reconciledBy[id]!)}${dep.rate > 0 ? ` · 떠남 ${f(dep.rate)} (첫 턴 p50 ${turnLabel(dep.turnP50)})` : ''}`);
}
console.log(`  떠나 있는 사람 (판 끝): 있는 판 ${f(as.departedEndAny)} · p50 ${as.departedEndP50}명`);
console.log('  열림 조건 닿음 (자리.단계):', Object.entries(as.reach).map(([k, v]) => `${k} ${f(v.rate)}`).join(' · '));
const cs = report.chief;
console.log(`
족장 (S2-d-4) — 죽음 ${cs.deaths} (죽은 판 ${f(cs.gamesWithDeath)}, 첫 턴 p50 ${turnLabel(cs.firstDeathTurnP50)}) · 까닭 ${Object.entries(cs.causes).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ') || '없음'} · 알림 두 번 뒤 ${cs.omened}/${cs.deaths} · 알림 준 수 ${cs.omensGiven} · 계승 ${cs.successions} (${Object.entries(cs.picks).map(([k, v]) => `${k} ${v}`).join(' · ') || '-'}) · 이을 사람 없음 결말 ${f(cs.leaderless)}`);
const ns = report.neighbors;
console.log(`
이웃 (S2-e) — 넘침이 처음 선 판 ${f(ns.firstOverflow.rate)} (첫 턴 p50 ${turnLabel(ns.firstOverflow.turnP50)}) · 판당 밀어 낸 줄기 ${ns.arcsPushedPerGame.toFixed(2)} · 확장 ③ ${f(ns.expansion3.rate)} (달 p50 ${ns.expansion3.monthP50 ?? '-'}, 길 ${Object.entries(ns.expansion3.paths).map(([k, v]) => `${k} ${v}`).join(' · ') || '-'})`);
for (const [id, v] of Object.entries(ns.per)) console.log(`  ${id.padEnd(12)} 만남 ${f(v.met)} · 끝 사이 ${Object.entries(v.standing).map(([k, x]) => `${k} ${x}`).join(' · ')} · 판당 이웃 사건 ${v.eventsPerGame.toFixed(2)} (넘침으로 ${v.overflowPerGame.toFixed(2)})`);
console.log('자세한 결과: sim-report.json');

if (atMonth !== undefined) {
  const snaps = recs.map((r) => r.snapshot).filter((x): x is NonNullable<typeof x> => !!x);
  const p50 = (xs: number[]) => {
    const a = [...xs].sort((x, y) => x - y);
    return a.length ? a[Math.floor((a.length - 1) / 2)]! : NaN;
  };
  const pct = (xs: number[], q: number) => {
    const a = [...xs].sort((x, y) => x - y);
    return a.length ? a[Math.min(a.length - 1, Math.floor(q * a.length))]! : NaN;
  };
  const top = (keys: string[], n = 6) => {
    const m: Record<string, number> = {};
    for (const k of keys) m[k] = (m[k] ?? 0) + 1;
    return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k} ${v}`).join(' · ');
  };
  console.log(`
게임 달 ${atMonth} 월초 상태 (${snaps.length}판, p10 / p50 / p90)`);
  for (const k of ['pop', 'adults', 'elders', 'children', 'dead', 'ailing', 'foodKg', 'foodDays', 'firewood', 'cohesion', 'hunger', 'targetPct'] as const) {
    const xs = snaps.map((x) => x[k] as number);
    console.log(`  ${k.padEnd(10)} ${pct(xs, 0.1).toFixed(1)} / ${p50(xs).toFixed(1)} / ${pct(xs, 0.9).toFixed(1)}`);
  }
  const kinds = [...new Set(snaps.flatMap((x) => Object.keys(x.foodLots)))];
  console.log('  식량 종류 p50:', kinds.map((k) => `${k} ${p50(snaps.map((x) => x.foodLots[k] ?? 0)).toFixed(0)}`).join(' · '));
  const goods = [...new Set(snaps.flatMap((x) => Object.keys(x.goods)))];
  console.log('  물건 p50:', goods.map((k) => `${k} ${p50(snaps.map((x) => x.goods[k] ?? 0))}`).join(' · '));
  console.log('  거처:', top(snaps.map((x) => x.shelter)));
  console.log('  연구 목표:', top(snaps.map((x) => x.target)));
  console.log('  켜진 칸 (조합):', top(snaps.map((x) => x.cells.join('+') || '-')));
  console.log('  진행 중 칸 % p50 (그 칸이 진행 중인 판):', Object.entries(snaps.reduce<Record<string, number[]>>((m, x) => { for (const [k, v] of Object.entries(x.cellPct)) (m[k] ??= []).push(v); return m; }, {})).map(([k, v]) => `${k} ${p50(v)}% (${v.length}판)`).join(' · '));
  console.log('  시설 (조합):', top(snaps.map((x) => x.facilities.sort().join('+') || '-')));
  for (const a of Object.keys(snaps[0]?.animals ?? {})) console.log('  짐승 ' + a + ':', top(snaps.map((x) => x.animals[a] ?? '-'), 4));
  console.log('  알아낸 곳 (조합):', top(snaps.map((x) => x.discovered.join('+')), 3));
  const fl: Record<string, number> = {};
  for (const x of snaps) for (const f of x.flags) fl[f] = (fl[f] ?? 0) + 1;
  console.log('  깃발 (판 수):', Object.entries(fl).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v).join(' · '));
  console.log('  지식 (조합):', top(snaps.map((x) => x.knowledge.join('+') || '-'), 4));
}
