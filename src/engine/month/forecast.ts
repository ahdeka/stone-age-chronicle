// 화면이 보이는 어림 (S1-d). 모두 상태를 바꾸지 않는다: 복사본에서 계산하고, 실제 판의 난수 · 기록은 건드리지 않는다.
// - winterPrep (B1): 남은 겨울에 모자랄 양 = 먹을 양 − 저장분 − 겨울에 거둘 양 어림(데이터 계산, 난수 없음)
// - probeTurn (B6 · B7): 같은 상태 · 같은 계획을 정해진 다른 난수로 K번 돌려 본 거둔 양과 턴 끝 굶은 날

import type { ChapterDefinition, GameState, Id } from '../types';
import { PHASES } from '../types';
import { findPlace, monthDef } from '../core/lookup';
import { applyCommand } from '../core/reduce';
import { dailyFoodTotal, present } from '../people/people';
import { seedToState } from '../rng/rng';
import { totalKg } from '../stores/food';
import { firewoodPerDay } from '../stats/stats';
import { villageHarvest } from './upkeep';
import { playMonth } from '../headless';
import { fitsTurn, isAvailable } from '../policy/candidates';
import { LEFTOVER_OPTIONS, leftoverAvailable } from './month';

export interface WinterPrep {
  /** 남은 겨울 달 수 (이 달 포함) */
  months: number;
  /** 지금 인원이 그동안 먹을 양 */
  eat: number;
  /** 지금 식량 */
  stores: number;
  /** 겨울에 마을 일손이 거둘 양 어림: 달마다 원정 없는 식량 전략(올가미 · 얼음 구멍 낚시 등) 중 가장 많이 거두는 것 기준, 사냥은 넣지 않는다 */
  harvest: number;
  /** 모자랄 양 (0 이하면 넉넉) */
  short: number;
}

/** 칩을 보이는 때: 1년차 달 턴 9~2월, 계절 턴 가을 · 겨울 (balance.ui.winterPrep) */
export function winterPrepShown(def: ChapterDefinition, state: GameState): boolean {
  const w = def.balance.ui.winterPrep;
  if (!w) return false;
  const m = monthDef(def, state);
  return state.work.turn.kind === 'month' ? w.monthTurn.includes(m.id) : w.seasonTurn.includes(m.season);
}

/** 남은 겨울 달 (지금 달부터 차례로, 겨울 달 목록에 든 것만. 겨울 앞이면 다음 겨울 전부) */
function winterMonthsAhead(def: ChapterDefinition, state: GameState): number[] {
  const list = def.balance.ui.winterPrep?.months ?? [];
  const months = def.calendar.months;
  const i = months.findIndex((x) => x.id === monthDef(def, state).id);
  const out: number[] = [];
  let started = false;
  for (let k = 0; k < months.length; k++) {
    const m = months[(i + k) % months.length]!;
    if (list.includes(m.id)) {
      started = true;
      out.push(k);
    } else if (started) break;
  }
  return out;
}

/** 그 달에 마을에서 할 수 있는 식량 전략 (원정 · 무리 없음, 배급을 줄이지 않음) */
function homeFoodPolicies(def: ChapterDefinition, q: GameState) {
  return def.content.policies.filter(
    (p) => p.slot === 'food' && !p.place && !p.crew && !p.fallback && !(p.monthMods ?? []).some((m) => m.stat === 'ration.cap') && fitsTurn(q, p) && isAvailable(def, q, p),
  );
}

/** 남은 겨울에 모자랄 양 (B1). 겨울에 거둘 양은 그 달의 수확표 × 배율 · 지식(지금 상태로 그 달을 본다) × 마을 일손, 재고가 줄고 달마다 돌아오는 것까지.
 *  달마다 마을에서 할 수 있는 식량 전략(올가미 · 얼음 구멍 낚시 등) 중 가장 많이 거두는 것을 고른다고 본다 (사냥 · 원정은 넣지 않는다) */
export function winterPrep(def: ChapterDefinition, state: GameState): WinterPrep {
  const ahead = winterMonthsAhead(def, state);
  const eat = dailyFoodTotal(def, state) * def.balance.daysPerPhase * PHASES.length * ahead.length;
  const stores = totalKg(state.stores.food);
  const camp = findPlace(def, state.campPlace);
  // 그 달의 조건으로 보기 위한 가벼운 복사본: 달만 옮기고, 고른 전략 · 날씨 · 이번 턴 장부는 비운다
  const q: GameState = {
    ...state,
    places: structuredClone(state.places),
    stores: { ...state.stores },
    work: { ...state.work, plan: [], weather: ['', '', ''] },
  };
  let harvest = 0;
  let last = 0;
  for (const k of ahead) {
    q.month = state.month + k;
    // 지난 달 뒤로 재고가 돌아온다 (world.ts의 달 넘김과 같은 셈)
    for (let r = last; r < k; r++) {
      const st = q.places[camp.id];
      if (!st) continue;
      for (const [y, max] of Object.entries(camp.stockMax)) if (max !== undefined) st.stock[y] = Math.min(max, (st.stock[y] ?? max) + max * camp.recoverPerMonth);
    }
    last = k;
    // 이 달의 가장 나은 마을 식량 전략 (재고를 줄이기 전 첫 순 기준으로 고른다)
    const sum = (h: ReturnType<typeof villageHarvest>) => h.food.reduce((a, y) => a + y.kg, 0);
    let best: GameState['work']['plan'] = [];
    q.work = { ...q.work, plan: [] };
    let bestKg = sum(villageHarvest(def, q));
    for (const p of homeFoodPolicies(def, q)) {
      const plan = [{ slot: 'food' as const, bound: { uid: `forecast-${p.id}`, policyId: p.id, crew: [], hint: 'sure' as const, score: 0 }, haul: [] }];
      q.work = { ...q.work, plan };
      const kg = sum(villageHarvest(def, q));
      if (kg > bestKg) {
        bestKg = kg;
        best = plan;
      }
    }
    q.work = { ...q.work, plan: best };
    for (let ph = 0; ph < PHASES.length; ph++) {
      const h = villageHarvest(def, q);
      const st = q.places[camp.id];
      for (const y of h.food) {
        harvest += y.kg;
        if (st && camp.stockMax[y.yid] !== undefined) st.stock[y.yid] = Math.max(0, (st.stock[y.yid] ?? camp.stockMax[y.yid]!) - y.kg);
      }
    }
  }
  return { months: ahead.length, eat, stores, harvest, short: eat - stores - harvest };
}

export interface ProbeResult {
  /** 들어온 식량 (먹은 양 빼기 전, 상한 것은 뺀다) */
  income: number;
  /** 턴 끝 산 사람의 굶은 날 가장 큰 값 */
  hungerMax: number;
}

/**
 * 이 계획으로 이번 턴을 돌려 본다 (B6 · B7): 상태를 통째로 복사해 정해진 난수 `forecast:<턴>:<k>`로 k번.
 * 사건 선택지는 고를 수 있는 첫 것, 남은 고기는 짐꾼(없으면 첫 것). 원래 상태는 바뀌지 않는다
 */
export function probeTurn(def: ChapterDefinition, state: GameState, uids: Id[], samples: number): ProbeResult[] {
  const out: ProbeResult[] = [];
  for (let k = 0; k < samples; k++) {
    const c = JSON.parse(JSON.stringify(state)) as GameState;
    c.rng = seedToState(`forecast:${state.turn}:${state.month}:${k}`);
    if (applyCommand(def, c, { type: 'choosePlan', uids })) return [];
    playMonth(def, c, {
      pickPlan: () => uids,
      pickOption: (d, s, x, o) => (x.kind === 'leftover' ? (LEFTOVER_OPTIONS.find((id) => id === 'porters' && leftoverAvailable(d, s, id)) ?? o[0]!) : o[0]!),
    });
    const led = c.history[c.history.length - 1]?.ledger ?? [];
    out.push({
      income: led.filter((l) => l.res === 'food' && l.source !== 'upkeep.food').reduce((a, l) => a + l.delta, 0),
      hungerMax: Math.max(0, ...present(c).map((p) => p.hungerDays)),
    });
  }
  return out;
}

/** 한 달(계절 턴이면 한 철) 먹는 양: 지금 인원 기준 */
export function turnEat(def: ChapterDefinition, state: GameState): number {
  return dailyFoodTotal(def, state) * def.balance.daysPerPhase * PHASES.length * state.work.turn.months;
}

/** 한 달(계절 턴이면 한 철) 태우는 장작: 턴의 달마다 달력의 하루 소모 × 30일 × 지금 거처 · 옷 배율 (S1-e 상황 화면 "이번 턴 쓰는 양") */
export function turnFirewood(def: ChapterDefinition, state: GameState): number {
  const here = monthDef(def, state).firewoodPerDay;
  const mul = here > 0 ? firewoodPerDay(def, state) / here : 1;
  const { firstMonth, months } = state.work.turn;
  let perDay = 0;
  for (let k = 0; k < months; k++) perDay += monthDef(def, state, firstMonth + k).firewoodPerDay;
  return perDay * def.balance.daysPerPhase * PHASES.length * mul;
}

/** 오래 가는 식량: 미지근한 날(mild)에도 하루 1% 넘게 상하지 않는 종류 (견과 · 말린 고기 · 말린 물고기) */
export function durableKinds(def: ChapterDefinition): Set<Id> {
  return new Set(def.foodKinds.filter((k) => (k.spoil.mild ?? 1) <= def.balance.ui.durableSpoilMild).map((k) => k.id));
}

/** 이 전략이 주로 늘리는 식량이 오래 가는 종류인가: 늘리는 수확 스탯(곱 > 1)의 식량 종류, 또는 말리기 효과 */
export function policyDurable(def: ChapterDefinition, policyId: Id): boolean {
  const p = def.content.policies.find((x) => x.id === policyId);
  if (!p) return false;
  const durable = durableKinds(def);
  for (const m of p.monthMods ?? []) {
    if (!m.stat.startsWith('yield.') || !(m.op === 'mul' ? m.value > 1 : m.value > 0)) continue;
    const y = def.yields.find((x) => `yield.${x.id}` === m.stat);
    if (y && durable.has(y.foodKind)) return true;
  }
  return JSON.stringify(p.steps).includes('"type":"preserve"');
}
