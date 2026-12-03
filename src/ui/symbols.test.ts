// 화면 코드 속 화살표 · 기호 문자 검사 (2026-12-03 사용자 결정, CLAUDE.md "화면 표기 원칙" · docs/plan/s3-ui-b.md §0 결정 7)
// ko 문자열은 validate:content(symbolIssues)가 본다. 이 시험은 src/ui의 .ts/.tsx에 직접 쓴 문자열 리터럴 · JSX 글자를 본다.
// 주석은 지우고 본다(줄 번호는 남김). 시험 파일은 보지 않는다.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const UI = __dirname;

/** validate.ts의 SYMBOL_CHARS와 같은 범위: 화살표 · 원 숫자 */
const SYMBOL = /[←-⇿➡➔-➿⬅-⬇⭠-⮕①-⓿❶-➓]/u;

/**
 * 아직 남은 곳 — 그 화면을 다시 짜는 단계에서 고치고 여기서 뺀다 (docs/plan/s3-ui-b.md §8.2).
 * 고쳤는데 남아 있으면 아래 "예외가 아직 있다" 시험이 실패한다.
 */
const PENDING: readonly { file: string; snippet: string; stage: string }[] = [
  { file: 'components/TechTree.tsx', snippet: "join(' → ')", stage: 'g' },
  { file: 'screens/ProgressScreen.tsx', snippet: "{tr.t('ui.progress.newBelow')} ↓", stage: 'd' },
];

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return walk(p);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [p] : [];
  });
}

/** 주석을 지운 줄들 (블록 주석은 같은 수의 줄바꿈으로 바꿔 줄 번호를 지킨다, `://`는 남긴다) */
export function stripComments(src: string): string[] {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ''))
    .replace(/(^|[^:])\/\/.*$/gm, '$1')
    .split('\n');
}

function offenders(): { file: string; line: number; text: string }[] {
  const out: { file: string; line: number; text: string }[] = [];
  for (const f of walk(UI)) {
    const file = relative(UI, f).replace(/\\/g, '/');
    stripComments(readFileSync(f, 'utf8')).forEach((text, i) => {
      if (SYMBOL.test(text)) out.push({ file, line: i + 1, text: text.trim() });
    });
  }
  return out;
}

describe('화면 코드의 화살표 · 기호 문자', () => {
  it('주석 지우기: 줄 주석 · 블록 주석 · JSX 주석은 보지 않고, 문자열 · JSX 글자는 본다', () => {
    const lines = stripComments("a // →\n/* ←\n ① */ b\n{/* ↓ */}<p>→</p>\nconst u = 'http://x'");
    expect(lines).toHaveLength(5);
    expect(lines.filter((l) => SYMBOL.test(l))).toEqual(['{}<p>→</p>']);
    expect(lines[4]).toContain('http://x');
  });

  it('src/ui의 문자열에 금지 문자가 없다 (예외 목록 밖)', () => {
    const bad = offenders().filter((o) => !PENDING.some((p) => p.file === o.file && o.text.includes(p.snippet)));
    expect(bad).toEqual([]);
  });

  it('예외가 아직 있다 (고쳤으면 PENDING에서 뺀다)', () => {
    const found = offenders();
    for (const p of PENDING) expect(found.some((o) => o.file === p.file && o.text.includes(p.snippet)), `${p.file} (${p.stage} 단계)`).toBe(true);
  });
});
