// 족장의 자리와 계승 (DESIGN.md §C6.4 "족장", S2-d-4)
//
// 족장도 조언자와 같은 규칙으로 지킨다: 자리에 앉은 지 1년 안에는 죽지 않고(isProtectedPerson), 서로 다른 앞선 두 턴에
// 미리 알림을 받은 뒤에만 죽는다(omenGuards, 기록은 state.chiefSeat). 그래도 죽으면 자리가 비고(vacateChief),
// 다음 턴 시작(전략 고르기 전)에 계승 사건이 열린다(ChapterDefinition.succession). 후보는 엔진이 정한다(chiefCandidates):
//   ① 족장의 어른 자식 → ② 자리에 앉지 않은 이름 있는 사람(장 정의의 차례) → ③ 가장 나이 많은 어른 (없으면 노인)
// 조언자 자리에 앉은 사람은 후보가 아니다 (자리 연쇄 방지). 후보가 없으면 결말 (깃발 chief_none).
// 이 파일은 effects/apply를 부르지 않는다 (apply의 killPerson과 chief 효과가 이 파일을 부른다).

import type { ChapterDefinition, GameState, Id, Line, Person } from '../types';
import { monthDef } from '../core/lookup';
import { band, present } from './people';
import { personLabel, pushPeopleLine } from './names';

/** 계승 후보: 사건 인물 슬롯 → 사람. 슬롯은 'child' · 이름 있는 사람의 id · 'eldest' (차례대로, 합 balance.chief.candidates.total까지) */
export function chiefCandidates(def: ChapterDefinition, state: GameState): { slot: string; id: Id }[] {
  const prevId = state.chiefSeat.vacant?.prev;
  const max = def.balance.chief.candidates;
  // 후보가 될 수 있는 사람: 여기 있고, 조언자 자리에 앉지 않았고, 아이가 아님
  const free = present(state).filter((p) => !p.advisor && !p.isChief);
  const adult = (p: Person) => band(def, state, p) === 'adult';
  const byAge = (a: Person, b: Person) => a.birthMonth - b.birthMonth || (a.id < b.id ? -1 : 1);
  const out: { slot: string; id: Id }[] = [];
  const taken = new Set<Id>();
  const add = (slot: string, p: Person | undefined) => {
    if (!p || taken.has(p.id) || out.length >= max.total) return;
    out.push({ slot, id: p.id });
    taken.add(p.id);
  };
  // ① 족장의 어른 자식 (나이 많은 차례)
  if (prevId) for (const p of free.filter((x) => adult(x) && x.parents.includes(prevId)).sort(byAge).slice(0, max.child)) add('child', p);
  // ② 이름 있는 사람
  let named = 0;
  for (const id of def.succession?.named ?? []) {
    const p = free.find((x) => x.id === id);
    if (!p || !adult(p) || named >= max.named || taken.has(p.id)) continue;
    add(id, p);
    named += 1;
  }
  // ③ 가장 나이 많은 어른 (아직 후보가 아닌 사람). 어른이 아무도 없으면 가장 나이 많은 노인
  const rest = free.filter((x) => !taken.has(x.id)).sort(byAge);
  const eldest = rest.find(adult) ?? (out.length === 0 ? rest.find((x) => band(def, state, x) === 'elder') : undefined);
  if (max.eldest > 0) add('eldest', eldest);
  return out;
}

/** 족장이 죽었다: 자리를 비운다 (다음 턴 시작에 계승 사건). 죽음 줄 · 연대기는 killPerson이 남긴 뒤 부른다 */
export function vacateChief(state: GameState, p: Person, lines: Line[]): void {
  delete p.isChief;
  p.chiefUntil = state.month;
  state.chiefSeat = { seatedSince: state.chiefSeat.seatedSince, omens: [], vacant: { month: state.month, prev: p.id } };
  pushPeopleLine(lines, { key: 'line.chief.vacant', group: 'people' });
  // 결과 화면 사람 칸 · 진행 화면 알림: "족장 자리가 빔 · 전략을 정하기 전에 이을 사람을 고름" (언제 정하는지 보이게)
  state.work.reports[state.work.reports.length - 1]?.alerts.push({ kind: 'chief', personId: p.id, what: 'vacant' });
}

/** 새 족장을 세운다 (계승 사건의 선택지 효과). 빈 자리일 때만. 이 사람이 처음 불리는 말은 족장이 되기 전 모습으로 */
export function crownChief(def: ChapterDefinition, state: GameState, p: Person, lines: Line[]): boolean {
  const vacant = state.chiefSeat.vacant;
  if (!vacant || p.isChief || !p.alive) return false;
  const params = { name: personLabel(def, state, p) };
  p.isChief = true;
  state.chiefLine += 1;
  state.chiefSeat = { seatedSince: state.month, omens: [] };
  pushPeopleLine(lines, { key: 'line.chief.crowned', params, group: 'people' });
  state.work.notable = true;
  // 연대기: 이 턴 정산의 대표 줄 다음 (자리 잇기와 같은 자리)
  (state.work.chronicleAfter ??= []).push({ month: state.month, monthId: monthDef(def, state).id, key: 'chron.chief.crowned', params });
  return true;
}
