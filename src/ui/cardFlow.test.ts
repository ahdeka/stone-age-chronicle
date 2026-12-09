// 카드 판 선택 흐름 (S3-C-1-1, docs/plan/s3-c.md §1.3 · §1.5): 턴 시작 확인 상태 · 다음 할 단계 · 건너뜀 · 확인이 풀리는 규칙.
// 화면과 무관한 순수 함수 시험. 칸이 넷이어도(가짜 sections) 같은 규칙으로 움직인다.

import { describe, expect, it } from 'vitest';
import type { Choice, PlanSection, ResearchCard } from './components/Decision';
import { afterPick, canOpen, countDone, initialConfirmed, nextStep, prevStep, stepState, type FlowInput } from './cardFlow';
import type { PolicySlot } from '../engine';

const SECTIONS: PlanSection[] = [
  { id: 'research', kind: 'research', groups: [] },
  { id: 'food', kind: 'policy', groups: ['food', 'major'] },
  { id: 'village', kind: 'policy', groups: ['village'] },
];

const flow = (groups: PolicySlot[], conf: string[] = [], closed = false, sections = SECTIONS): FlowInput => ({
  sections,
  confirmed: new Set(conf),
  pickedGroups: new Set(groups),
  researchClosed: closed,
});

const card = (id: string, selected = false): ResearchCard => ({ id, title: id, tag: '', now: selected, lines: [], selected });

describe('턴 시작의 확인 상태 (Q2)', () => {
  const cards = [card('grinding_stone', true), card('tent_repair'), card('rest')];
  it('진행 중인 목표가 있으면 연구는 확인된 채 시작한다', () => {
    expect([...initialConfirmed({ closed: false, cards }, 'grinding_stone')]).toEqual(['research']);
  });
  it('다시 골라야 하는 넷: 목표 없음 · 목표 칸이 켜짐(알림) · 턴 시작에 이미 막힘(철 · 비용) · 지난 턴 쉰다', () => {
    expect(initialConfirmed({ closed: false, cards }, undefined).size).toBe(0);
    expect(initialConfirmed({ closed: false, notice: '갈돌이 켜졌다', cards }, 'grinding_stone').size).toBe(0);
    expect(initialConfirmed({ closed: false, cards }, 'grinding_stone', 'season').size).toBe(0);
    expect(initialConfirmed({ closed: false, cards }, 'grinding_stone', 'cost').size).toBe(0);
    expect(initialConfirmed({ closed: false, cards: [card('grinding_stone'), card('rest', true)] }, 'rest').size).toBe(0);
    // 사람 때문에 멈춘 것은 고르는 식량에 따라 달라진다: 확인된 채
    expect(initialConfirmed({ closed: false, cards }, 'grinding_stone', 'person').size).toBe(1);
  });
  it('연구가 잠긴 턴(1년차 3월)은 확인 없음 — 연구 칸은 건너뛴다', () => {
    expect(initialConfirmed({ closed: true, cards: [] }, undefined).size).toBe(0);
    expect(stepState(SECTIONS[0]!, flow([], [], true))).toBe('skipped');
  });
  it('식량 · 마을 일은 늘 미확인으로 시작한다', () => {
    const f = flow([], ['research']);
    expect(stepState(SECTIONS[1]!, f)).toBe('todo');
    expect(stepState(SECTIONS[2]!, f)).toBe('todo');
  });
});

describe('다음 할 단계 · 건너뜀', () => {
  it('차례: 연구 → 식량 → 마을 일, 다 고르면 없음', () => {
    expect(nextStep(flow([]))).toBe('research');
    expect(nextStep(flow([], ['research']))).toBe('food');
    expect(nextStep(flow(['food'], ['research']))).toBe('village');
    expect(nextStep(flow(['food', 'village'], ['research']))).toBeUndefined();
  });
  it('연구 잠김이면 식량부터', () => {
    expect(nextStep(flow([], [], true))).toBe('food');
    expect(countDone(flow([], [], true))).toEqual({ n: 1, m: 3 });
  });
  it('큰 일은 마을 일을 건너뛴다 (확인된 것으로 본다)', () => {
    const f = flow(['major'], ['research']);
    expect(stepState(SECTIONS[2]!, f)).toBe('skipped');
    expect(nextStep(f)).toBeUndefined();
    expect(canOpen(f, 'village')).toBe(false);
    expect(countDone(f)).toEqual({ n: 3, m: 3 });
  });
  it('앞 칸(Backspace)은 건너뛰는 칸을 넘는다', () => {
    expect(prevStep(flow([], [], true), 'food')).toBeUndefined();
    expect(prevStep(flow([]), 'village')).toBe('food');
  });
  it('칸이 넷이어도 (마을 일 둘) 같은 규칙', () => {
    const four: PlanSection[] = [...SECTIONS, { id: 'village2', kind: 'policy', groups: ['village2' as PolicySlot] }];
    expect(nextStep(flow(['food', 'village'], ['research'], false, four))).toBe('village2');
    expect(countDone(flow(['food', 'village'], ['research'], false, four))).toEqual({ n: 3, m: 4 });
    // 큰 일은 큰 일이 없는 칸 모두를 건너뛴다
    expect(nextStep(flow(['major'], ['research'], false, four))).toBeUndefined();
  });
});

describe('확인이 풀리는 규칙 (저절로 고르기 없음)', () => {
  const ch = (id: string, group: PolicySlot, extra: Partial<Choice> = {}): Choice => ({ id, title: id, group, ...extra });
  const choices = [ch('f1', 'food'), ch('f2', 'food'), ch('m1', 'major'), ch('v1', 'village'), ch('idle', 'village', { idle: true }), ch('fire', 'village')];
  const never = () => undefined;
  it('함께 못 가는 식량을 고르면 그 마을 일을 풀고 까닭 — 모두 먹을 것 모으기로 바꾸지 않는다', () => {
    const r = afterPick(['f1', 'fire'], ['f2', 'fire'], choices, (v, f) => (v === 'fire' && f === 'f2' ? '일할 사람이 모자람' : undefined));
    expect(r.picked).toEqual(['f2']);
    expect(r.picked).not.toContain('idle');
    expect(r.unpicked).toEqual({ section: 'village', kind: 'blocked', name: 'fire' });
    expect(nextStep(flow(['food'], ['research']))).toBe('village');
  });
  it('큰 일에서 보통 식량으로 바꾸면 마을 일은 아직 안 고름', () => {
    const r = afterPick(['m1'], ['f1'], choices, never);
    expect(r.picked).toEqual(['f1']);
    expect(r.unpicked?.kind).toBe('major');
  });
  it('함께 갈 수 있으면 그대로', () => {
    expect(afterPick(['f1', 'v1'], ['f2', 'v1'], choices, never)).toEqual({ picked: ['f2', 'v1'] });
  });
});
