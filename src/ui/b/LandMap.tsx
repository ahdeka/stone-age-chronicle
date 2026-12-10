// 땅 그림 바탕 + 표식 + 경로 + 무리 (S3-B-b, docs/plan/s3-ui-b.md §4 · §5). 지도 기능이 아니라 고정 그림 위의 겹침이다.
// 그림은 매니페스트 id로만 읽는다(map.base · 계절 덧층 map.snow · map.bloom · map.leaves · map.camp.<거처> · map.season.<계절>).
// 화면을 채우는 방식은 SVG의 slice와 같다: 1600×1000 상자를 화면보다 크게 키워 가운데에 두고 넘치는 곳을 자른다.
// 표식은 이 상자 안의 % 자리(HTML)라 그림과 함께 잘리고 움직인다(글자 · 포커스 · 화면 읽기 때문에 HTML).
// S3-C-2-2 (docs/plan/s3-c.md §4 · §5): 부족 깃발 · 무리 아이콘 · 정보창(올리면 · 포커스하면, 누르면 고정, Esc) ·
// 표식 글은 이름만(장소는 정보창 · aria-label · title) · 안개 세 단계(모름 "??" / 들어 봄 / 가 봄) · 새 표식 빛 고리(한 번).

import { useEffect, useMemo, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { landManifest, type LandAsset } from '../../assets/manifest';
import { LAND_RECEDE } from '../../assets/land/palette';
import type { LandId } from '../../assets/sceneIds';
import { population, type ChapterDefinition, type GameState } from '../../engine';
import { useT } from '../i18n';
import { devFogFrom } from '../dev/stage';
import { FaceIcon } from './icons';
import {
  CAMP_NAME_DY,
  EDGE_PLACES,
  flagPoint,
  FOG_PLACES,
  FOG_CANOPY,
  FOG_COVER,
  FOG_SHAPES,
  LAND_POINTS,
  LAND_H,
  LAND_W,
  PARTY_CAMP_DX,
  PARTY_CAMP_DY,
  PARTY_DY,
  PARTY_EDGE_DX,
  REGION_LABELS,
  campOf,
  fogStages,
  pointOf,
  unknownAt,
  type FogStage,
  type LandMark,
} from './landMarks';
import { placeMarks } from './placeMarks';
import m from './land.module.css';

export type LandSeason = 'spring' | 'summer' | 'autumn' | 'winter';

/** 무리 아이콘 (진행 중 · 명령 화면에서 아직 떠나지 않음) */
export interface PartyMark {
  /** 정보창 · 화면 읽기 글 ("사냥대 7명 · 로칸") */
  text: string;
  /** 숫자 배지 (아직 떠나지 않았으면 없음) */
  n?: number;
  /** 면 아이콘 (crewIcon) */
  icon: string;
  /** 명령 화면: 고른 식량의 도착점에 흐리게 (아직 떠나지 않음) */
  pending?: boolean;
}

interface Props {
  state: GameState;
  season: string;
  /** 장 정의 — 있으면 안개 세 단계를 그린다 (S3-C-2-2) */
  def?: ChapterDefinition;
  /** 상황 화면: 지난번 뒤 새로 걷힌 안개를 여기서 걷는다 (S3-C-2-3) */
  reveal?: boolean;
  marks?: readonly LandMark[];
  /** 고른 식량 전략의 도착점 (장소 id · 닻). '$camp'면 경로 없이 야영지만 강조 */
  route?: string | null;
  /** 무리 아이콘 (도착점 위, 글자는 부르는 쪽이 만든다) */
  party?: PartyMark;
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

/** 표식의 장소 글 (가장자리면 "갈대호수 쪽", 모르는 곳이면 "??" · "?? 쪽") */
export function markPlace(tr: ReturnType<typeof useT>, k: LandMark): string {
  return k.edge ? tr.t('ui.land.edge', { place: tr.t(k.placeKey) }) : tr.t(k.placeKey);
}

/** 표식 글 전문: 이름 + 장소 — 화면에는 이름만 보이고, 이 전문은 aria-label · title · 정보창에 (S3-C-2-2) */
export function markTag(tr: ReturnType<typeof useT>, k: LandMark): string {
  return `${tr.t(k.label)} ${markPlace(tr, k)}`;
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

/** 넓은 땅 이름이 무리 아이콘과 겹칠 만큼 가까운가 (땅 단위 어림 — 이름은 분위기 글이라 겹치면 숨긴다) */
function nearParty(r: { x: number; y: number }, p: { x: number; y: number }): boolean {
  return Math.abs(r.x - p.x) < 220 && Math.abs(r.y - (p.y - 20)) < 70;
}

/** 무리 아이콘의 자리: 도착점 위 (가장자리면 왼쪽으로 비킴), 야영지 둘레 일이면 야영지 오른쪽 위 */
export function partyPoint(state: GameState, route: string | null | undefined): { x: number; y: number } {
  const camp = pointOf(state, '$camp');
  if (!route || route === '$camp') return { x: camp.x + PARTY_CAMP_DX, y: camp.y + PARTY_CAMP_DY };
  const t = pointOf(state, route);
  return { x: t.x + (EDGE_PLACES.has(route) ? PARTY_EDGE_DX : 0), y: t.y + PARTY_DY };
}

const pct = (v: number, of: number) => `${((v / of) * 100).toFixed(3)}%`;

// ── 세이브 밖 UI 기억 (화면이 바뀌어도 이어짐, 새로 고치면 처음부터) ──
/** 상황 화면에서 지난번에 보인 안개 단계 (장소마다, S3-C-2-3). 다른 화면(진행 · 정산판 · 넘어가기)은 이 단계를 그대로 그리고,
 *  상황 화면이 나타난 뒤 새로 걷힌 곳만 걷힌다 — 진행 화면 · 정산판 뒤에서 지나가 버리지 않게 */
const drawnFog = new Map<string, FogStage>();
/** 상황 화면이 나타난 뒤 걷히기 시작할 때까지 · 걷히는 시간 (ms) */
const FOG_REVEAL_DELAY = 500;
export const FOG_REVEAL_MS = 1500;
/** 빛 고리를 이미 보인 표식 (판 · 턴 · 표식) — 이번 턴에 새로 생긴 표식만 한 번 */
const glowed = new Set<string>();
/** 표식을 처음 본 턴 (판 · 표식) */
const firstSeen = new Map<string, number>();

/** 안개 단계 → 덮개(둘레 땅 색) · 나무 갓 · 엷은 안개의 불투명도 (S3-C-2-3: 모름은 지형을 알아볼 수 없게, 들어 봄은 모양만 흐릿하게) */
const FOG_OPACITY: Record<FogStage, { cover: number; canopy: number; mist: number }> = {
  unknown: { cover: 1, canopy: 1, mist: 0.4 },
  heard: { cover: 0.6, canopy: 0, mist: 0.3 },
  visited: { cover: 0, canopy: 0, mist: 0 },
};
const FOG_RANK: Record<FogStage, number> = { unknown: 2, heard: 1, visited: 0 };

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** 정보창 하나 (표식 · 깃발 · 무리 · 땅 이름 공통, 계획 §4.3) */
interface InfoItem {
  id: string;
  x: number;
  y: number;
  /** 자리에서 정보창까지 위 · 아래 (px) */
  up: number;
  down: number;
  lines: string[];
}

/** 이 땅 높이(땅 y)보다 위의 것은 정보창을 아래로 뒤집는다 (상단 띠에 가리지 않게) */
const INFO_FLIP_Y = 340;

export function LandMap({ state, season, def, reveal = false, marks = [], route, party, dim = false, quiet = false, frame = 'cover', onMark, bare = false, children }: Props) {
  const tr = useT();
  const camp = pointOf(state, '$camp');
  const shelter = state.shelter?.kind ?? 'tent';
  const campAsset = landManifest[`map.camp.${shelter}` as LandId] ?? landManifest['map.camp.tent'];
  const target = route && route !== '$camp' ? pointOf(state, route) : null;
  const campFocus = route === '$camp';
  const s = seasonOf(season);
  const overlay = seasonOverlay(s);
  const campPlace = campOf(state);
  const campName = tr.t(`ui.land.camp.${landManifest[`map.camp.${shelter}` as LandId] ? shelter : 'tent'}`);
  const fog = useMemo(() => (def ? fogStages(def, state) : null), [def, state]);
  const stageWord = (id: string) => (fog?.[id] === 'visited' ? tr.t('ui.land.fog.visited') : fog?.[id] === 'heard' ? tr.t('ui.land.fog.heard') : '');
  const about = (id: string) => (fog?.[id] !== 'unknown' && tr.has(`ui.land.about.${id}`) ? tr.t(`ui.land.about.${id}`) : '');
  // "??" 글: 모르는 곳마다, 그곳을 가리키는 표식이 있으면 표식 글("… ??")이 대신한다
  const unknowns = useMemo(() => (fog ? FOG_PLACES.filter((id) => fog[id] === 'unknown' && !marks.some((k) => k.at === id)) : []), [fog, marks]);
  /** "??" 글은 그려진 안개를 따른다 (걷히는 중이면 걷힐 때 사라짐) — 자리 잡기는 지금 단계(unknowns)로 */
  // 표식 자리 잡기 (세 화면 크기에서 패널 사이 · 서로 · 야영지 · 깃발 · "??"와 겹치지 않게, 겹치는 땅 이름은 숨김 — placeMarks.ts).
  // 표식 글은 이름만 (S3-C-2-2)
  const placed = useMemo(() => placeMarks(state, marks, (k) => tr.t(k.label), (key) => tr.t(key), campName, undefined, unknowns), [state, marks, tr, campName, unknowns]);
  const partyAt = party ? partyPoint(state, route) : null;
  // 아직 떠나지 않은 무리 아이콘은 표식 곁이면 그리지 않는다 (명령 화면 — 표식이 먼저)
  const showParty = !!party && !!partyAt && !(party.pending && placed.marks.some((k) => Math.abs(k.x - partyAt.x) < 140 && Math.abs(k.y - partyAt.y) < 110));

  // 새 표식 빛 고리: 이 판에서 처음 본 턴이 지금 턴인 표식, 한 번만
  const game = `${state.seed}`;
  const glowIds = useMemo(() => {
    const out = new Set<string>();
    for (const k of marks) {
      const key = `${game}:${k.id}`;
      if (!firstSeen.has(key)) firstSeen.set(key, state.turn);
      if (firstSeen.get(key) === state.turn && !glowed.has(`${game}:${state.turn}:${k.id}`)) out.add(k.id);
    }
    return out;
  }, [marks, game, state.turn]);
  useEffect(() => {
    for (const id of glowIds) glowed.add(`${game}:${state.turn}:${id}`);
  }, [glowIds, game, state.turn]);

  // 안개: 상황 화면에서 지난번에 보인 단계로 그린다. 상황 화면(reveal)이면 500ms 쉬고 1.5초에 걸쳐 지금 단계로 걷히고,
  // 새로 걷힌 자리에 빛 고리 (움직임 줄이기면 바로, 고리 없음). 기억이 없으면(새로 열었을 때) 지금 단계 그대로
  const remembered = (f: Record<string, FogStage>) => {
    const dev = devFogFrom();
    return Object.fromEntries(FOG_PLACES.map((id) => [id, drawnFog.get(`${game}:${id}`) ?? (dev[id] as FogStage | undefined) ?? f[id]!]));
  };
  const [fogShown, setFogShown] = useState<Record<string, FogStage> | null>(() => (fog ? remembered(fog) : null));
  const [revealed, setRevealed] = useState<string[]>([]);
  useEffect(() => {
    if (!fog) return;
    const from = remembered(fog);
    if (!reveal) {
      setFogShown(from);
      return;
    }
    // 기억은 걷힌 뒤에 적는다 (효과가 두 번 돌아도 — 개발 Strict 모드 — 두 번째가 같은 걷힘을 다시 잡도록)
    const keep = () => { for (const id of FOG_PLACES) drawnFog.set(`${game}:${id}`, fog[id]!); };
    const lifted = FOG_PLACES.filter((id) => FOG_RANK[fog[id]!] < FOG_RANK[from[id]!]);
    if (!lifted.length || reducedMotion()) {
      keep();
      setFogShown(fog);
      return;
    }
    setFogShown(from);
    const t = window.setTimeout(() => {
      keep();
      setFogShown(fog);
      setRevealed(lifted);
    }, FOG_REVEAL_DELAY);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fog, game, reveal]);

  // 정보창: 올리면 · 포커스하면 보이고, 누르면 고정/풀림, Esc로 닫음
  const [info, setInfo] = useState<{ id: string; pin: boolean } | null>(null);
  useEffect(() => {
    if (!info?.pin) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setInfo(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [info?.pin]);
  const bind = (id: string, onClick?: () => void) => ({
    onMouseEnter: () => setInfo((x) => (x?.pin ? x : { id, pin: false })),
    onMouseLeave: () => setInfo((x) => (x?.pin ? x : null)),
    onFocus: () => setInfo((x) => (x?.pin && x.id !== id ? x : { id, pin: x?.pin ?? false })),
    onBlur: () => setInfo((x) => (x?.pin ? x : null)),
    onClick: () => {
      onClick?.();
      setInfo((x) => (x?.id === id && x.pin ? null : { id, pin: true }));
    },
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === 'Escape' && info) {
        e.stopPropagation();
        e.preventDefault();
        setInfo(null);
      }
    },
    ...(info?.id === id ? { 'aria-describedby': 'land-info' } : {}),
  });

  const items: InfoItem[] = [];
  const flagAt = flagPoint(state);
  const tribeLine = tr.t('ui.land.tribe.info', { n: population(state), shelter: tr.t(`shelter.${state.shelter.kind}`), units: state.shelter.units });
  const flagLines = [tribeLine, [tr.t(`place.${campPlace}`), campName].join(' · '), about(campPlace)].filter(Boolean);
  items.push({ id: 'flag', ...flagAt, up: 54, down: 10, lines: flagLines });
  const regions = REGION_LABELS.filter((r) => !placed.hiddenRegions.has(r.key) && !(partyAt && showParty && nearParty(r, partyAt)) && fog?.[r.key.replace(/^place\./, '')] !== 'unknown');
  for (const r of regions) {
    const id = r.key.replace(/^place\./, '');
    items.push({ id: `region:${id}`, x: r.x, y: r.y, up: 20, down: 20, lines: [tr.t(r.key), stageWord(id), about(id)].filter(Boolean) });
  }
  for (const k of placed.marks) {
    const placeId = k.at.startsWith('@') ? '' : k.at;
    const placeLine = [markPlace(tr, k), k.placeKey === 'ui.land.unknown' ? tr.t('ui.land.unknown.info') : placeId ? stageWord(placeId) : ''].filter(Boolean).join(' · ');
    items.push({ id: `mark:${k.id}`, x: k.x, y: k.y, up: 30, down: 62, lines: [tr.t(k.label), k.noteKey ? tr.t(k.noteKey, k.noteSeason ? { season: tr.t(k.noteSeason) } : {}) : '', placeLine, k.aboutKey ? tr.t(k.aboutKey) : ''].filter(Boolean) });
  }
  if (showParty && party && partyAt) items.push({ id: 'party', ...partyAt, up: 44, down: 8, lines: [party.text, party.pending ? tr.t('ui.land.party.pending') : ''].filter(Boolean) });
  const shown = info && !bare ? items.find((x) => x.id === info.id) : undefined;
  const lineOf = (id: string) => items.find((x) => x.id === id)?.lines.join(' · ') ?? '';

  return (
    <div className={`${m.land} ${m.paint} ${dim ? m.dim : ''} ${quiet ? m.quiet : ''} ${frame === 'progress' ? m.progress : ''}`} data-season={s} style={landStyle(s)} data-measure-skip="">
      <div className={m.box}>
        <svg className={m.svg} viewBox={`0 0 ${LAND_W} ${LAND_H}`} aria-hidden="true" focusable="false">
          <defs>
            <filter id="land-fog-blur" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="28" />
            </filter>
            <filter id="land-fog-cover" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="16" />
            </filter>
          </defs>
          <MapLayer asset={landManifest['map.base']} />
          {overlay && <MapLayer asset={overlay} />}
          {fogShown && (
            <g className={m.fog}>
              {Object.entries(FOG_SHAPES).map(([id, shapes]) => {
                const op = FOG_OPACITY[fogShown[id] ?? 'visited'];
                return (
                  <g key={id} data-fog={fogShown[id]} data-fog-place={id}>
                    <g className={m.fogPart} filter="url(#land-fog-cover)" style={{ opacity: op.cover, fill: `var(--land-${FOG_COVER[id] ?? 'ground'})` }}>
                      {shapes.map((e, i) => (
                        <ellipse key={i} cx={e.cx} cy={e.cy} rx={e.rx} ry={e.ry} />
                      ))}
                    </g>
                    {FOG_CANOPY[id] && (
                      <g className={m.fogPart} style={{ opacity: op.canopy }}>
                        {FOG_CANOPY[id]!.map(([x, y, r], i) => (
                          <g key={i}>
                            <circle cx={x + 3} cy={y + 5} r={r} style={{ fill: 'var(--land-tree-sh)' }} />
                            <circle cx={x} cy={y} r={r} style={{ fill: `var(--land-tree-${'abc'[i % 3]})` }} />
                          </g>
                        ))}
                      </g>
                    )}
                    <g className={`${m.fogPart} ${m.fogMist}`} filter="url(#land-fog-blur)" style={{ opacity: op.mist }}>
                      {shapes.map((e, i) => (
                        <ellipse key={i} cx={e.cx} cy={e.cy} rx={e.rx + 20} ry={e.ry + 14} />
                      ))}
                    </g>
                  </g>
                );
              })}
            </g>
          )}
          {target && <path className={m.route} d={routePath(camp, target)} />}
          {campFocus && <circle className={m.campRing} cx={camp.x} cy={camp.y} r="70" />}
          <MapLayer asset={campAsset} x={camp.x} y={camp.y} size={{ w: 480, h: 480 }} />
        </svg>

        {!bare &&
          regions.map((r) => {
            const id = r.key.replace(/^place\./, '');
            return (
              <button
                key={r.key}
                type="button"
                className={m.region}
                data-region={id}
                style={{ left: pct(r.x, LAND_W), top: pct(r.y, LAND_H), ...(r.rotate ? { transform: `translate(-50%, -50%) rotate(${r.rotate}deg)` } : {}) }}
                aria-label={lineOf(`region:${id}`)}
                {...bind(`region:${id}`)}
              >
                {tr.t(r.key)}
              </button>
            );
          })}

        {!bare &&
          (fogShown ? FOG_PLACES.filter((id) => fogShown[id] === 'unknown' && !marks.some((k) => k.at === id)) : unknowns).map((id) => {
            const p = unknownAt(id);
            const edge = EDGE_PLACES.has(id);
            const text = edge ? tr.t('ui.land.edge', { place: tr.t('ui.land.unknown') }) : tr.t('ui.land.unknown');
            return (
              <span key={id} className={`${m.unknown} ${edge ? m.unknownEdge : ''}`} data-unknown={id} style={{ left: pct(p.x, LAND_W), top: pct(p.y, LAND_H) }} role="img" aria-label={tr.t('ui.land.unknown.info')} title={tr.t('ui.land.unknown.info')}>
                {text}
              </span>
            );
          })}

        {!bare &&
          revealed.map((id) => (
            <span key={`reveal-${id}`} className={m.revealRing} data-revealed={id} style={{ left: pct(LAND_POINTS[id]!.x, LAND_W), top: pct(LAND_POINTS[id]!.y, LAND_H) }} aria-hidden="true" />
          ))}

        {!bare && (
          <button type="button" className={m.flag} data-flag={shelter} style={{ left: pct(flagAt.x, LAND_W), top: pct(flagAt.y, LAND_H) }} aria-label={lineOf('flag')} {...bind('flag')}>
            <span className={m.flagDiamond} aria-hidden="true">
              <FaceIcon name={shelter === 'tent' ? 'flame' : shelter === 'rock_cave' ? 'cave' : 'roof'} size={14} />
            </span>
            <span className={m.flagPole} aria-hidden="true" />
          </button>
        )}

        {!bare && (
          <span className={m.campName} style={{ left: pct(camp.x, LAND_W), top: pct(camp.y + CAMP_NAME_DY, LAND_H) }}>
            {campName}
          </span>
        )}

        {!bare &&
          placed.marks.map((k) => {
            const full = markTag(tr, k);
            const style = { left: pct(k.x, LAND_W), top: pct(k.y, LAND_H) };
            const cls = `${m.mark} ${k.edge ? m.edge : ''} ${glowIds.has(k.id) ? m.glow : ''}`;
            return (
              <button key={k.id} type="button" className={cls} data-tone={k.tone} data-mark={k.id} style={style} aria-label={full} title={full} {...bind(`mark:${k.id}`, onMark ? () => onMark(k) : undefined)}>
                <span className={m.disc} aria-hidden="true">
                  <FaceIcon name={k.icon} size={20} />
                </span>
                <span className={m.tag} aria-hidden="true">
                  <span className={m.tagText}>{tr.t(k.label)}</span>
                </span>
              </button>
            );
          })}

        {!bare && showParty && party && partyAt && (
          <button type="button" className={`${m.party} ${party.pending ? m.partyPending : ''}`} data-party={party.icon} style={{ left: pct(partyAt.x, LAND_W), top: pct(partyAt.y, LAND_H) }} aria-label={lineOf('party')} {...bind('party')}>
            <span className={m.partyDisc} aria-hidden="true">
              <FaceIcon name={party.icon} size={18} />
            </span>
            {party.n !== undefined && (
              <span className={m.partyBadge} aria-hidden="true">
                {party.n}
              </span>
            )}
          </button>
        )}

        {shown && (
          <div
            id="land-info"
            role="tooltip"
            className={m.info}
            {...(shown.y < INFO_FLIP_Y ? { 'data-below': '' } : {})}
            style={{ left: pct(shown.x, LAND_W), top: pct(shown.y, LAND_H), '--info-up': `${shown.up}px`, '--info-down': `${shown.down}px` } as CSSProperties}
          >
            {shown.lines.map((l, i) => (
              <span key={i} className={i === 0 ? m.infoHead : m.infoLine}>
                {l}
              </span>
            ))}
          </div>
        )}
      </div>
      {children}
    </div>
  );
}
