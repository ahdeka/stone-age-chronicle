// 땅 그림의 계절 색 (S3-B-b, docs/plan/s3-ui-b.md §4). 파일을 늘리지 않고 CSS 변수로 색만 바꾼다.
// 변수 이름 = `--land-<키>`. land.module.css의 class 규칙(l-*)이 이 변수를 읽는다.
// 다크 테마라 계절 차이는 명도를 크게 바꾸지 않고 색조로만 낸다(표식 · 패널 글자의 명암비가 계절마다 같게).

export const LAND_VARS = [
  'ground', 'steppe', 'marsh', 'forest-floor', 'mount', 'mount-hi', 'stone', 'stone-dark', 'grass', 'pool', 'reed',
  'clearing', 'cliff', 'cliff-sh', 'tree-sh', 'tree-a', 'tree-b', 'tree-c', 'bank', 'water', 'water-hi', 'ford',
  'floe-op', 'snow-op', 'tent', 'camp-ground',
] as const;
export type LandVar = (typeof LAND_VARS)[number];

export type LandPalette = Record<LandVar, string>;

const autumn: LandPalette = {
  ground: '#2c261d', steppe: '#3d3322', marsh: '#272a21', 'forest-floor': '#1f1d15', mount: '#3b352c', 'mount-hi': '#4a443a',
  stone: '#463c2b', 'stone-dark': '#1a160f', grass: '#55472f', pool: '#2b3a3f', reed: '#4f4a30',
  clearing: '#2c261d', cliff: '#4a443a', 'cliff-sh': '#3b352c', 'tree-sh': '#12120d', 'tree-a': '#2b2416', 'tree-b': '#33291a', 'tree-c': '#252a1c',
  bank: '#3a3a30', water: '#2b3a3f', 'water-hi': '#334650', ford: '#4a443a',
  'floe-op': '0', 'snow-op': '0', tent: '#5a4129', 'camp-ground': '#3e372d',
};

export const LAND_PALETTES: Record<'spring' | 'summer' | 'autumn' | 'winter', LandPalette> = {
  spring: {
    ...autumn,
    ground: '#29271c', steppe: '#353520', marsh: '#232b22', 'forest-floor': '#1c2018',
    grass: '#4a5434', reed: '#3e4a37', 'tree-a': '#1f261b', 'tree-b': '#232a1e', 'tree-c': '#273020', 'tree-sh': '#11140f',
    'floe-op': '.4',
  },
  summer: {
    ...autumn,
    ground: '#262619', steppe: '#38381f', marsh: '#202a1f', 'forest-floor': '#171d13',
    grass: '#4d5a32', reed: '#3f5236', 'tree-a': '#1a2416', 'tree-b': '#1e2a19', 'tree-c': '#22301c', 'tree-sh': '#0e120b',
    water: '#2a3a3c', 'water-hi': '#31474b',
  },
  autumn,
  winter: {
    ...autumn,
    ground: '#2e3033', steppe: '#383a3d', marsh: '#2a2e31', 'forest-floor': '#1b1f22', mount: '#44474b', 'mount-hi': '#5c5f62',
    stone: '#4a4c4f', 'stone-dark': '#1d1f21', grass: '#53575a', pool: '#4a5860', reed: '#4a4e4c',
    clearing: '#34373a', cliff: '#55585b', 'cliff-sh': '#44474a', 'tree-sh': '#101315', 'tree-a': '#1f2629', 'tree-b': '#242c2e', 'tree-c': '#2a3133',
    bank: '#4a4e52', water: '#3e4c54', 'water-hi': '#56666d', ford: '#5a5e61',
    'snow-op': '1', tent: '#5c4a3a', 'camp-ground': '#3f4144',
  },
};
