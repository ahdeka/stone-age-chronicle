// 마을 일 카드의 실제 효과 (S1-c, §C4.1). 데이터(무리, 모디파이어, 단계 효과, 가속, 공사, 지식 익히기)에서 구조만 뽑는다.
// 글은 화면이 만든다. "아무것도 하지 않음"에 견준 식량 kg은 쓰지 않는다: 카드에는 그 일이 실제로 하는 것만 보인다.

import type { Amount, BoundPolicy, ChapterDefinition, Effect, GameState, Id, StatKey } from '../types';
import { PHASES } from '../types';
import { findPolicy } from '../core/lookup';
import { countWorking } from './plan';
import { allTrue } from '../conditions/evaluate';

export type VillageEffect =
  /** 일할 사람 n명이 이 일을 한다 (식량·마을 살림에서 빠진다) */
  | { k: 'crew'; n: number }
  /** 연구 무리 from → to (가속, 연구 목표가 있을 때) */
  | { k: 'boost'; from: number; to: number }
  /** 배급 pct% (소비 save% 줄임). 대가: 결속 cohesion, per = 단계(계절 턴)마다 · 순(1년차)마다 */
  | { k: 'ration'; pct: number; save: number; cohesion: number; per: 'stage' | 'phase' }
  /** 스탯 배율 (마을 수확 +10%, 짐승 피해 −50% 등): pct = (배율 − 1) × 100 */
  | { k: 'stat'; stat: StatKey; pct: number }
  /** 이 턴에 더하거나 빼는 양 (단계 효과의 합) */
  | { k: 'firewood'; kg: number }
  | { k: 'food'; kg: number }
  | { k: 'goods'; id: Id; n: number }
  /** full: 평소값 상한(upTo normal)에 걸려 이번에는 오르지 않는다 (S1-e) */
  | { k: 'cohesion'; delta: number; full?: boolean }
  /** 이 턴에 낫게 하는 사람 수 (단계마다 한 사람) */
  | { k: 'heal'; n: number }
  /** 시설을 바로 올린다 */
  | { k: 'facility'; id: Id }
  /** 여러 턴 공사: done번째 / months */
  | { k: 'build'; facility: Id; done: number; months: number }
  /** 지식을 익힌다 */
  | { k: 'knowledge'; id: Id };

const mid = (a: Amount) => (typeof a === 'number' ? a : (a[0] + a[1]) / 2);

/** 마을 일 후보(또는 전략 id)의 효과 목록. 순서: 사람 → 가속 → 배급 → 스탯 → 물자 → 공사·지식 */
export function villageEffects(def: ChapterDefinition, state: GameState, cand: BoundPolicy): VillageEffect[] {
  const p = findPolicy(def, cand.policyId);
  const out: VillageEffect[] = [];
  const kind = state.work.turn.kind;
  const crewN = countWorking(def, state, cand.crew);
  if (crewN > 0) out.push({ k: 'crew', n: crewN });

  if (p.researchBoost !== undefined) {
    const from = def.balance.research.crew[kind];
    const add = p.researchBoost === 'crew' ? crewN : p.researchBoost;
    out.push({ k: 'boost', from, to: from + add });
  }

  const mods = (p.monthMods ?? []).filter((m) => !m.when || allTrue(def, state, m.when));
  for (const m of mods) {
    if (m.op !== 'mul') continue;
    if (m.stat === 'ration.cap') {
      // 고른 배급은 "감축" 단계: 계절 턴은 단계 끝에 한 번(stageCohesion), 1년차는 순마다(cohesionPerPhase)
      const r = def.balance.ration;
      const cohesion = kind === 'season' ? (r.stageCohesion.perStage[1] ?? 0) : (r.cohesionPerPhase[1] ?? 0);
      out.push({ k: 'ration', pct: Math.round(m.value * 100), save: Math.round((1 - m.value) * 100), cohesion, per: kind === 'season' ? 'stage' : 'phase' });
    }
  }
  // 같은 배율이 여러 수확 스탯에 걸리면(아무것도 하지 않음: 채집·물고기·나물·견과 ×1.1) 하나로: 대표 스탯은 첫 스탯
  const seen = new Set<number>();
  for (const m of mods) {
    if (m.op !== 'mul' || m.stat === 'ration.cap') continue;
    const pct = Math.round((m.value - 1) * 100);
    const isYield = m.stat.startsWith('yield.') && m.stat !== 'yield.wood';
    if (isYield) {
      if (seen.has(pct)) continue;
      seen.add(pct);
    }
    out.push({ k: 'stat', stat: m.stat, pct });
  }

  let wood = 0;
  let food = 0;
  let cohesion = 0;
  let capped = false;
  let heal = 0;
  const goods = new Map<Id, number>();
  const facilities: Id[] = [];
  const walk = (effects: readonly Effect[]) => {
    for (const e of effects) {
      if (e.type === 'firewood') wood += mid(e.kg);
      else if (e.type === 'food') food += mid(e.kg);
      else if (e.type === 'goods') goods.set(e.id, (goods.get(e.id) ?? 0) + mid(e.delta));
      else if (e.type === 'cohesion') {
        // 평소값까지만 오르는 회복은 지금 결속 기준으로 실제 오를 몫 (S1-e)
        const room = Math.max(0, def.balance.ration.recoverCohesion.upTo - state.cohesion);
        const d = e.upTo === 'normal' && e.delta > 0 ? Math.min(e.delta, room) : e.delta;
        if (e.upTo === 'normal' && e.delta > 0) capped = true;
        cohesion += d;
      }
      else if (e.type === 'heal') heal += 1;
      else if (e.type === 'facility' && e.level !== undefined && !facilities.includes(e.id)) facilities.push(e.id);
    }
  };
  for (const ph of PHASES) for (const s of p.steps[ph] ?? []) if (s.kind === 'narrate') walk(s.effects ?? []);
  if (wood) out.push({ k: 'firewood', kg: Math.round(wood) });
  if (food) out.push({ k: 'food', kg: Math.round(food) });
  for (const [id, n] of goods) if (n) out.push({ k: 'goods', id, n: Math.round(n) });
  // 결속은 화면에 정수로 (S2-c3: 평소값까지의 남은 몫이 소수라 "결속 +3.5555"가 보였다)
  const cohesionInt = Math.round(cohesion);
  if (cohesionInt) out.push({ k: 'cohesion', delta: cohesionInt });
  else if (capped) out.push({ k: 'cohesion', delta: 0, full: true });
  if (heal) out.push({ k: 'heal', n: heal });
  for (const id of facilities) out.push({ k: 'facility', id });

  if (p.builds) out.push({ k: 'build', facility: p.builds.facility, done: (state.projects[p.builds.facility] ?? 0) + 1, months: p.builds.months });
  for (const id of Object.keys(p.knowledgeProgress ?? {})) if (!state.knowledge.has.includes(id)) out.push({ k: 'knowledge', id });
  return out;
}
