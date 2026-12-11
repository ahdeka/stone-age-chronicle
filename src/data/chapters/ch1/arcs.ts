// 1장 여러 턴 줄기 (DESIGN.md §C6.3 · docs/story/arcs.md, S2-d)
//
// S2-d-3: 등 돌림 줄기 둘의 ① · ② (시험 문장) — 로칸 1-A 북쪽으로 (요구 → 떠남), 모라 3-B 갈대호수로 (발길 → 떠나겠다).
//   열림 (결정 (b), 2026-12-03): 등 돌림에 닿음 (1년차 한 판정 · 2년차부터 두 판정), 또는 서운함에 두 판정 머묾 + 줄기별 계기 (턴 셈).
//   되돌릴 길 (arcs.md §0.4): 떠나기 전에 관계가 보통 이상으로 돌아오거나 줄기의 길(약속한 봄 사냥 · 연구에 박차)을 고르면 화해로 닫힌다.
//   ③ 이후(소식 · 귀환 · 동맹)는 S4b · S2-e.
// S2-d-2: 케른의 마지막 겨울 (arcs.md 4-B, 경고 줄기) — 경고 1 기침 · 경고 2 누움 · 겨울 끝의 죽음, 막는 길은 돌보기.
// S2-d-1: 줄기 엔진과 1년차에 나올 수 있는 믿음 줄기 첫 장면 넷(arcs.md 1-B · 2-A · 3-A · 4-A의 ①, 제자 깃발).
//   뒤 단계(앞장 · 싹 · 실패 · 중재 …)와 문장 다듬기는 S4b. 등 돌림 줄기(1-A · 3-B)와 경고 줄기(4-B)는 S2-d-2 · S2-d-3.
// 열림 (arcs.md §0.3, 2026-12-03 결정): 2년차부터는 그 단계에 두 판정 머묾 (조건 bond since = 머문 판정 수).
//   1년차(달 턴)는 그 단계에 닿은 판정에서 바로 열린다 — 1년차 판정 하나가 석 달 = 계절 하나와 같은 길이이고,
//   두 판정이면 1년차에 정이 드는 장면이 0%였다 (S2-d-1 측정). 첫 장면은 다음 달 상순 서술에 나온다.

import type { BondLevel, Condition, EventDef, StoryArcDef } from '../../../engine';

const TRIAL = 'S2-d-1 시험 문장 · 첫 단계만 (S4b에서 뒤 단계와 문장)';

/** 관계 줄기 열림: 1년차는 그 단계에 닿은 판정에서, 2년차부터는 그 단계에 두 판정 머물면 */
export const bondOpens = (seat: string, level: BondLevel): Condition[] => [
  {
    type: 'any',
    of: [
      { type: 'all', of: [{ type: 'turnKind', in: ['month'] }, { type: 'bond', seat, level: [level] }] },
      { type: 'bond', seat, level: [level], since: { min: 2 } },
    ],
  },
];
const trustOpens = (seat: string) => bondOpens(seat, 'trust');

/** 등 돌림 줄기 열림 (S2-d-3, 결정 (b)): 등 돌림에 닿음 (bondOpens), 또는 서운함에 두 판정 머묾 + 줄기별 계기 */
export const turnedOpens = (seat: string, trigger: Condition): Condition[] => [
  { type: 'any', of: [...bondOpens(seat, 'turned'), { type: 'all', of: [{ type: 'bond', seat, level: ['hurt'], since: { min: 2 } }, trigger] }] },
];

/** 떠나기 전에 관계가 보통 이상으로 돌아왔다 (등 돌림 줄기의 화해, arcs.md §0.1) */
const mended = (seat: string): Condition => ({ type: 'bond', seat, level: ['normal', 'follow', 'trust'] });
/** 화해하면 관계는 보통에서 다시 (서운함 · 등 돌림일 때만) */
const mendBond = (seat: string) => [{ type: 'if' as const, when: [{ type: 'bond' as const, seat, level: ['hurt', 'turned'] as BondLevel[] }], then: [{ type: 'bond' as const, seat, to: 'normal' as const }] }];

/** 턴 셈 (S2-d-3): 등 돌림 줄기의 계기. 계절 턴만 센다 ("철") */
export const ch1TurnCounters = [
  // 모라 3-B: 연구를 멈춘 철 (arcs.md 3-B ① "연구를 멈춘 철이 둘 이상") — 쉰다를 고른 철과 연구 목표가 없던 철
  //   (고를 칸이 없어 멈춘 철도 센다: "만들 게 없으면 손이 운다". 관계 셈의 싫어함은 쉰다만 — 고른 것만 센다)
  { id: 'mora_rest_seasons', when: [{ type: 'turnKind', in: ['season'] }, { type: 'research', state: ['rest', 'none'] }] as Condition[] },
  // 로칸 1-A: 사냥을 고르지 않은 철 (사냥꾼을 묶어 둔 철 — characters.md "원정과 큰 사냥을 좋아함", 가정 S2-d-3)
  { id: 'rokan_kept_home', when: [{ type: 'turnKind', in: ['season'] }, { type: 'not', of: { type: 'policy', category: 'hunt' } }] as Condition[] },
];
/** 줄기 계기의 문턱: 그런 철이 둘 이상 */
const TRIGGER_SEASONS = 2;

const TRIAL_TURNED = 'S2-d-3 시험 문장 · ① · ②까지 (S4b에서 뒤 단계와 문장)';
/** 로칸과 함께 떠나는 사냥꾼 (arcs.md 1-A ② "사냥꾼 몇(3~6명)") */
const ROKAN_FOLLOWERS = { match: { band: ['adult' as const], skill: { id: 'hunt', min: 1 }, ailing: false }, count: [3, 6] as [number, number], prefer: 'hunt' };
const rokanLeaves = [{ type: 'depart' as const, who: { actor: 'hero' }, reason: 'north', followers: ROKAN_FOLLOWERS }, { type: 'cohesion' as const, delta: -3 }];
const moraLeaves = [
  { type: 'depart' as const, who: { actor: 'hero' }, reason: 'reed_lake', arc: 'mora_reed_lake' },
  // 갈대호수와의 사이가 크게 오른다
  { type: 'neighbor' as const, id: 'reed_lake', met: true, favor: 3 },
  // 동맹 줄기 한 단계 건너뜀 (S2-e-2, arcs.md 5-A ③): 다음 계절 턴부터 혼인 제안 조건이 맞고, 6달 뒤 데리러 가기 (neighbors.ts)
  { type: 'flag' as const, id: 'mora_sent_reed_lake', set: true },
];

const TRIAL_KERN = 'S2-d-2 시험 문장 (S4b에서 다듬는다)';

export const ch1Arcs: StoryArcDef[] = [
  {
    // 4-B 마지막 겨울 (경고를 무시할 때). 경고 셈은 무시했을 때만 센다 (bonds.ts bondMonthEnd · 위험한 카드), 1년 안에는 1까지.
    //   ① 기침 (경고 2): 알림 하나. 막는 길: 돌보기 (돌보기를 고른 턴 끝에 아프지 않으면 알림 하나가 풀린다)
    //   ② 누움 (경고 3 + 가을 · 겨울): 알림 둘째, 쇠약. 막는 길: 돌보기 + 장작 (장작을 챙기면 경고가 더 쌓이지 않는다)
    //   ③ 죽음: 누운 뒤 처음 맞는 겨울 철의 끝 (2월 정산, 누운 턴의 다음 턴부터)에 알림이 둘 그대로이고 그 턴에 돌보기가 없으면.
    //      누운 턴에는 이미 전략을 고른 뒤라, 알고 나서 고를 턴을 하나는 준다
    //   닫힘: ③을 기다리는 동안 알림이 하나 이하로 풀리면 (돌보기 · 다 먹은 두 턴) "다시 불가에 앉았다"
    // 케른만의 줄기 (holder): 자리를 이은 사람은 잇지 않는다. 죽으면 에루가 서운함으로 잇고(미리 알림 둘 뒤 죽음), 애도 의례로 보통
    id: 'kern_last_winter',
    trial: TRIAL_KERN,
    kind: 'warning',
    seat: 'elder',
    holder: 'kern',
    opens: [{ type: 'bond', seat: 'elder', warnings: { min: 2 } }],
    close: {
      when: [
        { type: 'arc', id: 'kern_last_winter', stage: ['last'] },
        { type: 'bond', seat: 'elder', omens: { max: 1 } },
      ],
      text: 'arc.kern_last_winter.close',
    },
    stages: [
      {
        id: 'cough',
        type: 'scene',
        text: 'arc.kern_last_winter.cough',
        effects: [{ type: 'omen', seat: 'elder', quiet: true }],
        chronicle: 'chron.arc.kern_last_winter.cough',
      },
      {
        id: 'abed',
        type: 'scene',
        text: 'arc.kern_last_winter.abed',
        when: [
          { type: 'bond', seat: 'elder', warnings: { min: 3 } },
          { type: 'season', in: ['autumn', 'winter'] },
        ],
        effects: [
          { type: 'omen', seat: 'elder', quiet: true },
          { type: 'injure', who: { actor: 'hero' }, ailment: 'weak', severity: 2 },
        ],
        chronicle: 'chron.arc.kern_last_winter.abed',
      },
      {
        id: 'last',
        type: 'scene',
        at: 'turnEnd',
        text: 'arc.kern_last_winter.last',
        when: [
          { type: 'monthOfYear', in: ['ice'] },
          { type: 'bond', seat: 'elder', omens: { min: 2 } },
          { type: 'not', of: { type: 'policy', category: 'care' } },
        ],
        effects: [{ type: 'death', who: { actor: 'hero' }, cause: 'weak' }],
      },
    ],
  },
  {
    // 1-A 북쪽으로 (등 돌림): ① 요구 (사건, 2년차 계절 턴 한가운데) → 약속 / 거절
    //   약속 → ② 약속한 봄(다음 봄 초입)에 사냥을 고르지 않으면 사냥꾼 몇과 북쪽으로 떠난다 (broken). 사냥을 고르면 화해로 닫힌다.
    //   거절 → ② 다음 턴 초입에 떠난다 (leave). 사냥 자리는 티르가 잇는다 (보통, 제자 깃발 tir_right_hand면 따름).
    //   계기: 사냥을 고르지 않은 철이 둘 이상. ③ 소식 · ④ 귀환은 S4b (떠난 사람은 departed, 돌아옴 효과 return)
    id: 'rokan_north',
    trial: TRIAL_TURNED,
    kind: 'turned',
    seat: 'hunt_leader',
    holder: 'rokan',
    opens: turnedOpens('hunt_leader', { type: 'counter', id: 'rokan_kept_home', min: TRIGGER_SEASONS }),
    close: {
      when: [
        { type: 'arc', id: 'rokan_north', stage: ['demand', 'broken', 'leave'] },
        {
          type: 'any',
          of: [
            { type: 'all', of: [{ type: 'arc', id: 'rokan_north', stage: ['demand'] }, mended('hunt_leader')] },
            { type: 'all', of: [{ type: 'arc', id: 'rokan_north', stage: ['broken'] }, { type: 'season', in: ['spring'] }, { type: 'policy', category: 'hunt' }] },
          ],
        },
      ],
      text: 'arc.rokan_north.close',
      effects: mendBond('hunt_leader'),
    },
    stages: [
      {
        id: 'demand',
        type: 'event',
        event: 'rokan_demand',
        // 답을 미루는 사이 로칸은 다음 봄을 기다리겠다고 한다 (약속으로 친다)
        passed: { text: 'arc.rokan_north.demand.passed', next: 'broken' },
      },
      {
        id: 'broken',
        type: 'scene',
        text: 'arc.rokan_north.broken',
        when: [{ type: 'season', in: ['spring'] }, { type: 'not', of: { type: 'policy', category: 'hunt' } }],
        effects: rokanLeaves,
        chronicle: 'chron.arc.rokan_north.left',
        next: 'end',
      },
      { id: 'leave', type: 'scene', text: 'arc.rokan_north.leave', effects: rokanLeaves, chronicle: 'chron.arc.rokan_north.left', next: 'end' },
    ],
  },
  {
    // 3-B 갈대호수로 (등 돌림): ① 발길 (장면) → ② 떠나겠다 (사건, 계절 턴 한가운데) → 보낸다 / 붙잡는다
    //   보냄 → 모라가 갈대호수로 떠난다 (손재주 자리는 제카), 갈대호수와 사이가 크게 오른다. 붙잡음 → 로칸과 크게 다툼, 결속 흔들림.
    //   되돌릴 길: ① 뒤 연구에 박차를 고르거나 관계가 보통 이상으로 돌아오면 닫힌다 (기술 바꾸기는 갈대호수 줄기 S2-e · S4a).
    //   계기: 연구를 멈춘 철이 둘 이상 (기술 숨김 선택은 쓰는 사건이 아직 없다)
    id: 'mora_reed_lake',
    trial: TRIAL_TURNED,
    kind: 'turned',
    seat: 'artisan',
    holder: 'mora',
    opens: turnedOpens('artisan', { type: 'counter', id: 'mora_rest_seasons', min: TRIGGER_SEASONS }),
    close: {
      when: [
        { type: 'arc', id: 'mora_reed_lake', stage: ['leave'] },
        { type: 'any', of: [{ type: 'policy', id: 'village_boost' }, mended('artisan')] },
      ],
      text: 'arc.mora_reed_lake.close',
      effects: mendBond('artisan'),
    },
    stages: [
      { id: 'drift', type: 'scene', text: 'arc.mora_reed_lake.drift', chronicle: 'chron.arc.mora_reed_lake.drift' },
      {
        id: 'leave',
        type: 'event',
        event: 'mora_leaving',
        // 답을 듣지 못한 모라는 어느 아침 혼자 떠난다
        passed: { text: 'arc.mora_reed_lake.leave.passed', effects: moraLeaves },
      },
    ],
  },
  {
    // 1-B 족장의 창: ① 로칸이 티르에게 무리를 이끄는 법을 가르친다 → 깃발 tir_right_hand (원정 때 사냥 자리가 비지 않음, S2-d-3)
    id: 'rokan_spear',
    trial: TRIAL,
    kind: 'trust',
    seat: 'hunt_leader',
    opens: trustOpens('hunt_leader'),
    stages: [{ id: 'teach', type: 'scene', text: 'arc.rokan_spear.teach', people: { pupil: 'tir' }, flags: ['tir_right_hand'], chronicle: 'chron.arc.rokan_spear.teach' }],
  },
  {
    // 2-A 첫 수확: ① 아샤가 루마를 제자로 삼는다 → 깃발 ruma_apprentice (따름 잇기, S2-d-2)
    id: 'asha_harvest',
    trial: TRIAL,
    kind: 'trust',
    seat: 'seed',
    opens: trustOpens('seed'),
    stages: [{ id: 'pupil', type: 'scene', text: 'arc.asha_harvest.pupil', people: { pupil: 'ruma' }, flags: ['ruma_apprentice'], chronicle: 'chron.arc.asha_harvest.pupil' }],
  },
  {
    // 3-A 제카의 손: ① 제카가 실패작을 몰래 고쳐 놓는다, 모라가 제자로 삼는다 → 깃발 jeka_apprentice
    id: 'mora_hands',
    trial: TRIAL,
    kind: 'trust',
    seat: 'artisan',
    opens: trustOpens('artisan'),
    stages: [{ id: 'pupil', type: 'scene', text: 'arc.mora_hands.pupil', people: { pupil: 'jeka' }, flags: ['jeka_apprentice'], chronicle: 'chron.arc.mora_hands.pupil' }],
  },
  {
    // 4-A 한 불가: ① 케른이 에루에게 약초와 옛이야기를 가르친다 → 깃발 eru_apprentice
    id: 'kern_hearth',
    trial: TRIAL,
    kind: 'trust',
    seat: 'elder',
    opens: trustOpens('elder'),
    stages: [{ id: 'pupil', type: 'scene', text: 'arc.kern_hearth.pupil', people: { pupil: 'eru' }, flags: ['eru_apprentice'], chronicle: 'chron.arc.kern_hearth.pupil' }],
  },
];

/** 줄기 사건 (scope 'arc', S2-d-3 시험 문장) */
export const ch1ArcEvents: EventDef[] = [
  {
    // 로칸 1-A ①: 다음 봄 원정을 요구한다. 약속 → 다음 봄에 사냥을 골라야 한다 / 거절 → 다음 턴에 떠난다
    id: 'rokan_demand',
    trial: TRIAL_TURNED,
    scope: 'arc',
    slots: ['mid'],
    when: [],
    weight: 1,
    cooldown: 0,
    scene: { bg: '{camp}', subjects: ['sub.hunters'], overlay: '{weather}' },
    speakers: [
      { who: { actor: 'hero' }, line: 'event.rokan_demand.say.rokan' },
      { who: { seat: 'elder' }, line: 'event.rokan_demand.say.elder' },
    ],
    options: [
      {
        id: 'promise',
        hint: 'fair',
        effects: [
          { type: 'flag', id: 'opportunity.rokan_promise', set: true },
          { type: 'bond', seat: 'hunt_leader', tally: 1 },
        ],
        arcNext: 'broken',
      },
      {
        id: 'refuse',
        hint: 'risky',
        tags: ['break_promise'],
        effects: [{ type: 'cohesion', delta: -2 }],
        arcNext: 'leave',
      },
    ],
  },
  {
    // 모라 3-B ②: "갈대호수에 가서 살겠다"
    id: 'mora_leaving',
    trial: TRIAL_TURNED,
    scope: 'arc',
    slots: ['mid'],
    when: [],
    weight: 1,
    cooldown: 0,
    scene: { bg: '{camp}', subjects: ['sub.reeds'], overlay: '{weather}' },
    speakers: [
      { who: { actor: 'hero' }, line: 'event.mora_leaving.say.mora' },
      { who: { seat: 'hunt_leader' }, line: 'event.mora_leaving.say.hunt' },
    ],
    options: [
      { id: 'send', hint: 'sure', tags: ['teach'], effects: moraLeaves, arcNext: 'end' },
      {
        id: 'keep',
        hint: 'fair',
        tags: ['hide_skill'],
        effects: [
          { type: 'line', key: 'arc.mora_reed_lake.quarrel' },
          { type: 'cohesion', delta: -4 },
        ],
        arcNext: 'end',
      },
    ],
  },
];

export const ch1ArcsKo: Record<string, string> = {
  // 로칸 1-A 북쪽으로 (S2-d-3 시험 문장)
  'event.rokan_demand.title': '로칸의 요구',
  'event.rokan_demand.lead': '불가에서 {actor_hero:이} 창을 내려놓았다.',
  'event.rokan_demand.text': '사냥꾼들이 {actor_hero} 뒤에 둘러앉았다. {actor_hero:은} 다음 봄에는 사냥꾼들을 멀리 내보내 달라고 했다. 약속하지 않으면 제 길을 가겠다고 했다.',
  'event.rokan_demand.say.rokan': '사냥꾼은 사냥을 해야 한다. 다음 봄이다. 약속해라.',
  'event.rokan_demand.say.elder': '약속은 무겁습니다. 지킬 수 있는 것만 하십시오.',
  'event.rokan_demand.opt.promise': '다음 봄 사냥을 약속한다',
  'event.rokan_demand.opt.promise.cost': '다음 봄에 사냥 전략을 골라야 함 · 어기면 로칸이 떠남',
  'event.rokan_demand.opt.refuse': '약속하지 않는다',
  'event.rokan_demand.opt.refuse.cost': '결속 −2 · 로칸이 사냥꾼 몇과 떠날 수 있음',
  'arc.rokan_north.demand.passed': '족장이 답을 미루는 사이, {name:은} 다음 봄까지 기다리겠다고 했다.',
  'arc.rokan_north.broken': '약속한 봄이 왔지만 족장은 사냥꾼들을 내보내지 않았다. {name:은} 말없이 창을 챙겼다.',
  'arc.rokan_north.leave': '{name:은} 더 묻지 않았다. 새벽에 창을 챙겨 북쪽 길로 나섰다.',
  'arc.rokan_north.close': '{name:은} 사냥꾼들과 함께 다시 불가에 앉았다. 북쪽 이야기는 더 꺼내지 않았다.',
  'chron.arc.rokan_north.left': '{name:이} 사냥꾼 몇을 데리고 북쪽으로 떠났다.',
  // 모라 3-B 갈대호수로 (S2-d-3 시험 문장)
  'arc.mora_reed_lake.drift': '{name:은} 요즘 자주 갈대호수 쪽으로 사라졌다. 돌아올 때마다 손에 낯선 그물코가 들려 있었다.',
  'arc.mora_reed_lake.close': '{name:이} 다시 작업 자리에 앉았다. 갈대호수 쪽으로 가는 발길이 뜸해졌다.',
  'arc.mora_reed_lake.leave.passed': '답을 듣지 못한 {name:은} 어느 아침 연장 꾸러미를 메고 갈대호수로 떠났다.',
  'arc.mora_reed_lake.quarrel': '로칸이 "남의 솜씨나 탐내는 손"이라고 쏘아붙였다. 모라는 돌날을 내던졌고, 그날 밤 불가는 둘로 갈라 앉았다.',
  'chron.arc.mora_reed_lake.drift': '{name:이} 갈대호수 쪽을 자주 드나들기 시작했다.',
  'event.mora_leaving.title': '갈대호수에 가서 살겠다',
  'event.mora_leaving.lead': '{actor_hero:이} 연장 꾸러미를 묶어 두었다.',
  'event.mora_leaving.text': '{actor_hero:은} 갈대호수 사람들이 물고기 말리는 틀을 어떻게 짜는지 다 보았다고 했다. 여기서는 만들 것이 없다며, 그곳에 가서 살겠다고 했다.',
  'event.mora_leaving.say.mora': '저쪽은 손을 놀리게 해 준다. 여기는… 손이 운다.',
  'event.mora_leaving.say.hunt': '우리 솜씨를 남에게 들고 가겠다는 말이다. 붙잡아라.',
  'event.mora_leaving.opt.send': '보낸다',
  'event.mora_leaving.opt.send.cost': '모라가 떠남 · 손재주 자리는 제카가 이음 · 갈대호수와 사이가 크게 좋아짐',
  'event.mora_leaving.opt.keep': '붙잡는다',
  'event.mora_leaving.opt.keep.cost': '결속 −4 · 모라와 로칸이 크게 다툼',
  // 떠남 · 돌아옴 (S2-d-3, 공통 줄 — 시험 문장)
  'depart.north': '북쪽으로',
  'depart.reed_lake': '갈대호수로',

  'arc.kern_last_winter.cough': '{name:은} 밤마다 불가에서 기침을 했다. 그래도 장작을 아끼라는 말은 하지 않았다.',
  'arc.kern_last_winter.abed': '{name:은} 끝내 자리에 누웠다. 마른 기침 사이로 장작 이야기만 되풀이했다.',
  'arc.kern_last_winter.last': '겨울의 마지막 밤, {name:은} 옛이야기를 처음부터 끝까지 들려주었다. 아침에 보니 불가에 앉은 채 깨어나지 않았다.',
  'arc.kern_last_winter.close': '{name:이} 자리에서 일어나 다시 불가에 앉았다. 기침은 잦아들었다.',
  'chron.arc.kern_last_winter.cough': '{name:이} 기침을 시작했다.',
  'chron.arc.kern_last_winter.abed': '{name:이} 앓아누웠다.',
  'arc.rokan_spear.teach': '{name:은} 저녁마다 {pupil:을} 데리고 나가 바람을 읽는 법과 무리를 둘로 나누는 법을 가르쳤다.',
  'arc.asha_harvest.pupil': '{name:은} 씨앗 주머니 하나를 {pupil}에게 맡겼다. 어느 땅에 묻을지는 둘이 함께 골랐다.',
  'arc.mora_hands.pupil': '{name:이} 버린 돌칼을 {pupil:이} 몰래 다시 갈아 두었다. {name:은} 말없이 그 칼을 제 허리에 찼다.',
  'arc.kern_hearth.pupil': '{name:은} 불가에서 {pupil}에게 약초 이름과 옛이야기의 첫 대목을 하나씩 일러 주었다.',
  'chron.arc.rokan_spear.teach': '{name:이} {pupil}에게 무리를 이끄는 법을 가르치기 시작했다.',
  'chron.arc.asha_harvest.pupil': '{name:이} {pupil:을} 씨앗의 제자로 삼았다.',
  'chron.arc.mora_hands.pupil': '{name:이} {pupil:을} 손재주의 제자로 삼았다.',
  'chron.arc.kern_hearth.pupil': '{name:이} {pupil}에게 약초와 옛이야기를 가르치기 시작했다.',
};
