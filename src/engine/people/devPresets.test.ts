// 줄기 개발용 프리셋 (S2-d-3, docs/playtest/README.md "줄기 개발용 프리셋"): 프리셋으로 시작해 한 턴 진행한다.

import { describe, expect, it } from 'vitest';
import { ch1, choose, finishMonth, pick } from '../../test/fixtures';
import { applyCommand } from '../core/reduce';
import { createGame } from '../core/createGame';
import { findPolicy, monthDef } from '../core/lookup';
import type { GameState } from '../types';
import { present } from './people';

const start = (presetId: string) => createGame(ch1, { seed: `dev-${presetId}`, presetId });
const season = (s: GameState) => `${s.work.turn.kind}.${monthDef(ch1, s).season}`;
const turnKeys = (s: GameState) => s.work.reports.flatMap((r) => r.lines.map((l) => l.key));
const notHunt = (s: GameState) => s.work.candidates.find((c) => findPolicy(ch1, c.policyId).slot === 'food' && findPolicy(ch1, c.policyId).category !== 'hunt')!.policyId;

describe('줄기 개발용 프리셋', () => {
  it('mora_turned: 2년차 봄, 모라 등 돌림 · ① 뒤. 이번 봄에 박차를 고르면 화해로 닫힌다 (② 사건 없이)', () => {
    const s = start('mora_turned');
    expect(season(s)).toBe('season.spring');
    expect(s.bonds['artisan']).toMatchObject({ level: 'turned', stayed: 2 });
    expect(s.arcs['mora_reed_lake']).toMatchObject({ stage: 'leave' });
    // 박차 없이 가면 이번 봄에는 ②가 오지 않는다 (다음 계절부터)
    const plain = finishMonth(ch1, pick(ch1, s, notHunt(s)));
    expect(plain.step).toBe('settlement');
    expect(plain.work.events).not.toContain('mora_leaving');
    expect(plain.arcs['mora_reed_lake']!.ended).toBeFalsy();
    // 박차: 연구 목표를 정하면 박차 카드가 나온다
    const b = structuredClone(s);
    applyCommand(ch1, b, { type: 'setResearch', target: 'stone_spear' });
    const out = finishMonth(ch1, pick(ch1, b, notHunt(b), 'village_boost'));
    expect(out.arcs['mora_reed_lake']).toMatchObject({ ended: true, closedBy: 'reconcile' });
    expect(out.bonds['artisan']!.level).toBe('normal');
  });

  it('kern_warn2: 2년차 가을, 케른 경고 2 · 알림 1, 아픈 사람 셋, 장작 낮음. 돌보기를 고르고 한 턴 넘긴다', () => {
    const s = start('kern_warn2');
    expect(season(s)).toBe('season.autumn');
    expect(s.bonds['elder']).toMatchObject({ warnings: 2, omens: [0] });
    expect(s.arcs['kern_last_winter']).toMatchObject({ stage: 'abed' });
    expect(present(s).filter((p) => p.ailments.length > 0).map((p) => p.id).sort()).toEqual(['deunggeol', 'eoksae', 'kern']);
    expect(s.stores.firewood).toBe(120);
    const out = finishMonth(ch1, pick(ch1, s, notHunt(s), 'village_care'));
    expect(out.step).toBe('settlement');
    expect(out.people['kern']!.alive).toBe(true);
    // 돌보기를 고른 턴에는 경고가 쌓이지 않는다 (무시했을 때만)
    expect(out.bonds['elder']!.warnings).toBeLessThanOrEqual(2);
  });

  it('rokan_demand: 2년차 여름, 로칸 등 돌림 · 1-A 열림 → 이번 여름 한가운데에 ① 요구 사건', () => {
    const s = start('rokan_demand');
    expect(season(s)).toBe('season.summer');
    let out = pick(ch1, s, notHunt(s));
    expect(out.work.decision).toMatchObject({ kind: 'event', eventId: 'rokan_demand', arc: 'rokan_north' });
    out = finishMonth(ch1, choose(ch1, out, 'refuse'));
    expect(out.step).toBe('settlement');
    expect(out.arcs['rokan_north']).toMatchObject({ stage: 'leave' });
    expect(turnKeys(out)).toContain('event.rokan_demand.title');
  });

  it('chief_succession: 2년차 봄, 족장 자리가 빔 → 첫 턴 시작에 계승 사건, 후보 셋', () => {
    const s = start('chief_succession');
    expect(season(s)).toBe('season.spring');
    expect(s.people['naru']).toMatchObject({ alive: false, chiefUntil: s.chiefSeat.vacant!.month });
    expect(s.chiefSeat.vacant?.prev).toBe('naru');
    expect(s.step).toBe('decision');
    const d = s.work.decision!;
    expect(d).toMatchObject({ kind: 'event', eventId: 'chief_succession' });
    if (d.kind !== 'event') return;
    expect(Object.keys(d.actors)).toEqual(['tir', 'bar', 'eldest']);
    const out = choose(ch1, s, 'tir');
    expect(out.people['tir']!.isChief).toBe(true);
    expect(out.chiefSeat.vacant).toBeUndefined();
    // 고른 뒤에는 전략 고르기, 또는 다른 월초 사건(애도 등)이 이어진다 — 계승 사건은 다시 열리지 않는다
    expect(out.work.decision?.kind === 'event' ? out.work.decision.eventId : out.step).not.toBe('chief_succession');
  });
});
