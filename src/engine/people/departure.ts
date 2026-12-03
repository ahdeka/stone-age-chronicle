// 떠난 사람 (DESIGN.md §C6.4 · arcs.md 1-A ② · 3-B ②, S2-d-3)
//
// 줄기로 마을을 떠난 사람은 살아 있지만 "여기 있지" 않다 (present()에서 빠진다): 먹지 않고, 일할 사람 · 인구 표시 ·
// 사건 대상에서 빠지며, 나이를 빼고 상태가 멈춘다 (병 · 굶은 날). 돌아오면 떠날 때의 상태 그대로다 —
// 병이 낫는 때(healsAt)는 떠나 있던 순만큼 미룬다.
// 조언자가 떠나면 자리의 다음 사람이 잇는다 (첫 관계 보통, 제자면 따름 — 무시당해 죽은 것이 아니므로 서운함은 없다).
// 돌아오면 비운 자리를 되찾는다 (관계 보통에서 다시, 자리에 앉은 달 = 돌아온 달). 잇던 사람은 자리에서 내려온다.
// 이 파일은 effects/apply를 부르지 않는다 (apply의 depart · return 효과가 이 파일을 부른다).

import type { ChapterDefinition, GameState, Id, Line, Person, PersonQuery } from '../types';
import { matchPerson } from '../conditions/evaluate';
import { monthDef, phaseNo } from '../core/lookup';
import { isPresent, present, sortForCrew } from './people';
import { personLabel, pushPeopleLine } from './names';
import { freshBond, seatHolder, succeedSeat } from './bonds';

export interface DepartOptions {
  reason: Id;
  arc?: Id;
  /** 함께 떠나는 사람: 이름 없고 족장 · 조언자가 아닌, 여기 있는 사람 가운데 조건에 맞는 사람을 숙련(prefer) 높은 순으로 count명 */
  followers?: { match: PersonQuery; count: number; prefer?: Id };
}

/** 한 사람을 떠나게 한다 (조언자면 자리를 비우고 다음 사람이 잇는다) */
function leave(def: ChapterDefinition, state: GameState, p: Person, o: DepartOptions, lines: Line[], withId?: Id): void {
  const seat = p.advisor ? { id: p.advisor.seat, stance: p.advisor.stance } : undefined;
  state.work.reports[state.work.reports.length - 1]?.alerts.push({ kind: 'departed', personId: p.id, what: o.reason });
  p.departed = { since: state.turn, month: state.month, phase: phaseNo(state), reason: o.reason, ...(o.arc ? { arc: o.arc } : {}), ...(withId ? { with: withId } : {}), ...(seat ? { seat } : {}) };
  if (p.advisor) {
    succeedSeat(def, state, p, lines, 'depart');
    delete p.advisor;
  }
}

/** 떠남: 그 사람과 함께 떠나는 사람들. 떠난 사람 수(앞사람 포함)를 돌려준다. 줄 line.depart (함께 떠난 사람이 있으면 line.depart.with) */
export function departPerson(def: ChapterDefinition, state: GameState, p: Person, o: DepartOptions, lines: Line[]): number {
  if (!isPresent(p)) return 0;
  const f = o.followers;
  const pool = f
    ? present(state).filter((x) => x.id !== p.id && x.named === undefined && !x.isChief && !x.advisor && matchPerson(def, state, x, f.match))
    : [];
  const with_ = f ? sortForCrew(pool, f.prefer).slice(0, Math.max(0, Math.round(f.count))) : [];
  const name = personLabel(def, state, p);
  leave(def, state, p, o, lines);
  for (const x of with_) leave(def, state, x, o, lines, p.id);
  const key = with_.length > 0 ? 'line.depart.with' : 'line.depart';
  pushPeopleLine(lines, { key, params: { name, n: with_.length }, group: 'people' });
  state.work.notable = true;
  state.work.vars['departed'] = (state.work.vars['departed'] ?? 0) + 1 + with_.length;
  return 1 + with_.length;
}

/** 돌아옴: 그 줄기로 떠난 사람 모두(arc), 또는 그 사람과 그 사람을 따라간 사람(person). 돌아온 사람 수 */
export function returnPeople(def: ChapterDefinition, state: GameState, by: { arc?: Id; person?: Id }, lines: Line[]): number {
  const who = Object.values(state.people)
    .filter((p) => p.alive && p.departed)
    .filter((p) => (by.arc !== undefined && p.departed!.arc === by.arc) || (by.person !== undefined && (p.id === by.person || p.departed!.with === by.person)))
    .sort((a, b) => (a.departed!.with ? 1 : 0) - (b.departed!.with ? 1 : 0) || (a.id < b.id ? -1 : 1));
  const now = phaseNo(state);
  // 앞사람 (누구를 따라간 것이 아닌 사람), 없으면 첫 사람
  const lead = who.find((p) => !p.departed!.with) ?? who[0];
  for (const p of who) {
    const d = p.departed!;
    delete p.departed;
    state.work.reports[state.work.reports.length - 1]?.alerts.push({ kind: 'returned', personId: p.id, what: d.reason });
    // 병은 떠날 때 그대로: 떠나 있던 순만큼 낫는 때를 미룬다
    for (const a of p.ailments) a.healsAt += Math.max(0, now - d.phase);
    if (d.seat) regainSeat(def, state, p, d.seat, lines);
  }
  if (lead) {
    const n = who.length - 1;
    pushPeopleLine(lines, { key: n > 0 ? 'line.returned.with' : 'line.returned', params: { name: personLabel(def, state, lead), n }, group: 'people' });
    state.work.notable = true;
  }
  return who.length;
}

/** 돌아온 조언자가 자리를 되찾는다 (§C6.4 · §B5.6): 잇던 사람은 내려오고, 관계는 보통에서 다시 */
function regainSeat(def: ChapterDefinition, state: GameState, p: Person, seat: { id: Id; stance: Id }, lines: Line[]): void {
  const holder = seatHolder(state, seat.id);
  if (holder) delete holder.advisor;
  p.advisor = { seat: seat.id, stance: seat.stance };
  state.bonds[seat.id] = freshBond(state, state.month);
  const params = { name: personLabel(def, state, p), ...(holder ? { prev: personLabel(def, state, holder) } : {}) };
  pushPeopleLine(lines, { key: holder ? 'line.seat.regain' : 'line.seat.regain.empty', params, group: 'people' });
  const entry = { month: state.month, monthId: monthDef(def, state).id, key: 'chron.seat.regain', params };
  if (state.step === 'settlement' || state.step === 'ended') state.chronicle.push(entry);
  else (state.work.chronicleAfter ??= []).push(entry);
}
