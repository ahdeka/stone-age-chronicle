// 사건 무게 (S3-C-3, docs/plan/s3-c.md §6). 사건 화면(EventView)의 모양 셋:
//   small  = 작은 일 — 가운데 한 사람(대사가 있는 첫 말하는 사람, 없으면 장면 그림), "쪽에 선다" 줄 없음, 머리 라벨 "일"
//   fork   = 갈림길 — 지금 그대로(아치 둘, pickArches), 머리 라벨 "사건"
//   crisis = 큰 위기 — 갈림길 + 화면 가장자리 붉은 그늘 · 사건 이름 경고 색 · 머리 라벨 "위기" · 짧은 등장
// UI 쪽 표다(엔진 · 콘텐츠 무변경). 장 정의의 모든 사건이 꼭 한 번 있어야 시험(eventView.test)이 통과한다 — 새 사건을 넣으면 무게를 정한다.
// 표는 2026-12-10 사용자 검토 반영(§6.2): 작은 일 16 · 갈림길 12 · 큰 위기 6. S2-e-2(docs/plan/s2-e.md §9): 갈대호수 새 사건 다섯 + 가을 사절 갈림길로 → 작은 일 16 · 갈림길 17 · 큰 위기 6. S2-e-3: 늪가 요구 · 누이(갈림길) · 약탈(큰 위기) → 작은 일 16 · 갈림길 19 · 큰 위기 7. 조건부 무게는 하지 않는다(나중에 콘텐츠 데이터로, §9-2).

import type { DecisionModel, EventPerson } from '../components/Decision';

export type EventWeight = 'small' | 'fork' | 'crisis';

export const EVENT_WEIGHT: Record<string, EventWeight> = {
  // 작은 일 16 — 살림 · 교역 · 좋은 소식 · 돌봄, 고민은 있지만 맞서는 사람이 없음
  fish_glut: 'small',
  reed_lake_trade: 'small',
  reed_lake_return: 'small',
  reed_lake_winter_visit: 'small',
  // 재회: 다시 손 내미는 것, 맞서는 사람이 약함 (S2-e-2)
  reed_lake_reunion: 'small',
  bird_eggs: 'small',
  meat_spoiling: 'small',
  drought_pools: 'small',
  snares_empty: 'small',
  wolves_at_cache: 'small',
  wolves_circle_camp: 'small',
  elder_cough: 'small',
  kern_summer_story: 'small',
  season_fireside: 'small',
  ice_breakup: 'small',
  mora_proposal: 'small',
  // 갈림길 19 — 길이 갈리고 사람들의 입장이 엇갈림
  reed_lake_first_meeting: 'fork',
  strangers_smoke: 'fork',
  empty_cave_claws: 'fork',
  wolf_den_pups: 'fork',
  herd_vs_wolves: 'fork',
  blizzard_deer: 'fork',
  first_branch: 'fork',
  trial_village_site: 'fork',
  mourning: 'fork',
  rokan_demand: 'fork',
  mora_leaving: 'fork',
  chief_succession: 'fork',
  // S2-e-2 갈대호수: 가을 사절(작은 일에서 올림, §8 Q4) · 첫 만남 · 원한 얼굴 · 혼인 제안 · 모라 데리러 가기
  reed_lake_autumn: 'fork',
  reed_lake_summer_visit: 'fork',
  reed_lake_reckoning: 'fork',
  reed_lake_marriage: 'fork',
  mora_fetch: 'fork',
  marsh_demand: 'fork',
  marsh_sister: 'fork',
  // 큰 위기 7 — 사람 목숨 · 거처 · 마지막 식량이 당장 걸림
  hungry_bear: 'crisis',
  cave_bear_last_sack: 'crisis',
  bear_wakes: 'crisis',
  bear_returns: 'crisis',
  thunder_flood: 'crisis',
  firewood_night: 'crisis',
  marsh_raid: 'crisis',
};

/** 이 결정의 무게. 남은 고기 처리는 표 밖에서 늘 작은 일, 표에 없는 사건(시험이 막음)은 갈림길 */
export function eventWeight(model: Pick<DecisionModel, 'kind' | 'eventId'>): EventWeight {
  if (model.kind === 'leftover') return 'small';
  return (model.eventId && EVENT_WEIGHT[model.eventId]) || 'fork';
}

/**
 * 작은 일의 가운데 사람 (2026-12-10 사용자): 사건 데이터의 말하는 사람(데이터 순서, 여기 있는 사람만) 중 대사가 있는 첫 사람.
 * 없으면 undefined → 장면 그림. 미는 조언자(optionBackers)는 가운데에 세우지 않는다 — 버튼 속 메달로만.
 */
export function smallCenter(people: readonly EventPerson[]): EventPerson | undefined {
  return people.find((p) => !!p.line);
}
