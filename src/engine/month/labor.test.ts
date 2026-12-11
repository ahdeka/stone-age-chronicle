// R1-c: 인원 제약 (DESIGN.md §B4.3), 결속 계절 환산 안 A와 분열 (§B6.4)

import { describe, expect, it } from 'vitest';
import { ch1, choose, keepAlive, passBriefing, run, springGame, toFirstSeason, tweakDef } from '../../test/fixtures';
import { applyCommand } from '../core/reduce';
import { findPolicy } from '../core/lookup';
import { previewPlan, workingAdults } from '../policy/plan';
import { generateCandidates } from '../policy/candidates';
import { ensureTech } from '../tech/tech';
import { band, living } from '../people/people';
import { runCtx } from './month';
import { monthStartOf } from '../display';
import { consume, stageCohesion } from './upkeep';
import type { ChapterDefinition, GameState, PolicyTemplate } from '../types';

const uid = (s: GameState, id: string) => {
  const c = s.work.candidates.find((x) => x.policyId === id);
  if (!c) throw new Error(`not a candidate: ${id} (${s.work.candidates.map((x) => x.policyId).join(', ')})`);
  return c.uid;
};
const seatOf = (s: GameState, seat: string) => living(s).find((p) => p.advisor?.seat === seat)!;

/** 첫 계절 턴, 발전 나무와 연구는 처음 상태로 */
function freshSeason(def: ChapterDefinition = ch1): GameState {
  const s = toFirstSeason(def);
  s.tech = {};
  s.research = { carry: 0 };
  ensureTech(def, s);
  s.work.candidates = generateCandidates(def, s);
  return s;
}
const idleOf = (def: ChapterDefinition, s: GameState) => s.work.candidates.find((c) => findPolicy(def, c.policyId).idle)!.uid;
const withTarget = (def: ChapterDefinition, s: GameState, t: string) => {
  s.research.target = t;
  s.work.candidates = generateCandidates(def, s);
  return s;
};

/** 계절 턴 시험용 식량 전략: 마을 안에서 일하는 무리 (최소 4명, 마을에 남길 사람 없음) */
const CREW_FOOD: PolicyTemplate = {
  id: 't_season_crew',
  slot: 'food',
  turn: 'season',
  category: 't_crew',
  appearsWhen: [],
  priority: 990,
  cooldown: 0,
  crew: { min: 4, max: 6, keepHome: 0, atHome: true },
  scene: { bg: '{camp}' },
  steps: {},
};

describe('인원 제약 (§B4.3, §C2.1)', () => {
  it('일할 수 있는 성인: 노인·아이·족장·다치거나 아픈 사람은 들지 않는다', () => {
    const s = springGame('adults');
    const adults = living(s).filter((p) => band(ch1, s, p) === 'adult' && !p.isChief);
    expect(workingAdults(ch1, s)).toBe(adults.length);
    adults[0]!.ailments.push({ kind: 'fracture', severity: 2, healsAt: 9999 });
    expect(workingAdults(ch1, s)).toBe(adults.length - 1);
  });

  it('셈법 하나: 봄 시작은 지표 바·팝업 막대·막힘 이유가 모두 일할 사람 17, 한 명이 다치면 셋 다 16', () => {
    // 1년차 달 턴 시험용 식량 전략: 마을 안 무리 최소 16명 (박차 3명과 합치면 넘친다)
    const big: PolicyTemplate = { ...CREW_FOOD, id: 't_month_big', turn: 'month', crew: { min: 16, max: 16, keepHome: 0, atHome: true } };
    const def = tweakDef((d) => d.content.policies.push(big));
    const s = withTarget(def, springGame('count', def), 'stone_spear');
    const three = (st: GameState) => {
      const pv = previewPlan(def, st, [uid(st, 't_month_big'), uid(st, 'village_boost')]);
      expect(pv.error).toBe('error.planCrew');
      return [monthStartOf(def, st).workers, previewPlan(def, st, [uid(st, 'fish_run_weirs'), idleOf(def, st)]).labor.total, pv.errorParams!['n']];
    };
    expect(s.work.start.workers).toBe(17);
    expect(three(s)).toEqual([17, 17, 17]);
    // 막대: 무리 없는 식량 전략은 연구 무리(1년차 1명)를 뺀 일할 사람 모두가 식량, 족장과 노인은 따로
    const pv = previewPlan(def, s, [uid(s, 'fish_run_weirs'), idleOf(def, s)]);
    const helpers = living(s).filter((p) => (p.isChief || band(def, s, p) === 'elder') && p.ailments.length === 0).length;
    expect(pv.labor).toEqual({ total: 17, food: 16, job: 0, research: 1, village: 0, helpers });
    const hurt = living(s).find((p) => band(def, s, p) === 'adult' && !p.isChief && !p.advisor)!;
    hurt.ailments.push({ kind: 'fracture', severity: 2, healsAt: 9999 });
    expect(three(s)).toEqual([16, 16, 16]);
  });

  it('막대 네 칸: 원정 식량 전략이면 식량 = 원정대, 마을 일 · 연구 무리, 마을 = 남는 일할 사람 (합은 일할 사람)', () => {
    const s = withTarget(ch1, freshSeason(), 'stone_spear');
    const pv = previewPlan(ch1, s, [uid(s, 'season_forest_hunt'), uid(s, 'village_firewood')]);
    const l = pv.labor;
    expect(pv.entries.map((e) => e.slot)).toEqual(['food', 'village', 'research']);
    expect(l.food).toBe(pv.entries[0]!.bound.crew.length);
    expect(l.job).toBe(3);
    expect(l.research).toBe(3);
    expect(l.food + l.job + l.research + l.village).toBe(l.total);
    expect(l.total).toBe(workingAdults(ch1, s));
  });

  it('연구 무리는 마을에 남길 사람(keepHome)을 채우는 데 든다: 원정 크기는 연구가 있든 없든 같다 (S1-b)', () => {
    // 숲 사냥 무리를 크게 잡아 keepHome 5가 원정 크기를 정하게 한다: 일할 사람 17 − 5 = 12
    const def = tweakDef((d) => {
      d.content.policies.find((p) => p.id === 'season_forest_hunt')!.crew = { min: 4, max: 14, keepHome: 5, prefer: 'hunt' };
    });
    const s = freshSeason(def);
    const plan = (t?: string) => {
      const st = structuredClone(s);
      if (t) withTarget(def, st, t);
      else st.work.candidates = generateCandidates(def, st);
      return previewPlan(def, st, [uid(st, 'season_forest_hunt'), idleOf(def, st)]).labor;
    };
    const none = plan();
    const withResearch = plan('grinding_stone');
    expect(none.total).toBe(17);
    expect(none.food).toBe(12);
    expect(none.research).toBe(0);
    expect(withResearch.food).toBe(12);
    expect(withResearch.research).toBe(3);
    // 남은 5명 = 연구 3 + 마을 살림 2
    expect(withResearch.village).toBe(2);
  });

  it('인물 겹침: 식량 전략을 이끄는 바위가 먼저, 돌창 손질 연구는 fallback(이끼)이 맡는다. 무리는 겹치지 않는다', () => {
    const s = withTarget(ch1, freshSeason(), 'stone_spear');
    const bawi = seatOf(s, 'hunt_leader');
    const ikki = seatOf(s, 'artisan');
    // 사냥을 고르지 않으면 바위가 연구를 이끈다
    const calm = previewPlan(ch1, s, [uid(s, 'season_camp_work'), idleOf(ch1, s)]);
    expect(calm.entries.find((e) => e.slot === 'research')!.bound.leaderId).toBe(bawi.id);
    const uids = [uid(s, 'season_forest_hunt'), idleOf(ch1, s)];
    const pv = previewPlan(ch1, s, uids);
    expect(pv.error).toBeUndefined();
    const food = pv.entries.find((e) => e.slot === 'food')!;
    const research = pv.entries.find((e) => e.slot === 'research')!;
    expect(food.bound.leaderId).toBe(bawi.id);
    expect(research.bound.leaderId).toBe(ikki.id);
    expect(research.bound.crew).toContain(ikki.id);
    expect(research.bound.crew).not.toContain(bawi.id);
    expect(food.bound.crew.some((x) => research.bound.crew.includes(x))).toBe(false);
    // 실제로 고르면 그대로 진행된다
    const next = run(ch1, s, { type: 'choosePlan', uids });
    expect(next.work.plan.find((e) => e.slot === 'research')!.bound.leaderId).toBe(ikki.id);
  });

  it('인원 넘침: 식량과 마을 일의 최소 인원 합이 일할 수 있는 성인보다 많으면 거부, 이유는 일할 사람 수. 연구 무리는 남는 만큼', () => {
    const def = tweakDef((d) => {
      d.content.policies.unshift(CREW_FOOD);
    });
    const s = withTarget(def, freshSeason(def), 'stone_spear');
    // 일할 수 있는 성인을 6명만 남긴다 (나머지 성인은 다쳐서 쉰다). 조언자는 남긴다
    const adults = living(s)
      .filter((p) => band(def, s, p) === 'adult' && !p.isChief)
      .sort((x, y) => Number(!!y.advisor) - Number(!!x.advisor));
    for (const p of adults.slice(6)) p.ailments.push({ kind: 'fracture', severity: 2, healsAt: 9999 });
    s.work.candidates = generateCandidates(def, s);
    expect(workingAdults(def, s)).toBe(6);
    // 식량 최소 4명 + 장작 쌓기 3명 = 7 > 6
    const uids = [uid(s, 't_season_crew'), uid(s, 'village_firewood')];
    const pv = previewPlan(def, s, uids);
    expect(pv.error).toBe('error.planCrew');
    expect(pv.errorParams).toEqual({ n: 6 });
    expect(applyCommand(def, structuredClone(s), { type: 'choosePlan', uids })).toBe('error.planCrew');
    // 아무것도 하지 않음과는 된다: 식량 무리가 6명을 다 쓰면 연구가 멈춘다 (연구할 사람이 없다)
    const ok = previewPlan(def, s, [uid(s, 't_season_crew'), idleOf(def, s)]);
    expect(ok.error).toBeUndefined();
    // 연구 무리는 남는 사람만: 연구를 이끌 사람(바위)은 식량 무리에 뽑히지 않으므로 1명
    expect(ok.labor.food + ok.labor.research).toBe(6);
    expect(ok.research.crew).toBeLessThanOrEqual(1);
  });
});


describe('고른 배급과 굶은 날 (S1-b, §C4.1)', () => {
  const rationed = (food: number, turnKind: 'season' | 'month') => {
    const s = toFirstSeason();
    s.work.turn.kind = turnKind;
    // 배급 80% (마을 일 "배급 줄이기"와 같은 cap)
    s.modifiers.push({ source: 'test.ration', until: s.month + 99, mod: { stat: 'ration.cap', op: 'mul', value: 0.8 } });
    s.stores.food = [{ kind: 'dried_meat', kg: food }];
    for (const p of living(s)) p.hungerDays = 6;
    consume(runCtx(ch1, s));
    return s;
  };
  it('계절 턴: 먹을 것이 있는데 고른 배급만큼 먹으면 감축(1단계)이고 굶은 날은 쌓이지 않고 천천히 준다', () => {
    const s = rationed(4000, 'season');
    expect(s.hungerStage).toBe(1);
    for (const p of living(s)) expect(p.hungerDays).toBe(6 - ch1.balance.ration.chosenRecoverPerPhase);
  });
  it('계절 턴이라도 먹을 것이 모자라 cap보다 덜 먹으면 굶은 날이 쌓인다', () => {
    const s = rationed(1, 'season');
    for (const p of living(s)) expect(p.hungerDays).toBeGreaterThan(6);
  });
  it('달 턴의 배급은 그대로 굶은 날이 쌓인다 (1년차 규칙 그대로)', () => {
    const s = rationed(4000, 'month');
    for (const p of living(s)) expect(p.hungerDays).toBeCloseTo(6 + ch1.balance.daysPerPhase * 0.2, 6);
  });
});

describe('결속 계절 환산 (§B6.4 안 A)', () => {
  it('계절 턴의 순은 결속을 바꾸지 않고, 단계 끝에 한 번: 감축 −2, 굶주림 −5, 다 먹은 단계 +2 (55까지)', () => {
    const s = toFirstSeason();
    s.cohesion = 40;
    s.stores.food = [{ kind: 'dried_meat', kg: 1 }];
    consume(runCtx(ch1, s));
    expect(s.hungerStage).toBe(2);
    expect(s.cohesion).toBe(40);
    stageCohesion(ch1, s, 1);
    expect(s.cohesion).toBe(38);
    stageCohesion(ch1, s, 2);
    expect(s.cohesion).toBe(33);
    stageCohesion(ch1, s, 0);
    expect(s.cohesion).toBe(35);
    s.cohesion = 54;
    stageCohesion(ch1, s, 0);
    expect(s.cohesion).toBe(55);
  });

  it('넉넉한 철: 단계 셋 모두 다 먹어 +2씩 (한 철 +6), 굶주림 출처는 없다', () => {
    const s0 = toFirstSeason();
    s0.cohesion = 40;
    let s = run(ch1, s0, { type: 'choosePlan', uids: [uid(s0, 'season_camp_work'), idleOf(ch1, s0)] });
    if (s.step === 'decision') s = choose(ch1, s, 'save_wood');
    expect(s.step).toBe('settlement');
    expect(s.work.cohesionBy?.['ration.recover']).toBe(6);
    expect(s.work.cohesionBy?.['hunger.1'] ?? 0).toBe(0);
    expect(s.work.cohesionBy?.['hunger.2'] ?? 0).toBe(0);
  });

  it('겨울 "저장분으로 버틴다": 배급 90%라 단계마다 감축 판정 (한 철 −6)', () => {
    let s = toFirstSeason();
    // 늪가를 이미 만난 것으로 (S2-e-3): 넉넉히 채운 저장분이 넘침을 세워 가을에 늪가 요구가 불가의 긴 밤 자리에 온다 — 이 시험은 결속 환산만 본다
    s.neighbors['marsh_folk']!.met = true;
    // 여름·가을을 넘겨 겨울 철까지 (넉넉히 채워 둔다)
    for (let i = 0; i < 3; i++) {
      s = run(ch1, s, { type: 'choosePlan', uids: [uid(s, 'season_camp_work'), idleOf(ch1, s)] });
      if (s.step === 'decision') s = choose(ch1, s, 'save_wood');
      s = run(ch1, s, { type: 'nextMonth' });
      keepAlive(ch1, s);
      s = passBriefing(ch1, s);
    }
    expect(s.work.turn.kind).toBe('season');
    s.work.candidates = generateCandidates(ch1, s);
    s = run(ch1, s, { type: 'choosePlan', uids: [uid(s, 'winter_stores'), idleOf(ch1, s)] });
    if (s.step === 'decision') s = choose(ch1, s, 'save_wood');
    expect(s.work.cohesionBy?.['hunger.1']).toBe(-6);
    expect(s.work.cohesionBy?.['ration.recover'] ?? 0).toBe(0);
  });

  it('분열: 결속 10 아래로 철을 넘긴 것이 두 번 이어지면 (달 턴은 석 달)', () => {
    const s0 = toFirstSeason();
    const low = (s: GameState) => {
      s.cohesion = 0;
      let cur = run(ch1, s, { type: 'choosePlan', uids: [uid(s, 'season_camp_work'), idleOf(ch1, s)] });
      if (cur.step === 'decision') cur = choose(ch1, cur, 'save_wood');
      return cur;
    };
    const a = low(s0);
    expect(a.cohesion).toBeLessThan(10);
    expect(a.counters['low_cohesion_months']).toBe(1.5);
    expect(a.step).toBe('settlement');
    const b0 = passBriefing(ch1, run(ch1, a, { type: 'nextMonth' }));
    keepAlive(ch1, b0);
    const b = low(b0);
    expect(b.counters['low_cohesion_months']).toBe(3);
    expect(b.ending?.id).toBe('ruin_split');
  });
});
