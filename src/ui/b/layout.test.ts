// 안전 영역 시험 (S3-B-c-1): 상단 띠와 패널을 뺀 가운데에 땅 위 표식 · 장소 이름 · 야영지 이름 · 경로 끝점 · 무리 글이 들어오는가.
// 1366×650 · 1536×695 · 1920×950 (S3-B-c-2에서 사용자 노트북 크기를 더함), 야영지 둘(강 굽이 · 바위굴), 같은 자리에 둘이 쌓인 경우까지.
// 글자 폭은 어림(layout.ts).
// S3-B-c-2 표식끼리 겹침: 한 턴에 함께 뜰 수 있는 표식 둘(소식 · 묻어 둔 고기 · 손님, 같은 자리 둘 포함)을 자리 잡기(placeMarks)로 놓았을 때
// 원 · 글 상자가 서로, 야영지 그림 · 야영지 이름, 보이는 넓은 땅 이름과 겹치지 않는가.

import { describe, expect, it } from 'vitest';
import { chapters, commonStrings } from '../../data/registry';
import { createGame, type GameState } from '../../engine';
import { createTranslator } from '../../i18n';
import { CAMP_NAME_DY, CREW_PX, EDGE_PLACES, FLAG_PX, FOG_PLACES, LAND_POINTS, NEWS_MARKS, REGION_LABELS, SCHEDULED_MARKS, campOf, flagPoint, landMarks, pointOf, routeTarget, type LandMark } from './landMarks';
import { partyPoint } from './LandMap';
import { SCREEN_SIZES, campNameWidth, edgeFoot, inside, landToScreen, markFoot, overlaps, progressLandBox, progressLandToScreen, progressSafeArea, regionWidth, safeArea, tagWidth, type Foot, type Rect } from './layout';
import { UNKNOWN_EDGE_TEXT, UNKNOWN_TEXT, campRects, markRects, placeMarks, regionRect, unknownRect } from './placeMarks';

const def = chapters['ch1']!.definition;
const tr = createTranslator([commonStrings.ko, chapters['ch1']!.strings.ko], { tribe: '잿빛강 사람들' });
const SIZES = SCREEN_SIZES;
const CAMPS: { place: string; shelter: string }[] = [
  { place: 'river_bend', shelter: 'tent' },
  { place: 'north_cave', shelter: 'rock_cave' },
];

function at(camp: (typeof CAMPS)[number]): GameState {
  const s = createGame(def, { seed: 'layout', presetId: 'year2_spring' });
  return { ...s, campPlace: camp.place, shelter: { ...s.shelter, kind: camp.shelter, place: camp.place }, caches: [], scheduled: [] };
}

/** 표식 글: 이름만 (S3-C-2-2 — 장소는 정보창으로) */
function tagOf(m: LandMark): string {
  return tr.t(m.label);
}
const campNameOf = (s: GameState) => tr.t(`ui.land.camp.${s.shelter.kind}`);
/** "??": 모를 수 있는 곳 = 봄 시작에 discovered가 아닌 곳(굴 · 갈대호수), 지금 사는 곳 빼고 */
const START = createGame(def, { seed: 'layout' });
const unknownsOf = (s: GameState) => FOG_PLACES.filter((id) => !START.places[id]?.discovered && id !== campOf(s));
const unknownText = (id: string) => (EDGE_PLACES.has(id) ? UNKNOWN_EDGE_TEXT : UNKNOWN_TEXT);
const place = (s: GameState, keys: string[], unknowns: readonly string[] = []) => placeMarks(s, landMarks(s, keys), tagOf, (k) => tr.t(k), campNameOf(s), undefined, unknowns);

/** 한 화면 크기 · 야영지에서 화면에 올라가는 모든 덩이 (이름, 자리, 차지하는 곳) */
function pieces(s: GameState): { name: string; x: number; y: number; foot: (w: number, h: number) => Foot }[] {
  const out: { name: string; x: number; y: number; foot: () => Foot }[] = [];
  const addMarks = (ms: LandMark[]) => {
    for (const m of ms) out.push({ name: `표식 ${m.id} @${m.at}`, x: m.x, y: m.y, foot: () => (m.edge ? edgeFoot(tagOf(m)) : markFoot(tagOf(m))) });
  };
  // 소식 표식 하나씩
  for (const k of Object.keys(NEWS_MARKS)) addMarks(place(s, [k]).marks);
  // 같은 자리에 둘 (묻어 둔 고기 두 자루 · 손님 + 낯선 사람)
  for (const p of Object.keys(LAND_POINTS)) {
    if (p.startsWith('@')) continue;
    addMarks(place({ ...s, caches: [0, 1].map((i) => ({ id: `c${i}`, place: p, lots: [], month: 0, scent: 0, checkedMonth: 0 })) }, []).marks);
  }
  addMarks(place({ ...s, scheduled: [{ uid: 'g', event: 'reed_lake_return', from: 0, to: 1 }] }, ['news.reed_lake.known']).marks);
  // 넓은 땅 이름 · 야영지 이름
  for (const r of REGION_LABELS) {
    const half = regionWidth(tr.t(r.key)) / 2;
    out.push({ name: `땅 이름 ${r.key}`, x: r.x, y: r.y, foot: () => ({ l: half, r: half, t: 14, b: 14 }) });
  }
  const camp = pointOf(s, '$camp');
  const campName = campNameOf(s);
  out.push({ name: `야영지 이름 ${campName}`, x: camp.x, y: camp.y + CAMP_NAME_DY, foot: () => ({ l: campNameWidth(campName) / 2, r: campNameWidth(campName) / 2, t: 0, b: 22 }) });
  // 부족 깃발 (S3-C-2-2)
  out.push({ name: '부족 깃발', ...flagPoint(s), foot: () => ({ l: FLAG_PX.w / 2, r: FLAG_PX.w / 2, t: FLAG_PX.h, b: 0 }) });
  // "??" (S3-C-2-2) — 모든 장소가 모를 수 있다고 보고
  for (const id of unknownsOf(s)) {
    const tw = tagWidth(unknownText(id));
    out.push({ name: `?? ${id}`, x: LAND_POINTS[id]!.x, y: LAND_POINTS[id]!.y, foot: () => (EDGE_PLACES.has(id) ? { l: tw, r: 0, t: 14, b: 14 } : { l: tw / 2, r: tw / 2, t: 14, b: 14 }) });
  }
  // 경로 끝점 + 무리 아이콘 (명령 화면에서 아직 떠나지 않은 무리, S3-C-2-2)
  for (const p of def.content.policies.filter((x) => x.slot === 'food' || x.slot === 'major')) {
    for (const cache of Object.keys(LAND_POINTS).filter((k) => !k.startsWith('@'))) {
      const t = routeTarget(def, p.id, cache);
      if (!t || t === '$camp') continue;
      const pt = pointOf(s, t);
      out.push({ name: `경로 끝 ${p.id} ${t}`, x: pt.x, y: pt.y, foot: () => ({ l: 0, r: 0, t: 0, b: 0 }) });
      const pp = partyPoint(s, t);
      out.push({ name: `무리 ${p.id} ${t}`, x: pp.x, y: pp.y, foot: () => ({ l: CREW_PX.l, r: CREW_PX.r, t: CREW_PX.t, b: 0 }) });
    }
  }
  return out;
}

function outside(area: Rect, w: number, h: number, s: GameState): string[] {
  const bad: string[] = [];
  for (const p of pieces(s)) {
    const sc = landToScreen(w, h, p);
    const f = p.foot(w, h);
    if (!inside(area, sc, f)) bad.push(`${p.name} (${Math.round(sc.x)}, ${Math.round(sc.y)}) 차지 ${Math.round(sc.x - f.l)}~${Math.round(sc.x + f.r)} × ${Math.round(sc.y - f.t)}~${Math.round(sc.y + f.b)}`);
  }
  return bad;
}

// 한 턴에 함께 뜰 수 없는 소식 짝 (같은 곰 · 같은 강): 겹침 시험에서 뺀다
const EXCLUSIVE = [
  ['news.bear.awake', 'news.bear.denning'],
  ['news.thaw', 'news.river_ice'],
];
const excl = (a: string, b: string) => EXCLUSIVE.some(([x, y]) => (a === x && b === y) || (a === y && b === x));

type Source = { id: string; apply: (s: GameState, keys: string[]) => GameState };
/** 표식이 될 수 있는 것 하나씩: 소식 · 장소마다 묻어 둔 고기 · 손님 */
function sources(): Source[] {
  const out: Source[] = [];
  for (const k of Object.keys(NEWS_MARKS)) out.push({ id: k, apply: (s, keys) => (keys.push(k), s) });
  for (const p of Object.keys(LAND_POINTS).filter((x) => !x.startsWith('@'))) {
    out.push({ id: `cache@${p}`, apply: (s) => ({ ...s, caches: [...s.caches, { id: `c-${p}-${s.caches.length}`, place: p, lots: [], month: 0, scent: 0, checkedMonth: 0 }] }) });
  }
  const guest = Object.keys(SCHEDULED_MARKS)[0]!;
  out.push({ id: 'guest', apply: (s) => ({ ...s, scheduled: [...s.scheduled, { uid: 'g', event: guest, from: 0, to: 1 }] }) });
  return out;
}

/** 한 판(표식 몇 개)의 겹침 목록 */
function collisions(s: GameState, keys: string[]): string[] {
  // LandMap과 같게: 모르는 곳을 가리키는 표식이 있으면 그곳 "??"는 표식 글이 대신한다
  const unknowns = unknownsOf(s).filter((id) => !landMarks(s, keys).some((k) => k.at === id));
  const placed = place(s, keys, unknowns);
  const bad: string[] = [];
  for (const [w, h] of SIZES) {
    const rects = placed.marks.map((m) => ({ m, rs: markRects(m, m, tagOf(m), w, h) }));
    const camp = campRects(s, campNameOf(s), w, h);
    const unk = unknowns.map((id) => ({ id, rect: unknownRect(id, unknownText(id), w, h) }));
    const regions = REGION_LABELS.filter((r) => !placed.hiddenRegions.has(r.key)).map((r) => ({ key: r.key, rect: regionRect(r, tr.t(r.key), w, h) }));
    for (let i = 0; i < rects.length; i++) {
      const a = rects[i]!;
      for (let j = i + 1; j < rects.length; j++) if (a.rs.some((p) => rects[j]!.rs.some((q) => overlaps(p, q)))) bad.push(`${w}: ${a.m.id} 와 ${rects[j]!.m.id}`);
      if (a.rs.some((p) => overlaps(p, camp[0]!))) bad.push(`${w}: ${a.m.id} 와 야영지 그림`);
      if (a.rs.some((p) => overlaps(p, camp[1]!))) bad.push(`${w}: ${a.m.id} 와 야영지 이름`);
      if (a.rs.some((p) => overlaps(p, camp[2]!))) bad.push(`${w}: ${a.m.id} 와 부족 깃발`);
      for (const u of unk) if (a.rs.some((p) => overlaps(p, u.rect))) bad.push(`${w}: ${a.m.id} 와 ?? ${u.id}`);
      for (const r of regions) if (a.rs.some((p) => overlaps(p, r.rect))) bad.push(`${w}: ${a.m.id} 와 땅 이름 ${r.key}`);
    }
  }
  return bad;
}

describe('상황 화면 안전 영역', () => {
  for (const [w, h] of SIZES) {
    for (const camp of CAMPS) {
      it(`${w}×${h} · ${camp.place}: 표식 · 장소 이름 · 경로 끝점 · 무리 글이 모두 패널 사이에 들어온다`, () => {
        const area = safeArea(w, h);
        expect(area.right - area.left).toBeGreaterThan(400);
        expect(outside(area, w, h, at(camp))).toEqual([]);
      });
    }
  }

  for (const camp of CAMPS) {
    it(`${camp.place}: 함께 뜰 수 있는 표식 둘이 세 화면 크기에서 서로 · 야영지 · 보이는 땅 이름과 겹치지 않는다`, () => {
      const base = at(camp);
      const src = sources();
      const bad = new Set<string>();
      for (let i = 0; i < src.length; i++) {
        for (let j = i; j < src.length; j++) {
          const a = src[i]!;
          const b = src[j]!;
          if (i === j && !a.id.startsWith('cache@')) continue; // 같은 자리 둘은 묻어 둔 고기 두 자루로
          if (excl(a.id, b.id)) continue;
          const keys: string[] = [];
          const st = b.apply(a.apply(base, keys), keys);
          for (const x of collisions(st, keys)) bad.add(`[${a.id} + ${b.id}] ${x}`);
        }
      }
      expect([...bad]).toEqual([]);
    });
  }

  it('겨울 첫 턴처럼 표식 넷이 함께 떠도 겹치지 않는다 (곰 굴 · 늑대 · 강 얼음 · 묻어 둔 고기)', () => {
    for (const camp of CAMPS) {
      const s = { ...at(camp), caches: [{ id: 'c1', place: 'reindeer_ford', lots: [], month: 0, scent: 0, checkedMonth: 0 }] };
      expect(collisions(s, ['news.bear.denning', 'news.wolves.near', 'news.river_ice'])).toEqual([]);
    }
  });

  it('땅 그림 변환: 1366×650은 폭에 맞추고 위아래를 자른다, 1920×950도 폭에 맞춘다', () => {
    expect(landToScreen(1366, 650, { x: 0, y: 500 }).x).toBe(0);
    expect(landToScreen(1366, 650, { x: 1600, y: 500 }).x).toBeCloseTo(1366);
    expect(landToScreen(1366, 650, { x: 800, y: 500 }).y).toBeCloseTo(325);
    expect(landToScreen(1920, 950, { x: 800, y: 500 }).y).toBeCloseTo(475);
  });
});

// 진행 화면 (S3-B-d-1): 왼쪽 이야기 패널 · 오른쪽 기둥 사이에 경로 끝 · 무리 글이 들고, 땅 그림이 화면을 빈 곳 없이 덮는다.
// 무리는 아이콘 판 + 숫자 배지 (S3-C-2-2, LandMap .party — CREW_PX). 글은 정보창 · 화면 읽기에
describe('진행 화면 안전 영역', () => {
  /** 경로 끝 · 무리 아이콘 (야영지 둘레 일이면 야영지 오른쪽 위 — partyPoint) */
  function progressPieces(s: GameState): { name: string; x: number; y: number; foot: Foot }[] {
    const out: { name: string; x: number; y: number; foot: Foot }[] = [];
    const foot = { l: CREW_PX.l, r: CREW_PX.r, t: CREW_PX.t, b: 0 };
    for (const p of def.content.policies.filter((x) => x.slot === 'food' || x.slot === 'major')) {
      for (const cache of Object.keys(LAND_POINTS).filter((k) => !k.startsWith('@'))) {
        const t = routeTarget(def, p.id, cache);
        if (!t) continue;
        const pp = partyPoint(s, t);
        if (t !== '$camp') {
          const pt = pointOf(s, t);
          out.push({ name: `경로 끝 ${p.id} ${t}`, x: pt.x, y: pt.y, foot: { l: 0, r: 0, t: 0, b: 0 } });
        }
        out.push({ name: `무리 ${p.id} ${t}`, x: pp.x, y: pp.y, foot });
      }
    }
    return out;
  }

  for (const [w, h] of SIZES) {
    for (const camp of CAMPS) {
      it(`${w}×${h} · ${camp.place}: 경로 끝 · 무리 글이 이야기 패널과 오른쪽 기둥 사이에 들어온다`, () => {
        const area = progressSafeArea(w, h);
        expect(area.right - area.left).toBeGreaterThan(380);
        const bad: string[] = [];
        for (const p of progressPieces(at(camp))) {
          const sc = progressLandToScreen(w, h, p);
          if (!inside(area, sc, p.foot)) bad.push(`${p.name} (${Math.round(sc.x)}, ${Math.round(sc.y)}) 차지 ${Math.round(sc.x - p.foot.l)}~${Math.round(sc.x + p.foot.r)}`);
        }
        expect(bad).toEqual([]);
      });
    }
    it(`${w}×${h}: 땅 그림이 위아래 · 이야기 패널 오른쪽부터 화면 끝까지 빈 곳 없이 덮는다`, () => {
      const b = progressLandBox(w, h);
      expect(b.top).toBeLessThanOrEqual(0);
      expect(b.top + (b.width * 1000) / 1600).toBeGreaterThanOrEqual(h - 0.5);
      expect(b.left).toBeLessThanOrEqual(progressSafeArea(w, h).left);
      expect(b.left + b.width).toBeGreaterThanOrEqual(w - 0.5);
    });
  }
});
