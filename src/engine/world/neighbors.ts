// 이웃 집단의 상태 (DESIGN.md §C7, S2-b 뼈대 · S2-e 넘침 방문 · 숨은 힘 · 마지막으로 오간 턴).

import type { ChapterDefinition, Effect, GameState, Id, NeighborState, NeighborStanding } from '../types';
import { nextFloat, seedToState } from '../rng/rng';

export function freshNeighbor(): NeighborState {
  return { met: false, stage: 'none', standing: 'none', grudge: 0, favor: 0 };
}

/** 장 정의의 이웃마다 상태를 둔다 (없는 것만 새로) */
export function ensureNeighbors(def: Pick<ChapterDefinition, 'neighbors'>, state: Pick<GameState, 'neighbors'>): void {
  state.neighbors ??= {};
  for (const n of def.neighbors) state.neighbors[n.id] ??= freshNeighbor();
}

/** 효과 neighbor. 없는 이웃 id는 오류 (검증기가 먼저 잡는다) */
export function applyNeighbor(state: GameState, e: Extract<Effect, { type: 'neighbor' }>): void {
  const n = state.neighbors[e.id];
  if (!n) throw new Error(`unknown neighbor: ${e.id}`);
  if (e.met !== undefined) n.met = e.met;
  if (e.standing !== undefined) n.standing = e.standing;
  if (e.stage !== undefined) n.stage = e.stage;
  if (e.favor) n.favor += e.favor;
  if (e.grudge) n.grudge += e.grudge;
  // 사이가 생기면 만난 것이다
  if (n.standing !== 'none') n.met = true;
  // 무엇이든 오갔으면 마지막으로 오간 턴 (조건 neighbor.since)
  n.contact = state.turn;
}

/** 이웃의 숨은 힘 (S2-e §2.4): 정해 둔 값(프리셋 · 시험)이 없으면 시드와 이웃 id로 따로 뽑는다.
 *  state.rng를 건드리지 않으므로 힘을 읽어도 이후 굴림이 바뀌지 않는다. 범위가 없는 이웃은 0 */
export function neighborPower(def: ChapterDefinition, state: GameState, id: Id): number {
  const n = state.neighbors[id];
  if (n?.power !== undefined) return n.power;
  const r = def.balance.neighbors.power[id];
  if (!r) return 0;
  const [lo, hi] = r;
  return lo + Math.floor(nextFloat(seedToState(`${state.seed}:neighbor:${id}`)) * (hi - lo + 1));
}

/** 이웃 사건이 열렸다: 넘침을 쓰고, 마지막 이웃 사건 턴 · 그 이웃과 오간 턴을 적는다 */
export function markNeighborVisit(state: GameState, id: Id | undefined): void {
  state.neighborVisit.overflow = false;
  state.neighborVisit.lastTurn = state.turn;
  const n = id !== undefined ? state.neighbors[id] : undefined;
  if (n) n.contact = state.turn;
}

/** 만난 이웃 */
export function metNeighbors(state: GameState): Id[] {
  return Object.entries(state.neighbors ?? {})
    .filter(([, n]) => n.met)
    .map(([id]) => id);
}

/** 사이가 이 중 하나인 이웃 (장 정의 순서) */
export function neighborsWith(def: ChapterDefinition, state: GameState, standings: readonly NeighborStanding[]): Id[] {
  return def.neighbors.filter((n) => {
    const s = state.neighbors[n.id];
    return s !== undefined && standings.includes(s.standing);
  }).map((n) => n.id);
}
