// 조언자 관계 (DESIGN.md §C6.2 · §C6.4, S2-c)
//
// 셈: 고를 때마다(전략 · 연구 목표 · 사건 선택지) 자리의 좋아함이면 +1, 싫어함이면 −1 (한 항목에 한 사람 ±1까지,
//     좋아함과 싫어함에 함께 걸리면 0). 큰 일은 한 항목.
// 판정: 판정 창의 끝에 창 셈이 문턱 이상이면 한 단계 위, −문턱 이하면 한 단계 아래 (한 번에 한 단계).
//     판정 창 = 1년차 철의 석 달(철 끝 달 5 · 8 · 11 · 2월 정산), 계절 턴은 한 철(철 정산마다).
//     창 셈 (S2-c2): 1년차 달 턴은 달마다 그 달 셈의 부호(+1 · 0 · −1)만 더하고, 계절 턴은 셈 그대로.
//     한 판정에 오르는 사람은 balance.bonds.maxRisePerJudgment까지 (창 셈 → 미는 카드가 받아들여진 횟수 순, 걸치는 동점은 모두 그대로).
// 경고 (warns 자리 = 어른): 창 안에 장작 부족 · 아프거나 다친 사람 · 위험한 카드를 고름 → 판정 때 +1 (창마다 최대 1),
//     돌보기를 고르면 하나 지움. S2-c는 세기만 한다 (경고 뒤 죽음은 S2-d).
// 1년 규칙: 자리에 앉은 지 1년이 안 된 조언자는 죽지 않는다 (죽음 효과 → 다침, 굶주림 쓰러짐에서 빠짐).
// 자리 잇기: 조언자가 죽으면 자리의 다음 사람이 잇는다 (첫 관계 보통, 앞사람이 서운함 · 등 돌림이었으면 서운함).
// 이 파일은 effects/apply를 부르지 않는다 (apply의 killPerson이 이 파일을 부른다).

import type { BondLevel, BondRef, BondState, ChapterDefinition, ChronicleEntry, GameState, Hint, Id, Line, Person, SeatDef } from '../types';
import { findPolicy, monthDef } from '../core/lookup';
import { living } from './people';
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
  return { level, since: state.turn, stayed: 0, warnings: 0, seatedSince, tally: 0, turnTally: 0, pushTaken: 0 };
}

/** 그 자리에 앉은 살아 있는 사람 */
export function seatHolder(state: GameState, seatId: Id): Person | undefined {
  return living(state).find((p) => p.advisor?.seat === seatId);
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

/** 고른 것들을 센다: 자리마다 셈, 경고 자리는 위험한 카드 · 돌보기 */
export function countChoice(def: ChapterDefinition, state: GameState, items: readonly BondItem[]): void {
  for (const seat of def.seats) {
    const b = state.bonds[seat.id];
    if (!b) continue;
    for (const it of items) {
      b.turnTally += itemScore(seat, it);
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

/** 달 끝 (계절 턴은 단계 끝): 경고할 일 — 장작 부족(정한 철에 며칠치 이하), 아프거나 다친 사람 */
export function bondMonthEnd(def: ChapterDefinition, state: GameState, firewoodDays: number): void {
  const w = def.balance.bonds.warn;
  const cold = w.firewoodSeasons.includes(monthDef(def, state).season) && firewoodDays <= w.firewoodDays;
  const ailing = living(state).some((p) => p.ailments.length > 0);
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

/** 단계를 옮긴다 (판정 · 효과). 바뀌었으면 사람 한 줄을 lines에 넣고 연대기 줄을 돌려준다 */
function setLevel(def: ChapterDefinition, state: GameState, seatId: Id, to: BondLevel, lines: Line[] | undefined): ChronicleEntry | undefined {
  const b = state.bonds[seatId];
  const p = seatHolder(state, seatId);
  if (!b || !p || b.level === to) return undefined;
  const from = b.level;
  b.level = to;
  b.since = state.turn;
  b.stayed = 0;
  b.changedAt = state.turn;
  const name = personLabel(def, state, p);
  if (lines) pushPeopleLine(lines, { key: changeKey('line.bond', from, to), params: { name }, group: 'people' });
  return { month: state.month, monthId: monthDef(def, state).id, key: changeKey('chron.bond', from, to), params: { name } };
}

/** 판정 (§C6.2): 판정 턴의 정산에서. 단계가 바뀐 자리의 연대기 줄을 돌려준다 */
export function settleBonds(def: ChapterDefinition, state: GameState, lines: Line[]): ChronicleEntry[] {
  ensureBonds(def, state);
  closeTurnTally(state);
  if (!isJudgeTurn(def, state)) return [];
  const th = def.balance.bonds.stepThreshold;
  const rising = risers(def, state, th);
  const out: ChronicleEntry[] = [];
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

/** 효과 bond: 단계를 곧바로 옮기거나(step) 셈에 더한다(tally) */
export function applyBondEffect(def: ChapterDefinition, state: GameState, seatId: Id, step: number | undefined, tally: number | undefined, lines: Line[]): void {
  const b = state.bonds[seatId];
  if (!b) return;
  if (tally) b.turnTally += tally;
  if (step) {
    const c = setLevel(def, state, seatId, moveLevel(b.level, step), lines);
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

/** 1년 안 죽음 효과가 바꾸는 다침. 앓던 병(까닭이 그 사람의 병)으로 죽을 고비는 다침 없이 넘긴다 (undefined) */
export function protectInjury(def: ChapterDefinition, p: Person, cause: Id): Id | undefined {
  if (p.ailments.some((a) => a.kind === cause)) return undefined;
  const pr = def.balance.bonds.protectInjury;
  return pr.byCause[cause] ?? pr.default;
}

/** 자리 잇기 (§C6.4): 죽은 조언자의 자리를 다음 사람이 잇는다. 이을 사람이 없으면 자리가 빈다.
 *  첫 관계: 보통. 앞사람이 서운함 · 등 돌림이었으면(무시당해 죽음) 서운함. 따름(믿음 줄기로 제자가 된 경우)은 S2-d */
export function succeedSeat(def: ChapterDefinition, state: GameState, dead: Person, lines: Line[] | undefined): Person | undefined {
  const seatId = dead.advisor?.seat;
  if (!seatId) return undefined;
  const seat = def.seats.find((s) => s.id === seatId);
  const stance = dead.advisor!.stance;
  const prev = state.bonds[seatId];
  delete state.bonds[seatId];
  const next = (seat?.next ?? []).map((id) => state.people[id]).find((p): p is Person => !!p && p.alive && !p.advisor && !p.isChief);
  if (!next) return undefined;
  next.advisor = { seat: seatId, stance };
  const level: BondLevel = prev && (prev.level === 'hurt' || prev.level === 'turned') ? 'hurt' : 'normal';
  state.bonds[seatId] = freshBond(state, state.month, level);
  const params = { name: personLabel(def, state, next), prev: personLabel(def, state, dead) };
  if (lines) pushPeopleLine(lines, { key: level === 'hurt' ? 'line.seat.succeed.hurt' : 'line.seat.succeed', params, group: 'people' });
  // 연대기: 턴 정산에서 이 턴 대표 줄(죽음 등) 다음에 남긴다. 정산이 끝난 뒤(디버그 죽이기)면 바로 남긴다
  const entry = { month: state.month, monthId: monthDef(def, state).id, key: 'chron.seat.succeed', params };
  if (state.step === 'settlement' || state.step === 'ended') state.chronicle.push(entry);
  else (state.work.chronicleAfter ??= []).push(entry);
  return next;
}
