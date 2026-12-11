// 족장의 자리와 계승 (DESIGN.md §C6.4 "족장", S2-d-4)
// 족장도 조언자 규칙(1년 규칙 · 미리 알림 두 번 뒤 죽음)을 받고, 그래도 죽으면 다음 턴 시작에 계승 사건이 열린다.

import { describe, expect, it } from 'vitest';
import { ch1, choose, finishMonth, keepAlive, pickFood, run, springGame, toFirstSeason } from '../../test/fixtures';
import { applyCommand } from '../core/reduce';
import { killPerson } from '../effects/apply';
import { runCtx } from '../month/month';
import { optionStatuses } from '../events/events';
import { findEvent } from '../core/lookup';
import { deserialize, serialize } from '../save/save';
import { SAVE_VERSION } from '../save/version';
import type { GameState } from '../types';
import { chiefCandidates } from './chief';
import { personLabel } from './names';
import { settleOmens } from './bonds';
import { present } from './people';

const kill = (s: GameState, id: string, cause: string) => killPerson(runCtx(ch1, s), s.people[id]!, cause);
const lines = (s: GameState) => s.work.reports.flatMap((r) => r.lines).map((l) => l.key);
const chiefId = (s: GameState) => present(s).find((p) => p.isChief)?.id;

/** 1년 규칙이 끝난 판 (게임 달 14, 턴은 달과 같이) */
function unprotected(seed: string): GameState {
  const s = springGame(seed);
  s.month = 14;
  s.turn = 14;
  return s;
}

/** 2년차 봄 전략 고르기에서 족장이 죽은 판: 알림 두 번을 앞선 턴에 받아 둔 채 죽인다 */
function chiefDiedThisTurn(seed = 'season-0'): GameState {
  const s = toFirstSeason(ch1, springGame(seed));
  s.chiefSeat.omens = [s.turn - 2, s.turn - 1];
  kill(s, 'naru', 'hunger');
  expect(s.people['naru']!.alive).toBe(false);
  return s;
}

/** 이번 턴을 끝내고(정산) 다음 턴을 연다 */
function nextTurn(s: GameState): GameState {
  keepAlive(ch1, s);
  let cur = s.step === 'policy' ? pickFood(ch1, s) : s;
  cur = finishMonth(ch1, cur);
  expect(cur.step).toBe('settlement');
  return run(ch1, cur, { type: 'nextMonth' });
}

describe('족장도 조언자 규칙을 받는다', () => {
  it('1년 규칙: 1년차에는 죽지 않고 다친다 (굶주림 쓰러짐에서도 빠진다)', () => {
    const s = springGame('chief-y1');
    kill(s, 'naru', 'bear');
    expect(s.people['naru']!.alive).toBe(true);
    expect(s.people['naru']!.ailments.map((a) => a.kind)).toContain('fracture');
    expect(lines(s)).toContain('line.spared');
    expect(s.chiefSeat.omens).toEqual([]);
  });

  it('알림 두 번 전에는 죽지 않는다: 쇠약 · 알림 하나 (족장 키), 서로 다른 앞선 두 턴 뒤에만 죽는다', () => {
    const s = unprotected('chief-omen');
    const naru = s.people['naru']!;
    naru.hungerDays = 30;
    kill(s, 'naru', 'hunger');
    expect(naru.alive).toBe(true);
    expect(naru.ailments.map((a) => a.kind)).toContain('weak');
    expect(naru.hungerDays).toBe(30 - ch1.balance.bonds.omen.hungerRelief);
    expect(s.chiefSeat.omens).toEqual([14]);
    expect(lines(s)).toContain('line.omen.chief.1');
    // 같은 턴 한 번 더는 하나로
    kill(s, 'naru', 'hunger');
    expect(s.chiefSeat.omens).toEqual([14]);
    s.turn = 15;
    kill(s, 'naru', 'bear');
    expect(naru.alive).toBe(true);
    expect(lines(s)).toContain('line.omen.chief.2');
    // 둘째 알림을 받은 그 턴에는 아직
    kill(s, 'naru', 'bear');
    expect(naru.alive).toBe(true);
    s.turn = 16;
    kill(s, 'naru', 'bear');
    expect(naru.alive).toBe(false);
    expect(naru.isChief).toBeUndefined();
    expect(naru.chiefUntil).toBe(s.month);
    expect(s.chiefSeat.vacant).toEqual({ month: s.month, prev: 'naru' });
    expect(lines(s)).toContain('line.chief.vacant');
    expect(s.work.reports.flatMap((r) => r.alerts).some((a) => a.kind === 'chief' && a.what === 'vacant')).toBe(true);
    expect(s.work.chronicle?.key).toBe('chron.chief.death');
  });

  it('알림이 풀린다: 돌보기를 고른 턴 끝에 아프지 않으면 하나 (조언자와 같은 정산)', () => {
    const s = unprotected('chief-clear');
    s.chiefSeat.omens = [12, 13];
    s.work.plan = [{ slot: 'village', bound: { policyId: 'village_care' } } as never];
    settleOmens(ch1, s, s.work.reports[0]!.lines);
    expect(s.chiefSeat.omens).toEqual([12]);
  });

  it('디버그 죽이기는 규칙을 넘는다 (그래도 자리는 빈다)', () => {
    const s = springGame('chief-debug');
    expect(applyCommand(ch1, s, { type: 'debug', debug: { op: 'kill', personId: 'naru' } })).toBeUndefined();
    expect(s.people['naru']!.alive).toBe(false);
    expect(s.chiefSeat.vacant?.prev).toBe('naru');
  });
});

describe('계승 사건', () => {
  it('족장이 죽은 다음 턴 시작(전략 고르기 전)에 계승 사건이 열린다. 후보: 이름 있는 사람 둘 → 가장 나이 많은 어른', () => {
    const s = nextTurn(chiefDiedThisTurn());
    expect(s.step).toBe('decision');
    const d = s.work.decision!;
    expect(d.kind === 'event' && d.eventId).toBe('chief_succession');
    if (d.kind !== 'event') return;
    // 족장의 아이들(9 · 5살)은 아직 어른이 아니다 → 이름 있는 사람(티르 · 바르) + 가장 나이 많은 어른
    expect(Object.keys(d.actors)).toEqual(['tir', 'bar', 'eldest']);
    const eldest = s.people[d.actors['eldest']!]!;
    expect(eldest.named).toBeUndefined();
    expect(eldest.advisor).toBeUndefined();
    const shown = optionStatuses(ch1, s, findEvent(ch1, 'chief_succession'), d.actors).map((o) => o.option.id);
    expect(shown).toEqual(['tir', 'bar', 'eldest']);
  });

  it('후보 순서: 족장의 어른 자식 → 이름 있는 사람 → 가장 나이 많은 어른, 자리에 앉은 사람은 빠진다', () => {
    const s = chiefDiedThisTurn();
    // 족장의 아들이 어른이 됐다고 친다
    s.people['dotori']!.birthMonth = s.month - 12 * 20;
    expect(chiefCandidates(ch1, s).map((c) => c.slot)).toEqual(['child', 'tir', 'bar']);
    // 티르가 사냥 자리에 앉았다 (로칸이 죽음) → 티르는 빠지고 다음 이름 있는 사람
    s.people['rokan']!.alive = false;
    s.people['tir']!.advisor = { seat: 'hunt_leader', stance: 'bold' };
    expect(chiefCandidates(ch1, s).map((c) => c.slot)).toEqual(['child', 'bar', 'eru']);
    // 자식이 없으면 이름 있는 둘 + 가장 나이 많은 어른
    s.people['dotori']!.alive = false;
    const c = chiefCandidates(ch1, s);
    expect(c.map((x) => x.slot)).toEqual(['bar', 'eru', 'eldest']);
    expect(c.every((x) => !s.people[x.id]!.advisor)).toBe(true);
  });

  it('고르면 족장이 옮겨 간다: isChief · 몇 대 · 자리에 앉은 달, 관계 셈 ±1, 결과 줄 · 연대기, 글에서는 "족장" · "옛 족장"', () => {
    let s = nextTurn(chiefDiedThisTurn());
    const tallyBefore = { hunt: s.bonds['hunt_leader']!.turnTally, seed: s.bonds['seed']!.turnTally };
    expect(personLabel(ch1, s, s.people['naru']!)).toEqual({ key: 'desc.chief' });
    s = choose(ch1, s, 'tir');
    const tir = s.people['tir']!;
    expect(tir.isChief).toBe(true);
    expect(chiefId(s)).toBe('tir');
    expect(s.chiefLine).toBe(2);
    expect(s.chiefSeat).toEqual({ seatedSince: s.month, omens: [] });
    expect(s.bonds['hunt_leader']!.turnTally).toBe(tallyBefore.hunt + 1);
    expect(s.bonds['seed']!.turnTally).toBe(tallyBefore.seed - 1);
    expect(lines(s)).toContain('line.chief.crowned');
    // 이름 체계: 새 족장은 글에서 "족장", 죽은 족장은 "옛 족장"
    expect(personLabel(ch1, s, tir)).toEqual({ key: 'desc.chief' });
    expect(personLabel(ch1, s, s.people['naru']!)).toEqual({ key: 'desc.chief.former' });
    // 다른 월초 사건(애도)이 이어지거나 전략 고르기로
    expect(['policy', 'decision']).toContain(s.step);
    if (s.step === 'decision') expect(s.work.decision?.kind === 'event' && s.work.decision.eventId).toBe('mourning');
    s = finishMonth(ch1, s.step === 'policy' ? pickFood(ch1, s) : finishPolicy(s));
    expect(s.chronicle.some((c) => c.key === 'chron.chief.crowned')).toBe(true);
    expect(s.chronicle.some((c) => c.key === 'chron.chief.death')).toBe(true);
    // 새 족장은 1년 규칙을 새로 받는다
    kill(s, 'tir', 'bear');
    expect(tir.alive).toBe(true);
  });

  it('새 족장(티르)은 조언자 자리를 잇지 않는다 (사냥 자리가 빈다)', () => {
    let s = nextTurn(chiefDiedThisTurn());
    s = choose(ch1, s, 'tir');
    s.bonds['hunt_leader']!.omens = [1, 2];
    s.bonds['hunt_leader']!.seatedSince = -100;
    s.turn += 1;
    kill(s, 'rokan', 'bear');
    expect(s.people['rokan']!.alive).toBe(false);
    expect(s.people['tir']!.advisor).toBeUndefined();
    expect(s.bonds['hunt_leader']).toBeUndefined();
  });

  it('후보가 없으면 정산에서 결말 "이을 사람이 없는 불가" (아이만 남음)', () => {
    let s = chiefDiedThisTurn('season-0');
    for (const p of present(s)) if (p.advisor || (p.named === undefined && !(p.birthMonth > s.month - 12 * 14))) {
      p.alive = false;
      p.diedMonth = s.month;
    }
    for (const id of ['tir', 'bar', 'eru', 'ruma']) s.people[id]!.alive = false;
    expect(chiefCandidates(ch1, s)).toEqual([]);
    keepAlive(ch1, s);
    s = finishMonth(ch1, pickFood(ch1, s));
    expect(s.step).toBe('ended');
    expect(s.ending?.id).toBe('ruin_leaderless');
  });
});

/** 애도 사건이 이어졌으면 첫 선택지로 넘기고 전략을 고른다 */
function finishPolicy(s: GameState): GameState {
  let cur = s;
  if (cur.step === 'decision') cur = choose(ch1, cur, 'rite');
  return pickFood(ch1, cur);
}

describe('세이브 v17', () => {
  it('왕복: 빈 자리 · 옛 족장이 그대로', () => {
    const s = chiefDiedThisTurn();
    const back = deserialize(serialize(s), ch1);
    expect(back.ok && back.state).toEqual(s);
    expect(back.ok && back.state.saveVersion).toBe(SAVE_VERSION);
  });

  it('v16 → v17: 산 족장이 있으면 기본 자리. 죽은 족장(isChief)이 있고 산 족장이 없으면 옛 족장으로 돌리고 자리를 비운다', () => {
    const alive = springGame('chief-v16');
    const toV16 = (st: GameState) => {
      const file = JSON.parse(serialize(st)) as { saveVersion: number; state: Record<string, unknown> };
      file.saveVersion = 16;
      file.state['saveVersion'] = 16;
      delete file.state['chiefSeat'];
      return file;
    };
    const r1 = deserialize(JSON.stringify(toV16(alive)), ch1);
    expect(r1.ok && r1.state.chiefSeat).toEqual({ seatedSince: 1, omens: [] });

    // v16에서 족장이 죽은 판 (계승 없음: isChief가 그대로 남아 있었다)
    const dead = toV16(alive);
    const naru = (dead.state['people'] as Record<string, Record<string, unknown>>)['naru']!;
    naru['alive'] = false;
    naru['diedMonth'] = 1;
    naru['cause'] = 'hunger';
    const r2 = deserialize(JSON.stringify(dead), ch1);
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    expect(r2.state.chiefSeat.vacant).toEqual({ month: 1, prev: 'naru' });
    expect(r2.state.people['naru']!.isChief).toBeUndefined();
    expect(r2.state.people['naru']!.chiefUntil).toBe(1);
  });
});

describe('사람 플레이 세이브 (docs/playtest/s2d-play-y5winter.json): 족장 나루가 48달에 굶어 죽었다', () => {
  // s2d-play-t23-cut.json = 옛 엔진(커밋 aec37b2, 세이브 v16)으로 그 세이브의 명령을 넣어 턴 23 정산(45달)에서 멈춘 상태.
  // 새 엔진은 1년차부터 난수 차례가 달라(족장 1년 규칙) 처음부터 다시 넣으면 1년차 2월에 갈린다 — 그래서 47달 근처에서 이어 간다.
  // 남은 명령(사람이 고른 그대로)을 새 엔진에 넣으면 모두 받아들여지고, 48달의 죽음이 첫 알림으로 바뀐다.
  it('48달: 죽음 대신 첫 알림 (쇠약), 다음 턴 둘째 알림, 다 먹은 두 턴 뒤 하나 풀림 — 끝까지 산다', async () => {
    const { readFileSync } = await import('node:fs');
    const cut = deserialize(readFileSync('docs/playtest/s2d-play-t23-cut.json', 'utf8'), ch1);
    const orig = deserialize(readFileSync('docs/playtest/s2d-play-y5winter.json', 'utf8'), ch1);
    expect(cut.ok && orig.ok).toBe(true);
    if (!cut.ok || !orig.ok) return;
    const s = cut.state;
    expect([s.turn, s.month, s.step]).toEqual([23, 45, 'settlement']);
    expect(orig.state.people['naru']!.diedMonth).toBe(48);
    const omenAt: Record<number, number> = {};
    // S2-e-2: 이 판은 갈대호수와 엇갈린 채(은혜 0)라 53달에 재회(reed_lake_reunion)가 불가의 긴 밤 자리에 온다 — 사람이 고른 명령과 어긋난다.
    // S2-e-3: 늪가 요구(3년차 가을부터)도 같은 자리에 온다.
    // 이 시험은 족장 알림을 보는 것이라 이웃 새 콘텐츠(갈대호수 · 늪가 이웃 사건 · 교역 마을 일)를 뺀 정의로 이어 간다 (빼면 남은 명령이 모두 들어간다)
    const def = { ...ch1, content: { ...ch1.content, policies: ch1.content.policies.filter((p) => p.id !== 'reed_lake_barter'), events: ch1.content.events.filter((e) => e.neighbor === undefined) } };
    for (const cmd of orig.state.commands.list.slice(s.commands.list.length)) {
      expect(applyCommand(def, s, cmd)).toBeUndefined();
      for (const k of lines(s)) if (k.startsWith('line.omen.chief.')) omenAt[Number(k.slice(-1))] ??= s.month;
    }
    expect(omenAt).toEqual({ 1: 48, 2: 51 });
    expect(s.people['naru']!.alive).toBe(true);
    expect(s.chiefSeat.omens).toEqual([24]);
    expect(s.ending?.id).toBe('wanderers');
  });
});
