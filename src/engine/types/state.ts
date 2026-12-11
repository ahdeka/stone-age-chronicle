// 게임 상태 (DESIGN.md §3.7). 전부 JSON으로 직렬화된다.

import type { Hint, Id, Label, RngState, Sex, Tier } from './common';
import type { Condition } from './condition';
import type { ModifierDef } from './effect';
import type { EventSlot, PolicySlot, SceneSpec } from './content';
import type { Command } from './command';

export interface Ailment {
  kind: Id;
  severity: 1 | 2 | 3;
  /** 절대 순 번호 (phaseNo) 이후 회복 */
  healsAt: number;
}

export interface Person {
  id: Id;
  /** 이름 있는 핵심 인물의 차례 (1부터, 세이브 v10). 없으면 이름 없는 사람 — 이름은 personLabel이 그때그때 관계 → 역할과 나이로 만든다 */
  named?: number;
  sex: Sex;
  /** 태어난 달 (게임 시작 달 = 1, 그 전은 0 이하) */
  birthMonth: number;
  alive: boolean;
  diedMonth?: number;
  cause?: Id;
  parents: Id[];
  traits: Id[];
  skills: Partial<Record<Id, number>>;
  advisor?: { seat: Id; stance: Id };
  isChief?: boolean;
  /** 족장이었다가 죽은 달 (S2-d-4, 세이브 v17). 글에서는 "옛 족장"으로 부른다 */
  chiefUntil?: number;
  ailments: Ailment[];
  /** 덜 먹은 날의 누적 (정상 배급이면 줄어든다) */
  hungerDays: number;
  /** 줄기로 마을을 떠나 있다 (DESIGN.md §C6.4, 세이브 v16). 떠나 있는 동안 먹지 않고, 일할 사람 · 인구 · 사건 대상에서 빠지며,
   *  나이를 빼고 상태(병 · 굶은 날)가 멈춘다. 돌아오면 지운다 */
  departed?: PersonDeparture;
}

/** 떠남 (S2-d-3): 언제 · 어느 줄기로 · 왜. 조언자였으면 비운 자리 (돌아오면 되찾는다) */
export interface PersonDeparture {
  /** 떠난 턴 · 달 */
  since: number;
  month: number;
  /** 떠난 때의 절대 순 번호 (돌아오면 병이 낫는 때를 그만큼 미룬다 — 병은 떠날 때 그대로) */
  phase: number;
  arc?: Id;
  reason: Id;
  /** 함께 떠난 무리의 앞사람 (그 사람이 떠날 때 따라간 사람) */
  with?: Id;
  seat?: { id: Id; stance: Id };
}

export interface FoodLot {
  kind: Id;
  kg: number;
}

export interface Stores {
  food: FoodLot[];
  firewood: number;
  goods: Record<Id, number>;
}

export interface AnimalState {
  state: Id;
  at?: Id;
  known: boolean;
  vars: Record<string, number>;
}

export interface PlaceState {
  discovered: boolean;
  stock: Record<Id, number>;
  facts: Id[];
}

export interface Cache {
  id: Id;
  place: Id;
  lots: FoodLot[];
  month: number;
  scent: number;
  /** 마지막으로 상태를 확인한 달 */
  checkedMonth: number;
}

export interface Scheduled {
  uid: Id;
  event: Id;
  from: number;
  to: number;
  when?: Condition[];
}

export interface TempModifier {
  mod: ModifierDef;
  /** 이 달까지 유효 (turns가 있으면 쓰지 않음) */
  until: number;
  source: string;
  /** 턴으로 센 기간 (from ~ to 턴, 양 끝 포함, S2-e-3b). 있으면 until 대신 이것으로 켜고 지운다 */
  turns?: { from: number; to: number };
}

export interface BoundPolicy {
  uid: Id;
  policyId: Id;
  crew: Id[];
  leaderId?: Id;
  hint: Hint;
  score: number;
  /** bindCache 방침: 이 후보가 가는 곳 */
  place?: Id;
}

/** 이번 턴 전략 하나 (식량 칸, 마을 일, 큰 일, 연구 — 연구는 엔진이 연구 목표에서 붙인다). 원정지와 짐은 전략마다 따로 들고 다닌다 */
export interface PlanEntry {
  slot: PolicySlot;
  bound: BoundPolicy;
  /** 원정지 (원정이 아니면 없음) */
  place?: Id;
  /** 원정지의 짐 (운반 전) */
  haul: FoodLot[];
}

export type LineParamValue = string | number | Label;

/** 서술 줄이 속한 무리. 화면은 같은 무리의 연속된 줄을 한 문단으로 묶는다 */
export type LineGroup = 'crew' | 'growth' | 'village' | 'event' | 'people' | 'info';

/** 사건 문장의 변수 (세이브 v18, S2-e-0): 사건을 열 때 · 고를 때의 본문 키(변형이 맞으면 변형 키)와 변수
 *  (묶인 인물 actor_* · 자리 seat_* · deaths_*). 고른 뒤 묶인 인물이 상태에서 지워져도 글을 다시 그릴 수 있게 줄에 남긴다 */
export interface EventWordsRec {
  text: string;
  params: Record<string, LineParamValue>;
}

export interface Line {
  key: string;
  params?: Record<string, LineParamValue>;
  group?: LineGroup;
  /** 사건 제목 줄(event.<id>.title)과 고른 것 줄(line.chose)에만: 그 사건의 변수 (v18. 옛 세이브의 줄에는 없다) */
  ev?: EventWordsRec;
}

export interface LedgerLine {
  /** 'food' | 'firewood' | 물자 id */
  res: Id;
  source: string;
  delta: number;
  /** 행 이름의 변수 (예: 잡은 마릿수, 먹은 사람 수). 같은 행을 합칠 때 숫자는 더한다 */
  params?: Record<string, number>;
}

/** 발전 덕분에 아낀 양 (장부의 증감이 아니다: "바위굴이라 장작 300kg을 아꼈다"). source는 'facility.x', 'knowledge.x', 'shelter.x' */
export interface SavingLine {
  res: Id;
  source: string;
  kg: number;
}

/** 사람에게 일어난 일 (진행 화면의 알림 카드) */
export interface Alert {
  /** departed · returned: 줄기로 떠남 · 돌아옴 (S2-d-3, what = 떠난 까닭). chief: 족장 자리 (S2-d-4, what = 'vacant') */
  kind: 'injury' | 'sick' | 'death' | 'healed' | 'departed' | 'returned' | 'chief';
  personId: Id;
  /** 부상·병 id, 죽음의 원인 id, 떠난 까닭 */
  what: Id;
}

export interface PhaseReport {
  slot: EventSlot | 'settlement';
  /** 계절 턴의 단계 보고만: 이 단계가 벌어진 달 (게임 달 번호). 화면 소제목 "초입 · 3월" */
  month?: number;
  weather?: Id;
  /** 이 단계가 벌어진 곳 */
  place?: Id;
  scene: SceneSpec;
  lines: Line[];
  tier?: Tier;
  /** 이 단계의 순수 증감 (애니메이션용) */
  deltas: Record<Id, number>;
  /** 이 단계의 장부 행 (출처별로 합친 것). res 'haul'은 원정지의 짐 */
  rows: LedgerLine[];
  alerts: Alert[];
  /** 정산 단계만: 발전 덕분에 아낀 양 */
  savings?: SavingLine[];
  /** 단계 시작과 끝의 마을 식량·장작 (굴러가는 숫자용) */
  from: { food: number; firewood: number };
  to?: { food: number; firewood: number };
}

/** 월초 보고: 머리글, 소식, 상황 칩, 장면, 조언 */
export interface Briefing {
  headline: Line;
  news: Line[];
  chips: { key: string; params?: Record<string, LineParamValue>; tone: 'warn' | 'normal' | 'good' }[];
  scene: SceneSpec;
}

export interface Advice {
  personId: Id;
  /** 이 조언자가 가장 높게 친 후보 (방침 uid). 없으면 일반 조언 */
  policyUid?: Id;
  line: Line;
  /** 초상 상태 (S2-d-2: 미리 알림이 남았으면 'hurt'). 데이터만 — 그림은 S3 */
  portrait?: 'hurt';
}

export type Decision =
  /** arc: 줄기 사건 단계면 그 줄기 (선택하면 단계가 넘어간다) */
  | { uid: Id; kind: 'event'; eventId: Id; slot: EventSlot; actors: Record<string, Id>; arc?: Id }
  | { uid: Id; kind: 'leftover'; kg: number };

/** 턴 종류 (DESIGN.md §B2): 1년차는 한 달 한 턴, 2년차부터 한 철 한 턴 */
export type TurnKind = 'month' | 'season';

/** 지금 턴. 달 턴은 단계 하나(그 달), 계절 턴은 단계 = 달 (초입 → 한가운데 → 끝자락) */
export interface TurnInfo {
  kind: TurnKind;
  /** 이 턴의 달 수 (달 턴 1, 계절 턴 보통 3) */
  months: number;
  /** 지금 단계 (0부터). 계절 턴에서 단계마다 한 달이 지난다 */
  stage: number;
  /** 이 턴의 첫 달 (게임 달 번호) */
  firstMonth: number;
}

export interface MonthWork {
  /** 지금 턴 (세이브 v6) */
  turn: TurnInfo;
  /** 계절 턴: 지금 단계의 전략 단계를 다 실행했는가 */
  stageSteps?: boolean;
  /** 계절 턴: 지금 단계에서 가장 나빴던 굶주림 단계 (결속 계절 환산, 달별 기록) */
  stageHunger?: number;
  /** 계절 턴: 지금 단계(달)가 시작할 때의 저장분. 한가운데 인물 사건 팝업의 머리 칩이 이 값을 쓴다 (§B2.3 중간 정산) */
  stageStart?: { foodKg: number; foodDays: number; firewood: number; firewoodDays: number };
  /** 계절 턴: 다 메고 오지 못해 두고 온 고기 kg (이 철의 결과 글 한 줄) */
  leftBehind?: number;
  /** 칸별 후보 (큰 일 → 식량 → 발전 순). 칸은 방침 정의의 slot으로 안다 */
  candidates: BoundPolicy[];
  /** 고른 전략: [식량, 발전?] 또는 [큰 일]. plan[0]이 주 전략 (장면, 연대기) */
  plan: PlanEntry[];
  /** 지금 단계를 실행하는 전략 (plan 인덱스). 마을 살림 중에는 없음 */
  active?: number;
  /** 진행 중인 순에서 다음에 실행할 전략 (plan 인덱스) */
  planIndex: number;
  /** 마지막으로 중간 사건이 열린 순 (phasesDone 값). 한 순에 사건 하나 */
  lastEventPhase?: number;
  /** 이번 턴 한가운데에서 밀린 줄기와 이긴 사건 (S2-e, sim 지표 '이웃 사건이 밀어낸 줄기'). by = 이긴 사건 id, 자리가 없었으면 '' */
  arcsPushed?: { arc: Id; by: Id }[];
  /** 이번 달 순별 날씨 */
  weather: [Id, Id, Id];
  /** 끝난 순 수 (0~3) */
  phasesDone: number;
  /** 진행 중인 전략에서 다음에 실행할 단계 번호 */
  stepIndex: number;
  /** 전략에 속하지 않은 짐 (월초 사건 등). 하순 끝에 마을로 들인다 */
  haul: FoodLot[];
  decision?: Decision;
  reports: PhaseReport[];
  ledger: LedgerLine[];
  deaths: Id[];
  tiers: Tier[];
  events: Id[];
  /** 평온한 달 판정을 깨는 일이 있었는가 (§19) */
  notable: boolean;
  chronicle?: { key: string; importance: number; params?: Record<string, LineParamValue> };
  /** 이 턴 대표 줄(chronicle) 다음에 붙일 연대기 줄 (S2-c3: 자리 잇기 줄이 앞사람의 죽음 줄보다 먼저 남지 않게) */
  chronicleAfter?: ChronicleEntry[];
  /** 후보를 만들 때 잠깐 놓는 '$place' (그 후보가 가는 곳) */
  probePlace?: Id;
  /** 발전 덕분에 아낀 양 (이달의 결과에 보인다) */
  savings: SavingLine[];
  /** 이번 달 결속 변화의 출처별 합 (시뮬레이터 집계용. 없던 세이브는 비어 있다) */
  cohesionBy?: Record<string, number>;
  /** 이번 턴 배급 단계별 순 수 [다 먹음, 감축, 굶주림] (시뮬레이터 집계용. 없던 세이브는 비어 있다) */
  rationPhases?: [number, number, number];
  /** 직전 활동의 결과 맥락 ($caught, $meat 등) */
  vars: Record<string, number>;
  /** 마을 사건 판정을 이번 달에 했는가 (계절 턴: 한가운데 인물 사건 창을 열어 보았는가) */
  villageChecked: boolean;
  /** 월초 현황 (정산표의 시작 값, 진행 화면의 "월초 기준" 지표, 이달의 결과의 증감) */
  start: MonthStart;
  brief?: Briefing;
  advice: Advice[];
  /** 이번 달에 겪은 가장 깊은 굶주림 단계 (목표 측정용) */
  maxHunger: number;
}

/** 이번 달이 시작할 때의 지표 (세이브 v5) */
export interface MonthStart {
  food: number;
  firewood: number;
  population: number;
  /** 식량 며칠치 (내림) */
  foodDays: number;
  cohesion: number;
  /** 일할 사람 = 일할 수 있는 성인(족장·노인·아이 제외, workingAdults). 세이브 v7까지는 노동 값의 합(반올림)이었다 —
   *  월초마다 새로 쓰므로 옛 세이브는 다음 턴 첫머리에 바뀐다 */
  workers: number;
  /** 병이 있는 사람 */
  sick: number;
  /** 다친 사람 */
  injured: number;
}

export interface MonthReport {
  /** 턴의 마지막 달 (달 턴이면 그 달) */
  month: number;
  monthId: Id;
  /** 턴 번호와 종류 (세이브 v6) */
  turn: number;
  kind: TurnKind;
  /** 턴의 첫 달 */
  firstMonth: number;
  /** 턴 끝 결속과 산 사람의 굶은 날(가운데 값 · 가장 큰 값, 소수 첫째 자리) (세이브 v9. 그 전 기록에는 없다) */
  cohesion?: number;
  hunger?: { p50: number; max: number };
  /** 고른 전략 id (plan 순서) */
  policyIds: Id[];
  reports: PhaseReport[];
  ledger: LedgerLine[];
  quiet: boolean;
}

export interface ChronicleEntry {
  month: number;
  monthId: Id;
  key: string;
  params?: Record<string, LineParamValue>;
}

export type Step = 'policy' | 'decision' | 'settlement' | 'ended';

/** 발전 칸 상태: 잠김 / 열림 / 진행 중 / 켜짐 (DESIGN.md §B3.3) */
export type CellStatus = 'locked' | 'open' | 'active' | 'done';

export interface TechLogEntry {
  /** work = 연구 무리(가속 포함), carry = 앞 칸에서 넘긴 몫, gift = 사람·이웃의 선물.
   *  drift(균형 규칙)·winter(저장분 버티기의 +1철)는 세이브 v7까지의 기록이다 — 더 생기지 않는다 */
  kind: 'work' | 'carry' | 'gift' | 'drift' | 'winter';
  by?: Id;
  amount: number;
  month: number;
}

export interface TechCellState {
  status: CellStatus;
  /** 일 단위 (§C3.1: 한 사람이 한 철 일한 양. 칸의 일의 양에 닿으면 켜진다). 세이브 v7까지는 철 단위였다 */
  progress: number;
  /** 사람·이웃이 채운 몫 (일 단위, 칸 일의 maxShare까지) */
  gifted: number;
  costPaid?: boolean;
  doneMonth?: number;
  log: TechLogEntry[];
}

/** 연구 (DESIGN.md §C3.4, 세이브 v8) */
export interface ResearchState {
  /** 목표 칸. 'rest' = 쉰다. 없음 = 아직 고르기 전 (전략 팝업 ⓪단계가 뜬다) */
  target?: Id | 'rest';
  /** 다음 턴 연구 일에 붙을 넘긴 몫 (일 단위) */
  carry: number;
}

/** 줄기 상태 (DESIGN.md §C6.3, 세이브 v14). 열린 줄기만 있다 (열리기 전에는 없음) */
export interface ArcState {
  /** 다음에 나올 단계 (끝났으면 마지막으로 지나간 단계) */
  stage: Id;
  /** stage가 기다리기 시작한 턴 (줄기가 열린 턴 · 앞 단계가 지나간 턴) */
  since: number;
  /** 줄기가 열린 턴 */
  opened: number;
  /** 지금 단계의 사건이 한가운데 자리를 다른 것에 내준 철 수 (balance.arcs.pushLimit를 넘으면 장면 변형으로 지나간다) */
  pushed: number;
  /** 지나간 단계: option = 고른 선택지 id · 'scene'(장면) · 'passed'(밀려서 장면 변형) */
  history: { stage: Id; option: Id; month: number; turn: number }[];
  ended?: boolean;
  /** 어떻게 끝났나: end = 마지막 단계까지 · reconcile = 되돌릴 길로 닫힘 (화해) */
  closedBy?: 'end' | 'reconcile';
}

/** 족장의 자리 (DESIGN.md §C6.4 "족장", S2-d-4) */
export interface ChiefSeat {
  /** 지금 족장이 자리에 앉은 달 (1년 규칙, 처음 족장은 1) */
  seatedSince: number;
  /** 미리 알림을 받은 턴 (조언자의 BondState.omens와 같다) */
  omens: number[];
  /** 알림이 남은 채 다 먹은 턴이 이어진 수 */
  fedStreak?: number;
  /** 족장이 죽어 자리가 비었다: 죽은 달 · 죽은 족장. 다음 턴 시작(전략 고르기 전)에 계승 사건 */
  vacant?: { month: number; prev: Id };
}

/** 조언자 관계 5단계 (DESIGN.md §C6.2): 믿음 · 따름 · 보통 · 서운함 · 등 돌림 */
export type BondLevel = 'trust' | 'follow' | 'normal' | 'hurt' | 'turned';

/** 조언자 자리의 관계 (DESIGN.md §C6.2, 세이브 v12). 자리 id로 찾는다. 자리가 비면 지운다 */
export interface BondState {
  level: BondLevel;
  /** 지금 단계에 들어선 턴 */
  since: number;
  /** 지금 단계에 머문 판정 수 (단계가 바뀐 판정은 0, 그 뒤 판정마다 +1. 조건 bond의 since) */
  stayed: number;
  /** 경고를 무시한 횟수 (어른 자리, §C6.4 · arcs.md 4-B) */
  warnings: number;
  /** 지금 사람이 이 자리에 앉은 달 (1년 규칙) */
  seatedSince: number;
  /** 이번 판정 창(1년차 석 달, 계절 턴 한 철)의 셈. 턴 정산에서 turnTally를 넣는다:
   *  1년차 달 턴은 그 달 합의 부호(+1 · 0 · −1)만, 계절 턴은 합 그대로 (S2-c2) */
  tally: number;
  /** 이번 턴의 셈: 좋아함 +1 · 싫어함 −1 · 작은 부탁 (세이브 v13) */
  turnTally: number;
  /** 이번 판정 창에 이 자리가 민 카드가 받아들여진 횟수 (오르는 사람 상한의 같은 값 가르기, S2-c2) */
  pushTaken: number;
  /** 판정 · 효과로 단계가 바뀐 턴 (관계 대사는 그 다음 턴에만, S2-c2). 자리 잇기는 바뀜이 아니다 */
  changedAt?: number;
  /** 이번 판정 창에 경고할 일이 있었는가 / 돌보기를 골랐는가 (warns 자리) */
  warnSeen?: boolean;
  cared?: boolean;
  /** 마지막으로 판정한 턴 */
  judgedAt?: number;
  /** 미리 알림을 받은 턴 (§C6.4, 세이브 v15). 서로 다른 앞선 두 턴에 알림을 받은 뒤에만 죽는다. 풀리면 하나씩 지운다 */
  omens: number[];
  /** 알림이 남은 채 다 먹은 턴(굶주림 0)이 이어진 수 (balance.bonds.omen.fedTurnsClear가 되면 알림 하나를 지운다) */
  fedStreak?: number;
  /** 자리를 이을 때 서운함으로 시작했다 (앞사람이 무시당해 죽음): 애도 의례를 고르면 보통으로 (S2-d-2) */
  mourn?: boolean;
  /** 이번 턴에 애도 의례(balance.bonds.mourn)를 골랐다 */
  mournTaken?: boolean;
}

/** 이웃과의 사이 (DESIGN.md §C7): 없음 · 교역 · 빚 · 받아들임 · 동맹 · 산하 · 복종 · 적 */
export type NeighborStanding = 'none' | 'trade' | 'debt' | 'adopted' | 'ally' | 'vassal' | 'subject' | 'enemy';

/** 이웃 집단의 상태 (DESIGN.md §C7, 세이브 v11). 장 정의의 이웃마다 하나 (createGame · 마이그레이션이 채운다) */
export interface NeighborState {
  met: boolean;
  /** 이웃 줄기의 단계 (S2-e). 처음은 'none' */
  stage: Id;
  standing: NeighborStanding;
  /** 원한: 빼앗고 내쫓은 것 */
  grudge: number;
  /** 은혜: 주고 나눈 것 (1년차 갈대호수와 오간 일) */
  favor: number;
  /** 마지막으로 오간 턴 (세이브 v19, S2-e): 효과 neighbor가 무엇이든 바꾸거나 그 이웃의 사건이 열린 턴. 없으면 오간 적 없음 */
  contact?: number;
  /** 숨은 힘을 정해 둔 값 (개발용 프리셋 · 시험). 없으면 시드에서 뽑는다 (world/neighbors.ts neighborPower) */
  power?: number;
}

/** 이웃 방문 (세이브 v19, S2-e, DESIGN.md §C7): 넘침 표시와 마지막 이웃 사건 턴 */
export interface NeighborVisit {
  /** 지난 계절 턴 끝에 넘침 판정이 맞았다 (다음 턴 하나에만 뜻이 있다) */
  overflow: boolean;
  lastTurn?: number;
}

/** 세 과제의 진척 점 (DESIGN.md §C5.1, 세이브 v11) */
export interface GoalState {
  /** 켜진 점 수 0~3 (앞에서부터: 앞 점이 모두 맞은 점까지) */
  points: number;
  /** 점마다 켜진 달 */
  at: number[];
  /** 점마다 조건이 한 번이라도 맞았는가 (한 번 맞으면 남는다: 지나간 겨울 · 나중에 바뀐 사이도 맞은 것으로 센다) */
  reached: boolean[];
  /** 과제의 길: 가장 나중에 맞은 점의 판정이 돌려준 것 (세 점이 다 켜지면 푼 길: 식량 'first_harvest' · 거처 마을 자리 · 확장 '<이웃>.<사이>') */
  path?: Id;
}

export interface GameState {
  saveVersion: number;
  chapterId: Id;
  presetId: Id;
  seed: string;
  rng: RngState;
  /** 플레이어가 정한 부족 이름. 빈 문자열이면 프리셋의 기본 이름(nameSuggestions[0])을 쓴다 */
  tribeName: string;
  /** 1부터 증가 (실제 달. 계절 턴에서도 단계마다 한 달씩 오른다) */
  month: number;
  /** 턴 번호, 1부터 (세이브 v6). 1년차는 달과 같이 오르고, 2년차부터 철마다 오른다 */
  turn: number;
  startMonthIndex: number;
  step: Step;
  campPlace: Id;
  /** units: 거처 채 수 (천막 다섯 채) */
  shelter: { kind: Id; place: Id; units: number };
  people: Record<Id, Person>;
  /** 몇 대 족장인가 (처음 1, 계승마다 +1) */
  chiefLine: number;
  /** 족장의 자리 (S2-d-4, 세이브 v17): 1년 규칙 · 미리 알림 (조언자와 같은 규칙), 비었을 때 계승 */
  chiefSeat: ChiefSeat;
  stores: Stores;
  cohesion: number;
  /** 0 정상, 1 배급 감축, 2 굶주림 */
  hungerStage: number;
  places: Record<Id, PlaceState>;
  animals: Record<Id, AnimalState>;
  knowledge: { has: Id[]; progress: Record<Id, number> };
  /** 시설 단계 (지은 것) */
  facilities: Record<Id, number>;
  /** 짓고 있는 공사: 시설 id → 지난 달 수 */
  projects: Record<Id, number>;
  /** 발전 나무의 칸 상태 (DESIGN.md §B3.3, 세이브 v6). 없는 칸은 장 정의에서 계산한다 */
  tech: Record<Id, TechCellState>;
  /** 연구 목표와 넘긴 몫 (DESIGN.md §C3, 세이브 v8) */
  research: ResearchState;
  /** 인물 이야기 줄기 (DESIGN.md §C6.3, 세이브 v14 모양). 줄기 id → 상태, 열린 줄기만 */
  arcs: Record<Id, ArcState>;
  /** 조언자 자리마다 관계 (세이브 v10, S2-c에서 채운다) */
  bonds: Record<Id, BondState>;
  /** 이웃 집단마다 상태 (세이브 v11, 장 정의의 neighbors) */
  neighbors: Record<Id, NeighborState>;
  /** 이웃 방문 (세이브 v19) */
  neighborVisit: NeighborVisit;
  /** 세 과제의 진척 점 (세이브 v11, 장 정의의 goals) */
  goals: Record<Id, GoalState>;
  clues: { id: Id; until?: number }[];
  caches: Cache[];
  scheduled: Scheduled[];
  modifiers: TempModifier[];
  flags: Record<Id, number>;
  counters: Record<Id, number>;
  /** 방침·사건 id → 다시 나올 수 있는 턴 (쿨다운은 턴 단위: 1년차는 달, 2년차부터 철) */
  cooldowns: Record<Id, number>;
  usedOnce: Id[];
  narrativeRecent: Record<Id, number>;
  work: MonthWork;
  history: MonthReport[];
  chronicle: ChronicleEntry[];
  ending?: { id: Id; kind: string; month: number };
  seq: number;
  /** 엔진에 들어간 명령 기록 (세이브 v9). 같은 시드 · 프리셋 · 부족 이름으로 새 판을 만들고 차례로 다시 넣으면 같은 상태가 된다 */
  commands: CommandLog;
}

/** complete: 판을 만든 때부터 빠짐없이 남겼는가 (v9 전 세이브를 옮긴 판은 false) */
export interface CommandLog {
  complete: boolean;
  list: Command[];
}
