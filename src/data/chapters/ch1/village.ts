// 마을 일 (DESIGN.md §C4) — S1-a 시험 콘텐츠. 문장 본편은 S4, 수치는 S1-b·S5에서 맞춘다.
//
// · 늘 나오는 "아무것도 하지 않음"(village_idle)과 "연구에 박차"(village_boost)는 두 턴 종류 모두.
// · 계절 턴 마을 일: 배급 줄이기 · 돌보기 · 장작 쌓기 · 의례 · 망보기 (§C4.1 표).
// · 1년차 마을 일은 예전 작은 발전 11개(policies.ts, slot 'village')다. 장작 비축(firewood_stockpile)과
//   아픈 사람 간호(nurse_sick)는 1년차의 장작 쌓기 · 돌보기이고, 계절 턴에는 아래 village_firewood · village_care가 맡는다.
// · 자리만 둔 것 (S2·S4 콘텐츠): 갈대호수와 교역(5-A ②), 바위를 찾으러(1-A ③), 이주 사건(끌개 "짐을 끌고 옮긴다").
//
// 4월 첫 갈래 사건(first_branch, §B2.2 · §C2.2)도 여기 둔다: 1년차 첫 연구 목표 + 그 칸에 1/3 선물.

import type { Condition, EventDef, Narrative, PolicyTemplate } from '../../../engine';
import { ch1Balance } from './balance';

const inSeason: Condition = { type: 'turnKind', in: ['season'] };

export const ch1VillagePolicies: PolicyTemplate[] = [
  {
    // 아무것도 하지 않음(화면 이름 "모두 먹을 것 모으기", S2-c3): 늘 나온다. 쌓이는 것은 없고 마을 살림 수확 +10% (예전 "발전하지 않는다")
    id: 'village_idle',
    slot: 'village',
    turn: 'any',
    idle: true,
    category: 'idle',
    appearsWhen: [],
    priority: 0,
    cooldown: 0,
    monthMods: ch1Balance.village.idleMods,
    scene: { bg: '{camp}', subjects: ['sub.gatherers'], overlay: '{weather}' },
    steps: {},
  },
  {
    // 연구에 박차: 3명이 연구에 붙는다(연구 무리 3 → 6, 가속은 하나만). 그 3명은 식량·마을 살림에서 빠진다
    id: 'village_boost',
    slot: 'village',
    turn: 'any',
    category: 'research',
    appearsWhen: [{ type: 'research', state: ['cell'] }],
    priority: 24,
    cooldown: 0,
    researchBoost: 'crew',
    crew: { min: 3, max: 3, keepHome: 0, atHome: true, prefer: 'craft' },
    scene: { bg: '{camp}', subjects: ['sub.gatherers', 'sub.fire_circle'], overlay: '{weather}' },
    steps: { early: [{ kind: 'narrate', narrative: 'village_boost' }] },
  },
  {
    // 배급 줄이기 (계절 턴): 저장분이 이 철 소비보다 적을 때. 배급 80%로 아낀다(감축 판정으로 결속이 흔들린다)
    id: 'village_ration',
    slot: 'village',
    turn: 'season',
    category: 'hold',
    appearsWhen: [inSeason, { type: 'foodDays', max: 89.99 }],
    relevance: [{ when: [{ type: 'foodDays', max: 45 }], add: 20 }],
    priority: 22,
    cooldown: 0,
    monthMods: [{ stat: 'ration.cap', op: 'mul', value: 0.8 }],
    scene: { bg: '{camp}', subjects: ['sub.fire_circle'], overlay: '{weather}' },
    steps: { early: [{ kind: 'narrate', narrative: 'village_ration' }] },
  },
  {
    // 돌보기 (계절 턴): 아프거나 다친 사람이 있을 때 2명이 돌본다. 단계마다 한 사람씩 낫는다 (1년차는 nurse_sick)
    id: 'village_care',
    slot: 'village',
    turn: 'season',
    category: 'care',
    appearsWhen: [inSeason, { type: 'person', match: { ailing: true } }],
    relevance: [{ when: [{ type: 'person', match: { ailing: true }, count: { min: 3 } }], add: 15 }],
    priority: 26,
    cooldown: 0,
    crew: { min: 2, max: 2, keepHome: 0, atHome: true, prefer: 'gather' },
    scene: { bg: '{camp}', subjects: ['sub.fire_circle', 'sub.elder_telling'], overlay: '{weather}' },
    steps: {
      early: [{ kind: 'narrate', narrative: 'village_care', effects: [{ type: 'heal', who: { anyone: { ailing: true }, pick: 'weakest' } }] }],
      mid: [{ kind: 'narrate', effects: [{ type: 'heal', who: { anyone: { ailing: true }, pick: 'weakest' } }] }],
      late: [{ kind: 'narrate', effects: [{ type: 'heal', who: { anyone: { ailing: true }, pick: 'weakest' } }] }],
    },
  },
  {
    // 장작 쌓기 (계절 턴): 3명이 장작을 한다. 단계마다 +100kg (철 +300kg, 초안). 가을·겨울에 점수가 높다 (1년차는 firewood_stockpile)
    id: 'village_firewood',
    slot: 'village',
    turn: 'season',
    category: 'firewood',
    appearsWhen: [inSeason],
    relevance: [
      { when: [{ type: 'season', in: ['autumn', 'winter'] }], add: 12 },
      { when: [{ type: 'firewoodDays', max: 20 }], add: 15 },
    ],
    priority: 18,
    cooldown: 0,
    crew: { min: 3, max: 3, keepHome: 0, atHome: true, prefer: 'craft' },
    scene: { bg: '{camp}', subjects: ['sub.firewood'], overlay: '{weather}' },
    steps: {
      early: [{ kind: 'narrate', narrative: 'village_firewood', effects: [{ type: 'firewood', kg: 100 }] }],
      mid: [{ kind: 'narrate', effects: [{ type: 'firewood', kg: 100 }] }],
      late: [{ kind: 'narrate', effects: [{ type: 'firewood', kg: 100 }] }],
    },
  },
  {
    // 의례 (계절 턴): 식량 50kg · 가죽 1장을 바치고 결속 +6 (초안), 평소값(55)까지만 — 쿨다운 없음, 마을 일 자리가 대가 (S1-e). 애도 의례와 관계 회복은 S2
    id: 'village_rite',
    slot: 'village',
    turn: 'season',
    category: 'rite',
    appearsWhen: [inSeason, { type: 'goods', id: 'hide', min: 1 }, { type: 'food', min: 50 }],
    relevance: [
      { when: [{ type: 'deaths', monthsAgo: 3, min: 1 }], add: 15 },
      { when: [{ type: 'cohesion', max: 35 }], add: 10 },
    ],
    priority: 16,
    cooldown: 0,
    scene: { bg: '{camp}', subjects: ['sub.fire_circle', 'sub.elder_telling'], overlay: 'ov.night' },
    steps: {
      early: [
        {
          kind: 'narrate',
          narrative: 'village_rite',
          effects: [
            { type: 'food', kind: 'dried_meat', kg: -50 },
            { type: 'goods', id: 'hide', delta: -1 },
            { type: 'cohesion', delta: 6, upTo: 'normal' },
          ],
        },
      ],
    },
    costVariants: [{ when: [{ type: 'cohesion', min: ch1Balance.ration.recoverCohesion.upTo }], key: 'policy.village_rite.cost.full' }],
  },
  {
    // 망보기 (계절 턴): 늑대가 마을 가까이 있을 때 2명이 밤에 불을 지킨다. 묻은 것과 마을을 노리는 피해 절반 (초안).
    // 싸움 힘 +2는 이웃(S2)과 함께
    id: 'village_watch',
    slot: 'village',
    turn: 'season',
    category: 'watch',
    appearsWhen: [inSeason, { type: 'animal', id: 'wolves', state: ['near_camp'] }],
    priority: 24,
    cooldown: 0,
    crew: { min: 2, max: 2, keepHome: 0, atHome: true, prefer: 'hunt' },
    monthMods: [{ stat: 'cache.raid', op: 'mul', value: 0.5 }],
    scene: { bg: '{camp}', subjects: ['sub.fire_circle', 'sub.hunters'], overlay: 'ov.night' },
    steps: { early: [{ kind: 'narrate', narrative: 'village_watch', effects: [{ type: 'flag', id: 'watch', set: true }] }] },
  },
];

/** 4월 첫 갈래 (§B2.2, §C2.2): 어느 대목부터? 고른 갈래의 첫 칸이 첫 연구 목표가 되고 그 칸에 1/3 선물.
 *  조언자 엇갈림의 본편 대사(케른 · 아샤 · 로칸 · 모라)는 S4b. 지금은 지금 조언자 자리로 시험 문장 */
export const ch1VillageEvents: EventDef[] = [
  {
    id: 'first_branch',
    scope: 'briefing',
    slots: ['briefing'],
    // 봄 시작의 4월(게임 둘째 달)부터 여름까지, 애도할 죽음이 없는 첫 달 (애도 사건이 먼저다). 목표가 아직 없을 때만
    when: [
      { type: 'turnKind', in: ['month'] },
      { type: 'month', min: 2 },
      { type: 'season', in: ['spring', 'summer'] },
      { type: 'research', state: ['none'] },
      { type: 'not', of: { type: 'deaths', min: 1 } },
    ],
    weight: 1,
    cooldown: 0,
    once: true,
    scene: { bg: '{camp}', subjects: ['sub.fire_circle', 'sub.elder_telling'], overlay: '{weather}' },
    speakers: [
      { who: { seat: 'seed' }, line: 'event.first_branch.say.asha' },
      { who: { seat: 'elder' }, line: 'event.first_branch.say.kern' },
      { who: { seat: 'hunt_leader' }, line: 'event.first_branch.say.rokan' },
    ],
    options: [
      {
        // 씨앗: 굶지 않는 땅 → 갈돌
        id: 'seed',
        hint: 'sure',
        effects: [
          { type: 'research', target: 'grinding_stone' },
          { type: 'tech', id: 'grinding_stone', gift: 1 / 3, by: 'asha' },
          { type: 'chronicle', key: 'chron.first_branch.seed', importance: 30 },
        ],
      },
      {
        // 집: 떠나지 않는 집 → 천막 보수 (가죽이 든다)
        id: 'home',
        hint: 'sure',
        effects: [
          { type: 'research', target: 'tent_repair' },
          { type: 'tech', id: 'tent_repair', gift: 1 / 3, by: 'kern' },
          { type: 'chronicle', key: 'chron.first_branch.home', importance: 30 },
        ],
      },
      {
        // 사냥·물가: 지킬 힘 → 돌창 손질
        id: 'hunt',
        hint: 'sure',
        effects: [
          { type: 'research', target: 'stone_spear' },
          { type: 'tech', id: 'stone_spear', gift: 1 / 3, by: 'rokan' },
          { type: 'chronicle', key: 'chron.first_branch.hunt', importance: 30 },
        ],
      },
    ],
  },
];

export const ch1VillageNarratives: Narrative[] = [
  { id: 'village_boost', variants: [{ text: 'nar.village_boost.1' }] },
  { id: 'village_ration', variants: [{ text: 'nar.village_ration.1' }] },
  { id: 'village_care', variants: [{ text: 'nar.village_care.1' }] },
  { id: 'village_firewood', variants: [{ text: 'nar.village_firewood.1' }] },
  { id: 'village_rite', variants: [{ text: 'nar.village_rite.1' }] },
  { id: 'village_watch', variants: [{ text: 'nar.village_watch.1' }] },
];

export const ch1VillageKo: Record<string, string> = {
  'policy.village_idle.name': '모두 먹을 것 모으기',
  'policy.village_idle.summary': '따로 하는 마을 일 없이 모두 먹을 것을 거둔다. 쌓이는 것은 없다.',
  'policy.village_idle.brief': '모두 먹을 것을 거둔다.',
  'policy.village_idle.cost': '마을 일 없음 · 채집 +10%',
  'policy.village_boost.name': '연구에 박차',
  'policy.village_boost.summary': '3명을 더 붙여 연구를 서두른다.',
  'policy.village_boost.brief': '연구 무리가 3명 늘어난다.',
  'policy.village_boost.cost': '3명이 먹을 것 일에서 빠진다. 저장분 버티기와 겹치지 않는다.',
  'policy.village_ration.name': '배급 줄이기',
  'policy.village_ration.summary': '한 계절 동안 덜 먹고 저장분을 아낀다.',
  'policy.village_ration.brief': '배급 80%로 아낀다.',
  'policy.village_ration.cost': '배급 80% · 결속이 흔들린다.',
  'policy.village_care.name': '돌보기',
  'policy.village_care.summary': '2명이 아픈 사람과 다친 사람 곁을 지킨다.',
  'policy.village_care.brief': '아픈 사람 곁을 지킨다.',
  'policy.village_care.cost': '2명이 다른 일에서 빠진다.',
  'policy.village_firewood.name': '장작 쌓기',
  'policy.village_firewood.summary': '3명이 한 계절 내내 나무를 베어 쌓는다.',
  'policy.village_firewood.brief': '장작을 한 계절 쌓는다.',
  'policy.village_firewood.cost': '3명이 다른 일에서 빠진다. 장작 +300kg',
  'policy.village_rite.name': '의례',
  'policy.village_rite.summary': '불가에 모여 고기와 가죽을 바치고 노래한다.',
  'policy.village_rite.brief': '불가에서 의례를 연다.',
  'policy.village_rite.cost': '식량 50kg · 가죽 1장. 결속이 평소만큼까지 오른다.',
  'policy.village_rite.cost.full': '식량 50kg · 가죽 1장. 결속이 이미 평소만큼이라 더 오르지 않음.',
  'policy.village_watch.name': '망보기',
  'policy.village_watch.summary': '2명이 밤마다 불을 지키며 늑대를 살핀다.',
  'policy.village_watch.brief': '밤마다 불을 지킨다.',
  'policy.village_watch.cost': '2명이 다른 일에서 빠진다. 짐승 피해가 준다.',
  'nar.village_boost.1': '손이 빈 사람들이 연구하는 이들 곁에 앉았다. 돌을 날라 주고 끈을 꼬아 주었다.',
  'nar.village_ration.1': '{tribe:은} 고기 자루를 묶어 두고 하루 먹을 몫을 줄였다. 아이들이 먼저 배고프다고 했다.',
  'nar.village_care.1': '두 사람이 앓는 이들 곁에서 불을 지키고 따뜻한 물을 먹였다.',
  'nar.village_firewood.1': '사람들이 마른 가지를 베어 거처 옆에 높이 쌓았다.',
  'nar.village_rite.1': '불가에 고기와 가죽을 올려놓고 사람들이 함께 노래했다. 오랜만에 웃음소리가 났다.',
  'nar.village_watch.1': '밤마다 두 사람이 창을 들고 불가를 지켰다. 어둠 속에서 늑대 눈이 몇 번 번뜩였다.',
  // 4월 첫 갈래 (시험 문장, 본편은 S4b)
  'event.first_branch.title': '어느 대목부터',
  'event.first_branch.lead': '불가에서 옛이야기가 다시 나왔다.',
  'event.first_branch.text': '얼음이 다 풀린 밤, 사람들이 불가에 모였다. 옛이야기의 세 대목 중 무엇부터 해 볼지 저마다 말이 달랐다.',
  'event.first_branch.say.asha': '먹을 것을 땅에서 얻는 길부터 찾아야 합니다. 씨를 갈 돌부터 다듬지요.',
  'event.first_branch.say.kern': '집이 먼저다. 천막이 새면 아이들이 먼저 앓는다.',
  'event.first_branch.say.rokan': '창이 무디면 아무것도 못 지킵니다. 창부터 갈게 해 주십시오.',
  'event.first_branch.opt.seed': '씨앗: 갈돌부터',
  'event.first_branch.opt.seed.cost': '첫 연구 갈돌 · 다른 갈래는 늦어진다',
  'event.first_branch.opt.home': '집: 천막 보수부터',
  'event.first_branch.opt.home.cost': '첫 연구 천막 보수 · 가죽 6장이 든다',
  'event.first_branch.opt.hunt': '사냥·물가: 돌창 손질부터',
  'event.first_branch.opt.hunt.cost': '첫 연구 돌창 손질 · 다른 갈래는 늦어진다',
  'chron.first_branch.seed': '{tribe:은} 씨를 가는 돌부터 다듬기로 했다.',
  'chron.first_branch.home': '{tribe:은} 해진 천막부터 고치기로 했다.',
  'chron.first_branch.hunt': '{tribe:은} 창끝부터 다시 갈기로 했다.',
};
