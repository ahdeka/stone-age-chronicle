// 안전 영역 시험 (S3-B-c-1): 상단 띠와 패널을 뺀 가운데에 땅 위 표식 · 장소 이름 · 야영지 이름 · 경로 끝점 · 무리 글이 들어오는가.
// 1366×650 · 1920×950, 야영지 둘(강 굽이 · 바위굴), 같은 자리에 둘이 쌓인 경우까지. 글자 폭은 어림(layout.ts).

import { describe, expect, it } from 'vitest';
import { chapters, commonStrings } from '../../data/registry';
import { createGame, type GameState } from '../../engine';
import { createTranslator } from '../../i18n';
import { CAMP_NAME_DY, EDGE_PLACES, LAND_POINTS, PARTY_DY, PARTY_EDGE_DX, NEWS_MARKS, REGION_LABELS, landMarks, pointOf, routeTarget, type LandMark } from './landMarks';
import { campNameWidth, edgeFoot, inside, landToScreen, markFoot, regionWidth, safeArea, type Foot, type Rect } from './layout';

const def = chapters['ch1']!.definition;
const tr = createTranslator([commonStrings.ko, chapters['ch1']!.strings.ko], { tribe: '잿빛강 사람들' });
const SIZES: [number, number][] = [
  [1366, 650],
  [1920, 950],
];
const CAMPS: { place: string; shelter: string }[] = [
  { place: 'river_bend', shelter: 'tent' },
  { place: 'north_cave', shelter: 'rock_cave' },
];

function at(camp: (typeof CAMPS)[number]): GameState {
  const s = createGame(def, { seed: 'layout', presetId: 'year2_spring' });
  return { ...s, campPlace: camp.place, shelter: { ...s.shelter, kind: camp.shelter, place: camp.place } };
}

function tagOf(m: LandMark): string {
  const place = m.edge ? tr.t('ui.land.edge', { place: tr.t(m.placeKey) }) : tr.t(m.placeKey);
  return `${tr.t(m.label)} ${place}`;
}

/** 한 화면 크기 · 야영지에서 화면에 올라가는 모든 덩이 (이름, 자리, 차지하는 곳) */
function pieces(s: GameState): { name: string; x: number; y: number; foot: (w: number, h: number) => Foot }[] {
  const out: { name: string; x: number; y: number; foot: () => Foot }[] = [];
  const addMarks = (ms: LandMark[]) => {
    for (const m of ms) out.push({ name: `표식 ${m.id} @${m.at}`, x: m.x, y: m.y, foot: () => (m.edge ? edgeFoot(tagOf(m)) : markFoot(tagOf(m))) });
  };
  // 소식 표식 하나씩
  for (const k of Object.keys(NEWS_MARKS)) addMarks(landMarks(s, [k]));
  // 같은 자리에 둘 (묻어 둔 고기 두 자루 · 손님 + 낯선 사람)
  for (const place of Object.keys(LAND_POINTS)) {
    if (place.startsWith('@')) continue;
    addMarks(landMarks({ ...s, caches: [0, 1].map((i) => ({ id: `c${i}`, place, lots: [], month: 0, scent: 0, checkedMonth: 0 })) }, []));
  }
  addMarks(landMarks({ ...s, scheduled: [{ uid: 'g', event: 'reed_lake_return', from: 0, to: 1 }] }, ['news.reed_lake.known']));
  // 넓은 땅 이름 · 야영지 이름
  for (const r of REGION_LABELS) {
    const half = regionWidth(tr.t(r.key)) / 2;
    out.push({ name: `땅 이름 ${r.key}`, x: r.x, y: r.y, foot: () => ({ l: half, r: half, t: 14, b: 14 }) });
  }
  const camp = pointOf(s, '$camp');
  const campName = tr.t(`ui.land.camp.${s.shelter.kind}`, { place: tr.t(`place.${s.campPlace}`) });
  out.push({ name: `야영지 이름 ${campName}`, x: camp.x, y: camp.y + CAMP_NAME_DY, foot: () => ({ l: campNameWidth(campName) / 2, r: campNameWidth(campName) / 2, t: 0, b: 22 }) });
  // 경로 끝점 + 무리 글 (도착점 위, 약 "14명 · 로칸")
  for (const p of def.content.policies.filter((x) => x.slot === 'food' || x.slot === 'major')) {
    for (const cache of Object.keys(LAND_POINTS).filter((k) => !k.startsWith('@'))) {
      const t = routeTarget(def, p.id, cache);
      if (!t || t === '$camp') continue;
      const pt = pointOf(s, t);
      out.push({ name: `경로 끝 ${p.id} → ${t}`, x: pt.x, y: pt.y, foot: () => ({ l: 0, r: 0, t: 0, b: 0 }) });
      out.push({ name: `무리 ${p.id} → ${t}`, x: pt.x + (EDGE_PLACES.has(t) ? PARTY_EDGE_DX : 0), y: pt.y + PARTY_DY, foot: () => ({ l: 50, r: 50, t: 26, b: 0 }) });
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

  it('땅 그림 변환: 1366×650은 폭에 맞추고 위아래를 자른다, 1920×950도 폭에 맞춘다', () => {
    expect(landToScreen(1366, 650, { x: 0, y: 500 }).x).toBe(0);
    expect(landToScreen(1366, 650, { x: 1600, y: 500 }).x).toBeCloseTo(1366);
    expect(landToScreen(1366, 650, { x: 800, y: 500 }).y).toBeCloseTo(325);
    expect(landToScreen(1920, 950, { x: 800, y: 500 }).y).toBeCloseTo(475);
  });
});
