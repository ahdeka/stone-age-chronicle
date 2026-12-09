// 땅 위 표식 연결표 (S3-B-b, docs/plan/s3-ui-b.md §5). UI 쪽 데이터 — 엔진 · 콘텐츠는 바꾸지 않는다.
// 장소 id는 엔진의 장소 id 그대로(ch1 world.ts). `@`로 시작하는 것은 땅 그림 위의 닻(장소가 아닌 점),
// `$camp`는 지금 야영지(campOf: 거처의 자리 shelter.place, 없으면 state.campPlace — 시작 river_bend, 굴로 옮기면 north_cave).
// 좌표는 땅 그림 좌표계 1600×1000 (tools/land/genLand.ts와 맞춤).
// 자리는 상황 화면의 안전 영역(상단 띠 · 왼쪽 기둥 · 오른쪽 명령판을 뺀 곳, src/ui/b/layout.ts)에 들어오게 정했다(S3-B-c-1):
// 1366×650에서 표식 가운데는 땅 x 534~965 · y 226~779. 시험 src/ui/b/layout.test.ts가 두 화면 크기에서 확인한다.

import type { ChapterDefinition, GameState, Id } from '../../engine';

export const LAND_W = 1600;
export const LAND_H = 1000;

export interface Pt {
  x: number;
  y: number;
}

/** 장소 · 닻의 자리 */
export const LAND_POINTS: Record<string, Pt> = {
  river_bend: { x: 690, y: 470 },
  north_forest: { x: 815, y: 290 },
  north_cave: { x: 560, y: 290 },
  east_steppe: { x: 920, y: 590 },
  reindeer_ford: { x: 940, y: 330 },
  south_marsh: { x: 600, y: 740 },
  /** 갈대호수는 땅 그림 밖 — 오른쪽 가장자리 쪽 표식 (자리 = 표식의 오른쪽 끝) */
  reed_lake: { x: 1085, y: 770 },
  /** 강 (야영지 옆 물줄기 위) */
  '@river': { x: 860, y: 440 },
  /** 올가미 자리 (야영지 가까운 숲 가장자리) */
  '@snare': { x: 580, y: 370 },
};

/** 야영지 가까이 (늑대처럼 야영지 둘레에 붙는 표식). 거처마다 천막 · 굴 그림과 이름을 피한 자리 */
export const CAMP_NEAR: Record<string, Pt> = {
  river_bend: { x: 540, y: 430 },
  north_cave: { x: 700, y: 420 },
};

/** 진행 중 무리 글: 도착점 위 (땅 단위). 가장자리 장소면 왼쪽으로 비켜 화면 안에 */
export const PARTY_DY = -50;
export const PARTY_EDGE_DX = -150;

/** 야영지 이름 글자의 자리: 야영지 아래 (땅 단위) */
export const CAMP_NAME_DY = 74;

/** 땅 밖에 있는 장소 (가장자리 쪽 표식) */
export const EDGE_PLACES: ReadonlySet<string> = new Set(['reed_lake']);

/** 넓은 땅 이름 (흐린 글자, 표식과 겹치지 않는 자리) — 글자 키.
 *  누구나 아는 땅 모양 이름(강)은 쓰지 않는다 (C-2-1 조정, 2026-12-09) — 강 표식의 장소 글(ui.land.river)은 그대로 */
export const REGION_LABELS: { key: string; x: number; y: number; rotate?: number }[] = [
  { key: 'place.north_forest', x: 740, y: 225 },
  { key: 'place.east_steppe', x: 920, y: 700 },
  { key: 'place.south_marsh', x: 600, y: 690 },
];

export type MarkTone = 'danger' | 'info' | 'memory' | 'guest';

export interface MarkSpec {
  /** 장소 id · 닻 · $camp(야영지) · $near(야영지 가까이, CAMP_NEAR) */
  at: string;
  icon: string;
  tone: MarkTone;
  /** 표식 글자 (ui.land.mark.*) */
  label: string;
}

/** 소식 키 → 표식. 장소가 없는 소식은 NEWS_NO_MARK에 (모든 소식 키는 둘 중 하나에 — 시험) */
export const NEWS_MARKS: Record<string, MarkSpec> = {
  'news.bear.awake': { at: 'north_forest', icon: 'bear', tone: 'danger', label: 'ui.land.mark.bear_awake' },
  'news.bear.denning': { at: 'north_cave', icon: 'bear', tone: 'info', label: 'ui.land.mark.bear_den' },
  'news.wolves.near': { at: '$near', icon: 'wolf', tone: 'danger', label: 'ui.land.mark.wolves' },
  'news.reindeer.migrating': { at: 'east_steppe', icon: 'reindeer', tone: 'info', label: 'ui.land.mark.reindeer' },
  'news.reindeer.north': { at: 'reindeer_ford', icon: 'reindeer', tone: 'info', label: 'ui.land.mark.reindeer_north' },
  'news.thaw': { at: '@river', icon: 'fish', tone: 'info', label: 'ui.land.mark.fish' },
  'news.river_ice': { at: '@river', icon: 'snow', tone: 'info', label: 'ui.land.mark.ice' },
  'news.reed_lake.known': { at: 'reed_lake', icon: 'stranger', tone: 'info', label: 'ui.land.mark.strangers' },
  'news.deer.crossing': { at: 'reindeer_ford', icon: 'deer', tone: 'info', label: 'ui.land.mark.deer' },
  'news.birds': { at: 'south_marsh', icon: 'bird', tone: 'info', label: 'ui.land.mark.birds' },
  'news.nuts': { at: 'north_forest', icon: 'nut', tone: 'info', label: 'ui.land.mark.nuts' },
};

/** 장소가 없는 소식 — 표식 없이 상황 글에만 (굶주림 · 날씨 · 앓는 사람 · 케른의 옛이야기 …) */
export const NEWS_NO_MARK: ReadonlySet<string> = new Set([
  'news.ailing',
  'news.blizzard',
  'news.cache.unknown',
  'news.cold_snap',
  'news.firewood_low',
  'news.food_low',
  'news.hides',
  'news.hunger',
  'news.kern.early_frost',
  'news.kern.thaw',
  'news.summer_spoil',
  'news.winter_coming',
  'brief.news.quiet',
]);

/** 예약 사건 → 표식 (기다리는 손님 · 약속만. 플레이어가 모르는 예약은 보이지 않는다) */
export const SCHEDULED_MARKS: Record<string, MarkSpec> = {
  reed_lake_return: { at: 'reed_lake', icon: 'stranger', tone: 'guest', label: 'ui.land.mark.guest' },
  reed_lake_autumn: { at: 'reed_lake', icon: 'stranger', tone: 'guest', label: 'ui.land.mark.guest' },
  reed_lake_winter_visit: { at: 'reed_lake', icon: 'stranger', tone: 'guest', label: 'ui.land.mark.guest' },
};
/** 표식으로 보이지 않는 예약 (곰이 깨어남처럼 플레이어가 모르는 일) */
export const SCHEDULED_HIDDEN: ReadonlySet<string> = new Set(['bear_wakes', 'bear_returns']);

/**
 * 식량 · 큰 일 전략 → 경로의 도착점. 전략의 `place`가 먼저, 그다음 id 표, 그다음 범주 표.
 * `$camp` = 야영지 둘레 일(경로 없이 야영지 표식만 강조), null = 경로 없음.
 * `$cache` = 묶인 은닉물 자리(부르는 쪽이 넘김).
 */
export const ROUTE_BY_POLICY: Record<string, string | null> = {
  move_to_cave: 'north_cave',
  recover_cache: '$cache',
  ice_hole_fishing: '@river',
};
export const ROUTE_BY_CATEGORY: Record<string, string | null> = {
  fish: '@river',
  trap: '@snare',
  gather: '$camp',
  hold: '$camp',
  store: '$camp',
  hunt: 'north_forest',
};

export interface LandMark {
  /** 같은 표식이 둘 생기지 않게 (소식 키 · 은닉물 id · 예약 uid) */
  id: string;
  at: string;
  x: number;
  y: number;
  icon: string;
  tone: MarkTone;
  label: string;
  /** 장소 이름 글자 키 (닻은 강 이름) */
  placeKey: string;
  edge: boolean;
}

/**
 * 지금 야영지(사는 곳): 거처의 자리(shelter.place)가 땅 그림에 있으면 그곳, 없으면 state.campPlace.
 * 엔진은 거처를 옮겨도(바위굴 차지) campPlace를 바꾸지 않는다 — 표식 · 이름 · 경로 출발점 · 단계 띠 자르기 모두 이 함수로 (2026-12-08 후기 9)
 */
export function campOf(state: GameState): Id {
  const p = state.shelter.place;
  return p && LAND_POINTS[p] ? p : state.campPlace;
}

/** 자리 → 좌표 ($camp는 야영지, $near는 야영지 가까이) */
export function pointOf(state: GameState, at: string): Pt {
  const camp = campOf(state);
  if (at === '$near') return CAMP_NEAR[camp] ?? CAMP_NEAR.river_bend!;
  const id = at === '$camp' ? camp : at;
  return LAND_POINTS[id] ?? LAND_POINTS[camp] ?? LAND_POINTS.river_bend!;
}

function placeKeyOf(state: GameState, at: string): string {
  if (at === '@river') return 'ui.land.river';
  if (at.startsWith('@')) return `place.${campOf(state)}`;
  return `place.${at === '$camp' || at === '$near' ? campOf(state) : at}`;
}

/** 같은 자리 표식끼리 세로 간격 (원 44 + 글 한 줄이 1366×650에서 겹치지 않는 값) */
export const MARK_STACK = 95;
/** 이 높이(땅 y)보다 아래 자리는 위로 쌓는다 (안전 영역 밖으로 나가지 않게) */
export const STACK_FLIP_Y = 500;

/** 이번 턴 땅 위 표식: 소식 + 묻어 둔 고기 + 기다리는 손님. 같은 자리에 여럿이면 쌓는다(위쪽 자리는 아래로, 아래쪽 자리는 위로) */
export function landMarks(state: GameState, newsKeys: readonly string[]): LandMark[] {
  const specs: { id: string; spec: MarkSpec }[] = [];
  for (const k of newsKeys) {
    const spec = NEWS_MARKS[k];
    if (spec) specs.push({ id: k, spec });
  }
  for (const c of state.caches) specs.push({ id: `cache:${c.id}`, spec: { at: c.place, icon: 'bone', tone: 'memory', label: 'ui.land.mark.cache' } });
  for (const s of state.scheduled) {
    const spec = SCHEDULED_MARKS[s.event];
    if (spec) specs.push({ id: `guest:${s.event}`, spec });
  }
  const seen = new Set<string>();
  const perPoint = new Map<string, number>();
  const out: LandMark[] = [];
  for (const { id, spec } of specs) {
    if (seen.has(id)) continue;
    seen.add(id);
    const p = pointOf(state, spec.at);
    const key = `${p.x},${p.y}`;
    const n = perPoint.get(key) ?? 0;
    perPoint.set(key, n + 1);
    const atId = spec.at === '$camp' || spec.at === '$near' ? campOf(state) : spec.at;
    out.push({
      id,
      at: atId,
      x: p.x,
      y: p.y + n * MARK_STACK * (p.y > STACK_FLIP_Y ? -1 : 1),
      icon: spec.icon,
      tone: spec.tone,
      label: spec.label,
      placeKey: placeKeyOf(state, spec.at),
      edge: EDGE_PLACES.has(atId),
    });
  }
  return out;
}

/**
 * 이번 턴 고른 식량 전략(큰 일이면 큰 일)의 경로 도착점과 무리 (진행 화면, S3-B-d-1).
 * 묶인 은닉물 자리는 그 후보의 자리, 없으면 첫 은닉물.
 */
export function planRoute(def: ChapterDefinition, state: GameState): { policyId: Id; target: string | null; crew: number; leaderId?: Id } | undefined {
  const e = state.work.plan.find((x) => x.slot === 'major') ?? state.work.plan.find((x) => x.slot === 'food');
  if (!e) return undefined;
  const target = routeTarget(def, e.bound.policyId, e.bound.place ?? state.caches[0]?.place);
  return { policyId: e.bound.policyId, target, crew: e.bound.crew.length, ...(e.bound.leaderId ? { leaderId: e.bound.leaderId } : {}) };
}

/** 전략 → 경로 도착점 (경로를 그리지 않으면 null, 야영지 둘레 일이면 '$camp') */
export function routeTarget(def: ChapterDefinition, policyId: Id, cachePlace?: Id): string | null {
  const p = def.content.policies.find((x) => x.id === policyId);
  if (!p) return null;
  if (p.place) return p.place;
  if (policyId in ROUTE_BY_POLICY) {
    const t = ROUTE_BY_POLICY[policyId] ?? null;
    return t === '$cache' ? (cachePlace ?? null) : t;
  }
  return ROUTE_BY_CATEGORY[p.category] ?? null;
}
