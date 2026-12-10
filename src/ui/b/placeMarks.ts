// 땅 위 표식 자리 잡기 (S3-B-c-2, 계획 §7 · §8.0 "표식끼리 겹침").
// landMarks가 정한 자리(같은 자리는 쌓음)에서 시작해, 세 화면 크기(SCREEN_SIZES) 모두에서
//  - 안전 영역(패널 사이) 안이고
//  - 먼저 놓인 표식 · 야영지 그림 · 야영지 이름과 겹치지 않는
// 첫 후보 자리를 고른다. 넓은 땅 이름(분위기 글)은 표식과 겹치면 숨긴다 — 표식 글에 장소 이름이 이미 있다.
// 화면 크기마다 글자 px는 같고 땅만 커지므로, 세 크기를 모두 재 본다(시험 layout.test.ts가 같은 함수를 쓴다).

import type { GameState } from '../../engine';
import { CAMP_NAME_DY, EDGE_PLACES, FLAG_PX, REGION_LABELS, campOf, flagPoint, pointOf, unknownAt, type LandMark, type Pt } from './landMarks';
import { SCREEN_SIZES, campNameWidth, landToScreen, markBoxes, overlaps, regionWidth, safeArea, tagWidth, type Rect } from './layout';

/** 야영지 그림이 차지하는 곳 (땅 단위, 야영지 자리 기준 왼쪽 · 오른쪽 · 위 · 아래). 표식이 천막 · 굴 위에 앉지 않게 */
export const CAMP_BOX: Record<string, { l: number; r: number; t: number; b: number }> = {
  tent: { l: 115, r: 115, t: 65, b: 35 },
  rock_cave: { l: 85, r: 85, t: 65, b: 55 },
};

/** 표식끼리 · 야영지와 띄울 틈 (px). 시험은 닿지만 않으면 되고, 자리 잡기는 이만큼 띄운 자리를 먼저 찾는다 */
export const MARK_GAP = 6;

/** 자리 후보 (땅 단위, 처음 자리 다음에 장소 자리에서 이만큼 비킨 곳): 가까운 것부터. 위아래는 쌓기 간격, 옆은 표식 글 반 폭쯤 */
const NUDGE: readonly Pt[] = (() => {
  const out: Pt[] = [];
  for (const y of [0, 95, -95, 190, -190]) for (const x of [0, 150, -150, 260, -260]) out.push({ x, y });
  return out.sort((a, b) => Math.hypot(a.x, a.y * 1.4) - Math.hypot(b.x, b.y * 1.4));
})();

export interface Placed {
  marks: LandMark[];
  /** 숨길 넓은 땅 이름 (REGION_LABELS의 key) */
  hiddenRegions: Set<string>;
}

type Sizes = readonly (readonly [number, number])[];

function shift(r: Rect, c: Pt): Rect {
  return { left: c.x + r.left, right: c.x + r.right, top: c.y + r.top, bottom: c.y + r.bottom };
}

/** 한 화면 크기에서 표식의 상자들 (px) */
export function markRects(m: LandMark, p: Pt, tag: string, w: number, h: number): Rect[] {
  const c = landToScreen(w, h, p);
  return markBoxes(tag, m.edge).map((r) => shift(r, c));
}

/** 한 화면 크기에서 늘 있는 것: 야영지 그림 · 야영지 이름 · 부족 깃발 (px) */
export function campRects(state: GameState, campName: string, w: number, h: number): Rect[] {
  const camp = pointOf(state, '$camp');
  const box = CAMP_BOX[state.shelter?.kind ?? 'tent'] ?? CAMP_BOX.tent!;
  const a = landToScreen(w, h, { x: camp.x - box.l, y: camp.y - box.t });
  const b = landToScreen(w, h, { x: camp.x + box.r, y: camp.y + box.b });
  const n = landToScreen(w, h, { x: camp.x, y: camp.y + CAMP_NAME_DY });
  const half = campNameWidth(campName) / 2;
  return [
    { left: a.x, top: a.y, right: b.x, bottom: b.y },
    { left: n.x - half, right: n.x + half, top: n.y, bottom: n.y + 22 },
    flagRect(state, w, h),
  ];
}

/** 부족 깃발 (px): 자리 = 깃대 아래 끝, 위로 마름모 (land.module.css .flag) */
export function flagRect(state: GameState, w: number, h: number): Rect {
  const f = landToScreen(w, h, flagPoint(state));
  return { left: f.x - FLAG_PX.w / 2, right: f.x + FLAG_PX.w / 2, top: f.y - FLAG_PX.h, bottom: f.y };
}

/** "??" 알약 (px): 장소 자리 가운데, 가장자리면 "?? 쪽"이 자리에서 왼쪽으로 (land.module.css .unknown) */
export function unknownRect(id: string, text: string, w: number, h: number): Rect {
  const c = landToScreen(w, h, unknownAt(id));
  const tw = tagWidth(text);
  return EDGE_PLACES.has(id) ? { left: c.x - tw, right: c.x, top: c.y - 14, bottom: c.y + 14 } : { left: c.x - tw / 2, right: c.x + tw / 2, top: c.y - 14, bottom: c.y + 14 };
}

/** 한 화면 크기에서 넓은 땅 이름 상자 (px) */
export function regionRect(r: (typeof REGION_LABELS)[number], text: string, w: number, h: number): Rect {
  const c = landToScreen(w, h, r);
  const half = regionWidth(text) / 2;
  return { left: c.x - half, right: c.x + half, top: c.y - 14, bottom: c.y + 14 };
}

function within(area: Rect, r: Rect): boolean {
  return r.left >= area.left && r.right <= area.right && r.top >= area.top && r.bottom <= area.bottom;
}

/**
 * 표식 자리 잡기. tagOf = 표식 글(이름 + 장소), regionText = 땅 이름 글, campName = 야영지 이름.
 * 위험 표식이 먼저 좋은 자리를 갖는다. 맞는 자리가 없으면 처음 자리 그대로(시험이 잡는다).
 */
export function placeMarks(
  state: GameState,
  marks: readonly LandMark[],
  tagOf: (m: LandMark) => string,
  regionText: (key: string) => string,
  campName: string,
  sizes: Sizes = SCREEN_SIZES,
  unknowns: readonly string[] = [],
): Placed {
  const order = [...marks].sort((a, b) => Number(b.tone === 'danger') - Number(a.tone === 'danger'));
  const unk = (w: number, h: number) => unknowns.map((id) => unknownRect(id, EDGE_PLACES.has(id) ? UNKNOWN_EDGE_TEXT : UNKNOWN_TEXT, w, h));
  const taken: Map<string, Rect[]> = new Map(sizes.map(([w, h]) => [`${w}x${h}`, [...campRects(state, campName, w, h), ...unk(w, h)]]));
  const out: LandMark[] = [];
  for (const m of order) {
    const tag = tagOf(m);
    const base = pointOf(state, m.at === campOf(state) ? '$camp' : m.at);
    const tries: Pt[] = [{ x: m.x, y: m.y }, ...NUDGE.map((d) => ({ x: base.x + d.x, y: base.y + d.y }))];
    // 겹침 수 (안전 영역 밖은 크게): 0인 첫 후보, 없으면 가장 적은 후보
    const cost = (p: Pt) =>
      sizes.reduce((n, [w, h]) => {
        const rs = markRects(m, p, tag, w, h);
        const area = safeArea(w, h);
        const busy = taken.get(`${w}x${h}`)!;
        return n + rs.filter((r) => !within(area, r)).length * 100 + rs.reduce((k, r) => k + busy.filter((q) => overlaps(r, q, MARK_GAP)).length, 0);
      }, 0);
    let p = tries[0]!;
    let best = Infinity;
    for (const t of tries) {
      const c = cost(t);
      if (c < best) [p, best] = [t, c];
      if (c === 0) break;
    }
    for (const [w, h] of sizes) taken.get(`${w}x${h}`)!.push(...markRects(m, p, tag, w, h));
    out.push({ ...m, x: p.x, y: p.y });
  }
  // 처음 차례(소식 순서)로 돌려 놓는다 (화면 읽기 순서)
  const placed = marks.map((m) => out.find((x) => x.id === m.id)!);
  const hiddenRegions = new Set<string>();
  for (const r of REGION_LABELS) {
    const text = regionText(r.key);
    const hit = sizes.some(([w, h]) => {
      const rr = regionRect(r, text, w, h);
      return placed.some((m) => markRects(m, m, tagOf(m), w, h).some((q) => overlaps(rr, q)));
    });
    if (hit) hiddenRegions.add(r.key);
  }
  return { marks: placed, hiddenRegions };
}

/** "??" 글 폭 어림에 쓰는 글 (ko: ui.land.unknown · "{place} 쪽") — 자리 잡기는 언어를 모른다 */
export const UNKNOWN_TEXT = '??';
export const UNKNOWN_EDGE_TEXT = '?? 쪽';
