// 이웃 측정 (S2-e-2 보고, docs/plan/s2-e.md §6.1 · §6.1.1): sim과 같은 시드(sim-<i>)로 돌려 판마다 갈대호수 길을 모은다.
// 쓰는 법: npx tsx tools/probe/neighbor-probe.ts <sure|random> [판 수 100] [턴 수 28] [시드 앞말 sim] [--drop=trade,kin,hearth,aloof | --drop=kin-dislike | --no-rokan-trade]
// --drop: 비교용 — 로칸(사냥 자리)의 좋아함 · 싫어함에서 그 태그를 뺀 정의로 잰다 (태그별 몫, S2-e-2 다시 잼)
// 보는 것: 확장 ① · ② · ③ 도달률과 켜진 게임 달 p50, ③ 길, 갈대호수 사건 판당 횟수(사건마다), 교역 마을 일 선택(판 비율 · 판당 턴),
// 혼인 받음 · 미룸, 모라 데리러 감 · 둠, 밀어 낸 줄기, 결말(분열 · 신석기),
// 로칸 북쪽 줄기 열림 · 판 끝 사냥 자리 등 돌림 — "교역 · 혼인을 고른 판"과 아닌 판으로 나눠서.
// 늪가 (S2-e-3): 사건 판당 횟수 · 요구에서 고른 것과 판정 등급 · 복수 · 참음 · 싸움 죽음 · 끝 사이, 큰 위기 판당(약탈 포함).
import { writeFileSync } from 'node:fs';
import { chapters } from '../../src/data/registry';
import { playGame } from '../lib/sim';
import type { GameState } from '../../src/engine';
import { EVENT_WEIGHT } from '../../src/ui/b/eventWeight';
import { marshDemandWhen, marshGroundsEffects, marshShareEffect } from '../../src/data/chapters/ch1/neighbors';
import { ch1MarshFight } from '../../src/data/chapters/ch1/balance';

const base = chapters['ch1']!.definition;
const args = process.argv.slice(2);
const pos = args.filter((x) => !x.startsWith('--'));
// --drop=trade,kin,hearth,aloof : 로칸(사냥 자리)의 좋아함 · 싫어함에서 그 태그를 뺀다 (trade는 범주 trade도). --no-rokan-trade = --drop=trade,kin
// --drop=kin-dislike : 로칸의 kin 싫어함만 뺀다 (이름이 -dislike · -like로 끝나면 그쪽만)
const dropArg = args.find((x) => x.startsWith('--drop='))?.slice('--drop='.length) ?? (args.includes('--no-rokan-trade') ? 'trade,kin' : '');
const drops = dropArg ? dropArg.split(',') : [];
const def = structuredClone(base);
if (drops.length > 0) {
  const seat = def.seats.find((x) => x.id === 'hunt_leader')!;
  for (const d of drops) {
    const [tag, side] = d.split('-') as [string, string | undefined];
    const hit = (x: Record<string, unknown>) => x['tag'] === tag || (tag === 'trade' && x['category'] === 'trade');
    let n = 0;
    if (side !== 'like') { const before = seat.dislikes!.length; seat.dislikes = seat.dislikes!.filter((x) => !hit(x as Record<string, unknown>)); n += before - seat.dislikes.length; }
    if (side !== 'dislike') { const before = seat.likes!.length; seat.likes = seat.likes!.filter((x) => !hit(x as Record<string, unknown>)); n += before - seat.likes.length; }
    if (n === 0) throw new Error('drop: 로칸에게서 ' + d + ' 항목을 찾지 못함');
  }
}
// --no-marsh: 늪가 사건 · 장면을 뺀 정의로 (S2-e-3 비교) / --marsh-share=비율: 요구 '나눈다'의 식량 비율을 바꾼 정의로
if (args.includes('--no-marsh')) {
  def.content.events = def.content.events.filter((e) => e.neighbor !== 'marsh_folk');
  def.arcs = def.arcs.filter((a) => a.id !== 'marsh_joining');
}
const shareArg = args.find((x) => x.startsWith('--marsh-share='));
if (shareArg) {
  const o = def.content.events.find((e) => e.id === 'marsh_demand')!.options.find((x) => x.id === 'share')!;
  o.effects = o.effects.map((e) => (e.type === 'foodLoss' ? { ...e, share: Number(shareArg.split('=')[1]) } : e));
}
// --marsh-k=K: 나눔의 최소 몫 K일치 / --marsh-noov=summer|autumn: 넘침 없는 요구가 3년차 여름(28달 · 여름~겨울)부터 · 3년차 가을(31달 · 가을 · 겨울)부터
const kArg = args.find((x) => x.startsWith('--marsh-k='));
const noovArg = args.find((x) => x.startsWith('--marsh-noov='));
if (kArg || noovArg) {
  const ev = def.content.events.find((e) => e.id === 'marsh_demand')!;
  if (kArg) {
    const o = ev.options.find((x) => x.id === 'share')!;
    o.effects = o.effects.map((e) => (e.type === 'foodLoss' ? marshShareEffect(Number(kArg.split('=')[1])) : e));
  }
  if (noovArg) ev.when = noovArg.endsWith('autumn') ? marshDemandWhen(31, ['autumn', 'winter']) : marshDemandWhen(28, ['summer', 'autumn', 'winter']);
}
// --marsh-cut=P: 사냥터 얼굴의 사냥 감소 비율 (e-3b, 0.15 · 0.25 · 0.35)
const cutArg = args.find((x) => x.startsWith('--marsh-cut='));
const CUT = cutArg ? Number(cutArg.split('=')[1]) : ch1MarshFight.huntGrounds.cut;
if (cutArg) {
  const o = def.content.events.find((e) => e.id === 'marsh_demand')!.options.find((x) => x.id === 'share_grounds')!;
  const rest = o.effects.filter((e) => !(e.type === 'flag' && e.id === 'marsh_hunting_grounds') && e.type !== 'modifier');
  o.effects = [...marshGroundsEffects(CUT), ...rest];
}
const strategy = (pos[0] ?? 'sure') as 'sure' | 'random';
const games = Number(pos[1] ?? 100);
const turns = Number(pos[2] ?? 28);
const prefix = pos[3] ?? 'sim';
// --per-game=파일: 판별 결과(시드 · 로칸 북쪽 열린 달 · 판 끝 사냥 자리 관계 · 교역 턴 · 혼인 달)를 JSON으로 적는다 (판별 대조, S2-e-2)
const perGame = args.find((x) => x.startsWith('--per-game='))?.slice('--per-game='.length);

const RL_EVENTS = ['reed_lake_first_meeting', 'strangers_smoke', 'reed_lake_autumn', 'reed_lake_winter_visit', 'reed_lake_return', 'reed_lake_summer_visit', 'reed_lake_reunion', 'reed_lake_reckoning', 'reed_lake_marriage', 'mora_fetch', 'mora_leaving'];

interface G {
  ending: string;
  exAt: (number | null)[];
  path: string | null;
  barterTurns: number;
  married: boolean;
  postponed: number;
  moraSent: boolean;
  moraFetched: boolean;
  moraStays: boolean;
  events: Record<string, number>;
  pushed: number;
  rokanNorth: boolean;
  northAt: number | null;
  huntEnd: string;
  seed: string;
  huntTurned: boolean;
  huntTrust: boolean;
  standing: string;
  marsh: { demand: string | null; demandTier: string | null; raids: string[]; raidTiers: string[]; sister: string[]; standing: string; fightDeaths: number; at: number | null; ov: boolean | null; sharedKg: number | null };
  crisis: number;
  crisisRaid: number;
  /** 사냥으로 잡은 고기 kg (장부 catch.*, 판 전체) · 사냥터를 나눠 준 기간(다음 계절 턴 4번)에 잡은 고기 kg */
  huntKg: number;
  huntWindowKg: number;
}

const out: G[] = [];
const t0 = Date.now();
for (let i = 0; i < games; i++) {
  let last: GameState | undefined;
  let postponed = 0;
  const marsh: G['marsh'] = { demand: null, demandTier: null, raids: [], raidTiers: [], sister: [], standing: 'none', fightDeaths: 0, at: null, ov: null, sharedKg: null };
  let lastOverflow = false;
  let crisis = 0;
  let crisisRaid = 0;
  let huntKg = 0;
  let huntWindowKg = 0;
  const rec = playGame(def, `${prefix}-${i}`, strategy, turns, undefined, undefined, (s) => {
    last = s;
    if (s.work.events.includes('reed_lake_marriage') && s.neighbors['reed_lake']?.stage === 'postponed') postponed++;
    for (const e of s.work.events) if (EVENT_WEIGHT[e] === 'crisis') { crisis++; if (e === 'marsh_raid') crisisRaid++; }
    if (s.work.events.includes('marsh_demand')) marsh.ov = lastOverflow;
    lastOverflow = s.neighborVisit.overflow;
    const kg = s.work.ledger.filter((x) => (x.res === 'food' || x.res === 'haul') && x.source.startsWith('catch.') && x.delta > 0).reduce((a, x) => a + x.delta, 0);
    huntKg += kg;
    if (s.modifiers.some((m) => m.mod.stat === 'yield.hunt' && m.turns && s.turn >= m.turns.from && s.turn <= m.turns.to)) huntWindowKg += kg;
    for (const r of s.work.reports) for (const l of r.lines) {
      if (l.key === 'event.marsh_demand.res.share') marsh.sharedKg = Number(l.params?.['kg'] ?? 0);
      const k = l.key === 'line.chose' ? (l.params?.['option'] as { key?: string } | undefined)?.key : undefined;
      if (!k?.startsWith('event.marsh_')) continue;
      const [, ev, , opt] = k.split('.');
      const tier = r.tier ?? '-';
      if (ev === 'marsh_demand') { marsh.demand = opt!; marsh.demandTier = ['confront', 'fence'].includes(opt!) ? tier : null; marsh.at = s.month; }
      if (ev === 'marsh_raid') { marsh.raids.push(opt!); if (opt === 'avenge') marsh.raidTiers.push(tier); }
      if (ev === 'marsh_sister') marsh.sister.push(opt!);
    }
  });
  const s = last!;
  const ex = s.goals?.['expansion'];
  out.push({
    ending: rec.ending,
    exAt: [0, 1, 2].map((k) => ex?.at?.[k] ?? null),
    path: rec.neighbors.expansionPath,
    barterTurns: rec.picks['reed_lake_barter'] ?? 0,
    married: s.neighbors['reed_lake']?.stage === 'wed',
    postponed,
    moraSent: s.flags['mora_sent_reed_lake'] !== undefined,
    moraFetched: s.flags['mora_fetched'] !== undefined,
    moraStays: s.flags['opportunity.mora_stays'] !== undefined,
    events: Object.fromEntries(RL_EVENTS.map((e) => [e, rec.events[e] ?? 0])),
    pushed: rec.neighbors.arcsPushed,
    rokanNorth: rec.arcs.opened['rokan_north'] !== undefined,
    northAt: rec.arcs.opened['rokan_north'] ?? null,
    huntEnd: rec.bonds.end['hunt_leader'] ?? '-',
    seed: `${prefix}-${i}`,
    huntTurned: rec.bonds.end['hunt_leader'] === 'turned',
    huntTrust: rec.bonds.end['hunt_leader'] === 'trust',
    standing: s.neighbors['reed_lake']?.standing ?? 'none',
    marsh: { ...marsh, standing: s.neighbors['marsh_folk']?.standing ?? 'none', fightDeaths: Object.values(s.people).filter((p) => !p.alive && p.cause === 'fight').length },
    crisis,
    crisisRaid,
    huntKg,
    huntWindowKg,
  });
}

const pct = (a: number, n: number) => (n ? `${Math.round((a / n) * 100)}%` : '-');
const p50 = (xs: number[]) => {
  if (!xs.length) return '-';
  const v = [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)]!;
  return `${v}달(${monthLabel(v)})`;
};
/** 게임 달 → n년차 계절 (1 = 1년차 3월 봄) */
function monthLabel(m: number): string {
  const y = Math.floor((m - 1) / 12) + 1;
  const s = ['봄', '여름', '가을', '겨울'][Math.floor(((m - 1) % 12) / 3)];
  return `${y}년차 ${s}`;
}
const n = out.length;
console.log(`이웃 측정${drops.length ? ' (로칸에게서 뺌: ' + drops.join(' · ') + ')' : ''} · ${strategy} · ${n}판 · ${turns}턴 · 시드 ${prefix} · ${((Date.now() - t0) / 1000).toFixed(1)}초`);
const endings: Record<string, number> = {};
for (const g of out) endings[g.ending] = (endings[g.ending] ?? 0) + 1;
console.log('결말:', endings);
for (const k of [0, 1, 2]) {
  const xs = out.map((g) => g.exAt[k]).filter((x): x is number => x !== null);
  console.log(`확장 ${'①②③'[k]}: ${pct(xs.length, n)} · 켜진 달 p50 ${p50(xs)}`);
}
const paths: Record<string, number> = {};
for (const g of out) if (g.path) paths[g.path] = (paths[g.path] ?? 0) + 1;
console.log('③ 길:', paths, '· 끝 사이:', out.reduce<Record<string, number>>((a, g) => ((a[g.standing] = (a[g.standing] ?? 0) + 1), a), {}));
console.log(`교역 마을 일: 고른 판 ${pct(out.filter((g) => g.barterTurns > 0).length, n)} · 판당 ${(out.reduce((a, g) => a + g.barterTurns, 0) / n).toFixed(2)}턴`);
console.log(`혼인: 받음 ${pct(out.filter((g) => g.married).length, n)} · 미룬 판 ${pct(out.filter((g) => g.postponed > 0).length, n)} (판당 미룸 ${(out.reduce((a, g) => a + g.postponed, 0) / n).toFixed(2)})`);
console.log(`모라: 갈대호수로 보냄 ${out.filter((g) => g.moraSent).length}판 · 데려옴 ${out.filter((g) => g.moraFetched).length} · 그곳에 둠 ${out.filter((g) => g.moraStays).length}`);
console.log(`판당 밀어 낸 줄기 ${(out.reduce((a, g) => a + g.pushed, 0) / n).toFixed(2)}`);
console.log('갈대호수 사건 판당 횟수 (열린 판 비율):');
for (const e of RL_EVENTS) {
  const tot = out.reduce((a, g) => a + g.events[e]!, 0);
  console.log(`  ${e.padEnd(24)} ${(tot / n).toFixed(2)} (${pct(out.filter((g) => g.events[e]! > 0).length, n)})`);
}
const split = (label: string, gs: G[]) =>
  console.log(
    `  ${label.padEnd(16)} ${String(gs.length).padStart(3)}판 · 로칸 북쪽 열림 ${pct(gs.filter((g) => g.rokanNorth).length, gs.length)} (${gs.filter((g) => g.rokanNorth).length}판) · 사냥 자리 끝 등 돌림 ${gs.filter((g) => g.huntTurned).length}판 · 믿음 ${gs.filter((g) => g.huntTrust).length}판 · 분열 ${pct(gs.filter((g) => g.ending === 'ruin_split').length, gs.length)} · 신석기 ${pct(gs.filter((g) => g.ending === 'neolithic').length, gs.length)}`,
  );
console.log('로칸 · 결말을 교역 · 혼인으로 나눠서 (교역 · 혼인 = 교역 마을 일을 한 번이라도 골랐거나 혼인을 받은 판):');
split('전체', out);
split('교역 · 혼인 판', out.filter((g) => g.barterTurns > 0 || g.married));
split('아닌 판', out.filter((g) => !(g.barterTurns > 0 || g.married)));
if (perGame) writeFileSync(perGame, JSON.stringify(out.map((g) => ({ seed: g.seed, north: g.northAt, hunt: g.huntEnd, barter: g.barterTurns, wedAt: g.exAt[2], ending: g.ending })), null, 0));

// ── 늪가 (S2-e-3) ──
const cnt = (xs: (string | null)[]) => xs.reduce<Record<string, number>>((a, k) => (k === null ? a : ((a[k] = (a[k] ?? 0) + 1), a)), {});
console.log('\n늪가 (S2-e-3):');
for (const e of ['marsh_demand', 'marsh_sister', 'marsh_raid']) {
  const per = out.map((g) => (e === 'marsh_demand' ? (g.marsh.demand ? 1 : 0) : e === 'marsh_sister' ? g.marsh.sister.length : g.marsh.raids.length));
  console.log(`  ${e.padEnd(14)} 판당 ${(per.reduce((a, b) => a + b, 0) / n).toFixed(2)} (열린 판 ${pct(per.filter((x) => x > 0).length, n)})`);
}
const met = out.filter((g) => g.marsh.demand);
console.log(`  요구에서 고른 것 (요구가 열린 판 ${met.length}):`, cnt(met.map((g) => g.marsh.demand)), '· 요구가 열린 달 p50', p50(met.map((g) => g.marsh.at!)));
const sk = met.map((g) => g.marsh.sharedKg).filter((x): x is number => x !== null).sort((a, b) => a - b);
console.log(`  요구가 넘침으로 열린 판 ${met.filter((g) => g.marsh.ov).length} · 넘침 없이 ${met.filter((g) => g.marsh.ov === false).length} · 나눈 양 p50 ${sk.length ? sk[Math.floor((sk.length - 1) / 2)] + 'kg' : '-'} (p10 ${sk.length ? sk[Math.floor(0.1 * (sk.length - 1))] : '-'} · p90 ${sk.length ? sk[Math.floor(0.9 * (sk.length - 1))] : '-'})`);
console.log('  맞선다 등급:', cnt(met.filter((g) => g.marsh.demand === 'confront').map((g) => g.marsh.demandTier)), '· 울타리 등급:', cnt(met.filter((g) => g.marsh.demand === 'fence').map((g) => g.marsh.demandTier)));
console.log('  누이에서 고른 것:', cnt(out.flatMap((g) => g.marsh.sister)), '· 약탈에서 고른 것:', cnt(out.flatMap((g) => g.marsh.raids)), '· 복수 등급:', cnt(out.flatMap((g) => g.marsh.raidTiers)));
console.log('  끝 사이:', cnt(out.map((g) => g.marsh.standing)), `· 싸움 죽음 판당 ${(out.reduce((a, g) => a + g.marsh.fightDeaths, 0) / n).toFixed(2)} (죽음이 난 판 ${pct(out.filter((g) => g.marsh.fightDeaths > 0).length, n)})`);
{
  const gw = out.filter((g) => g.marsh.demand === 'share_grounds');
  const lost = gw.reduce((a, g) => a + (g.huntWindowKg * CUT) / (1 - CUT), 0);
  console.log(`  사냥 고기 판당 ${Math.round(out.reduce((a, g) => a + g.huntKg, 0) / n)}kg · 사냥터를 나눠 준 판 ${gw.length} · 그 판의 4턴 동안 잡은 고기 판당 ${gw.length ? Math.round(gw.reduce((a, g) => a + g.huntWindowKg, 0) / gw.length) : '-'}kg · 줄어든 고기 어림(× ${CUT}/(1 − ${CUT})) 그 판당 ${gw.length ? Math.round(lost / gw.length) : '-'}kg · 100판당 ${Math.round(lost / n)}kg`);
}
console.log(`큰 위기 판당 ${(out.reduce((a, g) => a + g.crisis, 0) / n).toFixed(2)} (늪가 약탈 ${(out.reduce((a, g) => a + g.crisisRaid, 0) / n).toFixed(2)}) · 큰 위기가 한 번 이상인 판 ${pct(out.filter((g) => g.crisis > 0).length, n)}`);
const ex3 = out.filter((g) => g.exAt[2] !== null);
for (const p of [...new Set(ex3.map((g) => g.path))]) console.log(`  ③ 길 ${p}: ${ex3.filter((g) => g.path === p).length}판 · 켜진 달 p50 ${p50(ex3.filter((g) => g.path === p).map((g) => g.exAt[2]!))}`);
