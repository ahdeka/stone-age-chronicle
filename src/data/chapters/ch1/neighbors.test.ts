// 갈대호수 5-A (S2-e-2, docs/plan/s2-e.md §3): 첫 만남 · 교역 마을 일 · 혼인 · 잔치 장면 · 재회 · 원한 얼굴 · 모라 데리러 가기.
// 조건은 2년차 봄 상태(toFirstSeason)를 고쳐 대어 보고, 교역 → 혼인 → 잔치 · 모라 데려오기는 실제 턴으로 돈다.

import { describe, expect, it } from 'vitest';
import { ch1, choose, finishMonth, keepAlive, pick, pickFood, passBriefing, run, toFirstSeason } from '../../../test/fixtures';
import { allTrue } from '../../../engine/conditions/evaluate';
import { findEvent, findPolicy } from '../../../engine/core/lookup';
import { applyEffects } from '../../../engine/effects/apply';
import { runCtx } from '../../../engine/month/month';
import type { GameState } from '../../../engine';

const when = (s: GameState, id: string) => allTrue(ch1, s, findEvent(ch1, id).when);
const rl = (s: GameState) => s.neighbors['reed_lake']!;
/** 교역 마을 일이 나오는가 (후보는 턴 첫머리에 만들어지므로 고친 상태에는 조건을 직접 대어 본다) */
const barterShows = (s: GameState) => allTrue(ch1, s, findPolicy(ch1, 'reed_lake_barter').appearsWhen);

/** 2년차 봄 계절 턴, 전략 고르기 단계. 갈대호수 상태를 고쳐 쓴다 */
function spring(patch: Partial<GameState['neighbors'][string]> = {}): GameState {
  const s = toFirstSeason();
  Object.assign(rl(s), { met: true, favor: 1, stage: 'none', standing: 'none', grudge: 0, contact: s.turn - 1 }, patch);
  s.stores.goods['hide'] = 10;
  return s;
}

/** 다음 턴의 전략 고르기까지 (넉넉히 채움) */
function nextTurn(s: GameState): GameState {
  const t = run(ch1, s, { type: 'nextMonth' });
  keepAlive(ch1, t);
  return passBriefing(ch1, t);
}

describe('① 첫 만남 (2년차부터)', () => {
  it('못 만났으면 여름 · 가을에, 넘침이 없으면 게임 달 19(2년차 가을)부터. 1년차에 빼앗았으면(원한 2) 오지 않는다', () => {
    const s = spring({ met: false, favor: 0, contact: undefined });
    s.neighborVisit.overflow = false;
    expect(when(s, 'reed_lake_summer_visit')).toBe(false); // 봄
    s.month = 16; // 2년차 여름, 넘침 없음
    expect(when(s, 'reed_lake_summer_visit')).toBe(false);
    s.neighborVisit.overflow = true;
    expect(when(s, 'reed_lake_summer_visit')).toBe(true);
    s.neighborVisit.overflow = false;
    s.month = 19;
    expect(when(s, 'reed_lake_summer_visit')).toBe(true);
    rl(s).grudge = 2;
    expect(when(s, 'reed_lake_summer_visit')).toBe(false);
  });
});

describe('② 교역 마을 일', () => {
  it('만났고 은혜가 있으면 나오고, 처음 고른 턴에 사이 trade(확장 ②) · 교역한 철 +1 · 가죽 3장 → 말린 물고기', () => {
    expect(barterShows(spring({ favor: 0 }))).toBe(false);
    expect(barterShows(spring({ met: false }))).toBe(false);
    const s = spring();
    expect(barterShows(s)).toBe(true);
    const fish = (x: GameState) => x.stores.food.filter((l) => l.kind === 'dried_fish').reduce((a, l) => a + l.kg, 0);
    const before = fish(s);
    const t = finishMonth(ch1, pick(ch1, s, 'reed_lake_barter'), ['ok']);
    expect(rl(t).standing).toBe('trade');
    expect(rl(t).favor).toBe(2);
    expect(t.counters['reed_lake_trade_seasons']).toBe(1);
    expect(t.stores.goods['hide']).toBe(7);
    expect(fish(t)).toBeGreaterThan(before);
    if (t.step === 'settlement') expect(t.goals['expansion']!.reached[1]).toBe(true);
  });

  it('겨울 · 원한 2 이상 · 가죽 3장 미만이면 나오지 않는다. 동맹 뒤에도 나오고 사이는 동맹 그대로', () => {
    expect(barterShows(spring({ grudge: 2 }))).toBe(false);
    const w = spring();
    w.month = 22; // 2년차 겨울
    expect(barterShows(w)).toBe(false);
    const s = spring({ standing: 'ally', stage: 'wed' });
    expect(barterShows(s)).toBe(true);
    const t = finishMonth(ch1, pick(ch1, s, 'reed_lake_barter'));
    expect(rl(t).standing).toBe('ally');
    const poor = spring({ favor: 3 });
    poor.stores.goods['hide'] = 2;
    expect(barterShows(poor)).toBe(false);
  });
});

describe('③ 혼인 제안 · 잔치 장면', () => {
  it('교역 2철이면 한가운데에 혼인 제안, 받으면 동맹(확장 ③) · 다음 턴 첫 진행 단계에 잔치 장면', () => {
    const s = spring({ standing: 'trade', favor: 2 });
    s.counters['reed_lake_trade_seasons'] = 2;
    let t = pickFood(ch1, s);
    expect(t.work.decision).toMatchObject({ kind: 'event', eventId: 'reed_lake_marriage', slot: 'mid' });
    t = finishMonth(ch1, choose(ch1, t, 'accept'));
    expect(rl(t)).toMatchObject({ standing: 'ally', stage: 'wed' });
    expect(t.step).toBe('settlement');
    expect(t.goals['expansion']!.reached[2]).toBe(true);
    expect(t.goals['expansion']!.path).toBe('reed_lake.ally');
    expect(t.arcs['reed_lake_wedding']).toBeDefined();
    const u = finishMonth(ch1, pickFood(ch1, nextTurn(t)));
    expect(u.work.reports.flatMap((r) => r.lines).some((l) => l.key === 'arc.reed_lake_wedding.feast')).toBe(true);
    expect(u.arcs['reed_lake_wedding']!.ended).toBe(true);
  });

  it('교역 1철이면 어른 자리 믿음일 때만, 모라를 갈대호수로 보냈으면 교역 없이도', () => {
    const s = spring({ standing: 'trade', favor: 2 });
    s.counters['reed_lake_trade_seasons'] = 1;
    expect(when(s, 'reed_lake_marriage')).toBe(false);
    s.bonds['elder']!.level = 'trust';
    expect(when(s, 'reed_lake_marriage')).toBe(true);
    const m = spring({ standing: 'none', favor: 4 });
    expect(when(m, 'reed_lake_marriage')).toBe(false);
    m.flags['mora_sent_reed_lake'] = m.month;
    expect(when(m, 'reed_lake_marriage')).toBe(true);
  });

  it('미루면 교역을 계속해도 깃발이 선 달에서 12달이 지나야 다시 (마지막으로 오간 턴은 보지 않는다)', () => {
    const s = spring({ standing: 'trade', favor: 2, stage: 'postponed', contact: 0 });
    s.counters['reed_lake_trade_seasons'] = 3;
    s.flags['opportunity.reed_lake_postponed'] = s.month - 11;
    expect(when(s, 'reed_lake_marriage')).toBe(false);
    s.flags['opportunity.reed_lake_postponed'] = s.month - 12;
    expect(when(s, 'reed_lake_marriage')).toBe(true);
  });
});

describe('막다른 길 없음 (결정 5)', () => {
  it('재회: 만났지만 사이 · 은혜가 없으면 마지막으로 오간 뒤 4턴(넘침이면 2턴), 겨울은 빼고', () => {
    const s = spring({ favor: 0, stage: 'cold' });
    s.neighborVisit.overflow = false;
    rl(s).contact = s.turn - 3;
    expect(when(s, 'reed_lake_reunion')).toBe(false);
    rl(s).contact = s.turn - 4;
    expect(when(s, 'reed_lake_reunion')).toBe(true);
    rl(s).contact = s.turn - 2;
    s.neighborVisit.overflow = true;
    expect(when(s, 'reed_lake_reunion')).toBe(true);
    s.month = 22; // 2년차 겨울
    expect(when(s, 'reed_lake_reunion')).toBe(false);
  });

  it('원한 얼굴: 원한 2 이상이면 만나지 않았어도 4턴 뒤. 갚으면 만남 · 원한 지움 · 은혜 1 → 교역이 열린다', () => {
    const s = spring({ met: false, favor: 0, grudge: 2, contact: 0 });
    expect(when(s, 'reed_lake_reckoning')).toBe(true);
    expect(when(s, 'reed_lake_reunion')).toBe(false);
    let t = pickFood(ch1, s);
    expect(t.work.decision).toMatchObject({ kind: 'event', eventId: 'reed_lake_reckoning' });
    t = finishMonth(ch1, choose(ch1, t, 'repay_hides'));
    expect(rl(t)).toMatchObject({ met: true, grudge: 0, favor: 1, stage: 'friendly' });
    expect(nextTurn(t).work.candidates.some((c) => c.policyId === 'reed_lake_barter')).toBe(true);
  });
});

describe('모라 데리러 가기 (arcs.md 3-B 뒤)', () => {
  it('모라를 보내면 깃발이 서고, 6달 뒤 데리러 가면 모라가 손재주 자리를 되찾는다', () => {
    const s = spring({ standing: 'ally', stage: 'wed', favor: 2 });
    applyEffects({ ...runCtx(ch1, s), actors: { hero: 'mora' } }, findEvent(ch1, 'mora_leaving').options.find((o) => o.id === 'send')!.effects);
    expect(s.people['mora']!.departed).toBeDefined();
    expect(s.flags['mora_sent_reed_lake']).toBe(s.month);
    expect(when(s, 'mora_fetch')).toBe(false);
    s.flags['mora_sent_reed_lake'] = s.month - 6;
    expect(when(s, 'mora_fetch')).toBe(true);
    let t = pickFood(ch1, s);
    expect(t.work.decision).toMatchObject({ kind: 'event', eventId: 'mora_fetch' });
    t = choose(ch1, t, 'fetch');
    expect(t.people['mora']!.departed).toBeUndefined();
    expect(t.people['mora']!.advisor?.seat).toBe('artisan');
    expect(t.flags['mora_fetched']).toBeDefined();
    expect(when(t, 'mora_fetch')).toBe(false);
  });
});
