// 조언자 관계 (DESIGN.md §C6.2 · §C6.4, S2-c): 셈 · 판정 · 경고 · 1년 규칙 · 자리 잇기 · 미는 카드 · 세이브

import { describe, expect, it } from 'vitest';
import { ch1, choose, finishMonth, foodCandidate, idleUid, keepAlive, pick, pickFood, run, springGame, toFirstSeason, tweakDef } from '../../test/fixtures';
import { findPolicy } from '../core/lookup';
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

  it('교역 · 불가의 긴 밤 태그 (S2-e): 갈대호수 찾아가기의 몫은 전략 id에서 태그로 옮겨도 같고, 크게 피우면 케른 +1 · 로칸 −1', () => {
    // 옮기기 전: 로칸 싫어함 · 아샤 · 모라 좋아함 (전략 id reed_lake_visit), 케른 0
    for (const hint of ['sure', 'risky'] as const) {
      const it = policyItem(ch1, 'reed_lake_visit', hint);
      expect(it.tags).toEqual(['trade']);
      const want = { elder: hint === 'risky' ? -1 : 0, hunt_leader: -1, seed: 1, artisan: 1 };
      expect(Object.fromEntries(ch1.seats.map((x) => [x.id, itemScore(x, it)]))).toEqual(want);
    }
    const fire = { tags: ['hearth'], hint: 'sure' as const };
    expect(Object.fromEntries(ch1.seats.map((x) => [x.id, itemScore(x, fire)]))).toEqual({ elder: 1, hunt_leader: -1, seed: 0, artisan: 0 });
    // 혼인: 케른 · 아샤 +1, 로칸 0 (kin 싫어함 뺌 — 반대는 대사로만, 2026-12-11 사용자)
    const kin = { tags: ['kin'] };
    expect(Object.fromEntries(ch1.seats.map((x) => [x.id, itemScore(x, kin)]))).toEqual({ elder: 1, hunt_leader: 0, seed: 1, artisan: 0 });
  });

  it('전략을 고르면 자리마다 셈이 쌓인다 (식량 · 마을 일 각 한 항목)', () => {
    const s = pick(ch1, springGame('bond-count'), 'river_gather');
    // 턴 셈(정산 전) 또는 창 셈(정산 뒤, 1년차는 부호)
    const total = (id: string) => s.bonds[id]!.tally + s.bonds[id]!.turnTally;
    expect(total('seed')).toBe(2); // 강가 채집 + 모두 먹을 것 모으기(아무것도 하지 않음, S2-c3에서 아샤 좋아함)
    expect(total('artisan')).toBe(-1); // 모두 먹을 것 모으기 (모라 싫어함, 엇갈림)
  });

  it('사건 선택지도 한 항목: 모라의 제안을 미루면 모라 −1', () => {
    let s = springGame('bond-event');
    expect(applyCommand(ch1, s, { type: 'debug', debug: { op: 'forceEvent', eventId: 'mora_proposal' } })).toBeUndefined();
    const before = s.bonds['artisan']!.turnTally;
    s = choose(ch1, s, 'later');
    expect(s.bonds['artisan']!.turnTally).toBe(before - 1);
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

  it('1년차 달 턴은 그 달 셈의 부호만 창 셈에 넣고, 계절 턴은 셈 그대로 (S2-c2)', () => {
    const s = springGame('bond-sign');
    s.bonds['seed']!.turnTally = 3;
    s.bonds['hunt_leader']!.turnTally = -2;
    judge(s); // 3월: 판정 달이 아니다 — 창 셈만 쌓인다
    expect(s.bonds['seed']).toMatchObject({ tally: 1, turnTally: 0 });
    expect(s.bonds['hunt_leader']!.tally).toBe(-1);
    const y2 = toFirstSeason();
    y2.bonds['seed']!.turnTally = 3;
    y2.bonds['seed']!.level = 'hurt';
    settleBonds(ch1, y2, []);
    expect(y2.bonds['seed']!.level).toBe('normal');
    const y2b = toFirstSeason();
    y2b.bonds['seed']!.level = 'normal';
    y2b.bonds['seed']!.turnTally = 3;
    const th3 = tweakDef((d) => (d.balance.bonds.stepThreshold = 3));
    settleBonds(th3, y2b, []);
    expect(y2b.bonds['seed']!.level).toBe('follow');
  });

  it('한 판정에 오르는 사람 상한: 창 셈 큰 순 → 받아들여진 횟수 순, 걸치는 동점은 모두 그대로, 내려가는 쪽은 상한 없음 (S2-c2)', () => {
    // 문턱 1 · 상한 1로 둔다 (기본값과 무관하게)
    const cap1 = tweakDef((d) => { d.balance.bonds.maxRisePerJudgment = 1; d.balance.bonds.stepThreshold = 1; });
    const at = (f: (s: GameState) => void) => {
      const s = atMay(springGame('bond-cap'));
      f(s);
      settleBonds(cap1, s, []);
      return Object.fromEntries(Object.entries(s.bonds).map(([k, b]) => [k, b.level]));
    };
    // 셈이 큰 쪽만 오른다. 내려가는 쪽은 둘 다
    expect(at((s) => { s.bonds['seed']!.tally = 3; s.bonds['elder']!.tally = 2; s.bonds['hunt_leader']!.tally = -1; s.bonds['artisan']!.tally = -2; }))
      .toEqual({ elder: 'normal', hunt_leader: 'hurt', seed: 'follow', artisan: 'hurt' });
    // 셈이 같으면 미는 카드가 더 받아들여진 쪽
    expect(at((s) => { s.bonds['seed']!.tally = 2; s.bonds['elder']!.tally = 2; s.bonds['elder']!.pushTaken = 3; s.bonds['seed']!.pushTaken = 1; }).elder).toBe('follow');
    // 그래도 같으면 둘 다 그대로
    const tie = at((s) => { s.bonds['seed']!.tally = 2; s.bonds['elder']!.tally = 2; });
    expect([tie['seed'], tie['elder']]).toEqual(['normal', 'normal']);
    // 이미 믿음인 자리는 자리를 차지하지 않는다
    expect(at((s) => { s.bonds['seed']!.level = 'trust'; s.bonds['seed']!.tally = 5; s.bonds['elder']!.tally = 1; }).elder).toBe('follow');
  });

  it('미는 카드를 고르면 그 자리의 받아들여진 횟수가 오르고, 판정 뒤 0', () => {
    let s = springGame('bond-push-taken');
    const uid = s.work.advice.find((x) => x.personId === 'asha')!.policyUid!;
    const slot = findPolicy(ch1, s.work.candidates.find((x) => x.uid === uid)!.policyId).slot;
    const uids = slot === 'food' ? [uid, idleUid(ch1, s)] : slot === 'village' ? [foodCandidate(ch1, s).uid, uid] : [uid];
    s = run(ch1, s, { type: 'choosePlan', uids });
    expect(s.bonds['seed']!.pushTaken).toBe(1);
    // 아샤 말고 다른 자리는 그대로 (미는 카드가 서로 다르다)
    expect(s.bonds['artisan']!.pushTaken).toBe(0);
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
    expect(s.bonds['seed']!.turnTally).toBe(1);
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
    // 미리 알림 두 번 뒤에만 죽는다 (S2-d-2): 앞선 두 턴에 알림을 받은 것으로
    s.bonds['hunt_leader']!.omens = [-2, -1];
    killPerson(runCtx(ch1, s), rokan, 'bear');
    expect(rokan.alive).toBe(false);
    expect(rokan.advisor).toBeUndefined();
    expect(s.people['tir']!.advisor).toEqual({ seat: 'hunt_leader', stance: 'bold' });
    // 알림 둘 뒤에 죽었다 = 무시당해 죽음 → 서운함 (S2-d-2). 알림은 새 사람에게 넘어가지 않는다
    expect(s.bonds['hunt_leader']).toMatchObject({ level: 'hurt', seatedSince: 13, tally: 0, omens: [], mourn: true });
    // 이은 사람도 1년 규칙을 받는다
    expect(isProtectedAdvisor(ch1, s, s.people['tir']!)).toBe(true);
  });

  it('앞사람이 서운함 · 등 돌림이었으면(무시당해 죽음) 잇는 사람의 첫 관계는 서운함', () => {
    const s = springGame('bond-hurt');
    s.month = 13;
    s.bonds['elder']!.level = 'turned';
    s.bonds['elder']!.omens = [-2, -1];
    killPerson(runCtx(ch1, s), s.people['kern']!, 'cough');
    expect(s.people['eru']!.advisor?.seat).toBe('elder');
    expect(s.bonds['elder']!.level).toBe('hurt');
    // 연대기 줄은 턴 정산에서 대표 줄 다음에 남는다 (S2-c3)
    expect(s.work.chronicleAfter?.some((c) => c.key === 'chron.seat.succeed')).toBe(true);
  });

  it('연대기: 자리 잇기 줄은 앞사람의 죽음 줄 다음에 남는다 (S2-c3, 세이브 60달의 케른 → 에루)', () => {
    let s = springGame('bond-chron');
    s.month = 13;
    keepAlive(ch1, s);
    s.bonds['elder']!.omens = [-2, -1];
    killPerson(runCtx(ch1, s), s.people['kern']!, 'cough');
    s = finishMonth(ch1, pickFood(ch1, s));
    expect(s.step).toBe('settlement');
    const keys = s.chronicle.filter((c) => c.month === s.month).map((c) => c.key);
    expect(keys.indexOf('chron.death')).toBeGreaterThanOrEqual(0);
    expect(keys.indexOf('chron.seat.succeed')).toBeGreaterThan(keys.indexOf('chron.death'));
    expect(s.work.chronicleAfter).toBeUndefined();
  });

  it('1년 안의 조언자는 굶주림 쓰러짐에서 빠지고, 1년 뒤에는 쓰러질 수 있다', () => {
    const run = (month: number) => {
      const s = springGame('bond-starve');
      s.month = month;
      s.hungerStage = 2;
      s.people['rokan']!.hungerDays = 400;
      s.bonds['hunt_leader']!.omens = [-2, -1];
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

  it('어느 단계든 카드 조언이 기본, 관계 대사는 단계가 바뀐 바로 다음 턴에만, 등 돌림이 길면 행동 한 줄 (S2-c2)', () => {
    const s = springGame('bond-line2');
    const line = (id: string) => buildAdvice(ch1, s).find((x) => x.personId === id)!.line.key;
    // 믿음이어도 바뀐 지 오래면 카드 조언
    s.bonds['hunt_leader']!.level = 'trust';
    expect(line('rokan').startsWith('advice.')).toBe(true);
    // 지난 턴에 바뀌었으면 관계 대사
    s.bonds['hunt_leader']!.changedAt = s.turn - 1;
    expect(line('rokan')).toBe('bond.hunt_leader.trust');
    // 그 다음 턴부터는 다시 카드 조언
    s.bonds['hunt_leader']!.changedAt = s.turn - 2;
    expect(line('rokan').startsWith('advice.')).toBe(true);
    // 등 돌림에 한 판정 더 머물면 늘 행동 한 줄
    s.bonds['elder']!.level = 'turned';
    s.bonds['elder']!.stayed = 1;
    s.bonds['elder']!.changedAt = s.turn - 5;
    expect(line('kern')).toBe('bond.elder.turned.act');
    s.bonds['elder']!.stayed = 0;
    expect(line('kern').startsWith('advice.')).toBe(true);
  });

  it('판정으로 단계가 바뀌면 다음 턴 조언 칸에 관계 대사가 나온다', () => {
    let s = springGame('bond-next');
    playTurns(ch1, s, firstChoice, 2);
    applyCommand(ch1, s, { type: 'nextMonth' });
    s.bonds['seed']!.tally = 5;
    s = pick(ch1, s, 'river_gather');
    while (s.step === 'decision') s = choose(ch1, s, s.work.decision!.kind === 'leftover' ? 'abandon' : ch1.content.events.find((e) => e.id === (s.work.decision as { eventId: string }).eventId)!.options[0]!.id);
    expect(s.bonds['seed']!.changedAt).toBe(s.turn);
    applyCommand(ch1, s, { type: 'nextMonth' });
    if (s.step === 'policy') expect(s.work.advice.find((x) => x.personId === 'asha')!.line.key).toBe('bond.seed.follow');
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
    for (const st of ch1.seats) expect(r.state.bonds[st.id]).toMatchObject({ level: 'normal', tally: 0, turnTally: 0, pushTaken: 0, seatedSince: 1, warnings: 0, stayed: 0 });
  });

  it('v12 세이브 → v13: 턴 셈 · 받아들여진 횟수 0, 창 셈은 부호만', () => {
    const s = springGame('bond-v13');
    playTurns(ch1, s, firstChoice, 1);
    const file = JSON.parse(serialize(s)) as { saveVersion: number; state: { saveVersion: number; bonds: Record<string, Record<string, unknown>> } };
    file.saveVersion = 12;
    file.state.saveVersion = 12;
    for (const b of Object.values(file.state.bonds)) {
      delete b['turnTally'];
      delete b['pushTaken'];
      delete b['changedAt'];
    }
    file.state.bonds['seed']!['tally'] = 4;
    const r = deserialize(JSON.stringify(file), ch1);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.bonds['seed']).toMatchObject({ tally: 1, turnTally: 0, pushTaken: 0 });
  });

  it('같은 시드 · 같은 선택이면 관계도 같다', () => {
    const a = springGame('bond-seed');
    const b = springGame('bond-seed');
    playTurns(ch1, a, firstChoice, 9);
    playTurns(ch1, b, firstChoice, 9);
    expect(a.bonds).toEqual(b.bonds);
  });
});
