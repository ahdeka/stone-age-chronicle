// 땅 그림의 계절 색 (S3-B-b, docs/plan/s3-ui-b.md §4). 파일을 늘리지 않고 CSS 변수로 색만 바꾼다.
// 변수 이름 = `--land-<키>`. land.module.css의 class 규칙(l-*)이 이 변수를 읽는다.
// S3-C-2-1 (docs/plan/s3-c.md §3, 후기 10 "봄 · 여름 · 가을 땅이 어둡다"): 봄 연두 · 여름 짙은 녹색 · 가을 갈색으로 밝히고,
// 땅 물러남(명령 · 진행 화면의 brightness · saturate · contrast)도 계절별로. 겨울은 색 · 물러남 모두 그대로(사용자가 좋다고 함).
// 땅 위에 바로 놓이는 글(넓은 땅 이름 · 야영지 이름)의 명암비는 palette.test.ts가 잰다.

export const LAND_VARS = [
  'ground', 'steppe', 'marsh', 'forest-floor', 'mount', 'mount-hi', 'stone', 'stone-dark', 'grass', 'pool', 'reed',
  'clearing', 'cliff', 'cliff-sh', 'tree-sh', 'tree-a', 'tree-b', 'tree-c', 'bank', 'water', 'water-hi', 'ford',
  'floe-op', 'snow-op', 'tent', 'camp-ground',
] as const;
export type LandVar = (typeof LAND_VARS)[number];

export type LandPalette = Record<LandVar, string>;
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

/** 땅 물러남 (CSS filter 값): 명령 화면(quiet) · 진행 화면(progress) */
export interface LandRecede {
  quiet: { b: number; s: number; c: number };
  progress: { b: number; s: number; c: number };
}

/** 바탕 묶음 (S3-B-b 가을 색): 계절 묶음이 바꾸지 않는 변수(산 · 돌 · 절벽 · 천막 등)를 여기서 가져간다 */
const base: LandPalette = {
  ground: '#2c261d', steppe: '#3d3322', marsh: '#272a21', 'forest-floor': '#1f1d15', mount: '#3b352c', 'mount-hi': '#4a443a',
  stone: '#463c2b', 'stone-dark': '#1a160f', grass: '#55472f', pool: '#2b3a3f', reed: '#4f4a30',
  clearing: '#2c261d', cliff: '#4a443a', 'cliff-sh': '#3b352c', 'tree-sh': '#12120d', 'tree-a': '#2b2416', 'tree-b': '#33291a', 'tree-c': '#252a1c',
  bank: '#3a3a30', water: '#2b3a3f', 'water-hi': '#334650', ford: '#4a443a',
  'floe-op': '0', 'snow-op': '0', tent: '#5a4129', 'camp-ground': '#3e372d',
};

/** 겨울 (S3-B-b 그대로 — 사용자가 좋다고 함, palette.test가 고정한다) */
const winter: LandPalette = {
  ...base,
  ground: '#2e3033', steppe: '#383a3d', marsh: '#2a2e31', 'forest-floor': '#1b1f22', mount: '#44474b', 'mount-hi': '#5c5f62',
  stone: '#4a4c4f', 'stone-dark': '#1d1f21', grass: '#53575a', pool: '#4a5860', reed: '#4a4e4c',
  clearing: '#34373a', cliff: '#55585b', 'cliff-sh': '#44474a', 'tree-sh': '#101315', 'tree-a': '#1f2629', 'tree-b': '#242c2e', 'tree-c': '#2a3133',
  bank: '#4a4e52', water: '#3e4c54', 'water-hi': '#56666d', ford: '#5a5e61',
  'snow-op': '1', tent: '#5c4a3a', 'camp-ground': '#3f4144',
};

export const LAND_PALETTES: Record<Season, LandPalette> = {
  // 봄 (2026-12-09 조정): 여름보다 노란기가 도는 옅은 새싹 연두 — 밝기는 비슷하게 두고 색으로 나눈다(땅 이름 명암비),
  // 강은 눈 녹은 물처럼 밝고 탁한 청회색
  spring: {
    ...base,
    'tree-sh': '#11140f', 'floe-op': '.4',
    grass: '#8f9a45', steppe: '#585a2a', ground: '#36341f', clearing: '#36341f', 'forest-floor': '#2a2e1e',
    'tree-a': '#384225', 'tree-b': '#434e2b', 'tree-c': '#4f5a31', marsh: '#353a28', reed: '#737c42',
    bank: '#4a4a3e', water: '#4b585a', 'water-hi': '#57656a',
  },
  // 여름 (2026-12-09 조정): 한 단계 짙고 채도 높은 녹색, 그늘 대비를 크게, 강은 맑고 어두운 청록
  summer: {
    ...base,
    grass: '#2f7a2a', steppe: '#2e5a1c', ground: '#1c2c13', clearing: '#1c2c13', 'forest-floor': '#10240c',
    'tree-a': '#123a16', 'tree-b': '#18491c', 'tree-c': '#1f5a22', 'tree-sh': '#050a04', marsh: '#18361e', reed: '#2f6a28',
    bank: '#2a3424', water: '#13403f', 'water-hi': '#1b5552',
  },
  autumn: {
    ...base,
    grass: '#7a5a2e', steppe: '#6a5030', ground: '#3a2e1e', clearing: '#3a2e1e', 'forest-floor': '#2e2314',
    'tree-a': '#4a3018', 'tree-b': '#5a3a1a', 'tree-c': '#6b4a20', marsh: '#33301f', reed: '#6e5a32',
  },
  winter,
};

/** 겨울 물러남 (S3-B 그대로) */
export const WINTER_RECEDE: LandRecede = { quiet: { b: 0.7, s: 0.75, c: 0.88 }, progress: { b: 0.6, s: 0.7, c: 0.86 } };
const LIGHT_RECEDE: LandRecede = { quiet: { b: 0.86, s: 0.95, c: 0.92 }, progress: { b: 0.74, s: 0.85, c: 0.9 } };
/** 여름은 짙은 그늘이 살게 조금 더 물러난다(밝기) — 채도는 지키고 대비는 덜 눌러 그늘 대비를 크게 */
const SUMMER_RECEDE: LandRecede = { quiet: { b: 0.8, s: 1, c: 0.98 }, progress: { b: 0.7, s: 0.92, c: 0.96 } };
export const LAND_RECEDE: Record<Season, LandRecede> = { spring: LIGHT_RECEDE, summer: SUMMER_RECEDE, autumn: LIGHT_RECEDE, winter: WINTER_RECEDE };
