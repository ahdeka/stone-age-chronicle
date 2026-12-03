// 조언자 관계 (DESIGN.md §C6.2 · §C6.4, S2-c)
//
// 셈: 고를 때마다(전략 · 연구 목표 · 사건 선택지) 자리의 좋아함이면 +1, 싫어함이면 −1 (한 항목에 한 사람 ±1까지,
//     좋아함과 싫어함에 함께 걸리면 0). 큰 일은 한 항목.
// 판정: 판정 창의 끝에 창 셈이 문턱 이상이면 한 단계 위, −문턱 이하면 한 단계 아래 (한 번에 한 단계).
//     판정 창 = 1년차 철의 석 달(철 끝 달 5 · 8 · 11 · 2월 정산), 계절 턴은 한 철(철 정산마다).
//     창 셈 (S2-c2): 1년차 달 턴은 달마다 그 달 셈의 부호(+1 · 0 · −1)만 더하고, 계절 턴은 셈 그대로.
//     한 판정에 오르는 사람은 balance.bonds.maxRisePerJudgment까지 (창 셈 → 미는 카드가 받아들여진 횟수 순, 걸치는 동점은 모두 그대로).
// 경고 (warns 자리 = 어른, S2-d-2: 무시했을 때만): 창 안에 장작 부족인데 장작 일을 안 고름 · 아픈 사람이 여럿인데 돌보기를 안 고름 ·
//     위험한 카드를 고름 → 판정 때 +1 (창마다 최대 1), 돌보기를 고르면 하나 지움. 1년 안에는 protectedMax까지. 경고 뒤 죽음은 줄기 4-B.
// 미리 알림 (S2-d-2): 조언자는 서로 다른 앞선 두 턴에 알림을 받은 뒤에만 죽는다 (omenGuard). 돌보기 · 다 먹은 턴으로 풀린다.
// 1년 규칙: 자리에 앉은 지 1년이 안 된 조언자는 죽지 않는다 (죽음 효과 → 다침, 굶주림 쓰러짐에서 빠짐).
// 자리 잇기: 조언자가 죽으면 자리의 다음 사람이 잇는다 (첫 관계 보통, 제자면 따름, 앞사람이 무시당해 죽었으면 서운함 → 애도 의례로 보통).
// 이 파일은 effects/apply를 부르지 않는다 (apply의 killPerson이 이 파일을 부른다).

import type { BondLevel, BondRef, BondState, ChapterDefinition, ChronicleEntry, GameState, Hint, Id, Line, Person, SeatDef } from '../types';
import { findPolicy, monthDef } from '../core/lookup';
import { present, isPresent } from './people';
import { personLabel, pushPeopleLine } from './names';

/** 아래에서 위로 */
export const BOND_LEVELS: readonly BondLevel[] = ['turned', 'hurt', 'normal', 'follow', 'trust'];

/** 고른 것 하나 (셈의 항목) */
export interface BondItem {
  policyId?: Id;
  category?: Id;
  branch?: Id;
  rest?: boolean;
  tags?: readonly Id[];
  hint?: Hint;
}

export function freshBond(state: GameState, seatedSince: number, level: BondLevel = 'normal'): BondState {
  return { level, since: state.turn, stayed: 0, warnings: 0, seatedSince, tally: 0, turnTally: 0, pushTaken: 0, omens: [] };
}

/** 그 자리에 앉은 살아 있는 사람 */
export function seatHolder(state: GameState, seatId: Id): Person | undefined {
  return present(state).find((p) => p.advisor?.seat === seatId);
}

/** 자리마다 관계를 만든다 (처음 넷: 게임 시작 = 1달부터 앉아 있었다). 빈 자리의 관계는 지운다 */
export function ensureBonds(def: ChapterDefinition, state: GameState): void {
  for (const seat of def.seats) {
    const holder = seatHolder(state, seat.id);
    if (!holder) delete state.bonds[seat.id];
    else state.bonds[seat.id] ??= freshBond(state, 1);
  }
}

function refMatches(r: BondRef, it: BondItem): boolean {
  if ('policy' in r) return it.policyId === r.policy;
  if ('category' in r) return it.category === r.category;
  if ('branch' in r) return it.branch === r.branch;
  if ('research' in r) return !!it.rest;
  if ('tag' in r) return (it.tags ?? []).includes(r.tag);
  return it.hint === r.hint;
}

/** 한 항목이 그 자리에 주는 셈: +1 · −1 · 0 (좋아함과 싫어함에 함께 걸리면 0) */
export function itemScore(seat: SeatDef, it: BondItem): number {
  const like = (seat.likes ?? []).some((r) => refMatches(r, it));
  const dislike = (seat.dislikes ?? []).some((r) => refMatches(r, it));
  return like === dislike ? 0 : like ? 1 : -1;
}

/** 전략 하나를 항목으로 */
export function policyItem(def: ChapterDefinition, policyId: Id, hint?: Hint): BondItem {
  const p = findPolicy(def, policyId);
  return { policyId, category: p.category, ...(p.tags ? { tags: p.tags } : {}), ...(hint ? { hint } : {}) };
}

/** 지금 연구 목표를 항목으로 (목표가 없으면 없음) */
export function researchItem(def: ChapterDefinition, state: GameState): BondItem | undefined {
  const t = state.research.target;
  if (t === undefined) return undefined;
  if (t === 'rest') return { rest: true };
  const cell = def.tech.cells.find((c) => c.id === t);
  return cell ? { branch: cell.branch } : undefined;
}

const RISKY: readonly Hint[] = ['risky', 'unknown'];

/** 고른 것들을 센다: 자리마다 셈, 경고 자리는 위험한 카드 · 돌보기, 애도 의례 */
export function countChoice(def: ChapterDefinition, state: GameState, items: readonly BondItem[]): void {
  const mourn = def.balance.bonds.mourn;
  for (const seat of def.seats) {
    const b = state.bonds[seat.id];
    if (!b) continue;
    for (const it of items) {
      b.turnTally += itemScore(seat, it);
      if (b.mourn && ((it.category && mourn.categories.includes(it.category)) || (it.tags ?? []).some((t) => mourn.tags.includes(t)))) b.mournTaken = true;
      if (!seat.warns) continue;
      if (it.hint && RISKY.includes(it.hint)) b.warnSeen = true;
      if (it.category && def.balance.bonds.warn.careCategories.includes(it.category)) b.cared = true;
    }
  }
}

/** 이번 턴 전략에 자리마다 민 카드가 들었으면 그 자리의 받아들여진 횟수 +1 (오르는 사람 상한의 같은 값 가르기) */
export function countPushTaken(state: GameState, chosenUids: readonly Id[]): void {
  for (const a of state.work.advice) {
    if (!a.policyUid || !chosenUids.includes(a.policyUid)) continue;
    const seat = state.people[a.personId]?.advisor?.seat;
    const b = seat ? state.bonds[seat] : undefined;
    if (b) b.pushTaken += 1;
  }
}

/** 턴 정산: 이번 턴 셈을 창 셈에 넣는다 (1년차 달 턴은 부호만, 계절 턴은 그대로) */
function closeTurnTally(state: GameState): void {
  const month = state.work.turn.kind === 'month';
  for (const b of Object.values(state.bonds)) {
    b.tally += month ? Math.sign(b.turnTally) : b.turnTally;
    b.turnTally = 0;
  }
}

/** 이번 턴 전략에 이 범주들이 들었는가 */
function planHas(def: ChapterDefinition, state: GameState, categories: readonly Id[]): boolean {
  return state.work.plan.some((e) => categories.includes(findPolicy(def, e.bound.policyId).category));
}

/** 달 끝 (계절 턴은 단계 끝): 무시한 경고 (S2-d-2) — 장작 부족(정한 철에 며칠치 이하)인데 이번 턴에 장작 일을 고르지 않음,
 *  아프거나 다친 사람이 ailingMin명 이상인데 이번 턴에 돌보기를 고르지 않음 */
export function bondMonthEnd(def: ChapterDefinition, state: GameState, firewoodDays: number): void {
  const w = def.balance.bonds.warn;
  // 장작: 다음 달도 장작 철일 때만 (겨울 마지막 달 끝에 장작이 바닥나는 것은 다 태운 것이지 무시가 아니다)
  const coldNext = w.firewoodSeasons.includes(monthDef(def, state).season) && w.firewoodSeasons.includes(monthDef(def, state, state.month + 1).season);
  const cold = coldNext && firewoodDays <= w.firewoodDays && !planHas(def, state, w.firewoodCategories);
  const ailing = present(state).filter((p) => p.ailments.length > 0).length >= w.ailingMin && !planHas(def, state, w.careCategories);
  if (!cold && !ailing) return;
  for (const seat of def.seats) {
    const b = state.bonds[seat.id];
    if (seat.warns && b) b.warnSeen = true;
  }
}

/** 이번 턴 정산이 판정하는 턴인가: 계절 턴은 늘, 달 턴은 철 끝 달 (다음 달이 다른 철) */
export function isJudgeTurn(def: ChapterDefinition, state: GameState): boolean {
  if (state.work.turn.kind === 'season') return true;
  return monthDef(def, state).season !== monthDef(def, state, state.month + 1).season;
}

function moveLevel(level: BondLevel, step: number): BondLevel {
  const i = Math.max(0, Math.min(BOND_LEVELS.length - 1, BOND_LEVELS.indexOf(level) + step));
  return BOND_LEVELS[i]!;
}

/** 단계가 바뀐 줄 (결과 화면 사람 한 줄) · 연대기 키 */
function changeKey(prefix: string, from: BondLevel, to: BondLevel): string {
  if (to === 'normal') return `${prefix}.normal.${BOND_LEVELS.indexOf(from) < BOND_LEVELS.indexOf(to) ? 'up' : 'down'}`;
  return `${prefix}.${to}`;
}

/** 단계를 옮긴다 (판정 · 효과 · 애도). 바뀌었으면 사람 한 줄을 lines에 넣고 연대기 줄을 돌려준다. why = 줄 키를 바꿀 까닭 (mourned) */
function setLevel(def: ChapterDefinition, state: GameState, seatId: Id, to: BondLevel, lines: Line[] | undefined, why?: 'mourned'): ChronicleEntry | undefined {
  const b = state.bonds[seatId];
  const p = seatHolder(state, seatId);
  if (!b || !p || b.level === to) return undefined;
  const from = b.level;
  b.level = to;
  b.since = state.turn;
  b.stayed = 0;
  b.changedAt = state.turn;
  const name = personLabel(def, state, p);
  const lineKey = why ? `line.bond.${why}` : changeKey('line.bond', from, to);
  const chronKey = why ? `chron.bond.${why}` : changeKey('chron.bond', from, to);
  if (lines) pushPeopleLine(lines, { key: lineKey, params: { name }, group: 'people' });
  return { month: state.month, monthId: monthDef(def, state).id, key: chronKey, params: { name } };
}

/** 판정 (§C6.2): 판정 턴의 정산에서. 단계가 바뀐 자리의 연대기 줄을 돌려준다 */
export function settleBonds(def: ChapterDefinition, state: GameState, lines: Line[]): ChronicleEntry[] {
  ensureBonds(def, state);
  closeTurnTally(state);
  const out: ChronicleEntry[] = [];
  for (const seat of def.seats) {
    const b = state.bonds[seat.id];
    if (!b) continue;
    if (b.mourn && b.level !== 'hurt') delete b.mourn;
    if (b.mourn && b.mournTaken) {
      // 애도 의례 (§C6.4): 무시당해 죽은 앞사람의 자리를 서운함으로 이은 사람이 보통으로 (판정 턴이 아니어도, 판정은 그 뒤에)
      delete b.mourn;
      const c = setLevel(def, state, seat.id, 'normal', lines, 'mourned');
      if (c) out.push(c);
    }
    delete b.mournTaken;
  }
  if (!isJudgeTurn(def, state)) return out;
  const th = def.balance.bonds.stepThreshold;
  const rising = risers(def, state, th);
  for (const seat of def.seats) {
    const b = state.bonds[seat.id];
    if (!b) continue;
    // 믿음 유지 규칙 (S2-d 안 (다), 손잡이 balance.bonds.trustKeep): 믿음인 자리는 창 셈이 0 이하면 따름으로
    const keep = def.balance.bonds.trustKeep && b.level === 'trust' && b.tally <= 0 && b.tally > -th;
    const step = b.tally >= th ? (rising.has(seat.id) ? 1 : 0) : b.tally <= -th || keep ? -1 : 0;
    const to = moveLevel(b.level, step);
    if (to !== b.level) {
      const c = setLevel(def, state, seat.id, to, lines);
      if (c) out.push(c);
    } else b.stayed += 1;
    if (seat.warns) {
      if (b.warnSeen) b.warnings += 1;
      if (b.cared) b.warnings = Math.max(0, b.warnings - 1);
      // 1년 안에는 경고 2 이상으로 가지 않는다 (arcs.md 4-B)
      const holder = seatHolder(state, seat.id);
      if (holder && isProtectedAdvisor(def, state, holder)) b.warnings = Math.min(b.warnings, def.balance.bonds.warn.protectedMax);
    }
    b.tally = 0;
    b.pushTaken = 0;
    delete b.warnSeen;
    delete b.cared;
    b.judgedAt = state.turn;
  }
  return out;
}

/** 이번 판정에 오르는 자리 (S2-c2): 문턱을 넘고 위 칸이 있는 자리 중 상한까지. 창 셈 큰 순 → 받아들여진 횟수 많은 순,
 *  같은 무리가 상한에 걸치면 그 무리와 그 아래는 모두 그대로 */
function risers(def: ChapterDefinition, state: GameState, th: number): Set<Id> {
  const want = def.seats
    .map((s) => ({ id: s.id, b: state.bonds[s.id] }))
    .filter((x): x is { id: Id; b: BondState } => !!x.b && x.b.tally >= th && x.b.level !== 'trust');
  const max = def.balance.bonds.maxRisePerJudgment;
  if (max === undefined || want.length <= max) return new Set(want.map((x) => x.id));
  want.sort((a, c) => c.b.tally - a.b.tally || c.b.pushTaken - a.b.pushTaken);
  const out = new Set<Id>();
  let i = 0;
  while (i < want.length) {
    const g = want.filter((x) => x.b.tally === want[i]!.b.tally && x.b.pushTaken === want[i]!.b.pushTaken);
    if (out.size + g.length > max) break;
    for (const x of g) out.add(x.id);
    i += g.length;
  }
  return out;
}

/** 효과 bond: 단계를 곧바로 옮기거나(step · to = 그 단계로) 셈에 더한다(tally) */
export function applyBondEffect(def: ChapterDefinition, state: GameState, seatId: Id, step: number | undefined, tally: number | undefined, lines: Line[], to?: BondLevel): void {
  const b = state.bonds[seatId];
  if (!b) return;
  if (tally) b.turnTally += tally;
  const target = to ?? (step ? moveLevel(b.level, step) : undefined);
  if (target) {
    const c = setLevel(def, state, seatId, target, lines);
    if (c) state.chronicle.push(c);
  }
}

/** 1년 규칙 (§C6.4): 자리에 앉은 지 1년이 안 된 조언자인가 */
export function isProtectedAdvisor(def: ChapterDefinition, state: GameState, p: Person): boolean {
  if (!p.alive || !p.advisor) return false;
  const b = state.bonds[p.advisor.seat];
  const since = b?.seatedSince ?? 1;
  return state.month - since < def.balance.bonds.protectMonths;
}

/** 1년 규칙 (§C6.4): 1년 안의 조언자, 또는 족장 자리에 앉은 지 1년이 안 된 족장 (S2-d-4) */
export function isProtectedPerson(def: ChapterDefinition, state: GameState, p: Person): boolean {
  if (!p.alive) return false;
  if (p.isChief) return state.month - state.chiefSeat.seatedSince < def.balance.bonds.protectMonths;
  return isProtectedAdvisor(def, state, p);
}

/** 1년 안 죽음 효과가 바꾸는 다침. 앓던 병(까닭이 그 사람의 병)으로 죽을 고비는 다침 없이 넘긴다 (undefined) */
export function protectInjury(def: ChapterDefinition, p: Person, cause: Id): Id | undefined {
  if (p.ailments.some((a) => a.kind === cause)) return undefined;
  const pr = def.balance.bonds.protectInjury;
  return pr.byCause[cause] ?? pr.default;
}

/** 앞사람이 무시당해 죽었는가 (§C6.4): 서운함 · 등 돌림이었거나, 미리 알림을 need번 받은 채 죽었다 */
function neglected(def: ChapterDefinition, prev: BondState | undefined): boolean {
  if (!prev) return false;
  return prev.level === 'hurt' || prev.level === 'turned' || prev.omens.length >= def.balance.bonds.omen.need;
}

/** 자리 잇기 (§C6.4): 죽거나 떠난 조언자의 자리를 다음 사람이 잇는다. 이을 사람이 없으면 자리가 빈다.
 *  첫 관계 (S2-d-2): 앞사람이 무시당해 죽었으면 서운함(애도 의례로 보통), 아니고 잇는 사람이 제자(seat.disciple 깃발)면 따름, 그 밖은 보통.
 *  떠남 (why 'depart', S2-d-3): 무시당해 죽은 것이 아니므로 서운함은 없다 (arcs.md 1-A ② "관계 보통") */
export function succeedSeat(def: ChapterDefinition, state: GameState, dead: Person, lines: Line[] | undefined, why: 'death' | 'depart' = 'death'): Person | undefined {
  const seatId = dead.advisor?.seat;
  if (!seatId) return undefined;
  const seat = def.seats.find((s) => s.id === seatId);
  const stance = dead.advisor!.stance;
  const prev = state.bonds[seatId];
  delete state.bonds[seatId];
  const next = (seat?.next ?? []).map((id) => state.people[id]).find((p): p is Person => isPresent(p) && !p.advisor && !p.isChief);
  if (!next) return undefined;
  next.advisor = { seat: seatId, stance };
  const disciple = !!seat?.disciple && seat.disciple.person === next.id && state.flags[seat.disciple.flag] !== undefined;
  const level: BondLevel = why === 'death' && neglected(def, prev) ? 'hurt' : disciple ? 'follow' : 'normal';
  state.bonds[seatId] = freshBond(state, state.month, level);
  if (level === 'hurt') state.bonds[seatId]!.mourn = true;
  const params = { name: personLabel(def, state, next), prev: personLabel(def, state, dead) };
  const key = level === 'hurt' ? 'line.seat.succeed.hurt' : level === 'follow' ? 'line.seat.succeed.follow' : 'line.seat.succeed';
  if (lines) pushPeopleLine(lines, { key, params, group: 'people' });
  // 연대기: 턴 정산에서 이 턴 대표 줄(죽음 등) 다음에 남긴다. 정산이 끝난 뒤(디버그 죽이기)면 바로 남긴다
  const entry = { month: state.month, monthId: monthDef(def, state).id, key: 'chron.seat.succeed', params };
  if (state.step === 'settlement' || state.step === 'ended') state.chronicle.push(entry);
  else (state.work.chronicleAfter ??= []).push(entry);
  return next;
}

// ── 미리 알림 (§C6.4, S2-d-2 · 족장은 S2-d-4) ──

/** 알림 기록 (조언자는 자리의 관계 BondState, 족장은 족장의 자리 ChiefSeat) */
export interface OmenRecord {
  omens: number[];
  fedStreak?: number;
}

/** 앞선 턴(이번 턴 전)에 받은 알림 수 */
function omensBefore(b: OmenRecord, turn: number): number {
  return b.omens.filter((t) => t < turn).length;
}

/** 알림을 받는 사람의 기록과 문장 키 앞부분: 조언자는 자리의 관계(자리 id), 족장은 족장의 자리('chief') */
function omenRecord(state: GameState, p: Person): { rec: OmenRecord; base: string } | undefined {
  if (p.isChief) return { rec: state.chiefSeat, base: 'chief' };
  const seatId = p.advisor?.seat;
  const b = seatId ? state.bonds[seatId] : undefined;
  return b && seatId ? { rec: b, base: seatId } : undefined;
}

/** 알림을 받을 수 있는 사람 (조언자 자리 차례 → 족장). base = 문장 키 앞부분 (자리 id 또는 'chief').
 *  정산의 풀림과 화면의 막을 길 표시에 쓴다 */
export function omenHolders(def: ChapterDefinition, state: GameState): { person: Person; base: string; rec: OmenRecord }[] {
  const out: { person: Person; base: string; rec: OmenRecord }[] = [];
  for (const seat of def.seats) {
    const b = state.bonds[seat.id];
    const p = seatHolder(state, seat.id);
    if (b && p) out.push({ person: p, base: seat.id, rec: b });
  }
  const c = present(state).find((p) => p.isChief);
  if (c) out.push({ person: c, base: 'chief', rec: state.chiefSeat });
  return out;
}

/** 조언자 · 족장에게 알림 하나 (같은 턴 두 번은 하나). 새 알림이면 결과 줄 line.omen.<자리 | chief>.<1|2>. 알림을 남겼으면 true */
export function addOmen(def: ChapterDefinition, state: GameState, p: Person, lines: Line[], quiet = false): boolean {
  const r = omenRecord(state, p);
  if (!r) return false;
  const b = r.rec;
  if (b.omens.includes(state.turn)) return false;
  b.omens.push(state.turn);
  b.fedStreak = 0;
  const n = Math.min(b.omens.length, def.balance.bonds.omen.need);
  if (!quiet) pushPeopleLine(lines, { key: `line.omen.${r.base}.${n}`, params: { name: personLabel(def, state, p) }, group: 'people' });
  state.work.notable = true;
  return true;
}

/** 죽음을 막아야 하는가: 조언자 · 족장이 서로 다른 앞선 턴에 알림을 need번 받지 않았으면 (디버그 죽이기 · 1년 규칙은 앞에서 다룬다) */
export function omenGuards(def: ChapterDefinition, state: GameState, p: Person): boolean {
  const b = omenRecord(state, p)?.rec;
  return !!b && omensBefore(b, state.turn) < def.balance.bonds.omen.need;
}

/** 막은 죽음이 바꾸는 앓음: 앓던 병(까닭이 그 사람의 병)이면 쇠약, 그 밖은 까닭별 (굶주림 → 쇠약, 추위 → 동상, 그 밖 → 골절) */
export function omenInjury(def: ChapterDefinition, p: Person, cause: Id): Id {
  const o = def.balance.bonds.omen.injury;
  if (p.ailments.some((a) => a.kind === cause)) return o.sickness;
  return o.byCause[cause] ?? o.default;
}

/** 턴 정산: 알림이 풀린다 — 돌보기를 고른 턴 끝에 아프지 않으면 하나, 다 먹은 턴이 fedTurnsClear번 이어지고 아프지 않으면 하나 */
export function settleOmens(def: ChapterDefinition, state: GameState, lines: Line[]): void {
  const o = def.balance.bonds.omen;
  const cared = planHas(def, state, def.balance.bonds.warn.careCategories);
  const fed = state.work.maxHunger === 0;
  for (const { person: p, rec: b } of omenHolders(def, state)) {
    if (b.omens.length === 0) continue;
    const well = p.ailments.length === 0;
    b.fedStreak = fed && well ? (b.fedStreak ?? 0) + 1 : 0;
    let clear = 0;
    if (cared && well) clear += 1;
    if (b.fedStreak >= o.fedTurnsClear) {
      clear += 1;
      b.fedStreak = 0;
    }
    if (clear === 0) continue;
    b.omens = b.omens.slice(0, Math.max(0, b.omens.length - clear));
    pushPeopleLine(lines, { key: 'line.omen.clear', params: { name: personLabel(def, state, p) }, group: 'people' });
  }
}
