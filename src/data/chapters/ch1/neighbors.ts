// 1장 이웃 줄기 (DESIGN.md §C7 · docs/story/arcs.md 5-A · docs/plan/s2-e.md §3, S2-e-2) — 모두 시험 문장
//
// 갈대호수 5-A → 동맹:
//   ① 첫 만남: 1년차 사건(events.ts) 그대로, 못 만났으면 2년차부터 계절 턴 한가운데 이웃 사건 reed_lake_summer_visit
//      (여름 · 가을, 넘침이면 오고 넘침이 없어도 게임 달 balance.neighbors.unmetByMonth부터)
//   ② 교역: 계절 턴 마을 일 reed_lake_barter (만났고 은혜가 있으면). 처음 고르면 사이 trade = 확장 ②, 턴 셈 reed_lake_trade_seasons
//   ③ 혼인: 교역 2철(어른 자리 믿음이면 1철), 또는 모라를 갈대호수로 보냈으면 → 받는다 = 사이 ally = 확장 ③, 다음 턴에 잔치 장면(줄기)
//   막다른 길 없음 (결정 5): 돌려보냄 · 은혜 0 → 재회, 원한 2 이상 → 원한 얼굴, 혼인을 미룸 → 다음 해에 다시
// 모라 3-B 뒤: 모라를 갈대호수로 보냈으면 6달 뒤 "데리러 가기" (효과 return, 자리를 되찾는다)
//
// 기다림은 두 가지로 잰다: 돌려보냄 · 원한은 그 이웃과 마지막으로 오간 뒤 턴(조건 neighbor.since — 교역이 없을 때라 맞다),
// 혼인을 미룬 것은 깃발이 선 달부터 (교역을 계속하면 since가 늘 0으로 돌아가므로).

import type { Condition, EventDef, Narrative, PolicyTemplate, StoryArcDef } from '../../../engine';
import { ch1Balance } from './balance';

const TRIAL = 'S2-e-2 시험 문장 · 갈대호수 5-A (S4b에서 다듬는다)';
const RL = 'reed_lake';
const nb = ch1Balance.neighbors;

const notWinter: Condition = { type: 'season', in: ['spring', 'summer', 'autumn'] };
/** 다시 찾아올 때가 되었다: 마지막으로 오간 뒤 reunionTurns턴, 넘침이면 reunionOverflowTurns턴 */
const reunionDue: Condition = {
  type: 'any',
  of: [
    { type: 'neighbor', id: RL, since: { min: nb.reunionTurns } },
    { type: 'all', of: [{ type: 'overflow' }, { type: 'neighbor', id: RL, since: { min: nb.reunionOverflowTurns } }] },
  ],
};
/** 혼인을 미룬 뒤 다시 청하기까지 (4철 = 12달) */
const POSTPONE_MONTHS = nb.reunionTurns * 3;
/** 교역한 철 수 (혼인 제안의 문턱) */
const TRADE_SEASONS = 'reed_lake_trade_seasons';
/** 어른 자리 믿음이면 혼인을 한 철 앞당겨 중재한다 (arcs.md 4-A ②) */
const elderTrust: Condition = { type: 'bond', seat: 'elder', level: ['trust'] };

export const ch1NeighborEvents: EventDef[] = [
  {
    // ① 못 만난 갈대호수가 찾아온다 (2년차부터, 여름 · 가을). 1년차에 빼앗았으면(원한 2) 원한 얼굴이 대신 온다
    id: 'reed_lake_summer_visit',
    trial: TRIAL,
    scope: 'neighbor',
    neighbor: RL,
    slots: ['mid'],
    when: [
      { type: 'neighbor', id: RL, met: false, grudge: { max: 1 } },
      { type: 'season', in: ['summer', 'autumn'] },
      { type: 'any', of: [{ type: 'overflow' }, { type: 'month', min: nb.unmetByMonth[RL]! }] },
    ],
    weight: 10,
    cooldown: 0,
    once: true,
    scene: { bg: '{camp}', subjects: ['sub.strangers', 'sub.reeds'], overlay: '{weather}' },
    speakers: [
      { who: { seat: 'artisan' }, line: 'event.reed_lake_summer_visit.say.mora' },
      { who: { seat: 'hunt_leader' }, line: 'event.reed_lake_summer_visit.say.rokan' },
    ],
    options: [
      {
        id: 'trade_hides', tags: ['trade'],
        hint: 'sure',
        requires: [{ type: 'goods', id: 'hide', min: 3 }],
        effects: [
          { type: 'goods', id: 'hide', delta: -3 },
          { type: 'food', kind: 'dried_fish', kg: 90 },
          { type: 'neighbor', id: RL, met: true, favor: 1, stage: 'friendly' },
          { type: 'place', id: RL, discovered: true },
          { type: 'chronicle', key: 'chron.reed_lake_summer_met', importance: 50 },
        ],
      },
      {
        id: 'learn', tags: ['learn'],
        hint: 'sure',
        requires: [{ type: 'goods', id: 'hide', min: 2 }, { type: 'knowledge', id: 'meat_drying', has: false }],
        effects: [
          { type: 'goods', id: 'hide', delta: -2 },
          { type: 'knowledge', id: 'meat_drying', progress: 2 },
          { type: 'neighbor', id: RL, met: true, favor: 1, stage: 'friendly' },
          { type: 'place', id: RL, discovered: true },
          { type: 'chronicle', key: 'chron.reed_lake_learned', importance: 50 },
        ],
      },
      {
        id: 'gift', tags: ['share'],
        hint: 'fair',
        requires: [{ type: 'food', kinds: ['dried_meat'], min: 30 }],
        effects: [
          { type: 'food', kind: 'dried_meat', kg: -30 },
          { type: 'goods', id: 'willow_bark', delta: 1 },
          { type: 'neighbor', id: RL, met: true, favor: 2, stage: 'friendly' },
          { type: 'place', id: RL, discovered: true },
          { type: 'chronicle', key: 'chron.reed_lake_summer_met', importance: 50 },
        ],
      },
      {
        // 돌려보내도 만난 것이다 (확장 ①). 은혜가 없어 재회가 4턴 뒤에 온다.
        // 태그 aloof(남과 거리 두기): 로칸 좋아함 · 아샤 싫어함 (yield 대신, 2026-12-11 사용자)
        id: 'send_away',
        tags: ['aloof'],
        hint: 'fair',
        effects: [
          { type: 'cohesion', delta: -1 },
          { type: 'neighbor', id: RL, met: true, stage: 'cold' },
          { type: 'line', key: 'event.reed_lake_summer_visit.res.send_away' },
        ],
      },
    ],
  },
  {
    // 재회: 만났지만 사이가 없고 은혜도 없다 (돌려보냄 · 가을 사절 거절). 4턴(넘침이면 2턴) 뒤 봄 ~ 가을
    id: 'reed_lake_reunion',
    trial: TRIAL,
    scope: 'neighbor',
    neighbor: RL,
    slots: ['mid'],
    when: [
      { type: 'neighbor', id: RL, met: true, standing: ['none'], favor: { max: 0 }, grudge: { max: 1 } },
      notWinter,
      reunionDue,
    ],
    weight: 6,
    cooldown: 0,
    scene: { bg: '{camp}', subjects: ['sub.strangers', 'sub.reeds'], overlay: '{weather}' },
    speakers: [
      { who: { seat: 'seed' }, line: 'event.reed_lake_reunion.say.asha' },
      { who: { seat: 'hunt_leader' }, line: 'event.reed_lake_reunion.say.rokan' },
    ],
    options: [
      {
        id: 'rejoin', tags: ['trade'],
        hint: 'sure',
        effects: [
          { type: 'food', kind: 'dried_meat', kg: -20 },
          { type: 'food', kind: 'dried_fish', kg: 40 },
          { type: 'neighbor', id: RL, favor: 2, stage: 'friendly' },
          { type: 'chronicle', key: 'chron.reed_lake_reunion', importance: 40 },
        ],
      },
      {
        id: 'send_again',
        tags: ['aloof'],
        hint: 'sure',
        effects: [
          { type: 'cohesion', delta: -1 },
          { type: 'neighbor', id: RL, stage: 'cold' },
          { type: 'line', key: 'event.reed_lake_summer_visit.res.send_away' },
        ],
      },
    ],
  },
  {
    // 원한 얼굴: 1년차 겨울에 물고기를 빼앗았다 (원한 2 이상). 4턴 뒤 봄 ~ 가을, 갚을 때까지 되풀이
    id: 'reed_lake_reckoning',
    trial: TRIAL,
    scope: 'neighbor',
    neighbor: RL,
    slots: ['mid'],
    when: [
      { type: 'neighbor', id: RL, standing: ['none'], grudge: { min: 2 }, since: { min: nb.reunionTurns } },
      notWinter,
    ],
    weight: 6,
    cooldown: 0,
    scene: { bg: '{camp}', subjects: ['sub.strangers', 'sub.hunters'], overlay: '{weather}' },
    speakers: [
      { who: { seat: 'elder' }, line: 'event.reed_lake_reckoning.say.kern' },
      { who: { seat: 'hunt_leader' }, line: 'event.reed_lake_reckoning.say.rokan' },
    ],
    options: [
      {
        id: 'repay_hides', tags: ['yield'],
        hint: 'sure',
        requires: [{ type: 'goods', id: 'hide', min: 4 }],
        effects: [
          { type: 'goods', id: 'hide', delta: -4 },
          { type: 'neighbor', id: RL, met: true, grudge: -2, favor: 1, stage: 'friendly' },
          { type: 'place', id: RL, discovered: true },
          { type: 'chronicle', key: 'chron.reed_lake_repaid', importance: 45 },
        ],
      },
      {
        id: 'repay_food', tags: ['yield'],
        hint: 'sure',
        requires: [{ type: 'food', min: 120 }],
        effects: [
          { type: 'food', kind: 'dried_meat', kg: -120 },
          { type: 'neighbor', id: RL, met: true, grudge: -2, favor: 1, stage: 'friendly' },
          { type: 'place', id: RL, discovered: true },
          { type: 'chronicle', key: 'chron.reed_lake_repaid', importance: 45 },
        ],
      },
      {
        // 버틴다: 원한이 깊어지고 4턴 뒤 다시 온다 (싸움은 없다 — 갈대호수는 장사꾼이다)
        id: 'hold', tags: ['confront', 'aloof'],
        hint: 'fair',
        effects: [
          { type: 'cohesion', delta: -1 },
          { type: 'neighbor', id: RL, met: true, grudge: 1 },
          { type: 'line', key: 'event.reed_lake_reckoning.res.hold' },
        ],
      },
    ],
  },
  {
    // ③ 혼인 제안: 교역 2철(어른 자리 믿음이면 1철), 또는 모라를 갈대호수로 보냈음. 미루면 다음 해에 다시 (깃발이 선 달부터 12달)
    id: 'reed_lake_marriage',
    trial: TRIAL,
    scope: 'neighbor',
    neighbor: RL,
    slots: ['mid'],
    when: [
      { type: 'neighbor', id: RL, met: true, standing: ['none', 'trade'] },
      {
        type: 'any',
        of: [
          { type: 'neighbor', id: RL, stage: ['none', 'friendly', 'cold'] },
          { type: 'all', of: [{ type: 'neighbor', id: RL, stage: ['postponed'] }, { type: 'flag', id: 'opportunity.reed_lake_postponed', sinceMonths: { min: POSTPONE_MONTHS } }] },
        ],
      },
      {
        type: 'any',
        of: [
          { type: 'flag', id: 'mora_sent_reed_lake' },
          { type: 'all', of: [{ type: 'neighbor', id: RL, standing: ['trade'] }, { type: 'counter', id: TRADE_SEASONS, min: 2 }] },
          { type: 'all', of: [{ type: 'neighbor', id: RL, standing: ['trade'] }, { type: 'counter', id: TRADE_SEASONS, min: 1 }, elderTrust] },
        ],
      },
    ],
    weight: 3,
    cooldown: 0,
    scene: { bg: '{camp}', subjects: ['sub.strangers', 'sub.fire_circle'], overlay: '{weather}' },
    // 모라가 다리를 놓았으면 · 케른이 믿음으로 중재하면 본문이 바뀐다
    textVariants: [
      { when: [{ type: 'flag', id: 'mora_sent_reed_lake' }, { type: 'flag', id: 'mora_fetched', present: false }], key: 'event.reed_lake_marriage.text.mora' },
      { when: [elderTrust, { type: 'person', match: { id: 'kern', seat: 'elder' } }], key: 'event.reed_lake_marriage.text.kern' },
    ],
    speakers: [
      { who: { seat: 'elder' }, line: 'event.reed_lake_marriage.say.kern' },
      { who: { seat: 'hunt_leader' }, line: 'event.reed_lake_marriage.say.rokan' },
    ],
    options: [
      {
        id: 'accept', tags: ['kin'],
        hint: 'sure',
        effects: [
          { type: 'food', kind: 'dried_meat', kg: -40 },
          { type: 'neighbor', id: RL, standing: 'ally', stage: 'wed' },
          { type: 'cohesion', delta: 2, upTo: 'normal' },
          { type: 'chronicle', key: 'chron.reed_lake_marriage', importance: 70 },
        ],
        costVariants: [{ when: [{ type: 'cohesion', min: ch1Balance.ration.recoverCohesion.upTo }], key: 'event.reed_lake_marriage.opt.accept.cost.full' }],
      },
      {
        // 미룸은 굴복이 아니라 거리 두기다 (로칸이 권하는 쪽, 2026-12-11 사용자)
        id: 'postpone',
        tags: ['aloof'],
        hint: 'sure',
        effects: [
          { type: 'neighbor', id: RL, favor: -1, stage: 'postponed' },
          { type: 'flag', id: 'opportunity.reed_lake_postponed', set: true },
          { type: 'line', key: 'event.reed_lake_marriage.res.postpone' },
        ],
      },
    ],
  },
  {
    // 모라 데리러 가기 (arcs.md 3-B 뒤): 모라를 갈대호수로 보낸 지 6달, 갈대호수와 은혜가 있으면. 한 번만 묻는다
    id: 'mora_fetch',
    trial: TRIAL,
    scope: 'neighbor',
    neighbor: RL,
    slots: ['mid'],
    when: [
      { type: 'flag', id: 'mora_sent_reed_lake', sinceMonths: { min: 6 } },
      { type: 'not', of: { type: 'person', match: { id: 'mora' } } },
      { type: 'neighbor', id: RL, met: true, favor: { min: 1 } },
    ],
    weight: 3,
    cooldown: 0,
    once: true,
    scene: { bg: '{camp}', subjects: ['sub.reeds', 'sub.fire_circle'], overlay: '{weather}' },
    speakers: [
      { who: { seat: 'artisan' }, line: 'event.mora_fetch.say.artisan' },
      { who: { seat: 'hunt_leader' }, line: 'event.mora_fetch.say.rokan' },
    ],
    options: [
      {
        id: 'fetch',
        hint: 'sure',
        requires: [{ type: 'goods', id: 'hide', min: 2 }],
        effects: [
          { type: 'goods', id: 'hide', delta: -2 },
          { type: 'return', arc: 'mora_reed_lake' },
          { type: 'flag', id: 'mora_fetched', set: true },
        ],
      },
      {
        id: 'leave',
        tags: ['aloof'],
        hint: 'sure',
        effects: [
          { type: 'neighbor', id: RL, favor: 1 },
          { type: 'flag', id: 'opportunity.mora_stays', set: true },
          { type: 'line', key: 'event.mora_fetch.res.leave' },
        ],
      },
    ],
  },
];

/** ② 교역 (계절 턴 마을 일): 만났고 은혜가 있으면. 처음 고른 턴에 사이 trade (확장 ②). 동맹 뒤에도 계속 오간다 */
export const ch1NeighborPolicies: PolicyTemplate[] = [
  {
    id: 'reed_lake_barter',
    trial: TRIAL,
    slot: 'village',
    turn: 'season',
    category: 'trade',
    tags: ['trade'],
    appearsWhen: [
      { type: 'turnKind', in: ['season'] },
      notWinter,
      { type: 'neighbor', id: RL, met: true, standing: ['none', 'trade', 'ally'], favor: { min: 1 }, grudge: { max: 1 } },
      { type: 'goods', id: 'hide', min: 3 },
    ],
    priority: 20,
    cooldown: 0,
    crew: { min: 2, max: 3, keepHome: 0, atHome: true },
    scene: { bg: 'bg.reed_lake', subjects: ['sub.strangers', 'sub.meat_rack'], overlay: '{weather}' },
    steps: {
      early: [
        {
          kind: 'narrate',
          narrative: 'village_barter',
          effects: [
            { type: 'goods', id: 'hide', delta: -3 },
            { type: 'food', kind: 'dried_fish', kg: 100 },
            { type: 'goods', id: 'willow_bark', delta: 1 },
            {
              type: 'if',
              when: [{ type: 'neighbor', id: RL, standing: ['none'] }],
              then: [
                { type: 'neighbor', id: RL, standing: 'trade' },
                { type: 'line', key: 'line.reed_lake_trade_begins' },
                { type: 'chronicle', key: 'chron.reed_lake_trade_begins', importance: 55 },
              ],
            },
            { type: 'neighbor', id: RL, favor: 1 },
            { type: 'counter', id: TRADE_SEASONS, delta: 1 },
          ],
        },
      ],
    },
  },
];

export const ch1NeighborNarratives: Narrative[] = [{ id: 'village_barter', variants: [{ text: 'nar.village_barter.1' }] }];

/** 혼인 잔치 (장면만, 자리 없는 이웃 줄기): 혼인을 받은 다음 턴 첫 진행 단계의 서술 속 */
export const ch1NeighborArcs: StoryArcDef[] = [
  {
    id: 'reed_lake_wedding',
    trial: TRIAL,
    kind: 'neighbor',
    opens: [{ type: 'neighbor', id: RL, stage: ['wed'] }],
    stages: [{ id: 'feast', type: 'scene', text: 'arc.reed_lake_wedding.feast', chronicle: 'chron.arc.reed_lake_wedding.feast' }],
  },
];

export const ch1NeighborsKo: Record<string, string> = {
  // ① 첫 만남 (2년차부터)
  'event.reed_lake_summer_visit.title': '호숫가에서 온 손님',
  'event.reed_lake_summer_visit.lead': '강 아래쪽에서 낯선 무리가 올라왔다.',
  'event.reed_lake_summer_visit.text': '늪 너머 호숫가에 산다는 사람들이 강을 거슬러 왔다. 늙은 여인 족장이 물고기 꾸러미를 내려놓으며 말했다. "가죽과 바꿉시다."',
  'event.reed_lake_summer_visit.say.mora': '저 시렁… 짜는 법만 알면 우리 손으로도…',
  'event.reed_lake_summer_visit.say.rokan': '남의 손을 빌릴 것 없다. 돌려보내라.',
  'event.reed_lake_summer_visit.opt.trade_hides': '가죽과 바꾼다',
  'event.reed_lake_summer_visit.opt.trade_hides.cost': '가죽 3장을 주고 말린 물고기 약 90kg을 받는다',
  'event.reed_lake_summer_visit.opt.trade_hides.lock': '가죽이 3장 있어야 한다',
  'event.reed_lake_summer_visit.opt.learn': '말리는 법을 배운다',
  'event.reed_lake_summer_visit.opt.learn.cost': '가죽 2장 · 고기 말리기를 배운다',
  'event.reed_lake_summer_visit.opt.learn.lock': '가죽 2장이 있고, 아직 모르는 법이어야 한다',
  'event.reed_lake_summer_visit.opt.gift': '말린 고기를 선물한다',
  'event.reed_lake_summer_visit.opt.gift.cost': '말린 고기 30kg · 답례로 버드나무 껍질 · 사이가 더 깊어짐',
  'event.reed_lake_summer_visit.opt.gift.lock': '말린 고기가 30kg 있어야 한다',
  'event.reed_lake_summer_visit.opt.send_away': '돌려보낸다',
  'event.reed_lake_summer_visit.opt.send_away.cost': '결속 −1 · 갈대호수 사람들이 서운해함',
  'event.reed_lake_summer_visit.res.send_away': '갈대호수 사람들은 꾸러미를 다시 메고 강을 따라 내려갔다. 늙은 족장은 한 번도 돌아보지 않았다.',
  // 재회
  'event.reed_lake_reunion.title': '다시 온 갈대호수 사람들',
  'event.reed_lake_reunion.lead': '강 아래쪽에서 낯익은 꾸러미들이 보였다.',
  'event.reed_lake_reunion.text': '갈대호수 사람들이 다시 강을 거슬러 와, 이번에는 멀찍이 서서 우리 쪽 대답을 기다렸다. 갈대호수의 족장이 말했다. "지난 일은 지난 일이오. 다시 물건을 바꿔 보겠소?"',
  'event.reed_lake_reunion.say.asha': '한 번 엇갈렸다고 길이 막히진 않아요.',
  'event.reed_lake_reunion.say.rokan': '한 번 돌려보낸 손님이다. 또 들일 것 없다.',
  'event.reed_lake_reunion.opt.rejoin': '다시 손을 잡는다',
  'event.reed_lake_reunion.opt.rejoin.cost': '말린 고기 20kg을 주고 말린 물고기 약 40kg을 받는다 · 갈대호수와 교역할 수 있게 됨',
  'event.reed_lake_reunion.opt.send_again': '또 돌려보낸다',
  'event.reed_lake_reunion.opt.send_again.cost': '결속 −1 · 나중에 다시 찾아올 수 있음',
  // 원한 얼굴
  'event.reed_lake_reckoning.title': '빼앗긴 물고기 값',
  'event.reed_lake_reckoning.lead': '창을 든 갈대호수 젊은이들이 강가에 늘어섰다.',
  'event.reed_lake_reckoning.text': '갈대호수 사람들이 창을 든 젊은이들을 앞세우고 왔다. 갈대호수의 족장은 앉지도 않고 말했다. "빼앗아 간 물고기 값을 받으러 왔소. 갚으면 지난 일은 호수에 흘려보내겠소."',
  'event.reed_lake_reckoning.say.kern': '빚을 지고는 불가가 조용할 날이 없습니다.',
  'event.reed_lake_reckoning.say.rokan': '가져온 건 우리 몫이었다. 내줄 것 없다.',
  'event.reed_lake_reckoning.opt.repay_hides': '가죽으로 갚는다',
  'event.reed_lake_reckoning.opt.repay_hides.cost': '가죽 4장 · 지난 일을 덮고 다시 오갈 수 있음',
  'event.reed_lake_reckoning.opt.repay_hides.lock': '가죽이 4장 있어야 한다',
  'event.reed_lake_reckoning.opt.repay_food': '식량으로 갚는다',
  'event.reed_lake_reckoning.opt.repay_food.cost': '식량 120kg · 지난 일을 덮고 다시 오갈 수 있음',
  'event.reed_lake_reckoning.opt.repay_food.lock': '식량이 120kg 있어야 한다',
  'event.reed_lake_reckoning.opt.hold': '버틴다',
  'event.reed_lake_reckoning.opt.hold.cost': '결속 −1 · 원한이 깊어짐 · 다시 찾아옴',
  'event.reed_lake_reckoning.res.hold': '갈대호수 사람들은 창끝을 내리고 돌아갔다. 강가에 찍힌 발자국은 오래 지워지지 않았다.',
  // ③ 혼인 제안
  'event.reed_lake_marriage.title': '혼인을 청하다',
  'event.reed_lake_marriage.lead': '갈대호수의 족장이 젊은이 둘을 데리고 왔다.',
  'event.reed_lake_marriage.text': '갈대호수의 족장이 이번에는 물고기 대신 젊은이 둘을 데리고 왔다. 족장은 불가 앞에 서서 말했다. "우리 아이와 당신들 아이를 맺어 줍시다. 그러면 호수와 강이 한 집안이 되오."',
  'event.reed_lake_marriage.text.kern': '케른이 먼저 갈대호수의 족장을 불가로 청해 밤늦도록 이야기를 나누었다. 아침에 갈대호수의 족장이 말했다. "우리 아이와 당신들 아이를 맺어 줍시다. 호수와 강이 한 집안이 되오."',
  'event.reed_lake_marriage.text.mora': '갈대호수의 족장 곁에 모라가 서 있었다. 호숫가에서 지낸 이야기를 모라가 짧게 마치자 족장이 말했다. "이 사람이 다리를 놓았소. 이제 우리 아이와 당신들 아이를 맺어 줍시다."',
  'event.reed_lake_marriage.say.kern': '피가 섞인 불가끼리는 창을 들지 않는 법입니다.',
  'event.reed_lake_marriage.say.rokan': '우리 아이를 남의 불가에 줄 수 없다.',
  'event.reed_lake_marriage.opt.accept': '혼인을 받아들인다',
  'event.reed_lake_marriage.opt.accept.cost': '잔치에 식량 40kg · 갈대호수와 동맹을 맺음 · 결속이 조금 오름 (평소만큼까지)',
  'event.reed_lake_marriage.opt.accept.cost.full': '잔치에 식량 40kg · 갈대호수와 동맹을 맺음 · 결속은 더 오르지 않음',
  'event.reed_lake_marriage.opt.postpone': '아직은 미룬다',
  'event.reed_lake_marriage.opt.postpone.cost': '사이가 조금 식음 · 다음 해에 다시 청할 수 있음',
  'event.reed_lake_marriage.res.postpone': '갈대호수의 족장은 젊은이들을 데리고 돌아갔다. 내년에 다시 묻겠다고 했다.',
  // 모라 데리러 가기
  'event.mora_fetch.title': '호숫가의 모라',
  'event.mora_fetch.lead': '갈대호수에서 소식이 왔다.',
  'event.mora_fetch.text': '갈대호수에서 온 사람이 모라의 소식을 전했다. 모라는 호숫가에서 틀을 짜며 지내는데, 저녁이면 강 위쪽을 오래 바라본다고 했다.',
  'event.mora_fetch.say.artisan': '스승님 자리는 비워 뒀어요. 연장도 그대로…',
  'event.mora_fetch.say.rokan': '제 발로 간 사람이다. 데리러 갈 것 없다.',
  'event.mora_fetch.opt.fetch': '데리러 간다',
  'event.mora_fetch.opt.fetch.cost': '가죽 2장 · 모라가 돌아와 손재주 자리를 되찾음 · 제카는 다시 곁에서 배움',
  'event.mora_fetch.opt.fetch.lock': '가죽이 2장 있어야 한다',
  'event.mora_fetch.opt.leave': '그곳에 둔다',
  'event.mora_fetch.opt.leave.cost': '모라는 돌아오지 않음 · 갈대호수와 사이가 깊어짐',
  'event.mora_fetch.res.leave': '모라에게는 잘 지내라는 말만 전했다. 갈대호수 사람들은 그 말을 고맙게 받아 갔다.',
  // ② 교역 (마을 일)
  'policy.reed_lake_barter.name': '갈대호수와 교역',
  'policy.reed_lake_barter.summary': '2~3명이 가죽을 메고 갈대호수에 가서 말린 물고기와 바꿔 온다.',
  'policy.reed_lake_barter.brief': '가죽을 물고기와 바꾼다.',
  'policy.reed_lake_barter.cost': '가죽 3장 · 말린 물고기 약 100kg과 버드나무 껍질을 받음 · 2~3명이 한 계절 빠짐',
  'nar.village_barter.1': '가죽 꾸러미를 멘 사람들이 갈대호수로 내려갔다. 돌아오는 등에는 말린 물고기가 가득했다.',
  'line.reed_lake_trade_begins': '이제 갈대호수와 물건이 오가는 길이 트였다.',
  // 연대기
  'chron.reed_lake_summer_met': '갈대호수 사람들이 처음 찾아와 물건을 바꿨다.',
  'chron.reed_lake_reunion': '한때 돌려보냈던 갈대호수 사람들과 다시 손을 잡았다.',
  'chron.reed_lake_repaid': '갈대호수 사람들에게 빼앗았던 물고기 값을 갚았다.',
  'chron.reed_lake_trade_begins': '갈대호수와 물건을 바꾸러 오가는 길이 트였다.',
  'chron.reed_lake_marriage': '{tribe:은} 갈대호수의 족장이 청한 혼인을 받아들였다.',
  // 혼인 잔치 (장면)
  'arc.reed_lake_wedding.feast': '갈대호수 사람들이 물고기와 갈대 자리를 메고 와 혼인 잔치를 열었다. 두 불가의 노래가 섞여 밤늦도록 이어졌다.',
  'chron.arc.reed_lake_wedding.feast': '{tribe:은} 갈대호수 사람들과 혼인 잔치를 열어 한 집안이 되었다.',
};
