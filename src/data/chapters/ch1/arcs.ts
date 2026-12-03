// 1장 여러 턴 줄기 (DESIGN.md §C6.3 · docs/story/arcs.md, S2-d)
//
// S2-d-1: 줄기 엔진과 1년차에 나올 수 있는 믿음 줄기 첫 장면 넷(arcs.md 1-B · 2-A · 3-A · 4-A의 ①, 제자 깃발).
//   뒤 단계(앞장 · 싹 · 실패 · 중재 …)와 문장 다듬기는 S4b. 등 돌림 줄기(1-A · 3-B)와 경고 줄기(4-B)는 S2-d-2 · S2-d-3.
// 열림 (arcs.md §0.3, 2026-12-03 결정): 2년차부터는 그 단계에 두 판정 머묾 (조건 bond since = 머문 판정 수).
//   1년차(달 턴)는 그 단계에 닿은 판정에서 바로 열린다 — 1년차 판정 하나가 석 달 = 계절 하나와 같은 길이이고,
//   두 판정이면 1년차에 정이 드는 장면이 0%였다 (S2-d-1 측정). 첫 장면은 다음 달 상순 서술에 나온다.

import type { BondLevel, Condition, StoryArcDef } from '../../../engine';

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

export const ch1Arcs: StoryArcDef[] = [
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

export const ch1ArcsKo: Record<string, string> = {
  'arc.rokan_spear.teach': '{name:은} 저녁마다 {pupil:을} 데리고 나가 바람을 읽는 법과 무리를 둘로 나누는 법을 가르쳤다.',
  'arc.asha_harvest.pupil': '{name:은} 씨앗 주머니 하나를 {pupil}에게 맡겼다. 어느 땅에 묻을지는 둘이 함께 골랐다.',
  'arc.mora_hands.pupil': '{name:이} 버린 돌칼을 {pupil:이} 몰래 다시 갈아 두었다. {name:은} 말없이 그 칼을 제 허리에 찼다.',
  'arc.kern_hearth.pupil': '{name:은} 불가에서 {pupil}에게 약초 이름과 옛이야기의 첫 대목을 하나씩 일러 주었다.',
  'chron.arc.rokan_spear.teach': '{name:이} {pupil}에게 무리를 이끄는 법을 가르치기 시작했다.',
  'chron.arc.asha_harvest.pupil': '{name:이} {pupil:을} 씨앗의 제자로 삼았다.',
  'chron.arc.mora_hands.pupil': '{name:이} {pupil:을} 손재주의 제자로 삼았다.',
  'chron.arc.kern_hearth.pupil': '{name:이} {pupil}에게 약초와 옛이야기를 가르치기 시작했다.',
};
