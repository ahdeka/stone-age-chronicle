// 장 정의 (DESIGN.md §3.6). 엔진은 특정 장에 의존하지 않고 이 데이터만 읽는다.

import type { AgeBand, Amount, Hint, Id, Sex, Tier } from './common';
import type { Condition, PersonQuery } from './condition';
import type { Effect, ModifierDef } from './effect';
import type { EventDef, Narrative, PolicyTemplate, SceneSpec } from './content';
import type { AnimalState, ArcState, BondState, NeighborState, TurnKind } from './state';

/** 부패를 결정하는 온도 구간 */
export type TempClass = 'frozen' | 'cold' | 'mild' | 'warm';

export interface MonthDef {
  id: Id;
  season: Id;
  /** 화면에 쓰는 달 숫자 (녹는달 = 3). 달 이름은 이야기 문장에서만 쓴다 */
  number: number;
  temp: TempClass;
  /** 천막 기준 하루 장작 소모 kg */
  firewoodPerDay: number;
  /** 한 사람이 하루에 모으는 장작 kg */
  woodPerWorkerDay: number;
  /** 날씨 가중치 (순마다 하나씩 뽑는다) */
  weather: Record<Id, number>;
  mods?: ModifierDef[];
}

export interface AgeBandDef {
  id: AgeBand;
  /** 이 나이부터 (아이는 0) */
  fromAge: number;
  foodPerMonth: number;
  labor: number;
  /** 굶주림·추위에 약한가 */
  vulnerable: boolean;
}

export interface FoodKindDef {
  id: Id;
  /** 순당 부패 비율 */
  spoil: Record<TempClass, number>;
  /** 같은 양을 나를 때의 무게 계수 (말린 고기 0.5) */
  carryFactor: number;
}

export interface ShelterDef {
  id: Id;
  firewoodMul: number;
  mods?: ModifierDef[];
  scene: Id;
}

export interface YieldDef {
  id: Id;
  foodKind: Id;
}

export interface PlaceDef {
  id: Id;
  kind: Id;
  travelDays: number;
  scene: Id;
  /** 계절별, 순당 한 사람의 기대 수확 kg */
  yields: Record<Id, Partial<Record<Id, number>>>;
  /** 재고 상한. 재고 비율만큼 수확이 준다 (고갈) */
  stockMax: Partial<Record<Id, number>>;
  /** 한 달에 상한의 몇 비율이 회복되는가 */
  recoverPerMonth: number;
}

export interface AnimalDef {
  id: Id;
  states: Id[];
  /** 달마다 일어날 수 있는 상태 전이 */
  schedule: { month: Id; to: Id; chance: number; at?: Id | null }[];
  meatKg: number;
  foodKind: Id;
  /** 한 마리당 부산물 (가죽 등) */
  goods?: Record<Id, number>;
}

export interface WeatherDef {
  id: Id;
  mods: ModifierDef[];
  overlay?: Id;
}

/** 땅 정보 한 칸의 선 아이콘 (화면이 id를 SVG로 그린다, 2026-11-24 3차 피드백) */
export type LandIcon = 'terrain' | 'climate' | 'rain' | 'river' | 'soil' | 'danger';

/** 땅 정보 한 칸: 아이콘, 이름, 값. warn이면 경고색 칸 */
export interface LandFact {
  icon: LandIcon;
  label: string;
  value: string;
  tone?: 'warn';
}

export interface AilmentDef {
  id: Id;
  /** 다침인가 병인가 (알림 카드의 모양) */
  type: 'injury' | 'sickness';
  /** 회복까지 걸리는 순 수 [최소, 최대] */
  phases: readonly [number, number];
  noLabor: boolean;
  /** 순마다 죽을 확률 (중증도 3일 때 ×2, 굶주리면 ×balance 배율) */
  deathChance: number;
}

export interface TraitDef {
  id: Id;
  mods?: ModifierDef[];
}

export interface KnowledgeDef {
  id: Id;
  need: number;
  mods: ModifierDef[];
  /** 이 지식을 얻는 순간의 효과 (예: 1년차 겨울 준비를 마치면 그 칸에 절반을 선물, §B3.6) */
  grantEffects?: Effect[];
}

/** 시설: 지은 것 (지식은 아는 것). 단계가 있고, 단계가 1 이상이면 모디파이어가 걸린다.
 *  단계별 차이는 모디파이어의 when에 { type: 'facility', id, min }을 둔다 */
export interface FacilityDef {
  id: Id;
  max: number;
  mods: ModifierDef[];
  /** 순마다 저절로 하는 일 (예: 건조대가 날것을 말린다). 마을 살림 전에 적용 */
  perPhase?: Effect[];
}

/** 발전 칸의 앞 칸 조건 (DESIGN.md §B3.3) */
export type TechRequire =
  /** 앞 칸이 모두 켜져야 (빈 목록 = 갈래 첫 칸, 처음부터 열림) */
  | { all: Id[] }
  /** 하나라도 켜졌거나 조건 (굴 다지기: 천막 보수 또는 바위굴) */
  | { any: Id[]; or?: Condition[] }
  /** 갈래 끝: 같은 갈래 앞 칸 min개 이상 (§B3.5 안 A). 선물을 받아도 이 조건 전에는 열리지 않는다 */
  | { branchDone: Id; min: number };

/** 칸이 여는 새 행동 (1개 이상 필수, 숫자 보정만 있는 칸은 금지 — §B1) */
export type TechUnlock = { kind: 'policy'; id: Id } | { kind: 'event'; id: Id } | { kind: 'option'; event: Id; option: Id };

export interface TechCellDef {
  id: Id;
  /** 시험용 칸: S4a에서 본편으로 바꾼다 (검증기 정보 목록). 값은 무엇의 시험인지 한 줄 */
  trial?: string;
  branch: Id;
  /** 나무 화면의 자리 (1부터). 갈래 끝은 그 갈래의 가장 큰 order */
  order: number;
  requires: TechRequire;
  /** 걸리는 철 수 (나무 화면의 눈금. 기본 일의 양 = adults × seasons) */
  seasons: number;
  /** 일의 양 (§C3.1, 단위 "일" = 한 사람이 한 철 일한 양). 없으면 crew.adults × seasons */
  work?: number;
  /** 칸 인원(일의 양 계산)과 연구를 이끄는 열쇠 사람. 열쇠 사람이 없으면 fallback, 그것도 없으면 진척하지 않는다 */
  crew: { adults: number; person?: PersonQuery; fallback?: PersonQuery };
  /** 처음 시작하는 턴에 한 번 */
  cost?: { goods?: Record<Id, number>; firewoodKg?: number; foodKg?: number };
  /** 시작할 수 있는 철 (없으면 언제나) */
  startSeasons?: Id[];
  /** 연구 후보 조건 (S2-c3): 맞을 때만 연구 목표 · 길이 될 수 있다. 효과가 사는 곳 같은 조건에서만 작동하는 칸(굴 다지기 = 바위굴)에 쓴다.
   *  목표인 채 조건이 깨지면 턴 시작에 목표가 풀리고 진척은 남는다. 같은 자리(갈래 × order)의 쌍둥이 칸은 조건이 서로 갈마든다.
   *  켜진 칸에는 보지 않는다 */
  when?: Condition[];
  unlocks: TechUnlock[];
  /** 사람·이웃이 채울 수 있는 몫 상한 (칸의 비율, 기본 balance.tech.giftMaxShare) */
  gift?: { maxShare: number };
  /** 켜지면 주는 지식·시설 (기존 모디파이어와 "덕분에" 줄을 그대로 쓴다, §B3.3) */
  grants?: { knowledge?: Id[]; facility?: Id[] };
  /** 켜진 뒤 걸리는 덧붙는 보정 (새 행동에 덧붙을 때만, §B1) */
  mods?: ModifierDef[];
  scene: SceneSpec;
}

/** 나무 화면에만 보이는 "준비 중" 칸 (R2-b-2): 엔진 효과가 아직 없어 늘 잠겨 있다. 이름 `tech.<id>`, 여는 것의 글만 있다.
 *  본편 칸(R4)이 들어오면 cells로 옮기고 여기서 지운다. 엔진·시뮬레이터·검증기의 칸 규칙은 이것을 보지 않는다 */
export interface PlannedCellDef {
  id: Id;
  branch: Id;
  order: number;
  /** 걸릴 철 수 (§B3.2 초안, 진척 막대의 눈금) */
  seasons: number;
  /** 갈래 끝인가 (두 겹 테두리) */
  end?: boolean;
  /** 켜지면 여는 것: 종류와 이름 문자열 키 */
  opens: { kind: 'food' | 'major' | 'event' | 'option'; name: string }[];
}

export interface TechTreeDef {
  /** 갈래 id (화면 순서) */
  branches: Id[];
  cells: TechCellDef[];
  /** 나무 화면의 "준비 중" 칸 (R4에서 cells로) */
  planned?: PlannedCellDef[];
}

export interface ClueDef {
  id: Id;
  mods?: ModifierDef[];
  /** 밝혀 주는 숨은 변수 id */
  reveals?: Id[];
}

export interface EndingDef {
  id: Id;
  kind: 'defeat' | 'survival' | 'victory';
  priority: number;
  check: Condition[];
}

export interface PresetPerson {
  id: Id;
  sex: Sex;
  age: number;
  traits?: Id[];
  skills?: Partial<Record<Id, number>>;
  parents?: Id[];
  advisor?: { seat: Id; stance: Id };
  isChief?: boolean;
  /** 이름 있는 핵심 인물의 차례 (1부터, 2026-12-02 이름 체계). 없으면 이름 없는 사람 — 글과 화면에서 관계 · 역할 · 나이로 부른다 */
  named?: number;
  /** 시작할 때 앓고 있는 병·부상 (phases: 회복까지 남은 순 — 시작 달 첫 순부터 센다) */
  ailing?: { kind: Id; severity?: 1 | 2 | 3; phases: number };
}

/** 시작 프리셋의 화면용 글 (모두 문자열 키) — 인트로, 땅 정보, 연대기 첫 문장 */
export interface PresetPresentation {
  chapterLabel: string;
  introLines: string[];
  meta: string;
  tagline: string;
  land: { title: string; subtitle: string; intro: string; facts: LandFact[] };
  chronicleOpening: string;
  /** 시작 화면의 추천 부족 이름 (문자열 키). 첫 번째가 기본 이름이다 */
  nameSuggestions: string[];
}

export interface StartPreset {
  id: Id;
  presentation: PresetPresentation;
  shelterUnits: number;
  /** 시작 달의 인덱스 (calendar.months) */
  startMonthIndex: number;
  /** true면 시작 화면에 보이지 않는다 (시험 플레이 재현 테스트용 프리셋) */
  hidden?: boolean;
  campPlace: Id;
  shelter: Id;
  people: PresetPerson[];
  food: { kind: Id; kg: number }[];
  firewood: number;
  goods: Record<Id, number>;
  cohesion: number;
  discovered: Id[];
  animals: Record<Id, AnimalState>;
  knowledge: Id[];
  /** 이미 지난 달 수 (개발용 프리셋). 12면 1년차를 지난 것으로 보고 2년차 첫 달에서 시작한다.
   *  나이(people.age)는 시작 달 기준이고, 달 번호·년차·턴 종류는 이 값만큼 지난 것으로 센다. 기본 0 */
  elapsedMonths?: number;
  /** 시작할 때 지어져 있는 시설 */
  facilities?: Record<Id, number>;
  /** 시작할 때 켜져 있는 칸. workedMonths는 부족이 그 칸에서 일한 달(나무 판의 기록 줄, 1 이상 elapsedMonths 이하) */
  techDone?: { id: Id; workedMonths: number[] }[];
  /** 시작할 때의 연구 (개발용 프리셋 year1_feb, S1-c): 목표 칸과, 켜지지 않은 칸의 진척(칸 일의 비율, 선물 포함 합)과 부족이 일한 달 */
  research?: { target?: Id | 'rest'; progress?: { id: Id; share: number; workedMonths: number[] }[] };
  /** 이웃 상태 (개발용 프리셋: 1년차 갈대호수를 만난 판 등) */
  neighbors?: Record<Id, Partial<NeighborState>>;
  /** 줄기 개발용 프리셋 (S2-d-3): 자리마다 관계, 열린 줄기, 턴 셈, 깃발. 턴 번호는 첫 턴 = 1 기준
   *  (since 0 = 첫 턴에 때가 됨, since 1 = 다음 턴에 때가 됨). 알림 턴(omens)도 같다 (0 = 첫 턴 전에 받음) */
  bonds?: Record<Id, Partial<BondState>>;
  arcs?: Record<Id, ArcState>;
  counters?: Record<Id, number>;
  flags?: Id[];
  /** 족장 계승 개발용 프리셋 (S2-d-4 마무리): 족장이 시작 직전에 죽어 자리가 빈 채로 시작한다 → 첫 턴 시작에 계승 사건 */
  chiefVacant?: boolean;
}

/** 월초 보고 규칙 (DESIGN.md §4.1). 조건은 위에서부터, 처음 맞는 것 */
export interface BriefingRules {
  headlines: { when: Condition[]; key: string }[];
  /** 소식: 조건이 맞는 것 중 우선순위 높은 순으로 maxNews개. chip이 있으면 결정 팝업의 상황 칩으로도 쓴다 */
  news: { when: Condition[]; key: string; priority: number; chip?: string; tone?: 'warn' | 'normal' | 'good' }[];
  /** 소식과 별개인 상황 칩 */
  chips: { when: Condition[]; key: string; tone: 'warn' | 'normal' | 'good' }[];
  scenes: { when: Condition[]; scene: SceneSpec }[];
}

/** 조언자의 입장: 방침 분야와 위험 단서를 얼마나 좋아하는가 */
export interface StanceDef {
  id: Id;
  categories: Record<Id, number>;
  hints: Partial<Record<Hint, number>>;
}

/** 조언 대사. 자리(seat)나 입장(stance), 방침이나 분야로 고른다. 더 구체적인 것이 먼저 */
export interface AdvisorLine {
  seat?: Id;
  stance?: Id;
  policy?: Id;
  category?: Id;
  when?: Condition[];
  text: string;
}

/** 과제의 점 하나 (DESIGN.md §C5.1): 판정기 id(engine/goals/progress.ts의 GOAL_TESTS)와 그 변수 */
export interface GoalPointDef {
  test: Id;
  params?: Record<string, string | number>;
}

/** 세 과제 중 하나: 점 셋. 점은 앞에서부터 켜진다 (뒷 점 조건이 먼저 맞으면 앞 점이 켜질 때 함께) */
export interface EraGoalDef {
  id: Id;
  points: [GoalPointDef, GoalPointDef, GoalPointDef];
}

/** 이웃 집단 (DESIGN.md §C7). 이름 `neighbor.<id>`. place: 사는 곳 */
export interface NeighborDef {
  id: Id;
  place?: Id;
  /** 아직 줄기가 없는 이웃: 넣을 단계 (검증기의 '다시 찾아오는 사건' 검사를 정보로만, S2-e: 너울 일행 = S4b) */
  later?: string;
}

/** 줄기의 종류 (DESIGN.md §C6.3): 우선순위가 종류에서 나온다 (balance.arcs.rank). warning = 죽음이 걸린 단계 · 경고 세기 */
export type ArcKind = 'warning' | 'turned' | 'neighbor' | 'trust' | 'favor';

/** 줄기의 단계 (DESIGN.md §C6.3, S2-d). event = 한가운데 사건(선택), scene = 진행 서술 속 장면(선택 없음, 한가운데 자리를 차지하지 않음) */
export interface ArcStageDef {
  id: Id;
  type: 'event' | 'scene';
  /** event 단계의 사건 (scope 'arc'). 주인공은 사건의 actor 'hero'로 묶인다 */
  event?: Id;
  /** scene 단계의 문장 키 ({name} = 주인공, people의 슬롯 이름) */
  text?: string;
  /** 장면 문장에 넣을 사람: 변수 이름 → 사람 id. 그 사람이 살아 있어야 단계가 나온다 */
  people?: Record<string, Id>;
  /** 단계가 나올 추가 조건 */
  when?: Condition[];
  /** 장면이 나오는 때: 'start' = 그 턴 첫 진행 단계의 서술 속 (기본), 'turnEnd' = 그 턴 정산 (관계 판정 전, 정산 화면 사람 줄) */
  at?: 'start' | 'turnEnd';
  /** 앞 단계(줄기가 열린 턴) 뒤 기다리는 턴 수. 없으면 balance.arcs.defaultWait */
  wait?: number;
  /** 단계가 지나가면 세우는 깃발 (뒤 단계 · 다른 줄기의 조건) */
  flags?: Id[];
  /** 장면 단계의 효과 (사건 단계는 선택지 효과) */
  effects?: Effect[];
  /** 연대기 후보 (그 턴에 더 큰 일이 없으면 남는다) */
  chronicle?: string;
  /** 다음 단계. 없으면 배열의 다음, 마지막이면 끝. 사건 단계는 선택지의 arcNext가 먼저다 */
  next?: Id | 'end';
  /** 사건 단계가 balance.arcs.pushLimit 철 넘게 밀리면 이 장면으로 짧게 지나간다 (필수) */
  passed?: { text: string; effects?: Effect[]; flags?: Id[]; next?: Id | 'end' };
}

/** 여러 턴 줄기 (DESIGN.md §C6.3 · arcs.md, S2-d). 열리면 단계가 차례로 나오고, close 조건이 맞으면 화해 장면으로 닫힌다 */
export interface StoryArcDef {
  id: Id;
  /** 시험용 콘텐츠: S4b에서 다듬는다 (검증기 정보 목록) */
  trial?: string;
  kind: ArcKind;
  /** 주인공의 자리 (자리를 이은 사람이 줄기를 잇는다). 자리가 비면 줄기가 멈춘다 */
  seat?: Id;
  /** 이 사람이 자리에 앉아 있을 때만 이어진다 (자리를 이은 사람이 잇지 않는 줄기: 케른의 마지막 겨울). 없으면 자리의 누구든 */
  holder?: Id;
  /** 줄기가 열리는 조건 (턴 정산에서, 관계 판정 뒤) */
  opens: Condition[];
  /** 되돌릴 길 (arcs.md §0.4): 맞으면 화해 장면으로 닫힌다. 등 돌림 줄기는 필수 (검증기) */
  close?: { when: Condition[]; text: string; effects?: Effect[] };
  stages: ArcStageDef[];
}

/** 자리에 앉지 않은 핵심 인물의 이름표 (2026-12-02): 맡은 일(role) 한 단어 + 관계(note, {who} = of의 이름) */
export interface SeatMemberDef {
  person: Id;
  role: string;
  note?: string;
  of?: Id;
}

/** 조언자 자리 (DESIGN.md §C6.1). 배열 순서가 화면 순서다 (어른 · 사냥 · 씨앗 · 손재주).
 *  role: 이름표 아래 맡은 일 한 단어 (문자열 키). first: 처음 앉는 사람. members: 이 자리 곁의 핵심 인물 (다음 사람 등) */
export interface SeatDef {
  id: Id;
  role: string;
  first: Id;
  members?: SeatMemberDef[];
  /** 자리가 비면 잇는 사람 (앞에서부터, 살아 있는 첫 사람. DESIGN.md §C6.4) */
  next?: Id[];
  /** 좋아함 · 싫어함 (DESIGN.md §C6.2): 고른 것이 걸리면 그 판정 창의 관계 셈 +1 / −1 */
  likes?: BondRef[];
  dislikes?: BondRef[];
  /** 경고를 세는 자리 (어른 자리, §C6.4 · S2-c): 장작 부족 · 아프거나 다친 사람 · 위험한 카드를 고름 → 한 판정 창 최대 +1, 돌보기로 하나 지움 */
  warns?: boolean;
  /** 제자 (§C6.4, S2-d-2): 깃발(앞사람의 믿음 줄기 ①)이 서 있고 그 사람이 자리를 이으면 첫 관계가 따름 */
  disciple?: { person: Id; flag: Id };
}

/** 좋아함 · 싫어함이 가리키는 것 (DESIGN.md §C6.2). policy: 전략 id · category: 전략 범주 · branch: 연구 목표의 갈래 ·
 *  research 'rest': 연구를 쉰다 · tag: 전략 · 사건 선택지의 태그(장 정의 bondTags) · hint: 고를 때의 위험 단서 */
export type BondRef = { policy: Id } | { category: Id } | { branch: Id } | { research: 'rest' } | { tag: Id } | { hint: Hint };

/** 장의 결과 (DESIGN.md §C5.3): 다음 장의 시작 재료. 지금은 기록만 (2장 이후에 읽는다) */
export interface ChapterResult {
  chapterId: Id;
  ending: { id: Id; kind: EndingDef['kind']; month: number } | null;
  tribeName: string;
  month: number;
  population: number;
  /** 과제마다 켜진 점 수와 푼 길 (식량 'first_harvest' / 거처 마을 자리 'field' · 'river' · 'cave' / 확장 '<이웃>.<사이>') */
  goals: Record<Id, { points: number; path?: Id }>;
  /** 끝까지 남은 조언자: 자리 → 사람 (처음 사람인가) */
  advisors: { seat: Id; person: Id; first: boolean }[];
  /** 떠난 사람 (S2-d에서 채운다) */
  departed: Id[];
  /** 이웃 장부 (powerSeeds): 만남 · 사이 · 은혜 · 원한 */
  neighbors: Record<Id, { met: boolean; standing: Id; favor: number; grudge: number }>;
  knowledge: Id[];
  cellsDone: Id[];
  shelter: Id;
}

export interface ChapterBalance {
  monthLimit: number;
  /** 이름 없는 사람의 설명 (2026-12-02 이름 체계): 어른 중 이 나이 아래는 "젊은" */
  naming: { youngUnder: number };
  /** 턴 (DESIGN.md §B2): 이 년차부터 한 철 한 턴. 철 턴의 달 수는 같은 철이 이어지는 달 수(최대 maxSeasonMonths) */
  turn: {
    seasonFromYear: number;
    maxSeasonMonths: number;
    /** 계절 턴 하나에 열리는 결정 사건 수 (한가운데 인물 사건이 중심, §B5.1) */
    eventsPerSeason: number;
  };
  /** 발전 나무 (DESIGN.md §B3, §C3) */
  tech: {
    /** 한 철의 달 수: 연구 일 = 무리 × 이번 턴의 달 수 / monthsPerSeason (1년차 한 달 = 무리 × 1/3) */
    monthsPerSeason: number;
    /** 사람·이웃의 선물 상한 (칸 일의 비율) */
    giftMaxShare: number;
    /** 칸이 켜진 턴의 결속 (작은 잔치, §B6.4) */
    doneCohesion: number;
  };
  /** 연구 (DESIGN.md §C3) */
  research: {
    /** 연구 무리 기본 인원 (턴 종류별: 1년차 1명, 계절 턴 3명) */
    crew: Record<TurnKind, number>;
    /** 칸이 켜지고 남은 일 중 다음 턴으로 넘기는 비율 */
    carryShare: number;
    /** 가속 "저장분으로 버틴다"가 더하는 사람 수 (§B4.5의 +1철을 일로 바꾼 값) */
    winterStoresBoost: number;
    /** 연구 목표를 정할 수 있는 첫 게임 달 (1년차 3월 = 1은 살아남기, §C2.2). 그 전 달 턴에는 명령 setResearch를 받지 않는다 */
    opensMonth: number;
  };
  /** 마을 일 (DESIGN.md §C4) */
  village: {
    /** 1년차(달 턴) "겨울 준비" 마을 일(prep: 'winter')의 점수 가산: 이 철(9~2월 = 가을·겨울)에 add */
    prepBonus: { seasons: Id[]; add: number };
    /** "아무것도 하지 않음": 마을 살림 수확 +10% */
    idleMods: ModifierDef[];
  };
  daysPerPhase: number;
  /** 기본 스탯. 모디파이어가 여기에 얹힌다 */
  stats: Record<string, number>;
  ration: {
    /** 감축 배급 비율. 이만큼도 못 먹으면 남은 식량을 다 먹는다 (DESIGN.md §10.5) */
    reduced: number;
    /** 먹은 비율이 이보다 낮으면(거의 먹을 것이 없음) 곧바로 굶주림(2단계) */
    starveRatio: number;
    /** 감축 배급 아래로 모자란 순이 이만큼 이어지면 굶주림(2단계). 그 전에는 감축(1단계)으로 버틴다 */
    starveAfterPhases: number;
    /** 다 먹은 순마다 결속이 회복된다 (upTo까지만) */
    recoverCohesion: { perPhase: number; upTo: number };
    /** 정상 배급 한 순마다 hungerDays가 줄어드는 양 */
    recoverPerPhase: number;
    /** 계절 턴에 고른 배급(먹을 것이 있는데 cap만큼 먹은 순): 굶은 날을 쌓지 않고 이만큼 준다 (S1-b, §C4.1: 대가는 결속과 병 확률) */
    chosenRecoverPerPhase: number;
    /** 이만큼 굶은 날이 쌓이면 쓰러짐 판정 (약한 사람 / 나머지). 다 먹은 순에는 판정하지 않는다 (S1-d B2) */
    collapseDays: { vulnerable: number; others: number };
    /** 굶은 날 상한 (S1-d B2: 오래 굶은 뒤 다 먹어도 몇 철 동안 문턱 위에 남아 연쇄로 쓰러지던 것) */
    hungerCapDays: number;
    /** 쓰러짐 확률 = collapseChance × (1 + 넘긴 날 / collapseSlopeDays), 최대 collapseMax (순당) */
    collapseChance: number;
    collapseSlopeDays: number;
    collapseMax: number;
    /** 굶주림 단계별 노동 효율 */
    efficiency: [number, number, number];
    /** 굶주림 단계별 순당 결속 변화 (달 턴) */
    cohesionPerPhase: [number, number, number];
    /** 계절 턴의 결속 (DESIGN.md §B6.4 안 A): 단계(달)마다 한 번, 그 단계 세 순 중 가장 나쁜 배급 상태로.
     *  perStage = 배급 단계별 변화(0 자리는 쓰지 않는다), recover = 다 먹은 단계의 회복 (recoverCohesion.upTo까지) */
    stageCohesion: { perStage: [number, number, number]; recover: number };
    /** 굶주림 2단계에서 약한 사람이 순마다 병에 걸릴 확률과 병 id */
    sicknessChance: number;
    sickness: Id;
    /** 굶주림 중 병의 사망 확률 배율 */
    sickDeathMul: number;
  };
  cold: {
    sickChance: number;
    sickness: Id;
    deathChance: number;
    cohesion: number;
  };
  chores: {
    /** 장작이 이 순 수 소모분보다 적으면 마을 일손을 장작에 더 쓴다 */
    firewoodTargetPhases: number;
    firewoodShareLow: number;
    firewoodShareNormal: number;
    /** 겨울나기 장작 몫(winterFirewoodLeft)에 세는 계절: 이 계절 달의 소모를 다음 겨울 끝까지 센다 (S1-e: 가을 + 겨울) */
    firewoodStockSeasons: Id[];
  };
  carry: {
    /** 한 사람이 나르는 양은 스탯 'carry.perPerson' (끌개 지식 등이 올린다) */
    /** 이 일수 이하로 가까우면 여러 번 왕복한다 */
    multiTripMaxDays: number;
    maxTrips: number;
    /** 이보다 적게 남으면 처리 결정을 묻지 않고 버린다 */
    askLeftoverKg: number;
    /** 현장 건조: 고기를 말린 고기로 바꾸는 비율 (먹을 수 있는 양 기준) */
    dryYield: number;
    dryKind: Id;
    dryKnowledge: Id;
    abandonCohesion: number;
    /** 짐꾼 부르기: 원정지가 이 일수 이하로 가까우면 마을에서 사람을 불러 나른다 */
    portersMaxDays: number;
    /** 짐꾼 수 (마을 일손에서), 한 사람이 나르는 양은 carry.perPerson × 왕복 수 */
    porters: number;
    porterTrips: number;
    /** 짐꾼이 빠진 동안 마을 일 배율 (이번 달) */
    porterVillageMul: number;
  };
  cache: {
    /** 은닉물의 부패 배율, 냄새 증가, 짐승 습격 */
    spoilMul: number;
    scentPerMonth: number;
    raidAnimal: Id;
    raidChancePerScent: number;
    raidLoss: Amount;
    /** 확인하지 않은 지 이 달 수가 지나면 상태를 모른다 */
    staleAfterMonths: number;
  };
  tier: {
    spread: number;
    /** v가 이 값 이상이면 그 등급 (disaster는 나머지) */
    thresholds: Record<Exclude<Tier, 'disaster'>, number>;
  };
  hint: { sure: number; fair: number };
  policy: {
    /** 식량 칸 후보 수 (버티기 포함). 식량이 urgentFoodDays일치 아래면 urgentFoodSlots */
    foodSlots: number;
    urgentFoodSlots: number;
    /** 마을 일 후보 수 ("아무것도 하지 않음"은 따로 늘 든다, §C4.1 카드 최대 5장). 급할 때 urgentVillageSlots */
    villageSlots: number;
    urgentVillageSlots: number;
    urgentFoodDays: number;
    /** 한 칸 안에서 같은 분야 최대 개수 */
    maxPerCategory: number;
    jitter: number;
    maxCacheTargets: number;
    /** 짓다 만 공사의 점수 가산 (이어 가기 쉽게) */
    projectBonus: number;
  };
  /** maxPerPhase: 한 순에 열리는 중간 사건 수 (두 칸이 모두 사건 창을 가져도) */
  events: { villageChancePerMonth: number; maxPerMonth: number; maxPerPhase: number };
  cohesion: {
    max: number;
    deathCost: number;
    lowThreshold: number;
    /** 결속이 lowThreshold 아래로 턴을 넘길 때 분열 계수기(counter low_cohesion_months)에 더하는 값.
     *  달 턴 1, 계절 턴 1.5 → 분열 결말(계수기 3)은 "석 달" 또는 "철 둘"이 이어질 때 (§B6.4) */
    lowWeight: Record<TurnKind, number>;
  };
  /** 관계 (DESIGN.md §C6.2 · §C6.4, S2-c) */
  bonds: {
    /** 판정: 그 창 셈의 합 ≥ 문턱이면 한 단계 위, ≤ −문턱이면 한 단계 아래 (한 번에 최대 한 단계) */
    stepThreshold: number;
    /** 한 판정에 오르는 사람 상한 (S2-c2). 문턱을 넘은 사람이 더 많으면 창 셈이 큰 순, 같으면 미는 카드가 받아들여진 횟수 순,
     *  그래도 같아 상한에 걸치면 그 사람들 모두 그대로. 내려가는 쪽에는 상한이 없다. 없으면 상한 없음 */
    maxRisePerJudgment?: number;
    /** 조언자 1년 규칙: 자리에 앉은 지 이 달 수가 지나기 전에는 죽지 않는다 (1년차 12달 = 2년차부터 4철) */
    protectMonths: number;
    /** 1년 안의 죽음 효과가 바꾸는 다침 (죽음 까닭 → 다침 id, 없으면 default). 앓던 병으로 죽을 고비는 다침 없이 넘긴다 */
    protectInjury: { default: Id; byCause: Record<Id, Id> };
    /** 등 돌림에 이만큼 판정을 머물면 대사 대신 행동 한 줄 */
    turnedSilentAfter: number;
    /** 믿음 유지 규칙 (S2-d 안 (다), 손잡이): 켜면 믿음인 자리는 창 셈이 0 이하인 판정에서 따름으로 내려간다. 기본 끔 */
    trustKeep?: boolean;
    /** 경고 셈 (warns 자리, S2-d-2: 무시했을 때만 센다): 판정 창 안에
     *  ① firewoodSeasons에 장작 firewoodDays 이하로 달을 넘겼는데(다음 달도 firewoodSeasons일 때만) 그 턴에 firewoodCategories 전략을 고르지 않음,
     *  ② 아프거나 다친 사람 ailingMin명 이상으로 달을 넘겼는데 그 턴에 careCategories 전략을 고르지 않음,
     *  ③ 위험한 카드(risky · unknown)를 고름 → 판정 때 +1 (창마다 최대 1). careCategories를 고른 창은 하나 지움.
     *  자리에 앉은 지 1년(protectMonths)이 안 되면 protectedMax를 넘지 않는다 (arcs.md 4-B) */
    warn: { firewoodDays: number; firewoodSeasons: Id[]; careCategories: Id[]; firewoodCategories: Id[]; ailingMin: number; protectedMax: number };
    /** 미리 알림 (§C6.4, S2-d-2): 조언자는 서로 다른 앞선 턴에 need번 알림을 받은 뒤에만 죽는다.
     *  알림이 모자라면 죽음 대신 injury(죽음 까닭 → 앓음 id, 앓던 병이면 sickness)를 주고 알림 하나.
     *  굶주림이면 굶은 날을 hungerRelief만큼 덜어 준다. 풀림: careCategories를 고른 턴 끝에 아프지 않으면 하나,
     *  다 먹은 턴(굶주림 0)이 fedTurnsClear번 이어지고 아프지 않으면 하나 */
    omen: { need: number; injury: { default: Id; byCause: Record<Id, Id>; sickness: Id }; hungerRelief: number; fedTurnsClear: number };
    /** 애도 의례 (§C6.4, S2-d-2): 이 태그 · 범주를 고르면 자리를 서운함으로 이은 사람이 보통으로 */
    mourn: { tags: Id[]; categories: Id[] };
  };
  /** 족장 (S2-d-4, DESIGN.md §C6.4 "족장"): 1년 규칙 · 미리 알림은 bonds의 protectMonths · protectInjury · omen을 그대로 쓴다.
   *  candidates: 계승 후보 수 — 족장의 어른 자식 child명 · 자리에 앉지 않은 이름 있는 사람 named명 · 가장 나이 많은 어른 eldest명, 합 total명까지.
   *  어른이 없으면 가장 나이 많은 노인 하나. deathImportance: 족장 죽음의 연대기 중요도 */
  chief: { candidates: { child: number; named: number; eldest: number; total: number }; deathImportance: number };
  /** 여러 턴 줄기 (DESIGN.md §C6.3, S2-d) */
  arcs: {
    /** 한가운데 자리의 우선순위 (작을수록 먼저): 줄기 종류마다, season = 철 사건(인물 사건 scope 'person') */
    rank: Record<ArcKind | 'season', number>;
    /** 사건 단계가 이 철 수를 넘게 밀리면 장면 변형으로 지나간다 (arcs.md §0.2 "세 철 넘게") */
    pushLimit: number;
    /** 단계 사이 기본 기다림 (턴). 줄기가 열린 턴의 다음 턴에 첫 단계가 나오려면 1 */
    defaultWait: number;
    /** 달 턴(1년차)에 나올 수 있는 단계: 첫 단계, 장면만 (arcs.md §0.3) */
    monthTurnFirstSceneOnly: boolean;
    /** 장면 단계 연대기 후보의 중요도 */
    chronicleImportance: number;
  };
  /** 이웃 (DESIGN.md §C7, S2-e). overflow: 넘침 판정 — 계절 턴 끝 저장분 minDays일치 이상 · fromYear년차부터 · 지난 방문에서 cooldownTurns 턴 지남.
   *  power: 이웃의 숨은 힘 범위 [최소, 최대] (시드에서 따로 뽑는다, 게임 난수와 무관).
   *  unmetByMonth: 만나지 않은 이웃이 넘침 없이도 오는 게임 달. reunionTurns · reunionOverflowTurns: 막힌 이웃이 다시 오는 데 걸리는 턴 */
  neighbors: {
    overflow: { minDays: number; fromYear: number; cooldownTurns: number };
    power: Record<Id, [number, number]>;
    unmetByMonth: Record<Id, number>;
    reunionTurns: number;
    reunionOverflowTurns: number;
  };
  /** 기록용 연대기 기본 중요도 */
  /** goalImportance: 과제 점이 켜진 턴 (그 턴에 더 큰 일이 없으면 연대기 줄) */
  chronicle: { deathImportance: number; builtImportance: number; goalImportance: number };
  /** 화면 기준값 */
  ui: {
    foodWarnDays: number;
    firewoodWarnDays: number;
    /** 결속 구간: min 이상이면 그 이름 (높은 것부터) */
    cohesionBands: { min: number; id: Id }[];
    maxNews: number;
    /** 오래 가는 식량: 미지근한 날 하루 상함이 이 이하인 종류 (식량 카드 "잘 안 상함", S1-d B6) */
    durableSpoilMild: number;
    /** 겨울 준비 칩 (S1-d B1): 겨울 달(먹을 양 · 거둘 양을 세는 달), 칩을 보이는 달(달 턴) · 철(계절 턴). 장 전용 */
    winterPrep?: { months: Id[]; monthTurn: Id[]; seasonTurn: Id[] };
  };
}

export interface ThemeDef {
  id: Id;
  motif: string;
  tokens: Record<string, string>;
}

export interface ChapterDefinition {
  id: Id;
  /** yearStartsAt: 년차가 바뀌는 달 id (1장: 녹는달 = 3월) */
  calendar: { months: MonthDef[]; yearStartsAt: Id };
  seasons: Id[];
  ageBands: AgeBandDef[];
  foodKinds: FoodKindDef[];
  goods: Id[];
  shelters: ShelterDef[];
  yields: YieldDef[];
  places: PlaceDef[];
  animals: AnimalDef[];
  weather: WeatherDef[];
  ailments: AilmentDef[];
  traits: TraitDef[];
  knowledge: KnowledgeDef[];
  facilities: FacilityDef[];
  /** 발전 나무 (DESIGN.md §B3) */
  tech: TechTreeDef;
  clues: ClueDef[];
  content: {
    policies: PolicyTemplate[];
    events: EventDef[];
    narratives: Narrative[];
    endings: EndingDef[];
  };
  /** 기본 장면 (보고, 정산, 인트로) */
  scenes: { briefing: SceneSpec; settlement: SceneSpec; intro: SceneSpec; groundBySeason?: Record<Id, Id> };
  briefing: BriefingRules;
  advisors: { stances: StanceDef[]; lines: AdvisorLine[] };
  /** 조언자 자리 (화면 순서, 이름표의 맡은 일) */
  seats: SeatDef[];
  /** 관계 태그 목록 (전략 · 사건 선택지의 tags, 좋아함 · 싫어함의 tag). note: 무엇인가 한 줄. 쓰는 곳이 없는 태그는 검증기 정보 목록 */
  bondTags?: { id: Id; note: string }[];
  /** 이웃 집단 (DESIGN.md §C7) */
  neighbors: NeighborDef[];
  /** 여러 턴 줄기 (DESIGN.md §C6.3, S2-d) */
  arcs: StoryArcDef[];
  /** 턴 셈 (S2-d-3): 턴 정산(관계 판정 뒤, 줄기 열림 전)에 조건이 맞으면 counters[id] +1. 등 돌림 줄기의 열림 계기 (연구를 쉰 철 등) */
  turnCounters?: { id: Id; when: Condition[] }[];
  /** 족장 계승 (S2-d-4): 사건 id(scope 'scheduled', 엔진이 연다)와 이름 있는 후보 차례. 사건의 인물 슬롯은 엔진이 묶는다:
   *  'child'(족장의 어른 자식), 이름 있는 사람은 그 id, 'eldest'(가장 나이 많은 어른 · 없으면 노인). 선택지의 actor로 그 후보가 있을 때만 보인다 */
  succession?: { event: Id; named: Id[] };
  /** 이름 체계 (2026-12-02): 이름 있는 사람 상한과, 글에 사람으로 나오면 안 되는 옛 이름 (검증기).
   *  retired: 어디에 나와도 오류. retiredWords: 보통 낱말이기도 한 옛 이름 — 사람 조사(이 · 가 · 은 · 는 · 와 · 과 · 에게 · 의)가 붙어 사람처럼 쓰일 때만 오류 */
  naming?: { maxNamed: number; retired: string[]; retiredWords: string[]; wordPhrases?: string[] };
  goals: EraGoalDef[];
  /** 엔진이 쓰는 서술 고리: 마을 일 서술 */
  hooks: { villageNarrative: Id };
  globalMods: ModifierDef[];
  balance: ChapterBalance;
  presets: StartPreset[];
  theme: ThemeDef;
}
