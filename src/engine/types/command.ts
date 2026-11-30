import type { Id } from './common';
import type { GameState } from './state';

export type DebugOp =
  | { op: 'setFood'; kind: Id; kg: number }
  | { op: 'setFirewood'; kg: number }
  | { op: 'setCohesion'; value: number }
  | { op: 'setFlag'; id: Id; set: boolean }
  | { op: 'kill'; personId: Id }
  | { op: 'forceEvent'; eventId: Id };

export type Command =
  /** 이번 턴 전략: 식량 1개 + 마을 일 1개, 또는 (1년차) 큰 일 1개 (후보 uid). 연구는 연구 목표에서 엔진이 붙인다 */
  | { type: 'choosePlan'; uids: Id[] }
  /** 연구 목표 (§C3.1): 칸 id, 'rest' = 쉰다. 언제든 바꿀 수 있고, 전략을 고르기 전이면 이번 턴부터, 아니면 다음 턴부터 */
  | { type: 'setResearch'; target: Id | 'rest' }
  | { type: 'chooseOption'; uid: Id; optionId: Id }
  /** 정산을 다 봤다 → 다음 달 월초 */
  | { type: 'nextMonth' }
  | { type: 'debug'; debug: DebugOp };
// M4 이후: setStandingOrder, adjustLabor

export interface ReduceResult {
  state: GameState;
  error?: string;
}
