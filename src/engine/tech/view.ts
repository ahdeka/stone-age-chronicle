// 발전 나무 화면용 보기 (R2-b-2, 시안 docs/design/r2/tree.html; S1에서 연구 목표와 길). 상태를 바꾸지 않는다. 글은 만들지 않고 구조만 돌려준다.
// 칸 12개 = 엔진 칸(def.tech.cells) + 준비 중 칸(def.tech.planned, 늘 잠김). 진척은 일 단위(§C3.1), 막대는 progress / work.

import type { CellStatus, ChapterDefinition, GameState, Id, PersonQuery, TechCellState, TechLogEntry, TechUnlock } from '../types';
import { matchPerson } from '../conditions/evaluate';
import { present } from '../people/people';
import { totalKg } from '../stores/food';
import { researchRate } from './tech';
import { cellWork, EPS, isBranchEnd, peekCell } from './query';
import { cellAvailable, researchCell, researchPath } from './path';

/** 잠긴 까닭 */
export type LockReason =
  /** 앞 칸이 켜지면 열림 */
  | { kind: 'prev'; cell: Id }
  /** 갈래 끝: 진척이 가장 많은 앞 칸이 먼저 켜져야 함 (앞 칸이 모두 0%면 cell 없이 갈래 이름) */
  | { kind: 'branch'; branch: Id; cell?: Id }
  /** 칸이 따로 쓴 조건 글 (tech.<id>.need) */
  | { kind: 'custom'; cell: Id }
  /** 준비 중 칸 (R4) */
  | { kind: 'planned' };

export type OpenKind = 'food' | 'major' | 'village' | 'event' | 'option';

/** 칸이 여는 것 하나: 종류와 이름 (문자열 키 + 변수 없이 쓴다) */
export interface OpenView {
  kind: OpenKind;
  /** 이름 문자열 키 (policy.<id>.name, event.<id>.title, event.<e>.opt.<o>, tech.<id>.open.<n>) */
  name: string;
}

export interface CellView {
  id: Id;
  branch: Id;
  order: number;
  /** 준비 중 칸 (엔진 효과 없음, 늘 잠김) */
  planned: boolean;
  isEnd: boolean;
  status: CellStatus;
  /** 철 수 (눈금) */
  seasons: number;
  /** 일의 양 (§C3.1) */
  work: number;
  /** 일 단위 */
  progress: number;
  /** 부족이 한 몫 (연구 무리·넘긴 몫, 예전 기록의 저절로) = progress − gifted */
  worked: number;
  /** 사람·이웃이 준 몫 */
  gifted: number;
  /** 연구 목표 칸 */
  target: boolean;
  /** 목표까지의 길에 든 칸 (목표 칸 포함) */
  onPath: boolean;
  /** 이번 턴 연구 일이 붙는 칸 (길의 첫 칸) */
  inPlan: boolean;
  lock?: LockReason;
  /** 연구를 이끄는 열쇠 사람과 대신할 사람 (살아 있는 사람 id), n = 칸 인원(일의 양 계산) */
  crew?: { n: number; person?: Id; fallback?: Id };
  cost?: { goods?: Record<Id, number>; firewoodKg?: number; foodKg?: number };
  costPaid: boolean;
  /** 시작 비용이 모자라면 모자란 양 (전략 팝업의 흐린 카드 "가죽 1장 모자람") */
  shortage?: { goods?: Record<Id, number>; firewoodKg?: number; foodKg?: number };
  opens: OpenView[];
  /** 켜진 달 (실제 달 번호) */
  doneMonth?: number;
  log: TechLogEntry[];
  /** 선물을 준 사람 id (마지막 선물) */
  giftBy?: Id;
}

export interface TechView {
  branches: Id[];
  /** 갈래 순서 → 칸 order 순서 */
  cells: CellView[];
  done: number;
  total: number;
  /** 턴 종류 */
  turnKind: 'month' | 'season';
  /** 기본 연구 무리로 이번 턴 쌓이는 일 (가속·넘긴 몫 빼고) */
  rate: number;
  /** 연구 목표 ('rest' = 쉰다), 길(이번 턴 칸부터 목표까지), 넘긴 몫 */
  research: { target?: Id | 'rest'; path: Id[]; cell?: Id; carry: number };
}

function personFor(def: ChapterDefinition, state: GameState, q: PersonQuery | undefined): Id | undefined {
  if (!q) return undefined;
  // 지금 아프거나 다쳤어도 "맡을 사람"으로 보인다 (ailing 조건은 빼고 자리로 찾는다)
  const { ailing: _a, ...rest } = q as PersonQuery & { ailing?: boolean };
  return present(state).find((p) => matchPerson(def, state, p, rest as PersonQuery))?.id;
}

function opensOf(def: ChapterDefinition, unlocks: readonly TechUnlock[]): OpenView[] {
  return unlocks.map((u) => {
    if (u.kind === 'policy') {
      const slot = def.content.policies.find((p) => p.id === u.id)?.slot ?? 'food';
      return { kind: slot === 'major' ? 'major' : slot === 'village' ? 'village' : 'food', name: `policy.${u.id}.name` };
    }
    if (u.kind === 'event') return { kind: 'event', name: `event.${u.id}.title` };
    return { kind: 'option', name: `event.${u.event}.opt.${u.option}` };
  });
}

function lockOf(def: ChapterDefinition, state: GameState, id: Id, hasNeedText: (id: Id) => boolean): LockReason | undefined {
  const cell = def.tech.cells.find((c) => c.id === id)!;
  if (hasNeedText(id)) return { kind: 'custom', cell: id };
  const r = cell.requires;
  if ('all' in r) {
    const first = r.all.find((x) => peekCell(state, x).status !== 'done');
    return first ? { kind: 'prev', cell: first } : undefined;
  }
  if ('any' in r) {
    // 쌍둥이 칸(굴 다지기 / 야영지 다지기)은 지금 연구 후보인 쪽을 보인다 (S2-c3)
    const left = r.any.filter((x) => peekCell(state, x).status !== 'done');
    const first = left.find((x) => cellAvailable(def, state, x)) ?? left[0] ?? r.any[0];
    return first ? { kind: 'prev', cell: first } : undefined;
  }
  // 갈래 끝: 같은 갈래 앞 칸 중 진척이 가장 많은 칸 (같으면 앞 칸), 모두 0%면 갈래 이름 (§B4.4 읽는 법)
  let best: { id: Id; p: number; order: number } | undefined;
  for (const c of def.tech.cells) {
    if (c.branch !== cell.branch || c.id === id) continue;
    const p = peekCell(state, c.id).progress / cellWork(c);
    if (p <= EPS) continue;
    if (!best || p > best.p + EPS || (Math.abs(p - best.p) <= EPS && c.order < best.order)) best = { id: c.id, p, order: c.order };
  }
  return best ? { kind: 'branch', branch: cell.branch, cell: best.id } : { kind: 'branch', branch: cell.branch };
}

/** 나무에 보일 엔진 칸: 같은 자리(갈래 × order)의 쌍둥이 칸은 하나만 (S2-c3). 켜진 칸이 앞서고(둘 다 켜졌으면 지금 연구 후보인 칸),
 *  아니면 지금 연구 후보인 칸. 보이지 않는 칸의 진척은 그대로 남는다 */
function shownCells(def: ChapterDefinition, state: GameState): ChapterDefinition['tech']['cells'] {
  const rank = (c: ChapterDefinition['tech']['cells'][number]) => (peekCell(state, c.id).status === 'done' ? 2 : 0) + (cellAvailable(def, state, c) ? 1 : 0);
  const bySlot = new Map<string, ChapterDefinition['tech']['cells'][number]>();
  for (const c of def.tech.cells) {
    const k = `${c.branch}#${c.order}`;
    const prev = bySlot.get(k);
    if (!prev || rank(c) > rank(prev)) bySlot.set(k, c);
  }
  return def.tech.cells.filter((c) => bySlot.get(`${c.branch}#${c.order}`) === c);
}

/**
 * 발전 나무 보기. hasNeedText: 칸이 열리는 조건 글을 따로 가졌는가(문자열 tech.<id>.need) — 화면이 번역기로 알려 준다.
 */
export function techView(def: ChapterDefinition, state: GameState, hasNeedText: (id: Id) => boolean = () => false): TechView {
  const kind = state.work.turn.kind;
  const rate = def.balance.research.crew[kind] * researchRate(def, state);
  const r = state.research ?? { carry: 0 };
  const path = r.target && r.target !== 'rest' ? researchPath(def, state, r.target) : [];
  const now = researchCell(def, state);
  const cells: CellView[] = [];

  for (const cell of shownCells(def, state)) {
    const c: TechCellState = peekCell(state, cell.id);
    const open = c.status === 'open' || c.status === 'active';
    const lastGift = [...c.log].reverse().find((l) => l.kind === 'gift');
    const person = personFor(def, state, cell.crew.person);
    const fallback = personFor(def, state, cell.crew.fallback);
    const v: CellView = {
      id: cell.id,
      branch: cell.branch,
      order: cell.order,
      planned: false,
      isEnd: isBranchEnd(cell),
      status: c.status,
      seasons: cell.seasons,
      work: cellWork(cell),
      progress: c.progress,
      worked: Math.max(0, c.progress - c.gifted),
      gifted: c.gifted,
      target: r.target === cell.id,
      onPath: path.includes(cell.id),
      inPlan: now === cell.id,
      crew: { n: cell.crew.adults, ...(person ? { person } : {}), ...(fallback ? { fallback } : {}) },
      ...(cell.cost ? { cost: cell.cost } : {}),
      costPaid: !!c.costPaid,
      opens: opensOf(def, cell.unlocks),
      ...(c.doneMonth !== undefined ? { doneMonth: c.doneMonth } : {}),
      log: c.log,
      ...(lastGift?.by ? { giftBy: lastGift.by } : {}),
    };
    if (c.status === 'locked') {
      const lock = lockOf(def, state, cell.id, hasNeedText);
      if (lock) v.lock = lock;
    }
    // 처음 시작하는 칸의 비용이 모자란 양
    if (open && cell.cost && !c.costPaid) {
      const sh: NonNullable<CellView['shortage']> = {};
      for (const [g, n] of Object.entries(cell.cost.goods ?? {})) {
        const lack = n - (state.stores.goods[g] ?? 0);
        if (lack > 0) (sh.goods ??= {})[g] = lack;
      }
      const wood = (cell.cost.firewoodKg ?? 0) - state.stores.firewood;
      if (wood > 0) sh.firewoodKg = Math.ceil(wood);
      const food = (cell.cost.foodKg ?? 0) - totalKg(state.stores.food);
      if (food > 0) sh.foodKg = Math.ceil(food);
      if (sh.goods || sh.firewoodKg || sh.foodKg) v.shortage = sh;
    }
    cells.push(v);
  }
  for (const p of def.tech.planned ?? []) {
    cells.push({
      id: p.id,
      branch: p.branch,
      order: p.order,
      planned: true,
      isEnd: !!p.end,
      status: 'locked',
      seasons: p.seasons,
      work: p.seasons,
      progress: 0,
      worked: 0,
      gifted: 0,
      target: false,
      onPath: false,
      inPlan: false,
      lock: { kind: 'planned' },
      costPaid: false,
      opens: p.opens.map((o) => ({ kind: o.kind, name: o.name })),
      log: [],
    });
  }
  cells.sort((a, b) => def.tech.branches.indexOf(a.branch) - def.tech.branches.indexOf(b.branch) || a.order - b.order);

  return {
    branches: def.tech.branches,
    cells,
    done: cells.filter((c) => c.status === 'done').length,
    total: cells.length,
    turnKind: kind,
    rate,
    research: { ...(r.target ? { target: r.target } : {}), path, ...(now ? { cell: now } : {}), carry: r.carry },
  };
}
