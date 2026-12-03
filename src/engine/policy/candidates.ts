// 방침 후보 생성 (DESIGN.md §6, 세 칸은 §C2)
// 조건 통과 → 원정대 구성 → 상황 점수 → 칸별로: 식량(버티기 보장) / 마을 일("아무것도 하지 않음" 늘 포함) / 큰 일.
// 연구는 후보가 아니다 (연구 목표, engine/tech).

import type { ActivityDef, BoundPolicy, ChapterDefinition, GameState, Hint, Id, Person, PersonQuery, PolicySlot, PolicyTemplate } from '../types';
import { PHASES } from '../types';
import { allTrue, foodDays, matchPerson } from '../conditions/evaluate';
import { monthDef, nextUid } from '../core/lookup';
import { cannotWork, laborUnits, present, sortForCrew, workingAdults } from '../people/people';
import { nextFloat } from '../rng/rng';
import { hintFor, type ActCtx } from '../outcome/tier';

export interface CrewOpts {
  /** 이미 다른 전략에 뽑힌 사람 (무리와 이끄는 사람) */
  taken?: ReadonlySet<Id>;
  /** 이미 다른 전략의 무리로 빠진 일할 사람 수 */
  awayAdults?: number;
  /** 이끄는 사람을 미리 정했다 (previewPlan이 식량 → 마을 일 → 연구 순으로 먼저 정한다). null = 없음 */
  leader?: Person | null;
}

/** 이끄는 사람: 맞는 사람이 없거나 다른 자리에 있으면 fallback. 난수를 쓰지 않는다 */
export function pickLeader(def: ChapterDefinition, state: GameState, p: PolicyTemplate, taken?: ReadonlySet<Id>): Person | undefined {
  const find = (q: PersonQuery | undefined) => (q ? present(state).find((x) => !taken?.has(x.id) && !cannotWork(def, x) && matchPerson(def, state, x, q)) : undefined);
  return find(p.leader) ?? find(p.leaderFallback);
}


/** 원정대와 이끄는 사람을 정한다. 난수를 쓰지 않는다. 인원이 모자라면 undefined */
export function formCrew(def: ChapterDefinition, state: GameState, p: PolicyTemplate, opts: CrewOpts = {}): { crew: Person[]; leader?: Person } | undefined {
  const free = (x: Person) => !opts.taken?.has(x.id);
  const leaderPick = opts.leader !== undefined ? (opts.leader ?? undefined) : pickLeader(def, state, p, opts.taken);
  if (p.leader && !leaderPick) return undefined;
  if (!p.crew) return leaderPick ? { crew: [], leader: leaderPick } : { crew: [] };

  const spec = p.crew;
  const pool = present(state).filter(
    (x) => free(x) && laborUnits(def, state, x) > 0 && (spec.includeChief || !x.isChief) && (spec.band ? matchPerson(def, state, x, { band: spec.band }) : matchPerson(def, state, x, { band: ['adult'] })),
  );
  // 마을에 남길 사람(keepHome)은 일할 사람 수로 센다 (R2-b-2: 화면의 "일할 사람"과 같은 셈, 족장·노인은 따로)
  const room = workingAdults(def, state) - (opts.awayAdults ?? 0) - spec.keepHome;
  const max = spec.max === 'all' ? pool.length : spec.max;
  const size = Math.min(max, room, pool.length);
  if (size < spec.min) return undefined;

  let crew = sortForCrew(pool, spec.prefer).slice(0, size);
  if (leaderPick && !crew.includes(leaderPick) && pool.includes(leaderPick)) crew = [leaderPick, ...crew.slice(0, size - 1)];
  const leader = leaderPick ?? crew[0];
  return leader ? { crew, leader } : { crew };
}

export function activities(p: PolicyTemplate): ActivityDef[] {
  const out: ActivityDef[] = [];
  for (const ph of PHASES) for (const s of p.steps[ph] ?? []) if (s.kind === 'activity') out.push(s.activity);
  return out;
}

const HINT_RANK: Record<Hint, number> = { sure: 0, fair: 1, risky: 2, unknown: 3 };

/** 방침의 위험 단서 = 그 안의 활동 중 가장 나쁜 것 */
export function policyHint(def: ChapterDefinition, state: GameState, p: PolicyTemplate, ctx: ActCtx): Hint {
  for (const h of p.hintWhen ?? []) if (allTrue(def, state, h.when, ctx.actors)) return h.hint;
  let worst: Hint = 'sure';
  for (const a of activities(p)) {
    const h = hintFor(def, state, a, ctx);
    if (HINT_RANK[h] > HINT_RANK[worst]) worst = h;
  }
  return worst;
}

/** 이 전략이 지금 턴 종류(달 / 철)에 나오는가 */
export function fitsTurn(state: GameState, p: PolicyTemplate): boolean {
  const t = p.turn ?? 'month';
  return t === 'any' || t === state.work.turn.kind;
}

export function isAvailable(def: ChapterDefinition, state: GameState, p: PolicyTemplate): boolean {
  if (p.slot === 'research') return false;
  if (!fitsTurn(state, p)) return false;
  if (p.once && state.usedOnce.includes(p.id)) return false;
  // 다 지은 시설을 또 짓지 않는다
  if (p.builds && (state.facilities[p.builds.facility] ?? 0) >= facilityMax(def, p.builds.facility)) return false;
  if ((state.cooldowns[p.id] ?? 0) > state.turn) return false;
  return allTrue(def, state, p.appearsWhen);
}

export function facilityMax(def: ChapterDefinition, id: Id): number {
  const f = def.facilities.find((x) => x.id === id);
  if (!f) throw new Error(`unknown facility: ${id}`);
  return f.max;
}

/** 묻어 둔 고기가 있는 곳: 많이 묻은 곳 → 가까운 곳 순, 최대 maxCacheTargets곳 */
export function cacheTargets(def: ChapterDefinition, state: GameState): string[] {
  const byPlace = new Map<string, number>();
  for (const c of state.caches) byPlace.set(c.place, (byPlace.get(c.place) ?? 0) + c.lots.reduce((a, l) => a + l.kg, 0));
  const travel = (id: string) => def.places.find((x) => x.id === id)?.travelDays ?? 0;
  return [...byPlace.entries()]
    .sort((a, b) => b[1] - a[1] || travel(a[0]) - travel(b[0]) || (a[0] < b[0] ? -1 : 1))
    .slice(0, def.balance.policy.maxCacheTargets)
    .map(([id]) => id);
}

/** 후보 점수: 우선순위 + 지터 + 상황 가산 (공사 이어 가기, 1년차 겨울 준비). jitter는 −1~1 (난수 없이 다시 고를 때는 0) */
function candidateScore(def: ChapterDefinition, state: GameState, p: PolicyTemplate, actors: Record<string, string>, jitter: number): number {
  const b = def.balance.policy;
  let score = p.priority + jitter * b.jitter;
  for (const r of p.relevance ?? []) if (allTrue(def, state, r.when, actors)) score += r.add;
  if (p.builds && (state.projects[p.builds.facility] ?? 0) > 0) score += b.projectBonus;
  // 1년차 겨울 준비 마을 일: 가을·겨울에 가산 (박차·아무것도 하지 않음과 다투게)
  const prep = def.balance.village.prepBonus;
  if (p.prep === 'winter' && state.work.turn.kind === 'month' && prep.seasons.includes(monthDef(def, state).season)) score += prep.add;
  return score;
}

type Scored = { p: PolicyTemplate; bound: BoundPolicy; offered: boolean };

/** 점수 순 후보에서 한 칸을 n장까지 (범주마다 maxPerCategory) */
function takeSlot(def: ChapterDefinition, scored: readonly Scored[], slot: PolicySlot, n: number, keep: (s: Scored) => boolean = () => true): Scored[] {
  const b = def.balance.policy;
  const picked: Scored[] = [];
  const perCat: Record<string, number> = {};
  for (const s of scored) {
    if (s.p.slot !== slot || !s.offered || !keep(s)) continue;
    if (picked.length >= n) break;
    if ((perCat[s.p.category] ?? 0) >= b.maxPerCategory) continue;
    picked.push(s);
    perCat[s.p.category] = (perCat[s.p.category] ?? 0) + 1;
  }
  return picked;
}

/** 마을 일 (§C4.1): 조건이 맞는 것 중 점수 순 villageSlots장 + 늘 나오는 "아무것도 하지 않음"(맨 끝) */
function villageSlot(def: ChapterDefinition, state: GameState, scored: readonly Scored[]): Scored[] {
  const b = def.balance.policy;
  const urgent = foodDays(def, state) < b.urgentFoodDays;
  const jobs = takeSlot(def, scored, 'village', urgent ? b.urgentVillageSlots : b.villageSlots, (s) => !s.p.idle);
  const idle = scored.find((s) => s.p.slot === 'village' && s.p.idle && s.offered);
  return idle ? [...jobs, idle] : jobs;
}

export function generateCandidates(def: ChapterDefinition, state: GameState): BoundPolicy[] {
  const b = def.balance.policy;
  const scored: Scored[] = [];
  const savedPlace = state.work.probePlace;
  for (const p of def.content.policies) {
    // 연구 항목은 후보가 아니다. 다른 턴 종류의 전략은 버티기 방침이라도 넣지 않는다
    if (p.slot === 'research' || !fitsTurn(state, p)) continue;
    // 버티기 방침은 등장 조건이 안 맞아도 계산해 둔다: 식량 후보가 하나도 없을 때 넣는다
    const offered = isAvailable(def, state, p);
    if (!offered && !p.fallback) continue;
    const formed = formCrew(def, state, p);
    if (!formed) continue;
    const actors: Record<string, string> = formed.leader ? { leader: formed.leader.id } : {};
    // 묻어 둔 고기마다 후보 하나 (그 곳을 이번 달의 곳으로 놓고 단서와 점수를 계산한다)
    const targets: (string | undefined)[] = p.bindCache ? cacheTargets(def, state) : [undefined];
    for (const place of targets) {
      if (place) state.work.probePlace = place;
      const hint = policyHint(def, state, p, { crew: formed.crew, ...(formed.leader ? { leader: formed.leader } : {}), actors });
      const score = candidateScore(def, state, p, actors, nextFloat(state.rng) * 2 - 1);
      if (place) {
        if (savedPlace === undefined) delete state.work.probePlace;
        else state.work.probePlace = savedPlace;
      }
      scored.push({
        p,
        bound: {
          uid: nextUid(state, 'p'),
          policyId: p.id,
          crew: formed.crew.map((x) => x.id),
          ...(formed.leader ? { leaderId: formed.leader.id } : {}),
          hint,
          score,
          ...(place ? { place } : {}),
        },
        offered,
      });
    }
  }
  scored.sort((x, y) => y.bound.score - x.bound.score);

  const urgent = foodDays(def, state) < b.urgentFoodDays;
  const foodN = urgent ? b.urgentFoodSlots : b.foodSlots;
  const food = takeSlot(def, scored, 'food', foodN);
  // 버티기 방침: 나올 때(식량이 모자랄 때)는 늘 하나 넣는다 (자리가 차 있으면 마지막 자리를 내준다).
  // 식량 후보가 하나도 없으면 등장 조건과 무관하게 넣는다
  if (!food.some((s) => s.p.fallback)) {
    const fb = scored.find((s) => s.p.fallback && (s.offered || food.length === 0));
    if (fb) {
      if (food.length >= foodN) food.pop();
      food.push(fb);
    }
  }
  const village = villageSlot(def, state, scored);
  const major = takeSlot(def, scored, 'major', 1);
  // 화면 순서: 큰 일(맨 위 한 줄) → 식량 → 마을 일
  return [...major, ...food, ...village].map((s) => s.bound);
}

/**
 * 전략을 고르는 중에 연구 목표가 바뀌면 마을 일 후보만 다시 고른다 (S1-c: ⓪에서 목표를 정하면 "연구에 박차"가 나오고,
 * 쉬면 사라진다). 난수를 쓰지 않는다: 이미 있던 후보는 uid · 무리 · 점수를 그대로 두고, 새로 나오는 마을 일은 지터 없이 점수를 매긴다.
 * 식량 · 큰 일 후보는 건드리지 않는다. 없어진 마을 일 · 새로 생긴 마을 일의 uid를 돌려준다
 */
export function refreshVillageCandidates(def: ChapterDefinition, state: GameState): { removed: Id[]; added: Id[] } {
  const old = state.work.candidates;
  const isVillage = (c: BoundPolicy) => def.content.policies.find((p) => p.id === c.policyId)?.slot === 'village';
  const before = old.filter(isVillage);
  const scored: Scored[] = [];
  for (const p of def.content.policies) {
    if (p.slot !== 'village' || !fitsTurn(state, p) || !isAvailable(def, state, p)) continue;
    const had = before.find((c) => c.policyId === p.id);
    if (had) {
      scored.push({ p, bound: had, offered: true });
      continue;
    }
    const formed = formCrew(def, state, p);
    if (!formed) continue;
    const actors: Record<string, string> = formed.leader ? { leader: formed.leader.id } : {};
    const hint = policyHint(def, state, p, { crew: formed.crew, ...(formed.leader ? { leader: formed.leader } : {}), actors });
    scored.push({
      p,
      bound: {
        uid: nextUid(state, 'p'),
        policyId: p.id,
        crew: formed.crew.map((x) => x.id),
        ...(formed.leader ? { leaderId: formed.leader.id } : {}),
        hint,
        score: candidateScore(def, state, p, actors, 0),
      },
      offered: true,
    });
  }
  scored.sort((x, y) => y.bound.score - x.bound.score);
  const village = villageSlot(def, state, scored).map((s) => s.bound);
  state.work.candidates = [...old.filter((c) => !isVillage(c)), ...village];
  const now = new Set(village.map((c) => c.uid));
  const was = new Set(before.map((c) => c.uid));
  return { removed: before.filter((c) => !now.has(c.uid)).map((c) => c.uid), added: village.filter((c) => !was.has(c.uid)).map((c) => c.uid) };
}
