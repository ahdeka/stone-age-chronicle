// S1-e (⚑ 2차 뒤): 불가의 긴 밤(결속은 평소값까지 · 1년 쿨다운 · 대가 문구 변형), 겨울나기 장작 몫에 가을 소모, 이번 턴 쓰는 양

import { describe, expect, it } from 'vitest';
import { ch1, springGame, toFirstSeason, tweakDef } from '../../test/fixtures';
import { createGame } from '../core/createGame';
import { applyCommand } from '../core/reduce';
import { findEvent, findPolicy, monthDef } from '../core/lookup';
import { applyEffects } from '../effects/apply';
import { optionCostKey, policyCostKey } from '../events/events';
import { villageEffects } from '../policy/village';
import { firstChoice, playTurn } from '../headless';
import { firewoodPerDay } from '../stats/stats';
import { turnFirewood } from './forecast';
import { runCtx } from './month';
import { winterFirewoodLeft } from './upkeep';

const NORMAL = ch1.balance.ration.recoverCohesion.upTo;

describe('S1-e 불가의 긴 밤', () => {
  it('결속 효과 upTo normal: 평소값까지만 오르고, 넘어 있으면 그대로 (내리는 효과는 그대로)', () => {
    const s = springGame('s1e-coh');
    const up = [{ type: 'cohesion' as const, delta: 2, upTo: 'normal' as const }];
    s.cohesion = NORMAL - 1;
    applyEffects(runCtx(ch1, s), up);
    expect(s.cohesion).toBe(NORMAL);
    s.cohesion = NORMAL + 10;
    applyEffects(runCtx(ch1, s), up);
    expect(s.cohesion).toBe(NORMAL + 10);
    applyEffects(runCtx(ch1, s), [{ type: 'cohesion', delta: -3, upTo: 'normal' }]);
    expect(s.cohesion).toBe(NORMAL + 7);
    // 상한이 없으면 예전처럼 오른다
    applyEffects(runCtx(ch1, s), [{ type: 'cohesion', delta: 2 }]);
    expect(s.cohesion).toBe(NORMAL + 9);
  });

  it('"불을 크게 피운다": 평소값 이상이면 결속이 오르지 않고, 대가 문구가 그렇게 바뀐다', () => {
    const ev = findEvent(ch1, 'season_fireside');
    const big = ev.options.find((o) => o.id === 'big_fire')!;
    const s = springGame('s1e-fire');
    s.cohesion = NORMAL;
    applyEffects(runCtx(ch1, s), big.effects.filter((e) => e.type === 'cohesion'));
    expect(s.cohesion).toBe(NORMAL);
    expect(optionCostKey(ch1, s, ev, big, {})).toBe('event.season_fireside.opt.big_fire.cost.full');
    s.cohesion = NORMAL - 5;
    expect(optionCostKey(ch1, s, ev, big, {})).toBe('event.season_fireside.opt.big_fire.cost');
    applyEffects(runCtx(ch1, s), big.effects.filter((e) => e.type === 'cohesion'));
    expect(s.cohesion).toBe(NORMAL - 3);
  });

  it('"장작을 아낀다": 결속 −1, 깃발 없음 (S2-e §5.1 — 공짜 선택지가 아니다)', () => {
    const save = findEvent(ch1, 'season_fireside').options.find((o) => o.id === 'save_wood')!;
    expect(save.effects).toEqual([{ type: 'cohesion', delta: -1 }]);
    const s = springGame('s1e-save-wood');
    const before = s.cohesion;
    applyEffects(runCtx(ch1, s), save.effects);
    expect(s.cohesion).toBe(before - 1);
    expect(s.flags['opportunity.fireside_skipped']).toBeUndefined();
  });

  it('같은 사건은 계절 턴 4턴(1년)에 한 번', () => {
    expect(findEvent(ch1, 'season_fireside').cooldown).toBe(4);
    for (const seed of ['s1e-cd-1', 's1e-cd-2']) {
      const s = toFirstSeason(ch1, springGame(seed));
      const at: number[] = [];
      for (let t = 0; t < 9 && s.step !== 'ended'; t++) {
        playTurn(ch1, s, firstChoice);
        if (s.work.events.includes('season_fireside')) at.push(s.turn);
        applyCommand(ch1, s, { type: 'nextMonth' });
      }
      expect(at.length).toBeGreaterThan(0);
      for (let i = 1; i < at.length; i++) expect(at[i]! - at[i - 1]!).toBeGreaterThanOrEqual(4);
    }
  });
});

describe('S1-e 의례 (마을 일)', () => {
  it('결속은 평소값까지: 카드 효과 줄은 남은 몫만, 평소값 이상이면 "더 오르지 않음" · 대가 문구도 바뀐다', () => {
    const p = findPolicy(ch1, 'village_rite');
    expect(p.cooldown).toBe(0);
    const s = toFirstSeason();
    const cand = { uid: 'x', policyId: 'village_rite', crew: [], score: 0, hint: 'sure' } as never;
    s.cohesion = NORMAL - 2;
    expect(villageEffects(ch1, s, cand)).toContainEqual({ k: 'cohesion', delta: 2 });
    expect(policyCostKey(ch1, s, p)).toBe('policy.village_rite.cost');
    applyEffects(runCtx(ch1, s), [{ type: 'cohesion', delta: 6, upTo: 'normal' }]);
    expect(s.cohesion).toBe(NORMAL);
    expect(villageEffects(ch1, s, cand)).toContainEqual({ k: 'cohesion', delta: 0, full: true });
    expect(policyCostKey(ch1, s, p)).toBe('policy.village_rite.cost.full');
  });
});

describe('S1-e 겨울나기 장작 몫', () => {
  const winterOnly = tweakDef((d) => {
    d.balance.chores.firewoodStockSeasons = ['winter'];
  });
  const perDayMul = (s: ReturnType<typeof springGame>) => firewoodPerDay(ch1, s) / monthDef(ch1, s).firewoodPerDay;
  const autumnPerDay = ch1.calendar.months.filter((m) => m.season === 'autumn').reduce((a, m) => a + m.firewoodPerDay, 0);
  const days = ch1.balance.daysPerPhase * 3;

  it('봄에는 가을(9~11월) 소모를 더한다', () => {
    const s = springGame('s1e-wood');
    const diff = winterFirewoodLeft(ch1, s) - winterFirewoodLeft(winterOnly, s);
    expect(diff).toBeCloseTo(autumnPerDay * days * perDayMul(s), 6);
  });

  it('겨울에는 남은 겨울만 (가을이 앞에 없다)', () => {
    const s = createGame(ch1, { seed: 's1e-wood-feb', presetId: 'year1_feb' });
    expect(monthDef(ch1, s).season).toBe('winter');
    expect(winterFirewoodLeft(ch1, s)).toBeCloseTo(winterFirewoodLeft(winterOnly, s), 6);
  });
});

describe('S1-e 이번 턴 쓰는 양', () => {
  it('장작: 달 턴은 그 달, 계절 턴은 철의 석 달 (달력 하루 소모 × 30 × 거처 · 옷 배율)', () => {
    const y1 = springGame('s1e-use');
    expect(turnFirewood(ch1, y1)).toBeCloseTo(firewoodPerDay(ch1, y1) * 30, 6);
    const y2 = toFirstSeason();
    const { firstMonth, months } = y2.work.turn;
    expect(months).toBe(3);
    const sum = [0, 1, 2].reduce((a, k) => a + monthDef(ch1, y2, firstMonth + k).firewoodPerDay, 0);
    expect(turnFirewood(ch1, y2)).toBeCloseTo(sum * 30 * (firewoodPerDay(ch1, y2) / monthDef(ch1, y2).firewoodPerDay), 6);
  });
});
