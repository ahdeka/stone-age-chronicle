// 1장 문자열. 문체: 담담한 서술형, 구체적인 행동, 수치를 문장 안에 (DESIGN.md §12)
// 규칙(CLAUDE.md "화면 표기 원칙"): 화면 정보는 쉬운 말과 아라비아 숫자만, 달 이름과 분위기 있는 표현은 이야기 문장에서만.
// 조사는 {이름:은} 서식으로, 부족 이름은 {tribe}로만 넣는다.

import { ch1ContentKo } from './ko.content';
import { ch1SeasonKo } from './season';
import { ch1TechKo } from './tech';
import { ch1VillageKo } from './village';
import { ch1TrialKo } from './trial';
import { ch1ArcsKo } from './arcs';
import { ch1ChiefKo } from './chief';
import { ch1NeighborsKo } from './neighbors';

// 이름은 핵심 인물 10명만 (2026-12-02 이름 체계, DESIGN.md §C6.1). 나머지 부족원은 이름 없이 관계 → 역할과 나이로 부른다(desc.*)
const names: Record<string, string> = {
  naru: '나루', rokan: '로칸', asha: '아샤', mora: '모라', kern: '케른',
  tir: '티르', ruma: '루마', jeka: '제카', eru: '에루', bar: '바르',
};

/** 이름표와 처음 나올 때 붙이는 역할말: "사냥꾼 로칸" */
const titles: Record<string, string> = {
  rokan: '사냥꾼', asha: '씨앗지기', mora: '손재주꾼', kern: '어른',
  tir: '사냥꾼', ruma: '아샤의 제자', jeka: '모라의 제자', eru: '약초꾼', bar: '사냥꾼',
};

export const ch1Ko: Record<string, string> = {
  ...ch1ContentKo,
  ...ch1SeasonKo,
  ...ch1TechKo,
  ...ch1VillageKo,
  ...ch1TrialKo,
  ...ch1ArcsKo,
  ...ch1ChiefKo,
  ...ch1NeighborsKo,
  // 시작 화면의 추천 부족 이름 (첫 번째가 기본값)
  'tribe.suggest.grey_river': '잿빛강 사람들',
  'tribe.suggest.willow_brook': '버들내 사람들',
  'tribe.suggest.white_ford': '흰여울 사람들',
  'tribe.suggest.dawn_fire': '새벽불 부족',
  ...Object.fromEntries(Object.entries(names).map(([id, n]) => [`person.${id}`, n])),
  ...Object.fromEntries(Object.entries(titles).map(([id, n]) => [`title.${id}`, n])),

  // ── 시간과 날씨 ──
  'month.thaw': '녹는달', 'month.sprout': '새싹달', 'month.egg': '알달',
  'month.longday': '긴해달', 'month.hot': '뜨거운달', 'month.thunder': '천둥달',
  'month.fruit': '열매달', 'month.reindeer': '순록달', 'month.leaf': '낙엽달',
  'month.frost': '서리달', 'month.snow': '눈달', 'month.ice': '얼음달',
  'season.spring': '봄', 'season.summer': '여름', 'season.autumn': '가을', 'season.winter': '겨울',
  'weather.clear': '맑음', 'weather.frost': '서리', 'weather.rain': '비', 'weather.fog': '안개',
  'weather.drought': '가뭄', 'weather.snow': '눈', 'weather.cold_snap': '한파', 'weather.blizzard': '눈보라',

  // ── 장소와 동물 ──
  'place.river_bend': '잿빛강 굽이', 'place.reindeer_ford': '초원의 여울', 'place.east_steppe': '동쪽 초원',
  'place.north_forest': '북쪽 소나무 숲', 'place.north_cave': '북쪽 숲의 바위굴', 'place.south_marsh': '남쪽 늪지',
  'place.reed_lake': '갈대호수',
  // 땅 그림의 강 이름 (S3-B-b, 장소가 아니라 물줄기)
  'ui.land.river': '잿빛강',
  'animal.reindeer.migrating': '순록 떼가 초원을 지나 남쪽으로 내려가고 있다. 오래 머물지 않는다.',
  'animal.reindeer.north': '순록 떼는 북쪽 먼 곳에 있다.',
  'animal.reindeer.south': '순록 떼는 남쪽으로 떠났다.',
  'animal.wolves.near_camp': '늑대 무리가 마을 가까이 있다. 강가 진흙에 발자국이 많다.',
  'animal.wolves.roaming': '늑대 무리는 멀리 떠돈다.',
  'animal.bear.active': '북쪽 숲에서 곰의 흔적이 보인다.',
  'animal.bear.denning': '곰은 겨울잠에 들었다.',
  'animal.red_deer.scattered': '붉은사슴들은 숲 여기저기 흩어져 있다.',
  'animal.red_deer.river_crossing': '붉은사슴들이 얼어붙은 강가로 내려와 있다.',
  'animal.bison.near': '들소 떼가 동쪽 초원에 내려와 겨울을 나고 있다.',
  'animal.bison.far': '들소 떼는 먼 북쪽 풀밭에 있다.',

  // ── 물자, 병, 앎 ──
  'res.hide': '가죽', 'res.bear_hide': '곰 가죽', 'res.spear': '돌창', 'res.knife': '돌칼', 'res.net': '그물',
  // 이달의 결과 "이달 말" 상자의 수량 (화면 정보: 아라비아 숫자)
  'unit.hide': '{n}장', 'unit.bear_hide': '{n}장', 'unit.spear': '{n}자루', 'unit.knife': '{n}개', 'unit.net': '{n}개', 'unit.willow_bark': '{n}묶음',
  'food.raw_meat': '날고기', 'food.dried_meat': '말린 고기', 'food.dried_fish': '말린 물고기', 'food.fish': '물고기', 'food.roots': '뿌리와 열매',
  'shelter.tent': '가죽 천막', 'shelter.rock_cave': '바위굴', 'shelter.pit_house': '움집',
  'ailment.fracture': '뼈가 부러짐', 'ailment.claw': '깊게 할퀸 상처', 'ailment.frostbite': '동상',
  'ailment.cough': '기침', 'ailment.fever': '열병', 'ailment.weak': '기운이 빠짐',
  'cause.fracture': '부러진 뼈', 'cause.claw': '할퀸 상처', 'cause.frostbite': '동상', 'cause.cough': '기침', 'cause.fever': '열병', 'cause.weak': '쇠약',
  'knowledge.meat_drying': '고기 말리기', 'knowledge.sled': '끌개 엮기', 'knowledge.storage_pit': '저장 구덩이',
  'knowledge.ice_fishing': '얼음 낚시', 'knowledge.fur_clothes': '가죽옷 짓기',
  'facility.wood_shed': '장작 덧집',
  'clue.deer_cross_river': '케른의 옛이야기: 겨울 끝자락엔 사슴이 강을 건너러 내려온다.',
  'seat.hunt_leader': '사냥', 'seat.elder': '어른', 'seat.seed': '씨앗', 'seat.artisan': '손재주',
  'stance.bold': '대담', 'stance.cautious': '신중', 'stance.practical': '실용', 'stance.inventive': '기술',

  // ── 결말과 연대기 ──
  'ending.ruin_extinct.title': '꺼진 불',
  'ending.ruin_extinct.chron': '{tribe}의 마지막 불이 꺼졌다.',
  'ending.ruin_split.title': '흩어진 사람들',
  'ending.ruin_split.chron': '{tribe:은} 서로를 믿지 못해 뿔뿔이 흩어졌다.',
  'ending.neolithic.title': '새 시대의 문턱',
  'ending.neolithic.chron': '{tribe:은} 굶지 않는 땅에 떠나지 않는 집을 짓고, 한 불가에 많은 사람을 모았다. 새 시대의 문턱이었다.',
  'ending.wanderers.title': '떠도는 사람들로 남다',
  'ending.wanderers.chron': '{tribe:은} 다섯 번째 겨울이 끝나도록 머물 땅을 얻지 못하고 떠도는 사람들로 남았다.',
  'chron.death': '{name}, {cause} 끝에 세상을 떠났다.',
  'chron.mourning': '부족은 {name:을} 강가 언덕에 묻고 밤새 불을 지켰다.',
  'chron.knowledge': '부족이 새로운 앎을 얻었다: {knowledge}.',
  'chron.built': '부족이 새로 지은 것: {facility}.',
  'chron.policy': '이달의 일: {policy}.',
  'chron.strangers_trade': '갈대호수 사람들과 처음 물건을 바꿨다. 그들은 얼음이 녹으면 다시 오겠다고 했다.',
  // ── 달의 계절감 ──
  'month.thaw.when': '이른 봄', 'month.sprout.when': '봄', 'month.egg.when': '늦봄',
  'month.longday.when': '이른 여름', 'month.hot.when': '한여름', 'month.thunder.when': '늦여름',
  'month.fruit.when': '이른 가을', 'month.reindeer.when': '가을', 'month.leaf.when': '늦가을',
  'month.frost.when': '초겨울', 'month.snow.when': '한겨울', 'month.ice.when': '늦겨울',

  // ── 부상·병의 영향 ──
  'ailment.fracture.effect': '몇 달 동안 걷지 못한다.',
  'ailment.claw.effect': '한동안 일하지 못한다.',
  'ailment.frostbite.effect': '손발이 나을 때까지 일하지 못한다.',
  'ailment.cough.effect': '누워 지내야 한다. 굶주리면 위험하다.',
  'ailment.fever.effect': '열이 내릴 때까지 누워 있어야 한다.',
  'ailment.weak.effect': '기운을 찾을 때까지 누워 지낸다.',

  // ── 마을 일 서술 ──
  'nar.village_work.autumn.1': '남은 어른 {villagers:count}명은 강가에서 뿌리를 캐고 마른 가지를 모았다. 장작 {wood}kg, 먹을거리 {gathered}kg.',
  'nar.village_work.autumn.2': '마을에서는 {villagers:count}명이 마른 가지를 꺾고 강가를 뒤졌다. 장작 {wood}kg과 먹을거리 {gathered}kg이 모였다.',
  'nar.village_work.blizzard': '눈보라 속에서는 천막 밖으로 나가기도 어려웠다. 장작 {wood}kg을 겨우 모았다.',
  'nar.village_work.winter.1': '눈을 헤치고 {villagers:count}명이 땔감을 끌어왔다. 장작 {wood}kg. 언 땅에서 건진 먹을거리는 {gathered}kg뿐이었다.',
  'nar.village_work.winter.2': '어른들은 무릎까지 빠지는 눈 속에서 마른 가지를 꺾었다. 장작 {wood}kg, 먹을거리 {gathered}kg.',
  'nar.village_work.warm.1': '어른들은 강가와 늪을 돌며 먹을거리 {gathered}kg과 장작 {wood}kg을 모았다.',
  'nar.village_work.warm.2': '{villagers:count}명이 물가에 그물을 놓고 새순을 뜯었다. 먹을거리 {gathered}kg, 장작 {wood}kg.',
  // 계절 턴 진행 화면: 마을 일의 수치 없는 변형 (§B2.3, 수치는 이 철의 결과에만)
  'nar.village_work.autumn.1.season': '남은 어른들은 강가에서 뿌리를 캐고 마른 가지를 모았다.',
  'nar.village_work.autumn.2.season': '마을에서는 마른 가지를 꺾고 강가를 뒤졌다. 겨울에 땔 것과 먹을 것이 조금씩 쌓였다.',
  'nar.village_work.blizzard.season': '눈보라 속에서는 천막 밖으로 나가기도 어려웠다. 땔감을 겨우 끌어왔다.',
  'nar.village_work.winter.1.season': '눈을 헤치고 땔감을 끌어왔다. 언 땅에서 건진 먹을거리는 얼마 되지 않았다.',
  'nar.village_work.winter.2.season': '어른들은 무릎까지 빠지는 눈 속에서 마른 가지를 꺾었다.',
  'nar.village_work.warm.1.season': '어른들은 강가와 늪을 돌며 먹을거리와 땔감을 모았다.',
  'nar.village_work.warm.2.season': '사람들이 물가에 그물을 놓고 새순을 뜯었다.',
  'line.village.empty': '마을에는 일할 사람이 남지 않았다.',

  // ── 장부 행: 잡은 짐승 ──
  'row.catch.reindeer': '순록 {n}마리',
  'row.catch.red_deer': '붉은사슴 {n}마리',
  'row.catch.bison': '들소 {n}마리',
  'row.catch.bear': '곰 {n}마리',
  'row.catch.wolves': '늑대 {n}마리',

  // ── 세 과제 (DESIGN.md §C5.1): 이야기 이름 (goal.<id>), 과제 이름 (.task), 점 이름 (.point.n, 화면 정보) ──
  'goals.era': '시대 목표 · 구석기',
  'goal.food_stability': '굶지 않는 땅',
  'goal.food_stability.task': '식량 안정',
  'goal.food_stability.point.1': '씨앗 갈래 칸 2개',
  'goal.food_stability.point.2': '첫 수확',
  'goal.food_stability.point.3': '첫 수확 뒤 겨울을 굶주림 없이',
  'goal.food_stability.short.1': '씨앗 칸 2개',
  'goal.food_stability.short.2': '첫 수확',
  'goal.food_stability.short.3': '굶지 않은 겨울',
  'goal.permanent_home': '떠나지 않는 집',
  'goal.permanent_home.task': '영구 거처',
  'goal.permanent_home.point.1': '집 갈래 칸 2개',
  'goal.permanent_home.point.2': '움집',
  'goal.permanent_home.point.3': '마을',
  'goal.permanent_home.short.1': '집 칸 2개',
  'goal.permanent_home.short.2': '움집',
  'goal.permanent_home.short.3': '마을',
  'goal.expansion': '한 불가의 많은 사람',
  'goal.expansion.task': '부족의 확장',
  'goal.expansion.point.1': '이웃을 만남',
  'goal.expansion.point.2': '이웃과 오가는 사이',
  'goal.expansion.point.3': '한 부족과 협력',
  'goal.expansion.short.1': '이웃 만남',
  'goal.expansion.short.2': '오가는 사이',
  'goal.expansion.short.3': '협력',
  'line.goal.point': '{goal}의 {n}번째 점이 켜졌다.',
  'line.goal.neolithic': '세 과제가 모두 풀렸다. 새 시대가 왔다.',
  'chron.goal.point': '{tribe:은} 옛이야기의 한 대목, {goal}에 한 걸음 다가섰다.',

  // ── 조언자 관계 (§C6.2 · §C6.4, S2-c 시험 문장) ──
  'line.bond.trust': '{name:은} 이제 족장을 깊이 믿는다.',
  'line.bond.follow': '{name:은} 족장의 뜻을 따르기로 했다.',
  'line.bond.normal.up': '{name:와} 족장 사이의 서먹함이 풀렸다.',
  'line.bond.normal.down': '{name:은} 예전만큼 족장을 따르지 않는다.',
  'line.bond.hurt': '{name:은} 족장에게 서운한 기색을 감추지 않는다.',
  'line.bond.turned': '{name:은} 족장에게서 등을 돌렸다.',
  'chron.bond.trust': '{name:은} 족장을 깊이 믿게 되었다.',
  'chron.bond.follow': '{name:은} 족장의 뜻을 따르기로 했다.',
  'chron.bond.normal.up': '{name:와} 족장 사이의 서먹함이 풀렸다.',
  'chron.bond.normal.down': '{name:은} 예전만큼 족장을 따르지 않게 되었다.',
  'chron.bond.hurt': '{name:은} 족장에게 서운함을 품었다.',
  'chron.bond.turned': '{name:은} 족장에게서 등을 돌렸다.',
  'line.spared': '{name:은} 죽을 고비를 넘겼다.',
  'line.seat.succeed': '{prev}의 자리를 {name:이} 잇는다.',
  'line.seat.succeed.hurt': '{prev}의 자리를 {name:이} 잇는다. 그러나 {name}의 눈에는 원망이 남았다.',
  'line.seat.succeed.follow': '{prev}의 자리를 {name:이} 잇는다. {prev}에게서 배운 대로 하겠다고 했다.',
  'line.bond.mourned': '{name:은} 장례의 불 앞에 오래 앉아 있다가 족장 곁으로 돌아왔다.',
  'chron.bond.mourned': '장례가 끝나고 {name:이} 족장과 다시 말을 나누기 시작했다.',
  // 미리 알림 (S2-d-2): 죽을 고비를 넘긴 줄 (line.omen.<자리>.<1|2>)과 풀림. 시험 문장 — S4b에서 다듬는다
  'line.omen.elder.1': '{name:이} 밤새 기침을 했다.',
  'line.omen.elder.2': '{name:이} 자리에 누웠다. 일어나지 못한다.',
  'line.omen.hunt_leader.1': '{name:이} 다리를 절며 돌아왔다.',
  'line.omen.hunt_leader.2': '{name:은} 창을 짚고서야 일어선다.',
  'line.omen.seed.1': '{name:이} 씨앗 주머니를 든 채 주저앉았다.',
  'line.omen.seed.2': '{name:이} 열에 들떠 누웠다.',
  'line.omen.artisan.1': '{name}의 손이 떨려 돌날이 자꾸 빗나갔다.',
  'line.omen.artisan.2': '{name:이} 작업 자리에 나오지 않았다.',
  'line.omen.clear': '{name:이} 다시 기운을 차렸다.',
  // 돌보기 카드의 대상 한 줄 (S2-d-3, 화면 정보): 알림이 남은 조언자 — "누워 있는 케른을 돌봄"
  'ui.omen.who.elder.1': '기침하는 {name}',
  'ui.omen.who.elder.2': '누워 있는 {name}',
  'ui.omen.who.hunt_leader.1': '다리를 저는 {name}',
  'ui.omen.who.hunt_leader.2': '일어서지 못하는 {name}',
  'ui.omen.who.seed.1': '기운 없는 {name}',
  'ui.omen.who.seed.2': '열에 들뜬 {name}',
  'ui.omen.who.artisan.1': '손이 떨리는 {name}',
  'ui.omen.who.artisan.2': '자리에 못 나오는 {name}',
  'chron.seat.succeed': '{prev}의 자리를 {name:이} 이었다.',
  // 떠남 · 돌아옴 (S2-d-3): 시험 문장 — S4b에서 다듬는다
  'line.depart': '{name:이} 마을을 떠났다.',
  'line.depart.with': '{name:이} {n:count}사람을 데리고 마을을 떠났다.',
  'line.returned': '{name:이} 마을로 돌아왔다.',
  'line.returned.with': '{name:이} 함께 떠났던 {n:count}사람과 마을로 돌아왔다.',
  'line.seat.regain': '{name:이} 제 자리로 돌아왔다. {prev:은} 다시 곁으로 물러앉았다.',
  'line.seat.regain.empty': '{name:이} 비어 있던 제 자리로 돌아왔다.',
  'chron.seat.regain': '{name:이} 돌아와 제 자리를 되찾았다.',

  // ── 이웃 (DESIGN.md §C7) ──
  'neighbor.reed_lake': '갈대호수 사람들',
  'neighbor.marsh_folk': '늪가 사람들',
  'neighbor.drifters': '너울 일행',

  // ── 이름표의 맡은 일 (자리 데이터 seats, 2026-12-02) ──
  'role.elder': '어른',
  'role.hunt': '사냥',
  'role.seed': '씨앗',
  'role.craft': '도구',
  'role.herb': '약초',
  'role.note.right_hand': '{who}의 오른팔',
  'role.note.pupil': '{who}에게 배움',
  'role.note.successor': '{who}의 뒤를 이음',
};

