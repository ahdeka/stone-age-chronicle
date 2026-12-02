// 이웃 집단의 상태 (DESIGN.md §C7, S2-b 뼈대). 이웃 줄기 · 넘침 방문 · 힘 계산은 S2-e.

import type { ChapterDefinition, Effect, GameState, Id, NeighborState, NeighborStanding } from '../types';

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
