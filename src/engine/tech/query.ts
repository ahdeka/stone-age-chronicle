// 발전 칸 조회 (상태를 바꾸지 않는다). 조건 평가기도 쓰므로 타입과 찾기 외에는 가져오지 않는다.

import type { ChapterDefinition, GameState, Id, TechCellDef, TechCellState } from '../types';
import { byId } from '../core/lookup';

export const EPS = 1e-9;

export const findCell = (def: ChapterDefinition, id: Id): TechCellDef => byId(def.tech.cells, id, 'tech cell');

export function freshCell(): TechCellState {
  return { status: 'locked', progress: 0, gifted: 0, log: [] };
}

/** 칸 상태 (없으면 아직 만들지 않은 새 칸으로 본다) */
export function peekCell(state: GameState, id: Id): TechCellState {
  return state.tech[id] ?? freshCell();
}

export function isBranchEnd(cell: TechCellDef): boolean {
  return 'branchDone' in cell.requires;
}

export const isCellDone = (state: GameState, id: Id) => state.tech[id]?.status === 'done';

/** 칸의 일의 양 (§C3.1): 데이터에 work가 있으면 그 값, 없으면 칸 인원 × 철 */
export function cellWork(cell: TechCellDef): number {
  return cell.work ?? cell.crew.adults * cell.seasons;
}

/** 진척 비율 (0~1) */
export function cellShare(def: ChapterDefinition, state: GameState, id: Id): number {
  return peekCell(state, id).progress / cellWork(findCell(def, id));
}

/** 잠긴 칸의 앞 칸 중 먼저 채울 칸 하나 (§C3.1 길):
 *  · 앞 칸 목록(all · any): 켜지지 않은 칸 중 order가 낮은 칸
 *  · 갈래 끝(branchDone): 같은 갈래 앞 칸 중 진척(비율)이 가장 많은 칸, 같으면 order가 낮은 칸 */
function prerequisite(def: ChapterDefinition, state: GameState, cell: TechCellDef): TechCellDef | undefined {
  const r = cell.requires;
  const byOrder = (a: TechCellDef, b: TechCellDef) => a.order - b.order;
  if ('all' in r || 'any' in r) {
    const ids = 'all' in r ? r.all : r.any;
    return ids
      .map((id) => findCell(def, id))
      .filter((c) => !isCellDone(state, c.id))
      .sort(byOrder)[0];
  }
  let best: TechCellDef | undefined;
  for (const c of def.tech.cells) {
    if (c.branch !== cell.branch || c.id === cell.id || c.order >= cell.order || isCellDone(state, c.id)) continue;
    const share = cellShare(def, state, c.id);
    const bs = best ? cellShare(def, state, best.id) : -1;
    if (!best || share > bs + EPS || (Math.abs(share - bs) <= EPS && c.order < best.order)) best = c;
  }
  return best;
}

/** 연구 목표까지의 길 (§C3.1): 지금 채울 칸부터 목표 칸까지. 목표가 켜졌으면 빈 목록.
 *  열린 칸(선물로 열린 칸 포함)은 앞 칸 없이 바로 채운다 */
export function researchPath(def: ChapterDefinition, state: GameState, target: Id): Id[] {
  const path: Id[] = [];
  let cur: TechCellDef | undefined = findCell(def, target);
  for (let guard = 0; cur && guard <= def.tech.cells.length; guard++) {
    if (isCellDone(state, cur.id)) break;
    path.unshift(cur.id);
    if (peekCell(state, cur.id).status !== 'locked') break;
    cur = prerequisite(def, state, cur);
  }
  return path;
}

/** 이번 턴 연구 일이 붙을 칸: 목표가 칸이면 길의 첫 칸. 쉬거나 목표가 없거나 목표가 켜졌으면 없음 */
export function researchCell(def: ChapterDefinition, state: GameState): Id | undefined {
  const t = state.research?.target;
  if (!t || t === 'rest') return undefined;
  return researchPath(def, state, t)[0];
}

/** 이 갈래에서 지금 고를 칸: 열린 칸(진행 중 포함) 중 진척이 가장 많은 칸, 같으면 앞 칸 (§B4.2) */
export function nextCell(def: ChapterDefinition, state: GameState, branch: Id): Id | undefined {
  let best: TechCellDef | undefined;
  for (const cell of def.tech.cells) {
    if (cell.branch !== branch) continue;
    const c = peekCell(state, cell.id);
    if (c.status !== 'open' && c.status !== 'active') continue;
    const bp = best ? peekCell(state, best.id).progress : -1;
    if (!best || c.progress > bp + EPS || (Math.abs(c.progress - bp) <= EPS && cell.order < best.order)) best = cell;
  }
  return best?.id;
}

/** 끝 칸이 켜진 갈래 */
export function branchesDone(def: ChapterDefinition, state: GameState): Id[] {
  return def.tech.branches.filter((b) => def.tech.cells.some((c) => c.branch === b && isBranchEnd(c) && isCellDone(state, c.id)));
}

/** ⓪단계 갈래별 추천 칸 (S1-c): 그 갈래에서 다음에 채울 칸 = 켜지지 않은 칸 중 order가 가장 낮은 칸.
 *  진척 · 점수를 보지 않는다(화면이 특정 칸으로 이끌지 않게). 잠긴 칸이어도 고르면 길이 앞 칸부터 채운다. 다 켜졌으면 없음 */
export function branchNext(def: ChapterDefinition, state: GameState, branch: Id): Id | undefined {
  return def.tech.cells
    .filter((c) => c.branch === branch && !isCellDone(state, c.id))
    .sort((a, b) => a.order - b.order)[0]?.id;
}
