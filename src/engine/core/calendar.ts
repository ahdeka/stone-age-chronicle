// 달력 조건 읽기 (S2-e-1b): 조건 목록의 맨 위 계절(season) · 달(monthOfYear) 조건만 본다.
// 엔진(예약 기한)과 검증기(효과 0인 수확 스탯 · 맞을 수 없는 예약)가 함께 쓴다.

import type { ChapterDefinition, Condition, GameState, Id } from '../types';
import { monthDef } from './lookup';

/** 조건 목록이 허락하는 계절 (계절 · 달 조건이 없으면 장의 모든 계절) */
export function seasonsAllowed(def: ChapterDefinition, cs: readonly Condition[] | undefined): Set<Id> {
  let out = new Set<Id>(def.seasons);
  for (const c of cs ?? []) {
    let s: Set<Id> | undefined;
    if (c.type === 'season') s = new Set(c.in);
    if (c.type === 'monthOfYear') s = new Set(def.calendar.months.filter((m) => c.in.includes(m.id)).map((m) => m.season));
    if (s) out = new Set([...out].filter((x) => s!.has(x)));
  }
  return out;
}

/** 조건 목록에 계절 · 달 조건이 있는가 */
export function hasCalendarCondition(cs: readonly Condition[] | undefined): boolean {
  return (cs ?? []).some((c) => c.type === 'season' || c.type === 'monthOfYear');
}

/** 게임 달 month가 조건 목록의 계절 · 달 조건에 맞는가 (다른 조건은 보지 않는다) */
export function monthFitsCalendar(def: ChapterDefinition, state: GameState, cs: readonly Condition[] | undefined, month: number): boolean {
  const m = monthDef(def, state, month);
  return (cs ?? []).every((c) => (c.type === 'season' ? c.in.includes(m.season) : c.type === 'monthOfYear' ? c.in.includes(m.id) : true));
}

/** 예약의 마지막 달 (S2-e §2.5 ①): 계절 · 달 조건이 있으면 from 이후 처음 맞는 달들의 마지막 달까지는 늘 들게 한다.
 *  to = max(from + window, 그 마지막 달). 장 달력에서 2년 안에 한 번도 맞지 않으면 from + window (검증기가 오류로 잡는다) */
export function scheduleEnd(def: ChapterDefinition, state: GameState, from: number, window: number, cs: readonly Condition[] | undefined): number {
  const base = from + window;
  if (!hasCalendarCondition(cs)) return base;
  const horizon = def.calendar.months.length * 2;
  for (let m = from; m < from + horizon; m++) {
    if (!monthFitsCalendar(def, state, cs, m)) continue;
    let end = m;
    while (end + 1 < from + horizon && monthFitsCalendar(def, state, cs, end + 1)) end += 1;
    return Math.max(base, end);
  }
  return base;
}
