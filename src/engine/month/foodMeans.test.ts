// 발전이 연 식량 수단 (S1 ⚑ 1차, DESIGN §C9): 들소 몰이는 들소를 잡고, 얼음 낚시 지식은 겨울 여울목 물고기를 두 배로 한다.

import { describe, expect, it } from 'vitest';
import { ch1, idleUid, passBriefing } from '../../test/fixtures';
import type { GameState } from '../types';
import { createGame } from '../core/createGame';
import { applyCommand } from '../core/reduce';
import { findPolicy } from '../core/lookup';
import { firstChoice, playTurn } from '../headless';
import { formCrew, policyHint } from '../policy/candidates';
import { presetCellsDone } from '../tech/tech';
import { stat } from '../stats/stats';
import { isAvailable } from '../policy/candidates';

/** 후보 자리와 상관없이 이 전략을 후보로 넣는다 (점수 순 자리에 들지 않았어도 고를 수 있게) */
function forceCandidate(s: GameState, policyId: string): string {
  const p = findPolicy(ch1, policyId);
  const formed = formCrew(ch1, s, p)!;
  const actors: Record<string, string> = formed.leader ? { leader: formed.leader.id } : {};
  const hint = policyHint(ch1, s, p, { crew: formed.crew, ...(formed.leader ? { leader: formed.leader } : {}), actors });
  const uid = `force-${policyId}`;
  s.work.candidates.push({ uid, policyId, crew: formed.crew.map((x) => x.id), ...(formed.leader ? { leaderId: formed.leader.id } : {}), hint, score: 0 });
  return uid;
}

describe('발전이 연 식량 수단 (S1 ⚑ 1차)', () => {
  it('들소 몰이는 붉은사슴이 아니라 들소를 잡는다 (1년차 2월, 들소가 동쪽 초원에 있다)', () => {
    const caught: Record<string, number> = {};
    for (const seed of ['bison-1', 'bison-2', 'bison-3', 'bison-4', 'bison-5', 'bison-6']) {
      const s = passBriefing(ch1, createGame(ch1, { seed, presetId: 'year1_feb' }));
      expect(s.animals['bison']?.state).toBe('near');
      presetCellsDone(ch1, s, [{ id: 'stone_spear', workedMonths: [] }]);
      expect(isAvailable(ch1, s, findPolicy(ch1, 'bison_drive'))).toBe(true);
      const uid = forceCandidate(s, 'bison_drive');
      expect(applyCommand(ch1, s, { type: 'choosePlan', uids: [uid, idleUid(ch1, s)] })).toBeUndefined();
      playTurn(ch1, s, firstChoice);
      for (const l of s.history[s.history.length - 1]!.ledger) if (l.source.startsWith('catch.') && l.delta > 0 && l.res !== 'hide') caught[l.source] = (caught[l.source] ?? 0) + (l.params?.['n'] ?? 0);
    }
    expect(caught['catch.bison']).toBeGreaterThan(0);
    expect(caught['catch.red_deer']).toBeUndefined();
  });

  it('들소는 봄 시작(3월)에는 멀리 있어 들소 몰이가 나오지 않는다', () => {
    const s = createGame(ch1, { seed: 'bison-spring' });
    presetCellsDone(ch1, s, [{ id: 'stone_spear', workedMonths: [] }]);
    expect(s.animals['bison']?.state).toBe('far');
    expect(isAvailable(ch1, s, findPolicy(ch1, 'bison_drive'))).toBe(false);
  });

  it('얼음 낚시 지식이 있으면 겨울 여울목 물고기(winter_fish)가 두 배다', () => {
    const s = createGame(ch1, { seed: 'ice', presetId: 'year1_feb' });
    const without = structuredClone(s);
    without.knowledge.has = without.knowledge.has.filter((k) => k !== 'ice_fishing');
    const withIt = structuredClone(without);
    withIt.knowledge.has.push('ice_fishing');
    expect(stat(ch1, withIt, 'yield.winter_fish')).toBeCloseTo(2 * stat(ch1, without, 'yield.winter_fish'), 6);
    expect(stat(ch1, without, 'yield.winter_fish')).toBeGreaterThan(0);
  });
});
