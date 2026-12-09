// 땅 그림 바탕 + 표식 + 경로 + 무리 (S3-B-b, docs/plan/s3-ui-b.md §4 · §5). 지도 기능이 아니라 고정 그림 위의 겹침이다.
// 그림은 매니페스트 id로만 읽는다(map.base · 계절 덧층 map.snow · map.bloom · map.leaves · map.camp.<거처> · map.season.<계절>).
// 화면을 채우는 방식은 SVG의 slice와 같다: 1600×1000 상자를 화면보다 크게 키워 가운데에 두고 넘치는 곳을 자른다.
// 표식은 이 상자 안의 % 자리(HTML)라 그림과 함께 잘리고 움직인다(글자 · 포커스 · 화면 읽기 때문에 HTML).

import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { landManifest, type LandAsset } from '../../assets/manifest';
import { LAND_RECEDE } from '../../assets/land/palette';
import type { LandId } from '../../assets/sceneIds';
import type { GameState } from '../../engine';
import { useT } from '../i18n';
import { FaceIcon } from './icons';
import { CAMP_NAME_DY, EDGE_PLACES, LAND_H, LAND_W, PARTY_DY, PARTY_EDGE_DX, REGION_LABELS, campOf, pointOf, type LandMark } from './landMarks';
import { placeMarks } from './placeMarks';
import m from './land.module.css';

export type LandSeason = 'spring' | 'summer' | 'autumn' | 'winter';

interface Props {
  state: GameState;
  season: string;
  marks?: readonly LandMark[];
  /** 고른 식량 전략의 도착점 (장소 id · 닻). '$camp'면 경로 없이 야영지만 강조 */
  route?: string | null;
  /** 진행 중 무리 표식 (도착점 위, 글자는 부르는 쪽이 만든다) */
  party?: string;
  /** 진행 · 사건 화면 · 탭 판 아래에서 땅을 어둡게 */
  dim?: boolean;
  /** 명령 화면: 그림만 조금 어둡고 흐리게 (표식 · 이름 글은 그대로 떠 보이게, 계획 §7 가시성 원칙) */
  quiet?: boolean;
  /** 진행 화면 (S3-B-d-1): 땅을 높이에 맞춰 키우고 관심 영역을 패널 사이로 옮김, 그림은 한 단계 더 물러남 (layout.ts progressLandBox) */
  frame?: 'cover' | 'progress';
  /** 표식을 누를 때 (명령 화면에서 소식 줄로 옮기기 등 — c 단계) */
  onMark?: (mark: LandMark) => void;
  /** 사건 화면이 위에 열렸을 때 (S3-B-e): 그림만 남기고 글(땅 이름 · 야영지 이름 · 표식 · 무리)은 그리지 않는다 */
  bare?: boolean;
  children?: ReactNode;
}

/** 표식 글: 이름 + 장소 (가장자리면 "갈대호수 쪽") — 자리 잡기의 글 폭 어림과 같은 글 */
export function markTag(tr: ReturnType<typeof useT>, k: LandMark): string {
  const place = k.edge ? tr.t('ui.land.edge', { place: tr.t(k.placeKey) }) : tr.t(k.placeKey);
  return `${tr.t(k.label)} ${place}`;
}

/** 원래 SVG 글에서 바깥 <svg> 껍질을 벗긴다 (안쪽만 화면 SVG 안에 넣는다) */
export function svgInner(raw: string): string {
  return raw.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
}

function seasonOf(season: string): LandSeason {
  return season === 'spring' || season === 'summer' || season === 'winter' ? season : 'autumn';
}

/** 계절 색 묶음 → CSS 변수. 물러남(명령 화면 --land-q* · 진행 화면 --land-p*)도 계절마다 (S3-C-2-1) */
export function landStyle(season: string): CSSProperties {
  const s = seasonOf(season);
  const a = landManifest[`map.season.${s}` as LandId];
  const vars: Record<string, string> = a.kind === 'palette' ? a.vars : {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(vars)) out[`--land-${k}`] = v;
  const rc = LAND_RECEDE[s];
  out['--land-qb'] = String(rc.quiet.b);
  out['--land-qs'] = String(rc.quiet.s);
  out['--land-qc'] = String(rc.quiet.c);
  out['--land-pb'] = String(rc.progress.b);
  out['--land-ps'] = String(rc.progress.s);
  out['--land-pc'] = String(rc.progress.c);
  return out as CSSProperties;
}

/** 계절 덧층: 겨울 눈 · 봄 꽃 · 가을 낙엽 (움직이지 않는 점 무늬, 여름은 없음) */
export function seasonOverlay(season: string): LandAsset | null {
  const s = seasonOf(season);
  if (s === 'winter') return landManifest['map.snow'];
  return s === 'spring' ? landManifest['map.bloom'] : s === 'autumn' ? landManifest['map.leaves'] : null;
}

export function MapLayer({ asset, x = 0, y = 0, size }: { asset: LandAsset; x?: number; y?: number; size?: { w: number; h: number } }) {
  if (asset.kind === 'palette') return null;
  if ('image' in asset) {
    const w = size?.w ?? LAND_W;
    const h = size?.h ?? LAND_H;
    return <image href={asset.image} x={x - (size ? w / 2 : 0)} y={y - (size ? h / 2 : 0)} width={w} height={h} preserveAspectRatio="xMidYMid slice" />;
  }
  return <g transform={x || y ? `translate(${x} ${y})` : undefined} dangerouslySetInnerHTML={{ __html: svgInner(asset.svg) }} />;
}

/** 야영지 → 도착점 곡선 (가운데가 옆으로 부푼 2차 곡선) */
function routePath(a: { x: number; y: number }, b: { x: number; y: number }): string {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const k = 0.18;
  return `M${a.x} ${a.y} Q${Math.round(mx - dy * k)} ${Math.round(my + dx * k)} ${b.x} ${b.y}`;
}

/** 넓은 땅 이름이 무리 글과 겹칠 만큼 가까운가 (땅 단위 어림 — 이름은 분위기 글이라 겹치면 숨긴다) */
function nearParty(r: { x: number; y: number }, p: { x: number; y: number }): boolean {
  return Math.abs(r.x - p.x) < 220 && Math.abs(r.y - (p.y - 20)) < 70;
}

const pct = (v: number, of: number) => `${((v / of) * 100).toFixed(3)}%`;

export function LandMap({ state, season, marks = [], route, party, dim = false, quiet = false, frame = 'cover', onMark, bare = false, children }: Props) {
  const tr = useT();
  const camp = pointOf(state, '$camp');
  const shelter = state.shelter?.kind ?? 'tent';
  const campAsset = landManifest[`map.camp.${shelter}` as LandId] ?? landManifest['map.camp.tent'];
  const target = route && route !== '$camp' ? pointOf(state, route) : null;
  const campFocus = route === '$camp';
  const s = seasonOf(season);
  const overlay = seasonOverlay(s);
  const campName = tr.t(`ui.land.camp.${landManifest[`map.camp.${shelter}` as LandId] ? shelter : 'tent'}`, { place: tr.t(`place.${campOf(state)}`) });
  // 표식 자리 잡기 (세 화면 크기에서 패널 사이 · 서로 · 야영지와 겹치지 않게, 겹치는 땅 이름은 숨김 — placeMarks.ts)
  // 진행 중 무리 글의 자리 (도착점 위, 야영지 둘레 일이면 야영지 위)
  const partyAt = party ? (target ? { x: target.x + (route && EDGE_PLACES.has(route) ? PARTY_EDGE_DX : 0), y: target.y + PARTY_DY } : { x: camp.x, y: camp.y - 96 }) : null;
  const placed = useMemo(() => placeMarks(state, marks, (k) => markTag(tr, k), (key) => tr.t(key), campName), [state, marks, tr, campName]);

  return (
    <div className={`${m.land} ${m.paint} ${dim ? m.dim : ''} ${quiet ? m.quiet : ''} ${frame === 'progress' ? m.progress : ''}`} data-season={s} style={landStyle(s)} data-measure-skip="">
      <div className={m.box}>
        <svg className={m.svg} viewBox={`0 0 ${LAND_W} ${LAND_H}`} aria-hidden="true" focusable="false">
          <MapLayer asset={landManifest['map.base']} />
          {overlay && <MapLayer asset={overlay} />}
          {target && <path className={m.route} d={routePath(camp, target)} />}
          {campFocus && <circle className={m.campRing} cx={camp.x} cy={camp.y} r="70" />}
          <MapLayer asset={campAsset} x={camp.x} y={camp.y} size={{ w: 480, h: 480 }} />
        </svg>

        {!bare && REGION_LABELS.filter((r) => !placed.hiddenRegions.has(r.key) && !(partyAt && nearParty(r, partyAt))).map((r) => (
          <span key={r.key} className={m.region} style={{ left: pct(r.x, LAND_W), top: pct(r.y, LAND_H), ...(r.rotate ? { transform: `translate(-50%, -50%) rotate(${r.rotate}deg)` } : {}) }} aria-hidden="true">
            {tr.t(r.key)}
          </span>
        ))}

        {!bare && <span className={m.campName} style={{ left: pct(camp.x, LAND_W), top: pct(camp.y + CAMP_NAME_DY, LAND_H) }}>
          {campName}
        </span>}

        {!bare && placed.marks.map((k) => {
          const text = tr.t(k.label);
          const place = k.edge ? tr.t('ui.land.edge', { place: tr.t(k.placeKey) }) : tr.t(k.placeKey);
          const body = (
            <>
              <span className={m.disc} aria-hidden="true">
                <FaceIcon name={k.icon} size={20} />
              </span>
              <span className={m.tag}>
                <span className={m.tagText}>{text}</span> <span className={m.tagPlace}>{place}</span>
              </span>
            </>
          );
          const style = { left: pct(k.x, LAND_W), top: pct(k.y, LAND_H) };
          const cls = `${m.mark} ${k.edge ? m.edge : ''}`;
          return onMark ? (
            <button key={k.id} type="button" className={cls} data-tone={k.tone} data-mark={k.id} style={style} onClick={() => onMark(k)}>
              {body}
            </button>
          ) : (
            <div key={k.id} className={cls} data-tone={k.tone} data-mark={k.id} style={style}>
              {body}
            </div>
          );
        })}

        {!bare && party && partyAt && (
          <span className={m.party} style={{ left: pct(partyAt.x, LAND_W), top: pct(partyAt.y, LAND_H) }}>
            <FaceIcon name="people" size={14} />
            {party}
          </span>
        )}
      </div>
      {children}
    </div>
  );
}
