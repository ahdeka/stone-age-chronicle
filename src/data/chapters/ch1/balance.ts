// 1장 수치 (DESIGN.md §10). 기준점은 docs/playtest-log.md의 시험 플레이다.

import type { AgeBandDef, ChapterBalance } from '../../../engine';
import { commonBalance } from '../../balance';

/** 월 소비: 성인 30kg, 노인 25kg, 아이 18kg (시험 플레이 규칙) */
export const ch1AgeBands: AgeBandDef[] = [
  { id: 'child', fromAge: 0, foodPerMonth: 18, labor: 0, vulnerable: true },
  { id: 'adult', fromAge: 14, foodPerMonth: 30, labor: 1, vulnerable: false },
  { id: 'elder', fromAge: 50, foodPerMonth: 25, labor: 0.5, vulnerable: true },
];

/** 계절 턴 마을 살림 수확 배율 (S1-b, DESIGN.md §C9): 한 철 내내 마을 둘레를 넓게 오가며 거둔다.
 *  계절 턴에만 마을 수확 스탯(yield.*)에 곱한다. 1년차 달 턴에는 없다 */
export const ch1SeasonYield: Record<'spring' | 'summer' | 'autumn' | 'winter', number> = {
  spring: 1.7,
  summer: 1.2,
  autumn: 1.3,
  winter: 2.2,
};
/** 배율을 받는 마을 수확 스탯 */
export const ch1SeasonYieldStats = ['yield.gather', 'yield.fish', 'yield.fish_run', 'yield.eggs', 'yield.greens', 'yield.nuts', 'yield.snare', 'yield.winter_fish'] as const;

/** 쇠약 (S2-d-2, 미리 알림의 새 앓음): 일 못 하는 기간 3~6순 (보통 세기면 그대로 — 계절 턴이면 그 철 안에 대개 낫는다) */
export const ch1Weak = { phases: [3, 6] as [number, number] };

/** 늪가 싸움의 힘 (§B5.4 · S2-e-3, 2026-12-11 사용자 — 콘텐츠 neighbors.ts의 판정이 쓴다).
 *  힘 = 일할 수 있는 성인 × adultsWeight + 결속 보정(단단함 firm · 무너짐 broken, 보통 · 흔들림 0) + 이번 계절 망보기 watch
 *       + 칸 몫(멀리서 겁주기 spear · 울타리 안 fence) − 늪가의 숨은 힘(neighbors.power.marsh_folk). 난이도 0.
 *  watchMonths: 망보기 깃발이 선 지 이 달 수 안이면 이번 계절에 망보기를 한 것으로 본다 (깃발은 지워지지 않는다).
 *  food: 나눠 줌 · 약탈로 잃는 마을 식량의 비율 */
export const ch1MarshFight = {
  adultsWeight: 0.5,
  cohesion: { firm: 2, broken: -1 },
  watch: 2,
  watchMonths: 2,
  spear: 2,
  fence: 3,
  // share: 나눔 = 넘친 몫(neighbors.overflow.minDays일치를 넘는 식량)의 이 비율
  food: { share: 0.5, lost: 0.25, routed: 0.5, endure: 0.15, fenceCostly: 0.1, fenceLost: 0.25, fenceRouted: 0.4 },
  endureFirewoodKg: 80,
  /** 요구가 올 수 있는 첫 게임 달 (2년차 가을 = 19, 넘침일 때). 넘침 없이는 neighbors.unmetByMonth.marsh_folk부터 */
  demandFromMonth: 19,
  /** 넘침 없이 오는 요구의 계절 (첫 달은 neighbors.unmetByMonth.marsh_folk) */
  unmetSeasons: ['summer', 'autumn', 'winter'],
  /** 나눔의 최소 몫: 넘친 몫의 절반이 이보다 적어도 이 일치는 내준다 (K). 0, 5, 10을 재서 sure 분열 26% 이하는 0뿐 (e-3) */
  shareMinDays: 0,
  /** 복수에서 이만큼 지면 적이 된다 */
  enemyAfterLosses: 2,
  /** 저장분이 넘치지 않을 때 요구의 나눔 = 사냥터를 나눠 줌 (e-3b, 2026-12-11 사용자): 다음 턴부터 계절 턴 turns번 동안 사냥 전략으로 잡는 수 × (1 − cut).
   *  cut: 15 · 25 · 35%를 재서 sure 분열 26% 이하는 15%뿐 (25 · 35%는 27%) */
  huntGrounds: { cut: 0.15, turns: 4 },
} as const;

export const ch1Balance: ChapterBalance = {
  ...commonBalance,
  /** 시간 끝 (DESIGN.md §C5.3): 5년차 겨울 끝(60달)까지 세 과제를 못 풀면 "떠도는 사람들로 남다" */
  monthLimit: 60,
  /** 겨울 준비 칩 (S1-d B1): 겨울 넉 달(11~2월, 11월은 견과와 겨울 여울목 물고기 사이의 빈 달)을 센다.
   *  1년차 9~2월, 계절 턴 가을 · 겨울에 보인다 */
  ui: {
    ...commonBalance.ui,
    winterPrep: { months: ['leaf', 'frost', 'snow', 'ice'], monthTurn: ['fruit', 'reindeer', 'leaf', 'frost', 'snow', 'ice'], seasonTurn: ['autumn', 'winter'] },
  },
  /** 1년차는 한 달 한 턴, 2년차부터 한 철 한 턴 (DESIGN.md §B2) */
  turn: { seasonFromYear: 2, maxSeasonMonths: 3, eventsPerSeason: 1 },
  /** 발전 나무 (DESIGN.md §B3, §C3). 수치는 시험값 — S5에서 맞춘다 */
  tech: {
    monthsPerSeason: 3,
    giftMaxShare: 0.5,
    doneCohesion: 2,
  },
  /** 연구 (§C3.1): 무리 1년차 1명 · 계절 턴 3명 (S1-b: 1년차 둘째 칸은 "연구에 박차"로), 남은 일 절반 넘김, 저장분 버티기 +3명 */
  research: {
    crew: { month: 1, season: 3 },
    carryShare: 0.5,
    winterStoresBoost: 3,
    // 3월(게임 첫 달)은 연구 없이 살아남기. 4월 첫 갈래 사건이 첫 목표를 정한다 (§C2.2)
    opensMonth: 2,
  },
  /** 마을 일 (§C4) */
  village: {
    // 1년차 9~2월: 겨울 준비 마을 일 +15 (예전 tech.prepBonus 자리)
    prepBonus: { seasons: ['autumn', 'winter'], add: 15 },
    // "아무것도 하지 않음": 마을 살림 수확 +10% (예전 "발전하지 않는다"의 noGrowthMods)
    idleMods: [
      { stat: 'yield.gather', op: 'mul', value: 1.1 },
      { stat: 'yield.fish', op: 'mul', value: 1.1 },
      { stat: 'yield.greens', op: 'mul', value: 1.1 },
      { stat: 'yield.nuts', op: 'mul', value: 1.1 },
      { stat: 'yield.winter_fish', op: 'mul', value: 1.1 },
    ],
  },
  /** 조언자 관계 (§C6.2 · §C6.4, S2-c) */
  bonds: {
    // S2-c2 격자(문턱 {1, 2} × 상한 {없음, 2}, sure · random 100판 × 시드 셋)에서 목표에 가장 가까운 조합: 문턱 2 · 상한 2.
    // 못 맞춘 것: sure 등 돌림 0%, 움직인 판정 0.12~0.20 (DESIGN §C6.2 "S2-c2"). sim --bond-threshold · --bond-max-rise로 바꿔 잰다
    stepThreshold: 2,
    maxRisePerJudgment: 2,
    // 1년 규칙: 1년차 12달 = 2년차부터 4철
    protectMonths: 12,
    // 1년 안의 죽음 → 다침: 추위는 동상, 그 밖(짐승 · 사고)은 골절. 앓던 병이면 고비만 넘긴다
    protectInjury: { default: 'fracture', byCause: { cold: 'frostbite' } },
    // 등 돌림에 한 번 더 머물면(두 판정째) 대사 대신 행동 한 줄
    turnedSilentAfter: 1,
    // 경고: 가을 · 겨울에 장작 7일치 이하로 달을 넘김(소식 "장작이 모자라다"와 같은 선), 돌보기(care)로 하나 지움
    // S2-d-2: 무시했을 때만 센다 — 장작 부족(다음 달도 장작 철일 때)인데 장작 일을 안 고름 · 아픈 사람 3명 이상인데 돌보기를 안 고름 ·
    // 위험한 카드를 고름. 1년 안(protectMonths)에는 1을 넘지 않는다 (arcs.md 4-B "1년 전에는 경고 2 이상으로 가지 않는다").
    // ailingMin: sure 50판 28턴 경고 2 닿음 2명 68% · 3명 34% · 4명 12% (목표 25~45%, 장작 마지막 달 제외 뒤) → 3
    warn: { firewoodDays: 7, firewoodSeasons: ['autumn', 'winter'], careCategories: ['care'], firewoodCategories: ['firewood'], ailingMin: 3, protectedMax: 1 },
    // 미리 알림 두 번 뒤에만 죽음 (S2-d-2). 굶주림 · 앓던 병의 고비는 쇠약(weak), 추위는 동상, 그 밖은 골절.
    // 쇠약: 일 못 하는 기간은 ch1Weak.phases(순), 회복은 그 기간이 지나거나 돌보기(가장 약한 사람을 낫게 함)
    omen: { need: 2, injury: { default: 'fracture', byCause: { cold: 'frostbite', hunger: 'weak' }, sickness: 'weak' }, hungerRelief: 15, fedTurnsClear: 2 },
    // 애도 의례: 장례(사건 태그 mourn) · 의례(마을 일 범주 rite)
    mourn: { tags: ['mourn'], categories: ['rite'] },
    // 믿음 유지 규칙 (S2-d 안 (다)): 기본 끔. sim --trust-keep로 켜서 잰다 (docs/plan/s2-d.md §1)
    trustKeep: false,
  },
  /** 족장 (S2-d-4): 1년 규칙 · 미리 알림은 bonds 값 그대로. 계승 후보: 족장의 어른 자식 1 · 이름 있는 사람 2 · 가장 나이 많은 어른 1, 합 3까지.
   *  족장의 죽음은 그 턴 연대기의 대표 줄 (다른 죽음 50 · 과제 점보다 앞서게) */
  chief: { candidates: { child: 1, named: 2, eldest: 1, total: 3 }, deathImportance: 95 },
  /** 여러 턴 줄기 (§C6.3 · arcs.md §0, S2-d) */
  arcs: {
    // 한가운데 자리: ① 죽음 · 경고 → ② 등 돌림 → ③ 이웃 → ④ 믿음 → ⑤ 작은 부탁 → ⑥ 철 사건
    rank: { warning: 1, turned: 2, neighbor: 3, trust: 4, favor: 5, season: 6 },
    // "세 철 넘게 밀리면" 장면 변형으로
    pushLimit: 3,
    // 열린 턴의 다음 턴에 첫 단계 (단계 사이 보통 1~2철은 단계의 wait로)
    defaultWait: 1,
    // 1년차는 관계 줄기 1단계 장면까지만
    monthTurnFirstSceneOnly: true,
    // 연대기 후보: 관계 판정(직접 push)보다 약하고 지식(60)보다 낮게 — 그 턴에 큰 일이 없을 때만 남는다
    chronicleImportance: 40,
  },
  /** 이웃 (S2-e §2.3 · §2.4 · §2.5) */
  neighbors: {
    // 넘침: 계절 끝 식량이 minDays일치 이상, fromYear년차부터, 이웃 사건이 열린 뒤 cooldownTurns턴은 다시 켜지지 않음
    overflow: { minDays: 30, fromYear: 2, cooldownTurns: 4 },
    // 숨은 힘: 시드에서 이웃마다 따로 뽑는다(state.rng를 건드리지 않음)
    // 늪가: 8~10 (S2-e-3 2026-12-11 사용자, 성인 몫 0.5 · 결속 단단함 +2 / 무너짐 −1과 함께 — 맞선다 복종 약 64% · 큰 실패 약 17%, s2-e.md e-3 기록)
    power: { marsh_folk: [8, 10] },
    // 아직 못 만난 이웃이 넘침 없이 오는 달(게임 달, 1 = 1년차 3월)
    unmetByMonth: { reed_lake: 19, marsh_folk: 28 },
    // 다시 찾아오는 간격(턴): 보통 · 넘침일 때
    reunionTurns: 4,
    reunionOverflowTurns: 2,
  },
  stats: {
    'firewood.burnMul': 1,
    'yield.wood': 1,
    'yield.gather': 1,
    'yield.fish': 1,
    /** 계절 수확: 기본 0, 장 전역 모디파이어가 철에 맞춰 켠다 (world.ts ch1GlobalMods). 올가미는 올가미 방침만 켠다 */
    'yield.fish_run': 0,
    'yield.eggs': 0,
    'yield.greens': 0,
    'yield.nuts': 0,
    'yield.snare': 0,
    /** 마을 일손 배율 (장례 등으로 한동안 일손이 빠질 때 낮춘다) */
    'village.labor': 1,
    /** 겨울 여울목 물고기 (겨울 수확에만 있다) */
    'yield.winter_fish': 1,
    /** 묻어 둔 고기를 짐승이 노리는 정도 (저장 구덩이가 줄인다) */
    'cache.raid': 1,
    /** 쌓아 둘 수 있는 장작 kg (천막 기준. 바위굴 +900, 장작 덧집 +600) */
    'firewood.cap': 700,
    /** 한 사람이 나르는 kg (시험 플레이: 14명이 450kg) */
    'carry.perPerson': 32,
    /** 짐꾼 몫 배율 (계절 턴의 남은 고기 자동 처리 포함). 발전 칸(천막 보수, 끌개)이 올린다 */
    'carry.porterMul': 1,
    'spoil.mul': 1,
    /** 배급 상한 (배급 줄이기 방침이 낮춘다) */
    'ration.cap': 1,
    /** 날씨가 사냥에 주는 힘 보정 */
    'hunt.weather': 0,
    /** 단서·사건이 사냥에 주는 힘 보정 */
    'hunt.bonus': 0,
    /** 사냥 전략으로 잡는 수 배율 (늪가에 사냥터를 나눠 주면 한동안 낮아진다, S2-e-3b) */
    'yield.hunt': 1,
  },
  ration: {
    reduced: 0.75,
    starveRatio: 0.4,
    starveAfterPhases: 3,
    /** 배급이 다 차면 결속이 평소(봄 시작값 55)까지 돌아온다 (DESIGN.md §10.6, ③a) */
    recoverCohesion: { perPhase: 1, upTo: 55 },
    recoverPerPhase: 5,
    chosenRecoverPerPhase: 2,
    collapseDays: { vulnerable: 12, others: 25 },
    hungerCapDays: 30,
    collapseChance: 0.03,
    collapseSlopeDays: 30,
    collapseMax: 0.25,
    efficiency: [1, 0.9, 0.7],
    cohesionPerPhase: [0, -1, -3],
    /** 계절 턴: 단계마다 감축 −2, 굶주림 −5, 다 먹은 단계 +2 (§B6.4 안 A) */
    stageCohesion: { perStage: [0, -2, -5], recover: 2 },
    sicknessChance: 0.06,
    sickness: 'cough',
    sickDeathMul: 2,
  },
  cold: { sickChance: 0.15, sickness: 'cough', deathChance: 0.02, cohesion: -4 },
  chores: { firewoodTargetPhases: 2, firewoodShareLow: 0.3, firewoodShareNormal: 0.15, firewoodStockSeasons: ['autumn', 'winter'] },
  carry: {
    multiTripMaxDays: 2,
    maxTrips: 3,
    askLeftoverKg: 30,
    dryYield: 0.8,
    dryKind: 'dried_meat',
    dryKnowledge: 'meat_drying',
    abandonCohesion: -2,
    portersMaxDays: 4,
    porters: 8,
    porterTrips: 1,
    porterVillageMul: 0.5,
  },
  cache: {
    spoilMul: 1.5,
    scentPerMonth: 1,
    raidAnimal: 'wolves',
    raidChancePerScent: 0.15,
    raidLoss: [0.3, 0.8],
    staleAfterMonths: 1,
  },
};
