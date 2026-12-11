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

import type { Condition, Effect, EventDef, Narrative, PolicyTemplate, PowerTerm, StoryArcDef } from '../../../engine';
import { commonBalance } from '../../balance';
import { ch1Balance, ch1MarshFight } from './balance';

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

const reedLakeEvents: EventDef[] = [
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

const reedLakeNarratives: Narrative[] = [{ id: 'village_barter', variants: [{ text: 'nar.village_barter.1' }] }];

/** 혼인 잔치 (장면만, 자리 없는 이웃 줄기): 혼인을 받은 다음 턴 첫 진행 단계의 서술 속 */
const reedLakeArcs: StoryArcDef[] = [
  {
    id: 'reed_lake_wedding',
    trial: TRIAL,
    kind: 'neighbor',
    opens: [{ type: 'neighbor', id: RL, stage: ['wed'] }],
    stages: [{ id: 'feast', type: 'scene', text: 'arc.reed_lake_wedding.feast', chronicle: 'chron.arc.reed_lake_wedding.feast' }],
  },
];

const reedLakeKo: Record<string, string> = {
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

// ───────────── 늪가 5-B → 복종 · 산하 (또는 적) (S2-e-3, docs/plan/s2-e.md §4 — 모두 시험 문장) ─────────────
//   ① 요구 marsh_demand (만나지 않음 · 가을 · 겨울 · 넘침이면 게임 달 demandFromMonth부터, 넘침 없이도 unmetByMonth부터)
//      나눈다 → 단계 owed → ② 누이 marsh_sister → 함께 살자 → 단계 joining → ③ 산하 장면(줄기 marsh_joining, 사이 vassal)
//                                            └ 빚만 받는다 → 단계 repaid → 4턴 뒤 누이가 다시
//      쫓아낸다 · 울타리 안 · 맞섬에서 짐 → 단계 grudge → 약탈 marsh_raid (다음 턴부터) → 복수 이김 → 복종 / 참는다 · 두 번 짐 → 적
//      맞선다 이김 → 사이 subject (복종)
//   적 → 4턴마다 위협 marsh_raid, 이기면 복종 — 막다른 길 없음 (결정 5)
// 판정 (§B5.4, 2026-12-11 사용자): 힘 = 성인 × 0.5 + 결속(단단함 +2 · 무너짐 −1) + 이번 계절 망보기 +2 + 칸 몫 − 늪가 숨은 힘(8~10), 난이도 0.
// 숨은 힘을 밝히는 길(정찰 · 이웃 소식)은 아직 없다 → 위험 단서 "결과를 알 수 없다" (S4b)

const TRIAL_MF = 'S2-e-3 시험 문장 · 늪가 5-B (S4b에서 다듬는다)';
const MF = 'marsh_folk';
const mf = ch1MarshFight;
const bandMin = (id: string) => commonBalance.ui.cohesionBands.find((b) => b.id === id)!.min;
const techDone = (id: string): Condition => ({ type: 'tech', id, status: ['done'] });
const fenceDone: Condition = { type: 'any', of: [techDone('cave_fortify'), techDone('camp_fortify')] };
/** 복수에서 진 횟수 (enemyAfterLosses번이면 적) */
const RAID_LOSSES = 'marsh_raid_losses';

/** 싸움의 힘: 성인 몫 · 결속 · 이번 계절 망보기 · 칸 몫 − 늪가의 숨은 힘 */
const fightPower = (bonus: number): PowerTerm[] => [
  { src: 'adults', weight: mf.adultsWeight },
  { src: 'when', when: [{ type: 'cohesion', min: bandMin('firm') }], value: mf.cohesion.firm },
  { src: 'when', when: [{ type: 'not', of: { type: 'cohesion', min: bandMin('shaky') } }], value: mf.cohesion.broken },
  { src: 'when', when: [{ type: 'flag', id: 'watch', sinceMonths: { max: mf.watchMonths } }], value: mf.watch },
  { src: 'neighbor', id: MF, weight: -1 },
  ...(bonus ? [{ src: 'const' as const, value: bonus }] : []),
];
/** 늪가의 힘을 알 길이 없다 (게임 달은 1부터라 이 조건은 맞지 않는다 — 정찰은 S4b) */
const marshUnknown = [{ id: 'marsh_strength', knownWhen: [{ type: 'month' as const, max: 0 }] }];

const anyAdult = { anyone: { band: ['adult' as const], ailing: false }, pick: 'random' as const };
const hurt: Effect = { type: 'injure', who: anyAdult, ailment: 'stab', severity: 2 };
const maybeHurt: Effect = { type: 'random', outcomes: [{ weight: 1, effects: [] }, { weight: 1, effects: [hurt] }] };
const killed: Effect = { type: 'death', who: { anyone: { band: ['adult'], ailing: false, isChief: false }, pick: 'random' }, cause: 'fight' };
const maybeKilled: Effect = { type: 'random', outcomes: [{ weight: 1, effects: [] }, { weight: 1, effects: [killed] }] };
/** 부상 1~3 */
const hurtOneToThree: Effect[] = [hurt, { type: 'random', outcomes: [{ weight: 1, effects: [] }, { weight: 1, effects: [hurt] }, { weight: 1, effects: [hurt, hurt] }] }];
const subdued = (key: string): Effect[] => [
  { type: 'neighbor', id: MF, met: true, standing: 'subject', stage: 'subject' },
  { type: 'chronicle', key, importance: 65 },
];

/** 맞선다 · 멀리서 겁주기 (요구 ①) */
const demandFight = (bonus: number) => ({
  power: fightPower(bonus),
  difficulty: 0,
  hidden: marshUnknown,
  outcomes: {
    triumph: { narrative: 'marsh_fight_won', effects: [...subdued('chron.marsh_subject'), { type: 'cohesion', delta: 3 }] as Effect[] },
    success: { narrative: 'marsh_fight_won', effects: [...subdued('chron.marsh_subject'), { type: 'cohesion', delta: 3 }] as Effect[] },
    costly: { narrative: 'marsh_fight_costly', effects: [...subdued('chron.marsh_subject'), hurt, maybeHurt] },
    failure: {
      narrative: 'marsh_fight_lost',
      effects: [...hurtOneToThree, { type: 'foodLoss', share: mf.food.lost }, { type: 'neighbor', id: MF, met: true, grudge: 2, stage: 'grudge' }] as Effect[],
    },
    disaster: {
      narrative: 'marsh_fight_routed',
      effects: [
        killed,
        maybeKilled,
        hurt,
        hurt,
        { type: 'foodLoss', share: mf.food.routed },
        { type: 'neighbor', id: MF, met: true, grudge: 3, stage: 'grudge' },
        { type: 'chronicle', key: 'chron.marsh_routed', importance: 60 },
      ] as Effect[],
    },
  },
});

/** 복수에서 짐: 원한 +1, 진 횟수 +1, enemyAfterLosses번이면(또는 이미 적이면) 적, 아니면 원한 단계 그대로 */
const raidLost: Effect[] = [
  { type: 'counter', id: RAID_LOSSES, delta: 1 },
  {
    type: 'if',
    when: [{ type: 'any', of: [{ type: 'counter', id: RAID_LOSSES, min: mf.enemyAfterLosses }, { type: 'neighbor', id: MF, standing: ['enemy'] }] }],
    then: [{ type: 'neighbor', id: MF, grudge: 1, standing: 'enemy', stage: 'enemy' }, { type: 'chronicle', key: 'chron.marsh_enemy', importance: 55 }],
    else: [{ type: 'neighbor', id: MF, grudge: 1, stage: 'grudge' }],
  },
];

/** 요구가 오는 때: 만나지 않았고, 넘침이면 게임 달 demandFromMonth부터 가을 · 겨울, 넘침이 없어도 게임 달 fromMonth부터 그 계절들에
 *  (2026-12-11 사용자: 넘침 없는 요구를 3년차 여름부터 — 겨울 직전에 식량을 내줘 분열이 오르는 것을 피함, §8 Q2 이 부분만 바꿈) */
export function marshDemandWhen(fromMonth: number, seasons: readonly string[]): Condition[] {
  return [
    { type: 'neighbor', id: MF, met: false },
    { type: 'month', min: mf.demandFromMonth },
    {
      type: 'any',
      of: [
        { type: 'all', of: [{ type: 'overflow' }, { type: 'season', in: ['autumn', 'winter'] }] },
        { type: 'all', of: [{ type: 'month', min: fromMonth }, { type: 'season', in: [...seasons] as never }] },
      ],
    },
  ];
}
/** 저장분이 넘치지 않을 때의 나눔 = 사냥터를 나눠 줌 (e-3b, 2026-12-11 사용자): 다음 턴부터 계절 턴 ch1MarshFight.huntGrounds.turns번 동안
 *  사냥 전략으로 잡는 수 × (1 − cut). 이번 계절 남은 달은 세지 않는다. 깃발은 누이 본문(사냥터 빚)에 쓴다 */
export function marshGroundsEffects(cut: number): Effect[] {
  return [
    { type: 'flag', id: 'marsh_hunting_grounds', set: true },
    { type: 'modifier', mod: { stat: 'yield.hunt', op: 'mul', value: 1 - cut }, turns: mf.huntGrounds.turns },
  ];
}
/** 나눔: 넘친 몫(넘침 기준 일치를 넘는 식량)의 절반, 다만 적어도 minDays일치 (2026-12-11 사용자) */
export function marshShareEffect(minDays: number): Effect {
  return { type: 'foodLoss', share: mf.food.share, keepDays: nb.overflow.minDays, minDays };
}

/** 요구의 사냥터 얼굴: 지금 저장분이 넘침 기준(30일치)보다 적다 */
const noSurplus: Condition = { type: 'not', of: { type: 'foodDays', min: nb.overflow.minDays } };

const marshEvents: EventDef[] = [
  {
    // ① 늪가의 요구 (갈림길, §9): 처음 만나는 일. 어느 선택이든 만남(확장 ①)
    id: 'marsh_demand',
    trial: TRIAL_MF,
    scope: 'neighbor',
    neighbor: MF,
    slots: ['mid'],
    when: marshDemandWhen(nb.unmetByMonth[MF]!, mf.unmetSeasons),
    weight: 10,
    cooldown: 0,
    once: true,
    scene: { bg: '{camp}', subjects: ['sub.strangers', 'sub.hunters'], overlay: '{weather}' },
    // 두 얼굴 (e-3b): 저장분이 넘치면(넘침 기준 일치 이상) 식량의 절반, 아니면 사냥터를 나눠 달라 (DESIGN §C7 늪가: 사냥터가 잠겨 굶주림).
    // 넘침 표시(overflow)는 이웃 사건이 열릴 때 지워지므로(markNeighborVisit) 지금 저장분으로 고른다
    textVariants: [{ when: [noSurplus], key: 'event.marsh_demand.text.grounds' }],
    speakers: [
      { who: { seat: 'seed' }, line: 'event.marsh_demand.say.asha' },
      { who: { seat: 'hunt_leader' }, line: 'event.marsh_demand.say.rokan' },
      { who: { seat: 'elder' }, line: 'event.marsh_demand.say.kern' },
    ],
    options: [
      {
        id: 'share', tags: ['share'],
        hint: 'sure',
        effects: [
          marshShareEffect(mf.shareMinDays),
          { type: 'neighbor', id: MF, met: true, favor: 2, stage: 'owed' },
          // 식량 얼굴은 저장분이 넘침 기준 이상일 때만 보이므로 늘 넘친 몫이 있다 (e-3b — 넘친 몫이 없을 때의 문장은 뺌)
          { type: 'line', key: 'event.marsh_demand.res.share', params: { kg: '$lost' } },
          { type: 'chronicle', key: 'chron.marsh_shared', importance: 50 },
        ],
      },
      {
        // 사냥터 얼굴 (넘침이 없을 때 "반을 나눠 준다" 대신). 태그 share 그대로
        id: 'share_grounds', tags: ['share'],
        hint: 'sure',
        shownWhen: [noSurplus],
        replaces: 'share',
        effects: [
          ...marshGroundsEffects(mf.huntGrounds.cut),
          { type: 'neighbor', id: MF, met: true, favor: 2, stage: 'owed' },
          { type: 'line', key: 'event.marsh_demand.res.share_grounds' },
          { type: 'chronicle', key: 'chron.marsh_shared_grounds', importance: 50 },
        ],
      },
      {
        // 쫓아냄은 남과 거리 두기이기도 하다 (aloof: 로칸 좋아함 · 아샤 싫어함, 로칸이 권하는 쪽)
        id: 'drive_off', tags: ['confront', 'aloof'],
        hint: 'fair',
        effects: [
          { type: 'cohesion', delta: -1 },
          { type: 'neighbor', id: MF, met: true, grudge: 1, stage: 'grudge' },
          { type: 'line', key: 'event.marsh_demand.res.drive_off' },
        ],
      },
      { id: 'confront', tags: ['confront'], effects: [], activity: demandFight(0) },
      // 멀리서 겁주기(투창기가 있으면 "맞선다" 대신, 몫 ch1MarshFight.spear)는 투창기가 아직 '준비 중' 칸(tech.planned)이라 넣지 않았다 —
      // 칸이 생기면(S4a) { id: 'spear', tags: ['confront', 'weapon'], shownWhen: [투창기 칸 done], replaces: 'confront', activity: demandFight(mf.spear) } (later.md)
      {
        // 굴 · 야영지 다지기가 있을 때만. 죽음은 없고 이겨도 복종이 아니다 (물러남 — 피해 줄이기). 태그 hold: 케른 좋아함 · 로칸 싫어함
        id: 'fence', tags: ['hold'],
        shownWhen: [fenceDone],
        effects: [],
        activity: {
          power: fightPower(mf.fence),
          difficulty: 0,
          hidden: marshUnknown,
          outcomes: {
            triumph: { narrative: 'marsh_fence_held', effects: [{ type: 'neighbor', id: MF, met: true, grudge: 1, stage: 'grudge' }] },
            success: { narrative: 'marsh_fence_held', effects: [{ type: 'neighbor', id: MF, met: true, grudge: 1, stage: 'grudge' }] },
            costly: { narrative: 'marsh_fence_costly', effects: [maybeHurt, { type: 'foodLoss', share: mf.food.fenceCostly }, { type: 'neighbor', id: MF, met: true, grudge: 1, stage: 'grudge' }] },
            failure: { narrative: 'marsh_fence_lost', effects: [hurt, { type: 'foodLoss', share: mf.food.fenceLost }, { type: 'neighbor', id: MF, met: true, grudge: 1, stage: 'grudge' }] },
            disaster: { narrative: 'marsh_fence_lost', effects: [hurt, maybeHurt, { type: 'foodLoss', share: mf.food.fenceRouted }, { type: 'neighbor', id: MF, met: true, grudge: 1, stage: 'grudge' }] },
          },
        },
      },
    ],
  },
  {
    // ② 늪가 족장의 누이 (갈림길): 나눈 다음 턴부터, 빚만 받았으면 4턴 뒤 다시
    id: 'marsh_sister',
    trial: TRIAL_MF,
    scope: 'neighbor',
    neighbor: MF,
    slots: ['mid'],
    when: [
      { type: 'neighbor', id: MF, met: true, standing: ['none', 'debt'] },
      {
        type: 'any',
        of: [
          { type: 'neighbor', id: MF, stage: ['owed'], since: { min: 1 } },
          { type: 'neighbor', id: MF, stage: ['repaid'], since: { min: nb.reunionTurns } },
        ],
      },
    ],
    weight: 6,
    cooldown: 0,
    scene: { bg: '{camp}', subjects: ['sub.strangers', 'sub.fire_circle'], overlay: '{weather}' },
    textVariants: [
      { when: [{ type: 'neighbor', id: MF, stage: ['repaid'] }], key: 'event.marsh_sister.text.again' },
      { when: [{ type: 'flag', id: 'marsh_hunting_grounds' }], key: 'event.marsh_sister.text.grounds' },
    ],
    speakers: [
      { who: { seat: 'elder' }, line: 'event.marsh_sister.say.kern' },
      { who: { seat: 'hunt_leader' }, line: 'event.marsh_sister.say.rokan' },
    ],
    options: [
      {
        id: 'live_together', tags: ['adopt'],
        hint: 'sure',
        effects: [
          { type: 'food', kind: 'dried_meat', kg: -40 },
          { type: 'neighbor', id: MF, standing: 'debt', stage: 'joining' },
          { type: 'line', key: 'event.marsh_sister.res.live_together' },
        ],
      },
      {
        // 받을 것만 받는다 = 거리 두기 (로칸이 권하는 쪽, aloof)
        id: 'take_debt', tags: ['aloof'],
        hint: 'sure',
        effects: [
          { type: 'goods', id: 'hide', delta: 3 },
          { type: 'goods', id: 'willow_bark', delta: 2 },
          { type: 'neighbor', id: MF, standing: 'debt', stage: 'repaid' },
          { type: 'flag', id: 'opportunity.marsh_kept_apart', set: true },
          { type: 'line', key: 'event.marsh_sister.res.take_debt' },
        ],
      },
    ],
  },
  {
    // 약탈 · 위협 (큰 위기, §9): 원한이면 다음 턴부터(약탈 얼굴), 적이면 4턴마다(위협 얼굴). 이기면 복종
    id: 'marsh_raid',
    trial: TRIAL_MF,
    scope: 'neighbor',
    neighbor: MF,
    slots: ['mid'],
    when: [
      {
        type: 'any',
        of: [
          { type: 'neighbor', id: MF, stage: ['grudge'], since: { min: 1 } },
          { type: 'neighbor', id: MF, standing: ['enemy'], since: { min: nb.reunionTurns } },
        ],
      },
    ],
    weight: 6,
    cooldown: 0,
    scene: { bg: '{camp}', subjects: ['sub.strangers', 'sub.hunters'], overlay: 'ov.night' },
    textVariants: [{ when: [{ type: 'neighbor', id: MF, standing: ['enemy'] }], key: 'event.marsh_raid.text.enemy' }],
    speakers: [
      { who: { seat: 'hunt_leader' }, line: 'event.marsh_raid.say.rokan' },
      { who: { seat: 'elder' }, line: 'event.marsh_raid.say.kern' },
    ],
    options: [
      {
        id: 'avenge', tags: ['confront'],
        effects: [],
        activity: {
          power: fightPower(0),
          difficulty: 0,
          hidden: marshUnknown,
          outcomes: {
            triumph: { narrative: 'marsh_fight_won', effects: [...subdued('chron.marsh_subject_raid'), { type: 'cohesion', delta: 3 }] as Effect[] },
            success: { narrative: 'marsh_fight_won', effects: [...subdued('chron.marsh_subject_raid'), { type: 'cohesion', delta: 3 }] as Effect[] },
            costly: { narrative: 'marsh_fight_costly', effects: [...subdued('chron.marsh_subject_raid'), hurt, maybeHurt] },
            failure: { narrative: 'marsh_fight_lost', effects: [...hurtOneToThree, { type: 'foodLoss', share: mf.food.lost }, ...raidLost] as Effect[] },
            disaster: { narrative: 'marsh_fight_routed', effects: [killed, maybeKilled, hurt, hurt, { type: 'foodLoss', share: mf.food.routed }, ...raidLost] as Effect[] },
          },
        },
      },
      {
        id: 'endure', tags: ['yield'],
        hint: 'sure',
        effects: [
          { type: 'firewood', kg: -mf.endureFirewoodKg },
          { type: 'foodLoss', share: mf.food.endure },
          { type: 'if', when: [{ type: 'neighbor', id: MF, standing: ['enemy'] }], then: [], else: [{ type: 'chronicle', key: 'chron.marsh_enemy', importance: 55 }] },
          { type: 'neighbor', id: MF, standing: 'enemy', stage: 'enemy' },
          { type: 'line', key: 'event.marsh_raid.res.endure' },
        ],
      },
    ],
  },
];

const marshNarratives: Narrative[] = [
  { id: 'marsh_fight_won', variants: [{ text: 'nar.marsh_fight_won.1' }] },
  { id: 'marsh_fight_costly', variants: [{ text: 'nar.marsh_fight_costly.1' }] },
  { id: 'marsh_fight_lost', variants: [{ text: 'nar.marsh_fight_lost.1' }] },
  { id: 'marsh_fight_routed', variants: [{ text: 'nar.marsh_fight_routed.1' }] },
  { id: 'marsh_fence_held', variants: [{ text: 'nar.marsh_fence_held.1' }] },
  { id: 'marsh_fence_costly', variants: [{ text: 'nar.marsh_fence_costly.1' }] },
  { id: 'marsh_fence_lost', variants: [{ text: 'nar.marsh_fence_lost.1' }] },
];

/** ③ 산하 (장면만, 자리 없는 이웃 줄기): 누이와 함께 살자고 한 다음 턴 첫 진행 단계의 서술 속. 늪가 족장의 불만 깃발(뒤 사건은 S4b) */
const marshArcs: StoryArcDef[] = [
  {
    id: 'marsh_joining',
    trial: TRIAL_MF,
    kind: 'neighbor',
    opens: [{ type: 'neighbor', id: MF, stage: ['joining'] }],
    stages: [
      {
        id: 'join',
        type: 'scene',
        text: 'arc.marsh_joining.join',
        chronicle: 'chron.arc.marsh_joining.join',
        effects: [
          { type: 'neighbor', id: MF, standing: 'vassal', stage: 'vassal' },
          { type: 'flag', id: 'marsh_chief_resents', set: true },
        ],
      },
    ],
  },
];

const marshKo: Record<string, string> = {
  // ① 요구
  'event.marsh_demand.title': '늪가의 요구',
  'event.marsh_demand.lead': '북동쪽 늪에서 낯선 무리가 나왔다.',
  'event.marsh_demand.text': '북동쪽 늪에서 말이 다른 사람들이 창을 끌고 나왔다. 늪가의 족장이 우리 식량 더미를 가리키며 손바닥을 반으로 갈랐다. 모두 굶주린 눈이었다.',
  'event.marsh_demand.text.grounds': '북동쪽 늪에서 말이 다른 사람들이 창을 끌고 나왔다. 늪가의 족장이 우리 사냥터를 가리키더니 제 가슴을 두드렸다. 늪 쪽 짐승이 다 떠난 모양이었다.',
  'event.marsh_demand.say.asha': '굶는 아이는 어느 불가에서나 같아요.',
  'event.marsh_demand.say.rokan': '창을 들면 고개를 숙일 것이다.',
  'event.marsh_demand.say.kern': '피를 보면 그 피가 언젠가 다시 찾아옵니다.',
  'event.marsh_demand.opt.share': '반을 나눠 준다',
  'event.marsh_demand.opt.share.cost': '넘치는 식량의 절반 · 늪가와 사이가 트임 · 나중에 빚을 갚으러 올 수 있음',
  'event.marsh_demand.opt.drive_off': '쫓아낸다',
  'event.marsh_demand.opt.drive_off.cost': '결속 −1 · 늪가에 원한이 남음 · 약탈하러 올 수 있음',
  'event.marsh_demand.opt.confront': '맞선다',
  'event.marsh_demand.opt.confront.cost': '이기면 늪가가 고개를 숙임 · 지면 다치거나 죽는 사람이 나오고 식량을 잃음',
  'event.marsh_demand.opt.fence': '울타리 안에서 버틴다',
  'event.marsh_demand.opt.fence.cost': '죽는 사람은 없음 · 늪가는 물러나지만 원한이 남음 · 식량을 빼앗길 수 있음',
  'event.marsh_demand.opt.share_grounds': '사냥터를 나눠 준다',
  'event.marsh_demand.opt.share_grounds.cost': '1년 동안 사냥이 줄어듦 · 늪가와 사이가 트임 · 나중에 빚을 갚으러 올 수 있음',
  'event.marsh_demand.res.share_grounds': '사냥꾼들이 마지못해 강 위쪽 골짜기를 손으로 그어 보였다. 늪가의 족장은 그 선을 오래 바라보더니 고개를 끄덕였다. 한동안 그 골짜기의 사슴은 늪가 사람들의 몫이다.',
  'event.marsh_demand.res.share': '넘치던 식량 {kg}kg이 늪으로 건너갔다. 늪가의 족장은 그제야 처음으로 고개를 끄덕였다.',
  'event.marsh_demand.res.drive_off': '늪가 사람들은 창끝을 끌며 늪으로 돌아갔다. 늪가의 족장은 떠나기 전에 우리 불가를 오래 노려보았다.',
  // ② 누이
  'event.marsh_sister.title': '늪가 족장의 누이',
  'event.marsh_sister.lead': '늪 쪽에서 한 여인이 혼자 걸어왔다.',
  'event.marsh_sister.text': '늪가 족장의 누이가 가죽 꾸러미와 약초 다발을 지고 혼자 왔다. 누이는 몸짓으로 지난번 식량을 갚으러 왔다고 했다. 그러고는 우리 불가를 한참 바라보았다.',
  'event.marsh_sister.text.grounds': '늪가 족장의 누이가 가죽 꾸러미와 약초 다발을 지고 혼자 왔다. 누이는 몸짓으로 사냥터를 나눠 준 빚을 갚으러 왔다고 했다. 그러고는 우리 불가를 한참 바라보았다.',
  'event.marsh_sister.text.again': '늪가 족장의 누이가 또 혼자 왔다. 이번에도 가죽과 약초를 내려놓고, 우리 불가 곁에 오래 앉아 있었다.',
  'event.marsh_sister.say.kern': '한 불가에 앉으면 남이 아닙니다.',
  'event.marsh_sister.say.rokan': '받을 것만 받자. 남의 사람까지 떠안을 것 없다.',
  'event.marsh_sister.opt.live_together': '함께 살자고 한다',
  'event.marsh_sister.opt.live_together.cost': '맞이 잔치에 식량 40kg · 다음 계절 늪가가 우리 불가 아래로 들어옴',
  'event.marsh_sister.opt.take_debt': '빚만 받는다',
  'event.marsh_sister.opt.take_debt.cost': '가죽 3장과 버드나무 껍질 2묶음을 받음 · 누이는 나중에 다시 올 수 있음',
  'event.marsh_sister.res.live_together': '누이는 한참 말이 없다가 늪 쪽을 가리키고, 다시 우리 불가를 가리켰다. 다음 계절에 모두 데려오겠다는 뜻이었다.',
  'event.marsh_sister.res.take_debt': '누이는 꾸러미를 내려놓고 늪으로 돌아갔다. 가는 길에 몇 번이나 뒤를 돌아보았다.',
  // 약탈 · 위협
  'event.marsh_raid.title': '늪가 사람들의 습격',
  'event.marsh_raid.lead': '밤사이 저장해 둔 자루가 줄었다.',
  'event.marsh_raid.text': '늪가 사람들이 밤을 틈타 다시 왔다. 저장해 둔 고기 자루가 몇 개 없어졌고, 늪 쪽 풀숲에서 창끝이 번뜩였다.',
  'event.marsh_raid.text.enemy': '늪가 사람들이 늪가에 줄지어 서서 창으로 땅을 두드렸다. 늪가의 족장이 우리 불가 쪽을 가리키며 무어라 외쳤다. 말은 몰라도 뜻은 분명했다.',
  'event.marsh_raid.say.rokan': '또 물러서면 다음엔 아이들을 노릴 것이다.',
  'event.marsh_raid.say.kern': '싸움은 겨울을 넘기지 못하게 합니다.',
  'event.marsh_raid.opt.avenge': '복수한다',
  'event.marsh_raid.opt.avenge.cost': '이기면 늪가가 고개를 숙임 · 지면 다치거나 죽는 사람이 나오고 원한이 깊어짐',
  'event.marsh_raid.opt.endure': '참는다',
  'event.marsh_raid.opt.endure.cost': '장작 80kg · 식량의 15% · 늪가와 적이 됨',
  'event.marsh_raid.res.endure': '우리 사람들은 창을 내려놓았다. 늪가 사람들은 장작과 식량을 메고 느긋하게 늪으로 돌아갔다.',
  // 싸움 서술
  'nar.marsh_fight_won.1': '창을 든 우리 사람들이 앞으로 나서자 늪가 사람들이 먼저 물러섰다. 늪가의 족장은 창을 땅에 꽂고 고개를 숙였다.',
  'nar.marsh_fight_costly.1': '창이 몇 번 부딪친 끝에 늪가 사람들이 물러섰다. 우리 쪽에도 피를 흘린 사람이 있었지만, 늪가의 족장은 고개를 숙였다.',
  'nar.marsh_fight_lost.1': '늪가 사람들의 창이 더 많았다. 우리 사람들은 상처를 안고 물러섰고, 늪가 사람들은 식량 자루를 메고 늪으로 사라졌다.',
  'nar.marsh_fight_routed.1': '싸움은 짧고 사나웠다. 우리 불가는 사람을 잃었고, 늪가 사람들은 식량 자루를 절반이나 메고 갔다.',
  'nar.marsh_fence_held.1': '모두 울타리 안으로 들어가 불을 높였다. 늪가 사람들은 밤새 둘레를 돌다가 새벽에 늪으로 물러갔다.',
  'nar.marsh_fence_costly.1': '울타리 틈으로 창이 몇 번 들어왔다. 늪가 사람들은 바깥에 둔 자루 몇 개를 들고 물러갔다.',
  'nar.marsh_fence_lost.1': '울타리 한쪽이 무너졌다. 다친 사람을 안으로 끌어들이는 사이 늪가 사람들이 식량 자루를 메고 늪으로 사라졌다.',
  // ③ 산하 (장면)
  'arc.marsh_joining.join': '늪가 사람들이 누이를 앞세우고 우리 불가 아래로 들어왔다. 늪가의 족장은 끝까지 맨 뒤에 서 있었다.',
  'chron.arc.marsh_joining.join': '{tribe:은} 늪가 사람들을 불가 아래로 받아들였다.',
  // 연대기
  'chron.marsh_shared_grounds': '{tribe:은} 굶주린 늪가 사람들에게 사냥터 한 자락을 나눠 주었다.',
  'chron.marsh_shared': '{tribe:은} 늪가 사람들의 요구에 넘치는 식량을 나누겠다고 답했다.',
  'chron.marsh_subject': '{tribe:은} 창을 들어 늪가 사람들의 고개를 숙이게 했다.',
  'chron.marsh_subject_raid': '{tribe:은} 습격해 온 늪가 사람들을 꺾어 고개를 숙이게 했다.',
  'chron.marsh_routed': '늪가 사람들과 싸워 크게 졌다.',
  'chron.marsh_enemy': '늪가 사람들과 적이 되었다.',
  // 상처 · 죽음
  'ailment.stab': '창에 찔린 상처',
  'ailment.stab.effect': '한동안 일하지 못한다.',
  'cause.stab': '창에 찔린 상처',
  'cause.fight': '싸움',
};

export const ch1NeighborEvents: EventDef[] = [...reedLakeEvents, ...marshEvents];
export const ch1NeighborNarratives: Narrative[] = [...reedLakeNarratives, ...marshNarratives];
export const ch1NeighborArcs: StoryArcDef[] = [...reedLakeArcs, ...marshArcs];
export const ch1NeighborsKo: Record<string, string> = { ...reedLakeKo, ...marshKo };
