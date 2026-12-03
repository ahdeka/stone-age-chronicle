// 여러 턴 줄기 (DESIGN.md §C6.3 · docs/plan/s2-d.md §4 "줄기 엔진", S2-d-1)
// 엔진 규칙 시험은 시험용 줄기 정의(tweakDef)로 한다. 1장 콘텐츠의 믿음 줄기 첫 장면 넷은 마지막 묶음에서 본다.

import { describe, expect, it } from 'vitest';
import { ch1, choose, finishMonth, passBriefing, pickFood, springGame, toFirstSeason, tweakDef } from '../../test/fixtures';
import { applyCommand } from '../core/reduce';
import { findEvent } from '../core/lookup';
import { deserialize, serialize } from '../save/save';
import { SAVE_VERSION } from '../save/version';
import { firstChoice, playTurn, playTurns } from '../headless';
import type { ArcStageDef, ChapterDefinition, EventDef, GameState, Line, StoryArcDef } from '../types';
import { openArcs, runArcScenes } from './arcs';

/** 시험용 줄기 사건: 선택지 둘 (go → arcNext 'second' · 깃발, stay → 끝) */
function arcEvent(id: string): EventDef {
  const base = findEvent(ch1, 'season_fireside');
  return {
    ...structuredClone(base),
    id,
    scope: 'arc',
    cooldown: 0,
    options: [
      { id: 'go', hint: 'sure', effects: [{ type: 'flag', id: `${id}.went`, set: true }, { type: 'firewood', kg: -10 }], arcNext: 'second' },
      { id: 'stay', hint: 'sure', effects: [{ type: 'cohesion', delta: -1 }], arcNext: 'end' },
    ],
  };
}

const scene = (id: string, extra: Partial<ArcStageDef> = {}): ArcStageDef => ({ id, type: 'scene', text: `arc.t.${id}`, ...extra });
const eventStage = (id: string, event: string, extra: Partial<ArcStageDef> = {}): ArcStageDef => ({
  id,
  type: 'event',
  event,
  passed: { text: `arc.t.${id}.passed`, flags: [`${id}.passed`] },
  ...extra,
});

/** 시험용 정의: 1장 줄기 대신 넣은 줄기, 계절 턴 사건 자리를 넉넉히 (정책 사건 창이 자리를 먼저 쓰지 않게) */
function defWithArcs(arcs: StoryArcDef[]): ChapterDefinition {
  return tweakDef((d) => {
    d.arcs = arcs;
    d.content.events.push(arcEvent('t_turned_ev'), arcEvent('t_trust_ev'));
    d.balance.turn.eventsPerSeason = 5;
  });
}

const turnedArc: StoryArcDef = {
  id: 't_turned',
  kind: 'turned',
  seat: 'hunt_leader',
  opens: [{ type: 'bond', seat: 'hunt_leader', level: ['turned'], since: { min: 2 } }],
  close: { when: [{ type: 'bond', seat: 'hunt_leader', level: ['normal', 'follow', 'trust'] }], text: 'arc.t.reconcile' },
  stages: [eventStage('first', 't_turned_ev'), scene('second', { when: [{ type: 'flag', id: 't_turned_ev.went' }] })],
};
const trustArc: StoryArcDef = {
  id: 't_trust',
  kind: 'trust',
  seat: 'seed',
  opens: [{ type: 'bond', seat: 'seed', level: ['trust'], since: { min: 2 } }],
  stages: [eventStage('first', 't_trust_ev'), scene('second')],
};

/** 줄기를 곧바로 연 상태로 둔다 (since = 지난 턴 → 이번 턴에 때가 됨) */
function openNow(s: GameState, id: string, stage: string, pushed = 0): void {
  s.arcs[id] = { stage, since: s.turn - 1, opened: s.turn - 1, pushed, history: [] };
}

const keys = (lines: readonly Line[]) => lines.map((l) => l.key);
/** 이번 턴 보고의 모든 줄 키 */
const turnKeys = (s: GameState) => s.work.reports.flatMap((r) => keys(r.lines));

describe('열림', () => {
  it('믿음 · 등 돌림에 두 판정 머물면 열린다 (한 판정은 아직)', () => {
    const def = defWithArcs([turnedArc, trustArc]);
    const s = springGame('arc-open', def);
    s.bonds['seed']!.level = 'trust';
    s.bonds['seed']!.stayed = 1;
    expect(openArcs(def, s)).toEqual([]);
    s.bonds['seed']!.stayed = 2;
    s.bonds['hunt_leader']!.level = 'turned';
    s.bonds['hunt_leader']!.stayed = 2;
    expect(openArcs(def, s)).toEqual(['t_turned', 't_trust']);
    expect(s.arcs['t_trust']).toMatchObject({ stage: 'first', since: s.turn, opened: s.turn, pushed: 0, history: [] });
    // 한 판에 한 번: 다시 열지 않는다
    expect(openArcs(def, s)).toEqual([]);
  });

  it('1장 관계 줄기: 1년차는 그 단계에 닿은 판정에서 바로, 2년차부터는 두 판정 머물러야 열린다 (2026-12-03 결정)', () => {
    const y1 = springGame('arc-open-y1');
    y1.bonds['seed']!.level = 'trust';
    y1.bonds['seed']!.stayed = 0;
    expect(openArcs(ch1, y1)).toEqual(['asha_harvest']);

    const y2 = toFirstSeason();
    y2.bonds['seed']!.level = 'trust';
    y2.bonds['seed']!.stayed = 1;
    delete y2.arcs['asha_harvest'];
    expect(openArcs(ch1, y2)).not.toContain('asha_harvest');
    y2.bonds['seed']!.stayed = 2;
    expect(openArcs(ch1, y2)).toContain('asha_harvest');
  });

  it('턴 정산(관계 판정 뒤)에서 열리고, 첫 장면은 다음 턴 첫 진행에 나온다 (1장 믿음 줄기 · 깃발 · 연대기)', () => {
    let s = springGame('arc-open-turn');
    s.bonds['seed']!.level = 'trust';
    s.bonds['seed']!.stayed = 2;
    s = finishMonth(ch1, pickFood(ch1, s));
    expect(s.arcs['asha_harvest']).toMatchObject({ stage: 'pupil', opened: s.turn });
    // 열린 턴에는 장면이 없다
    expect(turnKeys(s)).not.toContain('arc.asha_harvest.pupil');
    s = structuredClone(s);
    applyCommand(ch1, s, { type: 'nextMonth' });
    s = pickFood(ch1, passBriefing(ch1, s));
    const early = s.work.reports[1]!;
    expect(early.slot).toBe('early');
    expect(keys(early.lines)).toContain('arc.asha_harvest.pupil');
    expect(early.lines.find((l) => l.key === 'arc.asha_harvest.pupil')!.params).toEqual({ name: { key: 'person.asha' }, pupil: { key: 'person.ruma' } });
    expect(s.flags['ruma_apprentice']).toBeDefined();
    expect(s.arcs['asha_harvest']).toMatchObject({ ended: true, closedBy: 'end' });
    expect(s.arcs['asha_harvest']!.history).toEqual([{ stage: 'pupil', option: 'scene', month: s.month, turn: s.turn }]);
  });
});

describe('1년차 (달 턴)', () => {
  it('첫 단계의 장면만: 둘째 장면 · 사건 단계는 나오지 않는다', () => {
    const def = defWithArcs([turnedArc, { ...trustArc, id: 't_scenes', stages: [scene('one'), scene('two', { wait: 0 })] }]);
    let s = springGame('arc-y1', def);
    openNow(s, 't_turned', 'first');
    openNow(s, 't_scenes', 'one');
    s.bonds['hunt_leader']!.level = 'turned';
    s = pickFood(def, s);
    expect(turnKeys(s)).toContain('arc.t.one');
    expect(s.arcs['t_scenes']!.stage).toBe('two');
    expect(s.work.decision?.kind === 'event' && s.work.decision.arc).toBeFalsy();
    // 다음 달: 둘째 장면은 1년차에 나오지 않는다, 사건 단계도 기다린다
    for (let i = 0; i < 2; i++) {
      s = structuredClone(s);
      applyCommand(def, s, { type: 'nextMonth' });
      s.bonds['hunt_leader']!.level = 'turned';
      playTurn(def, s, firstChoice);
      expect(turnKeys(s)).not.toContain('arc.t.two');
      expect(s.arcs['t_turned']).toMatchObject({ stage: 'first', pushed: 0, history: [] });
    }
  });
});

describe('한가운데 자리 (계절 턴)', () => {
  it('우선순위로 하나: 등 돌림 사건이 믿음 사건을 이기고, 진 줄기는 밀려 다음 철에 나온다', () => {
    const def = defWithArcs([trustArc, turnedArc]);
    let s = toFirstSeason(def);
    openNow(s, 't_turned', 'first');
    openNow(s, 't_trust', 'first');
    s.bonds['hunt_leader']!.level = 'turned';
    s = pickFood(def, s);
    const d = s.work.decision;
    expect(d).toMatchObject({ kind: 'event', eventId: 't_turned_ev', slot: 'mid', arc: 't_turned' });
    expect(d?.kind === 'event' && d.actors['hero']).toBe('rokan');
    expect(s.arcs['t_trust']!.pushed).toBe(1);
    // 철 사건(scope person)은 줄기 사건이 있으면 나오지 않는다
    expect(s.work.events).not.toContain('season_fireside');
    s = choose(def, s, 'stay');
    expect(s.arcs['t_turned']).toMatchObject({ ended: true, closedBy: 'end' });
    expect(s.arcs['t_turned']!.history[0]).toMatchObject({ stage: 'first', option: 'stay' });
    // 다음 철: 밀린 믿음 줄기
    s = structuredClone(s);
    for (let g = 0; g < 5 && s.step === 'decision'; g++) s = choose(def, s, 'stay');
    applyCommand(def, s, { type: 'nextMonth' });
    for (let g = 0; g < 5 && s.step === 'decision'; g++) s = choose(def, s, s.work.decision!.kind === 'event' ? findEvent(def, s.work.decision!.eventId).options[0]!.id : 'abandon');
    s = pickFood(def, s);
    expect(s.work.decision).toMatchObject({ eventId: 't_trust_ev', arc: 't_trust' });
  });

  it('세 철 넘게 밀리면 장면 변형으로 지나간다 (선택 없음, 단계 깃발과 passed 깃발)', () => {
    const def = defWithArcs([trustArc, turnedArc]);
    let s = toFirstSeason(def);
    openNow(s, 't_turned', 'first');
    openNow(s, 't_trust', 'first', 3);
    s.bonds['hunt_leader']!.level = 'turned';
    s = pickFood(def, s);
    expect(s.work.decision).toMatchObject({ arc: 't_turned' });
    const mid = s.work.reports.find((r) => r.slot === 'mid')!;
    expect(keys(mid.lines)).toContain('arc.t.first.passed');
    expect(s.flags['first.passed']).toBeDefined();
    expect(s.arcs['t_trust']).toMatchObject({ stage: 'second', pushed: 0 });
    expect(s.arcs['t_trust']!.history[0]).toMatchObject({ stage: 'first', option: 'passed' });
  });

  it('사건 자리가 없는 철에는 때가 된 줄기가 모두 밀린다', () => {
    const def = tweakDef((d) => (d.balance.turn.eventsPerSeason = 0), defWithArcs([trustArc]));
    let s = toFirstSeason(def);
    openNow(s, 't_trust', 'first');
    s = pickFood(def, s);
    expect(s.work.events).not.toContain('t_trust_ev');
    expect(s.arcs['t_trust']!.pushed).toBe(1);
  });
});

describe('단계 잇기와 닫힘', () => {
  it('선택지의 arcNext · 깃발 → 다음 단계, 깃발이 조건인 장면이 다음 철 첫 진행에 나온다', () => {
    const def = defWithArcs([turnedArc]);
    let s = toFirstSeason(def);
    openNow(s, 't_turned', 'first');
    s.bonds['hunt_leader']!.level = 'turned';
    s = pickFood(def, s);
    s = choose(def, s, 'go');
    expect(s.arcs['t_turned']).toMatchObject({ stage: 'second', since: s.turn, pushed: 0 });
    expect(s.flags['t_turned_ev.went']).toBeDefined();
    s = structuredClone(s);
    for (let g = 0; g < 5 && s.step === 'decision'; g++) s = choose(def, s, findEvent(def, (s.work.decision as { eventId: string }).eventId).options[0]!.id);
    applyCommand(def, s, { type: 'nextMonth' });
    for (let g = 0; g < 5 && s.step === 'decision'; g++) s = choose(def, s, findEvent(def, (s.work.decision as { eventId: string }).eventId).options[0]!.id);
    s.bonds['hunt_leader']!.level = 'turned';
    s = pickFood(def, s);
    expect(keys(s.work.reports[1]!.lines)).toContain('arc.t.second');
    expect(s.arcs['t_turned']).toMatchObject({ ended: true, closedBy: 'end' });
  });

  it('관계가 회복되면 등 돌림 줄기는 화해 장면으로 닫힌다 (다음 단계로 가지 않음)', () => {
    const def = defWithArcs([turnedArc]);
    const s = springGame('arc-close', def);
    openNow(s, 't_turned', 'first');
    s.bonds['hunt_leader']!.level = 'normal';
    const lines: Line[] = [];
    runArcScenes(def, s, lines);
    expect(keys(lines)).toEqual(['arc.t.reconcile']);
    expect(s.arcs['t_turned']).toMatchObject({ ended: true, closedBy: 'reconcile' });
    expect(s.arcs['t_turned']!.history[0]).toMatchObject({ option: 'reconcile' });
  });

  it('자리가 비면 줄기가 멈춘다 (단계가 나오지 않음)', () => {
    const def = defWithArcs([{ ...trustArc, stages: [scene('one')] }]);
    const s = springGame('arc-empty', def);
    openNow(s, 't_trust', 'one');
    s.people['asha']!.alive = false;
    delete s.bonds['seed'];
    const lines: Line[] = [];
    runArcScenes(def, s, lines);
    expect(lines).toEqual([]);
    expect(s.arcs['t_trust']!.stage).toBe('one');
  });
});

describe('세이브 · 재현', () => {
  it('v13 세이브 → v14: 줄기에 열린 턴 · 밀린 철 수 · 기록의 턴. v14는 그대로 왕복한다', () => {
    const s = springGame('arc-save');
    playTurns(ch1, s, firstChoice, 2);
    openNow(s, 'asha_harvest', 'pupil', 2);
    const back = deserialize(serialize(s), ch1);
    expect(back.ok && back.state).toEqual(s);

    const file = JSON.parse(serialize(s)) as { saveVersion: number; state: Record<string, unknown> };
    file.saveVersion = 13;
    file.state['saveVersion'] = 13;
    file.state['arcs'] = { asha_harvest: { stage: 'pupil', since: 2, history: [{ stage: 'x', option: 'y', month: 1 }] } };
    const r = deserialize(JSON.stringify(file), ch1);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.saveVersion).toBe(SAVE_VERSION);
    expect(r.state.arcs['asha_harvest']).toEqual({ stage: 'pupil', since: 2, opened: 2, pushed: 0, history: [{ stage: 'x', option: 'y', month: 1, turn: 1 }] });
  });

  it('같은 시드 · 같은 선택이면 줄기도 같다', () => {
    const def = defWithArcs([trustArc, turnedArc]);
    const a = toFirstSeason(def);
    openNow(a, 't_trust', 'first');
    openNow(a, 't_turned', 'first');
    a.bonds['hunt_leader']!.level = 'turned';
    const b = structuredClone(a);
    playTurns(def, a, firstChoice, 3);
    playTurns(def, b, firstChoice, 3);
    expect(a.arcs).toEqual(b.arcs);
    expect(a.rng).toEqual(b.rng);
  });
});
