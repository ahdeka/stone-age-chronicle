// 떠난 사람 (DESIGN.md §C6.4, docs/plan/s2-d.md §4 "떠난 사람", S2-d-3)
// 떠나 있는 사람은 살아 있지만 여기 있지 않다: 먹지 않고, 일할 사람 · 인구 · 사건 대상에서 빠지고, 상태가 멈춘다.

import { describe, expect, it } from 'vitest';
import { ch1, keepAlive, pickFood, springGame } from '../../test/fixtures';
import { firstChoice, playTurn } from '../headless';
import { applyCommand } from '../core/reduce';
import { phaseNo } from '../core/lookup';
import { deserialize, serialize } from '../save/save';
import { SAVE_VERSION } from '../save/version';
import { matchPerson } from '../conditions/evaluate';
import { chapterResult } from '../goals/result';
import type { GameState, Line } from '../types';
import { ageYears, dailyFoodTotal, departedPeople, population, present, workingAdults } from './people';
import { departPerson, returnPeople } from './departure';
import { seatHolder } from './bonds';

const HUNTERS = { match: { band: ['adult' as const], skill: { id: 'hunt', min: 1 }, ailing: false }, count: 3, prefer: 'hunt' };

/** 로칸이 사냥꾼 셋과 떠난 판 */
function rokanLeft(seed: string, flags: string[] = []): { s: GameState; lines: Line[] } {
  const s = springGame(seed);
  for (const f of flags) s.flags[f] = s.month;
  const lines: Line[] = [];
  departPerson(ch1, s, s.people['rokan']!, { reason: 'north', arc: 'rokan_north', followers: HUNTERS }, lines);
  return { s, lines };
}

describe('떠남', () => {
  it('앞사람과 함께 떠나는 사람: 이름 없고 족장 · 조언자가 아닌 사냥꾼을 숙련 높은 순으로', () => {
    const before = springGame('dep-1');
    const { s, lines } = rokanLeft('dep-1');
    const gone = departedPeople(s);
    expect(gone.map((p) => p.id)).toContain('rokan');
    expect(gone).toHaveLength(4);
    for (const p of gone.filter((x) => x.id !== 'rokan')) {
      expect(p.named).toBeUndefined();
      expect(p.isChief).toBeFalsy();
      expect(p.departed).toMatchObject({ reason: 'north', arc: 'rokan_north', with: 'rokan', since: s.turn, month: s.month });
      expect(p.skills['hunt'] ?? 0).toBeGreaterThanOrEqual(1);
    }
    expect(s.people['rokan']!.departed).toMatchObject({ seat: { id: 'hunt_leader', stance: 'bold' } });
    expect(s.people['rokan']!.departed!.with).toBeUndefined();
    expect(lines.map((l) => l.key)).toContain('line.depart.with');
    // 여기 있는 사람 · 인구 · 일할 사람 · 먹는 양에서 빠진다
    expect(population(s)).toBe(population(before) - 4);
    expect(present(s).some((p) => p.departed)).toBe(false);
    expect(workingAdults(ch1, s)).toBe(workingAdults(ch1, before) - 4);
    expect(dailyFoodTotal(ch1, s)).toBeLessThan(dailyFoodTotal(ch1, before));
    // 사건 대상 (산 사람을 찾는 물음)에 걸리지 않는다
    expect(matchPerson(ch1, s, s.people['rokan']!, { id: 'rokan' })).toBe(false);
  });

  it('조언자가 떠나면 자리의 다음 사람이 잇는다: 보통 (서운함 없음), 제자 깃발이면 따름', () => {
    const plain = rokanLeft('dep-2').s;
    expect(seatHolder(plain, 'hunt_leader')?.id).toBe('tir');
    expect(plain.bonds['hunt_leader']).toMatchObject({ level: 'normal', seatedSince: plain.month });
    expect(plain.people['rokan']!.advisor).toBeUndefined();
    const pupil = rokanLeft('dep-2', ['tir_right_hand']).s;
    expect(pupil.bonds['hunt_leader']!.level).toBe('follow');
    // 앞사람이 서운함이었어도 떠남은 무시당해 죽은 것이 아니다
    const hurt = springGame('dep-2b');
    hurt.bonds['hunt_leader']!.level = 'turned';
    departPerson(ch1, hurt, hurt.people['rokan']!, { reason: 'north' }, []);
    expect(hurt.bonds['hunt_leader']!.level).toBe('normal');
    expect(hurt.bonds['hunt_leader']!.mourn).toBeUndefined();
  });

  it('떠나 있는 동안 먹지 않고 상태가 멈춘다 (굶은 날 · 병), 턴은 그대로 돈다', () => {
    let { s } = rokanLeft('dep-3');
    const r = s.people['rokan']!;
    r.hungerDays = 9;
    r.ailments = [{ kind: 'claw', severity: 2, healsAt: phaseNo(s) + 2 }];
    s = pickFood(ch1, s);
    expect(s.step).toBe('settlement');
    expect(s.people['rokan']).toMatchObject({ hungerDays: 9, alive: true });
    expect(s.people['rokan']!.ailments).toHaveLength(1);
  });
});

describe('돌아옴', () => {
  it('줄기로 떠난 사람이 모두 돌아온다: 나이는 실제대로, 병은 떠날 때 그대로 (낫는 때를 미룸), 자리를 되찾는다', () => {
    const { s } = rokanLeft('dep-4');
    const r = s.people['rokan']!;
    const leftAt = phaseNo(s);
    r.ailments = [{ kind: 'claw', severity: 2, healsAt: leftAt + 2 }];
    const age0 = ageYears(s, r);
    // 여러 턴이 지난다 (1년차 달 턴 열둘 + 2년차 계절 턴 하나)
    for (let i = 0; i < 13 && s.step !== 'ended'; i++) {
      if (s.step === 'settlement') applyCommand(ch1, s, { type: 'nextMonth' });
      keepAlive(ch1, s);
      playTurn(ch1, s, firstChoice);
    }
    expect(s.step).toBe('settlement');
    expect(r.departed).toBeDefined();
    const tir = s.people['tir']!;
    expect(tir.advisor?.seat).toBe('hunt_leader');
    const lines: Line[] = [];
    const now = phaseNo(s);
    expect(returnPeople(ch1, s, { arc: 'rokan_north' }, lines)).toBe(4);
    const back = s.people['rokan']!;
    expect(back.departed).toBeUndefined();
    expect(departedPeople(s)).toHaveLength(0);
    expect(ageYears(s, back)).toBeGreaterThanOrEqual(age0 + 1);
    expect(back.ailments).toEqual([{ kind: 'claw', severity: 2, healsAt: leftAt + 2 + (now - leftAt) }]);
    expect(back.advisor).toEqual({ seat: 'hunt_leader', stance: 'bold' });
    expect(tir.advisor).toBeUndefined();
    expect(s.bonds['hunt_leader']).toMatchObject({ level: 'normal', seatedSince: s.month });
    expect(lines.map((l) => l.key)).toEqual(expect.arrayContaining(['line.seat.regain', 'line.returned.with']));
  });

  it('사람으로 부르면 그 사람과 따라간 사람만 돌아온다', () => {
    const { s } = rokanLeft('dep-5');
    const lines: Line[] = [];
    departPerson(ch1, s, s.people['mora']!, { reason: 'reed_lake', arc: 'mora_reed_lake' }, lines);
    expect(returnPeople(ch1, s, { person: 'mora' }, lines)).toBe(1);
    expect(s.people['mora']!.advisor?.seat).toBe('artisan');
    expect(departedPeople(s)).toHaveLength(4);
    expect(lines.map((l) => l.key)).toContain('line.returned');
  });

  it('장의 결과에 떠나 있는 사람이 남는다', () => {
    const { s } = rokanLeft('dep-6');
    expect(chapterResult(ch1, s).departed).toEqual(departedPeople(s).map((p) => p.id).sort());
    expect(chapterResult(ch1, s).advisors.find((a) => a.seat === 'hunt_leader')).toEqual({ seat: 'hunt_leader', person: 'tir', first: false });
  });
});

describe('세이브 v16', () => {
  it('v15 세이브 → v16: 모양은 그대로. 떠난 사람은 그대로 왕복한다', () => {
    const { s } = rokanLeft('dep-save');
    const back = deserialize(serialize(s), ch1);
    expect(back.ok && back.state).toEqual(s);
    const v15 = springGame('dep-save-15');
    const file = JSON.parse(serialize(v15)) as { saveVersion: number; state: { saveVersion: number } };
    file.saveVersion = 15;
    file.state.saveVersion = 15;
    const r = deserialize(JSON.stringify(file), ch1);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.saveVersion).toBe(SAVE_VERSION);
    // v17(S2-d-4 족장의 자리)부터는 v16 → v17 마이그레이션도 거친다 — 산 족장이 있으면 기본 자리라 모양은 같다
    expect(SAVE_VERSION).toBeGreaterThanOrEqual(16);
    expect(r.state).toEqual({ ...v15, saveVersion: SAVE_VERSION });
  });
});
