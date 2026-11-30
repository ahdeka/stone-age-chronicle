// 헤드리스 진행: UI 없이 전략 함수로 끝까지 진행한다 (시뮬레이터, 디버그 "달 건너뛰기", 재현 테스트)

import type { BoundPolicy, ChapterDefinition, Decision, GameState, Id, PolicySlot } from './types';
import { applyCommand } from './core/reduce';
import { findEvent, findPolicy } from './core/lookup';
import { previewPlan } from './policy/plan';
import { optionStatuses } from './events/events';
import { LEFTOVER_OPTIONS, leftoverAvailable } from './month/month';

export interface Strategy {
  /** 이번 턴 전략: 식량 uid + 마을 일 uid, 또는 큰 일 uid 하나 */
  pickPlan(def: ChapterDefinition, s: GameState): Id[];
  /** 전략을 고르기 전에 연구 목표를 정한다 (없으면 그대로 둔다). 칸 id, 'rest', 또는 undefined(바꾸지 않음) */
  pickResearch?(def: ChapterDefinition, s: GameState): Id | 'rest' | undefined;
  /** 고를 수 있는 선택지 id 목록 중 하나 */
  pickOption(def: ChapterDefinition, s: GameState, d: Decision, options: Id[]): Id;
}

export function availableOptions(def: ChapterDefinition, s: GameState, d: Decision): Id[] {
  if (d.kind === 'leftover') return LEFTOVER_OPTIONS.filter((o) => leftoverAvailable(def, s, o));
  const ev = findEvent(def, d.eventId);
  return optionStatuses(def, s, ev, d.actors)
    .filter((x) => x.available)
    .map((x) => x.option.id);
}

function must(err: string | undefined): void {
  if (err) throw new Error(`headless: ${err}`);
}

/** 이번 턴(달 또는 철)을 정산까지 진행한다 (제자리 변경) */
export function playMonth(def: ChapterDefinition, s: GameState, strat: Strategy): void {
  for (let guard = 0; guard < 50; guard++) {
    if (s.step === 'settlement' || s.step === 'ended') return;
    if (s.step === 'decision') {
      const d = s.work.decision!;
      const opts = availableOptions(def, s, d);
      must(applyCommand(def, s, { type: 'chooseOption', uid: d.uid, optionId: strat.pickOption(def, s, d, opts) }));
    } else {
      const target = strat.pickResearch?.(def, s);
      if (target !== undefined && target !== s.research.target) must(applyCommand(def, s, { type: 'setResearch', target }));
      must(applyCommand(def, s, { type: 'choosePlan', uids: strat.pickPlan(def, s) }));
    }
  }
  throw new Error('headless: month did not finish');
}

/** n턴을 진행한다 (1년차는 달, 2년차부터 철. 제자리 변경). 정산 상태에서 시작해도 된다 */
export function playMonths(def: ChapterDefinition, s: GameState, strat: Strategy, n: number): void {
  for (let i = 0; i < n && s.step !== 'ended'; i++) {
    if (s.step === 'settlement') must(applyCommand(def, s, { type: 'nextMonth' }));
    playMonth(def, s, strat);
  }
}

/** 칸별 후보 (칸 안에서는 점수 순, 마을 일의 "아무것도 하지 않음"은 맨 끝) */
export function candidatesBySlot(def: ChapterDefinition, s: GameState): Record<PolicySlot, BoundPolicy[]> {
  const out: Record<PolicySlot, BoundPolicy[]> = { food: [], village: [], major: [], research: [] };
  for (const c of s.work.candidates) out[findPolicy(def, c.policyId).slot].push(c);
  return out;
}

/** 마을 일 "아무것도 하지 않음" 후보 */
export function idleCandidate(def: ChapterDefinition, s: GameState): BoundPolicy | undefined {
  return s.work.candidates.find((c) => findPolicy(def, c.policyId).idle);
}

/** 식량 하나에 마을 일을 붙여 본다: 같이 고를 수 없거나 없으면 "아무것도 하지 않음" */
export function planWith(def: ChapterDefinition, s: GameState, food: Id, village?: Id): Id[] {
  if (village && !previewPlan(def, s, [food, village]).error) return [food, village];
  const idle = idleCandidate(def, s);
  return idle ? [food, idle.uid] : [food];
}

/** 첫 번째 식량 후보 + 첫 번째 마을 일 후보(같이 고를 수 있으면), 첫 번째 선택지만 고르는 전략 */
export const firstChoice: Strategy = {
  pickPlan: (def, s) => {
    const by = candidatesBySlot(def, s);
    return planWith(def, s, by.food[0]!.uid, by.village[0]?.uid);
  },
  pickOption: (_def, _s, _d, opts) => opts[0]!,
};

/** 턴 하나를 정산까지 (달 턴이면 한 달, 계절 턴이면 한 철). playMonth와 같다 */
export const playTurn = playMonth;
/** n턴을 진행한다 (제자리 변경). 정산 상태에서 시작해도 된다 */
export const playTurns = playMonths;
