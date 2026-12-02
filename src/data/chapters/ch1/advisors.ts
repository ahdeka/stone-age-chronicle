// 1장 조언자: 입장(무엇을 좋아하는가)과 대사 (시험 플레이: 바위 대담, 서리 신중, 노을 실용, 이끼 기술)

import type { AdvisorLine, NeighborDef, SeatDef, StanceDef } from '../../../engine';

/** 조언자 자리 (DESIGN.md §C6.1). 순서가 화면 순서다: 어른 · 사냥 · 씨앗 · 손재주.
 *  이름표: 이름을 크게, 그 아래 맡은 일을 작게 한 단어(role). 자리에 앉지 않은 핵심 인물은 맡은 일 뒤에 관계(note, {who} = of) (2026-12-02 결정) */
export const ch1Seats: SeatDef[] = [
  { id: 'elder', role: 'role.elder', first: 'kern', members: [{ person: 'eru', role: 'role.herb', note: 'role.note.successor', of: 'kern' }] },
  {
    id: 'hunt_leader',
    role: 'role.hunt',
    first: 'rokan',
    members: [
      { person: 'tir', role: 'role.hunt', note: 'role.note.right_hand', of: 'rokan' },
      { person: 'bar', role: 'role.hunt' },
    ],
  },
  { id: 'seed', role: 'role.seed', first: 'asha', members: [{ person: 'ruma', role: 'role.seed', note: 'role.note.pupil', of: 'asha' }] },
  { id: 'artisan', role: 'role.craft', first: 'mora', members: [{ person: 'jeka', role: 'role.craft', note: 'role.note.pupil', of: 'mora' }] },
];

/** 이웃 셋 (DESIGN.md §C7): 갈대호수(강 아래, 같은 말) · 늪가(북동쪽 늪, 다른 말) · 너울 일행(남쪽 떠돌이) */
export const ch1Neighbors: NeighborDef[] = [{ id: 'reed_lake', place: 'reed_lake' }, { id: 'marsh_folk' }, { id: 'drifters' }];

export const ch1Stances: StanceDef[] = [
  { id: 'bold', categories: { hunt: 3, food: 2, explore: 1.5, shelter: 1, hold: -2 }, hints: { risky: 2, unknown: 1, fair: 0.5, sure: -1 } },
  { id: 'cautious', categories: { firewood: 3, store: 2.5, shelter: 1.5, hold: 1.5, gather: 1, hunt: -1 }, hints: { sure: 2, fair: 0.5, risky: -2, unknown: -1 } },
  { id: 'practical', categories: { gather: 3, fish: 3, care: 2.5, food: 1.5, explore: 1, trade: 2, firewood: 1 }, hints: { sure: 1, fair: 0.5, risky: -1 } },
  { id: 'inventive', categories: { craft: 3, trap: 2.5, store: 1.5, gather: 1, firewood: 1 }, hints: { fair: 1, unknown: 0.5 } },
];

/** text는 ko 리소스 키 (advice.*) */
export const ch1AdvisorLines: AdvisorLine[] = [
  { seat: 'hunt_leader', policy: 'reindeer_big_hunt', text: 'advice.rokan.big_hunt' },
  { seat: 'hunt_leader', policy: 'spring_reindeer_hunt', text: 'advice.rokan.spring_hunt' },
  { seat: 'hunt_leader', policy: 'recover_cache', text: 'advice.rokan.cache' },
  { seat: 'hunt_leader', policy: 'find_rock_cave', text: 'advice.rokan.cave' },
  { seat: 'hunt_leader', policy: 'move_to_cave', text: 'advice.rokan.cave' },
  { seat: 'hunt_leader', policy: 'deer_hunt_snow', text: 'advice.rokan.deer' },
  { seat: 'hunt_leader', category: 'hold', text: 'advice.rokan.hold' },
  { seat: 'hunt_leader', text: 'advice.rokan.generic' },
  { seat: 'elder', policy: 'winter_prep', text: 'advice.kern.winter_prep' },
  { seat: 'elder', policy: 'firewood_stockpile', text: 'advice.kern.stockpile' },
  { seat: 'elder', policy: 'drying_racks', text: 'advice.kern.drying' },
  { seat: 'elder', category: 'hold', text: 'advice.kern.hold' },
  { seat: 'elder', text: 'advice.kern.generic' },
  { seat: 'seed', policy: 'river_gather', text: 'advice.asha.gather' },
  { seat: 'seed', policy: 'fish_run_weirs', text: 'advice.asha.fish' },
  { seat: 'seed', policy: 'marsh_scouting', text: 'advice.asha.marsh' },
  { seat: 'seed', policy: 'nurse_sick', text: 'advice.asha.nurse' },
  { seat: 'seed', category: 'hold', text: 'advice.asha.hold' },
  { seat: 'seed', text: 'advice.asha.generic' },
  { seat: 'artisan', policy: 'net_making', text: 'advice.mora.net' },
  { seat: 'artisan', policy: 'river_gather', text: 'advice.mora.gather' },
  { seat: 'artisan', policy: 'tan_hides', text: 'advice.mora.tan' },
  { seat: 'artisan', policy: 'make_sled', text: 'advice.mora.sled' },
  { seat: 'artisan', policy: 'ice_tools', text: 'advice.mora.ice' },
  { seat: 'artisan', policy: 'snare_hunt', text: 'advice.mora.snare' },
  { seat: 'artisan', policy: 'winter_prep', text: 'advice.mora.winter_prep' },
  { seat: 'artisan', text: 'advice.mora.generic' },
];
