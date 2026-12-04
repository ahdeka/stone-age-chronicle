// 단계 띠 그림 (S3-B-d-1, docs/plan/s3-ui-b.md §0 결정 1 · Q1).
// 새 그림을 만들지 않는다: 바탕 땅 그림(map.base · 겨울 덧층 · 야영지)을 viewBox만 그 장소 둘레로 좁혀 다시 쓰고 계절 색을 입힌다.
// 장소는 고른 식량 전략의 도착점(경로 끝), 없으면 야영지 둘레. 그림이 바뀌면 새 그림이 옛 그림 위에서 서서히 나타난다
// (겹침 최대 2장, 같은 그림이면 다시 그리지 않는다).
// 나중에 래스터 그림으로 바꿀 자리: scene(보고의 장면 id 묶음)을 받아 둔다 — 지금은 쓰지 않는다.

import { useLayoutEffect, useState } from 'react';
import { landManifest, type LandAsset } from '../../assets/manifest';
import type { LandId } from '../../assets/sceneIds';
import type { GameState, SceneSpec } from '../../engine';
import { useMotion } from '../motion';
import { MapLayer, landStyle } from './LandMap';
import { LAND_H, LAND_W, pointOf } from './landMarks';
import m from './land.module.css';

/** 띠 그림의 가로 폭 (땅 단위). 세로는 띠 높이에 맞춘다 */
export const STRIP_SPAN = 560;
/** 띠의 화면 폭 어림 (이야기 패널 글 기둥, layout.ts PROGRESS_LAYOUT) — 세로 땅 단위를 정할 때만 쓴다 */
const STRIP_PX = 560;

export interface StripSpec {
  season: string;
  /** 장소 id · 닻 · $camp */
  at: string;
  shelter: string;
}

/** 띠 그림의 viewBox: 장소 둘레, 땅 그림 밖으로 나가지 않게 */
export function stripViewBox(state: GameState, at: string, height: number): string {
  const p = pointOf(state, at);
  const w = STRIP_SPAN;
  const h = Math.round((STRIP_SPAN * height) / STRIP_PX);
  const x = Math.min(Math.max(p.x - w / 2, 0), LAND_W - w);
  const y = Math.min(Math.max(p.y - h / 2, 0), LAND_H - h);
  return `${Math.round(x)} ${Math.round(y)} ${w} ${h}`;
}

const sigOf = (s: StripSpec, height: number) => `${s.season}|${s.at}|${s.shelter}|${height}`;

function StripArt({ state, spec, height }: { state: GameState; spec: StripSpec; height: number }) {
  const camp = pointOf(state, '$camp');
  const campAsset: LandAsset = landManifest[`map.camp.${spec.shelter}` as LandId] ?? landManifest['map.camp.tent'];
  return (
    <svg viewBox={stripViewBox(state, spec.at, height)} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <MapLayer asset={landManifest['map.base']} />
      {spec.season === 'winter' && <MapLayer asset={landManifest['map.snow']} />}
      <MapLayer asset={campAsset} x={camp.x} y={camp.y} size={{ w: 480, h: 480 }} />
    </svg>
  );
}

export function StageStrip({ state, spec, height, scene: _scene }: { state: GameState; spec: StripSpec; height: number; scene?: SceneSpec }) {
  const sig = sigOf(spec, height);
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
          <StripArt state={state} spec={l.spec} height={height} />
        </div>
      ))}
    </div>
  );
}
