// 사건 변수를 보고 줄에 담기 (S2-e-0, 세이브 v18, docs/plan/s2-e.md §2.0):
// 사건 제목 줄 · 고른 것 줄에 그 순간의 본문 키와 변수(actor_* · seat_*)가 남고, 세이브 왕복에서 그대로다.
// 옛 세이브(v17, 줄에 값 없음)는 그대로 읽힌다.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ch1, choose, pick } from '../../test/fixtures';
import { createGame } from '../core/createGame';
import { findPolicy } from '../core/lookup';
import type { GameState, Line } from '../types';
import { deserialize, serialize } from './save';
import { SAVE_VERSION } from './version';

const eventLines = (s: GameState): Line[] => s.work.reports.flatMap((r) => r.lines).filter((l) => l.group === 'event');
const notHunt = (s: GameState) => s.work.candidates.find((c) => findPolicy(ch1, c.policyId).slot === 'food' && findPolicy(ch1, c.policyId).category !== 'hunt')!.policyId;

describe('사건 변수를 보고 줄에 담기 (S2-e-0)', () => {
  it('새 판은 지금 세이브 버전으로 시작한다 (사건 줄 변수는 v18부터)', () => {
    expect(createGame(ch1, { seed: 'ev-words-version' }).saveVersion).toBe(SAVE_VERSION);
  });

  it('줄기 사건(로칸의 요구): 제목 줄과 고른 것 줄에 주인공 변수 · 본문 키, 세이브 왕복 그대로', () => {
    const s0 = createGame(ch1, { seed: 'ev-words-rokan', presetId: 'rokan_demand' });
    const opened = pick(ch1, s0, notHunt(s0));
    expect(opened.work.decision).toMatchObject({ kind: 'event', eventId: 'rokan_demand' });
    const title = eventLines(opened).find((l) => l.key === 'event.rokan_demand.title')!;
    expect(title.ev?.text).toBe('event.rokan_demand.text');
    expect(title.ev?.params['actor_hero']).toEqual({ key: 'person.rokan' });
    expect(title.ev?.params['seat_elder']).toBeDefined();

    // 거절 → 로칸이 떠나도 고른 것 줄에는 고를 때의 변수가 남는다
    const chosen = choose(ch1, opened, 'refuse');
    const chose = eventLines(chosen).find((l) => l.key === 'line.chose')!;
    expect(chose.ev?.params['actor_hero']).toEqual({ key: 'person.rokan' });
    expect(chosen.work.decision).toBeUndefined();

    const back = deserialize(serialize(chosen), ch1);
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect(back.state.saveVersion).toBe(SAVE_VERSION);
    expect(eventLines(back.state)).toEqual(eventLines(chosen));
  });

  it('계승 사건: 후보 슬롯 변수가 고른 것 줄에 남는다 (고른 뒤 묶인 인물이 지워지는 사건)', () => {
    const s0 = createGame(ch1, { seed: 'ev-words-chief', presetId: 'chief_succession' });
    expect(s0.work.decision).toMatchObject({ kind: 'event', eventId: 'chief_succession' });
    const out = choose(ch1, s0, 'tir');
    const chose = eventLines(out).find((l) => l.key === 'line.chose')!;
    expect(chose.ev?.params['actor_tir']).toEqual({ key: 'person.tir' });
    expect(chose.ev?.params['actor_bar']).toEqual({ key: 'person.bar' });
  });

  it('옛 세이브(v17, 사람 플레이 s3b-play-y5winter)는 그대로 읽히고 줄에 변수가 없다', () => {
    const raw = readFileSync('docs/playtest/s3b-play-y5winter.json', 'utf8');
    expect(JSON.parse(raw).saveVersion).toBe(17);
    const r = deserialize(raw, ch1);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.saveVersion).toBe(SAVE_VERSION);
    const all = [...r.state.history.flatMap((h) => h.reports), ...r.state.work.reports].flatMap((x) => x.lines);
    expect(all.some((l) => l.key.startsWith('event.') && l.key.endsWith('.title'))).toBe(true);
    expect(all.every((l) => l.ev === undefined)).toBe(true);
    // 다시 쓰고 읽어도 같다
    const again = deserialize(serialize(r.state), ch1);
    expect(again.ok && again.state).toEqual(r.state);
  });
});
