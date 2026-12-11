// 콘텐츠 타입: 방침, 활동(등급 판정), 사건, 서술, 장면 (DESIGN.md §3.5)

import type { AgeBand, Hint, Id, Phase, Tier } from './common';
import type { Condition, PersonQuery } from './condition';
import type { Effect, ModifierDef, StatKey, WhoRef } from './effect';

/** 장면 레이어 조합. '{place}'는 방침 장소, '{camp}'는 거처, '{weather}'는 지금 날씨로 채운다 */
export interface SceneSpec {
  bg: Id;
  /** 계절 지면 (배경 위에 겹친다). 없으면 장 정의의 groundBySeason으로 채운다. 'none'이면 그리지 않는다 */
  ground?: Id;
  subjects?: Id[];
  overlay?: Id;
}

/** 등급 판정의 힘 항목 */
export type PowerTerm =
  /** 원정대: 사람마다 (1 + 숙련 × skillWeight) × weight */
  | { src: 'crew'; weight: number; skill?: Id; skillWeight?: number }
  /** 물자: perCrew면 (개수 / 원정대 수, 최대 1) × weight, 아니면 min(개수, cap) × weight */
  | { src: 'goods'; id: Id; weight: number; perCrew?: boolean; cap?: number }
  | { src: 'stat'; id: StatKey; weight: number }
  | { src: 'when'; when: Condition[]; value: number }
  | { src: 'leader'; skill?: Id; trait?: Id; weight: number }
  | { src: 'const'; value: number }
  /** 일할 수 있는 성인 수 (S2-e, §B5.4 힘 계산): 있는 사람(떠나지 않음) 중 성인, 아프거나 다치지 않은 사람마다 weight */
  | { src: 'adults'; weight: number }
  /** 이웃의 숨은 힘 × weight (S2-e, 상대 힘은 weight −1로) */
  | { src: 'neighbor'; id: Id; weight: number };

/** 숨은 변수: knownWhen이 거짓이면 위험 단서가 '결과를 알 수 없다'가 된다 */
export interface HiddenVar {
  id: Id;
  knownWhen: Condition[];
}

export interface CostEntry {
  weight: number;
  when?: Condition[];
  effects: Effect[];
}

export interface Outcome {
  effects: Effect[];
  narrative?: Id;
  scene?: SceneSpec;
}

export interface ActivityDef {
  power: PowerTerm[];
  difficulty: number;
  hidden?: HiddenVar[];
  outcomes: Record<Tier, Outcome>;
  /** 대가 있는 성공에서 1개, 참사에서 2개를 뽑는다 */
  costs?: CostEntry[];
}

export interface CrewSpec {
  min: number;
  /** 'all': 남겨 둘 인원을 뺀 전부 */
  max: number | 'all';
  /** 마을에 남길 최소 노동 인원 */
  /** 마을에 남길 사람 = 일할 사람 수 기준(족장·노인 제외, workingAdults). 2026-11-27 R2-b-2에서 노동 값 기준에서 옮겼다(값 −3) */
  keepHome: number;
  prefer?: Id;
  band?: AgeBand[];
  /** 족장도 원정에 나서는가 (기본 false: 족장은 마을에 남는다) */
  includeChief?: boolean;
  /** 마을 안에서 일하는 무리 (원정이 아니다: 장소·운반 없음). 마을 일손에서만 빠진다 */
  atHome?: boolean;
}

export type PolicyStep = (
  | { kind: 'narrate'; narrative?: Id; effects?: Effect[] }
  | { kind: 'activity'; activity: ActivityDef }
  | { kind: 'eventWindow'; pool: Id[]; chance: number }
  /** 원정지의 짐을 마을로 옮긴다 (운반 한계, 왕복, 남은 고기 처리) */
  | { kind: 'carry' }
) & {
  /** 이 조건이 거짓이면 건너뛴다 (예: 중순 사건에서 사냥을 접었으면 하순 사냥을 건너뜀) */
  when?: Condition[];
};

/** 전략 칸 (DESIGN.md §C2): 식량(어떻게 먹을까) / 마을 일(마을 안의 일, 턴마다 하나) / 큰 일(1년차 전용, 식량 + 마을 일 두 칸) /
 *  연구(고르는 칸이 아니다 — 연구 목표에서 엔진이 계획에 붙인다, engine/tech/research) */
export type PolicySlot = 'food' | 'village' | 'major' | 'research';

export interface PolicyTemplate {
  id: Id;
  /** 시험용 콘텐츠: S4a에서 본편으로 바꾼다 (검증기가 정보 목록으로 보인다). 값은 무엇의 시험인지 한 줄 */
  trial?: string;
  /** 전략 칸 */
  slot: PolicySlot;
  /** 어느 턴에 나오는 전략인가 (DESIGN.md §B2). 기본 'month'(1년차). 'season' 전략의 단계(early/mid/late)는
   *  초입·한가운데·끝자락의 달이고, 단계마다 그 달 첫 순에 한 번 실행한다 */
  turn?: 'month' | 'season' | 'any';
  /** 연구 항목: 이 칸에 연구 무리를 붙인다 (장 정의의 tech.cells에서 만든다, engine/tech/research) */
  tech?: Id;
  /** 연구 가속 (§C3.1): 이 전략을 고른 턴에 연구 무리에 더하는 사람 수. 'crew' = 이 전략의 무리 수 (마을 일 "연구에 박차").
   *  한 턴에 가속이 여럿이면 가장 큰 것 하나만 쓴다 */
  researchBoost?: number | 'crew';
  /** 마을 일 "아무것도 하지 않음" (§C4.1): 늘 후보에 들고, 공짜 금지 검사에서 빠진다 */
  idle?: boolean;
  /** 위험 단서를 조건으로 정한다 (판정이 없는 전략. 처음 맞는 것) */
  hintWhen?: { when: Condition[]; hint: Hint }[];
  category: Id;
  /** 관계 태그 (DESIGN.md §C6.2, 장 정의 bondTags) */
  tags?: Id[];
  appearsWhen: Condition[];
  relevance?: { when: Condition[]; add: number }[];
  priority: number;
  cooldown: number;
  once?: boolean;
  /** 버티기 방침: 후보에 늘 하나 들어간다 */
  fallback?: boolean;
  /** "겨울 준비" 이름표 (1년차 마을 일, §C4.2). 1년차 가을·겨울에 balance.village.prepBonus 가산 */
  prep?: 'winter';
  crew?: CrewSpec;
  /** 원정지. 없으면 마을 근처 */
  place?: Id;
  /** 묻어 둔 고기마다 후보를 하나씩 만든다 (원정지 = 은닉물 장소, 가치·거리 순 최대 maxCacheTargets개) */
  bindCache?: boolean;
  leader?: PersonQuery;
  /** 이끄는 사람이 없거나 다른 자리에 있으면 대신 맡는 사람 (연구 칸의 fallback, §C3.1) */
  leaderFallback?: PersonQuery;
  /** 마을 일손 중 장작에 쓰는 비율을 고정한다 (없으면 장작 상황에 따라 자동) */
  firewoodShare?: number;
  /** 이번 달 동안 걸리는 모디파이어 (예: 배급 줄이기). when이 있으면 그 조건일 때만 (예: 달 턴 · 계절 턴 배율이 다른 전략) */
  monthMods?: ModifierDef[];
  scene: SceneSpec;
  steps: Partial<Record<Phase, PolicyStep[]>>;
  /** 대가 문구 바꾸기: 조건이 맞는 첫 변형의 키를 policy.<id>.cost 대신 쓴다 (예: 결속이 이미 평소만큼, S1-e) */
  costVariants?: { when: Condition[]; key: string }[];
  /** 이 방침을 하면 자라는 지식 */
  knowledgeProgress?: Record<Id, number>;
  /** 짓는 일: 고른 달마다 공사가 1달씩 나아가고, months달이 차면 시설이 한 단계 오른다. 다 지으면 후보에서 빠진다 */
  builds?: { facility: Id; months: number };
}

export interface EventOption {
  id: Id;
  /** 이 인물 슬롯이 묶였을 때만 보이는 선택지 (S2-d-4 계승 사건: 후보마다 한 선택지) */
  actor?: string;
  /** 이 조건이 맞을 때만 보인다 (requires와 달리 잠긴 채로 보이지도 않는다 — 칸이 여는 선택지, S2-e-3 늪가) */
  shownWhen?: Condition[];
  /** 이 선택지가 보이면 그 선택지를 숨긴다 (투창기가 있으면 "맞선다" 대신 "멀리서 겁주기", S2-e-3) */
  replaces?: Id;
  requires?: Condition[];
  /** 판정(activity)이 없는 선택지의 위험 단서 (작가가 정한다). 판정이 있으면 엔진이 계산한다 */
  hint?: Hint;
  /** 관계 태그 (DESIGN.md §C6.2, 장 정의 bondTags): 조언자의 좋아함 · 싫어함이 tag로 가리킨다 */
  tags?: Id[];
  activity?: ActivityDef;
  effects: Effect[];
  narrative?: Id;
  /** 대가 문구 바꾸기: 조건이 맞는 첫 변형의 키를 event.<id>.opt.<선택지>.cost 대신 쓴다 (예: 결속이 이미 평소만큼이면 오르지 않는다, S1-e) */
  costVariants?: { when: Condition[]; key: string }[];
  /** 줄기 사건(scope 'arc')에서 이 선택지를 고르면 넘어갈 단계 ('end' = 줄기 끝). 없으면 단계 정의의 next (S2-d) */
  arcNext?: Id | 'end';
}

export type EventSlot = Phase | 'briefing';

export interface EventDef {
  id: Id;
  /** 시험용 콘텐츠: S4a에서 본편으로 바꾼다 */
  trial?: string;
  /** policy: 방침의 eventWindow pool로만 / village: 어느 방침이든 마을 소식으로 / scheduled: 예약으로만
   *  / briefing: 월초에 조건이 맞으면 나온다 (예약 사건이 없을 때. 예: 애도)
   *  / person: 계절 턴 한가운데의 인물 사건 창 (철 사건: 줄기 사건이 없을 때, DESIGN.md §C6.3)
   *  / arc: 줄기의 사건 단계로만 (S2-d. 주인공은 actor 'hero')
   *  / neighbor: 계절 턴 한가운데의 이웃 사건 (S2-e). 줄기 우선순위의 neighbor 자리에서 겨룬다. neighbor 필드 필수 */
  scope: 'policy' | 'village' | 'scheduled' | 'briefing' | 'person' | 'arc' | 'neighbor';
  /** 이웃 사건의 이웃 (scope 'neighbor'): 열리면 그 이웃과 오간 턴(contact)과 방문 쿨다운이 적힌다 */
  neighbor?: Id;
  slots: EventSlot[];
  when: Condition[];
  weight: number;
  cooldown: number;
  once?: boolean;
  actors?: Record<string, PersonQuery>;
  scene: SceneSpec;
  /** 본문 바꾸기: 조건이 맞는 첫 변형의 키를 event.<id>.text 대신 쓴다 (예: 여럿이 죽었을 때) */
  textVariants?: { when: Condition[]; key: string }[];
  speakers?: { who: WhoRef | { seat: Id }; line: string }[];
  options: EventOption[];
}

export interface Narrative {
  id: Id;
  variants: { when?: Condition[]; text: string }[];
  /** 서술이 남기는 사실 (발톱 자국 → 곰 굴 발견) */
  facts?: Effect[];
}
