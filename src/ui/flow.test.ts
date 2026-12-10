import { describe, expect, it } from 'vitest';
import { autoAdvanceDue, autoWait, canPause, progressAction, resultWaitFraction, screenKey, type AutoAdvanceInput } from './flow';
import { AUTO_DELAY_MS, PROGRESS_SPEED_MUL, RESULT_WAIT_MUL } from './timing';

const base: AutoAdvanceInput = { auto: true, paused: false, hasNext: true, deciding: false, run: 0, end: 4000, delay: 1500 };

describe('자동 진행', () => {
  it('서술이 끝나고 쉬는 시간이 지나야 넘어간다', () => {
    expect(autoAdvanceDue({ ...base, run: 3999 })).toBe(false);
    expect(autoAdvanceDue({ ...base, run: 5499 })).toBe(false);
    expect(autoAdvanceDue({ ...base, run: 5500 })).toBe(true);
  });

  it('결정 팝업에서는 멈추고, 다음이 정산판도 아니고 다음 순도 없으면 넘어가지 않는다', () => {
    expect(autoAdvanceDue({ ...base, run: 9999, deciding: true })).toBe(false);
    expect(autoAdvanceDue({ ...base, run: 9999, hasNext: false })).toBe(false);
  });

  it('한 순씩 넘기기를 켜거나 일시정지하면 넘어가지 않는다', () => {
    expect(autoAdvanceDue({ ...base, run: 9999, auto: false })).toBe(false);
    expect(autoAdvanceDue({ ...base, run: 9999, paused: true })).toBe(false);
  });

  it('일시정지 버튼은 저절로 넘어갈 수 있는 화면에만 있다', () => {
    expect(canPause(true, true, false)).toBe(true);
    expect(canPause(false, true, false)).toBe(false);
    expect(canPause(true, false, false)).toBe(false);
    expect(canPause(true, true, true)).toBe(false);
  });
});

// S3-C-4 (2026-12-10 사용자): 마지막 단계(하순 · 끝자락) 끝도 저절로 정산판으로, 기다리는 시간 = 순 사이 쉬는 시간 × 2
describe('정산판으로 저절로 넘어감', () => {
  const last: AutoAdvanceInput = { ...base, hasNext: false, toResult: true };
  it('기다리는 시간은 순 사이 쉬는 시간 × 2 (경계)', () => {
    expect(RESULT_WAIT_MUL).toBe(2);
    expect(autoWait(1500, true)).toBe(3000);
    expect(autoWait(1500, false)).toBe(1500);
    expect(autoAdvanceDue({ ...last, run: 3999 })).toBe(false);
    expect(autoAdvanceDue({ ...last, run: 5500 })).toBe(false); // 순 사이였다면 넘어갔을 때
    expect(autoAdvanceDue({ ...last, run: 6999 })).toBe(false);
    expect(autoAdvanceDue({ ...last, run: 7000 })).toBe(true);
  });
  it('한 순씩 넘기기 · 일시정지 · 결정 대기면 넘어가지 않는다', () => {
    expect(autoAdvanceDue({ ...last, run: 99999, auto: false })).toBe(false);
    expect(autoAdvanceDue({ ...last, run: 99999, paused: true })).toBe(false);
    expect(autoAdvanceDue({ ...last, run: 99999, deciding: true })).toBe(false);
  });
  it('일시정지 버튼이 마지막 단계 끝에서도 보인다 (결정 대기 · 한 순씩이면 없음)', () => {
    expect(canPause(true, false, false, true)).toBe(true);
    expect(canPause(true, false, true, true)).toBe(false);
    expect(canPause(false, false, false, true)).toBe(false);
  });
  it('막대 비율: 글이 끝나기 전 0, 기다림의 절반에 0.5, 끝 뒤 1', () => {
    expect(resultWaitFraction(3000, 4000, 1500)).toBe(0);
    expect(resultWaitFraction(5500, 4000, 1500)).toBe(0.5);
    expect(resultWaitFraction(9000, 4000, 1500)).toBe(1);
  });
  it('속도 셋 × 쉬는 시간 셋의 실제 기다림(ms)', () => {
    const table = Object.fromEntries((['slow', 'normal', 'fast'] as const).map((sp) => [sp, (['short', 'normal', 'long'] as const).map((d) => Math.round(autoWait(AUTO_DELAY_MS[d] * PROGRESS_SPEED_MUL[sp], true)))]));
    expect(table).toEqual({ slow: [1600, 3000, 6000], normal: [960, 1800, 3600], fast: [480, 900, 1800] });
  });
});

describe('진행 화면 버튼 (계속 버튼 없음)', () => {
  const b = { done: true, deciding: false, toResult: false, hasNext: true, auto: true };
  it('글이 나오는 중에는 글 바로 보기', () => {
    expect(progressAction({ ...b, done: false })).toBe('skip');
    expect(progressAction({ ...b, done: false, toResult: true })).toBe('skip');
  });
  it('하순 글이 다 나오면 결과 보기로 바뀐다', () => {
    expect(progressAction({ ...b, hasNext: false, toResult: true })).toBe('result');
    expect(progressAction({ ...b, hasNext: false, toResult: true, auto: false })).toBe('result');
  });
  it('결정을 기다리면 결정하기', () => {
    expect(progressAction({ ...b, hasNext: false, deciding: true })).toBe('decide');
  });
  it('저절로 넘어가는 순 끝에서는 누를 버튼이 없고, 한 순씩 넘기기면 이어서 보기', () => {
    expect(progressAction(b)).toBe('skipDone');
    expect(progressAction({ ...b, auto: false })).toBe('nextPhase');
  });
});

describe('스크롤 열쇠', () => {
  it('새 달, 진행 화면 진입, 순 바뀜, 이달의 결과마다 달라진다', () => {
    const keys = [screenKey('situation', 3), screenKey('progress', 3, 1), screenKey('progress', 3, 2), screenKey('progress', 3, 4), screenKey('situation', 4)];
    expect(new Set(keys).size).toBe(keys.length);
    expect(screenKey('progress', 3, 2)).toBe(screenKey('progress', 3, 2));
  });
});
