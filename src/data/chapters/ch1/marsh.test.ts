// 늪가 5-B (S2-e-3, docs/plan/s2-e.md §4): 요구 · 누이 · 산하 장면 · 맞섬 · 약탈 · 적.
// 조건은 2년차 봄 상태(toFirstSeason)를 고쳐 대어 보고, 선택은 forceEvent로 사건을 열어 실제로 고른다.
// 판정 결과는 늪가의 숨은 힘을 정해 두고(NeighborState.power) 정한다: 0이면 언제나 큰 성공, 40이면 언제나 큰 실패.

import { describe, expect, it } from 'vitest';
import { ch1, choose, finishMonth, keepAlive, pickFood, passBriefing, run, toFirstSeason } from '../../../test/fixtures';
import { allTrue } from '../../../engine/conditions/evaluate';
import { findEvent } from '../../../engine/core/lookup';
import { applyEffects } from '../../../engine/effects/apply';
import { runCtx } from '../../../engine/month/month';
import { margin } from '../../../engine/outcome/tier';
import { dailyFoodTotal, eventText, optionStatuses, totalKg, type GameState } from '../../../engine';
import { stat } from '../../../engine/stats/stats';
import { ch1MarshFight } from './balance';

const when = (s: GameState, id: string) => allTrue(ch1, s, findEvent(ch1, id).when);
const mf = (s: GameState) => s.neighbors['marsh_folk']!;
const shown = (s: GameState, id: string) => optionStatuses(ch1, s, findEvent(ch1, id), {}).map((o) => o.option.id);

/** 2년차 봄 계절 턴, 전략 고르기 단계. 갈대호수는 교역 중 · 혼인을 방금 미룬 상태로 묶어 둬(협력 관계 아님) 갈대호수 사건이 끼지 않게 한다 */
function spring(patch: Partial<GameState['neighbors'][string]> = {}): GameState {
  const s = toFirstSeason();
  Object.assign(s.neighbors['reed_lake']!, { met: true, standing: 'trade', stage: 'postponed', favor: 2, grudge: 0 });
  s.flags['opportunity.reed_lake_postponed'] = s.month;
  Object.assign(mf(s), patch);
  return s;
}
function force(s: GameState, eventId: string): GameState {
  return run(ch1, s, { type: 'debug', debug: { op: 'forceEvent', eventId } } as never);
}
/** 다음 턴의 전략 고르기까지 (넉넉히 채움) */
function nextTurn(s: GameState): GameState {
  const t = run(ch1, s, { type: 'nextMonth' });
  keepAlive(ch1, t);
  return passBriefing(ch1, t);
}

describe('① 늪가의 요구 — 언제 오는가', () => {
  it('만나지 않았고, 넘침이면 게임 달 19부터 가을 · 겨울에 · 넘침이 없어도 28(3년차 여름)부터. 만났으면 오지 않는다', () => {
    const s = spring();
    s.neighborVisit.overflow = true;
    expect(when(s, 'marsh_demand')).toBe(false); // 2년차 봄
    s.month = 16; // 2년차 여름: 넘침이어도 가을 · 겨울만
    expect(when(s, 'marsh_demand')).toBe(false);
    s.month = 19; // 2년차 가을
    expect(when(s, 'marsh_demand')).toBe(true);
    s.neighborVisit.overflow = false;
    expect(when(s, 'marsh_demand')).toBe(false);
    s.month = 25; // 3년차 봄
    expect(when(s, 'marsh_demand')).toBe(false);
    s.month = 28; // 3년차 여름
    expect(when(s, 'marsh_demand')).toBe(true);
    s.month = 31; // 3년차 가을
    expect(when(s, 'marsh_demand')).toBe(true);
    s.month = 34; // 3년차 겨울
    expect(when(s, 'marsh_demand')).toBe(true);
    mf(s).met = true;
    expect(when(s, 'marsh_demand')).toBe(false);
  });

  it('선택지: 나눈다 · 쫓아낸다 · 맞선다, 울타리(굴 · 야영지 다지기)가 있을 때만 울타리 안. 맞선다 · 울타리는 "결과를 알 수 없다"', () => {
    const s = spring();
    expect(shown(s, 'marsh_demand')).toEqual(['share', 'drive_off', 'confront']);
    s.tech['cave_fortify'] = { ...(s.tech['cave_fortify'] ?? { progress: 0 }), status: 'done' } as never;
    expect(shown(s, 'marsh_demand')).toEqual(['share', 'drive_off', 'confront', 'fence']);
    const hints = Object.fromEntries(optionStatuses(ch1, s, findEvent(ch1, 'marsh_demand'), {}).map((o) => [o.option.id, o.hint]));
    expect(hints).toEqual({ share: 'sure', drive_off: 'fair', confront: 'unknown', fence: 'unknown' });
  });

  it('힘 = 성인 × 0.5 + 결속(단단함 +2 · 무너짐 −1) + 이번 계절 망보기 +2 − 늪가 숨은 힘, 울타리는 +3', () => {
    const s = spring({ power: 9 });
    const ev = findEvent(ch1, 'marsh_demand');
    const confront = ev.options.find((o) => o.id === 'confront')!.activity!;
    const fence = ev.options.find((o) => o.id === 'fence')!.activity!;
    const ctx = { crew: [], actors: {} };
    const base = (x: GameState) => margin(ch1, x, confront, ctx);
    s.cohesion = 50;
    const m = base(s);
    s.cohesion = 80;
    expect(base(s) - m).toBe(ch1MarshFight.cohesion.firm);
    s.cohesion = 30; // 흔들림 0
    expect(base(s)).toBe(m);
    s.cohesion = 10;
    expect(base(s) - m).toBe(ch1MarshFight.cohesion.broken);
    s.cohesion = 50;
    expect(margin(ch1, s, fence, ctx) - m).toBe(ch1MarshFight.fence);
    mf(s).power = 8;
    expect(base(s) - m).toBe(1);
    // 망보기: 깃발이 이번 계절에 섰을 때만 (깃발은 지워지지 않는다)
    s.flags['watch'] = s.month;
    expect(base(s) - margin(ch1, { ...s, flags: {} }, confront, ctx)).toBe(ch1MarshFight.watch);
    s.flags['watch'] = s.month - 6;
    expect(base(s)).toBe(margin(ch1, { ...s, flags: {} }, confront, ctx));
  });
});

/** 저장분을 d일치로 맞춘다 (묶음마다 같은 비율) */
function setDays(s: GameState, d: number): void {
  const k = (d * dailyFoodTotal(ch1, s)) / totalKg(s.stores.food);
  for (const l of s.stores.food) l.kg *= k;
}
const textKey = (s: GameState, id: string) => eventText(ch1, s, findEvent(ch1, id), {}).key;

describe('요구의 두 얼굴 (e-3b): 저장분이 넘치면 식량, 아니면 사냥터', () => {
  const minDays = ch1.balance.neighbors.overflow.minDays;
  it('30일치 이상이면 식량 얼굴(반을 나눠 준다), 아래면 사냥터 얼굴(사냥터를 나눠 준다) — 본문 · 선택지가 바뀐다', () => {
    const s = spring();
    setDays(s, minDays + 10);
    expect(textKey(s, 'marsh_demand')).toBe('event.marsh_demand.text');
    expect(shown(s, 'marsh_demand')).toEqual(['share', 'drive_off', 'confront']);
    setDays(s, minDays - 5);
    expect(textKey(s, 'marsh_demand')).toBe('event.marsh_demand.text.grounds');
    expect(shown(s, 'marsh_demand')).toEqual(['share_grounds', 'drive_off', 'confront']);
    const o = findEvent(ch1, 'marsh_demand').options.find((x) => x.id === 'share_grounds')!;
    expect(o.tags).toEqual(['share']);
    expect(o.hint).toBe('sure');
  });

  it('사냥터를 나눠 주면 식량은 그대로 · 만남 · owed, 다음 계절 턴 4번 동안 사냥 배율 × (1 − cut), 그 뒤 1. 누이는 사냥터 빚을 갚으러 온다', () => {
    const s = spring();
    setDays(s, minDays - 5);
    const before = totalKg(s.stores.food);
    let t = choose(ch1, force(s, 'marsh_demand'), 'share_grounds');
    expect(totalKg(t.stores.food)).toBeCloseTo(before, 6);
    expect(mf(t)).toMatchObject({ met: true, stage: 'owed', favor: 2 });
    const keys = t.work.reports.flatMap((r) => r.lines).map((l) => l.key);
    expect(keys).toContain('event.marsh_demand.res.share_grounds');
    const g = ch1MarshFight.huntGrounds;
    const mul = 1 - g.cut;
    // 이번 턴(남은 달)에는 꺼져 있고 다음 턴부터 turns번 (계절 턴은 길이가 고르지 않아 턴으로 센다)
    expect(stat(ch1, t, 'yield.hunt')).toBe(1);
    expect(textKey(t, 'marsh_sister')).toBe('event.marsh_sister.text.grounds');
    t = finishMonth(ch1, pickFood(ch1, t));
    const seen: number[] = [];
    for (let i = 0; i < g.turns + 1; i++) {
      t = pickFood(ch1, nextTurn(t));
      seen.push(stat(ch1, t, 'yield.hunt'));
      t = finishMonth(ch1, t.work.decision?.kind === 'event' ? choose(ch1, t, findEvent(ch1, t.work.decision.eventId!).options[0]!.id) : t);
    }
    expect(seen.slice(0, g.turns).every((x) => Math.abs(x - mul) < 1e-9)).toBe(true);
    expect(seen[g.turns]).toBe(1);
  });

  it('사냥 배율은 전략으로 잡은 수에만 (사건의 잡음은 그대로)', () => {
    const s = spring();
    s.modifiers.push({ mod: { stat: 'yield.hunt', op: 'mul', value: 0.5 }, until: s.month + 5, source: 'test' });
    const caught = (source: string) => {
      const t = structuredClone(s);
      t.work.vars = {};
      applyEffects({ ...runCtx(ch1, t), source }, [{ type: 'catch', animal: 'red_deer', count: 10 }]);
      return t.work.vars['caught'];
    };
    expect(caught('policy.hunt_deer')).toBe(5);
    expect(caught('event.bear')).toBe(10);
  });
});

describe('나눔 → 누이 → 산하 (확장 ③)', () => {
  it('나누면 넘친 몫(30일치를 넘는 식량)의 절반 · 만남 · 단계 owed, 다음 턴 누이가 와 함께 살자 → 그다음 턴 산하 장면 · 사이 vassal', () => {
    const s = spring();
    const before = totalKg(s.stores.food);
    const per = dailyFoodTotal(ch1, s);
    let t = choose(ch1, force(s, 'marsh_demand'), 'share');
    const given = Math.max((before - ch1.balance.neighbors.overflow.minDays * per) * ch1MarshFight.food.share, ch1MarshFight.shareMinDays * per);
    expect(before - totalKg(t.stores.food)).toBeCloseTo(given, 3);
    expect(t.work.reports.flatMap((r) => r.lines).find((l) => l.key === 'event.marsh_demand.res.share')!.params!['kg']).toBe(Math.round(given));
    expect(mf(t)).toMatchObject({ met: true, stage: 'owed', standing: 'none', favor: 2 });
    t = finishMonth(ch1, pickFood(ch1, t));
    expect(t.step).toBe('settlement');
    t = pickFood(ch1, nextTurn(t));
    expect(t.work.decision).toMatchObject({ kind: 'event', eventId: 'marsh_sister', slot: 'mid' });
    t = finishMonth(ch1, choose(ch1, t, 'live_together'));
    expect(mf(t)).toMatchObject({ standing: 'debt', stage: 'joining' });
    expect(t.arcs['marsh_joining']).toBeDefined();
    const u = finishMonth(ch1, pickFood(ch1, nextTurn(t)));
    expect(u.work.reports.flatMap((r) => r.lines).some((l) => l.key === 'arc.marsh_joining.join')).toBe(true);
    expect(mf(u)).toMatchObject({ standing: 'vassal', stage: 'vassal' });
    expect(u.flags['marsh_chief_resents']).toBeDefined();
    expect(u.goals['expansion']!.reached[2]).toBe(true);
    expect(u.goals['expansion']!.path).toBe('marsh_folk.vassal');
  });

  it('빚만 받으면 가죽 · 버드나무 껍질 · 사이 debt(확장 ②) · 단계 repaid, 4턴 뒤 누이가 다시 온다', () => {
    const s = spring({ met: true, stage: 'owed', contact: 0 });
    s.stores.goods['hide'] = 0;
    const t = choose(ch1, force(s, 'marsh_sister'), 'take_debt');
    expect(mf(t)).toMatchObject({ standing: 'debt', stage: 'repaid' });
    expect(t.stores.goods['hide']).toBe(3);
    expect(when(t, 'marsh_sister')).toBe(false);
    mf(t).contact = t.turn - 4;
    expect(when(t, 'marsh_sister')).toBe(true);
    expect(findEvent(ch1, 'marsh_sister').textVariants![0]!.key).toBe('event.marsh_sister.text.again');
  });
});

describe('맞섬 · 약탈 · 적', () => {
  it('맞서 이기면 복종(확장 ③), 원한도 약탈도 없다', () => {
    const s = spring({ power: 0 });
    let t = choose(ch1, force(s, 'marsh_demand'), 'confront');
    expect(mf(t)).toMatchObject({ met: true, standing: 'subject', stage: 'subject' });
    t = finishMonth(ch1, pickFood(ch1, t));
    expect(t.goals['expansion']!.path).toBe('marsh_folk.subject');
    expect(when(t, 'marsh_raid')).toBe(false);
  });

  it('맞서 크게 지면 원한 3 · 식량 절반을 잃고, 다음 턴 약탈. 참으면 적, 적이면 4턴마다 위협 얼굴로 다시', () => {
    const s = spring({ power: 40 });
    const before = totalKg(s.stores.food);
    const t = choose(ch1, force(s, 'marsh_demand'), 'confront');
    expect(mf(t)).toMatchObject({ met: true, standing: 'none', stage: 'grudge', grudge: 3 });
    expect(totalKg(t.stores.food)).toBeLessThan(before * 0.51);
    expect(when(t, 'marsh_raid')).toBe(false); // 같은 턴
    mf(t).contact = t.turn - 1;
    expect(when(t, 'marsh_raid')).toBe(true);
    const u = choose(ch1, force(t, 'marsh_raid'), 'endure');
    expect(mf(u)).toMatchObject({ standing: 'enemy', stage: 'enemy' });
    expect(when(u, 'marsh_raid')).toBe(false);
    mf(u).contact = u.turn - 4;
    expect(when(u, 'marsh_raid')).toBe(true);
    expect(allTrue(ch1, u, findEvent(ch1, 'marsh_raid').textVariants![0]!.when)).toBe(true);
    // 적이어도 복수에서 이기면 복종
    mf(u).power = 0;
    const v = choose(ch1, force(u, 'marsh_raid'), 'avenge');
    expect(mf(v)).toMatchObject({ standing: 'subject', stage: 'subject' });
  });

  it('쫓아내면 원한 · 다음 턴 약탈. 복수에서 한 번 지면 원한 그대로, 두 번 지면 적', () => {
    const s = spring({ power: 40 });
    let t = choose(ch1, force(s, 'marsh_demand'), 'drive_off');
    expect(mf(t)).toMatchObject({ met: true, stage: 'grudge', grudge: 1 });
    t = choose(ch1, force(t, 'marsh_raid'), 'avenge');
    expect(mf(t)).toMatchObject({ standing: 'none', stage: 'grudge', grudge: 2 });
    t = choose(ch1, force(t, 'marsh_raid'), 'avenge');
    expect(mf(t)).toMatchObject({ standing: 'enemy', stage: 'enemy', grudge: 3 });
  });

  it('울타리 안: 죽음은 없고 이겨도 복종이 아니라 물러남(원한 · 약탈)', () => {
    const fence = findEvent(ch1, 'marsh_demand').options.find((o) => o.id === 'fence')!.activity!;
    for (const o of Object.values(fence.outcomes)) {
      expect(JSON.stringify(o.effects)).not.toContain('"death"');
      expect(JSON.stringify(o.effects)).not.toContain('subject');
      expect(JSON.stringify(o.effects)).toContain('"stage":"grudge"');
    }
  });
});

describe('효과 foodLoss', () => {
  it('keepDays: 그 일치를 넘는 몫의 share만, 넘친 몫이 적으면 적어도 minDays일치(가진 만큼까지)', () => {
    const s = spring();
    const per = dailyFoodTotal(ch1, s);
    const give = (kg: number, minDays: number) => {
      const x = structuredClone(s);
      x.stores.food = [{ kind: 'dried_meat', kg } as never];
      applyEffects(runCtx(ch1, x), [{ type: 'foodLoss', share: 0.5, keepDays: 30, minDays }]);
      return kg - totalKg(x.stores.food);
    };
    expect(give(per * 50, 0)).toBeCloseTo(per * 10, 6); // 넘친 20일치의 절반
    expect(give(per * 20, 0)).toBeCloseTo(0, 6); // 넘친 몫 없음
    expect(give(per * 20, 5)).toBeCloseTo(per * 5, 6); // 최소 몫
    expect(give(per * 3, 5)).toBeCloseTo(per * 3, 6); // 가진 만큼까지
  });

  it('마을 식량의 비율만큼 모든 묶음에서 같은 비율로 덜고, 장부에 한 줄', () => {
    const s = spring();
    const kinds = Object.fromEntries(s.stores.food.map((l) => [l.kind, l.kg]));
    const before = totalKg(s.stores.food);
    applyEffects(runCtx(ch1, s), [{ type: 'foodLoss', share: 0.25 }]);
    expect(totalKg(s.stores.food)).toBeCloseTo(before * 0.75, 6);
    for (const l of s.stores.food) expect(l.kg).toBeCloseTo(kinds[l.kind]! * 0.75, 6);
  });
});
