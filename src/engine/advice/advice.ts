// 조언자들의 엇갈린 조언 (DESIGN.md §7.3 · §C6.2, S2-c Q2)
// 자리 정의 순서(어른 · 사냥 · 씨앗 · 손재주)로 조언자마다 미는 카드를 고른다:
//   ① 후보 중 그 사람이 좋아하는 카드(좋아함 셈 +1)를 입장 점수 순으로, 앞사람이 이미 민 카드는 건너뛴다
//   ② 좋아하는 카드가 없으면(또는 다 앞사람이 가져갔으면) 입장 점수 순 (앞사람 카드는 건너뜀)
// 대사 (S2-c2): 어느 단계든 미는 카드의 조언 대사가 기본. 관계 대사(bond.<자리>.<단계>)는 단계가 바뀐 판정 바로 다음 턴에만
// 조언 대사를 대신한다. 등 돌림이 길면(turnedSilentAfter) 행동 한 줄이 늘 대신한다 (조언을 하지 않는 것이 대가).
// 난수를 쓰지 않는다.

import type { Advice, AdvisorLine, BoundPolicy, ChapterDefinition, GameState, Line, Person } from '../types';
import { allTrue } from '../conditions/evaluate';
import { byId, findPolicy } from '../core/lookup';
import { personLabel } from '../people/names';
import { itemScore, policyItem, seatHolder } from '../people/bonds';

function score(def: ChapterDefinition, stanceId: string, c: BoundPolicy): number {
  const st = byId(def.advisors.stances, stanceId, 'stance');
  const cat = findPolicy(def, c.policyId).category;
  return (st.categories[cat] ?? 0) + (st.hints[c.hint] ?? 0);
}

/** 더 구체적인 대사가 먼저: 자리+방침 > 자리+분야 > 입장+방침 > 입장+분야 > 자리 > 입장 */
function specificity(l: AdvisorLine): number {
  const who = l.seat ? 2 : l.stance ? 1 : 0;
  const what = l.policy ? 2 : l.category ? 1 : 0;
  return what * 3 + who + (l.when ? 0.5 : 0);
}

/** 관계 대사 키: 미리 알림이 남았으면 알림 대사(omen.<자리>.<1|2>, S2-d-2), 등 돌림이 길면 행동 한 줄,
 *  단계가 바뀐 바로 다음 턴이면 그 단계의 대사. 그 밖은 undefined → 미는 카드의 대사 */
export function bondLineKey(def: ChapterDefinition, state: GameState, seat: string): string | undefined {
  const b = state.bonds[seat];
  if (!b) return undefined;
  if (b.omens.length > 0) return `omen.${seat}.${Math.min(b.omens.length, def.balance.bonds.omen.need)}`;
  if (b.level === 'turned' && b.stayed >= def.balance.bonds.turnedSilentAfter) return `bond.${seat}.turned.act`;
  if (b.changedAt !== undefined && b.changedAt === state.turn - 1) return `bond.${seat}.${b.level}`;
  return undefined;
}

function lineFor(def: ChapterDefinition, state: GameState, p: Person, c: BoundPolicy | undefined): Line {
  const seat = p.advisor!.seat;
  const stance = p.advisor!.stance;
  const bondKey = bondLineKey(def, state, seat);
  if (bondKey) return { key: bondKey, params: { name: personLabel(def, state, p) }, group: 'info' };
  const policy = c ? findPolicy(def, c.policyId) : undefined;
  const fits = def.advisors.lines.filter(
    (l) =>
      (l.seat === undefined || l.seat === seat) &&
      (l.stance === undefined || l.stance === stance) &&
      (l.seat !== undefined || l.stance !== undefined) &&
      (l.policy === undefined || l.policy === policy?.id) &&
      (l.category === undefined || l.category === policy?.category) &&
      allTrue(def, state, l.when, c?.leaderId ? { leader: c.leaderId } : {}),
  );
  let best: AdvisorLine | undefined;
  for (const l of fits) if (!best || specificity(l) > specificity(best)) best = l;
  // 미는 카드가 없으면 그 자리의 보통 대사
  if (!c && !best) return { key: `bond.${seat}.normal`, params: {}, group: 'info' };
  const leader = c?.leaderId ? state.people[c.leaderId] : undefined;
  return {
    key: best ? best.text : `advice.generic.${stance}`,
    params: { crew: c?.crew.length ?? 0, ...(leader ? { leader: personLabel(def, state, leader) } : {}) },
    group: 'info',
  };
}

export function buildAdvice(def: ChapterDefinition, state: GameState): Advice[] {
  const taken = new Set<string>();
  const out: Advice[] = [];
  for (const seat of def.seats) {
    const p = seatHolder(state, seat.id);
    if (!p?.advisor) continue;
    const ranked = state.work.candidates
      .map((c, i) => ({ c, s: score(def, p.advisor!.stance, c) - i * 1e-3, like: itemScore(seat, policyItem(def, c.policyId, c.hint)) > 0 }))
      .sort((a, b) => b.s - a.s);
    const free = ranked.filter((x) => !taken.has(x.c.uid));
    const pick = free.find((x) => x.like) ?? free[0] ?? ranked[0];
    if (pick) taken.add(pick.c.uid);
    const hurt = (state.bonds[seat.id]?.omens.length ?? 0) > 0;
    out.push({ personId: p.id, ...(pick ? { policyUid: pick.c.uid } : {}), line: lineFor(def, state, p, pick?.c), ...(hurt ? { portrait: 'hurt' as const } : {}) });
  }
  return out;
}
