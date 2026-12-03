// 이번 턴 전략 짜기 (DESIGN.md §C2): 식량 1개 + 마을 일 1개, 또는 (1년차) 큰 일 1개. 연구는 고르지 않는다 —
// 연구 목표(state.research)에서 이번 턴 칸을 정해 연구 항목(slot 'research')을 엔진이 붙인다.
// 이끄는 사람은 큰 일 → 식량 → 마을 일 → 연구 순으로 먼저 정하고(이름 있는 사람은 한 턴에 한 자리),
// 무리는 큰 일 → 마을 일 → 식량 → 연구 순으로 뽑는다. 연구 무리는 남는 만큼으로 준다(3 → 2 → 1 → 0, §C2.1).
// 마을에 남길 인원(keepHome, 일할 사람 수 기준·족장과 노인 제외)은 식량·마을 일 무리가 지킨다.
// 상태를 바꾸지 않는다(잠깐 바꾼 것은 되돌린다).

import type { BoundPolicy, ChapterDefinition, GameState, Id, Person, PlanEntry, PolicySlot, PolicyTemplate } from '../types';
import { PHASES } from '../types';
import { findPolicy } from '../core/lookup';
import { band, laborUnits, present, villageHelpers, workingAdults } from '../people/people';
import { formCrew, pickLeader, policyHint } from './candidates';
import { villageHarvest } from '../month/upkeep';
import { researchBoostOf, researchPolicyId, researchRate, startBlock } from '../tech/tech';
import { cellWork, findCell, peekCell } from '../tech/query';
import { researchPath } from '../tech/path';

/** 연구가 이번 턴 멈추는 까닭 (화면의 이유 한 줄) */
export type ResearchStop =
  /** 목표가 아직 없다 (⓪단계) */
  | { reason: 'none' }
  /** 쉰다 */
  | { reason: 'rest' }
  /** 목표 칸이 이미 켜졌다 */
  | { reason: 'done' }
  /** 시작할 수 있는 철이 아니다 */
  | { reason: 'season'; cell: Id }
  /** 처음 일하는 턴의 비용이 모자란다 */
  | { reason: 'cost'; cell: Id }
  /** 이끌 사람이 다른 자리에 있다 (person이 policy를 맡았다) 또는 없다 */
  | { reason: 'person'; cell: Id; person?: Id; policy?: Id }
  /** 연구할 사람이 없다 (일할 사람 n명) */
  | { reason: 'crew'; cell: Id; n: number };

export interface ResearchPreview {
  target?: Id | 'rest';
  /** 목표까지의 길 (이번 턴 칸부터 목표 칸까지) */
  path: Id[];
  /** 이번 턴 연구 일이 붙는 칸 (멈추면 없음) */
  cell?: Id;
  /** 연구 무리 (일할 사람만) */
  crew: number;
  /** 가속 하나 (박차, 저장분 버티기) */
  boost: number;
  /** 이번 턴 쌓일 일 (무리 + 가속) × 턴의 철 + 넘긴 몫 */
  work: number;
  /** 넘긴 몫 (이번 턴에 붙는다) */
  carry: number;
  /** 이번 턴 칸의 남은 일 */
  remaining: number;
  /** 연구를 이끄는 열쇠 사람 (칸의 crew.person, 없으면 fallback). 칸에 열쇠 사람이 없으면 없음. 화면 "○○는 이번 철 연구를 이끈다" */
  leader?: Id;
  stop?: ResearchStop;
}

export interface PlanPreview {
  /** 고를 수 없는 조합이면 오류 키 */
  error?: string;
  /** 오류 문구의 변수: planCrew {n: 일할 수 있는 성인}, planPerson {person: 사람 id, policy: 그 사람이 맡은 전략 id} */
  errorParams?: Record<string, string | number>;
  /** 무리를 다시 뽑고 위험 단서를 다시 계산한 전략 (plan 순서: 식량 / 큰 일, 마을 일, 연구) */
  entries: PlanEntry[];
  /** 사람 수 — 막대는 food · job · research · village 네 칸이고 합은 total이다 */
  labor: PlanLabor;
  /** 마을 일 때문에 마을 수확이 줄어드는 양: "아무것도 하지 않음"에 견준 이번 턴 첫 달 기대값(kg). 줄지 않으면 0 */
  villageFoodCostKg: number;
  research: ResearchPreview;
}

export interface PlanLabor {
  /** 일할 사람 (workingAdults) */
  total: number;
  /** 식량 무리 (큰 일이면 큰 일 무리). 무리가 없는 식량 전략(마을에서 거둔다)이면 다른 무리를 뺀 일할 사람 모두 */
  food: number;
  /** 마을 일 무리 */
  job: number;
  /** 연구 무리 */
  research: number;
  /** 무리에 들지 않고 마을 살림을 하는 일할 사람 = total − food − job − research */
  village: number;
  /** 일할 사람에 들지 않고 마을 일을 하는 사람: 일할 수 있는 족장 + 노인 ("족장과 노인 n명은 마을 일") */
  helpers: number;
}

/** 무리를 뽑는 순서 (마을 일의 정해진 인원이 먼저, 식량 무리는 남는 사람으로, 연구는 맨 끝) */
const ORDER: Record<PolicySlot, number> = { major: 0, village: 1, food: 2, research: 3 };
/** 이끄는 사람을 정하는 순서 (§C2.1: 식량 → 마을 일 → 연구) */
const LEAD_ORDER: Record<PolicySlot, number> = { major: 0, food: 1, village: 2, research: 3 };
/** plan에 놓는 순서: 주 전략이 먼저 (장면, 연대기, 서술 순서) */
const PLAN_ORDER: Record<PolicySlot, number> = { major: 0, food: 1, village: 2, research: 3 };

export function slotOf(def: ChapterDefinition, policyId: Id): PolicySlot {
  return findPolicy(def, policyId).slot;
}

/** 칸 규칙 확인: 큰 일 하나 / 식량 하나 + 마을 일 하나 */
function checkSlots(slots: PolicySlot[]): string | undefined {
  if (slots.length === 0) return 'error.planEmpty';
  if (slots.includes('research')) return 'error.unknownPolicy';
  if (slots.includes('major')) return slots.length === 1 ? undefined : 'error.planMajorAlone';
  const food = slots.filter((s) => s === 'food').length;
  const village = slots.filter((s) => s === 'village').length;
  if (food !== 1) return 'error.planNeedsFood';
  if (village > 1) return 'error.planTooManyVillage';
  if (village !== 1) return 'error.planNeedsVillage';
  return undefined;
}

export { workingAdults };

const isWorking = (def: ChapterDefinition, state: GameState, x: Person) => !x.isChief && band(def, state, x) === 'adult' && laborUnits(def, state, x) > 0;

/** 무리에 든 사람 중 "일할 사람"(족장이 아닌, 일할 수 있는 성인)만 센다 — 막대 칸의 합이 total이 되게 */
export function countWorking(def: ChapterDefinition, state: GameState, ids: readonly Id[]): number {
  const set = new Set(ids);
  return present(state).filter((p) => set.has(p.id) && isWorking(def, state, p)).length;
}

/** 무리를 못 뽑은 까닭: 두 전략의 최소 인원 합이 일할 수 있는 성인보다 많으면 planCrew("일할 사람이 n명뿐이다", {n}),
 *  아니면 마을에 남길 사람이 모자란 것 planLabor + {need, have} */
function crewError(def: ChapterDefinition, state: GameState, picked: readonly { p: PolicyTemplate }[]): { error: string; errorParams: Record<string, number> } {
  const n = workingAdults(def, state);
  const min = picked.reduce((a, { p }) => a + (p.crew?.min ?? 0), 0);
  if (min > n) return { error: 'error.planCrew', errorParams: { n } };
  const need = Math.max(0, ...picked.map(({ p }) => p.crew?.keepHome ?? 0));
  return { error: 'error.planLabor', errorParams: { n, need, have: Math.max(0, n - min) } };
}

/** 이끌 사람이 다른 전략에 가 있으면 그 사람 id와 전략 id (화면의 이유 한 줄: "{name:은} 이미 {policy:을} 맡았다") */
function personConflict(
  def: ChapterDefinition,
  state: GameState,
  p: PolicyTemplate,
  picked: readonly { c: BoundPolicy; p: PolicyTemplate }[],
  leaders: ReadonlyMap<Id, Person>,
): Record<string, string> | undefined {
  for (const { c, p: other } of picked) {
    if (other === p) continue;
    const l = leaders.get(c.uid);
    if (l && pickLeader(def, state, p) === l) return { person: l.id, policy: other.id };
  }
  return undefined;
}

/** 연구 ①: 연구 목표의 길에서 이번 턴 칸과 이끄는 사람을 정한다 (식량·마을 일의 이끄는 사람 다음, 무리 뽑기 전) */
function planResearch(
  def: ChapterDefinition,
  state: GameState,
  picked: readonly { c: BoundPolicy; p: PolicyTemplate }[],
  leaders: ReadonlyMap<Id, Person>,
): { p?: PolicyTemplate; leader?: Person; preview: ResearchPreview } {
  const r = state.research ?? { carry: 0 };
  const target = r.target;
  const base: ResearchPreview = { ...(target ? { target } : {}), path: [], crew: 0, boost: 0, work: 0, carry: r.carry, remaining: 0 };
  if (!target) return { preview: { ...base, stop: { reason: 'none' } } };
  if (target === 'rest') return { preview: { ...base, stop: { reason: 'rest' } } };
  const path = researchPath(def, state, target);
  const cell = path[0];
  if (!cell) return { preview: { ...base, stop: { reason: 'done' } } };
  const remaining = cellWork(findCell(def, cell)) - peekCell(state, cell).progress;
  const pv: ResearchPreview = { ...base, path, remaining };
  const block = startBlock(def, state, cell);
  if (block === 'season' || block === 'cost') return { preview: { ...pv, stop: { reason: block, cell } } };
  if (block === 'locked') return { preview: { ...pv, stop: { reason: 'done' } } };

  const p = findPolicy(def, researchPolicyId(cell));
  const leader = pickLeader(def, state, p, new Set([...leaders.values()].map((x) => x.id)));
  if (p.leader && !leader) {
    const busy = personConflict(def, state, p, picked, leaders);
    return { preview: { ...pv, stop: { reason: 'person', cell, ...(busy ? { person: busy['person']!, policy: busy['policy']! } : {}) } } };
  }
  return { p, ...(leader ? { leader } : {}), preview: { ...pv, cell } };
}

/** 연구 ②: 식량·마을 일 무리를 뽑고 남는 사람으로 연구 무리를 뽑는다 (기본 인원까지, 모자라면 준다) */
function formResearch(
  def: ChapterDefinition,
  state: GameState,
  plan: { p?: PolicyTemplate; leader?: Person; preview: ResearchPreview },
  busy: ReadonlySet<Id>,
  awayAdults: number,
): { entry?: PlanEntry; preview: ResearchPreview } {
  const { p, leader, preview } = plan;
  if (!p || !preview.cell) return { preview };
  const cell = preview.cell;
  const total = workingAdults(def, state);
  const n = Math.min(def.balance.research.crew[state.work.turn.kind], total - awayAdults);
  const spec = { ...p.crew!, min: 1, max: Math.max(1, n) };
  const formed = n >= 1 ? formCrew(def, state, { ...p, crew: spec }, { taken: busy, awayAdults, leader: leader ?? null }) : undefined;
  if (!formed || formed.crew.length === 0) {
    const { cell: _c, ...rest } = preview;
    return { preview: { ...rest, stop: { reason: 'crew', cell, n: total } } };
  }
  const bound: BoundPolicy = {
    uid: `research:${cell}`,
    policyId: p.id,
    crew: formed.crew.map((x) => x.id),
    ...(formed.leader ? { leaderId: formed.leader.id } : {}),
    hint: 'sure',
    score: 0,
  };
  return { entry: { slot: 'research', bound, haul: [] }, preview: { ...preview, crew: countWorking(def, state, bound.crew), ...(leader ? { leader: leader.id } : {}) } };
}

export function previewPlan(def: ChapterDefinition, state: GameState, uids: readonly Id[]): PlanPreview {
  const total = workingAdults(def, state);
  const helpers = villageHelpers(def, state);
  const r = state.research ?? { carry: 0 };
  const noResearch: ResearchPreview = { ...(r.target ? { target: r.target } : {}), path: [], crew: 0, boost: 0, work: 0, carry: r.carry, remaining: 0 };
  const empty: PlanPreview = { entries: [], labor: { total, food: 0, job: 0, research: 0, village: total, helpers }, villageFoodCostKg: 0, research: noResearch };
  if (new Set(uids).size !== uids.length) return { ...empty, error: 'error.planDuplicate' };
  const picked: { c: BoundPolicy; p: PolicyTemplate }[] = [];
  for (const uid of uids) {
    const c = state.work.candidates.find((x) => x.uid === uid);
    if (!c) return { ...empty, error: 'error.unknownPolicy' };
    picked.push({ c, p: findPolicy(def, c.policyId) });
  }
  const slotErr = checkSlots(picked.map((x) => x.p.slot));
  if (slotErr) return { ...empty, error: slotErr };

  // 이끄는 사람 먼저: 큰 일 → 식량 → 마을 일 (연구는 researchEntry에서 남은 사람으로)
  const leaders = new Map<Id, Person>();
  const leaderTaken = new Set<Id>();
  for (const { c, p } of picked.slice().sort((a, b) => LEAD_ORDER[a.p.slot] - LEAD_ORDER[b.p.slot])) {
    const l = pickLeader(def, state, p, leaderTaken);
    if (p.leader && !l) {
      const busy = personConflict(def, state, p, picked, leaders);
      return busy ? { ...empty, error: 'error.planPerson', errorParams: busy } : { ...empty, error: 'error.planLabor' };
    }
    if (l) {
      leaders.set(c.uid, l);
      leaderTaken.add(l.id);
    }
  }
  // 연구의 칸과 이끄는 사람 (식량·마을 일 다음). 이끄는 사람은 다른 무리에 뽑히지 않는다
  const rPlan = planResearch(def, state, picked, leaders);
  if (rPlan.leader) leaderTaken.add(rPlan.leader.id);

  // 무리 뽑기: 큰 일 → 마을 일 → 식량 (마을 일의 인원은 정해져 있고, 식량 무리는 남는 사람으로)
  const taken = new Set<Id>();
  let awayAdults = 0;
  const entries: PlanEntry[] = [];
  const savedProbe = state.work.probePlace;
  let research: { entry?: PlanEntry; preview: ResearchPreview };
  try {
    for (const { c, p } of picked.slice().sort((a, b) => ORDER[a.p.slot] - ORDER[b.p.slot])) {
      const own = leaders.get(c.uid);
      // 다른 전략을 이끄는 사람은 이 무리에 뽑지 않는다
      const busy = new Set([...taken, ...[...leaderTaken].filter((id) => id !== own?.id)]);
      const formed = formCrew(def, state, p, { taken: busy, awayAdults, leader: own ?? null });
      if (!formed) return { ...empty, ...crewError(def, state, picked) };
      for (const x of formed.crew) {
        taken.add(x.id);
        if (isWorking(def, state, x)) awayAdults += 1;
      }
      if (formed.leader) taken.add(formed.leader.id);
      const place = p.crew && !p.crew.atHome ? (c.place ?? p.place) : undefined;
      // 무리가 바뀌었을 수 있으니 위험 단서를 다시 잰다 (그 전략의 곳에서)
      if (c.place) state.work.probePlace = c.place;
      const actors: Record<string, Id> = formed.leader ? { leader: formed.leader.id } : {};
      const hint = policyHint(def, state, p, { crew: formed.crew, ...(formed.leader ? { leader: formed.leader } : {}), actors });
      if (savedProbe === undefined) delete state.work.probePlace;
      else state.work.probePlace = savedProbe;
      const bound: BoundPolicy = { ...c, crew: formed.crew.map((x) => x.id), hint };
      if (formed.leader) bound.leaderId = formed.leader.id;
      else delete bound.leaderId;
      entries.push({ slot: p.slot, bound, ...(place ? { place } : {}), haul: [] });
    }
    // 연구: 앞에서 무리를 정한 뒤 남는 사람으로 (다른 전략을 이끄는 사람은 빼고)
    const busy = new Set([...taken, ...[...leaderTaken].filter((id) => id !== rPlan.leader?.id)]);
    research = formResearch(def, state, rPlan, busy, awayAdults);
  } finally {
    if (savedProbe === undefined) delete state.work.probePlace;
    else state.work.probePlace = savedProbe;
  }
  if (research.entry) entries.push(research.entry);
  entries.sort((a, b) => PLAN_ORDER[a.slot] - PLAN_ORDER[b.slot]);

  // 가속과 이번 턴 일 (계획을 잠깐 놓고 잰다)
  const savedPlan = state.work.plan;
  state.work.plan = entries;
  const boost = research.entry ? researchBoostOf(def, state) : 0;
  state.work.plan = savedPlan;
  const rp = research.preview;
  rp.boost = boost;
  rp.work = research.entry ? (rp.crew + boost) * researchRate(def, state) + rp.carry : 0;

  const crewOf = (slots: PolicySlot[]) => countWorking(def, state, entries.filter((e) => slots.includes(e.slot)).flatMap((e) => e.bound.crew));
  const jobCrew = crewOf(['village']);
  const researchCrew = crewOf(['research']);
  // 무리가 없는 식량 전략(마을에서 거둔다)은 무리에 들지 않은 일할 사람 모두가 식량 일을 한다
  const foodEntry = entries.find((e) => e.slot === 'food' || e.slot === 'major');
  const foodCrew = foodEntry && !findPolicy(def, foodEntry.bound.policyId).crew ? total - jobCrew - researchCrew : crewOf(['food', 'major']);
  const job = entries.find((e) => e.slot === 'village');
  // 견줄 것: 마을 일 자리에 "아무것도 하지 않음" (없으면 마을 일 없이)
  const idle = state.work.candidates.find((c) => findPolicy(def, c.policyId).idle);
  const baseline = entries.map((e) => (e === job && idle ? { slot: 'village' as const, bound: idle, haul: [] } : e)).filter((e) => idle || e !== job);
  return {
    entries,
    labor: { total, food: foodCrew, job: jobCrew, research: researchCrew, village: Math.max(0, total - foodCrew - jobCrew - researchCrew), helpers },
    villageFoodCostKg: job && job.bound.policyId !== idle?.policyId ? Math.max(0, expectedVillageFood(def, state, baseline) - expectedVillageFood(def, state, entries)) : 0,
    research: rp,
  };
}

/** 이 전략들로 한 달 동안 마을이 거둘 식량의 기대값 (지금 순의 날씨로, 세 순 동안 재고가 줄어드는 것까지) */
export function expectedVillageFood(def: ChapterDefinition, state: GameState, entries: PlanEntry[]): number {
  const saved = state.work.plan;
  const savedActive = state.work.active;
  const camp = state.places[state.campPlace];
  const savedStock = camp ? { ...camp.stock } : undefined;
  state.work.plan = entries;
  delete state.work.active;
  try {
    let total = 0;
    for (let i = 0; i < PHASES.length; i++) {
      for (const y of villageHarvest(def, state).food) {
        total += y.kg;
        if (camp && camp.stock[y.yid] !== undefined) camp.stock[y.yid] = Math.max(0, camp.stock[y.yid]! - y.kg);
      }
    }
    return total;
  } finally {
    state.work.plan = saved;
    if (savedActive === undefined) delete state.work.active;
    else state.work.active = savedActive;
    if (camp && savedStock) camp.stock = savedStock;
  }
}
