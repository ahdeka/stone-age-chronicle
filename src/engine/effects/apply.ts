// 효과 적용기 (DESIGN.md §5.2). 모든 수치 변화는 정산 장부(ledger)와 단계 증감(deltas)에 남는다.

import type {
  Amount,
  ChapterDefinition,
  Effect,
  GameState,
  Id,
  LineGroup,
  LineParam,
  LineParamValue,
  Alert,
  Person,
  PhaseReport,
  WhoRef,
} from '../types';
import { allTrue, matchPerson, type Actors } from '../conditions/evaluate';
import { findAilment, findAnimal, findEvent, findNarrative, nextUid, phaseNo } from '../core/lookup';
import { scheduleEnd } from '../core/calendar';
import { dailyFoodTotal, present, sortForCrew, isPresent } from '../people/people';
import { distinguish, personLabel, pushPeopleLine } from '../people/names';
import { nextFloat, nextInt, weightedIndex } from '../rng/rng';
import { addLot } from '../stores/food';
import { currentHaul, currentPlace } from '../policy/current';
import { addTechProgress, setResearchTarget } from '../tech/tech';
import { cellWork, findCell } from '../tech/query';
import { applyNeighbor } from '../world/neighbors';
import { stat } from '../stats/stats';
import { departPerson, returnPeople } from '../people/departure';
import { addOmen, applyBondEffect, isProtectedPerson, omenGuards, omenInjury, protectInjury, succeedSeat } from '../people/bonds';
import { crownChief, vacateChief } from '../people/chief';

export interface RunCtx {
  def: ChapterDefinition;
  state: GameState;
  /** 사건 슬롯과 'leader' */
  actors: Actors;
  crew: Id[];
  /** 장부에 남을 출처 키 (예: 'policy.big_hunt', 'event.wolves.fire') */
  source: string;
  /** 서술 줄이 속할 무리 */
  group: LineGroup;
}

// ── 보고 ──

export function currentReport(state: GameState): PhaseReport {
  const r = state.work.reports[state.work.reports.length - 1];
  if (!r) throw new Error('no report in progress');
  return r;
}

/** 장부에 남긴다: 달 장부(정산표)와 지금 단계의 행(진행 화면)에 함께 */
export function ledger(state: GameState, res: Id, delta: number, source: string, params?: Record<string, number>): void {
  if (Math.abs(delta) < 1e-9) return;
  state.work.ledger.push({ res, source, delta, ...(params ? { params } : {}) });
  const r = state.work.reports[state.work.reports.length - 1];
  if (!r) return;
  if (res !== 'haul') r.deltas[res] = (r.deltas[res] ?? 0) + delta;
  const row = r.rows.find((x) => x.res === res && x.source === source && Math.sign(x.delta) === Math.sign(delta));
  if (row) {
    row.delta += delta;
    if (params) {
      row.params ??= {};
      for (const [k, v] of Object.entries(params)) row.params[k] = (row.params[k] ?? 0) + v;
    }
  } else r.rows.push({ res, source, delta, ...(params ? { params: { ...params } } : {}) });
}

export function alert(state: GameState, a: Alert): void {
  state.work.reports[state.work.reports.length - 1]?.alerts.push(a);
}

/** '$'로 시작하는 문장 변수를 진행 맥락에서 채운다 */
export function resolveParams(ctx: RunCtx, params: Record<string, LineParam> | undefined): Record<string, LineParamValue> {
  const { def, state } = ctx;
  const base: Record<string, LineParamValue> = {};
  const leaderId = ctx.actors['leader'];
  const leader = leaderId ? state.people[leaderId] : undefined;
  if (leader) base['leader'] = personLabel(def, state, leader);
  base['crew'] = ctx.crew.length;
  const place = currentPlace(state);
  if (place) base['place'] = { key: `place.${place}` };
  for (const [k, v] of Object.entries(state.work.vars)) base[k] = Math.round(v);
  for (const [slot, id] of Object.entries(ctx.actors)) {
    const p = state.people[id];
    if (p) base[`actor_${slot}`] = personLabel(def, state, p);
  }
  // 한 문장에 같은 설명의 두 사람이 서로 다른 자리에 있으면 "하나 · 또 다른"으로 가른다
  distinguish(base, [...(leaderId ? [['leader', leaderId] as [string, string]] : []), ...Object.entries(ctx.actors).map(([s, id]) => [`actor_${s}`, id] as [string, string])]);
  for (const [k, v] of Object.entries(params ?? {})) {
    if (typeof v === 'string' && v.startsWith('$')) {
      const ref = base[v.slice(1)];
      if (ref !== undefined) base[k] = ref;
    } else base[k] = v;
  }
  return base;
}

export function pushLine(ctx: RunCtx, key: string, params?: Record<string, LineParam>): void {
  currentReport(ctx.state).lines.push({ key, params: resolveParams(ctx, params), group: ctx.group });
}

// ── 수량 ──

export function rollAmount(state: GameState, a: Amount): number {
  if (typeof a === 'number') return a;
  const [lo, hi] = a;
  if (Number.isInteger(lo) && Number.isInteger(hi)) return nextInt(state.rng, lo, hi);
  return lo + nextFloat(state.rng) * (hi - lo);
}

// ── 사람 ──

export function resolveWho(ctx: RunCtx, who: WhoRef): Person | undefined {
  const { def, state } = ctx;
  const alive = (id: Id | undefined) => {
    const p = id ? state.people[id] : undefined;
    return isPresent(p) ? p : undefined;
  };
  if (who === 'chief') return present(state).find((p) => p.isChief);
  if (who === 'leader') return alive(ctx.actors['leader']);
  if ('actor' in who) return alive(ctx.actors[who.actor]);
  if ('person' in who) return alive(who.person);
  if ('crew' in who) {
    const crew = ctx.crew.map((id) => alive(id)).filter((p): p is Person => p !== undefined);
    if (crew.length === 0) return undefined;
    if (who.crew === 'random') return crew[nextInt(state.rng, 0, crew.length - 1)];
    const sorted = sortForCrew(crew, 'hunt');
    return who.crew === 'front' ? sorted[0] : sorted[sorted.length - 1];
  }
  const pool = present(state).filter((p) => matchPerson(def, state, p, who.anyone));
  if (pool.length === 0) return undefined;
  if (who.pick === 'random') return pool[nextInt(state.rng, 0, pool.length - 1)];
  return pool.slice().sort((a, b) => b.hungerDays - a.hungerDays || b.ailments.length - a.ailments.length || (a.id < b.id ? -1 : 1))[0];
}

/** force: 1년 규칙 · 미리 알림을 넘는다 (디버그). 조언자가 죽으면 자리의 다음 사람이 잇는다 (§C6.4).
 *  족장도 1년 규칙 · 미리 알림을 받고, 죽으면 자리가 빈다 (다음 턴 시작에 계승 사건, S2-d-4) */
export function killPerson(ctx: RunCtx, p: Person, cause: Id, force = false): void {
  const { def, state } = ctx;
  if (!p.alive) return;
  // 1년 규칙 (§C6.4): 자리에 앉은 지 1년이 안 된 조언자 · 족장은 죽지 않고 다친다 (앓던 병이면 고비만 넘긴다)
  if (!force && isProtectedPerson(def, state, p)) {
    const injury = protectInjury(def, p, cause);
    pushPeopleLine(currentReport(state).lines, { key: 'line.spared', params: { name: personLabel(def, state, p) }, group: 'people' });
    if (injury) injurePerson(ctx, p, injury, 2);
    state.work.notable = true;
    return;
  }
  // 미리 알림 두 번 (§C6.4, S2-d-2): 서로 다른 앞선 두 턴에 알림을 받기 전에는 죽지 않는다 — 앓음 · 다침 · 쇠약과 알림 하나
  if (!force && omenGuards(def, state, p)) {
    addOmen(def, state, p, currentReport(state).lines);
    const ailment = omenInjury(def, p, cause);
    if (!p.ailments.some((a) => a.kind === ailment)) injurePerson(ctx, p, ailment, 2);
    if (cause === 'hunger') p.hungerDays = Math.max(0, p.hungerDays - def.balance.bonds.omen.hungerRelief);
    state.work.notable = true;
    return;
  }
  p.alive = false;
  p.diedMonth = state.month;
  p.cause = cause;
  p.ailments = [];
  state.work.deaths.push(p.id);
  state.work.notable = true;
  addCohesion(state, def, -def.balance.cohesion.deathCost, `death.${cause}`);
  pushPeopleLine(currentReport(state).lines, { key: 'line.death', params: { name: personLabel(def, state, p), cause: { key: `cause.${cause}` } }, group: 'people' });
  alert(state, { kind: 'death', personId: p.id, what: cause });
  offerChronicle(state, p.isChief ? 'chron.chief.death' : 'chron.death', p.isChief ? def.balance.chief.deathImportance : def.balance.chronicle.deathImportance, { name: personLabel(def, state, p), cause: { key: `cause.${cause}` } });
  if (p.isChief) vacateChief(state, p, currentReport(state).lines);
  if (p.advisor) {
    succeedSeat(def, state, p, currentReport(state).lines);
    delete p.advisor;
  }
}

export function injurePerson(ctx: RunCtx, p: Person, ailment: Id, severity: 1 | 2 | 3): void {
  const { def, state } = ctx;
  const a = findAilment(def, ailment);
  const span = rollAmount(state, a.phases);
  const healsAt = phaseNo(state) + Math.max(1, Math.round(span * (0.5 + severity * 0.25)));
  p.ailments.push({ kind: ailment, severity, healsAt });
  state.work.notable = true;
  pushPeopleLine(currentReport(state).lines, { key: 'line.ailing', params: { name: personLabel(def, state, p), ailment: { key: `ailment.${ailment}` } }, group: 'people' });
  alert(state, { kind: a.type === 'sickness' ? 'sick' : 'injury', personId: p.id, what: ailment });
}

// ── 그 밖의 상태 ──

/** 결속을 바꾼다. source는 이번 달 기록(work.cohesionBy)에 남는 출처 (예: 'hunger.2', 'death.hunger', 'event.mourning') */
export function addCohesion(state: GameState, def: ChapterDefinition, delta: number, source = 'other'): void {
  const next = Math.max(0, Math.min(def.balance.cohesion.max, state.cohesion + delta));
  const moved = next - state.cohesion;
  state.cohesion = next;
  if (moved !== 0 && state.work) {
    const by = (state.work.cohesionBy ??= {});
    by[source] = (by[source] ?? 0) + moved;
  }
}

export function setFlag(state: GameState, id: Id, set: boolean): void {
  // 값은 마지막으로 세운 달 (sinceMonths로 "이번 달에 세웠는가"를 물을 수 있다)
  if (set) state.flags[id] = state.month;
  else delete state.flags[id];
}

export function offerChronicle(state: GameState, key: string, importance: number, params?: Record<string, LineParamValue>): void {
  const cur = state.work.chronicle;
  if (!cur || importance > cur.importance) state.work.chronicle = { key, importance, params };
}

export function grantKnowledge(ctx: RunCtx, id: Id): void {
  const { state } = ctx;
  if (state.knowledge.has.includes(id)) return;
  state.knowledge.has.push(id);
  state.work.notable = true;
  currentReport(state).lines.push({ key: 'line.knowledge', params: { knowledge: { key: `knowledge.${id}` } }, group: 'info' });
  offerChronicle(state, 'chron.knowledge', 60, { knowledge: { key: `knowledge.${id}` } });
  applyEffects(ctx, ctx.def.knowledge.find((k) => k.id === id)?.grantEffects);
}

export function applyNarrative(ctx: RunCtx, id: Id): void {
  const { def, state } = ctx;
  const n = findNarrative(def, id);
  const ok = n.variants.map((v, i) => ({ v, i })).filter(({ v }) => allTrue(def, state, v.when, ctx.actors));
  if (ok.length > 0) {
    const last = state.narrativeRecent[id];
    const fresh = ok.length > 1 ? ok.filter(({ i }) => i !== last) : ok;
    const pick = fresh[nextInt(state.rng, 0, fresh.length - 1)]!;
    state.narrativeRecent[id] = pick.i;
    pushLine(ctx, pick.v.text);
  }
  if (n.facts) applyEffects(ctx, n.facts);
}

export function applyEffect(ctx: RunCtx, e: Effect): void {
  const { def, state } = ctx;
  switch (e.type) {
    case 'food': {
      const kg = rollAmount(state, e.kg);
      if (e.haul) addLot(currentHaul(state), e.kind, kg);
      else if (kg >= 0) {
        addLot(state.stores.food, e.kind, kg);
        ledger(state, 'food', kg, ctx.source);
      } else {
        // 음수: 마을 식량에서 덜어 낸다
        let left = -kg;
        for (const lot of state.stores.food) {
          const take = Math.min(lot.kg, left);
          lot.kg -= take;
          left -= take;
        }
        state.stores.food = state.stores.food.filter((l) => l.kg > 1e-6);
        ledger(state, 'food', -(-kg - left), ctx.source);
      }
      return;
    }
    case 'catch': {
      const a = findAnimal(def, e.animal);
      // 사냥 전략으로 잡은 수에만 사냥터 배율 (yield.hunt — 늪가에 사냥터를 나눠 줌, S2-e-3b). 사건의 잡음(곰 등)은 그대로
      const huntMul = ctx.source.startsWith('policy.') ? stat(def, state, 'yield.hunt') : 1;
      const n = Math.max(0, Math.round(rollAmount(state, e.count) * huntMul));
      const meat = n * a.meatKg;
      if (ctx.crew.length > 0) {
        // 원정지의 짐: 마을 식량은 운반할 때 늘어난다
        addLot(currentHaul(state), a.foodKind, meat);
        ledger(state, 'haul', meat, `catch.${a.id}`, { n });
      } else {
        addLot(state.stores.food, a.foodKind, meat);
        ledger(state, 'food', meat, `catch.${a.id}`, { n });
      }
      for (const [g, per] of Object.entries(a.goods ?? {})) {
        state.stores.goods[g] = (state.stores.goods[g] ?? 0) + per * n;
        ledger(state, g, per * n, `catch.${a.id}`);
      }
      state.work.vars['caught'] = (state.work.vars['caught'] ?? 0) + n;
      state.work.vars['meat'] = (state.work.vars['meat'] ?? 0) + meat;
      return;
    }
    case 'firewood': {
      const kg = Math.max(-state.stores.firewood, rollAmount(state, e.kg));
      state.stores.firewood += kg;
      ledger(state, 'firewood', kg, ctx.source);
      return;
    }
    case 'goods': {
      const have = state.stores.goods[e.id] ?? 0;
      const d = Math.max(-have, Math.round(rollAmount(state, e.delta)));
      state.stores.goods[e.id] = have + d;
      ledger(state, e.id, d, ctx.source);
      return;
    }
    case 'cohesion': {
      const normal = def.balance.ration.recoverCohesion.upTo;
      const delta = e.upTo === 'normal' && e.delta > 0 ? Math.min(e.delta, Math.max(0, normal - state.cohesion)) : e.delta;
      if (delta !== 0) addCohesion(state, def, delta, ctx.source);
      return;
    }
    case 'injure': {
      const p = resolveWho(ctx, e.who);
      if (p) injurePerson(ctx, p, e.ailment, e.severity ?? 2);
      return;
    }
    case 'death': {
      const p = resolveWho(ctx, e.who);
      if (p) killPerson(ctx, p, e.cause);
      return;
    }
    case 'heal': {
      const p = resolveWho(ctx, e.who);
      if (p && p.ailments.length > 0) {
        for (const a of p.ailments) alert(state, { kind: 'healed', personId: p.id, what: a.kind });
        p.ailments = [];
      }
      return;
    }
    case 'animal': {
      const a = state.animals[e.id];
      if (!a) throw new Error(`unknown animal state: ${e.id}`);
      if (e.state !== undefined) a.state = e.state;
      if (e.at !== undefined) {
        if (e.at === null) delete a.at;
        else a.at = e.at;
      }
      if (e.known !== undefined) a.known = e.known;
      for (const [k, d] of Object.entries(e.vars ?? {})) a.vars[k] = (a.vars[k] ?? 0) + d;
      return;
    }
    case 'place': {
      const p = state.places[e.id];
      if (!p) throw new Error(`unknown place state: ${e.id}`);
      if (e.discovered !== undefined) p.discovered = e.discovered;
      if (e.addFact && !p.facts.includes(e.addFact)) {
        p.facts.push(e.addFact);
        state.work.notable = true;
      }
      if (e.stock) p.stock[e.stock.yield] = Math.max(0, (p.stock[e.stock.yield] ?? 0) + e.stock.delta);
      return;
    }
    case 'shelter':
      state.shelter = {
        kind: e.kind,
        place: e.place ?? state.shelter.place,
        units: e.units ?? (e.kind === state.shelter.kind ? state.shelter.units : 1),
      };
      state.work.notable = true;
      return;
    case 'flag':
      setFlag(state, e.id, e.set);
      return;
    case 'counter':
      state.counters[e.id] = (state.counters[e.id] ?? 0) + e.delta;
      return;
    case 'knowledge': {
      if (e.grant) return grantKnowledge(ctx, e.id);
      state.knowledge.progress[e.id] = (state.knowledge.progress[e.id] ?? 0) + (e.progress ?? 0);
      return;
    }
    case 'facility': {
      if (e.progress) {
        const p = Math.max(0, (state.projects[e.id] ?? 0) + e.progress);
        if (p > 0) state.projects[e.id] = p;
        else delete state.projects[e.id];
      }
      if (e.level) raiseFacility(ctx, e.id, e.level);
      return;
    }
    case 'tech': {
      // 콘텐츠 값은 칸 일의 비율 (0.5 = 절반, §C3.4)
      const work = cellWork(findCell(ctx.def, e.id));
      if (e.progress) addTechProgress(ctx, e.id, e.progress * work, 'work', e.by);
      if (e.gift) addTechProgress(ctx, e.id, e.gift * work, 'gift', e.by);
      return;
    }
    case 'research':
      setResearchTarget(ctx.def, state, e.target);
      return;
    case 'neighbor':
      applyNeighbor(state, e);
      return;
    case 'bond':
      applyBondEffect(def, state, e.seat, e.step, e.tally, currentReport(state).lines, e.to);
      return;
    case 'depart': {
      const p = resolveWho(ctx, e.who);
      if (!p) return;
      const arc = e.arc ?? (ctx.source.startsWith('arc.') ? ctx.source.slice(4) : undefined);
      const f = e.followers;
      departPerson(def, state, p, { reason: e.reason, ...(arc ? { arc } : {}), ...(f ? { followers: { match: f.match, count: rollAmount(state, f.count), ...(f.prefer ? { prefer: f.prefer } : {}) } } : {}) }, currentReport(state).lines);
      return;
    }
    case 'return':
      returnPeople(def, state, { ...(e.arc ? { arc: e.arc } : {}), ...(e.person ? { person: e.person } : {}) }, currentReport(state).lines);
      return;
    case 'chief': {
      const p = resolveWho(ctx, e.who);
      if (p) crownChief(def, state, p, currentReport(state).lines);
      return;
    }
    case 'omen': {
      const p = present(state).find((x) => x.advisor?.seat === e.seat);
      if (p) addOmen(def, state, p, currentReport(state).lines, e.quiet);
      return;
    }
    case 'clue': {
      state.clues = state.clues.filter((c) => c.id !== e.id);
      if (!e.remove) {
        state.clues.push(e.months !== undefined ? { id: e.id, until: state.month + e.months } : { id: e.id });
        state.work.notable = true;
      }
      return;
    }
    case 'cache': {
      const at = resolvePlace(state, e.at);
      for (const c of state.caches.filter((x) => x.place === at)) {
        c.checkedMonth = state.month;
        if (e.action === 'recover') {
          for (const l of c.lots) addLot(currentHaul(state), l.kind, l.kg);
          state.work.vars['found'] = (state.work.vars['found'] ?? 0) + c.lots.reduce((a, l) => a + l.kg, 0);
          c.lots = [];
        } else {
          state.work.vars['found'] = (state.work.vars['found'] ?? 0) + c.lots.reduce((a, l) => a + l.kg, 0);
        }
      }
      state.caches = state.caches.filter((c) => c.lots.length > 0);
      state.work.notable = true;
      return;
    }
    case 'foodLoss': {
      // 모든 묶음에서 같은 비율을 덜어 낸다 (S2-e-3: 늪가에 반을 나눠 줌 · 약탈)
      // keepDays: 그 일치를 넘는 몫의 share만 (넘친 몫), minDays: 그래도 적어도 이만큼 (S2-e-3 늪가 나눔 결정)
      const total = state.stores.food.reduce((a, l) => a + l.kg, 0);
      const share = Math.min(1, Math.max(0, e.share));
      let want = total * share;
      if (e.keepDays !== undefined) {
        const per = dailyFoodTotal(def, state);
        want = Math.max(0, total - e.keepDays * per) * share;
        want = Math.max(want, (e.minDays ?? 0) * per);
      }
      const frac = total > 0 ? Math.min(1, want / total) : 0;
      let lost = 0;
      for (const lot of state.stores.food) {
        const take = lot.kg * frac;
        lot.kg -= take;
        lost += take;
      }
      state.stores.food = state.stores.food.filter((l) => l.kg > 1e-6);
      state.work.vars['lost'] = (state.work.vars['lost'] ?? 0) + lost;
      ledger(state, 'food', -lost, ctx.source);
      return;
    }
    case 'preserve': {
      // 날것을 오래 가는 것으로: 상하기 쉬운 것부터 (먹을 수 있는 양 기준으로 yield를 곱한다)
      const max = Math.max(0, rollAmount(state, e.maxKg));
      let left = max;
      let made = 0;
      for (const lot of state.stores.food) {
        if (left <= 0) break;
        if (!e.from.includes(lot.kind)) continue;
        const take = Math.min(lot.kg, left);
        lot.kg -= take;
        left -= take;
        made += take * e.yield;
      }
      state.stores.food = state.stores.food.filter((l) => l.kg > 1e-6);
      const used = max - left;
      if (made > 0) {
        addLot(state.stores.food, e.to, made);
        ledger(state, 'food', -(used - made), 'preserve');
        state.work.notable = true;
      }
      // 이번 달에 말린 양 (여러 번 말려도 더한다)
      state.work.vars['preserved'] = (state.work.vars['preserved'] ?? 0) + made;
      return;
    }
    case 'schedule': {
      // 이미 일어난 once 사건 · 이미 기다리는 같은 사건은 다시 예약하지 않는다 (S2-e §2.5 ②)
      if (findEvent(def, e.event).once && state.usedOnce.includes(e.event)) return;
      if (state.scheduled.some((x) => x.event === e.event)) return;
      const from = state.month + e.after;
      // 계절 · 달 조건이 있으면 기한 안에 그 계절이 반드시 든다 (§2.5 ①)
      const to = scheduleEnd(def, state, from, e.window ?? 0, e.when);
      state.scheduled.push({ uid: nextUid(state, 's'), event: e.event, from, to, ...(e.when ? { when: e.when } : {}) });
      state.work.notable = true;
      return;
    }
    case 'modifier':
      if (e.turns !== undefined) state.modifiers.push({ mod: e.mod, until: state.month, source: ctx.source, turns: { from: state.turn + 1, to: state.turn + e.turns } });
      else state.modifiers.push({ mod: e.mod, until: state.month + (e.months ?? 1) - 1, source: ctx.source });
      return;
    case 'random': {
      const i = weightedIndex(state.rng, e.outcomes.map((o) => o.weight));
      const pick = e.outcomes[i];
      if (pick) applyEffects(ctx, pick.effects);
      return;
    }
    case 'if':
      applyEffects(ctx, allTrue(def, state, e.when, ctx.actors) ? e.then : (e.else ?? []));
      return;
    case 'line':
      pushLine(ctx, e.key, e.params);
      return;
    case 'narrative':
      applyNarrative(ctx, e.id);
      return;
    case 'chronicle':
      offerChronicle(state, e.key, e.importance, resolveParams(ctx, e.params));
      return;
    default: {
      const never: never = e;
      throw new Error(`unknown effect: ${JSON.stringify(never)}`);
    }
  }
}

/** 시설 단계를 올리거나 내린다 (0 ~ 최대). 올라가면 "다 지었다" 줄과 연대기 후보 */
export function raiseFacility(ctx: RunCtx, id: Id, delta: number): void {
  const { def, state } = ctx;
  const f = def.facilities.find((x) => x.id === id);
  if (!f) throw new Error(`unknown facility: ${id}`);
  const before = state.facilities[id] ?? 0;
  const after = Math.max(0, Math.min(f.max, before + delta));
  if (after === before) return;
  if (after > 0) state.facilities[id] = after;
  else delete state.facilities[id];
  state.work.notable = true;
  if (after > before) {
    currentReport(state).lines.push({ key: 'line.built', params: { facility: { key: `facility.${id}` } }, group: ctx.group });
    offerChronicle(state, 'chron.built', def.balance.chronicle.builtImportance, { facility: { key: `facility.${id}` } });
  }
}

/** '$place'는 이번 달 방침이 가는 곳 (묻어 둔 고기 회수처럼 후보마다 다른 곳) */
export function resolvePlace(state: GameState, at: Id): Id {
  return at === '$place' ? (currentPlace(state) ?? state.campPlace) : at;
}

export function applyEffects(ctx: RunCtx, effects: readonly Effect[] | undefined): void {
  for (const e of effects ?? []) applyEffect(ctx, e);
}
