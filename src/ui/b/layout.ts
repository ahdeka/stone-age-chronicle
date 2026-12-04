// 상황 화면(명령 화면) 배치와 안전 영역 (S3-B-c-1, docs/plan/s3-ui-b.md §7).
// 배치 수치는 여기 한 곳에 두고, CommandScreen이 CSS 변수로 넘긴다(CSS와 시험이 같은 값을 본다).
// 안전 영역 = 상단 띠 · 왼쪽 기둥(연구 · 세 길 / 조언자 / 상황 글) · 오른쪽 기둥(명령판 / 큰 버튼)을 뺀 가운데 사각형.
// 땅 위 표식 · 장소 이름 · 경로 끝점은 이 안에 들어와야 한다(시험 layout.test.ts).

import { LAND_H, LAND_W, type Pt } from './landMarks';

export const LAYOUT = {
  /** 상단 띠 높이 (topband.module.css .band) */
  band: 54,
  /** 화면 가장자리와 기둥 사이 */
  pad: 16,
  /** 기둥과 가운데 땅 사이, 패널끼리 */
  gap: 14,
  /** 왼쪽 기둥 폭 */
  left: 320,
  /** 오른쪽 기둥 폭 */
  right: 400,
  /** 이 높이 아래는 낮은 화면: 글자는 그대로, 보이는 정보를 줄인다 (CSS @media (max-height: 760px)와 같은 값, 계획 §7) */
  tightH: 760,
  /** 이 높이 아래는 더 낮은 화면: 진행 화면의 띠 그림을 한 단계 더 낮게 (1366×650에서 300자 단계가 이야기 칸 안에 들게, S3-B-d-2) */
  shortH: 680,
} as const;

/** 측정 · 캡처 · 안전 영역 시험 크기 (2026-12-04): 최소 · 사용자 노트북(14인치, 배율 125%) · 큰 화면 */
export const SCREEN_SIZES: readonly (readonly [number, number])[] = [
  [1366, 650],
  [1536, 695],
  [1920, 950],
];

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** 화면 크기 → 가운데 안전 영역 (px) */
export function safeArea(w: number, h: number): Rect {
  const L = LAYOUT;
  return { left: L.pad + L.left + L.gap, right: w - L.pad - L.right - L.gap, top: L.band + L.gap, bottom: h - L.pad };
}

/** 땅 그림이 화면을 채우는 방식(LandMap .box: 1600×1000 상자를 화면을 덮게 키워 가운데)과 같은 변환 */
export function landToScreen(w: number, h: number, p: Pt): Pt {
  const bw = Math.max(w, (h * LAND_W) / LAND_H);
  const s = bw / LAND_W;
  const bh = LAND_H * s;
  return { x: (w - bw) / 2 + p.x * s, y: (h - bh) / 2 + p.y * s };
}

/** 화면 위 한 덩이가 차지하는 곳 (자리 기준 왼쪽 · 오른쪽 · 위 · 아래 px) */
export interface Foot {
  l: number;
  r: number;
  t: number;
  b: number;
}

/** 표식 글자 폭 어림 (IBM Plex Sans KR 14px: 한글 · 숫자 한 글자 약 14px, 띄어쓰기 4px, 좌우 여백 18 + 테두리) */
export function tagWidth(text: string): number {
  let w = 20;
  for (const ch of text) w += ch === ' ' ? 4 : /[0-9a-zA-Z·.,]/.test(ch) ? 8 : 14;
  return w;
}

/** 땅 이름 글자 폭 어림 (Hahmlet 20px, 자간 0.32em) */
export function regionWidth(text: string): number {
  return [...text].length * 20 * 1.32;
}

/** 야영지 이름 글자 폭 어림 (Hahmlet 14px, 자간 0.24em) */
export function campNameWidth(text: string): number {
  return [...text].length * 14 * 1.24;
}

/** 표식: 원(44, 자리 = 원 가운데) 아래 6px 뒤 글 한 줄(약 26) */
export function markFoot(tag: string): Foot {
  const half = Math.max(22, tagWidth(tag) / 2);
  return { l: half, r: half, t: 22, b: 22 + 6 + 26 };
}

/** 가장자리 표식: 자리 = 오른쪽 끝, 원과 글이 왼쪽으로 한 줄 */
export function edgeFoot(tag: string): Foot {
  return { l: 44 + 6 + tagWidth(tag), r: 0, t: 22, b: 22 };
}

/**
 * 표식이 화면에서 차지하는 상자들 (자리 기준 px): 원과 글을 따로 (land.module.css .mark · .edge와 같은 모양).
 * 보통: 원 44(자리 = 원 가운데) 아래 6px 뒤 글 한 줄(높이 28). 가장자리: 자리 = 오른쪽 끝, 원 · 6px · 글이 한 줄
 */
export function markBoxes(tag: string, edge: boolean): Rect[] {
  const tw = tagWidth(tag);
  if (edge) return [
    { left: -tw - 6 - 44, right: -tw - 6, top: -22, bottom: 22 },
    { left: -tw, right: 0, top: -14, bottom: 14 },
  ];
  return [
    { left: -22, right: 22, top: -22, bottom: 22 },
    { left: -tw / 2, right: tw / 2, top: 28, bottom: 56 },
  ];
}

/** 두 상자가 겹치는가. gap: 이만큼(px) 떨어져야 안 겹침으로 본다 (기본 0 — 닿기만 하면 겹침 아님, 반 px 어림은 봐준다) */
export function overlaps(a: Rect, b: Rect, gap = 0): boolean {
  const e = gap > 0 ? gap : -0.5;
  return a.left < b.right + e && b.left < a.right + e && a.top < b.bottom + e && b.top < a.bottom + e;
}

export function inside(area: Rect, p: Pt, f: Foot): boolean {
  return p.x - f.l >= area.left && p.x + f.r <= area.right && p.y - f.t >= area.top && p.y + f.b <= area.bottom;
}

// ── 진행 화면 (S3-B-d-1) ──
// 왼쪽 이야기 패널(글 기둥 한 줄 약 35자) · 오른쪽 기둥(단계 띠 · 명령 요약 · 아래 버튼)을 뺀 가운데가 안전 영역이다.
// 명령 화면보다 가운데가 좁아서, 땅 그림을 화면 높이에 맞춰 키우고(위아래를 덮음) 관심 영역(야영지 · 경로 끝 · 무리)을
// 안전 영역 가운데로 옮긴다. 왼쪽 빈 곳은 이야기 패널 뒤라 보이지 않는다. CSS(land.module.css .progress)와 같은 식.

export const PROGRESS_LAYOUT = {
  /** 이야기 패널 폭: 넓은 화면(글 기둥 약 36em — d-2: 656에서 664로, 본문 18px로 한 줄 34자 이상) · 좁은 화면(폭 narrowBelow 아래 — 1366에서 가운데 땅이 경로 · 무리 글을 담게).
   *  좁은 화면 624: 본문(18px, 1.0625rem) 한 줄이 32자 아래로 내려가지 않는 폭 (글 칸 582px = 32.2자, S3-B-d-2 결정) */
  story: 664,
  storyNarrow: 624,
  /** 오른쪽 기둥 폭: 넓은 화면 · 좁은 화면(폭 narrowBelow 아래 — 1366에서 가운데 땅을 넓히려고. d-2: 이야기 패널을 624로 넓힌 만큼 250에서 228로) */
  right: 300,
  rightNarrow: 228,
  /** 이 폭 아래는 오른쪽 기둥이 좁다 (CSS progress.module.css의 @media (min-width: 1500px)와 같은 값) */
  narrowBelow: 1500,
  /** 땅 그림에서 안전 영역 가운데에 올 x (경로 끝 · 무리 글 전체 범위의 가운데, 땅 단위) */
  focusX: 750,
} as const;

/** 화면 폭 → 진행 화면 이야기 패널 폭 */
export function progressStory(w: number): number {
  return w < PROGRESS_LAYOUT.narrowBelow ? PROGRESS_LAYOUT.storyNarrow : PROGRESS_LAYOUT.story;
}

/** 화면 폭 → 진행 화면 오른쪽 기둥 폭 */
export function progressRight(w: number): number {
  return w < PROGRESS_LAYOUT.narrowBelow ? PROGRESS_LAYOUT.rightNarrow : PROGRESS_LAYOUT.right;
}

/** 진행 화면 안전 영역 (px) */
export function progressSafeArea(w: number, h: number): Rect {
  const L = LAYOUT;
  return { left: L.pad + progressStory(w) + L.gap, right: w - L.pad - progressRight(w) - L.gap, top: L.band + L.gap, bottom: h - L.pad };
}

/** 진행 화면의 땅 상자: 폭(px) · 왼쪽(px) · 위(px). 높이를 덮고, 이야기 패널 오른쪽부터 화면 끝까지 빈 곳이 없게 */
export function progressLandBox(w: number, h: number): { width: number; left: number; top: number } {
  const L = LAYOUT;
  const P = PROGRESS_LAYOUT;
  const cut = L.pad + progressStory(w);
  const width = Math.max((h * LAND_W) / LAND_H, w - cut);
  const area = progressSafeArea(w, h);
  const cx = (area.left + area.right) / 2;
  const want = cx - (width * P.focusX) / LAND_W;
  const left = Math.min(Math.max(want, w - width), cut);
  return { width, left, top: (h - (width * LAND_H) / LAND_W) / 2 };
}

/** 진행 화면에서 땅 좌표 → 화면 px */
export function progressLandToScreen(w: number, h: number, p: Pt): Pt {
  const b = progressLandBox(w, h);
  const s = b.width / LAND_W;
  return { x: b.left + p.x * s, y: b.top + p.y * s };
}

/** 진행 화면에 넘길 CSS 변수 (땅 상자 식은 land.module.css .progress가 이 값으로 계산한다) */
export function progressVars(): Record<string, string> {
  const L = LAYOUT;
  const P = PROGRESS_LAYOUT;
  return {
    '--cmd-band': `${L.band}px`,
    '--cmd-pad': `${L.pad}px`,
    '--cmd-gap': `${L.gap}px`,
    // 패널 폭은 화면 폭에 따라 CSS가 고른다 (progress.module.css .screen — 안전 영역 변수도 거기서).
    // --pv-story를 여기(인라인)에 두면 CSS의 좁은 화면 값을 덮어 버린다 (d-1에서 1366도 656이던 까닭, d-2에서 고침)
    '--pv-story-wide': `${P.story}px`,
    '--pv-story-narrow': `${P.storyNarrow}px`,
    '--pv-right-wide': `${P.right}px`,
    '--pv-right-narrow': `${P.rightNarrow}px`,
    '--pv-fx': `${P.focusX / LAND_W}`,
  };
}

/** CommandScreen에 넘길 CSS 변수 */
export function layoutVars(): Record<string, string> {
  const L = LAYOUT;
  return {
    '--cmd-band': `${L.band}px`,
    '--cmd-pad': `${L.pad}px`,
    '--cmd-gap': `${L.gap}px`,
    '--cmd-left': `${L.left}px`,
    '--cmd-right': `${L.right}px`,
  };
}
