// 발전 나무 시험용 데이터 (B 방향 R1-b). 갈래 셋(사냥·물가 / 씨앗 / 집)에 칸 다섯, 칸이 여는 시험용 전략.
// 본편(칸 12개, 여는 것과 수치)은 R4에서 이 파일을 채운다 (DESIGN.md §B3.1, §B3.2). 수치는 모두 시험값이다.
//
// 1년차 겨울 준비 둘(끌개 엮기 make_sled, 굴 다지기 cave_fortify → 저장 구덩이)은 1년차 작은 발전으로 남는다(2026-11-26 결정).
// 다 지으면(그 지식을 얻으면) 끌개 칸 / 굴 다지기 칸에 절반을 선물한다(world.ts의 지식 grantEffects). 2년차부터는 칸으로만 진행한다.

import type { Condition, CostEntry, EventOption, Narrative, PolicyStep, PolicyTemplate, TechTreeDef } from '../../../engine';
import { huntCosts, huntPower } from './policies';
import { ch1Balance } from './balance';

const cellDone = (id: string) => ({ type: 'tech' as const, id, status: ['done' as const] });
const inSeasonTurn: Condition[] = [{ type: 'turnKind', in: ['season'] }];

export const ch1Tech: TechTreeDef = {
  branches: ['hunt_water', 'seed', 'home'],
  cells: [
    {
      id: 'stone_spear',
      branch: 'hunt_water',
      order: 1,
      requires: { all: [] },
      seasons: 1,
      crew: { adults: 3, person: { seat: 'hunt_leader', ailing: false }, fallback: { seat: 'artisan', ailing: false } },
      unlocks: [{ kind: 'policy', id: 'bison_drive' }],
      scene: { bg: '{camp}', subjects: ['sub.hunters', 'sub.fire_circle'], overlay: '{weather}' },
    },
    {
      // 갈래 끝: 같은 갈래 앞 칸 하나 이상이 켜져야 시작한다 (§B3.5 안 A)
      id: 'sled',
      branch: 'hunt_water',
      order: 4,
      requires: { branchDone: 'hunt_water', min: 1 },
      seasons: 1,
      crew: { adults: 3, person: { seat: 'artisan', ailing: false } },
      cost: { goods: { hide: 2 } },
      unlocks: [{ kind: 'policy', id: 'far_hunt' }],
      grants: { knowledge: ['sled'] },
      // 끌개로 짐꾼이 더 나른다 (계절 턴의 남은 고기 자동 처리 포함)
      mods: [{ stat: 'carry.porterMul', op: 'add', value: 0.5 }],
      scene: { bg: '{camp}', subjects: ['sub.gatherers', 'sub.firewood'], overlay: '{weather}' },
    },
    {
      id: 'grinding_stone',
      branch: 'seed',
      order: 1,
      requires: { all: [] },
      seasons: 1,
      crew: { adults: 2, person: { seat: 'healer', ailing: false } },
      unlocks: [{ kind: 'policy', id: 'acorn_grind' }],
      scene: { bg: '{camp}', subjects: ['sub.gatherers'], overlay: '{weather}' },
    },
    {
      id: 'tent_repair',
      branch: 'home',
      order: 1,
      requires: { all: [] },
      seasons: 1,
      crew: { adults: 3 },
      cost: { goods: { hide: 6 } },
      unlocks: [{ kind: 'policy', id: 'waterside_camp' }],
      // 물가 야영의 짐꾼: 고친 천막을 지고 가 강가에서 나른다
      mods: [{ stat: 'carry.porterMul', op: 'add', value: 0.25 }],
      scene: { bg: 'bg.camp_tents', subjects: ['sub.gatherers'], overlay: '{weather}' },
    },
    {
      // 천막 보수가 켜졌거나 바위굴에 살고 있으면 열린다 (1년차에 굴을 얻은 부족이 1년차에 켤 수 있게)
      id: 'cave_fortify',
      branch: 'home',
      order: 2,
      requires: { any: ['tent_repair'], or: [{ type: 'shelter', in: ['rock_cave'] }] },
      seasons: 1,
      crew: { adults: 4 },
      cost: { firewoodKg: 100 },
      unlocks: [{ kind: 'option', event: 'wolves_circle_camp', option: 'fence' }],
      grants: { knowledge: ['storage_pit'] },
      // 굴의 장작 1/3 절감 (울타리와 입구 막이)
      mods: [{ stat: 'firewood.burnMul', op: 'mul', value: 0.67, when: [{ type: 'shelter', in: ['rock_cave'] }] }],
      scene: { bg: 'bg.cave_mouth', subjects: ['sub.gatherers', 'sub.firewood'], overlay: '{weather}' },
    },
  ],
  // 나무 화면의 "준비 중" 칸 (R2-b-2): 이름과 여는 것 글만 (DESIGN.md §B3.2). 엔진 효과는 R4에서 cells로 옮길 때 넣는다
  planned: [
    { id: 'spear_thrower', branch: 'hunt_water', order: 2, seasons: 1, opens: [{ kind: 'food', name: 'tech.spear_thrower.open.1' }, { kind: 'option', name: 'tech.spear_thrower.open.2' }] },
    { id: 'weir_rack', branch: 'hunt_water', order: 3, seasons: 1, opens: [{ kind: 'food', name: 'tech.weir_rack.open.1' }, { kind: 'option', name: 'tech.weir_rack.open.2' }] },
    { id: 'grain_meadow', branch: 'seed', order: 2, seasons: 2, opens: [{ kind: 'event', name: 'tech.grain_meadow.open.1' }, { kind: 'food', name: 'tech.grain_meadow.open.2' }] },
    { id: 'farm_tools', branch: 'seed', order: 3, seasons: 2, opens: [{ kind: 'food', name: 'tech.farm_tools.open.1' }] },
    { id: 'first_harvest', branch: 'seed', order: 4, seasons: 2, end: true, opens: [{ kind: 'major', name: 'tech.first_harvest.open.1' }, { kind: 'event', name: 'tech.first_harvest.open.2' }] },
    { id: 'pit_house', branch: 'home', order: 3, seasons: 2, opens: [{ kind: 'event', name: 'tech.pit_house.open.1' }, { kind: 'option', name: 'tech.pit_house.open.2' }] },
    { id: 'village', branch: 'home', order: 4, seasons: 1, end: true, opens: [{ kind: 'event', name: 'tech.village.open.1' }] },
  ],
};

/** 사냥 한 단계 (그 달 첫 순): 사슴 몰이. 칸이 연 사냥은 조금 쉽다 */
function huntStage(difficulty: number): PolicyStep[] {
  return [
    {
      kind: 'activity' as const,
      activity: {
        power: huntPower(0.45),
        difficulty,
        outcomes: {
          triumph: { narrative: 'deer_good', effects: [{ type: 'catch' as const, animal: 'red_deer', count: [3, 5] as const }] },
          success: { narrative: 'deer_good', effects: [{ type: 'catch' as const, animal: 'red_deer', count: [2, 4] as const }] },
          costly: { narrative: 'deer_good', effects: [{ type: 'catch' as const, animal: 'red_deer', count: [1, 2] as const }] },
          failure: { narrative: 'deer_bad', effects: [{ type: 'catch' as const, animal: 'red_deer', count: [0, 1] as const }] },
          disaster: { narrative: 'deer_bad', effects: [] },
        },
        costs: huntCosts,
      },
    },
    { kind: 'carry' as const },
  ];
}

/** 들소 몰이 한 번 (S1 ⚑ 1차): 떼를 골짜기 끝으로 몬다. 한 마리 300kg이라 많이 잡을수록 다 지고 오지 못한다.
 *  사슴 사냥보다 어렵고(난이도 5.6), 다치거나 죽을 몫이 크다 */
const bisonCosts: CostEntry[] = [
  { weight: 4, effects: [{ type: 'injure', who: { crew: 'front' }, ailment: 'fracture', severity: 2 }] },
  { weight: 2, effects: [{ type: 'injure', who: { crew: 'random' }, ailment: 'claw', severity: 1 }] },
  { weight: 2, effects: [{ type: 'death', who: { crew: 'front' }, cause: 'hunt' }] },
  { weight: 2, effects: [{ type: 'goods', id: 'spear', delta: [-4, -2] }, { type: 'line', key: 'line.spears_broken' }] },
];
const bisonCatch = (lo: number, hi: number) => [{ type: 'catch' as const, animal: 'bison', count: [lo, hi] as const }];
const bisonDrive: PolicyStep = {
  kind: 'activity',
  activity: {
    power: huntPower(0.45),
    difficulty: 5.6,
    outcomes: {
      triumph: { narrative: 'bison_good', effects: bisonCatch(3, 4) },
      success: { narrative: 'bison_good', effects: bisonCatch(2, 3) },
      costly: { narrative: 'bison_costly', effects: bisonCatch(1, 2) },
      failure: { narrative: 'bison_bad', effects: bisonCatch(0, 1) },
      disaster: { narrative: 'bison_bad', effects: [] },
    },
    costs: bisonCosts,
  },
};

/** 칸이 여는 전략 (시험용, R4에서 본편으로) */
export const ch1TechPolicies: PolicyTemplate[] = [
  {
    // 돌창 손질 → 들소 몰이 (S1 ⚑ 1차): 들소가 동쪽 초원에 내려와 있을 때(9월~2월)만. 달 턴은 상순에 한 번 몰고 하순에 나르고,
    // 계절 턴은 초입에 한 번 몰고 나머지 단계는 나른다 (두 번 몰면 기본 수단보다 +27~41%로 넘친다)
    id: 'bison_drive',
    slot: 'food',
    turn: 'any',
    category: 'hunt',
    appearsWhen: [cellDone('stone_spear'), { type: 'animal', id: 'bison', state: ['near'] }],
    relevance: [{ when: [{ type: 'season', in: ['winter'] }], add: 10 }],
    priority: 45,
    cooldown: 0,
    crew: { min: 5, max: 7, keepHome: 4, prefer: 'hunt' },
    place: 'east_steppe',
    leader: { seat: 'hunt_leader', ailing: false },
    scene: { bg: '{place}', subjects: ['sub.bison', 'sub.hunters'], overlay: '{weather}' },
    steps: {
      early: [bisonDrive, { kind: 'carry', when: inSeasonTurn }],
      mid: [{ kind: 'carry', when: inSeasonTurn }],
      late: [{ kind: 'carry' }],
    },
  },
  {
    // 끌개 → 먼 사냥터 원정 (끌개로 실어 온다)
    id: 'far_hunt',
    slot: 'food',
    turn: 'season',
    category: 'hunt',
    appearsWhen: [cellDone('sled')],
    priority: 44,
    cooldown: 0,
    crew: { min: 5, max: 7, keepHome: 5, prefer: 'hunt' },
    place: 'reindeer_ford',
    leader: { seat: 'hunt_leader', ailing: false },
    scene: { bg: '{place}', subjects: ['sub.deer', 'sub.hunters'], overlay: '{weather}' },
    steps: { early: huntStage(5.8), mid: huntStage(5.8), late: huntStage(5.8) },
  },
  {
    // 갈돌 → 도토리 갈무리 (가을, 1년차에도): 떫은 도토리까지 우려 갈아 견과 줍기보다 많이 거둔다(S1 ⚑ 1차).
    // 대가는 우려내는 사람 2명(마을 일손에서 빠진다, S1-d: 장작 몫 0.2는 장작이 넉넉하면 장작 몫이 0이 되어 대가가 사라졌다).
    // 달 턴은 견과가 있는 9~10월에만, 계절 턴은 가을 철
    id: 'acorn_grind',
    slot: 'food',
    turn: 'any',
    category: 'gather',
    appearsWhen: [
      cellDone('grinding_stone'),
      { type: 'season', in: ['autumn'] },
      { type: 'any', of: [{ type: 'turnKind', in: ['season'] }, { type: 'monthOfYear', in: ['fruit', 'reindeer'] }] },
    ],
    priority: 52,
    cooldown: 0,
    crew: { min: 2, max: 2, keepHome: 0 },
    monthMods: [
      { stat: 'yield.nuts', op: 'mul', value: 2.5, when: [{ type: 'turnKind', in: ['month'] }] },
      { stat: 'yield.nuts', op: 'mul', value: 1.4, when: inSeasonTurn },
    ],
    scene: { bg: '{camp}', subjects: ['sub.gatherers'], overlay: '{weather}' },
    steps: { early: [{ kind: 'narrate', narrative: 'acorn_grind' }] },
  },
  {
    // 천막 보수 → 물가 야영 (여름, 1년차에도)
    id: 'waterside_camp',
    slot: 'food',
    turn: 'any',
    category: 'fish',
    appearsWhen: [cellDone('tent_repair'), { type: 'season', in: ['summer'] }],
    priority: 52,
    cooldown: 0,
    // 강가 채집보다 물가에 붙어 물고기 · 풀을 더 거둔다 (S1 ⚑ 1차). 물고기 재고(300kg)가 빨리 준다
    firewoodShare: 0.15,
    monthMods: [
      { stat: 'yield.fish', op: 'mul', value: 3.4, when: [{ type: 'turnKind', in: ['month'] }] },
      { stat: 'yield.gather', op: 'mul', value: 2.0, when: [{ type: 'turnKind', in: ['month'] }] },
      { stat: 'yield.greens', op: 'mul', value: 1.8, when: [{ type: 'turnKind', in: ['month'] }] },
      { stat: 'yield.fish', op: 'mul', value: 2.6, when: inSeasonTurn },
      { stat: 'yield.gather', op: 'mul', value: 1.6, when: inSeasonTurn },
      { stat: 'yield.greens', op: 'mul', value: 1.5, when: inSeasonTurn },
    ],
    scene: { bg: 'bg.river_ford', subjects: ['sub.gatherers'], overlay: '{weather}' },
    steps: { early: [{ kind: 'narrate', narrative: 'waterside_camp' }] },
  },
  {
    // 겨울 "저장분으로 버틴다" (§B4.5, §C3.1): 저장분이 이 철 소비의 70% 이상일 때. 배급 90%로 먹고(감축 판정),
    // 마을 가까이 일만 하며 남는 손이 연구에 붙는다(연구 무리 +3명, 가속은 하나만 — 박차와 겹치지 않는다)
    id: 'winter_stores',
    slot: 'food',
    turn: 'season',
    category: 'hold',
    appearsWhen: [{ type: 'season', in: ['winter'] }, { type: 'foodDays', min: 63 }],
    priority: 50,
    cooldown: 0,
    researchBoost: ch1Balance.research.winterStoresBoost,
    monthMods: [
      { stat: 'ration.cap', op: 'mul', value: 0.9 },
      { stat: 'yield.gather', op: 'mul', value: 0.5 },
      { stat: 'yield.winter_fish', op: 'mul', value: 0.5 },
    ],
    // 위험 단서 = 저장분 ÷ 이 철 소비(90% 배급, 90일 × 0.9 = 81일치)
    hintWhen: [
      { when: [{ type: 'foodDays', min: 81 }], hint: 'sure' },
      { when: [{ type: 'foodDays', min: 69 }], hint: 'fair' },
      { when: [], hint: 'risky' },
    ],
    scene: { bg: '{camp}', subjects: ['sub.fire_circle', 'sub.firewood'], overlay: '{weather}' },
    steps: { early: [{ kind: 'narrate', narrative: 'winter_stores' }] },
  },
];

/** 굴 다지기가 연 선택지: 늑대가 마을을 돌 때 울타리 안에서 지킨다 */
export const fenceOption: EventOption = {
  id: 'fence',
  hint: 'sure',
  requires: [cellDone('cave_fortify')],
  effects: [
    { type: 'firewood', kg: -20 },
    { type: 'modifier', mod: { stat: 'yield.gather', op: 'mul', value: 0.85 }, months: 1 },
    { type: 'animal', id: 'wolves', state: 'roaming', at: null },
    { type: 'line', key: 'event.wolves_circle_camp.res.fence' },
  ],
};

export const ch1TechNarratives: Narrative[] = [
  { id: 'acorn_grind', variants: [{ text: 'nar.acorn_grind.1' }] },
  { id: 'bison_good', variants: [{ text: 'nar.bison_good.1' }, { text: 'nar.bison_good.2' }] },
  { id: 'bison_costly', variants: [{ text: 'nar.bison_costly.1' }] },
  { id: 'bison_bad', variants: [{ text: 'nar.bison_bad.1' }] },
  { id: 'waterside_camp', variants: [{ text: 'nar.waterside_camp.1' }] },
  { id: 'winter_stores', variants: [{ text: 'nar.winter_stores.1' }] },
];

export const ch1TechKo: Record<string, string> = {
  // 들소 몰이 (S1 ⚑ 1차). .season은 계절 턴 진행 서술(수치 없음)
  'nar.bison_good.1': '{leader:은} {crew}명과 들소 떼를 마른 골짜기 끝으로 몰았다. 앞선 소 {caught:count}마리가 비탈에서 무릎을 꿇었다.',
  'nar.bison_good.1.season': '{leader:은} 사냥꾼들과 들소 떼를 마른 골짜기 끝으로 몰았다. 앞선 소들이 비탈에서 무릎을 꿇었다.',
  'nar.bison_good.2': '눈발 속에서 떼의 꼬리를 끊어 냈다. 들소 {caught:count}마리, 고기가 산처럼 쌓였다.',
  'nar.bison_good.2.season': '눈발 속에서 떼의 꼬리를 끊어 냈다. 쓰러진 들소 곁에 고기가 산처럼 쌓였다.',
  'nar.bison_costly.1': '들소 {caught:count}마리를 쓰러뜨렸지만, 성난 황소가 머리를 낮추고 사냥대 한가운데로 달려들었다.',
  'nar.bison_costly.1.season': '들소를 쓰러뜨렸지만, 성난 황소가 머리를 낮추고 사냥대 한가운데로 달려들었다.',
  'nar.bison_bad.1': '떼는 골짜기 앞에서 갑자기 방향을 틀었다. 밟힌 눈 위에 부러진 창 자루만 남았다.',
  'nar.bison_bad.1.season': '떼는 골짜기 앞에서 갑자기 방향을 틀었다. 밟힌 눈 위에 부러진 창 자루만 남았다.',
  // 칸 이름 (장부·덕분에 줄의 출처 이름이기도 하다)
  'tech.stone_spear': '돌창 손질',
  'tech.sled': '끌개',
  'tech.grinding_stone': '갈돌',
  'tech.tent_repair': '천막 보수',
  'tech.cave_fortify': '굴 다지기',
  // 갈래 이름 (나무 화면, 전략 카드의 "사냥·물가 · 1번째")
  'branch.hunt_water': '사냥·물가',
  'branch.seed': '씨앗',
  'branch.home': '집',
  // 켜지면 덧붙는 것 (나무 화면 "덧붙음" 줄, 화면 정보)
  'tech.sled.extra': '짐꾼이 나르는 양 +50%',
  'tech.tent_repair.extra': '짐꾼이 나르는 양 +25%',
  'tech.cave_fortify.extra': '바위굴 장작 1/3 덜 든다',
  // 열리는 조건을 따로 쓰는 칸 (앞 칸 조건이 "또는"인 칸)
  'tech.cave_fortify.need': '천막 보수나 바위굴이면 열림',
  // 준비 중 칸 (R4에서 본편으로): 이름과 여는 것
  'tech.spear_thrower': '투창기',
  'tech.spear_thrower.open.1': '물새 사냥',
  'tech.spear_thrower.open.2': '멀리서 겁주기',
  'tech.weir_rack': '어살과 건조대',
  'tech.weir_rack.open.1': '여름 어살 막기',
  'tech.weir_rack.open.2': '말린 물고기를 내준다',
  'tech.grain_meadow': '이삭 풀밭',
  'tech.grain_meadow.open.1': '흩뿌린 씨에서 싹이 났다',
  'tech.grain_meadow.open.2': '풀밭 지키기',
  'tech.farm_tools': '농기구',
  'tech.farm_tools.open.1': '씨 뿌리기',
  'tech.first_harvest': '첫 수확',
  'tech.first_harvest.open.1': '밭 넓히기',
  'tech.first_harvest.open.2': '너울 일행의 부탁',
  'tech.pit_house': '움집',
  'tech.pit_house.open.1': '강가에 땅집',
  'tech.pit_house.open.2': '떠돌이를 받아들인다',
  'tech.village': '마을',
  'tech.village.open.1': '어디에 마을을 세울까',
  // 칸 일 서술 (턴 첫 단계에 한 줄)
  'tech.stone_spear.work': '{leader:이} 사냥꾼들과 강돌에 창끝을 다시 갈았다.',
  'tech.sled.work': '{leader:이} 장대 두 개에 가죽끈을 엮어 짐을 끄는 틀을 짰다.',
  'tech.grinding_stone.work': '{leader:이} 넓적한 돌을 골라 가운데를 오목하게 갈아 냈다.',
  'tech.tent_repair.work': '사람들이 해진 가죽을 걷어 내고 새 가죽을 덧대 꿰맸다.',
  'tech.cave_fortify.work': '굴 입구에 가시나무 울타리를 두르고 안쪽에 구덩이를 팠다.',
  // 연구 항목 (진행 화면·결과의 전략 이름. 연구는 고르는 카드가 아니다)
  'policy.research_stone_spear.name': '돌창 손질',
  'policy.research_stone_spear.summary': '사냥꾼들이 창끝을 다시 갈고 자루를 바꾼다.',
  'policy.research_stone_spear.brief': '창끝을 다시 간다.',
  'policy.research_sled.name': '끌개',
  'policy.research_sled.summary': '장대와 가죽끈으로 짐을 끄는 끌개를 엮는다.',
  'policy.research_sled.brief': '짐 끄는 끌개를 엮는다.',
  'policy.research_grinding_stone.name': '갈돌',
  'policy.research_grinding_stone.summary': '열매와 풀씨를 가는 넓적한 돌을 다듬는다.',
  'policy.research_grinding_stone.brief': '씨를 가는 돌을 다듬는다.',
  'policy.research_tent_repair.name': '천막 보수',
  'policy.research_tent_repair.summary': '해진 천막에 새 가죽을 덧대 비를 막는다.',
  'policy.research_tent_repair.brief': '천막에 가죽을 덧댄다.',
  'policy.research_cave_fortify.name': '굴 다지기',
  'policy.research_cave_fortify.summary': '입구에 가시 울타리를 두르고 굴 안쪽에 저장 구덩이를 판다.',
  'policy.research_cave_fortify.brief': '울타리와 저장 구덩이.',
  // 칸이 여는 전략
  'policy.bison_drive.name': '들소 몰이',
  'policy.bison_drive.summary': '손질한 창을 들고 동쪽 초원에서 큰 짐승을 몬다.',
  'policy.bison_drive.brief': '가까이서 큰 짐승을 몬다.',
  'policy.bison_drive.cost': '사냥꾼이 한 철 내내 빠진다. 다칠 수 있다.',
  'policy.far_hunt.name': '먼 사냥터 원정',
  'policy.far_hunt.summary': '끌개를 끌고 순록 여울까지 가서 잡은 것을 실어 온다.',
  'policy.far_hunt.brief': '끌개로 먼 사냥터까지.',
  'policy.far_hunt.cost': '사냥꾼 여럿이 한 철 내내 빠진다. 다칠 수 있다.',
  'policy.acorn_grind.name': '도토리 갈무리',
  'policy.acorn_grind.summary': '도토리를 주워 갈돌에 갈고 물에 우려 오래 두고 먹는다.',
  'policy.acorn_grind.brief': '도토리를 갈아 둔다.',
  'policy.acorn_grind.cost': '다른 채집이 그만큼 줄어든다.',
  'policy.waterside_camp.name': '물가 야영',
  'policy.waterside_camp.summary': '고친 천막을 강가에 치고 한동안 머물며 물고기를 건진다.',
  'policy.waterside_camp.brief': '강가에 머물며 건진다.',
  'policy.waterside_camp.cost': '물고기는 빨리 상한다.',
  'policy.winter_stores.name': '저장분으로 버틴다',
  'policy.winter_stores.summary': '쌓아 둔 것을 아껴 먹으며 굴 가까이에서 손일을 한다.',
  'policy.winter_stores.brief': '아껴 먹고 손일을 한다.',
  'policy.winter_stores.cost': '배급 90% · 결속이 조금 흔들린다. 연구 무리 +3명 (박차와 겹치지 않는다).',
  'nar.acorn_grind.1': '아이들이 떡갈나무 아래에서 도토리를 주워 왔다. 어른들은 갈돌에 갈아 개울물에 우렸다.',
  'nar.waterside_camp.1': '고친 천막을 강가 자갈밭에 쳤다. 사람들은 해가 뜨면 물에 들어가고 해가 지면 불가에 모였다.',
  'nar.winter_stores.1': '사람들은 쌓아 둔 것을 조금씩 덜어 먹었다. 남는 손은 불가에서 돌을 갈고 가죽을 꿰맸다.',
  // 굴 다지기가 연 선택지
  'event.wolves_circle_camp.opt.fence': '울타리 안에서 지킨다',
  'event.wolves_circle_camp.opt.fence.cost': '장작 20kg · 이번 달 채집이 조금 준다',
  'event.wolves_circle_camp.opt.fence.lock': '굴 다지기를 마쳐야 한다',
  'event.wolves_circle_camp.res.fence': '사람들은 가시 울타리 안쪽에 모여 불을 지켰다. 늑대들은 울타리 밖을 돌다 새벽에 물러갔다.',
  // 진척과 켜짐 (정산 줄)
  'line.tech.work': '{cell} 진척 {pct}%',

  'line.tech.done': '{cell:이} 켜졌다. 부족이 할 수 있는 일이 하나 늘었다.',
  'line.tech.neolithic': '두 갈래의 끝에 닿았다. 새 시대가 가까이 왔다.',
  'chron.tech.done': '{tribe:은} {cell:을} 익혔다.',
};
