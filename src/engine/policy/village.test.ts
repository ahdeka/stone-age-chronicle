// S1-c: 전략을 고르는 중 연구 목표가 바뀌면 마을 일 후보만 다시 고른다, 마을 일 카드의 실제 효과, 연구를 이끄는 열쇠 사람

import { describe, expect, it } from 'vitest';
import { ch1, run, toFirstSeason, tweakDef } from '../../test/fixtures';
import { findPolicy } from '../index';
import { applyCommand } from '../core/reduce';
import { formCrew, refreshVillageCandidates } from './candidates';
import { previewPlan } from './plan';
import { villageEffects } from './village';
import type { BoundPolicy, ChapterDefinition, GameState } from '../types';

const noPersonEvents = () => tweakDef((d) => void (d.content.events = d.content.events.filter((e) => e.scope !== 'person')));

/** 첫 계절 턴, 연구 목표 없음 (⓪단계가 뜨는 철) */
function seasonNoTarget(def: ChapterDefinition): GameState {
  const s = toFirstSeason(def);
  delete s.research.target;
  // 월초에 목표가 없었던 철처럼 후보를 맞춘다 (박차 없음)
  refreshVillageCandidates(def, s);
  return s;
}
const villageIds = (def: ChapterDefinition, s: GameState) => s.work.candidates.filter((c) => findPolicy(def, c.policyId).slot === 'village');
const byPolicy = (s: GameState, id: string) => s.work.candidates.find((c) => c.policyId === id);

/** 후보에 없는 마을 일도 효과를 보려고 묶음을 만든다 (무리는 후보와 같은 방법으로) */
function bound(def: ChapterDefinition, s: GameState, id: string): BoundPolicy {
  const have = byPolicy(s, id);
  if (have) return have;
  const formed = formCrew(def, s, findPolicy(def, id));
  return { uid: `t-${id}`, policyId: id, crew: (formed?.crew ?? []).map((x) => x.id), hint: 'sure', score: 0 };
}

describe('고르는 중 연구 목표를 바꾸면 마을 일 후보를 다시 고른다 (S1-c)', () => {
  it('목표 없음 → 목표를 정하면 박차가 나오고, 남아 있던 후보는 uid가 그대로다. 식량 후보와 난수는 건드리지 않는다', () => {
    const def = noPersonEvents();
    const s = seasonNoTarget(def);
    expect(s.step).toBe('policy');
    expect(byPolicy(s, 'village_boost')).toBeUndefined();
    const beforeVillage = villageIds(def, s).map((c) => c.uid);
    const food = s.work.candidates.filter((c) => findPolicy(def, c.policyId).slot !== 'village');
    const rng = structuredClone(s.rng);

    const t = run(def, s, { type: 'setResearch', target: 'stone_spear' });
    const boost = byPolicy(t, 'village_boost');
    expect(boost).toBeDefined();
    expect(boost!.crew.length).toBe(3);
    // 남은 마을 일은 같은 uid (화면이 고른 것을 유지한다)
    const after = villageIds(def, t).map((c) => c.uid);
    for (const uid of beforeVillage) if (t.work.candidates.some((c) => c.uid === uid)) expect(after).toContain(uid);
    expect(t.work.candidates.filter((c) => findPolicy(def, c.policyId).slot !== 'village')).toEqual(food);
    expect(t.rng).toEqual(rng);
    // "아무것도 하지 않음"은 늘 맨 끝
    expect(findPolicy(def, villageIds(def, t).at(-1)!.policyId).idle).toBe(true);
  });

  it('박차를 고른 뒤 "쉰다"로 바꾸면 박차가 후보에서 사라지고 (화면은 선택을 풀고 한 줄 알림), 계획에 넣으면 거부된다', () => {
    const def = noPersonEvents();
    const s = run(def, seasonNoTarget(def), { type: 'setResearch', target: 'stone_spear' });
    const boost = byPolicy(s, 'village_boost')!;
    const food = s.work.candidates.find((c) => findPolicy(def, c.policyId).slot === 'food')!;
    expect(previewPlan(def, s, [food.uid, boost.uid]).error).toBeUndefined();

    const probe = structuredClone(s);
    if (applyCommand(def, probe, { type: 'setResearch', target: 'rest' })) throw new Error('rest');
    expect(byPolicy(probe, 'village_boost')).toBeUndefined();
    // 같은 상태에서 다시 부르면 바뀌는 것이 없다
    expect(refreshVillageCandidates(def, structuredClone(probe))).toEqual({ removed: [], added: [] });
    // 직접 부른 결과는 없어진 박차를 알려 준다
    const again = structuredClone(s);
    again.research.target = 'rest';
    expect(refreshVillageCandidates(def, again).removed).toEqual([boost.uid]);
    // 사라진 후보로는 계획을 정할 수 없다
    expect(applyCommand(def, probe, { type: 'choosePlan', uids: [food.uid, boost.uid] })).toBeDefined();
    // 다시 목표를 정하면 박차가 새 uid로 돌아온다
    const back = run(def, probe, { type: 'setResearch', target: 'tent_repair' });
    expect(byPolicy(back, 'village_boost')).toBeDefined();
  });

  it('전략을 고르는 때가 아니면(진행 중·정산) 후보를 건드리지 않는다', () => {
    const def = noPersonEvents();
    const s = seasonNoTarget(def);
    const settled = structuredClone(s);
    settled.step = 'settlement';
    const before = structuredClone(settled.work.candidates);
    const t = run(def, settled, { type: 'setResearch', target: 'stone_spear' });
    expect(t.work.candidates).toEqual(before);
  });
});

describe('마을 일 카드의 실제 효과 (S1-c, §C4.1)', () => {
  const def = noPersonEvents();
  const s = run(def, seasonNoTarget(def), { type: 'setResearch', target: 'stone_spear' });

  it('아무것도 하지 않음: 마을 수확 +10% 하나 (같은 배율의 수확 스탯은 하나로)', () => {
    expect(villageEffects(def, s, bound(def, s, 'village_idle'))).toEqual([{ k: 'stat', stat: 'yield.gather', pct: 10 }]);
  });

  it('배급 줄이기: 배급 80% · 소비 −20% · 결속 −2 단계마다 (병 확률은 없다)', () => {
    expect(villageEffects(def, s, bound(def, s, 'village_ration'))).toEqual([{ k: 'ration', pct: 80, save: 20, cohesion: -2, per: 'stage' }]);
  });

  it('연구에 박차: 3명 · 연구 무리 3 → 6', () => {
    expect(villageEffects(def, s, bound(def, s, 'village_boost'))).toEqual([
      { k: 'crew', n: 3 },
      { k: 'boost', from: 3, to: 6 },
    ]);
  });

  it('장작 쌓기 3명 · 장작 +300kg, 의례 식량 −50kg · 가죽 −1 · 결속 +6, 망보기 2명 · 짐승 피해 −50%, 돌보기 2명 · 3명 낫게', () => {
    expect(villageEffects(def, s, bound(def, s, 'village_firewood'))).toEqual([
      { k: 'crew', n: 3 },
      { k: 'firewood', kg: 300 },
    ]);
    // 의례의 결속은 평소값(55)까지 (S1-e): 낮으면 +6, 평소값이면 "더 오르지 않음"
    const coh = s.cohesion;
    s.cohesion = 40;
    expect(villageEffects(def, s, bound(def, s, 'village_rite'))).toEqual([
      { k: 'food', kg: -50 },
      { k: 'goods', id: 'hide', n: -1 },
      { k: 'cohesion', delta: 6 },
    ]);
    s.cohesion = 55;
    expect(villageEffects(def, s, bound(def, s, 'village_rite'))).toContainEqual({ k: 'cohesion', delta: 0, full: true });
    s.cohesion = coh;
    expect(villageEffects(def, s, bound(def, s, 'village_watch'))).toEqual([
      { k: 'crew', n: 2 },
      { k: 'stat', stat: 'cache.raid', pct: -50 },
    ]);
    expect(villageEffects(def, s, bound(def, s, 'village_care'))).toEqual([
      { k: 'crew', n: 2 },
      { k: 'heal', n: 3 },
    ]);
  });

  it('1년차 마을 일: 장작 덧집은 공사(1/2), 그물 엮기는 채집 −15% · 그물 +1', () => {
    const y1 = structuredClone(ch1);
    const g = toFirstSeason(y1); // 계절 턴 상태지만 효과 목록은 데이터에서 나온다
    const shed = villageEffects(y1, g, bound(y1, g, 'firewood_stockpile'));
    expect(shed.some((e) => e.k === 'stat' && e.stat === 'yield.wood' && e.pct === 20)).toBe(true);
    const net = villageEffects(y1, g, bound(y1, g, 'net_making'));
    expect(net).toContainEqual({ k: 'stat', stat: 'yield.gather', pct: -15 });
    expect(net).toContainEqual({ k: 'goods', id: 'net', n: 1 });
  });
});

describe('연구를 이끄는 열쇠 사람 (S1-c: "○○는 이번 철 연구를 이끈다")', () => {
  it('돌창 손질은 사냥 우두머리가 이끈다 (미리보기에 보인다)', () => {
    const def = noPersonEvents();
    const s = run(def, seasonNoTarget(def), { type: 'setResearch', target: 'stone_spear' });
    const food = s.work.candidates.find((c) => c.policyId === 'season_camp_work')!;
    const idle = s.work.candidates.find((c) => findPolicy(def, c.policyId).idle)!;
    const pv = previewPlan(def, s, [food.uid, idle.uid]);
    expect(pv.research.cell).toBe('stone_spear');
    expect(s.people[pv.research.leader!]!.advisor?.seat).toBe('hunt_leader');
    expect(pv.research.crew).toBe(3);
  });
});
