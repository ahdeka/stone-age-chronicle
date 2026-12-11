// 1장 조언자: 입장(무엇을 좋아하는가)과 대사 (시험 플레이: 바위 대담, 서리 신중, 노을 실용, 이끼 기술)

import type { AdvisorLine, NeighborDef, SeatDef, StanceDef } from '../../../engine';

/** 조언자 자리 (DESIGN.md §C6.1). 순서가 화면 순서다: 어른 · 사냥 · 씨앗 · 손재주.
 *  이름표: 이름을 크게, 그 아래 맡은 일을 작게 한 단어(role). 자리에 앉지 않은 핵심 인물은 맡은 일 뒤에 관계(note, {who} = of) (2026-12-02 결정)
 *  next: 자리가 비면 잇는 사람 (§C6.4). disciple: 믿음 줄기 ①의 제자 깃발이 있으면 첫 관계 따름 (S2-d-2). likes / dislikes: 관계 셈 (§C6.2, 2026-12-02 S2-c 확정 — 연결표는 DESIGN §C6.2.1).
 *  [문서] = characters.md §1 · DESIGN §C4.1, [안] = S2-c에서 더해 승인받은 것 */
export const ch1Seats: SeatDef[] = [
  {
    id: 'elder',
    role: 'role.elder',
    first: 'kern',
    members: [{ person: 'eru', role: 'role.herb', note: 'role.note.successor', of: 'kern' }],
    next: ['eru'],
    disciple: { person: 'eru', flag: 'eru_apprentice' },
    warns: true,
    likes: [
      // [문서] 겨울 준비(장작) · 돌보기 · 의례 · 애도 · 나누기 · 떠돌이 받아들이기
      { category: 'firewood' },
      { category: 'care' },
      { tag: 'care' },
      { policy: 'village_rite' },
      { tag: 'mourn' },
      { tag: 'share' },
      { tag: 'adopt' },
      // 혼인 · 핏줄 섞기 · 불가의 긴 밤 (S2-e)
      { tag: 'kin' },
      { tag: 'hearth' },
      // 울타리 안에서 버티기 (늪가 요구, S2-e-3) — 판정이 '결과를 알 수 없다'라 싫어함과 맞서 셈 0
      { tag: 'hold' },
      // [안] 버티기(신중) · 조언 대사가 근거인 것(고기 말리기 · 굴 다지기)
      { category: 'hold' },
      { policy: 'drying_racks' },
      { policy: 'cave_fortify' },
    ],
    dislikes: [
      // [문서] 위험한 도박 · 의례 건너뛰기 · 다친 사람 내버려 두기
      { hint: 'risky' },
      { hint: 'unknown' },
      { tag: 'skip_mourn' },
      { tag: 'neglect' },
      // [안] 서두르기 ("얘야, 서두르지 마라")
      { policy: 'village_boost' },
    ],
  },
  {
    id: 'hunt_leader',
    role: 'role.hunt',
    first: 'rokan',
    members: [
      { person: 'tir', role: 'role.hunt', note: 'role.note.right_hand', of: 'rokan' },
      { person: 'bar', role: 'role.hunt' },
    ],
    next: ['tir'],
    disciple: { person: 'tir', flag: 'tir_right_hand' },
    likes: [
      // [문서] 원정과 큰 사냥 · 무기 연구 · 맞서기 · 망보기(§C4.1)
      { category: 'hunt' },
      { category: 'explore' },
      { branch: 'hunt_water' },
      { tag: 'confront' },
      { tag: 'weapon' },
      { policy: 'village_watch' },
      // [안] 조언 대사가 근거인 것 (묻어 둔 고기 찾기)
      { policy: 'recover_cache' },
      // 남과 거리 두기 (갈대호수 거절 쪽, 2026-12-11 사용자)
      { tag: 'aloof' },
    ],
    dislikes: [
      // [문서] 굴복 · 나눠 주기 · 기술 가르치기 · 사냥꾼을 씨 뿌리기에 빼기 · 약속 어기기 · 교역(§C4.1)
      { tag: 'yield' },
      { tag: 'share' },
      { tag: 'teach' },
      { tag: 'sow' },
      { tag: 'break_promise' },
      // 교역 (S2-e §3: 전략 id에서 태그 · 범주로 옮김). 혼인(kin)은 싫어함에서 뺌 — 반대는 혼인 사건 대사로만 (2026-12-11 사용자, 로칸 북쪽 열림 조정)
      { tag: 'trade' },
      { category: 'trade' },
      // 불을 크게 피우기 ("장작은 겨울에 쓸 몫", S2-e §5.1)
      { tag: 'hearth' },
      // [안] 가만히 버티기 (약해 보이는 것) · 울타리 안에서 버티기 (늪가 요구, S2-e-3)
      { category: 'hold' },
      { tag: 'hold' },
    ],
  },
  {
    id: 'seed',
    role: 'role.seed',
    first: 'asha',
    members: [{ person: 'ruma', role: 'role.seed', note: 'role.note.pupil', of: 'asha' }],
    next: ['ruma'],
    disciple: { person: 'ruma', flag: 'ruma_apprentice' },
    likes: [
      // [문서] 먹을 것 · 씨앗 연구 · 씨 뿌리기 · 돌보기 · 나누기 · 교역(§C4.1)
      { policy: 'river_gather' },
      { policy: 'nut_gather' },
      { policy: 'acorn_grind' },
      { policy: 'season_camp_work' },
      { tag: 'sow' },
      { branch: 'seed' },
      { category: 'care' },
      { tag: 'care' },
      { tag: 'share' },
      { tag: 'adopt' },
      // 교역 · 혼인 (S2-e §3: 전략 id에서 태그 · 범주로 옮김)
      { tag: 'trade' },
      { category: 'trade' },
      { tag: 'kin' },
      // [안] 머무르기 = 집 연구 · 조언 대사가 근거인 것(물가)
      { branch: 'home' },
      { policy: 'fish_run_weirs' },
      { policy: 'waterside_camp' },
      // [안] 모두 먹을 것 모으기 (S2-c3: 모라의 싫어함과 엇갈림 — 아샤는 모두가 먹을 것을 거두는 철을 반긴다)
      { policy: 'village_idle' },
    ],
    dislikes: [
      // [문서] 이주 · 사람을 멀리 빼는 원정 · 배급 줄이기(§C4.1) · 씨앗까지 먹기
      { tag: 'move' },
      { policy: 'reindeer_big_hunt' },
      { policy: 'far_hunt' },
      { policy: 'bison_drive' },
      { policy: 'village_ration' },
      { policy: 'hold_and_ration' },
      { tag: 'ration' },
      { tag: 'eat_seed' },
      // 남과 거리 두기 (갈대호수 거절 쪽, 2026-12-11 사용자)
      { tag: 'aloof' },
    ],
  },
  {
    id: 'artisan',
    role: 'role.craft',
    first: 'mora',
    members: [{ person: 'jeka', role: 'role.craft', note: 'role.note.pupil', of: 'mora' }],
    next: ['jeka'],
    disciple: { person: 'jeka', flag: 'jeka_apprentice' },
    likes: [
      // [문서] 연구에 박차 · 만들기 · 이웃과 기술 바꾸기 · 새것 · 교역(§C4.1). 연구 목표 갈래에는 반응하지 않는다 (박차 · 쉰다로만)
      { policy: 'village_boost' },
      { category: 'craft' },
      { tag: 'learn' },
      { tag: 'invent' },
      // 교역 (S2-e §3: 전략 id에서 태그 · 범주로 옮김)
      { tag: 'trade' },
      { category: 'trade' },
      // [안] 조언 대사가 근거인 것 (올가미 · 얼음 낚시 · 말림 틀)
      { policy: 'snare_hunt' },
      { policy: 'ice_hole_fishing' },
      { policy: 'drying_racks' },
    ],
    dislikes: [
      // [문서] 연구 멈추기 · 미루기 · 기술 숨기기 · 금기
      { research: 'rest' },
      { tag: 'postpone_craft' },
      { tag: 'hide_skill' },
      { tag: 'taboo' },
      // [안] 모두 먹을 것 모으기 = 아무것도 하지 않음 ("도구 만들 손을 채집으로 뺐다")
      { policy: 'village_idle' },
    ],
  },
];

/** 관계 태그 (§C6.2): 전략 · 사건 선택지의 tags. 쓰는 곳이 없는 것은 "태그만 정의" (검증기 정보 목록) */
export const ch1BondTags: { id: string; note: string }[] = [
  { id: 'confront', note: '맞서기 · 짐승이나 남과 힘으로 부딪침' },
  { id: 'yield', note: '굴복 · 물러남' },
  { id: 'share', note: '나눠 주기' },
  { id: 'care', note: '아픈 사람 돌보기 (사건 선택지)' },
  { id: 'neglect', note: '다친 · 아픈 사람 내버려 두기' },
  { id: 'move', note: '이주 · 사는 곳 옮기기' },
  { id: 'ration', note: '배급 줄이기 (사건 선택지)' },
  { id: 'sow', note: '씨 뿌리기 · 밭일' },
  { id: 'learn', note: '이웃에게 배우기 · 기술 바꾸기' },
  { id: 'invent', note: '새것 만들기 시도' },
  { id: 'postpone_craft', note: '만들기를 미룸' },
  { id: 'mourn', note: '애도 · 장례' },
  { id: 'skip_mourn', note: '의례 건너뛰기' },
  { id: 'weapon', note: '무기 연구 (투창기, S4)' },
  { id: 'teach', note: '우리 기술을 남에게 가르치기 (이웃 줄기, S2-e · S4)' },
  { id: 'hide_skill', note: '기술 숨기기 (이웃 줄기, S2-e · S4)' },
  { id: 'break_promise', note: '약속 어기기 (로칸 등 돌림 줄기, S2-d)' },
  { id: 'adopt', note: '떠돌이 받아들이기 (너울 일행, S2-e)' },
  { id: 'eat_seed', note: '배급 위기에 씨앗까지 먹기 (S4)' },
  { id: 'taboo', note: '금기라며 새것을 막기 (S4)' },
  { id: 'trade', note: '이웃과 교역 (갈대호수, S2-e)' },
  { id: 'kin', note: '혼인 · 핏줄 섞기 (갈대호수, S2-e)' },
  { id: 'hearth', note: '불을 크게 피우기 · 장작을 모임에 쓰기 (불가의 긴 밤, S2-e)' },
  { id: 'hold', note: '울타리 안에서 버티기 · 싸우지 않고 막기 (늪가 요구, S2-e-3)' },
  { id: 'aloof', note: '남과 거리 두기 · 손님을 돌려보내거나 혼인 · 교역을 미룸 (갈대호수, S2-e-2)' },
];

/** 이웃 셋 (DESIGN.md §C7): 갈대호수(강 아래, 같은 말) · 늪가(북동쪽 늪, 다른 말) · 너울 일행(남쪽 떠돌이) */
export const ch1Neighbors: NeighborDef[] = [{ id: 'reed_lake', place: 'reed_lake' }, { id: 'marsh_folk' }, { id: 'drifters', later: 'S4b' }];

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
