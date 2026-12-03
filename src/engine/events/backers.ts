// 사건 선택지를 미는 조언자 (S3-B, 읽기 전용 — 상태를 바꾸지 않는다)
//
// 화면이 "누구의 말"을 정할 때 쓴다: 선택지마다 그 선택지를 고르면 관계 셈이 +1인 자리(좋아함)와 −1인 자리(싫어함).
// 셈은 선택지를 실제로 골랐을 때 countChoice가 받는 항목과 같다 (선택지 태그 + 고를 때의 위험 단서, engine/month/month.ts).
// 자리에 여기 있는 사람이 앉아 있어야 한다 (떠난 사람 · 빈 자리는 빠짐). 자리 정의 순서 그대로.

import type { ChapterDefinition, EventDef, GameState, Id } from '../types';
import { itemScore, seatHolder } from '../people/bonds';
import { optionStatuses } from './events';

export interface OptionBacker {
  seat: Id;
  personId: Id;
  /** +1 좋아함 · −1 싫어함 */
  score: 1 | -1;
}

/** 선택지 id → 미는 / 반대하는 조언자. 보이는 선택지(optionStatuses)마다, 걸리는 자리가 없으면 빈 배열 */
export function optionBackers(def: ChapterDefinition, state: GameState, ev: EventDef, actors: Record<string, Id>): Record<Id, OptionBacker[]> {
  const out: Record<Id, OptionBacker[]> = {};
  for (const st of optionStatuses(def, state, ev, actors)) {
    const item = { ...(st.option.tags ? { tags: st.option.tags } : {}), hint: st.hint };
    const list: OptionBacker[] = [];
    for (const seat of def.seats) {
      const holder = seatHolder(state, seat.id);
      if (!holder) continue;
      const score = itemScore(seat, item);
      if (score !== 0) list.push({ seat: seat.id, personId: holder.id, score: score as 1 | -1 });
    }
    out[st.option.id] = list;
  }
  return out;
}
