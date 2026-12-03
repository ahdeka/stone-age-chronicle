// 발전 나무와 연구 (DESIGN.md §B3, §C3, S1-a). 3차 채팅 시험 플레이의 연구 장면을 재현하는 시험을 포함한다.

import { describe, expect, it } from 'vitest';
import { ch1, choose, finishMonth, keepAlive, newGame, passBriefing, pick, pickFood, run, springGame, STAY, toFirstSeason, tweakDef } from '../../test/fixtures';
import { findPolicy, stat } from '../index';
import { firstChoice, playTurn } from '../headless';
import { generateCandidates } from '../policy/candidates';
import { previewPlan } from '../policy/plan';
import { applyCommand } from '../core/reduce';
import { ensureTech, presetCellsDone, refreshTech } from './tech';
import { cellWork, findCell, peekCell } from './query';
import { branchNext, researchPath, targetUnavailable } from './path';
import { techView } from './view';
import type { ChapterDefinition, GameState, PolicyTemplate } from '../types';

const status = (s: GameState, id: string) => peekCell(s, id).status;
const progress = (s: GameState, id: string) => peekCell(s, id).progress;
const work = (def: ChapterDefinition, id: string) => cellWork(findCell(def, id));
const regen = (def: ChapterDefinition, s: GameState) => {
  refreshTech(def, s);
  s.work.candidates = generateCandidates(def, s);
};
const target = (def: ChapterDefinition, s: GameState, t: string) => run(def, s, { type: 'setResearch', target: t });
const researchEntry = (s: GameState) => s.work.plan.find((e) => e.slot === 'research');
/** 이번 턴을 끝내고 다음 턴으로 (결정은 첫 선택지) */
const finishAndNext = (def: ChapterDefinition, s: GameState) => {
  const done = finishMonth(def, s);
  return passBriefing(def, run(def, done, { type: 'nextMonth' }));
};
/** 인물 사건을 뺀 장 정의 (계절 턴 한가운데에서 멈추지 않게) */
const noPersonEvents = (fn?: (d: ChapterDefinition) => void) =>
  tweakDef((d) => {
    d.content.events = d.content.events.filter((e) => e.scope !== 'person');
    fn?.(d);
  });
/** 첫 계절 턴, 발전 나무와 연구는 처음 상태로 */
function freshSeason(def: ChapterDefinition, base: ChapterDefinition = def): GameState {
  const s = toFirstSeason(base);
  s.tech = {};
  s.research = { carry: 0 };
  ensureTech(def, s);
  regen(def, s);
  return s;
}

/** 효과 하나를 지금 상태에 적용한다 (사건 선택지처럼). amount는 칸 일의 비율 */
function gift(def: ChapterDefinition, s: GameState, id: string, amount: number): GameState {
  const d = tweakDef((x) => {
    x.content.events.push({ id: 't_gift', scope: 'scheduled', slots: ['briefing'], when: [], weight: 1, cooldown: 0, scene: { bg: '{camp}' }, options: [{ id: 'ok', effects: [{ type: 'tech', id, gift: amount, by: 'mora' }] }, { id: 'no', effects: [] }] });
  }, def);
  const next = structuredClone(s);
  if (applyCommand(d, next, { type: 'debug', debug: { op: 'forceEvent', eventId: 't_gift' } })) throw new Error('force');
  return choose(d, next, 'ok');
}

describe('칸 상태와 연구 목표', () => {
  it('처음: 갈래 첫 칸은 열림, 굴 다지기·끌개는 잠김. 연구는 후보가 아니고 "아무것도 하지 않음"이 늘 후보에 있다', () => {
    const s = springGame('t1');
    expect(['stone_spear', 'grinding_stone', 'tent_repair'].map((id) => status(s, id))).toEqual(['open', 'open', 'open']);
    expect(status(s, 'cave_fortify')).toBe('locked');
    expect(status(s, 'sled')).toBe('locked');
    expect(s.work.candidates.some((c) => findPolicy(ch1, c.policyId).slot === 'research')).toBe(false);
    expect(s.work.candidates.some((c) => findPolicy(ch1, c.policyId).idle)).toBe(true);
    expect(s.research).toEqual({ carry: 0 });
  });

  it('일의 양 = 칸 인원 × 철 (갈돌 2, 천막 보수 3, 굴 다지기 4)', () => {
    expect(work(ch1, 'grinding_stone')).toBe(2);
    expect(work(ch1, 'tent_repair')).toBe(3);
    expect(work(ch1, 'cave_fortify')).toBe(4);
  });

  it('1년차 한 달 = 연구 무리 1명 × 1/3: 목표가 없으면 연구 항목이 없고, 정하면 1명이 마을 살림에서 빠진다', () => {
    let s = springGame('t2');
    const free = previewPlan(ch1, s, [s.work.candidates.find((c) => findPolicy(ch1, c.policyId).slot === 'food')!.uid, s.work.candidates.find((c) => findPolicy(ch1, c.policyId).idle)!.uid]);
    expect(free.research.stop).toEqual({ reason: 'none' });
    expect(free.labor.research).toBe(0);
    // 3월(게임 첫 달)은 명령으로 목표를 정할 수 없다 (살아남기, S1-c). 규칙 시험이라 상태에 바로 넣는다
    expect(applyCommand(ch1, structuredClone(s), { type: 'setResearch', target: 'stone_spear' })).toBe('error.researchClosed');
    s.research.target = 'stone_spear';
    keepAlive(ch1, s);
    s = finishMonth(ch1, pickFood(ch1, s));
    const e = researchEntry(s)!;
    expect(e.bound.policyId).toBe('research_stone_spear');
    expect(e.bound.crew.length).toBe(1);
    // 열쇠 사람(사냥 우두머리)이 이끈다
    expect(s.people[e.bound.leaderId!]!.advisor?.seat).toBe('hunt_leader');
    expect(progress(s, 'stone_spear')).toBeCloseTo(1 / 3, 6);
    expect(status(s, 'stone_spear')).toBe('active');
  });

  it('4월 첫 갈래: 고른 갈래의 첫 칸이 첫 연구 목표가 되고 그 칸에 1/3 선물', () => {
    let s = springGame('fb');
    keepAlive(ch1, s);
    s = finishMonth(ch1, pickFood(ch1, s));
    s = run(ch1, s, { type: 'nextMonth' });
    expect(s.work.decision?.kind === 'event' && s.work.decision.eventId).toBe('first_branch');
    s = choose(ch1, s, 'home');
    expect(s.research.target).toBe('tent_repair');
    expect(progress(s, 'tent_repair')).toBeCloseTo(work(ch1, 'tent_repair') / 3, 6);
    expect(peekCell(s, 'tent_repair').gifted).toBeCloseTo(1, 6);
    expect(status(s, 'tent_repair')).toBe('active');
    // 한 번만
    expect(s.usedOnce).toContain('first_branch');
  });

  it('목표를 바꿔도 진척이 남는다 (바꾸는 대가는 없다)', () => {
    const def = noPersonEvents((d) => {
      d.tech.cells.find((c) => c.id === 'stone_spear')!.work = 10;
    });
    let s = freshSeason(def);
    s = target(def, s, 'stone_spear');
    s = finishAndNext(def, pick(def, s, 'season_camp_work'));
    expect(progress(s, 'stone_spear')).toBeCloseTo(3, 6);
    s = target(def, s, 'grinding_stone');
    keepAlive(def, s);
    s = finishAndNext(def, pick(def, s, 'season_camp_work'));
    expect(status(s, 'grinding_stone')).toBe('done');
    expect(progress(s, 'stone_spear')).toBeCloseTo(3, 6);
    s = target(def, s, 'stone_spear');
    keepAlive(def, s);
    s = finishMonth(def, pick(def, s, 'season_camp_work'));
    // 갈돌에서 넘긴 몫 (3 − 2) × 1/2 = 0.5도 붙는다
    expect(progress(s, 'stone_spear')).toBeCloseTo(3 + 3 + 0.5, 6);
  });

  it('잠긴 끌개를 목표로 하면 돌창 손질부터 채운다 (3차 기록: 돌창 손질 → 끌개 순으로 켜진다)', () => {
    const def = noPersonEvents();
    let s = freshSeason(def);
    s = target(def, s, 'sled');
    expect(researchPath(def, s, 'sled')).toEqual(['stone_spear', 'sled']);
    s.stores.goods['hide'] = 10;
    s = finishAndNext(def, pick(def, s, 'season_camp_work'));
    expect(status(s, 'stone_spear')).toBe('done');
    // 끌개에는 1년차 끌개 엮기의 선물만 있다 (연구 일은 한 철 한 칸)
    expect(progress(s, 'sled')).toBeCloseTo(peekCell(s, 'sled').gifted, 6);
    // 목표(끌개)는 그대로, 이제 길의 첫 칸이 끌개
    expect(s.research.target).toBe('sled');
    keepAlive(def, s);
    s.stores.goods['hide'] = 10;
    s = finishAndNext(def, pick(def, s, 'season_camp_work'));
    expect(status(s, 'sled')).toBe('done');
    expect(s.stores.goods['hide']).toBeLessThan(10); // 끌개 비용 가죽 2장
    // 목표 칸이 켜지면 목표가 빈다 (⓪단계)
    expect(s.research.target).toBeUndefined();
    const order = ['stone_spear', 'sled'].sort((a, b) => peekCell(s, a).doneMonth! - peekCell(s, b).doneMonth!);
    expect(order).toEqual(['stone_spear', 'sled']);
  });

  it('3차 기록의 고정 선택: 켜진 칸 순서가 돌창 손질(봄) → 끌개(여름) → 이삭 풀밭(겨울)', () => {
    // 이삭 풀밭은 콘텐츠에서 아직 준비 중 칸이라 이 시험 안에서만 엔진 칸으로 넣는다 (3명 × 2철 = 일 6, 갈돌 뒤).
    // 3차 기록: 갈돌은 1년차에 켜졌고, 2년차 봄에 끌개를 목표로(길: 돌창 손질부터), 가을에 이삭 풀밭을 목표로, 겨울은 저장분으로 버틴다
    const def = noPersonEvents((d) => {
      d.tech.planned = (d.tech.planned ?? []).filter((c) => c.id !== 'grain_meadow');
      d.tech.cells.push({ id: 'grain_meadow', branch: 'seed', order: 2, requires: { all: ['grinding_stone'] }, seasons: 2, crew: { adults: 3 }, unlocks: [{ kind: 'policy', id: 'season_camp_work' }], scene: { bg: '{camp}' } });
      d.content.policies.push({ ...d.content.policies.find((p) => p.id === 'research_tent_repair')!, id: 'research_grain_meadow', tech: 'grain_meadow' });
    });
    let s = freshSeason(def);
    presetCellsDone(def, s, [{ id: 'grinding_stone', workedMonths: [4, 5, 6] }]);
    expect(s.work.turn.firstMonth).toBe(13);
    // 봄: 끌개를 목표로 → 돌창 손질부터
    s = target(def, s, 'sled');
    s.stores.goods['hide'] = 10;
    keepAlive(def, s);
    s = finishAndNext(def, pick(def, s, 'season_camp_work'));
    // 여름: 목표 그대로 → 끌개
    s.stores.goods['hide'] = 10;
    keepAlive(def, s);
    s = finishAndNext(def, pick(def, s, 'season_camp_work'));
    // 가을: 목표가 비었다 → 이삭 풀밭 (한 철로는 다 못 채운다)
    expect(s.research.target).toBeUndefined();
    s = target(def, s, 'grain_meadow');
    keepAlive(def, s);
    s = finishAndNext(def, pick(def, s, 'season_camp_work'));
    expect(status(s, 'grain_meadow')).toBe('active');
    // 겨울: 저장분으로 버틴다 (남는 손이 연구에 붙는다)
    expect(s.work.turn.firstMonth).toBe(22);
    keepAlive(def, s);
    regen(def, s);
    s = finishMonth(def, pick(def, s, 'winter_stores'));
    const done = ['stone_spear', 'sled', 'grain_meadow'].map((id) => ({ id, month: peekCell(s, id).doneMonth! }));
    expect(done.every((d) => d.month !== undefined)).toBe(true);
    expect([...done].sort((a, b) => a.month - b.month).map((d) => d.id)).toEqual(['stone_spear', 'sled', 'grain_meadow']);
    // 켜진 철: 봄(13~15) · 여름(16~18) · 겨울(22~24)
    expect(done.map((d) => Math.floor((d.month - 13) / 3))).toEqual([0, 1, 3]);
  });

  it('⓪ 갈래별 추천 칸은 그 갈래에서 다음에 채울 칸 (order가 가장 낮은 켜지지 않은 칸, 진척은 보지 않는다)', () => {
    const def = noPersonEvents();
    const s = freshSeason(def);
    expect(branchNext(def, s, 'hunt_water')).toBe('stone_spear');
    expect(branchNext(def, s, 'home')).toBe('tent_repair');
    // 뒤 칸에 진척이 더 많아도 앞 칸
    s.tech['sled']!.progress = 2;
    expect(branchNext(def, s, 'hunt_water')).toBe('stone_spear');
    Object.assign(s.tech['stone_spear']!, { status: 'done', progress: work(def, 'stone_spear') });
    expect(branchNext(def, s, 'hunt_water')).toBe('sled');
    Object.assign(s.tech['sled']!, { status: 'done', progress: work(def, 'sled') });
    expect(branchNext(def, s, 'hunt_water')).toBeUndefined();
  });

  it('갈래 끝의 길: 앞 칸 중 진척이 가장 많은 칸 (같으면 앞 칸)', () => {
    const def = tweakDef((d) => {
      d.tech.cells.push({ id: 't_mid', branch: 'hunt_water', order: 2, requires: { all: [] }, seasons: 1, crew: { adults: 3 }, unlocks: [{ kind: 'policy', id: 'season_camp_work' }], scene: { bg: '{camp}' } });
    });
    const s = springGame('p1', def);
    ensureTech(def, s);
    expect(researchPath(def, s, 'sled')).toEqual(['stone_spear', 'sled']);
    s.tech['t_mid']!.progress = 1;
    refreshTech(def, s);
    expect(researchPath(def, s, 'sled')).toEqual(['t_mid', 'sled']);
  });
});

describe('한 철에 하나, 넘김 절반, 가속 하나 (§C3.1)', () => {
  it('박차 + 1철짜리 목표: 그 철에 켜지고 남은 일의 절반만 넘긴다. 넘긴 몫이 붙은 철에도 켜지는 칸은 하나', () => {
    const def = noPersonEvents();
    let s = freshSeason(def);
    s = target(def, s, 'stone_spear');
    regen(def, s);
    // 연구 3명 + 박차 3명 = 6 → 돌창 손질(3) 켜짐, 남은 3의 절반 1.5 넘김
    s = finishMonth(def, pick(def, s, 'season_camp_work', 'village_boost'));
    expect(status(s, 'stone_spear')).toBe('done');
    expect(s.research.carry).toBeCloseTo(1.5, 6);
    // 남은 몫은 같은 철에 다른 칸으로 가지 않는다
    expect(progress(s, 'grinding_stone')).toBe(0);
    expect(progress(s, 'tent_repair')).toBe(0);
    s = passBriefing(def, run(def, s, { type: 'nextMonth' }));
    s = target(def, s, 'grinding_stone');
    keepAlive(def, s);
    // 넘긴 1.5 + 3명 = 4.5 → 갈돌(2) 켜짐, 남은 2.5의 절반 1.25
    s = finishMonth(def, pick(def, s, 'season_camp_work'));
    expect(status(s, 'grinding_stone')).toBe('done');
    expect(peekCell(s, 'grinding_stone').log.map((l) => l.kind)).toEqual(['carry', 'work']);
    expect(s.research.carry).toBeCloseTo(1.25, 6);
    expect(status(s, 'tent_repair')).toBe('open');
  });

  it('박차와 저장분 버티기를 겹쳐도 가속은 하나 (3 + 3 = 6, 9가 아니다)', () => {
    const def = noPersonEvents((d) => {
      d.tech.cells.find((c) => c.id === 'stone_spear')!.work = 20;
    });
    let s = freshSeason(def);
    for (let i = 0; i < 3; i++) {
      keepAlive(def, s);
      s = finishAndNext(def, pick(def, s, 'season_camp_work'));
    }
    expect(s.work.turn.firstMonth).toBe(22); // 2년차 겨울 (12월)
    s = target(def, s, 'stone_spear');
    keepAlive(def, s);
    regen(def, s);
    expect(s.work.candidates.find((c) => c.policyId === 'winter_stores')?.hint).toBe('sure');
    const pv = previewPlan(def, s, [s.work.candidates.find((c) => c.policyId === 'winter_stores')!.uid, s.work.candidates.find((c) => c.policyId === 'village_boost')!.uid]);
    expect(pv.research.boost).toBe(3);
    expect(pv.research.work).toBeCloseTo(6, 6);
    const a = finishMonth(def, pick(def, s, 'winter_stores', 'village_boost'));
    expect(progress(a, 'stone_spear')).toBeCloseTo(6, 6);
    expect(a.work.maxHunger).toBe(1); // 배급 90%
    // 저장분 버티기만: 3 + 3
    const b = finishMonth(def, pick(def, s, 'winter_stores'));
    expect(progress(b, 'stone_spear')).toBeCloseTo(6, 6);
  });

  it('쉰다: 연구 무리 0, 진척은 남고, 그 사람들은 마을 살림에 든다 (기록만, 관계는 S2)', () => {
    const def = noPersonEvents();
    let s = freshSeason(def);
    s = target(def, s, 'stone_spear');
    s = finishAndNext(def, pick(def, s, 'season_camp_work'));
    // 돌창 손질 3 = 3명 × 1철 → 켜졌다. 다음 목표 천막 보수에서 쉰다
    s = target(def, s, 'tent_repair');
    s = gift(def, s, 'tent_repair', 1 / 3);
    const before = progress(s, 'tent_repair');
    s = target(def, s, 'rest');
    keepAlive(def, s);
    const pv = previewPlan(def, s, [s.work.candidates.find((c) => c.policyId === 'season_camp_work')!.uid, s.work.candidates.find((c) => findPolicy(def, c.policyId).idle)!.uid]);
    expect(pv.research.stop).toEqual({ reason: 'rest' });
    expect(pv.labor.research).toBe(0);
    s = finishMonth(def, pick(def, s, 'season_camp_work'));
    expect(researchEntry(s)).toBeUndefined();
    expect(progress(s, 'tent_repair')).toBeCloseTo(before, 6);
    expect(s.counters['research.rest']).toBe(1);
  });
});

describe('인원: 연구 무리가 먼저 준다, 열쇠 사람', () => {
  const grab = (n: number): PolicyTemplate => ({ ...STAY, id: 'test_grab', crew: { min: n, max: n, keepHome: 0, atHome: true } });

  it('식량·마을 일이 사람을 먼저 갖고 연구 무리는 남는 만큼 (3 → 1 → 0이면 멈춤)', () => {
    const def = noPersonEvents();
    const s = freshSeason(def);
    s.research.target = 'tent_repair';
    s.stores.goods['hide'] = 10;
    const total = previewPlan(def, s, []).labor.total;
    const try1 = (n: number) => {
      const d2 = tweakDef((d) => {
        d.content.policies.push({ ...grab(n), turn: 'any' });
      }, def);
      const x = structuredClone(s);
      regen(d2, x);
      const uids = [x.work.candidates.find((c) => c.policyId === 'test_grab')!.uid, x.work.candidates.find((c) => findPolicy(d2, c.policyId).idle)!.uid];
      return previewPlan(d2, x, uids);
    };
    expect(try1(total - 5).research.crew).toBe(3);
    const one = try1(total - 1);
    expect(one.research.crew).toBe(1);
    expect(one.labor.food + one.labor.job + one.labor.research + one.labor.village).toBe(one.labor.total);
    const none = try1(total);
    expect(none.research.crew).toBe(0);
    expect(none.research.stop).toEqual({ reason: 'crew', cell: 'tent_repair', n: total });
    expect(none.entries.some((e) => e.slot === 'research')).toBe(false);
  });

  it('열쇠 사람이 다른 전략을 이끌면 fallback이 연구를 이끌고, fallback도 없으면 멈춘다', () => {
    const def = noPersonEvents((d) => {
      d.content.policies.push({ ...STAY, id: 'test_healer', turn: 'any', leader: { seat: 'seed', ailing: false } });
    });
    let s = freshSeason(def);
    // 돌창 손질: 바위(사냥 우두머리)가 사냥을 이끌면 이끼(장인)가 대신
    s = target(def, s, 'stone_spear');
    const uidOf = (id: string) => s.work.candidates.find((c) => c.policyId === id)!.uid;
    const idle = s.work.candidates.find((c) => findPolicy(def, c.policyId).idle)!.uid;
    const hunt = previewPlan(def, s, [uidOf('season_forest_hunt'), idle]);
    const r = hunt.entries.find((e) => e.slot === 'research')!;
    expect(s.people[r.bound.leaderId!]!.advisor?.seat).toBe('artisan');
    // 갈돌: 노을(약초꾼)만 이끈다 → 노을이 다른 일을 이끌면 멈춘다
    s = target(def, s, 'grinding_stone');
    regen(def, s);
    const busy = previewPlan(def, s, [s.work.candidates.find((c) => c.policyId === 'test_healer')!.uid, s.work.candidates.find((c) => findPolicy(def, c.policyId).idle)!.uid]);
    expect(busy.research.stop).toMatchObject({ reason: 'person', cell: 'grinding_stone', person: 'asha', policy: 'test_healer' });
  });

  it('시작 비용이 모자라면 목표로 둘 수는 있지만 진척하지 않는다 (천막 보수: 가죽 6장)', () => {
    const def = noPersonEvents();
    let s = freshSeason(def);
    s = target(def, s, 'tent_repair');
    s.stores.goods['hide'] = 4;
    const idle = s.work.candidates.find((c) => findPolicy(def, c.policyId).idle)!.uid;
    const food = s.work.candidates.find((c) => c.policyId === 'season_camp_work')!.uid;
    expect(previewPlan(def, s, [food, idle]).research.stop).toEqual({ reason: 'cost', cell: 'tent_repair' });
    s.stores.goods['hide'] = 7;
    const a = pick(def, s, 'season_camp_work');
    expect(a.stores.goods['hide']).toBe(1);
    expect(peekCell(a, 'tent_repair').costPaid).toBe(true);
  });
});

describe('마을 일 (§C4)', () => {
  it('식량 + 마을 일 하나를 골라야 한다. 마을 일 둘, 마을 일만은 안 된다', () => {
    const def = noPersonEvents();
    const s = freshSeason(def);
    const food = s.work.candidates.find((c) => c.policyId === 'season_camp_work')!.uid;
    const villages = s.work.candidates.filter((c) => findPolicy(def, c.policyId).slot === 'village').map((c) => c.uid);
    expect(villages.length).toBeGreaterThanOrEqual(2);
    expect(previewPlan(def, s, [food]).error).toBe('error.planNeedsVillage');
    expect(previewPlan(def, s, [food, villages[0]!, villages[1]!]).error).toBe('error.planTooManyVillage');
    expect(previewPlan(def, s, [villages[0]!]).error).toBe('error.planNeedsFood');
    // 카드는 최대 5장: 4장 + 아무것도 하지 않음(맨 끝)
    expect(villages.length).toBeLessThanOrEqual(5);
    expect(findPolicy(def, s.work.candidates.filter((c) => findPolicy(def, c.policyId).slot === 'village').at(-1)!.policyId).idle).toBe(true);
  });

  it('장작 쌓기: 3명이 마을 일, 인원 합 = 일할 사람, 한 철 장작 +300kg', () => {
    const def = noPersonEvents();
    const s = freshSeason(def);
    s.research.target = 'stone_spear';
    s.stores.firewood = 0;
    regen(def, s);
    const food = s.work.candidates.find((c) => c.policyId === 'season_camp_work')!.uid;
    const job = s.work.candidates.find((c) => c.policyId === 'village_firewood')!.uid;
    const pv = previewPlan(def, s, [food, job]);
    expect(pv.labor.job).toBe(3);
    expect(pv.labor.research).toBe(3);
    expect(pv.labor.food + pv.labor.job + pv.labor.research + pv.labor.village).toBe(pv.labor.total);
    const a = finishMonth(def, pick(def, s, 'season_camp_work', 'village_firewood'));
    expect(a.work.ledger.filter((l) => l.res === 'firewood' && l.source === 'policy.village_firewood').reduce((x, l) => x + l.delta, 0)).toBe(300);
  });

  it('"아무것도 하지 않음": 마을 살림 수확 +10% (예전 "발전하지 않는다"), 연구는 계속된다', () => {
    const def = noPersonEvents();
    let s = freshSeason(def);
    s = target(def, s, 'stone_spear');
    const a = pick(def, s, 'season_camp_work');
    expect(stat(def, a, 'yield.gather')).toBeGreaterThan(stat(def, pick(def, s, 'season_camp_work', 'village_firewood'), 'yield.gather'));
    expect(researchEntry(a)).toBeDefined();
  });

  it('1년차 큰 일은 식량 + 마을 일 두 칸을 쓰고, 연구 무리는 남는다', () => {
    const s = newGame('m1'); // 숨은 늦가을 시작: 순록 떼가 지나간다
    s.research.target = 'stone_spear';
    keepAlive(ch1, s);
    regen(ch1, s);
    const big = s.work.candidates.find((c) => c.policyId === 'reindeer_big_hunt');
    expect(big).toBeDefined();
    const idle = s.work.candidates.find((c) => findPolicy(ch1, c.policyId).idle)!.uid;
    expect(previewPlan(ch1, s, [big!.uid, idle]).error).toBe('error.planMajorAlone');
    const pv = previewPlan(ch1, s, [big!.uid]);
    expect(pv.error).toBeUndefined();
    expect(pv.entries.map((e) => e.slot)).toEqual(['major', 'research']);
  });
});

describe('선물, 건너뛰기, 갈래 끝', () => {
  it('선물은 칸 일의 절반까지 (효과 값은 칸 일의 비율)', () => {
    let s = gift(ch1, springGame('g1'), 'grinding_stone', 0.8);
    expect(progress(s, 'grinding_stone')).toBeCloseTo(0.5 * work(ch1, 'grinding_stone'), 6);
    s = gift(ch1, s, 'grinding_stone', 0.3);
    expect(progress(s, 'grinding_stone')).toBeCloseTo(0.5 * work(ch1, 'grinding_stone'), 6);
    expect(peekCell(s, 'grinding_stone').log.filter((l) => l.kind === 'gift')).toEqual([{ kind: 'gift', by: 'mora', amount: 1, month: s.month }]);
  });

  it('건너뛰기: 선물을 받은 칸은 앞 칸이 비어도 열리고 바로 채운다 (굴 다지기)', () => {
    const s = gift(ch1, springGame('g3'), 'cave_fortify', 0.5);
    expect(status(s, 'tent_repair')).toBe('open');
    expect(status(s, 'cave_fortify')).toBe('active');
    expect(researchPath(ch1, s, 'cave_fortify')).toEqual(['cave_fortify']);
  });

  it('갈래 끝은 선물을 받아도 앞 칸이 켜지기 전에는 잠겨 있다 (안 A)', () => {
    let s = gift(ch1, springGame('g4'), 'sled', 0.5);
    expect(status(s, 'sled')).toBe('locked');
    expect(progress(s, 'sled')).toBeCloseTo(0.5 * work(ch1, 'sled'), 6);
    expect(researchPath(ch1, s, 'sled')).toEqual(['stone_spear', 'sled']);
    s.tech['stone_spear']!.status = 'done';
    refreshTech(ch1, s);
    expect(status(s, 'sled')).toBe('active');
  });

  it('굴 다지기는 천막 보수가 켜졌거나 바위굴에 살면 열린다', () => {
    const s = springGame('g5');
    s.shelter.kind = 'rock_cave';
    refreshTech(ch1, s);
    expect(status(s, 'cave_fortify')).toBe('open');
  });
});

describe('굴 다지기 / 야영지 다지기 (S2-c3: 연구 후보 조건, 쌍둥이 칸)', () => {
  const withTent = (s: GameState) => {
    s.shelter.kind = 'tent';
    s.tech['tent_repair'] = { ...peekCell(s, 'tent_repair'), status: 'done', progress: work(ch1, 'tent_repair') };
    refreshTech(ch1, s);
    return s;
  };

  it('천막에 살면 집 둘째 칸은 야영지 다지기, 굴 다지기는 목표로 고를 수 없다', () => {
    const s = withTent(freshSeason(ch1));
    expect(s.shelter.kind).toBe('tent');
    expect(branchNext(ch1, s, 'home')).toBe('camp_fortify');
    expect(researchPath(ch1, s, 'pit_house')).toEqual(['camp_fortify', 'pit_house']);
    expect(applyCommand(ch1, structuredClone(s), { type: 'setResearch', target: 'cave_fortify' })).toBe('error.cellUnavailable');
    // 나무 화면에는 그 자리에 칸 하나만
    const home2 = techView(ch1, s).cells.filter((c) => c.branch === 'home' && c.order === 2);
    expect(home2.map((c) => c.id)).toEqual(['camp_fortify']);
  });

  it('바위굴에 살면 굴 다지기, 움집의 길도 굴 다지기로', () => {
    const s = withTent(freshSeason(ch1));
    s.shelter.kind = 'rock_cave';
    expect(branchNext(ch1, s, 'home')).toBe('cave_fortify');
    expect(researchPath(ch1, s, 'pit_house')).toEqual(['cave_fortify', 'pit_house']);
    expect(applyCommand(ch1, structuredClone(s), { type: 'setResearch', target: 'camp_fortify' })).toBe('error.cellUnavailable');
    expect(techView(ch1, s).cells.filter((c) => c.branch === 'home' && c.order === 2).map((c) => c.id)).toEqual(['cave_fortify']);
  });

  it('굴 다지기를 연구하다 굴을 떠나면 다음 턴 시작에 목표가 풀리고 진척은 남는다', () => {
    const def = noPersonEvents();
    let s = withTent(freshSeason(def));
    s.shelter.kind = 'rock_cave';
    s = target(def, s, 'cave_fortify');
    s.tech['cave_fortify']!.progress = 1;
    refreshTech(def, s);
    s.shelter.kind = 'tent';
    keepAlive(def, s);
    s = finishMonth(def, pickFood(def, s));
    expect(s.step).toBe('settlement');
    // 턴 중에 거처가 바뀐 턴: 일을 붙이지 않는다
    expect(progress(s, 'cave_fortify')).toBe(1);
    const next = run(def, s, { type: 'nextMonth' });
    expect(next.research.target).toBeUndefined();
    expect(progress(next, 'cave_fortify')).toBe(1);
    expect(next.work.reports.flatMap((r) => r.lines).some((l) => l.key === 'line.research.dropped')).toBe(true);
  });

  it('움집을 목표로 두면 굴을 떠나도 목표는 남고 길만 야영지 다지기로 바뀐다', () => {
    const s = withTent(freshSeason(ch1));
    s.shelter.kind = 'rock_cave';
    const t = target(ch1, s, 'pit_house');
    expect(researchPath(ch1, t, 'pit_house')[0]).toBe('cave_fortify');
    t.shelter.kind = 'tent';
    expect(targetUnavailable(ch1, t)).toBeUndefined();
    expect(researchPath(ch1, t, 'pit_house')[0]).toBe('camp_fortify');
  });

  it('야영지 다지기: 천막 장작 ×0.85, 굴에서는 효과 없음 (켜진 칸은 남는다)', () => {
    const s = withTent(freshSeason(ch1));
    const before = stat(ch1, s, 'firewood.burnMul');
    s.tech['camp_fortify'] = { ...peekCell(s, 'camp_fortify'), status: 'done', progress: work(ch1, 'camp_fortify') };
    expect(stat(ch1, s, 'firewood.burnMul')).toBeCloseTo(before * 0.85, 6);
    s.shelter.kind = 'rock_cave';
    expect(stat(ch1, s, 'firewood.burnMul')).toBeCloseTo(before, 6);
    // 움집의 앞 칸은 둘 중 어느 것이든
    refreshTech(ch1, s);
    expect(status(s, 'pit_house')).toBe('open');
  });
});

describe('신석기 (S2-b: 세 과제)', () => {
  it('갈래 둘의 끝이 켜져도 신석기가 아니다 (깃발 · 결말 없음)', () => {
    const def = tweakDef((d) => {
      d.content.events = d.content.events.filter((e) => e.scope !== 'person');
    });
    const s = springGame('n1', def);
    for (const id of ['stone_spear', 'sled', 'tent_repair']) Object.assign(s.tech[id]!, { status: 'done', progress: work(def, id) });
    refreshTech(def, s);
    s.tech['village']!.progress = work(def, 'village') - 1 / 3; // 1년차 한 달 = 1명 × 1/3, 남은 몫을 채운다
    refreshTech(def, s);
    s.research.target = 'village'; // 게임 첫 달이라 명령 대신 상태에 (S1-c)
    const e = finishMonth(def, pickFood(def, s));
    expect(status(e, 'village')).toBe('done');
    expect(e.flags['neolithic']).toBeUndefined();
    expect(e.step).toBe('settlement');
    expect(e.ending).toBeUndefined();
  });
});

describe('예전 지식의 흡수, 쿨다운, 운반', () => {
  it('칸 상태가 없던 세이브: 1년차 겨울 준비(끌개 엮기, 저장 구덩이)를 마쳤으면 그 칸에 절반 선물, 다 못 마쳤으면 없음', () => {
    const s = springGame('a1');
    s.tech = {};
    s.knowledge.progress['sled'] = 1;
    s.knowledge.has.push('storage_pit');
    ensureTech(ch1, s);
    expect(progress(s, 'sled')).toBe(0);
    expect(progress(s, 'cave_fortify')).toBeCloseTo(0.5 * work(ch1, 'cave_fortify'), 6);
    expect(status(s, 'cave_fortify')).toBe('active');
    s.tech = {};
    s.knowledge.has.push('sled');
    ensureTech(ch1, s);
    expect(progress(s, 'sled')).toBeCloseTo(0.5 * work(ch1, 'sled'), 6);
    expect(status(s, 'sled')).toBe('locked'); // 갈래 끝은 앞 칸 전에는 잠김
  });

  it('쿨다운은 턴 단위: N턴 뒤에 다시 나온다 (계절 턴에서 2 = 한 철 쉼)', () => {
    const def = noPersonEvents((d) => {
      d.content.policies.find((p) => p.id === 'season_forest_hunt')!.cooldown = 2;
      delete d.content.policies.find((p) => p.id === 'season_forest_hunt')!.leader;
    });
    let s = freshSeason(def);
    s = finishAndNext(def, pick(def, s, 'season_forest_hunt'));
    expect(s.work.candidates.some((c) => c.policyId === 'season_forest_hunt')).toBe(false);
    keepAlive(def, s);
    s = finishAndNext(def, pick(def, s, 'season_camp_work'));
    expect(s.work.candidates.some((c) => c.policyId === 'season_forest_hunt')).toBe(true);
  });

  it('계절 턴에 두고 온 고기는 이 철의 결과에 한 줄 (말리는 법도 짐꾼도 없을 때)', () => {
    const def = noPersonEvents((d) => {
      d.balance.stats['carry.perPerson'] = 1;
      d.balance.carry.portersMaxDays = 0;
    });
    const s0 = freshSeason(def, ch1);
    s0.knowledge.has = s0.knowledge.has.filter((k) => k !== def.balance.carry.dryKnowledge);
    const s = finishMonth(def, pick(def, s0, 'season_forest_hunt'));
    const line = s.work.reports.at(-1)!.lines.find((l) => l.key === 'line.season.leftBehind');
    expect(line).toBeDefined();
    expect(Number(line!.params!['kg'])).toBeGreaterThan(0);
    expect(s.work.cohesionBy?.['leftover.abandon'] ?? 0).toBe(0);
  });

  it('1년차 겨울 준비를 마치면 그 칸에 절반 (저장 구덩이 → 굴 다지기 칸). 이 마을 일은 계절 턴에 나오지 않는다', () => {
    const s = springGame('w1');
    s.knowledge.progress['storage_pit'] = 3;
    const e = finishMonth(ch1, pickFood(ch1, s));
    expect(e.knowledge.has).toContain('storage_pit');
    expect(progress(e, 'cave_fortify')).toBeCloseTo(0.5 * work(ch1, 'cave_fortify'), 6);
    expect(peekCell(e, 'cave_fortify').log.at(-1)!.kind).toBe('gift');
    const y2 = toFirstSeason();
    expect(y2.work.candidates.some((c) => ['make_sled', 'cave_fortify'].includes(c.policyId))).toBe(false);
  });

  it('돌창 손질이 켜지면 들소 몰이가 1년차 겨울 달 턴에도 나온다', () => {
    const s = newGame('w2'); // 숨은 늦가을 시작: 11월
    s.tech['stone_spear']!.status = 'done';
    refreshTech(ch1, s);
    regen(ch1, s);
    expect(s.work.candidates.some((c) => c.policyId === 'bison_drive')).toBe(true);
    const e = finishMonth(ch1, pick(ch1, s, 'bison_drive'));
    // 상순에 한 번만 몬다 (사냥 한 번 = 고기 짐 한 줄)
    expect(e.work.ledger.filter((l) => l.source.startsWith('catch.') && l.res === 'haul').length).toBeLessThanOrEqual(1);
  });

  it('짐꾼 몫: 천막 보수(물가 야영) +25%, 끌개 +50% (시험값)', () => {
    const s = springGame('p1');
    expect(stat(ch1, s, 'carry.porterMul')).toBe(1);
    s.tech['tent_repair']!.status = 'done';
    expect(stat(ch1, s, 'carry.porterMul')).toBeCloseTo(1.25, 6);
    s.tech['sled']!.status = 'done';
    expect(stat(ch1, s, 'carry.porterMul')).toBeCloseTo(1.75, 6);
  });

  it('헤드리스: 1년차 + 2년(20턴)을 첫 후보로 끝까지 돈다 (4월 첫 갈래 목표로 칸이 켜진다)', () => {
    const s = springGame('h1');
    let turns = 0;
    for (; turns < 20 && s.step !== 'ended'; turns++) {
      if (s.step === 'settlement') applyCommand(ch1, s, { type: 'nextMonth' });
      keepAlive(ch1, s);
      playTurn(ch1, s, firstChoice);
    }
    expect(turns).toBe(20);
    expect(s.work.turn.kind).toBe('season');
    expect(Object.values(s.tech).some((c) => c.status === 'done')).toBe(true);
  });
});
