// 시작 프리셋: 봄 시작(기본)과 숨은 늦가을 시작(시험 플레이 재현용, docs/playtest-log.md "시작 브리핑")
// 34명: 성인 18(남 9, 여 9), 노인 4, 아이 12. 모두 나이, 부모·자식 관계를 가진다.
// 이름은 핵심 인물 10명만(named, 2026-12-02 이름 체계). 나머지는 내부 id만 두고 글에서는 핵심 인물과의 관계 → 역할과 나이로 부른다.
// 줄 순서는 바꾸지 않는다: 태어난 달을 시드로 흩을 때 이 순서로 난수를 뽑는다(같은 시드 = 같은 생일).

import type { LandFact, PresetPerson, StartPreset } from '../../../engine';
import { CH1_AUTUMN_MONTH_INDEX, CH1_START_MONTH_INDEX } from './calendar';

type Row = [id: string, sex: 'f' | 'm', age: number, extra?: Partial<PresetPerson>];

const rows: Row[] = [
  // ── 족장과 조언자 ──
  ['naru', 'm', 38, { named: 1, isChief: true, skills: { hunt: 2 }, traits: ['careful'] }],
  ['rokan', 'm', 34, { named: 2, skills: { hunt: 3 }, traits: ['brave'], advisor: { seat: 'hunt_leader', stance: 'bold' } }],
  // 옛 이름 서리(어른 자리 조언자), 지금은 이름 없는 노인 — 족장 아내의 어머니
  ['seori', 'f', 66, { skills: { lore: 1 } }],
  ['asha', 'f', 35, { named: 3, skills: { heal: 2, gather: 2 }, traits: ['herbalist'], advisor: { seat: 'seed', stance: 'practical' } }],
  ['mora', 'm', 45, { named: 4, skills: { craft: 3, hunt: 1 }, traits: ['crafty'], advisor: { seat: 'artisan', stance: 'inventive' } }],
  // ── 사냥꾼 ──
  ['bar', 'm', 29, { named: 10, skills: { hunt: 2 }, traits: ['brave'] }],
  ['tir', 'm', 22, { named: 6, skills: { hunt: 2 } }],
  ['sol', 'm', 15, { skills: { hunt: 1 } }],
  // ── 그 밖의 성인 ──
  // 옛 이름 여울(로칸의 오른팔 이름이었다), 지금은 이름 없는 사냥꾼 — 로칸의 오른팔은 티르
  ['yeoul', 'm', 31, { skills: { hunt: 2 } }],
  ['neoreok', 'm', 42, { skills: { hunt: 1, craft: 1 } }],
  ['garam', 'm', 26, { skills: { hunt: 1 } }],
  // 옛 이름 버들(씨앗 자리 다음 사람 이름이었다), 지금은 이름 없는 족장의 아내 — 씨앗 자리 다음 사람은 루마
  ['beodeul', 'f', 36, { skills: { gather: 2 } }],
  ['darae', 'f', 30, { skills: { hunt: 1, gather: 1 } }],
  ['eru', 'f', 27, { named: 9, skills: { gather: 2 } }],
  ['meoru', 'f', 33, { skills: { hunt: 1, gather: 1 } }],
  ['dallae', 'f', 24, { skills: { gather: 1 } }],
  ['bora', 'f', 40, { skills: { gather: 2, craft: 1 } }],
  ['ruma', 'f', 19, { named: 7, skills: { gather: 1 } }],
  ['sandeul', 'f', 29, { skills: { gather: 1, craft: 1 } }],
  // ── 노인 ──
  ['kern', 'm', 68, { named: 5, skills: { lore: 3 }, traits: ['storyteller'], advisor: { seat: 'elder', stance: 'cautious' } }],
  ['eoksae', 'f', 61, { skills: { gather: 1 } }],
  ['deunggeol', 'm', 57, { skills: { craft: 2 } }],
  // ── 아이 (부모) ──
  ['dotori', 'm', 9, { parents: ['naru', 'beodeul'] }],
  ['kong', 'f', 5, { parents: ['naru', 'beodeul'] }],
  ['saebyeok', 'f', 11, { parents: ['rokan', 'meoru'] }],
  ['byeol', 'm', 7, { parents: ['rokan', 'meoru'] }],
  ['bangul', 'f', 3, { parents: ['rokan', 'meoru'] }],
  ['gaeam', 'm', 8, { parents: ['yeoul', 'darae'] }],
  ['noru', 'm', 4, { parents: ['yeoul', 'darae'] }],
  ['daram', 'f', 6, { parents: ['neoreok', 'bora'] }],
  ['achim', 'm', 12, { parents: ['neoreok', 'bora'] }],
  ['gureum', 'f', 2, { parents: ['bar', 'eru'] }],
  ['jeka', 'm', 9, { named: 8, parents: ['garam', 'dallae'] }],
  ['jindal', 'f', 1, { parents: ['garam', 'dallae'] }],
];

/** 성인의 부모가 노인인 경우 (가족 관계) */
const elderParents: Record<string, string[]> = {
  bora: ['deunggeol', 'eoksae'],
  neoreok: ['kern'],
  beodeul: ['seori'],
};

export const ch1People: PresetPerson[] = rows.map(([id, sex, age, extra]) => ({
  id,
  sex,
  age,
  ...extra,
  ...(elderParents[id] ? { parents: elderParents[id] } : {}),
}));

const P = 'preset.grey_river';
const A = 'preset.grey_river_autumn';

const landFacts: LandFact[] = (['terrain', 'climate', 'rain', 'river', 'soil', 'danger'] as const).map((f) => ({
  icon: f,
  label: `${P}.land.${f}.label`,
  value: `${P}.land.${f}.value`,
  ...(f === 'danger' ? { tone: 'warn' as const } : {}),
}));
const land = { title: `${P}.land.title`, subtitle: `${P}.land.subtitle`, intro: `${P}.land.intro`, facts: landFacts };
const nameSuggestions = ['tribe.suggest.grey_river', 'tribe.suggest.willow_brook', 'tribe.suggest.white_ford', 'tribe.suggest.dawn_fire'];
const discovered = ['river_bend', 'reindeer_ford', 'east_steppe', 'north_forest', 'south_marsh'];
/** 인트로 줄 키. 2026-11-25 4차 피드백: 인트로를 8초 안팎으로 — 4줄 */
const INTRO_LINES = 4;
const lines = (k: string) => Array.from({ length: INTRO_LINES }, (_, i) => `${k}.intro.${i + 1}`);

/** 기본 시작: 긴 겨울을 막 넘긴 봄 (1년차 3월 녹는달). DESIGN.md §10.2 */
export const ch1SpringPreset: StartPreset = {
  id: 'grey_river',
  presentation: {
    chapterLabel: `${P}.chapter`,
    introLines: lines(P),
    nameSuggestions,
    meta: `${P}.meta`,
    tagline: `${P}.tagline`,
    land,
    chronicleOpening: `${P}.chronicle`,
  },
  shelterUnits: 5,
  startMonthIndex: CH1_START_MONTH_INDEX,
  campPlace: 'river_bend',
  shelter: 'tent',
  // 겨울 끝의 기침: 늙은 채집꾼(eoksae) (어른 케른은 건강하다 — C5를 위해)
  people: ch1People.map((p) => (p.id === 'eoksae' ? { ...p, ailing: { kind: 'cough', severity: 1 as const, phases: 4 } } : p)),
  food: [
    { kind: 'roots', kg: 120 },
    { kind: 'dried_meat', kg: 80 },
  ],
  firewood: 80,
  goods: { hide: 4, bear_hide: 0, spear: 14, knife: 9, net: 1, willow_bark: 0 },
  cohesion: 55,
  discovered,
  animals: {
    reindeer: { state: 'migrating', at: 'reindeer_ford', known: true, vars: {} },
    wolves: { state: 'roaming', known: true, vars: {} },
    bear: { state: 'active', at: 'north_forest', known: false, vars: {} },
    red_deer: { state: 'scattered', known: false, vars: {} },
    bison: { state: 'far', known: true, vars: {} },
    fish: { state: 'running', known: true, vars: {} },
  },
  knowledge: [],
};

const Y2 = 'preset.year2_spring';

/** 숨은 개발용 시작: 2년차 봄 (R2-c, 2026-11-27). 계절 턴을 측정하고 직접 보려고 1년차를 무난히 넘긴 부족으로 시작한다.
 *  개발 모드 주소 ?preset=year2_spring. 바탕은 sure 100판의 2년차 3월 월초(인구 p50 32, 장작 p50 1,027kg, 결속 p50 44,
 *  지식 끌개·얼음 낚시·털옷·고기 말리기, 장작 덧집)보다 조금 나은 쪽: 죽은 사람 없음, 식량 약 15일치(sure p90 16일치).
 *  켜진 칸은 갈돌(1년차 6~8월에 일함), 끌개 엮기를 마쳐 끌개 칸에 절반 선물(sled 지식의 grantEffects) */
export const ch1Year2SpringPreset: StartPreset = {
  ...ch1SpringPreset,
  id: 'year2_spring',
  hidden: true,
  presentation: {
    ...ch1SpringPreset.presentation,
    introLines: lines(Y2),
    tagline: `${Y2}.tagline`,
    chronicleOpening: `${Y2}.chronicle`,
  },
  elapsedMonths: 12,
  // 한 해가 지났다: 모두 한 살 더 먹었다 (나이 구간이 바뀌는 사람은 없다)
  people: ch1People.map((p) => ({ ...p, age: p.age + 1 })),
  food: [
    { kind: 'dried_meat', kg: 280 },
    { kind: 'raw_meat', kg: 150 },
  ],
  firewood: 800,
  goods: { hide: 10, bear_hide: 0, spear: 14, knife: 9, net: 3, willow_bark: 0 },
  cohesion: 52,
  knowledge: ['meat_drying', 'sled', 'ice_fishing', 'fur_clothes'],
  facilities: { wood_shed: 1 },
  techDone: [{ id: 'grinding_stone', workedMonths: [4, 5, 6] }],
};

const F = 'preset.year1_feb';

/** 숨은 개발용 시작: 1년차 2월(얼음달) 월초, 넘어가기 직전 (S1-c, DESIGN §C10 "year1_feb"). 개발 모드 주소 ?preset=year1_feb.
 *  **S1-d 다시 잼 (2026-12-01)**: 발전이 연 식량 수단 · winter_fish 2.5 · 굶주림 규칙(B2) · 장작 몫(B3) · 도토리 2명 뒤 같은 명령으로
 *  식량 p50 83kg = 2.9일치(p10 0 · p90 13.9일치, 견과 71kg), 장작 p50 970kg(p10 799 · p90 1,140, B3로 겨울에 장작을 덜 쌓음), 결속 p50 57.
 *  인구 34 · 지식 넷(85판) · 갈돌 · 돌창 손질 67% · 끌개 50% · 가죽 3 · 그물 3은 같다. 아래는 S1-c 때 근거다.
 *  값은 S1 규칙(winter_fish 6.5, 계절 배율 봄 1.7 · 여름 1.2 · 가을 1.3 · 겨울 2.2)으로 돈 sure 100판의 게임 달 12 월초 p50
 *  (`npm run sim -- --games 100 --strategy sure --turns 12 --at-month 12`, 2026-11-30):
 *  34명(어른 18 · 노인 4 · 아이 12, 사망 p50 0), 식량 p50 3kg = 0.1일치(p10 0 · p90 12.6일치), 장작 p50 1,092kg, 결속 p50 56,
 *  천막(100판), 장작 덧집 1(100판), 지식 가죽옷 짓기 · 얼음 낚시 · 고기 말리기 · 끌개 엮기(89판), 가죽 3 · 그물 3,
 *  켜진 칸 갈돌(100판), 연구 목표 돌창 손질 67%(100판), 끌개 50%(끌개 엮기 선물, 100판).
 *  짐승은 1월 말 상태(2월 첫 순의 세계 변화가 그 위에 걸린다): 순록 남쪽, 늑대 떠돎(64판), 곰 북쪽 굴에서 겨울잠, 붉은사슴 흩어짐, 물고기 드묾 */
export const ch1Year1FebPreset: StartPreset = {
  ...ch1SpringPreset,
  id: 'year1_feb',
  hidden: true,
  presentation: {
    ...ch1SpringPreset.presentation,
    introLines: lines(F),
    tagline: `${F}.tagline`,
    chronicleOpening: `${F}.chronicle`,
  },
  elapsedMonths: 11,
  people: ch1People,
  food: [{ kind: 'nuts', kg: 83 }],
  firewood: 970,
  goods: { hide: 3, bear_hide: 0, spear: 14, knife: 9, net: 3, willow_bark: 0 },
  cohesion: 57,
  animals: {
    reindeer: { state: 'south', known: true, vars: {} },
    wolves: { state: 'roaming', known: true, vars: {} },
    bear: { state: 'denning', at: 'north_cave', known: false, vars: {} },
    red_deer: { state: 'scattered', known: false, vars: {} },
    bison: { state: 'near', at: 'east_steppe', known: true, vars: {} },
    fish: { state: 'scarce', known: true, vars: {} },
  },
  knowledge: ['fur_clothes', 'ice_fishing', 'meat_drying', 'sled'],
  facilities: { wood_shed: 1 },
  // 갈돌: 4월 첫 갈래 선물 1/3 뒤 연구 무리 1명이 5~8월에 일해 켬
  techDone: [{ id: 'grinding_stone', workedMonths: [2, 3, 4, 5, 6] }],
  // 돌창 손질: 9월부터 한 달 1/3씩 (일 3 중 2 = 67%)
  research: { target: 'stone_spear', progress: [{ id: 'stone_spear', share: 2 / 3, workedMonths: [6, 7, 8, 9, 10, 11] }] },
};

/** 숨은 시작: 시험 플레이 재현 테스트용 늦가을 (낙엽달). 화면의 시작에는 나오지 않는다 */
export const ch1AutumnPreset: StartPreset = {
  ...ch1SpringPreset,
  id: 'grey_river_autumn',
  hidden: true,
  presentation: {
    ...ch1SpringPreset.presentation,
    introLines: lines(A),
    meta: `${A}.meta`,
    tagline: `${A}.tagline`,
    chronicleOpening: `${A}.chronicle`,
  },
  startMonthIndex: CH1_AUTUMN_MONTH_INDEX,
  people: ch1People,
  food: [
    { kind: 'raw_meat', kg: 220 },
    { kind: 'roots', kg: 200 },
    { kind: 'dried_meat', kg: 100 },
  ],
  firewood: 150,
  goods: { hide: 12, bear_hide: 0, spear: 14, knife: 9, net: 1, willow_bark: 0 },
  cohesion: 60,
  animals: {
    reindeer: { state: 'migrating', at: 'reindeer_ford', known: true, vars: {} },
    wolves: { state: 'near_camp', at: 'river_bend', known: true, vars: { hunger: 1 } },
    bear: { state: 'active', at: 'north_cave', known: false, vars: {} },
    red_deer: { state: 'scattered', known: false, vars: {} },
    bison: { state: 'near', at: 'east_steppe', known: true, vars: {} },
    fish: { state: 'scarce', known: true, vars: {} },
  },
};

// ── 줄기 개발용 프리셋 (S2-d-3): 2년차 봄 시작(year2_spring)을 바탕으로 철을 옮기고 관계 · 줄기를 미리 채운다.
//    개발 모드 주소 ?preset=<id>로만 고른다. 무엇을 보면 되는지는 docs/playtest/README.md "줄기 개발용 프리셋".
//    턴 번호는 첫 턴 = 1 (줄기 since 0 = 첫 턴에 때가 됨, since 1 = 다음 턴에 때가 됨).

/** 프리셋 화면 글 (인트로 넷 · 한 줄 · 연대기 첫 문장) */
const devPresentation = (k: string) => ({ ...ch1Year2SpringPreset.presentation, introLines: lines(k), tagline: `${k}.tagline`, chronicleOpening: `${k}.chronicle` });

/** ?preset=mora_turned: 2년차 봄 초입. 모라 등 돌림(두 판정), 3-B ① 발길은 지났고 ② "떠나겠다"는 다음 계절부터 올 수 있다.
 *  이번 봄에 연구에 박차를 고르면 화해로 닫힌다 (연구 목표를 먼저 정해야 박차 카드가 나온다) */
export const ch1MoraTurnedPreset: StartPreset = {
  ...ch1Year2SpringPreset,
  id: 'mora_turned',
  presentation: devPresentation('preset.mora_turned'),
  bonds: { artisan: { level: 'turned', stayed: 2, since: 0 } },
  arcs: { mora_reed_lake: { stage: 'leave', since: 1, opened: 0, pushed: 0, history: [{ stage: 'drift', option: 'scene', month: 7, turn: 0 }] } },
  counters: { mora_rest_seasons: 0 },
};

/** ?preset=kern_warn2: 2년차 가을 초입. 케른 경고 2 · 알림 1(기침, 4-B ①을 지남), 아픈 사람 셋(케른 포함), 장작 낮음.
 *  돌보기 카드에 "기침하는 케른을 돌봄"이 보인다 (알림이 둘이면 "누워 있는"). 이번 가을에 무시가 한 번 더 쌓이면(경고 3) 다음 턴 초입에 ② 누움 */
export const ch1KernWarn2Preset: StartPreset = {
  ...ch1Year2SpringPreset,
  id: 'kern_warn2',
  presentation: devPresentation('preset.kern_warn2'),
  elapsedMonths: 18,
  people: ch1Year2SpringPreset.people.map((p) =>
    p.id === 'kern'
      ? { ...p, ailing: { kind: 'cough', severity: 1 as const, phases: 9 } }
      : p.id === 'eoksae'
        ? { ...p, ailing: { kind: 'fever', severity: 2 as const, phases: 6 } }
        : p.id === 'deunggeol'
          ? { ...p, ailing: { kind: 'fracture', severity: 2 as const, phases: 9 } }
          : p,
  ),
  food: [
    { kind: 'dried_meat', kg: 420 },
    { kind: 'nuts', kg: 200 },
  ],
  firewood: 120,
  bonds: { elder: { warnings: 2, omens: [0] } },
  arcs: { kern_last_winter: { stage: 'abed', since: 0, opened: 0, pushed: 0, history: [{ stage: 'cough', option: 'scene', month: 16, turn: 0 }] } },
};

/** ?preset=rokan_demand: 2년차 여름 초입. 로칸 등 돌림 두 판정, 1-A가 열려 이번 여름 한가운데에 ① 요구 사건이 온다
 *  (약속 → 다음 봄에 사냥을 안 고르면 떠남 / 거절 → 다음 턴 초입에 사냥꾼 몇과 떠남) */
export const ch1RokanDemandPreset: StartPreset = {
  ...ch1Year2SpringPreset,
  id: 'rokan_demand',
  presentation: devPresentation('preset.rokan_demand'),
  elapsedMonths: 15,
  bonds: { hunt_leader: { level: 'turned', stayed: 2, since: 0 } },
  arcs: { rokan_north: { stage: 'demand', since: 0, opened: 0, pushed: 0, history: [] } },
  counters: { rokan_kept_home: 2 },
};

/** ?preset=chief_succession (S2-d-4 마무리): 2년차 봄 초입, 족장 나루가 시작 직전에 죽어 자리가 비었다.
 *  첫 턴 시작(전략 고르기 전)에 계승 사건이 열리고 후보 셋이 나온다: 이름 있는 사람 둘(티르 · 바르) + 가장 나이 많은 어른
 *  (족장의 아이들은 아직 어른이 아니라 핏줄 후보는 없다) */
export const ch1ChiefSuccessionPreset: StartPreset = {
  ...ch1Year2SpringPreset,
  id: 'chief_succession',
  presentation: devPresentation('preset.chief_succession'),
  chiefVacant: true,
};

/** ?preset=year2_cave (S3-B-c-1): 2년차 봄 초입, 바위굴에 사는 부족. 땅 그림의 굴 야영지(천막 없이 입구 불빛)와
 *  야영지 둘레 표식 · 경로를 보려는 개발용 시작이다. 나머지는 year2_spring과 같다 */
export const ch1Year2CavePreset: StartPreset = {
  ...ch1Year2SpringPreset,
  id: 'year2_cave',
  presentation: devPresentation('preset.year2_cave'),
  campPlace: 'north_cave',
  shelter: 'rock_cave',
  shelterUnits: 1,
};
