// 등 돌림 줄기 (arcs.md 1-A · 3-B ① · ②, docs/plan/s2-d.md §4, S2-d-3): 열림 계기, 장면 · 사건, 떠남, 화해.
// 모라 세이브 시험은 사람 플레이 세이브(docs/playtest/s2c-play-y5winter.json)의 명령 기록으로 1년차를 다시 만든다.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ch1, choose, keepAlive, passBriefing, pick, springGame, toFirstSeason, tweakDef } from '../../test/fixtures';
import { applyCommand } from '../core/reduce';
import { findPolicy } from '../core/lookup';
import { deserialize } from '../save/save';
import { createGame } from '../core/createGame';
import { candidatesBySlot, idleCandidate, playTurn, type Strategy } from '../headless';
import type { ChapterDefinition, GameState, Line } from '../types';
import { openArcs } from './arcs';
import { departedPeople } from './people';
import { seatHolder } from './bonds';

const keys = (lines: readonly Line[]) => lines.map((l) => l.key);
const turnKeys = (s: GameState) => s.work.reports.flatMap((r) => keys(r.lines));

/** 계절 턴 사건 자리를 넉넉히 (정책 사건 창이 자리를 먼저 쓰지 않게) */
const roomy = tweakDef((d) => {
  d.balance.turn.eventsPerSeason = 5;
});

/** 줄기를 곧바로 연 상태로 둔다 (since = 지난 턴 → 이번 턴에 때가 됨) */
function openNow(s: GameState, id: string, stage: string): void {
  s.arcs[id] = { stage, since: s.turn - 1, opened: s.turn - 1, pushed: 0, history: [] };
}

/** 다음 턴 전략 고르기까지 (정산 → 다음 턴 → 월초 사건 넘김), 식량 · 결속 넉넉히 */
function nextTurn(def: ChapterDefinition, s: GameState): GameState {
  const n = structuredClone(s);
  applyCommand(def, n, { type: 'nextMonth' });
  keepAlive(def, n);
  return passBriefing(def, n);
}

/** 사냥이 아닌 식량 전략 + 아무것도 하지 않음 */
function noHunt(def: ChapterDefinition, s: GameState): GameState {
  const food = s.work.candidates.find((c) => findPolicy(def, c.policyId).slot === 'food' && findPolicy(def, c.policyId).category !== 'hunt')!;
  return pick(def, s, food.policyId);
}

describe('열림 (결정 (b)): 등 돌림에 닿음, 또는 서운함 두 판정 + 계기', () => {
  it('로칸: 2년차 서운함 두 판정이어도 사냥을 고르지 않은 철이 둘이 안 되면 닫혀 있다', () => {
    const s = toFirstSeason();
    s.bonds['hunt_leader']!.level = 'hurt';
    s.bonds['hunt_leader']!.stayed = 2;
    s.counters['rokan_kept_home'] = 1;
    expect(openArcs(ch1, s)).not.toContain('rokan_north');
    s.counters['rokan_kept_home'] = 2;
    expect(openArcs(ch1, s)).toContain('rokan_north');
  });

  it('모라: 1년차 등 돌림 판정에서 바로 (계기 없이), 2년차 서운함은 연구를 멈춘 철 둘', () => {
    const y1 = springGame('turned-open-y1');
    y1.bonds['artisan']!.level = 'turned';
    expect(openArcs(ch1, y1)).toContain('mora_reed_lake');
    const y2 = toFirstSeason();
    y2.bonds['artisan']!.level = 'hurt';
    y2.bonds['artisan']!.stayed = 2;
    expect(openArcs(ch1, y2)).not.toContain('mora_reed_lake');
    y2.counters['mora_rest_seasons'] = 2;
    expect(openArcs(ch1, y2)).toContain('mora_reed_lake');
  });

  it('턴 셈: 계절 턴에 사냥을 고르지 않으면 rokan_kept_home, 연구 목표가 없거나 쉬면 mora_rest_seasons', () => {
    let s = toFirstSeason();
    applyCommand(ch1, s, { type: 'setResearch', target: 'rest' });
    s = finish(ch1, noHunt(ch1, s));
    expect(s.counters['rokan_kept_home']).toBe(1);
    expect(s.counters['mora_rest_seasons']).toBe(1);
  });
});

/** 결정이 남아 있으면 첫 선택지로 끝까지 */
function finish(def: ChapterDefinition, s: GameState, prefer: string[] = []): GameState {
  let cur = s;
  for (let g = 0; g < 10 && cur.step === 'decision'; g++) {
    const d = cur.work.decision!;
    const opts = d.kind === 'leftover' ? ['abandon'] : def.content.events.find((e) => e.id === d.eventId)!.options.map((o) => o.id);
    cur = choose(def, cur, prefer.find((p) => opts.includes(p)) ?? opts[0]!);
  }
  return cur;
}

describe('로칸 1-A 북쪽으로 (① 요구 → ② 떠남)', () => {
  /** 2년차 봄: 로칸 등 돌림, ① 요구가 때가 됨 → 한가운데 사건 */
  function demand(): GameState {
    const s = toFirstSeason(roomy);
    s.bonds['hunt_leader']!.level = 'turned';
    openNow(s, 'rokan_north', 'demand');
    const out = noHunt(roomy, s);
    expect(out.work.decision).toMatchObject({ kind: 'event', eventId: 'rokan_demand', arc: 'rokan_north' });
    return out;
  }

  it('거절하면 다음 턴 초입에 사냥꾼 몇과 떠나고, 사냥 자리는 티르가 잇는다 (보통)', () => {
    let s = choose(roomy, demand(), 'refuse');
    expect(s.arcs['rokan_north']).toMatchObject({ stage: 'leave' });
    s = finish(roomy, s);
    s = noHunt(roomy, nextTurn(roomy, s));
    const early = keys(s.work.reports[1]!.lines);
    expect(early).toEqual(expect.arrayContaining(['arc.rokan_north.leave', 'line.depart.with', 'line.seat.succeed']));
    const gone = departedPeople(s);
    expect(gone.map((p) => p.id)).toContain('rokan');
    expect(gone.length - 1).toBeGreaterThanOrEqual(3);
    expect(gone.length - 1).toBeLessThanOrEqual(6);
    expect(seatHolder(s, 'hunt_leader')?.id).toBe('tir');
    expect(s.bonds['hunt_leader']!.level).toBe('normal');
    expect(s.arcs['rokan_north']).toMatchObject({ ended: true, closedBy: 'end' });
  });

  it('약속하면 다음 봄을 기다린다: 봄에 사냥을 고르지 않으면 떠난다', () => {
    let s = finish(roomy, choose(roomy, demand(), 'promise'));
    expect(s.arcs['rokan_north']).toMatchObject({ stage: 'broken' });
    // 여름 · 가을 · 겨울은 기다린다 (사냥이 아니어도)
    for (let i = 0; i < 3; i++) {
      s = finish(roomy, noHunt(roomy, nextTurn(roomy, s)));
      expect(s.people['rokan']!.departed).toBeUndefined();
    }
    s = noHunt(roomy, nextTurn(roomy, s));
    expect(turnKeys(s)).toContain('arc.rokan_north.broken');
    expect(s.people['rokan']!.departed).toMatchObject({ reason: 'north', arc: 'rokan_north' });
  });

  it('약속한 봄에 사냥을 고르면 화해로 닫히고 관계는 보통 (되돌릴 길)', () => {
    const s = toFirstSeason(roomy);
    s.bonds['hunt_leader']!.level = 'turned';
    openNow(s, 'rokan_north', 'broken');
    const hunt = s.work.candidates.find((c) => findPolicy(roomy, c.policyId).category === 'hunt')!;
    const out = pick(roomy, s, hunt.policyId);
    expect(turnKeys(out)).toContain('arc.rokan_north.close');
    expect(out.arcs['rokan_north']).toMatchObject({ ended: true, closedBy: 'reconcile' });
    expect(out.bonds['hunt_leader']!.level).toBe('normal');
    expect(departedPeople(out)).toHaveLength(0);
  });
});

describe('모라 3-B 갈대호수로 (① 발길 → ② 떠나겠다)', () => {
  it('보내면 모라가 떠나고 손재주 자리는 제카, 갈대호수와 사이가 크게 오른다', () => {
    const s = toFirstSeason(roomy);
    s.bonds['artisan']!.level = 'turned';
    openNow(s, 'mora_reed_lake', 'leave');
    const favor = s.neighbors['reed_lake']!.favor;
    let out = noHunt(roomy, s);
    expect(out.work.decision).toMatchObject({ eventId: 'mora_leaving', arc: 'mora_reed_lake' });
    out = choose(roomy, out, 'send');
    expect(out.people['mora']!.departed).toMatchObject({ reason: 'reed_lake', arc: 'mora_reed_lake', seat: { id: 'artisan' } });
    expect(seatHolder(out, 'artisan')?.id).toBe('jeka');
    expect(out.neighbors['reed_lake']).toMatchObject({ met: true, favor: favor + 3 });
    expect(out.arcs['mora_reed_lake']).toMatchObject({ ended: true, closedBy: 'end' });
  });

  it('붙잡으면 모라는 남고 로칸과 다툰다 (결속 −4)', () => {
    const s = toFirstSeason(roomy);
    s.bonds['artisan']!.level = 'turned';
    openNow(s, 'mora_reed_lake', 'leave');
    const before = noHunt(roomy, s);
    const out = choose(roomy, before, 'keep');
    expect(out.people['mora']!.departed).toBeUndefined();
    expect(turnKeys(out)).toContain('arc.mora_reed_lake.quarrel');
    expect(out.work.cohesionBy?.['event.mora_leaving'] ?? 0).toBeLessThanOrEqual(-4 + 1e-9);
  });

  it('① 뒤 연구에 박차를 고르면 ② 전에 화해로 닫힌다', () => {
    const s = toFirstSeason(roomy);
    s.bonds['artisan']!.level = 'turned';
    applyCommand(roomy, s, { type: 'setResearch', target: 'stone_spear' });
    openNow(s, 'mora_reed_lake', 'leave');
    const food = s.work.candidates.find((c) => findPolicy(roomy, c.policyId).slot === 'food' && findPolicy(roomy, c.policyId).category !== 'hunt')!;
    const out = pick(roomy, s, food.policyId, 'village_boost');
    expect(turnKeys(out)).toContain('arc.mora_reed_lake.close');
    expect(out.arcs['mora_reed_lake']).toMatchObject({ ended: true, closedBy: 'reconcile' });
    expect(out.bonds['artisan']!.level).toBe('normal');
    expect(out.work.events).not.toContain('mora_leaving');
  });
});

describe('모라 세이브 시험 (docs/playtest/s2c-play-y5winter.json)', () => {
  // 세이브의 명령 기록을 처음부터 다시 넣는다. 지금 엔진에서는 명령 24(1년차 1월의 연구 목표 굴 다지기)가 거부된다 —
  // S2-c3에서 굴 다지기가 바위굴에서만 후보가 되었기 때문이다. 그래서 1년차 1월 전략 고르기 전(명령 0~23)까지만 세이브대로 가고,
  // 그 뒤는 세이브와 같은 버릇(첫 식량 후보 + 모두 먹을 것 모으기, 박차 없음)으로 간다.
  const raw = readFileSync('docs/playtest/s2c-play-y5winter.json', 'utf8');
  const loaded = deserialize(raw, ch1);
  if (!loaded.ok) throw new Error(loaded.error);
  const saved = loaded.state;
  const REPLAYABLE = 24;

  function replayYear1(): GameState {
    const s = createGame(ch1, { seed: saved.seed, presetId: saved.presetId, tribeName: saved.tribeName });
    for (const cmd of saved.commands.list.slice(0, REPLAYABLE)) {
      const err = applyCommand(ch1, s, cmd);
      if (err) throw new Error(`${err} ${JSON.stringify(cmd)}`);
    }
    return s;
  }

  /** 세이브의 버릇: 첫 식량 후보 + 모두 먹을 것 모으기 (박차 없음), 사건은 첫 선택지 */
  const habit: Strategy = {
    pickPlan: (def, s) => {
      const by = candidatesBySlot(def, s);
      const idle = idleCandidate(def, s);
      return [by.food[0]!.uid, ...(idle ? [idle.uid] : [])];
    },
    pickOption: (_def, _s, _d, options) => options[0]!,
  };

  it('1년차 8월 판정에 등 돌림 → 그 판정에서 열려 ① 발길이 9월 상순에 나온다 (1년차 = 한 판정)', () => {
    const s = replayYear1();
    expect(s.month).toBe(11);
    expect(s.step).toBe('policy');
    const a = s.arcs['mora_reed_lake']!;
    expect(a.opened).toBe(6);
    expect(a.history).toEqual([{ stage: 'drift', option: 'scene', month: 7, turn: 7 }]);
    expect(a.stage).toBe('leave');
    expect(s.bonds['artisan']!.level).toBe('turned');
    // 세이브의 9월 상순 서술에 ① 장면이 있다
    const sept = s.history.find((h) => h.turn === 7)!;
    expect(sept.reports.find((r) => r.slot === 'early')!.lines.map((l) => l.key)).toContain('arc.mora_reed_lake.drift');
  });

  it('세이브의 버릇대로 가면 ② "갈대호수에 가서 살겠다"가 2년차 계절 턴 한가운데에 온다', () => {
    const s = replayYear1();
    let seen: number | undefined;
    for (let i = 0; i < 6 && !seen && s.step !== 'ended'; i++) {
      if (s.step === 'settlement') applyCommand(ch1, s, { type: 'nextMonth' });
      keepAlive(ch1, s);
      playTurn(ch1, s, habit);
      if (s.work.events.includes('mora_leaving')) seen = s.turn;
    }
    expect(seen).toBeDefined();
    // 1년차(달 턴)에는 사건 단계가 나오지 않는다: 2년차 봄(턴 13)부터
    expect(seen!).toBeGreaterThanOrEqual(13);
    expect(seen!).toBeLessThanOrEqual(15);
  });

  it('2년차 봄에 "연구에 박차"를 고르면 ② 전에 화해로 닫힌다', () => {
    const s = replayYear1();
    // 1년차 1월 · 2월은 세이브의 버릇대로
    for (let i = 0; i < 2; i++) {
      if (s.step === 'settlement') applyCommand(ch1, s, { type: 'nextMonth' });
      keepAlive(ch1, s);
      playTurn(ch1, s, habit);
    }
    expect(s.arcs['mora_reed_lake']!.stage).toBe('leave');
    let spring = structuredClone(s);
    applyCommand(ch1, spring, { type: 'nextMonth' });
    keepAlive(ch1, spring);
    spring = passBriefing(ch1, spring);
    expect(spring.work.turn.kind).toBe('season');
    if (spring.research.target === undefined) applyCommand(ch1, spring, { type: 'setResearch', target: 'stone_spear' });
    const food = candidatesBySlot(ch1, spring).food[0]!;
    spring = pick(ch1, spring, food.policyId, 'village_boost');
    expect(spring.arcs['mora_reed_lake']).toMatchObject({ ended: true, closedBy: 'reconcile' });
    expect(spring.bonds['artisan']!.level).toBe('normal');
    expect(spring.work.events).not.toContain('mora_leaving');
  });
});
