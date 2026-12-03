// B안 토큰 명암비 (S3-B-a): theme/global.css의 :root 변수를 읽어 패널 · 상단 띠 위 글자를 검사한다.
// 긴 글(이야기 · 대사) 7:1(AAA), 짧은 정보 · 라벨 · 위험 단서 4.5:1. 위험 단서는 B안에서 상자 없이 패널 위에 바로 쓴다.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, 'global.css'), 'utf8');
const root = css.slice(css.indexOf(':root'), css.indexOf('}', css.indexOf(':root')));
const vars = new Map([...root.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\b/g)].map((m) => [m[1]!, m[2]!]));

function tok(k: string): string {
  const v = vars.get(k);
  if (!v) throw new Error(`global.css 토큰 없음: --${k}`);
  return v;
}

function luminance(hex: string): number {
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = ch.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const SURFACES = ['panel', 'band'];
const LONG = ['text', 'prose', 'prose-strong', 'quote', 'text-muted'];
const SHORT = ['panel-muted', 'bronze-ink', 'accent', 'warn-text', 'up', 'down', 'growth-ink', 'water', 'risk-sure', 'risk-fair', 'risk-risky', 'risk-unknown'];

describe('B안 토큰 명암비 (global.css)', () => {
  it('긴 글은 패널 · 띠 위에서 7:1 이상', () => {
    for (const bg of SURFACES) for (const fg of LONG) expect(contrast(tok(fg), tok(bg)), `${fg} on ${bg}`).toBeGreaterThanOrEqual(7);
  });
  it('짧은 정보 · 라벨 · 위험 단서는 패널 · 띠 위에서 4.5:1 이상', () => {
    for (const bg of SURFACES) for (const fg of SHORT) expect(contrast(tok(fg), tok(bg)), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
  });
  it('큰 버튼 글자는 황토 위에서 7:1 이상', () => {
    expect(contrast(tok('cta-ink'), tok('cta'))).toBeGreaterThanOrEqual(7);
  });
});
