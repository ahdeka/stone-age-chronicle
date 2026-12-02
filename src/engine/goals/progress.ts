// 세 과제와 진척 점 (DESIGN.md §C5.1, S2-b). 예전 "목표 · 길 · 진행도" 측정기를 대신한다.
// 점 데이터는 판정기 id와 변수만 가진다. 판정기를 늘리거나 바꾸는 것은 여기서만 한다 (측정기 구조 재사용: 이름 → 함수).
//
// 규칙
// · 점마다 조건이 한 번이라도 맞으면 reached에 남는다 (지나간 겨울, 나중에 바뀐 이웃 사이도 맞은 것으로 센다).
// · 켜진 점 = 앞에서부터 reached가 이어지는 데까지. 뒷 점 조건이 먼저 맞으면 앞 점이 켜지는 턴에 함께 켜진다.
// · 턴 정산(settle)에서 한 번 판정한다. 세 과제의 점이 모두 켜진 턴 = 신석기 (깃발 neolithic, 결말 neolithic).

import type { ChapterDefinition, GameState, GoalState, Id, NeighborStanding } from '../types';
import { isCellDone, peekCell } from '../tech/query';
import { neighborsWith } from '../world/neighbors';
import { offerChronicle, setFlag } from '../effects/apply';

type Params = Record<string, string | number> | undefined;
/** 맞으면 true 또는 길 id(문자열), 아니면 false */
export type GoalTest = (def: ChapterDefinition, state: GameState, params: Params) => boolean | string;

const list = (v: string | number | undefined) => String(v ?? '').split(',').filter(Boolean);

/** 겨울 달 수 (장 달력의 season 'winter') */
export function winterMonths(def: ChapterDefinition): number {
  return def.calendar.months.filter((m) => m.season === 'winter').length;
}

export const GOAL_TESTS: Record<string, GoalTest> = {
  /** 갈래(params.branch)에서 켜진 칸이 params.min개 이상 */
  branchCells: (def, state, params) => {
    const branch = String(params?.['branch']);
    return def.tech.cells.filter((c) => c.branch === branch && isCellDone(state, c.id)).length >= Number(params?.['min'] ?? 1);
  },
  /** 칸(params.cell)이 켜짐. 길 = 칸 id */
  cellDone: (_def, state, params) => {
    const cell = String(params?.['cell']);
    return isCellDone(state, cell) ? cell : false;
  },
  /** 칸(params.cell)이 켜진 뒤 시작한 겨울 한 철을 굶주림 없이 넘김 (배급 감축은 괜찮다).
   *  엔진 값: 겨울 달마다(계절 턴은 단계마다) 그 달의 가장 깊은 굶주림 단계 < 2이면 이어진 달 수(counter winter_fed_streak)가 오르고,
   *  이어짐이 시작된 달(counter winter_fed_from)이 칸이 켜진 달보다 뒤이며, 이어진 달 수가 겨울 달 수(3)에 닿으면 맞음 */
  fedWinterAfter: (def, state, params) => {
    const cell = String(params?.['cell']);
    const c = peekCell(state, cell);
    if (c.status !== 'done' || c.doneMonth === undefined) return false;
    const streak = state.counters['winter_fed_streak'] ?? 0;
    const from = state.counters['winter_fed_from'] ?? 0;
    return streak >= winterMonths(def) && from > c.doneMonth ? cell : false;
  },
  /** 깃발(params.flag)이 섰다. 길 = params.path 앞말로 시작하는 깃발의 뒷말 (예: village_site.field → 'field') */
  flag: (_def, state, params) => {
    if (state.flags[String(params?.['flag'])] === undefined) return false;
    const prefix = params?.['path'] !== undefined ? `${String(params['path'])}.` : undefined;
    const hit = prefix ? Object.keys(state.flags).find((k) => k.startsWith(prefix)) : undefined;
    return hit ? hit.slice(prefix!.length) : true;
  },
  /** 이웃 하나를 만남 (사이가 생긴 이웃도 만난 것). 길 = 처음 만난 이웃 (장 정의 순서) */
  neighborMet: (def, state) => def.neighbors.find((n) => state.neighbors[n.id]?.met || (state.neighbors[n.id]?.standing ?? 'none') !== 'none')?.id ?? false,
  /** 사이(params.in, 쉼표 구분)가 그중 하나인 이웃이 있다. 길 = '<이웃>.<사이>' */
  neighborStanding: (def, state, params) => {
    const ids = neighborsWith(def, state, list(params?.['in']) as NeighborStanding[]);
    const id = ids[0];
    return id ? `${id}.${state.neighbors[id]!.standing}` : false;
  },
};

export function freshGoal(): GoalState {
  return { points: 0, at: [], reached: [false, false, false] };
}

export function ensureGoals(def: Pick<ChapterDefinition, 'goals'>, state: Pick<GameState, 'goals'>): void {
  state.goals ??= {};
  for (const g of def.goals) {
    const s = (state.goals[g.id] ??= freshGoal());
    s.reached ??= [false, false, false];
    s.at ??= [];
  }
}

/** 점마다 지금 조건이 맞는가 (reached와 상관없이) */
export function goalTests(def: ChapterDefinition, state: GameState, goalId: Id): (boolean | string)[] {
  const g = def.goals.find((x) => x.id === goalId);
  if (!g) throw new Error(`unknown goal: ${goalId}`);
  return g.points.map((p) => {
    const t = GOAL_TESTS[p.test];
    if (!t) throw new Error(`unknown goal test: ${p.test}`);
    return t(def, state, p.params);
  });
}

export interface GoalPointEvent {
  goal: Id;
  /** 새로 켜진 점 (1부터) */
  point: number;
}

/** 점을 다시 판정한다. 새로 켜진 점을 돌려준다 (턴 정산이 알림 줄과 연대기를 남긴다). 신석기 깃발도 여기서 */
export function refreshGoals(def: ChapterDefinition, state: GameState): GoalPointEvent[] {
  ensureGoals(def, state);
  const out: GoalPointEvent[] = [];
  for (const g of def.goals) {
    const s = state.goals[g.id]!;
    const tests = goalTests(def, state, g.id);
    // 길: 새로 맞은 점의 판정이 돌려준 길 (뒷 점일수록 나중에 덮는다 — 식량 ③은 길이 없어 ②의 'first_harvest'가 남는다)
    tests.forEach((r, i) => {
      if (r === false || s.reached[i]) return;
      s.reached[i] = true;
      if (typeof r === 'string') s.path = r;
    });
    let n = 0;
    while (n < 3 && s.reached[n]) n++;
    for (let p = s.points + 1; p <= n; p++) {
      s.at.push(state.month);
      out.push({ goal: g.id, point: p });
    }
    s.points = Math.max(s.points, n);
  }
  return out;
}

/** 세 과제의 점이 모두 켜졌는가 (신석기, §C5.3) */
export function allGoalsDone(def: ChapterDefinition, state: GameState): boolean {
  return def.goals.every((g) => (state.goals[g.id]?.points ?? 0) >= 3);
}

/** 턴 정산: 점을 판정하고, 새로 켜진 점은 결과 글 한 줄과 연대기 후보로. 과제의 셋째 점이면 과제 장면 자리(깃발 goal_done.<과제>),
 *  세 과제가 모두 풀리면 깃발 neolithic(이름은 R1-b부터 그대로). 줄은 push로 넣는다 (보고 단계는 부르는 쪽이 고른다) */
export function settleGoals(
  def: ChapterDefinition,
  state: GameState,
  push: (key: string, params: Record<string, string | number | { key: string }>) => void,
): GoalPointEvent[] {
  const lit = refreshGoals(def, state);
  for (const e of lit) {
    push('line.goal.point', { goal: { key: `goal.${e.goal}` }, n: e.point });
    // 연대기: 그 턴에 더 큰 일이 없을 때만 (전략 기록보다 크고, 사람 · 이웃 사건보다 작다)
    offerChronicle(state, 'chron.goal.point', def.balance.chronicle.goalImportance, { goal: { key: `goal.${e.goal}` }, n: e.point });
    if (e.point === 3) setFlag(state, `goal_done.${e.goal}`, true);
  }
  if (allGoalsDone(def, state) && state.flags['neolithic'] === undefined) {
    setFlag(state, 'neolithic', true);
    push('line.goal.neolithic', {});
  }
  return lit;
}

/** 화면용: 과제마다 점 셋 (켜짐 여부와 켜진 달) */
export interface GoalView {
  id: Id;
  points: number;
  at: number[];
  path?: Id;
}

export function goalView(def: ChapterDefinition, state: GameState): GoalView[] {
  return def.goals.map((g) => {
    const s = state.goals?.[g.id];
    return { id: g.id, points: s?.points ?? 0, at: s?.at ?? [], ...(s?.path ? { path: s.path } : {}) };
  });
}
