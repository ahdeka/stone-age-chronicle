// S2-b 시험용 콘텐츠 (trial): 준비 중 칸 다섯(이삭 풀밭 · 농기구 · 첫 수확 · 움집 · 마을)을 엔진 칸으로 열고,
// 칸마다 새 행동 하나(§B1 "칸은 새 행동을 연다")를 시험용으로 붙인다. 세 과제의 점(식량 ② 첫 수확, 거처 ② 움집 · ③ 마을)을
// 실제 판에서 켤 수 있게 하는 것이 목적이다. 문장 · 수치 · 여는 것의 본편은 S4a에서 바꾼다 (검증기 정보 목록 "S4a에서 바꿀 시험용 콘텐츠").
// 일의 양은 §C3.1의 예(움집 6 × 2 = 12, 첫 수확 6 × 2 = 12)를 따른다. 수치는 모두 시험값.

import type { Condition, EventDef, Narrative, PolicyTemplate, TechCellDef } from '../../../engine';

const cellDone = (id: string): Condition => ({ type: 'tech', id, status: ['done'] });
const inSeason: Condition = { type: 'turnKind', in: ['season'] };
const notInCave: Condition = { type: 'not', of: { type: 'shelter', in: ['rock_cave'] } };

export const ch1TrialCells: TechCellDef[] = [
  {
    id: 'grain_meadow',
    trial: '이삭 풀밭 칸 (여는 것: 풀밭 지키기 마을 일)',
    branch: 'seed',
    order: 2,
    requires: { all: ['grinding_stone'] },
    seasons: 2,
    crew: { adults: 3, person: { seat: 'seed', ailing: false } },
    unlocks: [{ kind: 'policy', id: 'trial_meadow_watch' }],
    scene: { bg: '{camp}', subjects: ['sub.gatherers'], overlay: '{weather}' },
  },
  {
    id: 'farm_tools',
    trial: '농기구 칸 (여는 것: 씨 뿌리기 식량 전략)',
    branch: 'seed',
    order: 3,
    requires: { all: ['grain_meadow'] },
    seasons: 2,
    crew: { adults: 3, person: { seat: 'artisan', ailing: false } },
    unlocks: [{ kind: 'policy', id: 'trial_sowing' }],
    scene: { bg: '{camp}', subjects: ['sub.gatherers'], overlay: '{weather}' },
  },
  {
    // 갈래 끝 (§B3.5 안 A). 열쇠 사람은 아샤, 없으면 제자 루마 (§C1 "첫 수확은 아샤(또는 루마)가 연구를 이끌어야")
    id: 'first_harvest',
    trial: '첫 수확 칸 (여는 것: 밭 넓히기 식량 전략)',
    branch: 'seed',
    order: 4,
    requires: { branchDone: 'seed', min: 1 },
    seasons: 2,
    crew: { adults: 6, person: { seat: 'seed', ailing: false }, fallback: { id: 'ruma', ailing: false } },
    unlocks: [{ kind: 'policy', id: 'trial_field_expand' }],
    scene: { bg: '{camp}', subjects: ['sub.gatherers', 'sub.fire_circle'], overlay: '{weather}' },
  },
  {
    // 야영지 다지기 (S2-c3): 바위굴이 없을 때 집 갈래 둘째 칸 자리 (굴 다지기와 쌍둥이, 연구 후보 조건이 갈마든다).
    // 원래 설계의 "강가에 고정 야영지" 길. 효과는 굴 다지기에 맞춘 작은 장작 절약: 천막 장작 ×0.85 (굴 다지기는 굴 0.5 × 0.67 → 천막 기준 약 17% 절약)
    id: 'camp_fortify',
    trial: '야영지 다지기 칸 (굴이 없을 때 집 둘째 칸, 여는 것: 늑대 울타리 선택지)',
    branch: 'home',
    order: 2,
    requires: { all: ['tent_repair'] },
    when: [notInCave],
    seasons: 1,
    crew: { adults: 4 },
    cost: { goods: { hide: 2 } },
    unlocks: [{ kind: 'option', event: 'wolves_circle_camp', option: 'fence' }],
    mods: [{ stat: 'firewood.burnMul', op: 'mul', value: 0.85, when: [notInCave] }],
    scene: { bg: 'bg.camp_tents', subjects: ['sub.gatherers', 'sub.firewood'], overlay: '{weather}' },
  },
  {
    id: 'pit_house',
    trial: '움집 칸 (여는 것: 움집 손질 마을 일)',
    branch: 'home',
    order: 3,
    // 앞 칸: 굴 다지기 또는 야영지 다지기 (S2-c3)
    requires: { any: ['cave_fortify', 'camp_fortify'] },
    seasons: 2,
    crew: { adults: 6 },
    unlocks: [{ kind: 'policy', id: 'trial_pit_upkeep' }],
    scene: { bg: '{camp}', subjects: ['sub.gatherers', 'sub.firewood'], overlay: '{weather}' },
  },
  {
    // 갈래 끝. 켜지면 마을 결정 사건이 다음 턴 첫머리에 온다 (거처 ③)
    id: 'village',
    trial: '마을 칸 (여는 것: 마을 결정 사건)',
    branch: 'home',
    order: 4,
    requires: { branchDone: 'home', min: 1 },
    seasons: 1,
    crew: { adults: 6 },
    unlocks: [{ kind: 'event', id: 'trial_village_site' }],
    scene: { bg: '{camp}', subjects: ['sub.gatherers', 'sub.fire_circle'], overlay: '{weather}' },
  },
];

export const ch1TrialPolicies: PolicyTemplate[] = [
  {
    // 이삭 풀밭 → 풀밭 지키기: 2명이 새와 짐승을 쫓아 풀밭의 새순 · 이삭을 더 거둔다 (봄 · 여름)
    id: 'trial_meadow_watch',
    tags: ['sow'],
    trial: '이삭 풀밭이 연 마을 일',
    slot: 'village',
    turn: 'season',
    category: 'gather',
    appearsWhen: [inSeason, cellDone('grain_meadow'), { type: 'season', in: ['spring', 'summer'] }],
    priority: 20,
    cooldown: 0,
    crew: { min: 2, max: 2, keepHome: 0, atHome: true, prefer: 'gather' },
    monthMods: [{ stat: 'yield.greens', op: 'mul', value: 1.4 }],
    scene: { bg: '{camp}', subjects: ['sub.gatherers'], overlay: '{weather}' },
    steps: { early: [{ kind: 'narrate', narrative: 'trial_meadow_watch' }] },
  },
  {
    // 농기구 → 씨 뿌리기 (봄 철): 마을 가까이에서 땅을 일구며 거둔다
    id: 'trial_sowing',
    tags: ['sow'],
    trial: '농기구가 연 식량 전략',
    slot: 'food',
    turn: 'season',
    category: 'gather',
    appearsWhen: [cellDone('farm_tools'), { type: 'season', in: ['spring'] }],
    priority: 46,
    cooldown: 0,
    monthMods: [
      { stat: 'yield.gather', op: 'mul', value: 1.2 },
      { stat: 'yield.greens', op: 'mul', value: 1.3 },
    ],
    scene: { bg: '{camp}', subjects: ['sub.gatherers'], overlay: '{weather}' },
    steps: { early: [{ kind: 'narrate', narrative: 'trial_sowing' }] },
  },
  {
    // 첫 수확 → 밭 넓히기 (여름 · 가을 철): §C2.1 "밭 넓히기 → 첫 수확이 여는 식량 전략"
    id: 'trial_field_expand',
    tags: ['sow'],
    trial: '첫 수확이 연 식량 전략 (밭 넓히기)',
    slot: 'food',
    turn: 'season',
    category: 'gather',
    appearsWhen: [cellDone('first_harvest'), { type: 'season', in: ['summer', 'autumn'] }],
    priority: 50,
    cooldown: 0,
    monthMods: [
      { stat: 'yield.gather', op: 'mul', value: 1.5 },
      { stat: 'yield.greens', op: 'mul', value: 1.5 },
    ],
    scene: { bg: '{camp}', subjects: ['sub.gatherers'], overlay: '{weather}' },
    steps: { early: [{ kind: 'narrate', narrative: 'trial_field_expand' }] },
  },
  {
    // 움집 → 움집 손질 (가을 · 겨울 철): 2명이 흙벽을 다시 발라 장작이 덜 든다
    id: 'trial_pit_upkeep',
    trial: '움집이 연 마을 일',
    slot: 'village',
    turn: 'season',
    category: 'shelter',
    appearsWhen: [inSeason, cellDone('pit_house'), { type: 'season', in: ['autumn', 'winter'] }],
    priority: 20,
    cooldown: 0,
    crew: { min: 2, max: 2, keepHome: 0, atHome: true, prefer: 'craft' },
    monthMods: [{ stat: 'firewood.burnMul', op: 'mul', value: 0.85 }],
    scene: { bg: '{camp}', subjects: ['sub.gatherers', 'sub.firewood'], overlay: '{weather}' },
    steps: { early: [{ kind: 'narrate', narrative: 'trial_pit_upkeep' }] },
  },
];

const site = (id: 'field' | 'river' | 'cave') => [
  { type: 'flag' as const, id: 'village_founded', set: true },
  { type: 'flag' as const, id: `village_site.${id}`, set: true },
  { type: 'chronicle' as const, key: `chron.trial_village_site.${id}`, importance: 70 },
];

export const ch1TrialEvents: EventDef[] = [
  {
    // 마을 칸 → 마을 결정 (거처 ③): "어디에 마을을 세울까". 조언자마다 다른 자리를 원한다 (scenario.md §3 4년차 가을)
    id: 'trial_village_site',
    trial: '마을 결정 사건 (본편은 S4a · S4b: 조언자 관계와 장면)',
    scope: 'briefing',
    slots: ['briefing'],
    when: [cellDone('village'), { type: 'flag', id: 'village_founded', present: false }],
    weight: 1,
    cooldown: 0,
    once: true,
    scene: { bg: '{camp}', subjects: ['sub.fire_circle', 'sub.elder_telling'], overlay: '{weather}' },
    speakers: [
      { who: { seat: 'seed' }, line: 'event.trial_village_site.say.asha' },
      { who: { seat: 'hunt_leader' }, line: 'event.trial_village_site.say.rokan' },
      { who: { seat: 'artisan' }, line: 'event.trial_village_site.say.mora' },
    ],
    options: [
      { id: 'field', hint: 'sure', effects: [{ type: 'firewood', kg: -60 }, ...site('field')] },
      { id: 'river', hint: 'sure', requires: [{ type: 'goods', id: 'hide', min: 2 }], effects: [{ type: 'goods', id: 'hide', delta: -2 }, ...site('river')] },
      { id: 'cave', hint: 'sure', requires: [{ type: 'food', min: 40 }], effects: [{ type: 'food', kind: 'dried_meat', kg: -40 }, ...site('cave')] },
    ],
  },
];

export const ch1TrialNarratives: Narrative[] = [
  { id: 'trial_meadow_watch', variants: [{ text: 'nar.trial_meadow_watch.1' }] },
  { id: 'trial_sowing', variants: [{ text: 'nar.trial_sowing.1' }] },
  { id: 'trial_field_expand', variants: [{ text: 'nar.trial_field_expand.1' }] },
  { id: 'trial_pit_upkeep', variants: [{ text: 'nar.trial_pit_upkeep.1' }] },
];

export const ch1TrialKo: Record<string, string> = {
  // 칸 (이름과 칸 일 서술, 연구 항목)
  'tech.grain_meadow.work': '{leader:이} 강가 풀밭에서 이삭이 여무는 풀을 골라 둘레의 잡풀을 뽑았다.',
  'tech.farm_tools.work': '{leader:이} 사슴뿔을 갈아 흙을 긁는 갈퀴를 만들었다.',
  'tech.first_harvest.work': '{leader:이} 사람들과 흩뿌린 씨 자리를 돌보며 이삭이 여물기를 기다렸다.',
  'tech.camp_fortify': '야영지 다지기',
  'tech.camp_fortify.extra': '천막 장작 15% 덜 든다',
  'tech.camp_fortify.work': '사람들이 야영지 둘레에 가시나무 울타리를 두르고 천막 아래 바람막이 둑을 쌓았다.',
  'policy.research_camp_fortify.name': '야영지 다지기',
  'policy.research_camp_fortify.summary': '야영지 둘레에 울타리를 두르고 바람막이 둑을 쌓는다.',
  'policy.research_camp_fortify.brief': '울타리와 바람막이 둑.',
  'tech.pit_house.work': '사람들이 땅을 무릎 깊이로 파고 기둥을 세워 흙을 덮었다.',
  'tech.village.work': '사람들이 움집 여러 채가 설 자리를 고르고 길을 다졌다.',
  'policy.research_grain_meadow.name': '이삭 풀밭',
  'policy.research_grain_meadow.summary': '이삭이 여무는 풀밭을 골라 돌본다.',
  'policy.research_grain_meadow.brief': '이삭 풀밭을 돌본다.',
  'policy.research_farm_tools.name': '농기구',
  'policy.research_farm_tools.summary': '흙을 일구는 갈퀴와 뒤지개를 만든다.',
  'policy.research_farm_tools.brief': '흙 일구는 도구를 만든다.',
  'policy.research_first_harvest.name': '첫 수확',
  'policy.research_first_harvest.summary': '뿌린 씨를 돌봐 처음으로 거둔다.',
  'policy.research_first_harvest.brief': '뿌린 씨를 거둔다.',
  'policy.research_pit_house.name': '움집',
  'policy.research_pit_house.summary': '땅을 파고 기둥을 세워 흙집을 짓는다.',
  'policy.research_pit_house.brief': '땅을 파고 흙집을 짓는다.',
  'policy.research_village.name': '마을',
  'policy.research_village.summary': '움집 여러 채가 설 자리를 고르고 다진다.',
  'policy.research_village.brief': '마을 자리를 다진다.',
  // 칸이 연 것
  'policy.trial_meadow_watch.name': '풀밭 지키기',
  'policy.trial_meadow_watch.summary': '2명이 풀밭에 머물며 새와 짐승을 쫓는다.',
  'policy.trial_meadow_watch.brief': '풀밭의 새순을 지킨다.',
  'policy.trial_meadow_watch.cost': '2명이 먹을 것 일에서 빠진다.',
  'policy.trial_sowing.name': '씨 뿌리기',
  'policy.trial_sowing.summary': '마을 가까이 흙을 일구고 씨를 뿌리며 한 계절을 난다.',
  'policy.trial_sowing.brief': '흙을 일구고 씨를 뿌린다.',
  'policy.trial_sowing.cost': '멀리 나가지 않아 고기는 얻지 못한다.',
  'policy.trial_field_expand.name': '밭 넓히기',
  'policy.trial_field_expand.summary': '밭을 넓혀 거두며 한 계절을 난다.',
  'policy.trial_field_expand.brief': '밭을 넓혀 거둔다.',
  'policy.trial_field_expand.cost': '멀리 나가지 않아 고기는 얻지 못한다.',
  'policy.trial_pit_upkeep.name': '움집 손질',
  'policy.trial_pit_upkeep.summary': '2명이 움집 흙벽을 다시 바르고 지붕을 덮는다.',
  'policy.trial_pit_upkeep.brief': '흙벽을 다시 바른다.',
  'policy.trial_pit_upkeep.cost': '2명이 먹을 것 일에서 빠진다.',
  'nar.trial_meadow_watch.1': '아이들이 돌팔매를 들고 풀밭 가장자리를 돌았다. 새 떼가 이삭에 앉지 못했다.',
  'nar.trial_sowing.1': '사람들은 뿔 갈퀴로 강가 흙을 긁고 씨를 흩뿌렸다.',
  'nar.trial_field_expand.1': '밭 가장자리의 덤불을 걷어 내고 흙을 새로 일궜다.',
  'nar.trial_pit_upkeep.1': '사람들이 진흙을 개어 움집 벽의 갈라진 틈을 메웠다.',
  'nar.trial_meadow_watch.1.season': '아이들이 돌팔매를 들고 풀밭 가장자리를 돌았다. 새 떼가 이삭에 앉지 못했다.',
  'nar.trial_sowing.1.season': '사람들은 뿔 갈퀴로 강가 흙을 긁고 씨를 흩뿌렸다.',
  'nar.trial_field_expand.1.season': '밭 가장자리의 덤불을 걷어 내고 흙을 새로 일궜다.',
  'nar.trial_pit_upkeep.1.season': '사람들이 진흙을 개어 움집 벽의 갈라진 틈을 메웠다.',
  // 마을 결정 사건
  'event.trial_village_site.title': '어디에 마을을 세울까',
  'event.trial_village_site.lead': '움집 여러 채가 설 자리를 정할 때가 왔다.',
  'event.trial_village_site.text': '움집 짓는 법을 익힌 사람들이 불가에 모였다. 마을을 어디에 세울지 저마다 원하는 자리가 달랐다.',
  'event.trial_village_site.say.asha': '밭 옆이어야 합니다. 이삭을 지키려면 곁에 살아야지요.',
  'event.trial_village_site.say.rokan': '굴 앞이 좋습니다. 등 뒤가 바위면 지키기 쉽습니다.',
  'event.trial_village_site.say.mora': '강가로 가지요. 물도 돌도 가까이 있습니다.',
  'event.trial_village_site.opt.field': '밭 옆에 세운다',
  'event.trial_village_site.opt.field.cost': '장작 60kg · 밭 둘레 나무를 벤다',
  'event.trial_village_site.opt.river': '강가에 세운다',
  'event.trial_village_site.opt.river.cost': '가죽 2장 · 물가 바람막이',
  'event.trial_village_site.opt.river.lock': '가죽 2장이 있어야 한다',
  'event.trial_village_site.opt.cave': '굴 앞에 세운다',
  'event.trial_village_site.opt.cave.cost': '말린 고기 40kg · 기둥 세우는 날 잔치',
  'event.trial_village_site.opt.cave.lock': '식량 40kg이 있어야 한다',
  'chron.trial_village_site.field': '{tribe:은} 밭 옆에 첫 기둥을 세웠다. 다시는 떠나지 않았다.',
  'chron.trial_village_site.river': '{tribe:은} 강가에 첫 기둥을 세웠다. 다시는 떠나지 않았다.',
  'chron.trial_village_site.cave': '{tribe:은} 굴 앞에 첫 기둥을 세웠다. 다시는 떠나지 않았다.',
};
