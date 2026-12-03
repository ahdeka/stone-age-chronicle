// 미리 알림 두 번 뒤 죽음 · 경고 셈 다시 정하기 · 케른의 마지막 겨울 · 따름 잇기 · 애도 회복
// (DESIGN.md §C6.4 · docs/plan/s2-d.md §2 · §4 "미리 알림" · "케른 4-B" · "자리 잇기", S2-d-2)

import { describe, expect, it } from 'vitest';
import { ch1, finishMonth, keepAlive, passBriefing, pick, pickFood, springGame, toFirstSeason } from '../../test/fixtures';
import { applyCommand } from '../core/reduce';
import { phaseNo } from '../core/lookup';
import { killPerson } from '../effects/apply';
import { runCtx } from '../month/month';
import { buildAdvice } from '../advice/advice';
import { deserialize, serialize } from '../save/save';
import { SAVE_VERSION } from '../save/version';
import type { GameState, Line, PlanEntry } from '../types';
import { bondMonthEnd, countChoice, settleBonds, settleOmens } from './bonds';

/** 1년 규칙이 끝난 판 (게임 달 14 = 2년차 4월, 턴은 달과 같이 둔다) */
function unprotected(seed: string): GameState {
  const s = springGame(seed);
  s.month = 14;
  s.turn = 14;
  return s;
}
const kill = (s: GameState, id: string, cause: string) => killPerson(runCtx(ch1, s), s.people[id]!, cause);
const lines = (s: GameState) => s.work.reports.flatMap((r) => r.lines).map((l) => l.key);
/** 이번 턴 전략을 범주로만 꾸민다 (경고 · 풀림 시험용) */
function planOf(s: GameState, ...policyIds: string[]): void {
  s.work.plan = policyIds.map((policyId) => ({ slot: 'village', bound: { policyId } }) as unknown as PlanEntry);
}

describe('미리 알림 두 번 뒤에만 죽는다', () => {
  it('알림이 모자라면 죽음 대신 앓음 · 다침 · 쇠약과 알림 하나 — 까닭 다섯 (굶주림 · 병 · 추위 · 사냥 · 사건)', () => {
    const cases: [string, string, string][] = [
      ['rokan', 'hunger', 'weak'],
      ['asha', 'cough', 'weak'],
      ['mora', 'cold', 'frostbite'],
      ['rokan', 'bear', 'fracture'],
      ['kern', 'accident', 'fracture'],
    ];
    for (const [id, cause, ailment] of cases) {
      const s = unprotected(`omen-${cause}`);
      const p = s.people[id]!;
      if (cause === 'cough') p.ailments.push({ kind: 'cough', severity: 2, healsAt: phaseNo(s) + 10 });
      if (cause === 'hunger') p.hungerDays = 30;
      kill(s, id, cause);
      expect(p.alive, cause).toBe(true);
      expect(p.ailments.map((a) => a.kind), cause).toContain(ailment);
      expect(s.bonds[p.advisor!.seat]!.omens, cause).toEqual([s.turn]);
      expect(lines(s), cause).toContain(`line.omen.${p.advisor!.seat}.1`);
      if (cause === 'hunger') expect(p.hungerDays).toBe(30 - ch1.balance.bonds.omen.hungerRelief);
    }
  });

  it('같은 턴의 두 번은 하나로 센다. 서로 다른 앞선 두 턴에 알림을 받은 뒤에만 죽는다', () => {
    const s = unprotected('omen-turns');
    const kern = s.people['kern']!;
    kill(s, 'kern', 'bear');
    kill(s, 'kern', 'bear');
    expect(s.bonds['elder']!.omens).toEqual([14]);
    // 다음 턴: 앞선 알림은 하나뿐 → 또 막고 둘째 알림
    s.turn = 15;
    kill(s, 'kern', 'bear');
    expect(kern.alive).toBe(true);
    expect(s.bonds['elder']!.omens).toEqual([14, 15]);
    expect(lines(s)).toContain('line.omen.elder.2');
    // 둘째 알림을 받은 그 턴에는 아직 죽지 않는다 (알고 나서 고를 턴을 준다)
    kill(s, 'kern', 'bear');
    expect(kern.alive).toBe(true);
    s.turn = 16;
    kill(s, 'kern', 'bear');
    expect(kern.alive).toBe(false);
    expect(s.people['eru']!.advisor?.seat).toBe('elder');
  });

  it('조언 칸: 알림이 남았으면 알림 대사 (자리 키 + 이름), 초상 상태 hurt', () => {
    const s = unprotected('omen-advice');
    const adv = () => buildAdvice(ch1, s).find((a) => a.personId === 'kern')!;
    expect(adv().portrait).toBeUndefined();
    s.bonds['elder']!.omens = [10];
    expect(adv().line.key).toBe('omen.elder.1');
    expect(adv().portrait).toBe('hurt');
    s.bonds['elder']!.omens = [10, 11];
    expect(adv().line.key).toBe('omen.elder.2');
    expect(adv().line.params?.['name']).toBeDefined();
  });

  it('풀림: 돌보기를 고른 턴 끝에 아프지 않으면 하나, 다 먹은 턴이 두 번 이어지고 아프지 않으면 하나', () => {
    const s = unprotected('omen-clear');
    const b = s.bonds['elder']!;
    b.omens = [10, 11];
    // 돌보기 · 아프지 않음 → 하나
    planOf(s, 'village_care');
    s.work.maxHunger = 1;
    settleOmens(ch1, s, [] as Line[]);
    expect(b.omens).toEqual([10]);
    // 돌보기여도 아프면 풀리지 않는다
    s.people['kern']!.ailments.push({ kind: 'weak', severity: 2, healsAt: 999 });
    settleOmens(ch1, s, [] as Line[]);
    expect(b.omens).toEqual([10]);
    s.people['kern']!.ailments = [];
    // 다 먹은 턴 두 번
    planOf(s, 'village_idle');
    s.work.maxHunger = 0;
    settleOmens(ch1, s, [] as Line[]);
    expect(b.omens).toEqual([10]);
    settleOmens(ch1, s, [] as Line[]);
    expect(b.omens).toEqual([]);
    // 이어짐은 굶주린 턴에 끊긴다
    b.omens = [12];
    settleOmens(ch1, s, [] as Line[]);
    s.work.maxHunger = 2;
    settleOmens(ch1, s, [] as Line[]);
    s.work.maxHunger = 0;
    settleOmens(ch1, s, [] as Line[]);
    expect(b.omens).toEqual([12]);
  });

  it('디버그 죽이기는 알림 규칙을 넘는다', () => {
    const s = unprotected('omen-debug');
    expect(applyCommand(ch1, s, { type: 'debug', debug: { op: 'kill', personId: 'asha' } })).toBeUndefined();
    expect(s.people['asha']!.alive).toBe(false);
  });

  it('이름 없는 사람에게는 알림이 없다 (그대로 죽는다)', () => {
    const s = unprotected('omen-plain');
    const p = Object.values(s.people).find((x) => x.alive && !x.advisor && !x.isChief)!;
    kill(s, p.id, 'bear');
    expect(p.alive).toBe(false);
  });
});

describe('경고 셈: 무시했을 때만 (S2-d-2)', () => {
  /** 1년차 가을(9월 = 게임 달 7), 1년 규칙 안 — 경고는 1까지 */
  function autumn(seed: string): GameState {
    const s = springGame(seed);
    s.month = 7;
    return s;
  }
  const seen = (s: GameState) => !!s.bonds['elder']!.warnSeen;
  const sick = (s: GameState, n: number) => {
    const ids = Object.values(s.people).filter((p) => p.alive && !p.advisor && !p.isChief && p.ailments.length === 0).slice(0, n);
    for (const p of ids) p.ailments.push({ kind: 'fracture', severity: 2, healsAt: 999 });
  };

  it('장작: 가을 · 겨울에 7일치 이하인데 장작 일을 고르지 않았을 때만 (겨울 마지막 달은 빼고)', () => {
    const last = springGame('warn-wood-feb');
    last.month = 12; // 2월: 다음 달은 봄
    planOf(last, 'village_idle');
    bondMonthEnd(ch1, last, 0);
    expect(seen(last)).toBe(false);
    const a = autumn('warn-wood');
    planOf(a, 'village_idle');
    bondMonthEnd(ch1, a, 5);
    expect(seen(a)).toBe(true);
    const b = autumn('warn-wood2');
    planOf(b, 'firewood_stockpile');
    bondMonthEnd(ch1, b, 5);
    expect(seen(b)).toBe(false);
    const c = autumn('warn-wood3');
    planOf(c, 'village_idle');
    bondMonthEnd(ch1, c, 20);
    expect(seen(c)).toBe(false);
  });

  it('아픈 사람: ailingMin(3)명 이상인데 돌보기를 고르지 않았을 때만', () => {
    const min = ch1.balance.bonds.warn.ailingMin;
    const a = autumn('warn-sick');
    for (const p of Object.values(a.people)) p.ailments = [];
    planOf(a, 'village_idle');
    sick(a, min - 1);
    bondMonthEnd(ch1, a, 99);
    expect(seen(a)).toBe(false);
    sick(a, 1);
    bondMonthEnd(ch1, a, 99);
    expect(seen(a)).toBe(true);
    const b = autumn('warn-sick2');
    planOf(b, 'nurse_sick');
    sick(b, min + 1);
    bondMonthEnd(ch1, b, 99);
    expect(seen(b)).toBe(false);
  });

  it('위험한 카드를 고르면 센다 (지금과 같음). 1년 안에는 1까지, 1년 뒤에는 쌓인다', () => {
    const s = springGame('warn-cap');
    s.month = 3; // 5월: 판정 턴
    for (let i = 0; i < 3; i++) {
      countChoice(ch1, s, [{ hint: 'risky' }]);
      settleBonds(ch1, s, [] as Line[]);
    }
    expect(s.bonds['elder']!.warnings).toBe(1);
    s.month = 15; // 2년차 5월
    for (let i = 0; i < 2; i++) {
      countChoice(ch1, s, [{ hint: 'unknown' }]);
      settleBonds(ch1, s, [] as Line[]);
    }
    expect(s.bonds['elder']!.warnings).toBe(3);
  });
});

describe('자리 잇기 (S2-d-2)', () => {
  it('앞사람의 믿음 줄기 ① 제자 깃발이 있으면 잇는 사람의 첫 관계는 따름, 없으면 보통', () => {
    for (const [flag, level, key] of [
      [true, 'follow', 'line.seat.succeed.follow'],
      [false, 'normal', 'line.seat.succeed'],
    ] as const) {
      const s = unprotected(`heir-${flag}`);
      if (flag) s.flags['eru_apprentice'] = 5;
      applyCommand(ch1, s, { type: 'debug', debug: { op: 'kill', personId: 'kern' } });
      expect(s.people['eru']!.advisor?.seat).toBe('elder');
      expect(s.bonds['elder']!.level).toBe(level);
      expect(lines(s)).toContain(key);
    }
  });

  it('알림 둘 뒤에 죽었으면(무시당해 죽음) 제자여도 서운함. 애도 의례(장례 · 의례)를 고르면 보통으로', () => {
    const s = unprotected('heir-mourn');
    s.flags['eru_apprentice'] = 5;
    s.bonds['elder']!.omens = [10, 11];
    kill(s, 'kern', 'weak');
    expect(s.people['kern']!.alive).toBe(false);
    expect(s.bonds['elder']).toMatchObject({ level: 'hurt', mourn: true });
    // 판정 턴이 아니어도 그 턴 정산에서 회복 (게임 달 14 = 4월)
    countChoice(ch1, s, [{ tags: ['mourn'] }]);
    const chron = settleBonds(ch1, s, [] as Line[]);
    expect(s.bonds['elder']!.level).toBe('normal');
    expect(s.bonds['elder']!.mourn).toBeUndefined();
    expect(chron.map((c) => c.key)).toContain('chron.bond.mourned');
  });

  it('의례를 고르지 않으면 서운함 그대로', () => {
    const s = unprotected('heir-nomourn');
    s.bonds['elder']!.omens = [10, 11];
    kill(s, 'kern', 'weak');
    countChoice(ch1, s, [{ tags: ['skip_mourn'] }]);
    settleBonds(ch1, s, [] as Line[]);
    expect(s.bonds['elder']!.level).toBe('hurt');
    expect(s.bonds['elder']!.mourn).toBe(true);
  });
});

describe('케른의 마지막 겨울 (arcs.md 4-B, 3차 고정 선택 재현)', () => {
  // 3차 채팅 시험(docs/playtest-log.md "3차 채팅 시험 플레이")의 흐름을 채팅 기록을 바탕으로 다시 짠 고정 선택이다
  // (채팅에서 실제로 고른 카드는 엔진에 없다): 2년차 봄 · 여름에 아픈 사람 셋(경고 기준)을 두고 돌보기를 건너뛰고(마을 일 "모두 먹을 것 모으기"),
  // 가을에 장작이 바닥인데 장작 일을 하지 않는다. 시드: toFirstSeason 기본 'season-0' (1년차를 첫 후보로 돌아 2년차 봄에 닿음).
  // 1년차 끝 경고는 1년 규칙으로 1까지이므로 1로 둔다.

  /** 한 철을 돈다: 전략 고르기 전 손질(prep), 마을 일 villageId (없으면 "모두 먹을 것 모으기") */
  function season(s: GameState, prep: (s: GameState) => void, villageId?: string): GameState {
    keepAlive(ch1, s);
    prep(s);
    let cur = villageId ? pick(ch1, s, villageId) : pickFood(ch1, s);
    cur = finishMonth(ch1, cur);
    expect(cur.step).toBe('settlement');
    applyCommand(ch1, cur, { type: 'nextMonth' });
    return passBriefing(ch1, cur);
  }
  /** 아픈 사람을 경고 기준(ailingMin)만큼 둔다 */
  const sickTwo = (s: GameState) => {
    const min = ch1.balance.bonds.warn.ailingMin;
    const ids = Object.values(s.people).filter((p) => p.alive && !p.advisor && !p.isChief && p.ailments.length === 0);
    for (const p of ids.slice(0, Math.max(0, min - Object.values(s.people).filter((x) => x.alive && x.ailments.length > 0 && !x.advisor).length)))
      p.ailments.push({ kind: 'fracture', severity: 2, healsAt: phaseNo(s) + 60 });
  };
  const lowWood = (s: GameState) => {
    sickTwo(s);
    applyCommand(ch1, s, { type: 'debug', debug: { op: 'setFirewood', kg: 0 } });
  };
  /** 겨울: 아픈 사람을 두고 돌보기 건너뜀. 장작은 넉넉히 (추위로 먼저 죽지 않게 — 죽음은 줄기의 겨울 끝 장면으로 본다) */
  const winter = (s: GameState) => {
    sickTwo(s);
    applyCommand(ch1, s, { type: 'debug', debug: { op: 'setFirewood', kg: 3000 } });
  };
  /** 아픈 사람이 없는 철 (넣었던 다침을 낫게 한다) */
  const healAll = (s: GameState) => {
    for (const p of Object.values(s.people)) if (p.alive && !p.advisor) p.ailments = [];
  };
  const stage = (s: GameState) => s.arcs['kern_last_winter'];
  const history = (s: GameState) => stage(s)?.history.map((h) => h.stage) ?? [];

  function toSpring(): GameState {
    const s = toFirstSeason();
    s.bonds['elder']!.warnings = 1;
    return s;
  }

  it('경고 1 기침 → 경고 2 누움 → 겨울 끝 죽음이 기록 순서대로, 에루가 서운함으로 잇는다', () => {
    let s = toSpring();
    s = season(s, sickTwo); // 봄: 아픈 사람 셋, 돌보기 건너뜀 → 경고 2 → 줄기가 열린다
    expect(s.bonds['elder']!.warnings).toBe(2);
    expect(stage(s)?.stage).toBe('cough');
    s = season(s, sickTwo); // 여름 초입: 기침 (알림 하나), 다시 건너뜀 → 경고 3
    expect(history(s)).toEqual(['cough']);
    expect(s.bonds['elder']!.omens.length).toBe(1);
    expect(s.bonds['elder']!.warnings).toBe(3);
    s = season(s, lowWood); // 가을 초입: 누움 (알림 둘 · 쇠약), 장작 바닥 · 돌보기 없음
    expect(history(s)).toEqual(['cough', 'abed']);
    expect(s.bonds['elder']!.omens.length).toBe(2);
    expect(s.people['kern']!.alive).toBe(true);
    s = season(s, winter); // 겨울: 돌보기 없음 → 겨울 끝(2월 정산)에 마지막 이야기
    const kern = s.people['kern']!;
    expect(kern.alive).toBe(false);
    expect(kern.cause).toBe('weak');
    expect(history(s)).toEqual(['cough', 'abed', 'last']);
    expect(s.people['eru']!.advisor?.seat).toBe('elder');
    expect(s.bonds['elder']).toMatchObject({ level: 'hurt', mourn: true });
    const keys = s.history[s.history.length - 1]!.reports.flatMap((r) => r.lines).map((l) => l.key);
    expect(keys).toContain('arc.kern_last_winter.last');
    expect(keys.indexOf('line.seat.succeed.hurt')).toBeGreaterThan(keys.indexOf('arc.kern_last_winter.last'));
  });

  it('누운 뒤 가을에 돌보기를 고르면 알림이 풀려 겨울에 닫힌다 (죽지 않는다)', () => {
    let s = toSpring();
    s = season(s, sickTwo);
    s = season(s, sickTwo);
    s = season(s, sickTwo, 'village_care'); // 가을: 누움, 그러나 돌보기
    expect(history(s)).toEqual(['cough', 'abed']);
    expect(s.bonds['elder']!.omens.length).toBe(1);
    s = season(s, winter); // 겨울 초입: 화해 장면으로 닫힘
    expect(stage(s)?.closedBy).toBe('reconcile');
    expect(s.people['kern']!.alive).toBe(true);
    expect(s.people['kern']!.advisor?.seat).toBe('elder');
  });

  it('누운 그 철이 겨울이면 그 겨울 끝에는 죽지 않는다 (알고 나서 고를 턴을 하나 준다)', () => {
    let s = toSpring();
    s = season(s, sickTwo); // 봄: 경고 2 → 열림
    s = season(s, healAll); // 여름 초입: 기침, 아픈 사람이 없어 경고 그대로 2
    expect(history(s)).toEqual(['cough']);
    expect(s.bonds['elder']!.warnings).toBe(2);
    s = season(s, sickTwo); // 가을: 경고 2라 누움 없음, 끝에 경고 3
    expect(history(s)).toEqual(['cough']);
    s = season(s, winter); // 겨울 초입: 누움 — 이 겨울 끝에는 죽지 않는다
    expect(history(s)).toEqual(['cough', 'abed']);
    expect(s.people['kern']!.alive).toBe(true);
    expect(stage(s)?.stage).toBe('last');
  });
});

describe('세이브 v15', () => {
  it('v14 세이브 → v15: 자리마다 알림 없음. v15는 그대로 왕복한다', () => {
    const s = unprotected('omen-save');
    s.bonds['elder']!.omens = [10];
    const back = deserialize(serialize(s), ch1);
    expect(back.ok && back.state).toEqual(s);
    const file = JSON.parse(serialize(s)) as { saveVersion: number; state: { saveVersion: number; bonds: Record<string, Record<string, unknown>> } };
    file.saveVersion = 14;
    file.state.saveVersion = 14;
    for (const b of Object.values(file.state.bonds)) delete b['omens'];
    const r = deserialize(JSON.stringify(file), ch1);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.saveVersion).toBe(SAVE_VERSION);
    for (const st of ch1.seats) expect(r.state.bonds[st.id]!.omens).toEqual([]);
  });
});
