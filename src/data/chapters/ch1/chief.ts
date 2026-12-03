// 족장 계승 (S2-d-4, DESIGN.md §C6.4 "족장"). 시험 문장 — S4b에서 다듬는다.
//
// 족장이 죽으면 다음 턴 시작(전략 고르기 전)에 엔진이 이 사건을 연다(scope 'scheduled', ChapterDefinition.succession).
// 인물 슬롯은 엔진이 묶는다(engine/people/chief.ts chiefCandidates): 'child' 족장의 어른 자식 · 이름 있는 사람(tir · bar · eru · ruma) ·
// 'eldest' 가장 나이 많은 어른. 선택지는 그 슬롯이 묶였을 때만 보인다(EventOption.actor) — 한 번에 2~3개.
// 선택마다 작은 결과: 관계 셈 ±1(bond tally — 판정 창의 셈에 더함, 단계를 곧바로 옮기지 않음), 핏줄 · 나이 든 이는 결속(평소값까지).
// 다음 사람(티르 · 루마 · 에루)을 족장으로 세우면 그 사람은 조언자 자리를 잇지 못한다(자리 잇기는 족장을 건너뜀) — 대가 문구에 적는다.

import type { EventDef } from '../../../engine';

const TRIAL_CHIEF = 'S2-d-4 계승 사건 · 시험 문장 (S4b에서 다듬음)';

export const ch1SuccessionEvent: EventDef = {
  id: 'chief_succession',
  trial: TRIAL_CHIEF,
  scope: 'scheduled',
  slots: ['briefing'],
  when: [],
  weight: 1,
  cooldown: 0,
  scene: { bg: '{camp}', subjects: ['sub.fire_circle'], overlay: 'ov.night' },
  speakers: [
    { who: { seat: 'elder' }, line: 'event.chief_succession.say.elder' },
    { who: { seat: 'hunt_leader' }, line: 'event.chief_succession.say.hunt' },
  ],
  options: [
    {
      // 핏줄: 결속이 조금 돌아온다 (평소값까지), 어른 자리가 반김
      id: 'child',
      actor: 'child',
      hint: 'sure',
      effects: [
        { type: 'chief', who: { actor: 'child' } },
        { type: 'cohesion', delta: 2, upTo: 'normal' },
        { type: 'bond', seat: 'elder', tally: 1 },
      ],
    },
    {
      id: 'tir',
      actor: 'tir',
      hint: 'sure',
      effects: [
        { type: 'chief', who: { actor: 'tir' } },
        { type: 'bond', seat: 'hunt_leader', tally: 1 },
        { type: 'bond', seat: 'seed', tally: -1 },
      ],
    },
    {
      id: 'bar',
      actor: 'bar',
      hint: 'sure',
      effects: [
        { type: 'chief', who: { actor: 'bar' } },
        { type: 'bond', seat: 'hunt_leader', tally: 1 },
        { type: 'bond', seat: 'artisan', tally: -1 },
      ],
    },
    {
      id: 'eru',
      actor: 'eru',
      hint: 'sure',
      effects: [
        { type: 'chief', who: { actor: 'eru' } },
        { type: 'bond', seat: 'elder', tally: 1 },
        { type: 'bond', seat: 'hunt_leader', tally: -1 },
      ],
    },
    {
      id: 'ruma',
      actor: 'ruma',
      hint: 'sure',
      effects: [
        { type: 'chief', who: { actor: 'ruma' } },
        { type: 'bond', seat: 'seed', tally: 1 },
        { type: 'bond', seat: 'elder', tally: -1 },
      ],
    },
    {
      // 나이 든 이: 결속이 조금 돌아온다 (평소값까지). 관계는 그대로
      id: 'eldest',
      actor: 'eldest',
      hint: 'sure',
      effects: [
        { type: 'chief', who: { actor: 'eldest' } },
        { type: 'cohesion', delta: 1, upTo: 'normal' },
      ],
    },
  ],
};

export const ch1ChiefKo: Record<string, string> = {
  // 계승 사건 (이야기 문장)
  'event.chief_succession.title': '누가 불가를 이을까',
  'event.chief_succession.lead': '족장의 자리가 비었다.',
  'event.chief_succession.text': '족장을 묻은 날 밤, 불가 앞 족장의 자리는 비어 있었다. 아무도 그 자리에 앉지 않았고, 사람들은 서로의 얼굴만 보았다. 누가 불가를 이을지 오늘 정해야 한다.',
  'event.chief_succession.say.elder': '불가를 하룻밤 넘게 비워 두면 사람들이 흩어진다. 오늘 정해라.',
  'event.chief_succession.say.hunt': '창을 들고 앞에 설 사람이어야 한다.',
  // 선택지 (화면 정보: 쉬운 말)
  'event.chief_succession.opt.child': '{actor_child:을} 세운다',
  'event.chief_succession.opt.child.cost': '핏줄을 이음 · 결속 조금 오름 · {seat_elder:이} 반김',
  'event.chief_succession.opt.tir': '{actor_tir:을} 세운다',
  'event.chief_succession.opt.tir.cost': '{seat_hunt_leader:이} 반김 · {seat_seed:이} 꺼림 · 사냥 자리를 이을 사람이 없어짐',
  'event.chief_succession.opt.bar': '{actor_bar:을} 세운다',
  'event.chief_succession.opt.bar.cost': '{seat_hunt_leader:이} 반김 · {seat_artisan:이} 꺼림',
  'event.chief_succession.opt.eru': '{actor_eru:을} 세운다',
  'event.chief_succession.opt.eru.cost': '{seat_elder:이} 반김 · {seat_hunt_leader:이} 꺼림 · 어른 자리를 이을 사람이 없어짐',
  'event.chief_succession.opt.ruma': '{actor_ruma:을} 세운다',
  'event.chief_succession.opt.ruma.cost': '{seat_seed:이} 반김 · {seat_elder:이} 꺼림 · 씨앗 자리를 이을 사람이 없어짐',
  'event.chief_succession.opt.eldest': '{actor_eldest:을} 세운다',
  'event.chief_succession.opt.eldest.cost': '결속 조금 오름 · 나이가 많아 오래 잇지 못할 수 있음',
  // 결과 줄 · 연대기 (이야기 문장)
  'line.chief.vacant': '족장의 자리가 비었다. 그 밤 불가 앞에는 아무도 앉지 않았다.',
  'line.chief.crowned': '{name:이} 불가 앞 족장의 자리에 앉았다. 이제부터 사람들은 {name:을} 족장이라 부른다.',
  'chron.chief.death': '족장이 {cause} 끝에 숨을 거두었다. 불가 앞 자리가 비었다.',
  'chron.chief.crowned': '{name:이} 불가를 이어 족장이 되었다.',
  // 족장의 미리 알림 (조언자와 같은 규칙, 이야기 문장)
  'line.omen.chief.1': '{name:이} 불가 앞에서 비틀거렸다.',
  'line.omen.chief.2': '{name:이} 자리에 누웠다. 사람들이 밤새 족장의 숨소리를 들었다.',
  // 화면 정보
  'ui.omen.who.chief.1': '비틀거리는 {name}',
  'ui.omen.who.chief.2': '누워 있는 {name}',
  'chief.vacant': '자리가 빔 · 다음 전략을 정하기 전에 이을 사람을 고름',
  // 결말: 불가를 이을 사람이 없다
  'ending.ruin_leaderless.title': '이을 사람이 없는 불가',
  'ending.ruin_leaderless.chron': '족장이 죽고 불가를 이을 어른이 남지 않았다. {tribe}의 남은 아이들은 이웃의 불가로 흩어졌다.',
};
