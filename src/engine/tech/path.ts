// 연구 길과 연구 후보 (§C3.1, S2-c3). 칸의 연구 후보 조건(TechCellDef.when)은 조건 평가기를 쓰므로
// query.ts(평가기가 가져다 쓰는 쪽)와 나눠 둔다 — 순환 import를 만들지 않으려고.
//
// 연구 후보 조건 (S2-c3): 칸의 효과가 사는 곳 같은 조건에서만 작동하면(굴 다지기 = 바위굴) 그 조건일 때만 연구 후보가 된다.
// 같은 자리(갈래 × order)를 쓰는 쌍둥이 칸(굴 다지기 / 야영지 다지기)은 조건이 서로 갈마든다. 켜진 칸은 조건을 보지 않는다.

import type { ChapterDefinition, GameState, Id, TechCellDef } from '../types';
import { allTrue } from '../conditions/evaluate';
import { cellShare, EPS, findCell, isCellDone, peekCell } from './query';

/** 지금 연구 후보가 될 수 있는 칸인가 (when 조건, 켜진 칸은 늘 참) */
export function cellAvailable(def: ChapterDefinition, state: GameState, cell: TechCellDef | Id): boolean {
  const c = typeof cell === 'string' ? findCell(def, cell) : cell;
  if (!c.when || c.when.length === 0 || isCellDone(state, c.id)) return true;
  return allTrue(def, state, c.when);
}

/** 잠긴 칸의 앞 칸 중 먼저 채울 칸 하나 (§C3.1 길):
 *  · 앞 칸 목록(all · any): 켜지지 않은 칸 중 order가 낮은 칸. any는 지금 연구 후보인 칸을 먼저 본다(쌍둥이 칸)
 *  · 갈래 끝(branchDone): 같은 갈래 앞 칸 중 진척(비율)이 가장 많은 칸, 같으면 order가 낮은 칸 (연구 후보인 칸만) */
function prerequisite(def: ChapterDefinition, state: GameState, cell: TechCellDef): TechCellDef | undefined {
  const r = cell.requires;
  const byOrder = (a: TechCellDef, b: TechCellDef) => a.order - b.order;
  if ('all' in r || 'any' in r) {
    const ids = 'all' in r ? r.all : r.any;
    const left = ids
      .map((id) => findCell(def, id))
      .filter((c) => !isCellDone(state, c.id))
      .sort(byOrder);
    return 'any' in r ? (left.find((c) => cellAvailable(def, state, c)) ?? left[0]) : left[0];
  }
  let best: TechCellDef | undefined;
  for (const c of def.tech.cells) {
    if (c.branch !== cell.branch || c.id === cell.id || c.order >= cell.order || isCellDone(state, c.id) || !cellAvailable(def, state, c)) continue;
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

/** 연구 목표가 지금 갈 수 없는 칸인가 (목표 칸이나 길의 첫 칸이 연구 후보가 아님. 예: 굴 다지기를 연구하다 굴을 떠남) */
export function targetUnavailable(def: ChapterDefinition, state: GameState): Id | undefined {
  const t = state.research?.target;
  if (!t || t === 'rest' || isCellDone(state, t)) return undefined;
  if (!cellAvailable(def, state, t)) return t;
  const first = researchPath(def, state, t)[0];
  return first && !cellAvailable(def, state, first) ? t : undefined;
}

/** ⓪단계 갈래별 추천 칸 (S1-c): 그 갈래에서 다음에 채울 칸 = 켜지지 않은 칸 중 order가 가장 낮은 칸.
 *  진척 · 점수를 보지 않는다(화면이 특정 칸으로 이끌지 않게). 잠긴 칸이어도 고르면 길이 앞 칸부터 채운다. 다 켜졌으면 없음.
 *  지금 연구 후보가 아닌 칸(쌍둥이 칸의 다른 쪽)은 건너뛴다 */
export function branchNext(def: ChapterDefinition, state: GameState, branch: Id): Id | undefined {
  return def.tech.cells
    .filter((c) => c.branch === branch && !isCellDone(state, c.id) && cellAvailable(def, state, c))
    .sort((a, b) => a.order - b.order)[0]?.id;
}
