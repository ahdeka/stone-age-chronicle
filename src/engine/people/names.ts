// 사람을 글과 화면에서 부르는 법 (2026-12-02 이름 체계, DESIGN.md §C6.1)
// 이름은 핵심 인물(Person.named)에게만 있다. 나머지는 그때그때 설명으로 부른다:
//   ① 핵심 인물과의 관계 ("로칸의 아내", "족장의 아들", "케른의 며느리")
//   ② 관계가 없으면 역할과 나이 ("젊은 사냥꾼", "늙은 채집꾼", "아이")
// 족장은 글에서 "족장"으로 부른다. 같은 설명이 겹치면 묶거나(수) 가른다("하나 · 또 다른").
// 엔진은 문장을 만들지 않고 Label(문자열 키 + 변수)만 만든다. 문장은 ko 리소스의 desc.* 키다.

import type { ChapterDefinition, GameState, Label, Line, LineParamValue, Person } from '../types';
import { ageYears, band } from './people';

const key = (k: string, params?: Record<string, string | number | Label>): Label => (params ? { key: k, params } : { key: k });

/** 핵심 인물(이름 있는 사람)을 차례대로 — 관계 설명이 누구를 기준으로 할지 고르는 순서 */
function namedPeople(state: GameState): Person[] {
  return Object.values(state.people)
    .filter((p) => p.named !== undefined)
    .sort((a, b) => a.named! - b.named!);
}

/** 관계 설명에서 핵심 인물을 가리키는 말: 족장은 "족장", 나머지는 이름 */
function whoLabel(q: Person): Label {
  if (q.isChief) return key('desc.chief');
  if (q.chiefUntil !== undefined) return key('desc.chief.former');
  return key(`person.${q.id}`);
}

const parentsOf = (state: GameState, p: Person) => p.parents.map((id) => state.people[id]).filter((x): x is Person => x !== undefined);
const childrenOf = (state: GameState, p: Person) => Object.values(state.people).filter((c) => c.parents.includes(p.id));

/** 아이를 함께 둔 사람 (짝) */
function spousesOf(state: GameState, p: Person): Person[] {
  const out = new Set<string>();
  for (const c of childrenOf(state, p)) for (const id of c.parents) if (id !== p.id) out.add(id);
  return [...out].map((id) => state.people[id]).filter((x): x is Person => x !== undefined);
}

const older = (a: Person, b: Person) => a.birthMonth < b.birthMonth || (a.birthMonth === b.birthMonth && a.id < b.id);

/** q의 자식 p: 같은 성별 자식이 둘 이상이면 큰 · 작은 · 둘째 · 막내 */
function childLabel(state: GameState, p: Person, q: Person): Label {
  const sex = p.sex === 'f' ? 'daughter' : 'son';
  const same = childrenOf(state, q)
    .filter((c) => c.sex === p.sex)
    .sort((a, b) => (older(a, b) ? -1 : 1));
  const i = same.findIndex((c) => c.id === p.id);
  const who = whoLabel(q);
  if (same.length < 2) return key(`desc.rel.${sex}`, { who });
  if (i === 0) return key(`desc.rel.${sex}.eldest`, { who });
  if (same.length === 2) return key(`desc.rel.${sex}.younger`, { who });
  if (i === same.length - 1) return key(`desc.rel.${sex}.youngest`, { who });
  return key(`desc.rel.${sex}.nth`, { who, ord: key(`desc.ordinal.${i + 1}`) });
}

type Relation = (state: GameState, p: Person, q: Person) => Label | undefined;

/** 관계의 차례: 가까운 관계부터. 같은 관계면 핵심 인물의 차례(named)로 */
const RELATIONS: Relation[] = [
  // 짝
  (s, p, q) => (spousesOf(s, q).some((x) => x.id === p.id) ? key(p.sex === 'f' ? 'desc.rel.wife' : 'desc.rel.husband', { who: whoLabel(q) }) : undefined),
  // 자식
  (s, p, q) => (p.parents.includes(q.id) ? childLabel(s, p, q) : undefined),
  // 부모
  (_s, p, q) => (q.parents.includes(p.id) ? key(p.sex === 'f' ? 'desc.rel.mother' : 'desc.rel.father', { who: whoLabel(q) }) : undefined),
  // 형제
  (_s, p, q) => {
    if (!p.parents.some((id) => q.parents.includes(id))) return undefined;
    const who = whoLabel(q);
    return older(p, q) ? key(`desc.rel.sibling.older.${p.sex}.${q.sex}`, { who }) : key(`desc.rel.sibling.younger.${p.sex}`, { who });
  },
  // 손주
  (s, p, q) => (parentsOf(s, p).some((x) => x.parents.includes(q.id)) ? key(p.sex === 'f' ? 'desc.rel.granddaughter' : 'desc.rel.grandson', { who: whoLabel(q) }) : undefined),
  // 며느리 · 사위
  (s, p, q) => (childrenOf(s, q).some((c) => spousesOf(s, c).some((x) => x.id === p.id)) ? key(p.sex === 'f' ? 'desc.rel.daughter_in_law' : 'desc.rel.son_in_law', { who: whoLabel(q) }) : undefined),
  // 짝의 부모
  (s, p, q) => {
    const sp = spousesOf(s, q).find((x) => x.parents.includes(p.id));
    if (!sp) return undefined;
    return key(`desc.rel.spouse_parent.${sp.sex}.${p.sex}`, { who: whoLabel(q) });
  },
];

function relationLabel(state: GameState, p: Person): Label | undefined {
  const core = namedPeople(state).filter((q) => q.id !== p.id);
  for (const rel of RELATIONS) {
    for (const q of core) {
      const l = rel(state, p, q);
      if (l) return l;
    }
  }
  return undefined;
}

/** 가장 높은 솜씨 (같으면 먼저 적힌 것) */
function mainSkill(p: Person): string | undefined {
  let best: string | undefined;
  let v = 0;
  for (const [s, n] of Object.entries(p.skills)) if ((n ?? 0) > v) [best, v] = [s, n ?? 0];
  return best;
}

/** 역할과 나이: 아이 / 젊은 사냥꾼 / 사냥꾼 / 늙은 채집꾼 (솜씨가 없으면 젊은이 · 어른 · 노인) */
function roleLabel(def: ChapterDefinition, state: GameState, p: Person, month: number): Label {
  const b = band(def, state, p, month);
  if (b === 'child') return key('desc.child');
  const skill = mainSkill(p);
  const young = b === 'adult' && ageYears(state, p, month) < def.balance.naming.youngUnder;
  if (!skill) return key(b === 'elder' ? 'desc.elder' : young ? 'desc.youth' : 'desc.adult');
  const role = key(`desc.role.${skill}`);
  if (b === 'elder') return key('desc.age.old', { role });
  return young ? key('desc.age.young', { role }) : role;
}

/** 이름 없는 사람의 설명 (month: 그 달의 나이로 — 자란 줄은 자라기 전 모습으로 부른다) */
export function describePerson(def: ChapterDefinition, state: GameState, p: Person, month = state.month): Label {
  return relationLabel(state, p) ?? roleLabel(def, state, p, month);
}

/** 글과 화면에서 이 사람을 부르는 말: 족장은 "족장", 핵심 인물은 이름, 나머지는 설명 */
export function personLabel(def: ChapterDefinition, state: GameState, p: Person, month = state.month): Label {
  if (p.isChief) return key('desc.chief');
  // 죽은 족장 (S2-d-4): 자리가 빈 동안은 그대로 "족장", 새 족장이 선 뒤에는 "옛 족장"
  if (p.chiefUntil !== undefined) return key(state.chiefSeat?.vacant?.prev === p.id ? 'desc.chief' : 'desc.chief.former');
  if (p.named !== undefined) return key(`person.${p.id}`);
  return describePerson(def, state, p, month);
}

/** 이름표: 핵심 인물은 "사냥꾼 로칸"(title.<id>), 나머지는 personLabel 그대로 */
export function personTitled(def: ChapterDefinition, state: GameState, p: Person): Label {
  if (p.named !== undefined && !p.isChief) return key('desc.titled', { title: key(`title.${p.id}`), name: key(`person.${p.id}`) });
  return personLabel(def, state, p);
}

/** 상황 화면 이름표의 맡은 일 (2026-12-02): 자리에 앉은 사람은 자리의 맡은 일("사냥"), 자리 곁의 핵심 인물은 맡은 일 + 관계
 *  ("사냥 · 로칸의 오른팔"). 맡은 일이 없는 사람은 undefined. 문자열은 자리 데이터(ChapterDefinition.seats)의 키 */
export function personRole(def: ChapterDefinition, state: GameState, p: Person): { role: Label; note?: Label } | undefined {
  const seat = p.advisor ? def.seats.find((s) => s.id === p.advisor!.seat) : undefined;
  if (seat) return { role: key(seat.role) };
  for (const s of def.seats) {
    const m = s.members?.find((x) => x.person === p.id);
    if (!m) continue;
    const of = m.of ? state.people[m.of] : undefined;
    return { role: key(m.role), ...(m.note ? { note: key(m.note, of ? { who: personLabel(def, state, of) } : {}) } : {}) };
  }
  return undefined;
}

/** 자리 정의 순서(어른 · 사냥 · 씨앗 · 손재주)로 정렬한 순위: 자리에 앉은 사람 먼저, 그다음 자리 곁의 핵심 인물, 나머지는 뒤.
 *  화면이 조언자를 나열할 때 쓴다 (엔진의 사람 순서 = 프리셋 줄 순서는 바꾸지 않는다: 생일 난수 · 판정 순서가 그대로) */
export function seatRank(def: ChapterDefinition, p: Person): number {
  const seated = p.advisor ? def.seats.findIndex((s) => s.id === p.advisor!.seat) : -1;
  if (seated >= 0) return seated;
  const member = def.seats.findIndex((s) => s.members?.some((m) => m.person === p.id));
  return member >= 0 ? def.seats.length + member : 2 * def.seats.length;
}

/** 설명(이름이 아닌 말)인가 — 묶거나 가를 수 있는 것 */
export function isDescription(l: LineParamValue | undefined): l is Label {
  return typeof l === 'object' && l !== null && 'key' in l && l.key !== 'desc.chief' && !l.key.startsWith('person.') && !l.key.startsWith('desc.group') && !l.key.startsWith('desc.one') && !l.key.startsWith('desc.another');
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** 한 문장에 사람이 여럿 들어갈 때: 같은 설명의 두 사람이 서로 다른 자리(슬롯)에 있으면 "사냥꾼 하나" · "또 다른 사냥꾼"으로 가른다.
 *  핵심 인물은 이름이라 가르지 않는다 */
export function distinguish(params: Record<string, LineParamValue>, slots: [param: string, personId: string][]): void {
  const seen: { desc: Label; first: string; id: string }[] = [];
  for (const [k, id] of slots) {
    const v = params[k];
    if (!isDescription(v)) continue;
    const hit = seen.find((x) => same(x.desc, v));
    if (!hit) {
      seen.push({ desc: v, first: k, id });
      continue;
    }
    if (hit.id === id) continue;
    if (params[hit.first] === hit.desc) params[hit.first] = key('desc.one', { who: hit.desc });
    params[k] = key('desc.another', { who: v });
  }
}

/** 같은 일을 겪은 같은 설명의 사람들은 한 줄로 묶는다 (죽음 · 다침 · 회복 · 자람): "젊은 사냥꾼 둘 — 숨을 거뒀다".
 *  이 단계 보고의 줄(lines)에 넣는다. 핵심 인물은 묶지 않는다 */
export function pushPeopleLine(lines: Line[], line: Line): void {
  const name = line.params?.['name'];
  if (isDescription(name)) {
    const rest = (l: Line) => JSON.stringify({ ...l.params, name: undefined });
    for (const l of lines) {
      if (l.key !== line.key || l.group !== line.group || rest(l) !== rest(line)) continue;
      const other = l.params?.['name'];
      if (same(other, name)) {
        l.params!['name'] = key('desc.group', { who: name, n: 2 });
        return;
      }
      if (typeof other === 'object' && other !== null && 'key' in other && other.key === 'desc.group' && same(other.params?.['who'], name)) {
        other.params!['n'] = Number(other.params!['n']) + 1;
        return;
      }
    }
  }
  lines.push(line);
}

/** 화면 알림을 묶을 때의 말: "젊은 사냥꾼 2명" (화면 정보라 아라비아 숫자) */
export function groupLabel(desc: Label, n: number): Label {
  return n > 1 ? key('desc.groupN', { who: desc, n }) : desc;
}
