// 효과 언어 (DESIGN.md §5.2)

import type { Amount, Id } from './common';
import type { Condition, PersonQuery } from './condition';
import type { BondLevel, NeighborStanding } from './state';

export type StatKey = string;

export interface ModifierDef {
  stat: StatKey;
  op: 'add' | 'mul';
  value: number;
  when?: Condition[];
}

/** 효과가 가리키는 사람 */
export type WhoRef =
  | 'chief'
  | 'leader'
  | { actor: string }
  | { person: Id }
  /** 원정에 나간 사람 중에서: front = 맨 앞(숙련 높은 순), weakest = 숙련 낮은 순 */
  | { crew: 'front' | 'random' | 'weakest' }
  /** 부족 전체에서 조건에 맞는 사람 */
  | { anyone: PersonQuery; pick: 'random' | 'weakest' };

/** 문장 변수 값. '$'로 시작하는 문자열은 진행 맥락에서 채운다 ($leader, $crew, $caught, $carried ...) */
export type LineParam = string | number;

export type Effect =
  /** haul: 원정지의 짐으로 들어간다 (운반 한계를 거친다) */
  | { type: 'food'; kind: Id; kg: Amount; haul?: boolean }
  /** 마을 식량을 잃는다 (모든 묶음에서 같은 비율). 이웃에게 나눠 주기 · 약탈 (S2-e-3 늪가).
   *  keepDays가 없으면 식량 전체의 share. 있으면 keepDays일치를 넘는 몫의 share, 다만 적어도 minDays일치(가진 만큼까지).
   *  잃은 kg은 문장 변수 $lost에 */
  | { type: 'foodLoss'; share: number; keepDays?: number; minDays?: number }
  /** 짐승을 잡는다. 고기는 짐으로, 부산물은 마을로. $caught, $meat를 채운다 */
  | { type: 'catch'; animal: Id; count: Amount }
  | { type: 'firewood'; kg: Amount }
  | { type: 'goods'; id: Id; delta: Amount }
  /** upTo 'normal': 오르는 몫은 평소값(balance.ration.recoverCohesion.upTo)까지만 — 다른 회복과 같은 상한 (S1-e) */
  | { type: 'cohesion'; delta: number; upTo?: 'normal' }
  | { type: 'injure'; who: WhoRef; ailment: Id; severity?: 1 | 2 | 3 }
  | { type: 'death'; who: WhoRef; cause: Id }
  | { type: 'heal'; who: WhoRef }
  | { type: 'animal'; id: Id; state?: Id; at?: Id | null; known?: boolean; vars?: Record<string, number> }
  | { type: 'place'; id: Id; discovered?: boolean; addFact?: Id; stock?: { yield: Id; delta: number } }
  /** units: 채 수 (없으면 같은 종류는 그대로, 다른 종류는 1) */
  | { type: 'shelter'; kind: Id; place?: Id; units?: number }
  | { type: 'flag'; id: Id; set: boolean }
  | { type: 'counter'; id: Id; delta: number }
  | { type: 'knowledge'; id: Id; progress?: number; grant?: boolean }
  /** 시설: level은 단계 증감, progress는 짓고 있는 공사의 달 수 증감 (실패로 공사가 늦어지면 −1) */
  | { type: 'facility'; id: Id; level?: number; progress?: number }
  | { type: 'clue'; id: Id; months?: number; remove?: boolean }
  /** 발전 칸: progress = 일손 진척, gift = 사람·이웃의 선물(칸의 maxShare까지). 둘 다 칸 일의 비율(0.5 = 절반, §C3.4).
   *  by = 가져온 사람·이웃 (DESIGN.md §B3.4) */
  | { type: 'tech'; id: Id; progress?: number; gift?: number; by?: Id }
  /** 이웃 집단 (DESIGN.md §C7, S2-b): 만남 · 사이 · 단계를 정하고, 은혜(favor) · 원한(grudge)을 더한다 */
  | { type: 'neighbor'; id: Id; met?: boolean; standing?: NeighborStanding; stage?: Id; favor?: number; grudge?: number }
  /** 조언자 관계 (§C6.2): step = 단계를 곧바로 옮김(+ 위, − 아래), tally = 이번 판정 창 셈에 더함 (작은 부탁 +1, 콘텐츠는 S4b) */
  | { type: 'bond'; seat: Id; step?: number; tally?: number; to?: BondLevel }
  /** 떠남 (§C6.4, S2-d-3): 그 사람이 마을을 떠난다 (조언자면 자리의 다음 사람이 잇는다). followers = 함께 떠나는 사람
   *  (이름 없고 족장 · 조언자가 아닌 사람 가운데 조건에 맞는 사람, 숙련 높은 순으로 count명). $departed = 떠난 사람 수.
   *  arc = 어느 줄기로 떠났나 (돌아옴의 열쇠). 없으면 줄기 장면의 효과일 때 그 줄기 */
  | { type: 'depart'; who: WhoRef; reason: Id; arc?: Id; followers?: { match: PersonQuery; count: Amount; prefer?: Id } }
  /** 돌아옴 (S2-d-3): 그 줄기(arc)로 떠난 사람 모두, 또는 그 사람(person)과 함께 떠난 사람. 비운 자리는 되찾는다 (관계 보통) */
  | { type: 'return'; arc?: Id; person?: Id }
  /** 미리 알림 (§C6.4, S2-d-2): 그 자리에 앉은 사람에게 알림 하나 (같은 턴 두 번은 하나), 결과 줄 line.omen.<자리>.<1|2>
   *  (quiet: 줄 없이 — 줄기 장면이 같은 일을 이미 말할 때) */
  | { type: 'omen'; seat: Id; quiet?: boolean }
  /** 족장을 세운다 (S2-d-4 계승): 그 사람이 족장이 된다 (빈 자리일 때만) */
  | { type: 'chief'; who: WhoRef }
  /** 연구 목표를 정한다 (4월 첫 갈래 사건 등, §C3.3) */
  | { type: 'research'; target: Id | 'rest' }
  /** 은닉물: recover = 남은 것을 짐으로 꺼낸다 / check = 상태만 확인한다 */
  | { type: 'cache'; at: Id; action: 'recover' | 'check' }
  /** 저장: 마을의 날것(from)을 오래 가는 것(to)으로 바꾼다. 먹을 수 있는 양 기준 yield 비율. $preserved를 채운다 */
  | { type: 'preserve'; from: Id[]; to: Id; maxKg: Amount; yield: number }
  /** 기억: 몇 달 뒤 월초 사건으로 돌아온다. window 동안 조건이 맞는 첫 달에 발생 */
  | { type: 'schedule'; event: Id; after: number; window?: number; when?: Condition[] }
  /** months: 지금 달부터 그 달 수 동안. turns: 다음 턴부터 그 턴 수 동안 (계절 턴은 길이가 고르지 않아 "계절 턴 N번"은 turns로, S2-e-3b). 둘 중 하나 */
  | { type: 'modifier'; mod: ModifierDef; months?: number; turns?: number }
  | { type: 'random'; outcomes: { weight: number; effects: Effect[] }[] }
  | { type: 'if'; when: Condition[]; then: Effect[]; else?: Effect[] }
  /** 서술 한 줄 */
  | { type: 'line'; key: string; params?: Record<string, LineParam> }
  | { type: 'narrative'; id: Id }
  | { type: 'chronicle'; key: string; importance: number; params?: Record<string, LineParam> };

export type EffectType = Effect['type'];
