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
} as const;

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

export function inside(area: Rect, p: Pt, f: Foot): boolean {
  return p.x - f.l >= area.left && p.x + f.r <= area.right && p.y - f.t >= area.top && p.y + f.b <= area.bottom;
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
