// 명령 기록 (S1 ⚑ 1차): 화면처럼 명령을 넣은 판과, 그 기록을 다시 넣은 판이 같다.
// 화면 어림(probeTurn · winterPrep)을 부른 판도 기록을 다시 넣은 판(어림 없음)과 같다 (S1-d).
// 1차 플레이 세이브는 1월에 재현이 갈렸다 — 플레이어가 12월 결과 화면(정산 단계)에서 연구 목표를 바꿔
// 1월 후보를 뽑을 때 마을 일 후보 수(= 난수 지터 수)가 달라졌는데, 이 입력이 history에 남지 않았기 때문이다.

import { describe, expect, it } from 'vitest';
import { ch1, springGame } from '../../test/fixtures';
import type { GameState } from '../types';
import { applyCommand } from '../core/reduce';
import { availableOptions, candidatesBySlot, planWith } from '../headless';
import { researchClosed } from '../tech/tech';
import { previewPlan } from '../policy/plan';
import { probeTurn, winterPrep } from '../month/forecast';
import { replayCommands } from './replay';
import { deserialize, serialize, SAVE_FORMAT } from './save';
import { SAVE_VERSION } from './version';

const openCells = (s: GameState) => ch1.tech.cells.filter((c) => s.tech[c.id]?.status === 'open' || s.tech[c.id]?.status === 'active').map((c) => c.id);

/** 화면에서 하는 것처럼: 고르는 중 목표 바꾸기(→ 쉰다 → 다른 칸), 미리보기, 정산 화면에서 목표 바꾸기, 거부되는 명령 */
function playLikeUi(seed: string, turns: number): GameState {
  const s = springGame(seed);
  for (let t = 0; t < turns && s.step !== 'ended'; t++) {
    if (s.step === 'settlement') {
      // 결과 화면의 나무 판에서 다음 턴 목표를 미리 바꾼다 (사용자 세이브에서 1월 전에 한 일)
      const cells = openCells(s);
      if (t % 3 === 1 && cells.length && !researchClosed(ch1, s)) applyCommand(ch1, s, { type: 'setResearch', target: cells[cells.length - 1]! });
      applyCommand(ch1, s, { type: 'nextMonth' });
    }
    for (let guard = 0; guard < 50 && (s.step === 'policy' || s.step === 'decision'); guard++) {
      if (s.step === 'decision') {
        const d = s.work.decision!;
        const opts = availableOptions(ch1, s, d);
        applyCommand(ch1, s, { type: 'chooseOption', uid: d.uid, optionId: opts[opts.length - 1]! });
        continue;
      }
      if (!researchClosed(ch1, s)) {
        const cells = openCells(s);
        if (cells[0]) applyCommand(ch1, s, { type: 'setResearch', target: cells[0] });
        applyCommand(ch1, s, { type: 'setResearch', target: 'rest' });
        if (cells[1] && t % 2 === 0) applyCommand(ch1, s, { type: 'setResearch', target: cells[1] });
      }
      const by = candidatesBySlot(ch1, s);
      for (const f of by.food) previewPlan(ch1, s, [f.uid, ...(by.village[0] ? [by.village[0].uid] : [])]);
      // 화면 어림 (S1-d B1 · B6 · B7): 식량 카드마다 이번 턴을 돌려 보고 겨울 준비를 어림해도 실제 판의 난수 · 상태는 그대로
      for (const f of [...by.food, ...by.major]) probeTurn(ch1, s, by.major.includes(f) ? [f.uid] : [f.uid, ...(by.village.at(-1) ? [by.village.at(-1)!.uid] : [])], 2);
      winterPrep(ch1, s);
      // 거부되는 명령 (큰 일에 다른 전략 붙이기 · 없는 칸): 기록에 남지 않는다
      if (by.major[0] && by.food[0]) expect(applyCommand(ch1, s, { type: 'choosePlan', uids: [by.major[0].uid, by.food[0].uid] })).toBeTruthy();
      expect(applyCommand(ch1, s, { type: 'setResearch', target: 'no_such_cell' })).toBeTruthy();
      const food = by.food[t % by.food.length]!;
      expect(applyCommand(ch1, s, { type: 'choosePlan', uids: planWith(ch1, s, food.uid, by.village[1]?.uid ?? by.village[0]?.uid) })).toBeUndefined();
    }
  }
  return s;
}

describe('명령 기록 (세이브 v9)', () => {
  it('화면 순서로 넣은 판 = 기록을 다시 넣은 판 (고르는 중 · 정산 화면 목표 바꾸기 포함, 14턴)', () => {
    for (const seed of ['rp-1', 'rp-2']) {
      const s = playLikeUi(seed, 14);
      expect(s.commands.complete).toBe(true);
      expect(s.commands.list.some((c) => c.type === 'setResearch')).toBe(true);
      expect(s.commands.list.some((c) => c.type === 'setResearch' && c.target === 'no_such_cell')).toBe(false);
      const r = replayCommands(ch1, s);
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.state).toEqual(s);
      // 저장 → 불러오기 뒤에도 같다
      const loaded = deserialize(serialize(s), ch1);
      expect(loaded.ok).toBe(true);
      if (loaded.ok) {
        const again = replayCommands(ch1, loaded.state);
        expect(again.ok && again.state).toEqual(s);
      }
    }
  }, 30_000); // 전체를 함께 돌리면 5초를 넘김 (2026-12-03, 시험별 한도)

  it('턴 기록에 결속과 굶은 날(가운데 · 가장 큰 값)이 남는다', () => {
    const s = playLikeUi('rp-3', 12);
    for (const h of s.history) {
      expect(typeof h.cohesion).toBe('number');
      expect(h.hunger!.max).toBeGreaterThanOrEqual(h.hunger!.p50);
    }
    expect(s.history[s.history.length - 1]!.cohesion).toBe(Math.round(s.cohesion * 10) / 10);
  });

  it('v8 세이브: 기록은 빈 채로 complete false (다시 넣기 거부), 정산 화면 세이브면 마지막 턴 결속 · 굶은 날만 채운다', () => {
    const s = playLikeUi('rp-4', 3);
    expect(s.step).toBe('settlement');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const v8 = structuredClone(s) as unknown as Record<string, any>;
    v8['saveVersion'] = 8;
    delete v8['commands'];
    for (const h of v8['history']) {
      delete h.cohesion;
      delete h.hunger;
    }
    const r = deserialize(JSON.stringify({ format: SAVE_FORMAT, generation: 'monthly', saveVersion: 8, chapterId: 'ch1', savedAt: null, state: v8 }), ch1);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.saveVersion).toBe(SAVE_VERSION);
    expect(r.state.commands).toEqual({ complete: false, list: [] });
    expect(r.state.history[0]!.cohesion).toBeUndefined();
    expect(r.state.history[2]!.cohesion).toBe(s.history[2]!.cohesion);
    expect(r.state.history[2]!.hunger).toEqual(s.history[2]!.hunger);
    expect(replayCommands(ch1, r.state)).toEqual({ ok: false, error: 'error.replay.incomplete', at: 0 });
  });
});
