// 발전 나무와 연구 (DESIGN.md §B3, §C3)
//
// 칸 상태: 잠김 → (앞 칸 조건, 또는 선물) → 열림 → (진척 > 0) → 진행 중 → (진척 ≥ 일의 양) → 켜짐
// 진척 단위는 "일"(한 사람이 한 철 일한 양, §C3.1). 칸의 일의 양 = 칸 인원 × 철 (데이터 work가 앞선다).
// 연구는 전략이 아니라 상태다(state.research): 목표 하나, 언제든 바꾸고, 바꿔도 진척은 남는다.
// 계획을 정할 때(previewPlan) 연구 목표의 길에서 이번 턴 칸을 골라 연구 항목(slot 'research')을 붙이고,
// 턴 정산(settleResearch)에서 연구 무리 × 턴의 철 + 가속 하나 + 넘긴 몫만큼 그 칸에 일이 쌓인다.

import type { ChapterDefinition, GameState, Id, PolicyTemplate, TechCellDef, TechCellState, TechLogEntry } from '../types';
import { cellWork, EPS, findCell, freshCell, isBranchEnd, isCellDone, peekCell } from './query';
import { cellAvailable, targetUnavailable } from './path';
import { allTrue } from '../conditions/evaluate';
import { findPolicy, monthDef } from '../core/lookup';
import { addCohesion, currentReport, grantKnowledge, ledger, offerChronicle, raiseFacility, type RunCtx } from '../effects/apply';
import { eat, totalKg } from '../stores/food';
import { isPresent } from '../people/people';

/** 연구 항목 전략 id: 칸 id 앞에 붙인다 (문자열 policy.research_<칸>.*) */
export const RESEARCH_POLICY_PREFIX = 'research_';
export const researchPolicyId = (cellId: Id) => `${RESEARCH_POLICY_PREFIX}${cellId}`;

function cellState(state: GameState, id: Id): TechCellState {
  return (state.tech[id] ??= freshCell());
}

/** 앞 칸 조건 */
export function requiresMet(def: ChapterDefinition, state: GameState, cell: TechCellDef): boolean {
  const r = cell.requires;
  if ('all' in r) return r.all.every((id) => isCellDone(state, id));
  if ('any' in r) return r.any.some((id) => isCellDone(state, id)) || (r.or !== undefined && r.or.length > 0 && allTrue(def, state, r.or));
  const done = def.tech.cells.filter((c) => c.branch === r.branchDone && c.id !== cell.id && isCellDone(state, c.id)).length;
  return done >= r.min;
}

/** 선물로 채울 수 있는 몫 (일) */
export function giftCap(def: ChapterDefinition, cell: TechCellDef): number {
  return (cell.gift?.maxShare ?? def.balance.tech.giftMaxShare) * cellWork(cell);
}

/** 장 정의의 칸마다 상태를 만든다. 새로 만든 칸은 이미 아는 지식이 주는 선물(KnowledgeDef.grantEffects의 tech 선물, 칸 일의 비율)을
 *  받은 것으로 본다 — 칸 상태가 없던 세이브에서 1년차 겨울 준비(끌개 엮기, 저장 구덩이)를 마친 경우 (§B3.3) */
export function ensureTech(def: ChapterDefinition, state: GameState): void {
  state.research ??= { carry: 0 };
  const fresh = new Set<Id>();
  for (const cell of def.tech.cells) {
    if (state.tech[cell.id]) continue;
    cellState(state, cell.id);
    fresh.add(cell.id);
  }
  for (const k of state.knowledge.has) {
    for (const e of def.knowledge.find((x) => x.id === k)?.grantEffects ?? []) {
      if (e.type !== 'tech' || !e.gift || !fresh.has(e.id)) continue;
      const cell = findCell(def, e.id);
      const c = cellState(state, e.id);
      const add = Math.min(e.gift * cellWork(cell), giftCap(def, cell) - c.gifted, cellWork(cell) - c.progress);
      if (add <= EPS) continue;
      c.progress += add;
      c.gifted += add;
      c.log.push({ kind: 'gift', ...(e.by ? { by: e.by } : {}), amount: add, month: state.month });
    }
  }
  refreshTech(def, state);
}

/** 시작 프리셋의 켜진 칸 (개발용 2년차 시작 등): 부족이 workedMonths에 한 달씩 일해 켠 것으로 기록한다 (일의 양을 달 수로 나눔).
 *  칸이 주는 지식·시설도 준다. 잔치·연대기·서술 줄은 남기지 않는다 (게임 시작 전의 일) */
export function presetCellsDone(def: ChapterDefinition, state: GameState, cells: { id: Id; workedMonths: number[] }[]): void {
  ensureTech(def, state);
  for (const { id, workedMonths } of cells) {
    const cell = findCell(def, id);
    const c = cellState(state, id);
    const work = cellWork(cell);
    c.status = 'done';
    c.progress = work;
    c.costPaid = true;
    const per = workedMonths.length ? (work - c.gifted) / workedMonths.length : 0;
    c.log = [...c.log.filter((l) => l.kind === 'gift'), ...workedMonths.map((month) => ({ kind: 'work' as const, amount: per, month }))];
    c.doneMonth = workedMonths.length ? Math.max(...workedMonths) : state.month;
    for (const k of cell.grants?.knowledge ?? []) if (!state.knowledge.has.includes(k)) state.knowledge.has.push(k);
    for (const f of cell.grants?.facility ?? []) state.facilities[f] = (state.facilities[f] ?? 0) + 1;
  }
  refreshTech(def, state);
}

/** 시작 프리셋의 연구 (개발용 1년차 2월 시작 등, S1-c): 칸 진척(비율, 이미 받은 선물 포함)을 부족이 workedMonths에 일한 것으로 기록하고 목표를 정한다 */
export function presetResearch(def: ChapterDefinition, state: GameState, r: NonNullable<import('../types').StartPreset['research']>): void {
  ensureTech(def, state);
  for (const { id, share, workedMonths } of r.progress ?? []) {
    const cell = findCell(def, id);
    const c = cellState(state, id);
    const want = Math.min(cellWork(cell), share * cellWork(cell));
    const add = Math.max(0, want - c.progress);
    if (add <= EPS) continue;
    c.progress += add;
    c.costPaid = true;
    const per = workedMonths.length ? add / workedMonths.length : add;
    for (const month of workedMonths.length ? workedMonths : [state.month]) c.log.push({ kind: 'work', amount: per, month });
  }
  refreshTech(def, state);
  if (r.target !== undefined) state.research.target = r.target;
}

/** 칸 상태를 다시 맞춘다 (열림은 되돌아가지 않는다) */
export function refreshTech(def: ChapterDefinition, state: GameState): void {
  // 앞 칸이 켜지면 뒤 칸이 열리므로, 바뀌지 않을 때까지
  for (let pass = 0; pass < def.tech.cells.length + 1; pass++) {
    let changed = false;
    for (const cell of def.tech.cells) {
      const c = cellState(state, cell.id);
      if (c.status === 'done') continue;
      const open = c.status !== 'locked' || requiresMet(def, state, cell) || (c.gifted > EPS && !isBranchEnd(cell));
      const next = open ? (c.progress > EPS ? 'active' : 'open') : 'locked';
      if (next !== c.status) {
        c.status = next;
        changed = true;
      }
    }
    if (!changed) return;
  }
}

/** 칸에 진척을 더한다 (일 단위). 선물은 칸의 상한까지, 모두 칸의 일의 양까지. 실제로 더한 양을 돌려준다.
 *  잠긴 칸에는 선물만 붙는다(선물이 칸을 연다, §B3.4) */
export function addTechProgress(ctx: RunCtx, id: Id, amount: number, kind: TechLogEntry['kind'], by?: Id): number {
  const { def, state } = ctx;
  const cell = findCell(def, id);
  const c = cellState(state, id);
  if (c.status === 'done' || amount <= EPS) return 0;
  let add = Math.min(amount, cellWork(cell) - c.progress);
  if (kind === 'gift') add = Math.min(add, giftCap(def, cell) - c.gifted);
  if (add <= EPS) return 0;
  c.progress += add;
  if (kind === 'gift') c.gifted += add;
  c.log.push({ kind, ...(by ? { by } : {}), amount: add, month: state.month });
  refreshTech(def, state);
  if (c.status !== 'locked' && c.progress >= cellWork(cell) - EPS) completeCell(ctx, id);
  return add;
}

const cellLabel = (id: Id) => ({ key: `tech.${id}` });

function techLine(state: GameState, key: string, params: Record<string, number | { key: string }>): void {
  currentReport(state).lines.push({ key, params, group: 'growth' });
}

/** 칸이 켜진다: 지식·시설을 주고, 작은 잔치(결속), 연대기, 뒤 칸이 열린다. 연구 목표였으면 목표가 빈다(⓪단계) */
function completeCell(ctx: RunCtx, id: Id): void {
  const { def, state } = ctx;
  const cell = findCell(def, id);
  const c = cellState(state, id);
  c.status = 'done';
  c.progress = cellWork(cell);
  c.doneMonth = state.month;
  if (state.research?.target === id) delete state.research.target;
  for (const k of cell.grants?.knowledge ?? []) if (!state.knowledge.has.includes(k)) grantKnowledge(ctx, k);
  for (const f of cell.grants?.facility ?? []) raiseFacility(ctx, f, 1);
  addCohesion(state, def, def.balance.tech.doneCohesion, 'tech.done');
  techLine(state, 'line.tech.done', { cell: cellLabel(id) });
  offerChronicle(state, 'chron.tech.done', def.balance.chronicle.builtImportance, { cell: cellLabel(id) });
  state.work.notable = true;
  refreshTech(def, state);
}

// ── 시작 비용 ──

/** 이 칸에 이번 턴 연구 일을 붙일 수 있는가: 열려 있고, 시작 철, 처음이면 비용 */
export function canStartCell(def: ChapterDefinition, state: GameState, id: Id): boolean {
  return startBlock(def, state, id) === undefined;
}

/** 연구 일을 붙일 수 없는 까닭: locked(잠김) / season(시작할 수 있는 철이 아님) / cost(비용 모자람) */
export function startBlock(def: ChapterDefinition, state: GameState, id: Id): 'locked' | 'season' | 'cost' | undefined {
  const cell = findCell(def, id);
  const c = peekCell(state, id);
  if (c.status !== 'open' && c.status !== 'active') return 'locked';
  // 연구 후보 조건이 깨진 칸 (S2-c3, 예: 굴을 떠난 뒤의 굴 다지기)
  if (!cellAvailable(def, state, cell)) return 'locked';
  if (cell.startSeasons && c.progress <= EPS && !cell.startSeasons.includes(monthDef(def, state).season)) return 'season';
  if (c.costPaid || !cell.cost) return undefined;
  const k = cell.cost;
  for (const [g, n] of Object.entries(k.goods ?? {})) if ((state.stores.goods[g] ?? 0) < n) return 'cost';
  if ((k.firewoodKg ?? 0) > state.stores.firewood) return 'cost';
  if ((k.foodKg ?? 0) > totalKg(state.stores.food)) return 'cost';
  return undefined;
}

/** 처음 일하는 턴에 비용을 낸다 */
export function payCellCost(ctx: RunCtx, id: Id): void {
  const { def, state } = ctx;
  const cell = findCell(def, id);
  const c = cellState(state, id);
  if (c.costPaid) return;
  c.costPaid = true;
  const k = cell.cost;
  if (!k) return;
  const source = `tech.${id}`;
  for (const [g, n] of Object.entries(k.goods ?? {})) {
    state.stores.goods[g] = (state.stores.goods[g] ?? 0) - n;
    ledger(state, g, -n, source);
  }
  if (k.firewoodKg) {
    state.stores.firewood -= k.firewoodKg;
    ledger(state, 'firewood', -k.firewoodKg, source);
  }
  if (k.foodKg) ledger(state, 'food', -eat(def, state.stores.food, k.foodKg, monthDef(def, state).temp), source);
}

// ── 연구 목표 ──

/** 아직 연구 목표를 정할 수 없는 때: 1년차 첫 달(살아남기, §C2.2). 달 턴에만 */
export function researchClosed(def: ChapterDefinition, state: GameState): boolean {
  return state.work.turn.kind === 'month' && state.month < def.balance.research.opensMonth;
}

/** 연구 목표를 정한다 (명령 setResearch, 효과 research). 켜진 칸·없는 칸은 거부 */
export function setResearchTarget(def: ChapterDefinition, state: GameState, target: Id | 'rest'): string | undefined {
  if (target !== 'rest') {
    if (!def.tech.cells.some((c) => c.id === target)) return 'error.unknownCell';
    if (isCellDone(state, target)) return 'error.cellDone';
    if (!cellAvailable(def, state, target)) return 'error.cellUnavailable';
  }
  state.research ??= { carry: 0 };
  state.research.target = target;
  return undefined;
}

/** 연구 목표가 지금 갈 수 없는 칸이면 목표를 푼다 (S2-c3): 칸마다 쌓인 진척은 남고, 다음 전략 팝업에서 ⓪단계가 뜬다.
 *  턴 시작(월초 보고)과 턴 정산(턴 중에 거처가 바뀐 때)에서 부른다. 푼 칸을 돌려준다 */
export function dropUnavailableTarget(def: ChapterDefinition, state: GameState): Id | undefined {
  const t = targetUnavailable(def, state);
  if (!t) return undefined;
  delete state.research.target;
  currentReport(state).lines.push({ key: 'line.research.dropped', params: { cell: cellLabel(t) }, group: 'growth' });
  return t;
}

/** 이번 턴 연구 가속 (§C3.1): 고른 전략의 researchBoost 중 가장 큰 것 하나. 'crew'는 그 전략 무리 중 살아 있는 사람 수 */
export function researchBoostOf(def: ChapterDefinition, state: GameState): number {
  let best = 0;
  for (const e of state.work.plan) {
    if (e.slot === 'research') continue;
    const b = findPolicy(def, e.bound.policyId).researchBoost;
    const n = b === 'crew' ? e.bound.crew.filter((id) => isPresent(state.people[id])).length : (b ?? 0);
    best = Math.max(best, n);
  }
  return best;
}

/** 이번 턴 한 사람이 쌓는 일 (턴의 달 수 / 한 철의 달 수) */
export function researchRate(def: ChapterDefinition, state: GameState): number {
  return state.work.turn.months / def.balance.tech.monthsPerSeason;
}

// ── 턴 정산 ──

/** 턴 정산에서 연구: 연구 무리(+ 가속 하나) × 턴의 철 + 넘긴 몫을 이번 턴 칸에. 칸이 켜지면 남은 일의 절반을 넘긴다
 *  (한 턴에 켜지는 칸은 하나: 남은 몫은 같은 턴에 다음 칸으로 가지 않는다). 쉬는 턴은 기록만 */
export function settleResearch(ctx: RunCtx): void {
  const { def, state } = ctx;
  const r = (state.research ??= { carry: 0 });
  const entry = state.work.plan.find((e) => e.slot === 'research');
  if (r.target === 'rest' && !entry) state.counters['research.rest'] = (state.counters['research.rest'] ?? 0) + 1;
  // 턴 중에 거처가 바뀌어 이번 턴 칸이 연구 후보가 아니게 되면 일을 붙이지 않고 목표를 푼다 (S2-c3)
  const entryCell = entry ? findPolicy(def, entry.bound.policyId).tech! : undefined;
  if (entryCell && !cellAvailable(def, state, entryCell)) {
    if (!dropUnavailableTarget(def, state)) currentReport(state).lines.push({ key: 'line.research.dropped', params: { cell: cellLabel(entryCell) }, group: 'growth' });
  } else if (entry) {
    const id = entryCell!;
    const crewN = entry.bound.crew.filter((x) => isPresent(state.people[x])).length;
    const work = (crewN + researchBoostOf(def, state)) * researchRate(def, state);
    const carried = r.carry;
    r.carry = 0;
    const from = pctOf(def, state, id);
    const addC = carried > EPS ? addTechProgress(ctx, id, carried, 'carry') : 0;
    const addW = addTechProgress(ctx, id, work, 'work');
    if (peekCell(state, id).status === 'done') {
      const left = carried + work - addC - addW;
      if (left > EPS) r.carry = left * def.balance.research.carryShare;
      // 결과 화면 "돌창 손질 50% → 100% · 켜짐": 켜짐 줄에 이번 턴 시작 %
      const done = currentReport(state).lines.find((l) => l.key === 'line.tech.done' && (l.params?.['cell'] as { key?: string } | undefined)?.key === `tech.${id}`);
      if (done) done.params = { ...done.params, from };
    } else if (addC + addW > EPS) techLine(state, 'line.tech.work', { cell: cellLabel(id), from, pct: pctOf(def, state, id) });
  }
  refreshTech(def, state);
  // 신석기는 갈래 끝이 아니라 세 과제로 판정한다 (§C5.3, engine/goals/progress.ts settleGoals)
}

export function pctOf(def: ChapterDefinition, state: GameState, id: Id): number {
  return Math.floor((peekCell(state, id).progress / cellWork(findCell(def, id))) * 100 + 1e-6);
}

// ── 장 정의에서 연구 항목 만들기 ──

/** 칸마다 연구 항목 하나 (후보가 아니다: previewPlan이 연구 목표에서 붙인다). 무리는 마을 안에서 일하고,
 *  크기는 previewPlan이 정한다(기본 balance.research.crew, 남는 만큼으로 준다). 열쇠 사람이 이끈다 */
export function researchPolicies(def: Pick<ChapterDefinition, 'tech' | 'balance'>): PolicyTemplate[] {
  const max = Math.max(...Object.values(def.balance.research.crew));
  return def.tech.cells.map((cell) => ({
    id: researchPolicyId(cell.id),
    slot: 'research',
    turn: 'any',
    category: `branch.${cell.branch}`,
    appearsWhen: [],
    priority: 0,
    cooldown: 0,
    tech: cell.id,
    crew: { min: 1, max, keepHome: 0, atHome: true },
    ...(cell.crew.person ? { leader: cell.crew.person } : {}),
    ...(cell.crew.fallback ? { leaderFallback: cell.crew.fallback } : {}),
    scene: cell.scene,
    // 턴의 첫 단계(1년차는 상순, 계절 턴은 초입)에 연구 서술 한 줄
    steps: { early: [{ kind: 'narrate', effects: [{ type: 'line', key: `tech.${cell.id}.work` }] }] },
  }));
}
