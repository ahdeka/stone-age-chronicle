// 사건 고르기와 선택 처리 (DESIGN.md §4.2, §8)

import type { ChapterDefinition, EventDef, EventOption, EventSlot, GameState, Hint, Id, LineParamValue, PolicyTemplate } from '../types';
import { hintFor } from '../outcome/tier';
import { allTrue, matchPerson } from '../conditions/evaluate';
import { findEvent } from '../core/lookup';
import { present } from '../people/people';
import { distinguish, personLabel } from '../people/names';
import { currentEntry } from '../policy/current';
import { nextInt, weightedIndex } from '../rng/rng';
import { isPresent } from '../people/people';

export function eventOnCooldown(state: GameState, ev: EventDef): boolean {
  if (ev.once && state.usedOnce.includes(ev.id)) return true;
  return (state.cooldowns[ev.id] ?? 0) > state.turn;
}

/** 인물 슬롯을 묶는다. 묶을 수 없는 슬롯이 있으면 undefined */
export function bindActors(def: ChapterDefinition, state: GameState, ev: EventDef, base: Record<string, Id>): Record<string, Id> | undefined {
  const actors: Record<string, Id> = { ...base };
  const used = new Set(Object.values(actors));
  for (const [slot, q] of Object.entries(ev.actors ?? {})) {
    // 죽은 사람 슬롯(alive: false)은 죽은 사람 중에서 고른다 (애도 사건)
    const people = q.alive === false ? Object.values(state.people).sort((a, b) => (a.id < b.id ? -1 : 1)) : present(state);
    const pool = people.filter((p) => !used.has(p.id) && matchPerson(def, state, p, q));
    if (pool.length === 0) return undefined;
    const p = pool[nextInt(state.rng, 0, pool.length - 1)]!;
    actors[slot] = p.id;
    used.add(p.id);
  }
  return actors;
}

/** 조건을 만족하는 사건 하나를 가중치로 고른다 */
export function pickEvent(
  def: ChapterDefinition,
  state: GameState,
  slot: EventSlot,
  ids: readonly Id[],
  base: Record<string, Id>,
): { event: EventDef; actors: Record<string, Id> } | undefined {
  const eligible = ids
    .map((id) => findEvent(def, id))
    .filter((ev) => ev.slots.includes(slot) && !eventOnCooldown(state, ev) && allTrue(def, state, ev.when, base));
  const weights = eligible.map((e) => e.weight);
  while (eligible.length > 0) {
    const i = weightedIndex(state.rng, weights);
    if (i < 0) return undefined;
    const ev = eligible[i]!;
    const actors = bindActors(def, state, ev, base);
    if (actors) return { event: ev, actors };
    eligible.splice(i, 1);
    weights.splice(i, 1);
  }
  return undefined;
}

export function villageEventIds(def: ChapterDefinition): Id[] {
  return def.content.events.filter((e) => e.scope === 'village').map((e) => e.id);
}

export interface OptionStatus {
  option: EventOption;
  available: boolean;
  /** 판정이 있으면 계산한 단서, 없으면 작가가 정한 단서 (기본: 거의 확실하다) */
  hint: Hint;
}

export function optionStatuses(def: ChapterDefinition, state: GameState, ev: EventDef, actors: Record<string, Id>): OptionStatus[] {
  const chosen = currentEntry(state)?.bound;
  const crew = (chosen?.crew ?? []).map((id) => state.people[id]).filter(isPresent);
  const leaderId = actors['leader'] ?? chosen?.leaderId;
  const leader = leaderId ? state.people[leaderId] : undefined;
  const all = { ...(chosen?.leaderId ? { leader: chosen.leaderId } : {}), ...actors };
  // actor가 있는 선택지는 그 인물 슬롯이 묶였을 때만 (S2-d-4 계승 사건의 후보마다 한 선택지)
  // shownWhen이 맞지 않는 선택지는 보이지 않고, 보이는 선택지가 replaces로 가리킨 선택지는 숨는다 (S2-e-3)
  const visible = ev.options.filter((option) => (!option.actor || actors[option.actor] !== undefined) && allTrue(def, state, option.shownWhen, all));
  const replaced = new Set(visible.map((o) => o.replaces).filter((x): x is Id => x !== undefined));
  return visible.filter((option) => !replaced.has(option.id)).map((option) => ({
    option,
    available: allTrue(def, state, option.requires, all),
    hint: option.activity ? hintFor(def, state, option.activity, { crew, ...(leader ? { leader } : {}), actors: all }) : (option.hint ?? 'sure'),
  }));
}

/** 사건 본문의 키와 변수: 묶인 인물 이름(actor_<슬롯>), 지난달 죽은 사람 수(deaths_last, 슬롯 인물을 뺀 수 deaths_others) */
/** 선택지 대가 문구의 키: 조건이 맞는 첫 costVariants, 없으면 event.<id>.opt.<선택지>.cost */
export function optionCostKey(def: ChapterDefinition, state: GameState, ev: EventDef, option: EventOption, actors: Record<string, Id>): string {
  return (option.costVariants ?? []).find((v) => allTrue(def, state, v.when, actors))?.key ?? `event.${ev.id}.opt.${option.id}.cost`;
}

/** 방침 대가 문구의 키: 조건이 맞는 첫 costVariants, 없으면 policy.<id>.cost */
export function policyCostKey(def: ChapterDefinition, state: GameState, p: PolicyTemplate): string {
  return (p.costVariants ?? []).find((v) => allTrue(def, state, v.when))?.key ?? `policy.${p.id}.cost`;
}

export function eventText(def: ChapterDefinition, state: GameState, ev: EventDef, actors: Record<string, Id>): { key: string; params: Record<string, LineParamValue> } {
  const variant = (ev.textVariants ?? []).find((v) => allTrue(def, state, v.when, actors));
  const params: Record<string, LineParamValue> = {};
  for (const [slot, id] of Object.entries(actors)) {
    const p = state.people[id];
    if (p) params[`actor_${slot}`] = personLabel(def, state, p);
  }
  distinguish(params, Object.entries(actors).map(([s, id]) => [`actor_${s}`, id] as [string, string]));
  // 조언자 자리에 앉은 사람 (seat_<자리>, S2-d-4 계승 사건의 대가 문구 "로칸이 반김"). 빈 자리면 "빈 자리"
  for (const seat of def.seats) {
    const holder = present(state).find((p) => p.advisor?.seat === seat.id);
    params[`seat_${seat.id}`] = holder ? personLabel(def, state, holder) : { key: 'desc.seat.empty' };
  }
  const dead = Object.values(state.people).filter((p) => !p.alive && p.diedMonth === state.month - 1);
  const named = new Set(Object.values(actors));
  params['deaths_last'] = dead.length;
  params['deaths_others'] = dead.filter((p) => !named.has(p.id)).length;
  return { key: variant?.key ?? `event.${ev.id}.text`, params };
}

/** 월초 사건 (scope 'briefing') 중 조건이 맞는 것 하나 */
export function briefingEventIds(def: ChapterDefinition): Id[] {
  return def.content.events.filter((e) => e.scope === 'briefing').map((e) => e.id);
}

export function markUsed(state: GameState, ev: EventDef): void {
  if (ev.cooldown > 0) state.cooldowns[ev.id] = state.turn + ev.cooldown;
  if (ev.once && !state.usedOnce.includes(ev.id)) state.usedOnce.push(ev.id);
}

/** 계절 턴 한가운데의 이웃 사건 (scope 'neighbor', S2-e §2.1): 줄기 rank 3 자리에서 고른다 */
export function neighborEventIds(def: ChapterDefinition): Id[] {
  return def.content.events.filter((e) => e.scope === 'neighbor').map((e) => e.id);
}

/** 계절 턴 한가운데의 인물 사건 (scope 'person', DESIGN.md §B5.1) */
export function personEventIds(def: ChapterDefinition): Id[] {
  return def.content.events.filter((e) => e.scope === 'person').map((e) => e.id);
}
