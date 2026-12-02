// 조언자 관계 (DESIGN.md §C6.2 · §C6.4, S2-c): 셈 · 판정 · 경고 · 1년 규칙 · 자리 잇기 · 미는 카드 · 세이브

import { describe, expect, it } from 'vitest';
import { ch1, choose, pick, springGame, toFirstSeason, tweakDef } from '../../test/fixtures';
import { applyCommand } from '../core/reduce';
import { applyEffects, killPerson } from '../effects/apply';
import { allTrue } from '../conditions/evaluate';
import { runCtx } from '../month/month';
import { health } from '../month/upkeep';
import { buildAdvice } from '../advice/advice';
import { deserialize, serialize } from '../save/save';
import { SAVE_VERSION } from '../save/version';
import { firstChoice, playTurns } from '../headless';
import type { GameState, Line } from '../types';
import { countChoice, isJudgeTurn, isProtectedAdvisor, itemScore, policyItem, settleBonds } from './bonds';

const seat = (id: string) => ch1.seats.find((s) => s.id === id)!;
/** 1년차 철 끝 달(5월 = 게임 달 3)의 정산 자리에 둔다 */
function atMay(s: GameState): GameState {
  s.month = 3;
  return s;
}
const judge = (s: GameState) => settleBonds(ch1, s, [] as Line[]);

describe('셈', () => {
  it('좋아함 +1 · 싫어함 −1, 한 항목이 좋아함과 싫어함에 함께 걸리면 0', () => {
    expect(itemScore(seat('seed'), policyItem(ch1, 'river_gather', 'sure'))).toBe(1);
    expect(itemScore(seat('artisan'), policyItem(ch1, 'village_idle', 'sure'))).toBe(-1);
    // 케른: 버티기(좋아함)인데 "위험해 보인다"(싫어함) → 0
    expect(itemScore(seat('elder'), policyItem(ch1, 'winter_stores', 'risky'))).toBe(0);
    expect(itemScore(seat('elder'), policyItem(ch1, 'winter_stores', 'sure'))).toBe(1);
    // 모라는 연구 갈래에 반응하지 않는다 (박차 · 쉰다로만)
    expect(itemScore(seat('artisan'), { branch: 'seed' })).toBe(0);
    expect(itemScore(seat('artisan'), { rest: true })).toBe(-1);
    expect(itemScore(seat('seed'), { branch: 'home' })).toBe(1);
  });

  it('전략을 고르면 자리마다 셈이 쌓인다 (식량 · 마을 일 각 한 항목)', () => {
    const s = pick(ch1, springGame('bond-count'), 'river_gather');
    expect(s.bonds['seed']!.tally).toBe(1); // 강가 채집
    expect(s.bonds['artisan']!.tally).toBe(-1); // 아무것도 하지 않음
  });

  it('사건 선택지도 한 항목: 모라의 제안을 미루면 모라 −1', () => {
    let s = springGame('bond-event');
    expect(applyCommand(ch1, s, { type: 'debug', debug: { op: 'forceEvent', eventId: 'mora_proposal' } })).toBeUndefined();
    const before = s.bonds['artisan']!.tally;
    s = choose(ch1, s, 'later');
    expect(s.bonds['artisan']!.tally).toBe(before - 1);
  });
});

describe('판정', () => {
  it('한 판정에 한 단계 (합 +3이어도), 합 0이면 그대로', () => {
    const s = atMay(springGame('bond-judge'));
    expect(isJudgeTurn(ch1, s)).toBe(true);
    s.bonds['seed']!.tally = 3;
    s.bonds['artisan']!.tally = 0;
    s.bonds['hunt_leader']!.tally = -2;
    const chron = judge(s);
    expect(s.bonds['seed']!.level).toBe('follow');
    expect(s.bonds['artisan']!.level).toBe('normal');
    expect(s.bonds['artisan']!.stayed).toBe(1);
    expect(s.bonds['hunt_leader']!.level).toBe('hurt');
    expect(chron.map((c) => c.key).sort()).toEqual(['chron.bond.follow', 'chron.bond.hurt']);
    // 셈은 판정 뒤 0
    expect(s.bonds['seed']!.tally).toBe(0);
  });

  it('1년차는 철 끝 달(5 · 8 · 11 · 2월)에만 판정한다', () => {
    const s = springGame('bond-month');
    const judged: number[] = [];
    for (let m = 1; m <= 12; m++) {
      s.month = m;
      if (isJudgeTurn(ch1, s)) judged.push(ch1.calendar.months[(s.startMonthIndex + m - 1) % 12]!.number);
    }
    expect(judged).toEqual([5, 8, 11, 2]);
    // 판정 달이 아니면 셈은 그대로 남는다
    s.month = 1;
    s.bonds['seed']!.tally = 2;
    judge(s);
    expect(s.bonds['seed']).toMatchObject({ level: 'normal', tally: 2 });
  });

  it('계절 턴은 철 정산마다 판정한다', () => {
    const s = toFirstSeason();
    expect(isJudgeTurn(ch1, s)).toBe(true);
  });

  it('단계가 바뀐 판정의 정산에는 사람 한 줄과 연대기 한 줄', () => {
    let s = springGame('bond-line');
    playTurns(ch1, s, firstChoice, 2);
    applyCommand(ch1, s, { type: 'nextMonth' });
    s.bonds['seed']!.tally = 5;
    s = pick(ch1, s, 'river_gather');
    while (s.step === 'decision') s = choose(ch1, s, s.work.decision!.kind === 'leftover' ? 'abandon' : ch1.content.events.find((e) => e.id === (s.work.decision as { eventId: string }).eventId)!.options[0]!.id);
    expect(s.month).toBe(3);
    const settle = s.work.reports[s.work.reports.length - 1]!;
    expect(settle.lines.some((l) => l.key === 'line.bond.follow')).toBe(true);
    expect(s.chronicle.some((c) => c.key === 'chron.bond.follow' && c.month === 3)).toBe(true);
  });

  it('효과 bond: step은 곧바로 옮기고, tally는 셈에 더한다. 조건 bond는 단계 · 머문 판정 수', () => {
    const s = springGame('bond-effect');
    applyEffects(runCtx(ch1, s), [{ type: 'bond', seat: 'elder', step: 1 }, { type: 'bond', seat: 'seed', tally: 1 }]);
    expect(s.bonds['elder']!.level).toBe('follow');
    expect(s.bonds['seed']!.tally).toBe(1);
    expect(allTrue(ch1, s, [{ type: 'bond', seat: 'elder', level: ['follow', 'trust'], since: { max: 0 } }])).toBe(true);
    expect(allTrue(ch1, s, [{ type: 'bond', seat: 'elder', level: ['trust'] }])).toBe(false);
  });
});

describe('경고 셈 (어른 자리)', () => {
  it('한 판정 창에 최대 +1, 돌보기를 고르면 하나 지운다', () => {
    const s = atMay(springGame('bond-warn'));
    countChoice(ch1, s, [{ hint: 'risky' }, { hint: 'unknown' }, { hint: 'risky' }]);
    judge(s);
    expect(s.bonds['elder']!.warnings).toBe(1);
    // 경고할 일 + 돌보기 → 그대로
    countChoice(ch1, s, [{ hint: 'risky' }, policyItem(ch1, 'village_care', 'sure')]);
    judge(s);
    expect(s.bonds['elder']!.warnings).toBe(1);
    // 돌보기만 → 하나 지움
    countChoice(ch1, s, [policyItem(ch1, 'village_care', 'sure')]);
    judge(s);
    expect(s.bonds['elder']!.warnings).toBe(0);
    // 다른 자리는 경고를 세지 않는다
    expect(s.bonds['hunt_leader']!.warnings).toBe(0);
  });
});

describe('1년 규칙 · 자리 잇기', () => {
  it('자리에 앉은 지 1년 안의 조언자는 죽음 효과에 다치고, 1년 뒤에는 죽는다. 자리는 다음 사람이 잇는다', () => {
    const s = springGame('bond-year');
    const rokan = s.people['rokan']!;
    expect(isProtectedAdvisor(ch1, s, rokan)).toBe(true);
    killPerson(runCtx(ch1, s), rokan, 'bear');
    expect(rokan.alive).toBe(true);
    expect(rokan.ailments.map((a) => a.kind)).toEqual(['fracture']);
    // 추위는 동상
    killPerson(runCtx(ch1, s), s.people['asha']!, 'cold');
    expect(s.people['asha']!.ailments.map((a) => a.kind)).toEqual(['frostbite']);

    s.month = 13;
    expect(isProtectedAdvisor(ch1, s, rokan)).toBe(false);
    s.bonds['hunt_leader']!.level = 'trust';
    killPerson(runCtx(ch1, s), rokan, 'bear');
    expect(rokan.alive).toBe(false);
    expect(rokan.advisor).toBeUndefined();
    expect(s.people['tir']!.advisor).toEqual({ seat: 'hunt_leader', stance: 'bold' });
    expect(s.bonds['hunt_leader']).toMatchObject({ level: 'normal', seatedSince: 13, tally: 0 });
    // 이은 사람도 1년 규칙을 받는다
    expect(isProtectedAdvisor(ch1, s, s.people['tir']!)).toBe(true);
  });

  it('앞사람이 서운함 · 등 돌림이었으면(무시당해 죽음) 잇는 사람의 첫 관계는 서운함', () => {
    const s = springGame('bond-hurt');
    s.month = 13;
    s.bonds['elder']!.level = 'turned';
    killPerson(runCtx(ch1, s), s.people['kern']!, 'cough');
    expect(s.people['eru']!.advisor?.seat).toBe('elder');
    expect(s.bonds['elder']!.level).toBe('hurt');
    expect(s.chronicle.some((c) => c.key === 'chron.seat.succeed')).toBe(true);
  });

  it('1년 안의 조언자는 굶주림 쓰러짐에서 빠지고, 1년 뒤에는 쓰러질 수 있다', () => {
    const run = (month: number) => {
      const s = springGame('bond-starve');
      s.month = month;
      s.hungerStage = 2;
      s.people['rokan']!.hungerDays = 400;
      const ctx = runCtx(ch1, s);
      for (let i = 0; i < 60 && s.people['rokan']!.alive; i++) health(ctx);
      return s.people['rokan']!.alive;
    };
    expect(run(5)).toBe(true);
    expect(run(14)).toBe(false);
  });

  it('디버그 죽이기는 1년 규칙을 넘는다', () => {
    const s = springGame('bond-debug');
    expect(applyCommand(ch1, s, { type: 'debug', debug: { op: 'kill', personId: 'mora' } })).toBeUndefined();
    expect(s.people['mora']!.alive).toBe(false);
    expect(s.people['jeka']!.advisor?.seat).toBe('artisan');
  });
});

describe('미는 카드 (Q2)', () => {
  it('자리 순서대로, 좋아하는 카드를 민다. 둘이 같은 카드를 좋아하면 둘째는 다음으로 좋아하는 카드', () => {
    // 어른도 사냥을 좋아하게 바꿔, 어른(앞 순서)과 사냥 자리가 같은 카드를 좋아하게 한다
    const def = tweakDef((d) => d.seats.find((x) => x.id === 'elder')!.likes!.push({ category: 'hunt' }));
    const s = springGame('bond-push', def);
    const liked = (seatId: string) => s.work.candidates.filter((c) => itemScore(def.seats.find((x) => x.id === seatId)!, policyItem(def, c.policyId, c.hint)) > 0);
    const advice = buildAdvice(def, s);
    const by = (id: string) => advice.find((a) => a.personId === id)!.policyUid;
    const hunts = s.work.candidates.filter((c) => def.content.policies.find((p) => p.id === c.policyId)!.category === 'hunt');
    expect(hunts.length).toBeGreaterThanOrEqual(1);
    expect(liked('elder').map((c) => c.uid)).toContain(by('kern'));
    expect(by('rokan')).not.toBe(by('kern'));
    // 로칸이 좋아하는 카드가 남아 있었다면 그중 하나
    const left = liked('hunt_leader').filter((c) => c.uid !== by('kern'));
    if (left.length > 0) expect(left.map((c) => c.uid)).toContain(by('rokan'));
    expect(new Set(advice.map((a) => a.policyUid)).size).toBe(advice.length);
  });

  it('관계가 보통이 아니면 관계 대사, 등 돌림이 길면 행동 한 줄', () => {
    const s = springGame('bond-line2');
    s.bonds['hunt_leader']!.level = 'trust';
    s.bonds['elder']!.level = 'turned';
    s.bonds['elder']!.stayed = 1;
    const a = buildAdvice(ch1, s);
    expect(a.find((x) => x.personId === 'rokan')!.line.key).toBe('bond.hunt_leader.trust');
    expect(a.find((x) => x.personId === 'kern')!.line.key).toBe('bond.elder.turned.act');
    expect(a.find((x) => x.personId === 'asha')!.line.key.startsWith('advice.')).toBe(true);
  });
});

describe('세이브 · 재현', () => {
  it('v11 세이브 → v12: 자리마다 보통 · 셈 0 · 게임 시작부터 앉음. v12는 그대로 왕복한다', () => {
    const s = springGame('bond-save');
    playTurns(ch1, s, firstChoice, 4);
    const back = deserialize(serialize(s), ch1);
    expect(back.ok && back.state).toEqual(s);

    const file = JSON.parse(serialize(s)) as { saveVersion: number; state: Record<string, unknown> };
    file.saveVersion = 11;
    file.state['saveVersion'] = 11;
    file.state['bonds'] = {};
    const r = deserialize(JSON.stringify(file), ch1);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.saveVersion).toBe(SAVE_VERSION);
    for (const st of ch1.seats) expect(r.state.bonds[st.id]).toMatchObject({ level: 'normal', tally: 0, seatedSince: 1, warnings: 0, stayed: 0 });
  });

  it('같은 시드 · 같은 선택이면 관계도 같다', () => {
    const a = springGame('bond-seed');
    const b = springGame('bond-seed');
    playTurns(ch1, a, firstChoice, 9);
    playTurns(ch1, b, firstChoice, 9);
    expect(a.bonds).toEqual(b.bonds);
  });
});
