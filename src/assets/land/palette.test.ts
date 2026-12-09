// 땅 위에 바로 놓이는 글의 명암비 (S3-C-2-1, docs/plan/s3-c.md §3 "명암비 지킴").
// 땅 위 글은 넓은 땅 이름(.region #e8dcc2 · 불투명 0.9)과 야영지 이름(.campName #e8dcc2) — 바탕 없이 그림 위에 놓여 땅 색과 섞인다(불투명도).
// 땅 색은 계절 색 × 물러남(명령 화면 quiet · 진행 화면 progress)으로 어림한다. 보수적으로: 밝기를 sRGB 값에 곱한 것과
// 선형 빛에 곱한 것 중 밝은 쪽에 대비(contrast < 1이면 어두운 색이 회색 쪽으로 밝아짐)까지 넣는다. 채도는 밝기를 거의 바꾸지 않아 뺀다.
// 글마다 실제로 놓이는 면만 잰다(TEXTS.on). 풀 줄 · 갈대 · 돌멩이 · 여울 디딤돌은 2~10px 무늬라 글 바탕이 되지 않는다.

import { describe, expect, it } from 'vitest';
import { LAND_PALETTES, LAND_RECEDE, LAND_VARS, type LandVar, type Season } from './palette';

/** 땅 위 글: 색 · 불투명도(land.module.css) · 놓이는 면 (땅 이름은 그 땅 위, 야영지 이름은 야영지 땅 · 강둑 · 강 위 — 두 야영지 모두) */
const TEXTS: { name: string; color: string; opacity: number; on: readonly LandVar[] }[] = [
  { name: '숲 이름', color: '#e8dcc2', opacity: 0.9, on: ['forest-floor', 'tree-a', 'tree-b', 'tree-c'] },
  { name: '초원 이름', color: '#e8dcc2', opacity: 0.9, on: ['steppe', 'ground'] },
  { name: '늪 이름', color: '#e8dcc2', opacity: 0.9, on: ['marsh', 'ground'] },
  { name: '야영지 이름', color: '#e8dcc2', opacity: 1, on: ['camp-ground', 'ground', 'clearing', 'bank', 'water', 'water-hi'] },
];
/** 글 바탕이 될 수 있는 넓은 면 */
const WIDE: readonly LandVar[] = ['ground', 'steppe', 'marsh', 'forest-floor', 'mount', 'mount-hi', 'pool', 'clearing', 'cliff', 'cliff-sh', 'tree-a', 'tree-b', 'tree-c', 'bank', 'water', 'water-hi', 'camp-ground'];
const NARROW: readonly LandVar[] = ['stone', 'stone-dark', 'grass', 'reed', 'tree-sh', 'ford', 'tent'];

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const srgb = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const lum = (c: number[]) => 0.2126 * lin(c[0]!) + 0.7152 * lin(c[1]!) + 0.0722 * lin(c[2]!);
const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** 물러난 땅 색 (보수적 — 두 방식 중 밝은 쪽) */
function receded(color: string, b: number, c: number): number[] {
  const base = hex(color);
  const a = base.map((v) => clamp((v * b - 0.5) * c + 0.5));
  const l = base.map((v) => clamp((srgb(lin(v) * b) - 0.5) * c + 0.5));
  return lum(a) >= lum(l) ? a : l;
}
const recededLum = (color: string, b: number, c: number) => lum(receded(color, b, c));
const ratio = (l1: number, l2: number) => (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);

describe('땅 색 · 땅 위 글 명암비 (S3-C-2-1)', () => {
  it('색 변수는 모두 넓은 면 · 무늬 · 불투명도 중 하나로 나뉜다 (새 변수가 생기면 이 시험을 고친다)', () => {
    const ops = LAND_VARS.filter((v) => v.endsWith('-op'));
    expect([...WIDE, ...NARROW, ...ops].sort()).toEqual([...LAND_VARS].sort());
  });

  for (const season of ['spring', 'summer', 'autumn', 'winter'] as Season[]) {
    for (const where of ['quiet', 'progress'] as const) {
      it(`${season} · ${where === 'quiet' ? '명령 화면' : '진행 화면'}: 땅 위 글 × 놓이는 면 ≥ 4.5 (글 불투명도 포함)`, () => {
        const { b, c } = LAND_RECEDE[season][where];
        const bad: string[] = [];
        for (const t of TEXTS) {
          for (const v of t.on) {
            const bg = receded(LAND_PALETTES[season][v], b, c);
            const fg = hex(t.color).map((x, i) => x * t.opacity + bg[i]! * (1 - t.opacity));
            const r = ratio(lum(bg), lum(fg));
            if (r < 4.5) bad.push(`${t.name} × ${v} ${r.toFixed(2)}`);
          }
        }
        expect(bad).toEqual([]);
      });
    }
  }

  it('여름은 봄보다 짙다 (C-2-1 조정), 겨울 색 · 물러남은 S3-B 그대로', () => {
    // 예전(S3-B ~ C-1-2) 봄 · 여름 · 가을과의 비교(1.2배 넘게 밝음)는 C-2-1 승인 때 예전 값과 함께 지웠다
    const mean = (pal: typeof LAND_PALETTES, rec: typeof LAND_RECEDE, s: Season) => {
      const { b, c } = rec[s].quiet;
      return WIDE.reduce((a, v) => a + recededLum(pal[s][v], b, c), 0) / WIDE.length;
    };
    expect(mean(LAND_PALETTES, LAND_RECEDE, 'summer')).toBeLessThan(mean(LAND_PALETTES, LAND_RECEDE, 'spring'));
    const w = LAND_PALETTES.winter;
    expect([w.ground, w.steppe, w['forest-floor'], w.grass, w.water, w['water-hi'], w['snow-op'], w.tent]).toEqual(['#2e3033', '#383a3d', '#1b1f22', '#53575a', '#3e4c54', '#56666d', '1', '#5c4a3a']);
    expect(LAND_RECEDE.winter).toEqual({ quiet: { b: 0.7, s: 0.75, c: 0.88 }, progress: { b: 0.6, s: 0.7, c: 0.86 } });
  });
});

describe('계절 덧층 파일 (S3-C-2-1, 계획 Q4)', () => {
  it('봄 꽃 · 가을 낙엽 점 덧층은 겨울 눈 덧층 상한(11KB) 이하, 움직임이 없다', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const dir = join(process.cwd(), 'src/assets/land');
    const cap = 11 * 1024;
    for (const f of ['land.snow.svg', 'land.bloom.svg', 'land.leaves.svg']) {
      const svg = readFileSync(join(dir, f), 'utf8');
      expect(svg.length, f).toBeLessThanOrEqual(cap);
      expect(svg, f).not.toMatch(/<animate|@keyframes|<script/);
    }
  });
});
