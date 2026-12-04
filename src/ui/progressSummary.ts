// 진행 화면 오른쪽 기둥의 값 (S3-B-d-2, docs/plan/s3-ui-b.md §2.2). React와 무관한 순수 함수라 따로 시험한다.
// - stageTrail: 단계 띠(초입 · 한가운데 · 끝자락 · 결과 / 상순 · 중순 · 하순 · 결과)의 지난 것 · 지금 것 · 남은 것.
// - orderTotals: "계절 초부터 지금까지"(1년차 "달 초부터 지금까지")의 식량 · 장작 · 사람.
//   값은 글이 다 나온 단계 보고의 끝 값까지만 센다: 지난 단계는 늘, 지금 단계는 그 글이 다 나온 뒤에만.
//   그래서 지금 단계 글보다 숫자가 앞서지 않는다. 결정을 기다리는 단계(끝 값이 아직 없음)는 세지 않는다.

import type { GameState, PhaseReport } from '../engine';

export type TrailSlot = 'early' | 'mid' | 'late' | 'settlement';
export type TrailMark = 'past' | 'now' | 'next';

const ORDER: readonly TrailSlot[] = ['early', 'mid', 'late', 'settlement'];
const isPhase = (r: PhaseReport | undefined) => !!r && (r.slot === 'early' || r.slot === 'mid' || r.slot === 'late');

/** 단계 띠: 지금 보고 있는 보고 번호에서 각 단계가 지났는지 · 지금인지 · 남았는지 (사건이 끼어도 단계는 셋 + 결과) */
export function stageTrail(state: GameState, index: number): { slot: TrailSlot; mark: TrailMark; month?: number }[] {
  const reports = state.work.reports;
  const cur = reports[index]?.slot ?? 'early';
  const at = Math.max(0, ORDER.indexOf(cur as TrailSlot));
  return ORDER.map((slot, i) => {
    const r = reports.find((x) => x.slot === slot);
    return { slot, mark: i < at ? 'past' : i === at ? 'now' : 'next', ...(r?.month !== undefined ? { month: r.month } : {}) };
  });
}

export interface OrderValue {
  /** 지금까지 센 끝 값 */
  value: number;
  /** 턴 초부터의 변화 */
  delta: number;
}

export interface OrderTotals {
  food: OrderValue;
  firewood: OrderValue;
  people: OrderValue;
  /** 센 단계 수 (0이면 아직 턴 초 값 그대로) */
  counted: number;
}

/**
 * "계절 초부터 지금까지" 값. index = 지금 보고 있는 보고 번호, liveDone = 지금 단계의 글이 다 나왔는가.
 * 턴 초 값은 state.work.start(상단 띠와 같은 기준).
 */
export function orderTotals(state: GameState, index: number, liveDone: boolean): OrderTotals {
  const start = state.work.start;
  const reports = state.work.reports;
  let food = start.food;
  let firewood = start.firewood;
  let people = start.population;
  let counted = 0;
  for (let i = 0; i <= index && i < reports.length; i++) {
    const r = reports[i]!;
    if (!isPhase(r)) continue;
    if (i === index && !liveDone) break;
    // 단계의 끝 값: 그 보고의 끝, 없으면 다음 보고의 시작. 둘 다 없으면 아직 끝나지 않은 단계(결정을 기다림)
    const end = r.to ?? reports[i + 1]?.from;
    if (!end) break;
    food = end.food;
    firewood = end.firewood;
    for (const a of r.alerts) {
      if (a.kind === 'death' || a.kind === 'departed') people -= 1;
      else if (a.kind === 'returned') people += 1;
    }
    counted += 1;
  }
  return {
    food: { value: food, delta: food - start.food },
    firewood: { value: firewood, delta: firewood - start.firewood },
    people: { value: people, delta: people - start.population },
    counted,
  };
}

/** 부호 붙은 변화량 (화살표 없이 숫자 부호: +60 · −30 · 0) */
export function signedText(n: number): string {
  const r = Math.round(n);
  if (r === 0) return '0';
  return `${r > 0 ? '+' : '−'}${Math.abs(r).toLocaleString('ko-KR')}`;
}

/**
 * 결정 띠가 뜬 뒤 결정 창을 저절로 열기까지 (ms). 열지 않을 때는 null.
 * 결정을 기다리고(waiting) 그 단계 글이 다 나왔으면(textDone) 띠를 보이고 decideOpen × 속도 배율 뒤에 연다.
 * hold: 개발용 단계 세우기(?stage=)에서는 열지 않는다.
 */
export function decisionOpenDelay(x: { waiting: boolean; textDone: boolean; hold: boolean; base: number; mul: number }): number | null {
  if (!x.waiting || !x.textDone || x.hold) return null;
  return x.base * x.mul;
}
