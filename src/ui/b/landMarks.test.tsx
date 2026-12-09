// 땅 그림 연결표 · 땅 그림 시험 (S3-B-b, docs/plan/s3-ui-b.md §5 "연결표 시험").
// 검증기는 콘텐츠용이라 UI 데이터(장소 자리 · 소식 → 표식 · 전략 → 경로)는 여기서 본다.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { chapters, commonStrings } from '../../data/registry';
import { applyCommand, createGame, deserialize, type GameState } from '../../engine';
import { LAND_ID_LIST } from '../../assets/sceneIds';
import { landManifest } from '../../assets/manifest';
import { LAND_PALETTES, LAND_VARS } from '../../assets/land/palette';
import { I18nProvider } from '../i18n';
import { LandMap, landStyle, svgInner } from './LandMap';
import {
  CAMP_NEAR,
  EDGE_PLACES,
  LAND_POINTS,
  NEWS_MARKS,
  NEWS_NO_MARK,
  REGION_LABELS,
  ROUTE_BY_CATEGORY,
  ROUTE_BY_POLICY,
  SCHEDULED_HIDDEN,
  SCHEDULED_MARKS,
  MARK_STACK,
  campOf,
  landMarks,
  pointOf,
  routeTarget,
} from './landMarks';

const def = chapters['ch1']!.definition;
const ko: Record<string, string> = { ...commonStrings.ko, ...chapters['ch1']!.strings.ko };
const tables = [commonStrings.ko, chapters['ch1']!.strings.ko];
const placeIds = new Set(def.places.map((p) => p.id));
const game = (): GameState => createGame(def, { seed: 'land', presetId: 'year2_spring' });

/** 콘텐츠 안의 모든 예약 사건 id (효과 { type: 'schedule', event }) */
function scheduledEvents(): Set<string> {
  const out = new Set<string>();
  const walk = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      if (o.type === 'schedule' && typeof o.event === 'string') out.add(o.event);
      Object.values(o).forEach(walk);
    }
  };
  walk(def.content);
  return out;
}

describe('땅 그림 연결표', () => {
  it('장소 자리는 엔진의 장소 id 그대로 (닻은 @로 시작), 장소는 모두 자리가 있다', () => {
    for (const id of Object.keys(LAND_POINTS)) if (!id.startsWith('@')) expect(placeIds.has(id), id).toBe(true);
    for (const id of placeIds) expect(LAND_POINTS[id], id).toBeDefined();
    for (const id of EDGE_PLACES) expect(placeIds.has(id), id).toBe(true);
    for (const p of Object.values(LAND_POINTS)) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(1600);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(1000);
    }
  });

  it('소식 키는 모두 표식 표나 "표식 없음" 표 하나에만 있고, 표의 키는 모두 ko에 있다', () => {
    const keys = new Set(def.briefing.news.map((n) => n.key));
    for (const k of keys) expect(Object.hasOwn(NEWS_MARKS, k) !== NEWS_NO_MARK.has(k), k).toBe(true);
    for (const k of [...Object.keys(NEWS_MARKS), ...NEWS_NO_MARK]) expect(ko[k], k).toBeDefined();
    for (const [k, s] of Object.entries(NEWS_MARKS)) {
      expect(keys.has(k), k).toBe(true);
      expect(ko[s.label], s.label).toBeDefined();
      expect(s.at === '$camp' || s.at === '$near' || LAND_POINTS[s.at] !== undefined, s.at).toBe(true);
    }
  });

  it('예약 사건은 모두 손님 표식이나 숨김 하나에만 있다', () => {
    const evs = scheduledEvents();
    expect(evs.size).toBeGreaterThan(0);
    for (const e of evs) expect(Object.hasOwn(SCHEDULED_MARKS, e) !== SCHEDULED_HIDDEN.has(e), e).toBe(true);
    for (const e of [...Object.keys(SCHEDULED_MARKS), ...SCHEDULED_HIDDEN]) expect(evs.has(e), e).toBe(true);
  });

  it('식량 · 큰 일 전략은 모두 경로가 정해진다 (도착점은 땅 위 자리 · 야영지 · 경로 없음)', () => {
    const food = def.content.policies.filter((p) => p.slot === 'food' || p.slot === 'major');
    expect(food.length).toBeGreaterThan(10);
    for (const p of food) {
      const known = !!p.place || Object.hasOwn(ROUTE_BY_POLICY, p.id) || Object.hasOwn(ROUTE_BY_CATEGORY, p.category);
      expect(known, `${p.id} (${p.category})`).toBe(true);
      const t = routeTarget(def, p.id, 'reindeer_ford');
      if (t && t !== '$camp') expect(LAND_POINTS[t], `${p.id} → ${t}`).toBeDefined();
    }
    expect(routeTarget(def, 'forest_hunt')).toBe('north_forest');
    expect(routeTarget(def, 'fish_run_weirs')).toBe('@river');
    expect(routeTarget(def, 'snare_hunt')).toBe('@snare');
    expect(routeTarget(def, 'hold_and_ration')).toBe('$camp');
    expect(routeTarget(def, 'recover_cache', 'south_marsh')).toBe('south_marsh');
    expect(routeTarget(def, 'recover_cache')).toBeNull();
  });

  it('땅 이름 · 야영지 · 가장자리 · 무리 글자가 ko에 있다', () => {
    for (const r of REGION_LABELS) expect(ko[r.key], r.key).toBeDefined();
    // 야영지 이름은 짧은 이름만 (C-2-1 조정): 6자 이하, 장소 이름을 붙이지 않는다
    for (const s of def.shelters) {
      expect(ko[`ui.land.camp.${s.id}`], s.id).toBeDefined();
      expect(ko[`ui.land.camp.${s.id}`]!.length, s.id).toBeLessThanOrEqual(6);
      expect(ko[`ui.land.camp.${s.id}`], s.id).not.toContain('{place}');
    }
    expect(REGION_LABELS.map((r) => r.key)).not.toContain('ui.land.river');
    for (const k of ['ui.land.edge', 'ui.land.party', 'ui.land.party.led', 'ui.land.mark.cache', 'ui.land.mark.guest', 'ui.land.river']) expect(ko[k], k).toBeDefined();
  });
});

describe('땅 위 표식', () => {
  it('야영지 가까운 표식은 지금 거처를 따른다 (굴로 옮기면 굴 둘레)', () => {
    const s = game();
    const tent = landMarks(s, ['news.wolves.near'])[0]!;
    expect(tent.at).toBe('river_bend');
    // 엔진은 굴로 옮겨도 campPlace를 그대로 두고 거처의 자리만 바꾼다 (2026-12-08 후기 9)
    const cave = landMarks({ ...s, shelter: { ...s.shelter, kind: 'rock_cave', place: 'north_cave' } }, ['news.wolves.near'])[0]!;
    expect(cave.at).toBe('north_cave');
    expect(cave.x).toBe(CAMP_NEAR.north_cave!.x);
    expect(tent.x).toBe(CAMP_NEAR.river_bend!.x);
  });

  it('야영지는 거처의 자리를 따른다: 사람 플레이 세이브(s3b-play-y5winter)의 굴 차지 뒤 · year2_cave · 봄 시작', () => {
    // 세이브: 1년차 5월(턴 3) 바위굴 차지 뒤 shelter.place = north_cave, campPlace = river_bend 그대로
    const loaded = deserialize(readFileSync('docs/playtest/s3b-play-y5winter.json', 'utf8'), def);
    if (!loaded.ok) throw new Error(loaded.error);
    const saved = loaded.state;
    const s = createGame(def, { seed: saved.seed, presetId: saved.presetId, tribeName: saved.tribeName });
    for (const cmd of saved.commands.list) {
      if (s.turn >= 5) break; // 1년차 7월 턴 (굴 차지 뒤)
      const err = applyCommand(def, s, cmd);
      if (err) throw new Error(err);
    }
    expect(s.month).toBeGreaterThanOrEqual(3);
    expect(s.shelter.place).toBe('north_cave');
    expect(s.campPlace).toBe('river_bend');
    expect(campOf(s)).toBe('north_cave');
    expect(pointOf(s, '$camp')).toEqual(LAND_POINTS.north_cave);
    expect(landMarks(s, ['news.wolves.near'])[0]!.at).toBe('north_cave');
    // 끝 상태(60달)도 같다
    expect(campOf(saved)).toBe('north_cave');
    // 그대로인 것: year2_cave는 굴, 봄 시작은 강굽이
    expect(campOf(createGame(def, { seed: 'x', presetId: 'year2_cave' }))).toBe('north_cave');
    const spring = createGame(def, { seed: 'x' });
    expect(campOf(spring)).toBe('river_bend');
    expect(pointOf(spring, '$camp')).toEqual(LAND_POINTS.river_bend);
  });

  it('장소 없는 소식은 표식이 없고, 같은 자리의 표식은 아래로 쌓인다', () => {
    const s = game();
    expect(landMarks(s, ['news.hunger', 'news.food_low', 'brief.news.quiet'])).toEqual([]);
    const two = landMarks(s, ['news.bear.awake', 'news.nuts']);
    expect(two).toHaveLength(2);
    expect(two[0]!.x).toBe(two[1]!.x);
    expect(two[1]!.y - two[0]!.y).toBe(MARK_STACK);
  });

  it('묻어 둔 고기 · 기다리는 손님은 표식, 모르는 예약은 표식 없음, 갈대호수는 가장자리', () => {
    const s: GameState = {
      ...game(),
      caches: [{ id: 'c1', place: 'south_marsh', lots: [], month: 0, scent: 0, checkedMonth: 0 }],
      scheduled: [
        { uid: 'a', event: 'reed_lake_return', from: 0, to: 1 },
        { uid: 'b', event: 'bear_wakes', from: 0, to: 1 },
      ],
    };
    const marks = landMarks(s, []);
    expect(marks.map((m) => m.id)).toEqual(['cache:c1', 'guest:reed_lake_return']);
    expect(marks[0]!.tone).toBe('memory');
    expect(marks[1]!.edge).toBe(true);
  });
});

describe('땅 그림 파일 · 매니페스트', () => {
  const css = readFileSync(join(__dirname, 'land.module.css'), 'utf8');

  it('땅 그림 id는 모두 매니페스트에 있고, 계절 색 묶음은 변수를 빠짐없이 가진다', () => {
    expect(Object.keys(landManifest).sort()).toEqual([...LAND_ID_LIST].sort());
    for (const p of Object.values(LAND_PALETTES)) expect(Object.keys(p).sort()).toEqual([...LAND_VARS].sort());
    for (const v of LAND_VARS) expect(css.includes(`var(--land-${v})`), v).toBe(true);
  });

  it('SVG 파일: 좌표계와 크기 (바탕 70KB · 덧층 16KB · 야영지 8KB 안), 계절 색을 받는 class는 모두 CSS 규칙이 있다', () => {
    const fixed = new Set(['l-vig', 'l-grain', 'l-glow', 'l-tent-door', 'l-fire', 'l-fire-core', 'l-cave-mouth', 'l-cave-light']);
    const files: [string, number, string][] = [
      ['map.base', 70_000, '0 0 1600 1000'],
      ['map.snow', 16_000, '0 0 1600 1000'],
      ['map.camp.tent', 8_000, '-240 -240 480 480'],
      ['map.camp.rock_cave', 8_000, '-240 -240 480 480'],
    ];
    for (const [id, max, vb] of files) {
      const a = landManifest[id as (typeof LAND_ID_LIST)[number]];
      expect(a.kind === 'map' && 'svg' in a, id).toBe(true);
      const raw = (a as { svg: string }).svg;
      expect(raw.length, id).toBeLessThan(max);
      expect(raw).toContain(`viewBox="${vb}"`);
      expect(svgInner(raw)).not.toContain('<svg');
      for (const [, cls] of raw.matchAll(/class="([^"]+)"/g)) if (!fixed.has(cls!)) expect(css.includes(`:global(.${cls})`), `${id} ${cls}`).toBe(true);
    }
  });

  it('계절마다 CSS 변수가 달라진다 (봄에만 얼음 조각, 겨울에만 눈)', () => {
    const v = (s: string) => landStyle(s) as Record<string, string>;
    expect(v('spring')['--land-floe-op']).toBe('.4');
    expect(v('summer')['--land-floe-op']).toBe('0');
    expect(v('winter')['--land-snow-op']).toBe('1');
    expect(v('spring')['--land-ground']).not.toBe(v('winter')['--land-ground']);
    expect(v('nonsense')).toEqual(v('autumn'));
  });

  it('LandMap: 바탕 · 야영지 · 표식 · 경로 · 무리를 그리고 누락 문자열이 없다', () => {
    const s = game();
    const h = renderToString(
      <I18nProvider tables={tables} globals={{ tribe: '잿빛강 사람들' }}>
        <LandMap state={s} season="winter" marks={landMarks(s, ['news.bear.awake', 'news.reed_lake.known'])} route="north_forest" party="6명 · 로칸" />
      </I18nProvider>,
    );
    expect(h).not.toContain('⟨');
    expect(h).toContain('data-season="winter"');
    expect(h).toContain('l-ground');
    expect(h).toContain('l-snowdot');
    expect(h).toContain('l-tent');
    expect(h).toContain('data-mark="news.bear.awake"');
    expect(h).toContain('곰이 깼다');
    expect(h).toContain('갈대호수 쪽');
    expect(h).toContain('>야영지<');
    expect(h).not.toContain('잿빛강 굽이 야영지');
    expect(h).toContain('6명 · 로칸');
    const spring = renderToString(
      <I18nProvider tables={tables} globals={{ tribe: '잿빛강 사람들' }}>
        <LandMap state={s} season="spring" route="$camp" />
      </I18nProvider>,
    );
    expect(spring).not.toContain('l-snowdot');
  });
});
