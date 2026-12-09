// 카드 판 선택 흐름 (S3-C-1-1, docs/plan/s3-c.md §1.3 · "C-1 시작 전 결정"). 화면과 무관한 순수 함수.
// - 고른 것 = 이번 턴에 플레이어가 직접 누른 것. 저절로 고르는 것은 없다(이어 짓는 공사 · "모두 먹을 것 모으기" · "쉰다"도 직접).
// - 칸 상태: 'todo'(아직 고르지 않음) · 'done'(골랐음) · 'skipped'(연구 잠김 · 큰 일이 두 칸을 씀 — 고를 것이 없음).
// - 칸 목록은 PlanModel.sections에서 온다(칸 이름 · 개수를 박지 않는다 — 마을 일 칸이 둘이 되면 단계도 넷).

import type { PolicySlot } from '../engine';
import type { Choice, PlanSection, ResearchModel } from './components/Decision';

export type StepState = 'todo' | 'done' | 'skipped';

export interface FlowInput {
  sections: readonly PlanSection[];
  /** 직접 확인한 연구 칸 ('research'). 전략 칸은 고른 카드로 본다 */
  confirmed: ReadonlySet<string>;
  /** 고른 카드들의 전략 칸 (food · major · village …) */
  pickedGroups: ReadonlySet<PolicySlot>;
  researchClosed: boolean;
}

/** 연구가 다시 골라야 하는 상태로 시작하는 까닭이 되는 멈춤 (턴 시작에 이미 철 · 비용으로 멈춤) */
const START_BLOCKS = new Set(['season', 'cost']);

/**
 * 턴 시작의 확인 상태 (Q2): 진행 중인 연구 목표가 있으면 연구 칸은 확인된 채 시작한다.
 * 미확인으로 시작: 목표 없음 · 목표 칸이 켜짐(지난 턴 켜져 목표가 빔 — notice) · 턴 시작에 이미 막힘(철 · 비용) · 지난 턴에 "쉰다".
 * 연구가 잠긴 턴(1년차 3월)은 빈 집합 — 연구 칸은 'skipped'로 건너뛴다. 식량 · 마을 일은 늘 미확인으로 시작한다.
 */
export function initialConfirmed(research: Pick<ResearchModel, 'closed' | 'notice' | 'cards'>, target: string | undefined, startStop?: string): Set<string> {
  const out = new Set<string>();
  if (research.closed || !target || target === 'rest' || research.notice) return out;
  if (startStop && START_BLOCKS.has(startStop)) return out;
  if (!research.cards.some((c) => c.id === target && c.selected)) return out;
  out.add('research');
  return out;
}

export function stepState(sec: PlanSection, f: FlowInput): StepState {
  if (sec.kind === 'research') return f.researchClosed ? 'skipped' : f.confirmed.has(sec.id) ? 'done' : 'todo';
  // 큰 일이 두 칸(식량 + 마을 일)을 쓴다: 큰 일이 없는 전략 칸은 건너뜀
  if (f.pickedGroups.has('major') && !sec.groups.includes('major')) return 'skipped';
  return sec.groups.some((g) => f.pickedGroups.has(g)) ? 'done' : 'todo';
}

/** 다음 할 단계: 앞에서부터 아직 고르지 않은 첫 칸 (없으면 다 골랐음) */
export function nextStep(f: FlowInput): string | undefined {
  return f.sections.find((s) => stepState(s, f) === 'todo')?.id;
}

/** 앞 칸 (Backspace): 건너뛰는 칸은 넘는다 */
export function prevStep(f: FlowInput, from: string): string | undefined {
  const i = f.sections.findIndex((s) => s.id === from);
  for (let j = i - 1; j >= 0; j--) if (stepState(f.sections[j]!, f) !== 'skipped') return f.sections[j]!.id;
  return undefined;
}

/** 이 칸을 열 수 있는가 (건너뛰는 칸은 고를 것이 없다) */
export function canOpen(f: FlowInput, id: string): boolean {
  const s = f.sections.find((x) => x.id === id);
  return !!s && stepState(s, f) !== 'skipped';
}

/** 큰 버튼 아래 "명령 n/m": 건너뛴 칸도 끝난 칸으로 센다 */
export function countDone(f: FlowInput): { n: number; m: number } {
  return { n: f.sections.filter((s) => stepState(s, f) !== 'todo').length, m: f.sections.length };
}

/** 확인이 풀린 까닭 (요약판의 그 칸 아래 한 줄) */
export type Unpicked = { section: string; kind: 'blocked' | 'major' | 'lost'; name?: string };

/**
 * 고른 것이 바뀐 뒤 확인이 풀리는 규칙 (C-1 시작 전 결정 — 예전의 "모두 먹을 것 모으기"로 저절로 돌리기를 없앤 자리):
 * - 큰 일에서 보통 식량으로 바꿈: 마을 일은 건너뛰었으므로 아직 고른 것이 없다 → 마을 일 칸 미확인('major')
 * - 새로 고른 식량과 고른 마을 일이 함께 못 감(blockedOf): 그 마을 일을 풀고 미확인('blocked')
 * 마을 일을 대신 골라 주지 않는다.
 */
export function afterPick(
  prev: readonly string[],
  next: readonly string[],
  choices: readonly Choice[],
  blockedOf: (villageId: string, foodId: string) => string | undefined,
): { picked: string[]; unpicked?: Unpicked } {
  const byId = new Map(choices.map((c) => [c.id, c]));
  const g = (id: string) => byId.get(id)?.group;
  const food = next.find((id) => g(id) === 'food');
  const wasMajor = prev.some((id) => g(id) === 'major');
  const village = next.find((id) => g(id) === 'village');
  if (food && village && blockedOf(village, food)) {
    return { picked: next.filter((x) => x !== village), unpicked: { section: 'village', kind: 'blocked', name: byId.get(village)?.title ?? '' } };
  }
  if (food && wasMajor && !village) return { picked: [...next], unpicked: { section: 'village', kind: 'major' } };
  return { picked: [...next] };
}
