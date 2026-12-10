// 이웃 엔진 뼈대 (S2-e-1a, docs/plan/s2-e.md §2.1 ~ §2.4 · §2.8): 넘침 판정 · 쿨다운 · 한가운데 rank 3 자리 · 조건 · 힘 항목 · 숨은 힘 · 세이브 v19
// 1장에는 아직 이웃 사건이 없다 — 규칙은 시험용 정의(tweakDef)로 본다.

import { describe, expect, it } from 'vitest';
import { ch1, choose, finishMonth, pickFood, springGame, toFirstSeason, tweakDef } from '../../test/fixtures';
import { findEvent } from '../core/lookup';
import { evaluate } from '../conditions/evaluate';
import { termValue } from '../outcome/tier';
import { deserialize, serialize } from '../save/save';
import { SAVE_VERSION } from '../save/version';
import type { ChapterDefinition, EventDef, GameState, StoryArcDef } from '../types';
import { applyNeighbor, neighborPower } from './neighbors';

/** 시험용 사건: 선택지 하나 (scope · neighbor를 바꿔 쓴다) */
function testEvent(id: string, extra: Partial<EventDef>): EventDef {
  const base = findEvent(ch1, 'season_fireside');
  return { ...structuredClone(base), id, cooldown: 0, when: [], options: [{ id: 'ok', hint: 'sure', effects: [] }], ...extra };
}

const arcOf = (id: string, kind: StoryArcDef['kind'], event: string): StoryArcDef => ({
  id,
  kind,
  opens: [],
  stages: [{ id: 'first', type: 'event', event, passed: { text: `arc.t.${id}.passed` } }],
});

/** 줄기 둘(등 돌림 rank 2 · 믿음 rank 4)과 이웃 사건 하나, 사건 자리 넉넉히 */
function defWithNeighborEvent(arcs: StoryArcDef[], when: EventDef['when'] = []): ChapterDefinition {
  return tweakDef((d) => {
    d.arcs = arcs;
    d.content.events.push(
      testEvent('t_turned_ev', { scope: 'arc' }),
      testEvent('t_trust_ev', { scope: 'arc' }),
      testEvent('t_reed_visit', { scope: 'neighbor', neighbor: 'reed_lake', when }),
    );
    d.balance.turn.eventsPerSeason = 5;
  });
}

function openNow(s: GameState, id: string): void {
  s.arcs[id] = { stage: 'first', since: s.turn - 1, opened: s.turn - 1, pushed: 0, history: [] };
}

describe('넘침 판정 (턴 정산, §2.3)', () => {
  it('2년차 계절 턴 끝 저장분이 30일치 이상이면 다음 턴에 넘침, 이웃 사건이 열린 턴에서 4턴이 지나야 다시', () => {
    // toFirstSeason은 식량을 넉넉히 채운다 (keepAlive)
    const s = finishMonth(ch1, pickFood(ch1, toFirstSeason()));
    expect(s.step).toBe('settlement');
    expect(s.neighborVisit.overflow).toBe(true);

    // 지난 이웃 사건이 바로 앞 턴: 다음 턴까지 2턴 — 쿨다운 4턴이 안 지남
    const cool = toFirstSeason();
    cool.neighborVisit.lastTurn = cool.turn - 1;
    expect(finishMonth(ch1, pickFood(ch1, cool)).neighborVisit.overflow).toBe(false);
    // 다음 턴이 방문에서 정확히 4턴째면 켜진다
    const ok = toFirstSeason();
    ok.neighborVisit.lastTurn = ok.turn - 3;
    expect(finishMonth(ch1, pickFood(ch1, ok)).neighborVisit.overflow).toBe(true);
  });

  it('1년차(달 턴)와 저장분이 모자란 계절 턴은 넘침이 꺼진다', () => {
    const y1 = finishMonth(ch1, pickFood(ch1, springGame('ov-y1')));
    expect(y1.neighborVisit.overflow).toBe(false);
    // 기준을 아주 높인 정의: 저장분이 모자라면 켜져 있던 넘침도 꺼진다 (다음 턴 하나에만 뜻이 있다)
    const lean = tweakDef((d) => (d.balance.neighbors.overflow.minDays = 100000));
    const t = toFirstSeason(lean);
    t.neighborVisit.overflow = true;
    expect(finishMonth(lean, pickFood(lean, t)).neighborVisit.overflow).toBe(false);
  });
});

describe('한가운데 rank 3 자리 (§2.1)', () => {
  it('이웃 사건은 믿음 줄기(rank 4)를 이기고 밀어 낸다: 넘침을 쓰고, 방문 턴 · 오간 턴 · 밀린 줄기를 적는다', () => {
    const def = defWithNeighborEvent([arcOf('t_trust', 'trust', 't_trust_ev')]);
    let s = toFirstSeason(def);
    openNow(s, 't_trust');
    s.neighborVisit.overflow = true;
    s = pickFood(def, s);
    expect(s.work.decision).toMatchObject({ kind: 'event', eventId: 't_reed_visit', slot: 'mid' });
    expect(s.work.decision?.kind === 'event' && s.work.decision.arc).toBeFalsy();
    expect(s.arcs['t_trust']!.pushed).toBe(1);
    expect(s.work.arcsPushed).toEqual([{ arc: 't_trust', by: 't_reed_visit' }]);
    expect(s.neighborVisit).toEqual({ overflow: false, lastTurn: s.turn });
    expect(s.neighbors['reed_lake']!.contact).toBe(s.turn);
    // 철 사건(scope person)은 나오지 않는다
    expect(s.work.events).not.toContain('season_fireside');
    s = choose(def, s, 'ok');
    expect(s.step).not.toBe('decision');
  });

  it('등 돌림 줄기(rank 2)는 이웃 사건보다 먼저다: 이웃 사건은 이번 철에 나오지 않는다', () => {
    const def = defWithNeighborEvent([arcOf('t_turned', 'turned', 't_turned_ev')]);
    let s = toFirstSeason(def);
    openNow(s, 't_turned');
    s = pickFood(def, s);
    expect(s.work.decision).toMatchObject({ eventId: 't_turned_ev', arc: 't_turned' });
    expect(s.work.events).not.toContain('t_reed_visit');
    expect(s.work.arcsPushed).toBeUndefined();
    expect(s.neighborVisit.lastTurn).toBeUndefined();
  });

  it('줄기가 없어도 철 사건보다 먼저, 조건(overflow)이 맞지 않으면 철 사건으로', () => {
    const def = defWithNeighborEvent([], [{ type: 'overflow' }]);
    const on = toFirstSeason(def);
    on.neighborVisit.overflow = true;
    expect(pickFood(def, on).work.decision).toMatchObject({ eventId: 't_reed_visit' });
    const off = toFirstSeason(def);
    off.neighborVisit.overflow = false;
    const s = pickFood(def, off);
    expect(s.work.events).not.toContain('t_reed_visit');
  });

  it('1년차 달 턴에는 이웃 사건이 나오지 않는다', () => {
    const def = defWithNeighborEvent([]);
    const s = pickFood(def, springGame('nb-y1', def));
    expect(s.work.events).not.toContain('t_reed_visit');
  });
});

describe('조건 neighbor · overflow', () => {
  it('stage · since(지금 턴 − 마지막으로 오간 턴, 오간 적 없으면 끝없이 오래)', () => {
    const s = springGame('nb-cond');
    const n = s.neighbors['marsh_folk']!;
    const c = (since: { min?: number; max?: number }) => evaluate(ch1, s, { type: 'neighbor', id: 'marsh_folk', since });
    expect(c({ min: 100 })).toBe(true);
    n.contact = s.turn - 2;
    expect(c({ min: 2 })).toBe(true);
    expect(c({ min: 3 })).toBe(false);
    expect(c({ max: 2 })).toBe(true);
    expect(evaluate(ch1, s, { type: 'neighbor', id: 'marsh_folk', stage: ['none'] })).toBe(true);
    n.stage = 'demand';
    expect(evaluate(ch1, s, { type: 'neighbor', id: 'marsh_folk', stage: ['none'] })).toBe(false);
    expect(evaluate(ch1, s, { type: 'overflow' })).toBe(false);
    s.neighborVisit.overflow = true;
    expect(evaluate(ch1, s, { type: 'overflow' })).toBe(true);
  });

  it('효과 neighbor는 마지막으로 오간 턴을 적는다', () => {
    const s = springGame('nb-contact');
    expect(s.neighbors['reed_lake']!.contact).toBeUndefined();
    applyNeighbor(s, { type: 'neighbor', id: 'reed_lake', favor: 1 });
    expect(s.neighbors['reed_lake']!.contact).toBe(s.turn);
  });
});

describe('힘 항목 · 숨은 힘 (§2.4)', () => {
  it('adults: 있는 사람 중 성인, 아프거나 다치지 않은 사람 × weight', () => {
    const s = springGame('nb-adults');
    const ctx = { crew: [], actors: {} };
    const before = termValue(ch1, s, { src: 'adults', weight: 1 }, ctx);
    expect(before).toBeGreaterThan(0);
    expect(termValue(ch1, s, { src: 'adults', weight: 2 }, ctx)).toBe(before * 2);
    const adult = Object.values(s.people).find((p) => p.alive && !p.isChief && termValue(ch1, { ...s, people: { [p.id]: p } }, { src: 'adults', weight: 1 }, ctx) === 1)!;
    adult.ailments.push({ kind: ch1.ailments[0]!.id, severity: 1, months: 0 } as never);
    expect(termValue(ch1, s, { src: 'adults', weight: 1 }, ctx)).toBe(before - 1);
  });

  it('neighbor: 숨은 힘은 시드에서 따로 뽑는다 — 범위 안, 다시 읽어도 같고, 게임 난수(state.rng)를 건드리지 않는다', () => {
    const s = springGame('nb-power');
    const rng = [...s.rng];
    const p = neighborPower(ch1, s, 'marsh_folk');
    const [lo, hi] = ch1.balance.neighbors.power['marsh_folk']!;
    expect(Number.isInteger(p)).toBe(true);
    expect(p).toBeGreaterThanOrEqual(lo);
    expect(p).toBeLessThanOrEqual(hi);
    expect(neighborPower(ch1, s, 'marsh_folk')).toBe(p);
    expect([...s.rng]).toEqual(rng);
    expect(termValue(ch1, s, { src: 'neighbor', id: 'marsh_folk', weight: -1 }, { crew: [], actors: {} })).toBe(-p);
    // 시드마다 다르게 퍼진다 (여러 시드 중 두 값 이상)
    const seen = new Set(Array.from({ length: 20 }, (_, i) => neighborPower(ch1, springGame(`nb-power-${i}`), 'marsh_folk')));
    expect(seen.size).toBeGreaterThan(1);
    // 정해 둔 값(프리셋 · 시험)이 먼저, 범위 없는 이웃은 0
    s.neighbors['marsh_folk']!.power = 7;
    expect(neighborPower(ch1, s, 'marsh_folk')).toBe(7);
    expect(neighborPower(ch1, s, 'reed_lake')).toBe(0);
  });
});

describe('세이브 v18 → v19 (§2.8)', () => {
  /** 지금 판을 v18 모양으로 되돌린다: 이웃 방문 · 오간 턴 없음, 쓰지 않던 깃발 있음 */
  function toV18(s: GameState): Record<string, unknown> {
    const st = structuredClone(s) as unknown as Record<string, unknown>;
    st['saveVersion'] = 18;
    delete st['neighborVisit'];
    for (const n of Object.values(st['neighbors'] as Record<string, Record<string, unknown>>)) delete n['contact'];
    (st['flags'] as Record<string, number>)['opportunity.fireside_skipped'] = 3;
    return st;
  }
  const load = (st: Record<string, unknown>) =>
    deserialize(JSON.stringify({ format: 'stone-age-chronicle-save', generation: 'monthly', saveVersion: st['saveVersion'], chapterId: 'ch1', savedAt: null, state: st }), ch1);

  it('넘침 꺼짐 · 만난 이웃은 불러온 턴부터 · 깃발 지움, 그다음 v19 왕복은 그대로', () => {
    const s = toFirstSeason();
    s.neighbors['reed_lake']!.met = true;
    s.neighbors['reed_lake']!.contact = 2;
    const r = load(toV18(s));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.saveVersion).toBe(SAVE_VERSION);
    expect(r.state.neighborVisit).toEqual({ overflow: false });
    expect(r.state.neighbors['reed_lake']!.contact).toBe(s.turn);
    expect(r.state.neighbors['marsh_folk']!.contact).toBeUndefined();
    expect(r.state.flags['opportunity.fireside_skipped']).toBeUndefined();
    const again = deserialize(serialize(r.state), ch1);
    expect(again.ok && again.state).toEqual(r.state);
    // 옮긴 판이 이어서 돈다
    expect(['settlement', 'decision']).toContain(finishMonth(ch1, pickFood(ch1, r.state)).step);
  });
});
