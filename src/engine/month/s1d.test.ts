// S1-d (⚑ 1차 뒤 규칙 · 화면 어림): 굶주림 사망(B2), 장작 몫(B3), 겨울 준비 어림(B1), 이번 턴 돌려 보기(B6 · B7)

import { describe, expect, it } from 'vitest';
import { ch1, idleUid, passBriefing, springGame } from '../../test/fixtures';
import { createGame } from '../core/createGame';
import { applyCommand } from '../core/reduce';
import { findPolicy } from '../core/lookup';
import { firstChoice, playTurn } from '../headless';
import { living } from '../people/people';
import { firewoodShare, winterFirewoodLeft } from './upkeep';
import { policyDurable, probeTurn, winterPrep, winterPrepShown } from './forecast';

describe('S1-d 규칙', () => {
  it('B2: 다 먹은 순에는 굶주림으로 쓰러지지 않고, 굶은 날은 30일을 넘지 않는다', () => {
    let fedDeaths = 0;
    for (const seed of ['b2-1', 'b2-2', 'b2-3']) {
      const s = passBriefing(ch1, createGame(ch1, { seed, presetId: 'year1_feb' }));
      for (const p of living(s)) p.hungerDays = 80;
      // 넉넉히 먹인다: 이 달 모든 순이 다 먹은 순
      applyCommand(ch1, s, { type: 'debug', debug: { op: 'setFood', kind: 'dried_meat', kg: 5000 } });
      const pop0 = living(s).length;
      playTurn(ch1, s, firstChoice);
      fedDeaths += pop0 - living(s).length - s.history[s.history.length - 1]!.reports.flatMap((r) => r.alerts ?? []).filter((a) => a.kind === 'death' && a.what !== 'hunger').length;
      expect(s.history[s.history.length - 1]!.reports.flatMap((r) => r.alerts ?? []).some((a) => a.kind === 'death' && a.what === 'hunger')).toBe(false);
      // 상한 30에서 다 먹은 순마다 5일씩 준다 (세 순)
      for (const p of living(s)) expect(p.hungerDays).toBeLessThanOrEqual(30);
    }
    expect(fedDeaths).toBe(0);
  });

  it('B3: 장작이 남은 겨울 필요량(거처 · 옷 배율)을 넘으면 장작 몫 0 (전략이 정한 몫도)', () => {
    const s = springGame('b3');
    const need = winterFirewoodLeft(ch1, s);
    expect(need).toBeGreaterThan(0);
    s.stores.firewood = need - 1;
    expect(firewoodShare(ch1, s)).toBeGreaterThan(0);
    s.stores.firewood = need;
    expect(firewoodShare(ch1, s)).toBe(0);
  });

  it('도토리 갈무리의 대가는 우려내는 사람 2명 (장작 몫 없음), 견과는 오래 가는 식량', () => {
    const p = findPolicy(ch1, 'acorn_grind');
    expect(p.firewoodShare).toBeUndefined();
    expect(p.crew).toMatchObject({ min: 2, max: 2 });
    expect(policyDurable(ch1, 'acorn_grind')).toBe(true);
    expect(policyDurable(ch1, 'nut_gather')).toBe(true);
    expect(policyDurable(ch1, 'river_gather')).toBe(false);
  });
});

describe('S1-d 화면 어림', () => {
  it('B1: 1년차 2월에 보이고, 얼음 낚시를 알면 겨울에 거둘 양이 늘어 모자랄 양이 준다', () => {
    const s = createGame(ch1, { seed: 'b1', presetId: 'year1_feb' });
    expect(winterPrepShown(ch1, s)).toBe(true);
    const without = structuredClone(s);
    without.knowledge.has = without.knowledge.has.filter((k) => k !== 'ice_fishing');
    const withIt = structuredClone(without);
    withIt.knowledge.has.push('ice_fishing');
    const a = winterPrep(ch1, without);
    const b = winterPrep(ch1, withIt);
    expect(a.months).toBe(1);
    // 지식이 없으면 올가미가, 있으면 얼음 구멍 낚시(winter_fish ×2 × 1.3 × 1.8)가 가장 많이 거둔다
    expect(b.harvest).toBeGreaterThan(a.harvest + 50);
    expect(b.short).toBeLessThan(a.short);
    // 봄에는 보이지 않는다
    expect(winterPrepShown(ch1, springGame('b1-spring'))).toBe(false);
  });

  it('B6 · B7: 이번 턴 돌려 보기와 겨울 어림은 상태를 바꾸지 않는다', () => {
    const s = passBriefing(ch1, springGame('b6'));
    const before = JSON.stringify(s);
    const food = s.work.candidates.find((c) => findPolicy(ch1, c.policyId).slot === 'food')!;
    const r = probeTurn(ch1, s, [food.uid, idleUid(ch1, s)], 3);
    expect(r).toHaveLength(3);
    expect(r.every((x) => x.income > 0)).toBe(true);
    winterPrep(ch1, s);
    expect(JSON.stringify(s)).toBe(before);
  });
});
