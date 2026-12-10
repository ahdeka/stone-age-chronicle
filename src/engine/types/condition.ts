// 조건 언어 (DESIGN.md §5.1). 조건 평가에는 난수를 쓰지 않는다.

import type { AgeBand, Id, NumRange, Sex } from './common';
import type { BondLevel, NeighborStanding } from './state';

export interface PersonQuery {
  band?: AgeBand[];
  sex?: Sex;
  trait?: Id;
  skill?: { id: Id; min: number };
  /** 조언자 자리 (예: 'hunt_leader') */
  seat?: Id;
  /** 그 사람 (핵심 인물 id, 예: 칸의 열쇠 사람 fallback 'ruma') */
  id?: Id;
  isChief?: boolean;
  /** true: 부상·병이 있다 / false: 없다 */
  ailing?: boolean;
  /** 기본값 true */
  alive?: boolean;
  /** 몇 달 전에 죽었는가 (1 = 지난달). alive: false와 함께 쓴다 */
  diedMonthsAgo?: number;
}

export type Condition =
  // 물자 (마을에 있는 것만 센다)
  | ({ type: 'food'; kinds?: Id[] } & NumRange)
  | ({ type: 'foodDays' } & NumRange)
  | ({ type: 'firewood' } & NumRange)
  | ({ type: 'firewoodDays' } & NumRange)
  /** 장작이 쌓아 둘 수 있는 양(firewood.cap)의 몇 할인가 (0~1) */
  | ({ type: 'firewoodFill' } & NumRange)
  | ({ type: 'goods'; id: Id } & NumRange)
  | ({ type: 'cohesion' } & NumRange)
  | ({ type: 'hungerStage' } & NumRange)
  // 사람
  | ({ type: 'population'; band?: AgeBand } & NumRange)
  | ({ type: 'workers' } & NumRange)
  | { type: 'person'; match: PersonQuery; count?: NumRange }
  /** 몇 달 전(기본 1 = 지난달)에 죽은 사람 수 */
  | ({ type: 'deaths'; monthsAgo?: number } & NumRange)
  /** 사건에 바인딩된 인물, 또는 'leader'(방침을 이끄는 인물) */
  | { type: 'actor'; slot: string; match?: PersonQuery }
  // 시간과 날씨
  | { type: 'season'; in: Id[] }
  | { type: 'monthOfYear'; in: Id[] }
  | ({ type: 'month' } & NumRange)
  /** now: 지금 순의 날씨 / outlook: 이번 달 어느 순이든 */
  | { type: 'weather'; in: Id[]; at?: 'now' | 'outlook' }
  // 세계
  | { type: 'animal'; id: Id; state?: Id[]; at?: Id; known?: boolean }
  | ({ type: 'animalVar'; id: Id; var: string } & NumRange)
  | { type: 'place'; id: Id; discovered?: boolean; fact?: Id }
  | ({ type: 'placeStock'; id: Id; yield: Id } & NumRange)
  | { type: 'shelter'; in: Id[] }
  // 진행과 기억
  | { type: 'flag'; id: Id; present?: boolean; sinceMonths?: NumRange }
  | ({ type: 'counter'; id: Id } & NumRange)
  | { type: 'knowledge'; id: Id; has?: boolean }
  /** 시설 단계 (없으면 1 이상인가) */
  | ({ type: 'facility'; id: Id } & NumRange)
  | { type: 'clue'; id: Id; has?: boolean }
  /** 은닉물. known: 상태를 최근에 확인했는가 */
  | { type: 'cache'; at?: Id; known?: boolean; has?: boolean }
  | { type: 'policy'; id?: Id; category?: Id }
  /** 발전 칸 (DESIGN.md §B3.3). next: 그 갈래에서 지금 고를 칸인가 (진척이 가장 많은 열린 칸, 같으면 앞 칸) */
  | { type: 'tech'; id: Id; status?: ('locked' | 'open' | 'active' | 'done')[]; minProgress?: number; next?: boolean }
  /** 연구 목표 (§C3): none = 아직 없음, rest = 쉰다, cell = 칸을 목표로 (target이 있으면 그 칸) */
  | { type: 'research'; state: ('none' | 'rest' | 'cell')[]; target?: Id }
  /** 이웃 집단 (DESIGN.md §C7, S2-b): 만났는가 · 사이(standing) · 은혜(favor) · 원한(grudge).
   *  S2-e: stage = 이웃 줄기의 단계(NeighborState.stage), since = 마지막으로 오간 뒤 지난 턴 수(오간 적이 없으면 아주 큰 값) */
  | { type: 'neighbor'; id: Id; met?: boolean; standing?: NeighborStanding[]; favor?: NumRange; grudge?: NumRange; stage?: Id[]; since?: NumRange }
  /** 넘침 (S2-e, DESIGN.md §C7): 지난 계절 턴 끝 저장분이 넉넉했고 이웃 방문 쿨다운이 지났다 (GameState.neighborVisit.overflow) */
  | { type: 'overflow' }
  /** 조언자 관계 (§C6.2): 그 자리의 단계, since = 그 단계에 머문 판정 수, warnings = 경고를 무시한 횟수 (어른 자리),
   *  omens = 남은 미리 알림 수 (S2-d-2). 자리가 비었으면 거짓 */
  | { type: 'bond'; seat: Id; level?: BondLevel[]; since?: NumRange; warnings?: NumRange; omens?: NumRange }
  /** 줄기 (DESIGN.md §C6.3, S2-d): 열렸는가(open), 다음에 나올 단계(stage), 끝났는가(ended) · 어떻게 끝났나(closedBy) */
  | { type: 'arc'; id: Id; open?: boolean; stage?: Id[]; ended?: boolean; closedBy?: ('end' | 'reconcile')[] }
  /** 세 과제 (§C5.1): 켜진 점 수 */
  | ({ type: 'goal'; id: Id } & NumRange)
  /** 지금 턴 종류 (달 / 철). 두 턴에 다 나오는 전략(turn 'any')이 걸음을 가를 때 */
  | { type: 'turnKind'; in: ('month' | 'season')[] }
  // 논리
  | { type: 'all'; of: Condition[] }
  | { type: 'any'; of: Condition[] }
  | { type: 'not'; of: Condition };

export type ConditionType = Condition['type'];
