// 1장 세 과제와 진척 점 (DESIGN.md §C5.1, S2-b). 판정기는 engine/goals/progress.ts의 GOAL_TESTS.
// 점은 앞에서부터 켜지고, 뒷 점 조건이 먼저 맞으면 앞 점이 켜지는 턴에 함께 켜진다. 세 과제가 모두 풀리면 신석기.

import type { EraGoalDef } from '../../../engine';

/** 부족의 확장 ② "오가는 사이" (S2-b 정의): 이웃과의 사이가 교역 · 빚 · 받아들임이거나 그보다 깊은 것.
 *  ③ "협력 관계": 동맹 · 산하 · 복종. 두 점을 실제로 일으키는 이웃 줄기는 S2-e */
const COMING_AND_GOING = 'trade,debt,adopted,ally,vassal,subject';
const COOPERATION = 'ally,vassal,subject';

export const ch1Goals: EraGoalDef[] = [
  {
    // 굶지 않는 땅: ① 씨앗 갈래 칸 둘 ② 첫 수확 ③ 첫 수확 뒤 겨울 한 철을 굶주림 없이 (배급 감축은 괜찮다)
    id: 'food_stability',
    points: [
      { test: 'branchCells', params: { branch: 'seed', min: 2 } },
      { test: 'cellDone', params: { cell: 'first_harvest' } },
      { test: 'fedWinterAfter', params: { cell: 'first_harvest' } },
    ],
  },
  {
    // 떠나지 않는 집: ① 집 갈래 칸 둘 ② 움집 ③ 마을 (마을 결정 사건이 자리를 정함, 길 = 자리)
    id: 'permanent_home',
    points: [
      { test: 'branchCells', params: { branch: 'home', min: 2 } },
      { test: 'cellDone', params: { cell: 'pit_house' } },
      { test: 'flag', params: { flag: 'village_founded', path: 'village_site' } },
    ],
  },
  {
    // 한 불가의 많은 사람: ① 이웃을 만남(1년차 갈대호수) ② 오가는 사이 ③ 한 부족과 협력
    id: 'expansion',
    points: [
      { test: 'neighborMet' },
      { test: 'neighborStanding', params: { in: COMING_AND_GOING } },
      { test: 'neighborStanding', params: { in: COOPERATION } },
    ],
  },
];
