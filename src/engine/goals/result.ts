// 장의 결과 (DESIGN.md §C5.3): 다음 장의 시작 재료. 지금은 기록만 만든다 (2장에서 읽는다, docs/project-brief.md "장 구조 설계 원칙").

import type { ChapterDefinition, ChapterResult, EndingDef, GameState } from '../types';
import { departedPeople, present, population } from '../people/people';
import { isCellDone } from '../tech/query';

export function chapterResult(def: ChapterDefinition, state: GameState): ChapterResult {
  const alive = present(state);
  return {
    chapterId: def.id,
    ending: state.ending ? { id: state.ending.id, kind: state.ending.kind as EndingDef['kind'], month: state.ending.month } : null,
    tribeName: state.tribeName,
    month: state.month,
    population: population(state),
    goals: Object.fromEntries(
      def.goals.map((g) => {
        const s = state.goals[g.id];
        return [g.id, { points: s?.points ?? 0, ...(s?.path ? { path: s.path } : {}) }];
      }),
    ),
    // 자리 순서대로, 지금 그 자리에 앉은 산 사람
    advisors: def.seats.flatMap((seat) => {
      const p = alive.find((x) => x.advisor?.seat === seat.id);
      return p ? [{ seat: seat.id, person: p.id, first: p.id === seat.first }] : [];
    }),
    // 떠나 있는 사람 (S2-d-3: Person.departed)
    departed: departedPeople(state).map((p) => p.id).sort(),
    neighbors: Object.fromEntries(
      def.neighbors.map((n) => {
        const s = state.neighbors[n.id];
        return [n.id, { met: s?.met ?? false, standing: s?.standing ?? 'none', favor: s?.favor ?? 0, grudge: s?.grudge ?? 0 }];
      }),
    ),
    knowledge: [...state.knowledge.has],
    cellsDone: def.tech.cells.filter((c) => isCellDone(state, c.id)).map((c) => c.id),
    shelter: state.shelter.kind,
  };
}
