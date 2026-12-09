// 그림 id 목록 (React와 CSS 없이 읽을 수 있게 따로 둔다 — 콘텐츠 검증기가 쓴다).
// manifest.ts는 이 목록의 모든 id를 정확히 연결해야 한다 (타입으로 검사).

export const SCENE_ID_LIST = [
  'bg.steppe',
  'bg.river_ford',
  'bg.camp_tents',
  'bg.north_forest',
  'bg.cave_mouth',
  'bg.cave_inside',
  'bg.marsh',
  'bg.reed_lake',
  'sub.reindeer_herd',
  'sub.reindeer_run',
  'sub.hunters',
  'sub.gatherers',
  'sub.fire_circle',
  'sub.camp_far',
  'sub.firewood',
  'sub.wolves',
  'sub.wolf_eyes',
  'sub.strangers',
  'sub.messenger',
  'sub.reeds',
  'sub.fish_run',
  'sub.birds',
  'sub.berries',
  'sub.flood',
  'sub.bear',
  'sub.bear_sleeping',
  'sub.claw_marks',
  'sub.meat_rack',
  'sub.ice_hole',
  'sub.deer',
  'sub.bison',
  'sub.elder_telling',
  'sub.hides',
  'ground.spring',
  'ground.summer',
  'ground.autumn',
  'ground.snow',
  'ov.dusk',
  'ov.night',
  'ov.snow',
  'ov.blizzard',
  'ov.fog',
  'ov.rain',
  'portrait.hunt_leader',
  'portrait.elder',
  'portrait.seed',
  'portrait.artisan',
  'portrait.chief',
  // 다친 모습 (S3-B-b: 실루엣 + 테두리빛, 메달 · 아치 액자)
  'portrait.hunt_leader.hurt',
  'portrait.elder.hurt',
  'portrait.seed.hurt',
  'portrait.artisan.hurt',
  'portrait.chief.hurt',
  // 이름 없는 사람 · 잇는 사람 (계승 후보, 떠난 조언자를 잇는 사람) — 나이대 공통 실루엣
  'portrait.generic.young',
  'portrait.generic.adult',
  'portrait.generic.elder',
] as const;

export type SceneId = (typeof SCENE_ID_LIST)[number];

export const SCENE_IDS: ReadonlySet<string> = new Set(SCENE_ID_LIST);

/** 땅 그림 id (S3-B-b, docs/plan/s3-ui-b.md §4). 바탕 · 계절 덧층(겨울 눈 · 봄 꽃 · 가을 낙엽, S3-C-2-1) · 거처별 야영지 · 계절 색 묶음 */
export const LAND_ID_LIST = [
  'map.base',
  'map.snow',
  'map.bloom',
  'map.leaves',
  'map.camp.tent',
  'map.camp.rock_cave',
  'map.camp.pit_house',
  'map.camp.village',
  'map.season.spring',
  'map.season.summer',
  'map.season.autumn',
  'map.season.winter',
] as const;

export type LandId = (typeof LAND_ID_LIST)[number];
