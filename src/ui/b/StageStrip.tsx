// 단계 띠 그림 (S3-B-d-1 · d-2, docs/plan/s3-ui-b.md §0 결정 1 · Q1 · §8.0 "d-2 시작 전 결정").
// 새 그림을 만들지 않는다: 바탕 땅 그림(map.base · 겨울 덧층 · 야영지)을 viewBox만 좁혀 다시 쓰고 계절 색을 입힌다.
// 한 턴 안에서 그림이 거의 같으므로 자르는 자리를 단계마다 바꾼다(stripCrop):
//   초입 = 야영지 둘레(떠남) · 한가운데 = 도착지 둘레(그 단계에 장소가 있는 사건이면 그 장소) · 끝자락 = 출발과 도착을 함께(돌아옴).
//   도착지가 없거나 야영지 자신이면 초입 · 끝자락 = 야영지 넓게, 한가운데 = 야영지 가까이. 1년차 상순 · 중순 · 하순도 같다.
// 그림이 바뀌면 새 그림이 옛 그림 위에서 서서히 나타난다(겹침 최대 2장, 같은 그림이면 다시 그리지 않는다, 움직임 줄이기면 바로).
// 나중에 래스터 그림으로 바꿀 자리: scene(보고의 장면 id 묶음)을 받아 둔다 — 지금은 쓰지 않는다.

import { useLayoutEffect, useState } from 'react';
import { landManifest, type LandAsset } from '../../assets/manifest';
import type { LandId } from '../../assets/sceneIds';
import type { GameState, PhaseReport, SceneSpec } from '../../engine';
import { useMotion } from '../motion';
import { MapLayer, landStyle, seasonOverlay } from './LandMap';
import { LAND_H, LAND_W, pointOf } from './landMarks';
import m from './land.module.css';

/** 띠 그림의 가로 폭 (땅 단위): 보통 · 가까이 · 넓게(최소) */
export const STRIP_SPAN = { normal: 560, close: 380, wide: 900 } as const;
/** 끝자락의 넓은 자르기에서 두 점 둘레에 남길 여백 (땅 단위) */
const STRIP_MARGIN = 120;
/** 띠의 화면 폭 어림 (이야기 패널 글 기둥, layout.ts PROGRESS_LAYOUT) — 세로 땅 단위를 정할 때만 쓴다 */
const STRIP_PX = 560;

/**
 * 사건 → 땅 위 자리 (UI 쪽 데이터, 엔진 사건에는 장소가 없다). 한가운데 띠 그림만 쓴다.
 * 없는 사건은 도착지 그대로, $camp · $near는 야영지 가까이. 열쇠는 사건 id (시험: 모두 장 정의에 있는 사건).
 */
export const EVENT_PLACES: Record<string, string> = {
  wolves_circle_camp: '$near',
  wolf_den_pups: 'north_forest',
  hungry_bear: '$near',
  cave_bear_last_sack: 'north_cave',
  empty_cave_claws: 'north_cave',
  herd_vs_wolves: 'reindeer_ford',
  blizzard_deer: '@river',
  ice_breakup: '@river',
  fish_glut: '@river',
  drought_pools: '@river',
  thunder_flood: '@river',
  bird_eggs: 'south_marsh',
  strangers_smoke: '$camp',
};

export type StripSlot = 'early' | 'mid' | 'late';

export interface StripSpec {
  season: string;
  /** 자른 자리 (viewBox) */
  box: string;
  shelter: string;
}

/** 이 단계 보고에 있는 사건 (사건 제목 줄) */
export function reportEvent(r: Pick<PhaseReport, 'lines'>): string | undefined {
  for (const l of r.lines) if (l.group === 'event' && l.key.startsWith('event.') && l.key.endsWith('.title')) return l.key.slice('event.'.length, -'.title'.length);
  return undefined;
}

function boxAround(cx: number, cy: number, w: number, height: number): string {
  const ww = Math.min(w, LAND_W);
  const hh = Math.min(Math.round((ww * height) / STRIP_PX), LAND_H);
  const x = Math.min(Math.max(cx - ww / 2, 0), LAND_W - ww);
  const y = Math.min(Math.max(cy - hh / 2, 0), LAND_H - hh);
  return `${Math.round(x)} ${Math.round(y)} ${Math.round(ww)} ${hh}`;
}

/**
 * 단계 띠 그림을 자르는 자리 (viewBox). 순수 함수.
 * target: 고른 식량 · 큰 일의 도착점(planRoute, 없으면 null). event: 그 단계의 사건 id(한가운데만 본다).
 */
export function stripCrop(state: GameState, slot: StripSlot, target: string | null, height: number, event?: string): string {
  const camp = pointOf(state, '$camp');
  const eventAt = slot === 'mid' && event ? EVENT_PLACES[event] : undefined;
  const destId = eventAt ?? (target && target !== '$camp' ? target : null);
  const dest = destId ? pointOf(state, destId) : null;
  const away = !!dest && Math.hypot(dest.x - camp.x, dest.y - camp.y) > 1;
  if (!away) return slot === 'mid' ? boxAround(camp.x, camp.y, STRIP_SPAN.close, height) : boxAround(camp.x, camp.y, STRIP_SPAN.wide, height);
  if (slot === 'early') return boxAround(camp.x, camp.y, STRIP_SPAN.normal, height);
  if (slot === 'mid') return boxAround(dest.x, dest.y, STRIP_SPAN.normal, height);
  // 끝자락: 두 점을 함께 담는 넓은 자르기 (가로 · 세로 중 더 큰 쪽에 맞춤, 땅 밖으로는 나가지 않음)
  const aspect = STRIP_PX / height;
  const w = Math.max(STRIP_SPAN.wide, Math.abs(dest.x - camp.x) + 2 * STRIP_MARGIN, (Math.abs(dest.y - camp.y) + 2 * STRIP_MARGIN) * aspect);
  return boxAround((camp.x + dest.x) / 2, (camp.y + dest.y) / 2, w, height);
}

const sigOf = (s: StripSpec) => `${s.season}|${s.box}|${s.shelter}`;

export function StripArt({ state, spec }: { state: GameState; spec: StripSpec }) {
  const camp = pointOf(state, '$camp');
  const campAsset: LandAsset = landManifest[`map.camp.${spec.shelter}` as LandId] ?? landManifest['map.camp.tent'];
  const overlay = seasonOverlay(spec.season);
  return (
    <svg viewBox={spec.box} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <MapLayer asset={landManifest['map.base']} />
      {overlay && <MapLayer asset={overlay} />}
      <MapLayer asset={campAsset} x={camp.x} y={camp.y} size={{ w: 480, h: 480 }} />
    </svg>
  );
}

export function StageStrip({ state, spec, height, scene: _scene }: { state: GameState; spec: StripSpec; height: number; scene?: SceneSpec }) {
  const sig = sigOf(spec);
  const { reduced } = useMotion();
  const [layers, setLayers] = useState([{ id: 0, sig, spec }]);
  // 그리기 전에 바꿔 한 프레임도 비지 않게. 위의 한 장 + 새 한 장만 남긴다 (겹침 최대 2장)
  useLayoutEffect(() => {
    setLayers((ls) => {
      const top = ls[ls.length - 1]!;
      if (top.sig === sig) return ls;
      // 움직임 줄이기: 겹치지 않고 바로 바꾼다
      return reduced ? [{ id: top.id + 1, sig, spec }] : [top, { id: top.id + 1, sig, spec }];
    });
  }, [sig]); // sig가 spec을 대신한다 (같은 그림이면 새 객체여도 그대로)
  return (
    <div className={`${m.strip} ${m.paint}`} style={{ ...landStyle(spec.season), height }} data-strip={sig} data-measure-skip="">
      {layers.map((l, i) => (
        <div
          key={l.id}
          className={`${m.stripLayer} ${i > 0 ? m.stripIn : ''}`}
          data-strip-layer=""
          onAnimationEnd={(e) => e.target === e.currentTarget && i === layers.length - 1 && layers.length > 1 && setLayers((ls) => ls.slice(-1))}
        >
          <StripArt state={state} spec={l.spec} />
        </div>
      ))}
    </div>
  );
}
