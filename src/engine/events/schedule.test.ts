// 예약 시점 (S2-e-1b, docs/plan/s2-e.md §2.5): ① 계절 조건 약속은 그 계절이 반드시 든다 ② 이미 일어난 once 사건 · 기다리는 같은 사건은 다시 예약하지 않는다.
// 재현 세이브 둘: s3b-play-y5winter(첫 만남 9달째, 사람 플레이) · s2e-meet-oct(첫 만남 8달째 = 10월, sim random 시드 oct-1).

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ch1, keepAlive, springGame } from '../../test/fixtures';
import { createGame } from '../core/createGame';
import { applyCommand } from '../core/reduce';
import { scheduleEnd } from '../core/calendar';
import { applyEffects } from '../effects/apply';
import { runCtx } from '../month/month';
import { deserialize } from '../save/save';
import { firstChoice, playTurn } from '../headless';
import type { Effect, GameState } from '../types';

const autumn = [{ type: 'season' as const, in: ['autumn'] }];

/** 다음 턴을 열고 첫 선택으로 끝까지 돈다. 턴이 시작한 달과 이번 턴에 열린 사건 id를 돌려준다 */
function nextTurn(s: GameState): { month: number; events: string[] } {
  applyCommand(ch1, s, { type: 'nextMonth' });
  const month = s.month;
  keepAlive(ch1, s);
  playTurn(ch1, s, firstChoice);
  return { month, events: [...s.work.events] };
}

describe('예약 기한 (§2.5 ①)', () => {
  it('계절 조건이 있으면 from 이후 처음 오는 그 계절의 마지막 달까지 (게임 달 1 = 3월, 가을 = 7~9 · 19~21)', () => {
    const s = springGame('sched-end');
    expect(scheduleEnd(ch1, s, 11, 6, autumn)).toBe(21);
    expect(scheduleEnd(ch1, s, 10, 6, autumn)).toBe(21);
    // 기간 안에 이미 그 계절이 끝까지 들면 그대로 (from + window가 더 길면 그것)
    expect(scheduleEnd(ch1, s, 3, 12, autumn)).toBe(15);
    expect(scheduleEnd(ch1, s, 7, 1, autumn)).toBe(9);
    // 계절 조건이 없으면 from + window
    expect(scheduleEnd(ch1, s, 11, 6, undefined)).toBe(17);
    expect(scheduleEnd(ch1, s, 11, 6, [{ type: 'neighbor', id: 'reed_lake', met: true }])).toBe(17);
  });

  it('재현 ① 사람 플레이(첫 만남 9달째): 예약 [11~21], 2년차 가을 턴 첫 달(19)에 기간 안에서 열린다', () => {
    const save = JSON.parse(readFileSync('docs/playtest/s3b-play-y5winter.json', 'utf8')).state as GameState;
    // S2-e-2: 2년차 봄부터 마을 일 후보에 "갈대호수와 교역"이 끼면 뒤의 uid가 하나씩 밀려 옛 명령 기록이 어긋난다(uid로 적힌 기록).
    // 이 시험은 가을 사절의 예약 기한을 보는 것이라 그 마을 일만 뺀 장 정의로 다시 넣는다 (빼면 80개 명령이 끝까지 그대로 들어간다)
    const def = { ...ch1, content: { ...ch1.content, policies: ch1.content.policies.filter((p) => p.id !== 'reed_lake_barter') } };
    const s = createGame(def, { seed: save.seed, presetId: save.presetId, tribeName: save.tribeName });
    let window: [number, number] | undefined;
    let opened: number | undefined;
    for (const cmd of save.commands.list) {
      expect(applyCommand(def, s, cmd)).toBeUndefined();
      const x = s.scheduled.find((y) => y.event === 'reed_lake_autumn');
      if (x && !window) window = [x.from, x.to];
      if (s.work.decision?.kind === 'event' && s.work.decision.eventId === 'reed_lake_autumn') opened ??= s.month;
      if (s.month > 21) break;
    }
    expect(window).toEqual([11, 21]);
    expect(opened).toBe(19);
  });

  it('재현 ② 첫 만남 8달째(10월): 예약 [10~21] (고치기 전 [10~16]은 19달째에 지워졌다), 19달째에 열린다', () => {
    const r = deserialize(readFileSync('docs/playtest/s2e-meet-oct.json', 'utf8'), ch1);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const s = r.state;
    expect(s.month).toBe(8);
    expect(s.scheduled.find((x) => x.event === 'reed_lake_autumn')).toMatchObject({ from: 10, to: 21 });
    const opened: Record<number, string[]> = {};
    for (let g = 0; g < 12 && s.month < 19 && s.step !== 'ended'; g++) {
      const t = nextTurn(s);
      opened[t.month] = t.events;
    }
    // 2년차 가을 계절 턴 = 19 · 20 · 21달
    expect(opened[19]).toContain('reed_lake_autumn');
    expect(Object.entries(opened).filter(([, ev]) => ev.includes('reed_lake_autumn')).map(([m]) => Number(m))).toEqual([19]);
  });
});

describe('다시 예약하지 않음 (§2.5 ②)', () => {
  const returnFx: Effect = { type: 'schedule', event: 'reed_lake_return', after: 1, window: 6, when: [{ type: 'season', in: ['spring'] }] };

  it('reed_lake_return이 난 뒤 겨울 방문의 교역 → 예약 0개 (손님 표식 없음)', () => {
    const s = springGame('sched-once');
    s.usedOnce.push('reed_lake_return');
    applyEffects(runCtx(ch1, s), [returnFx]);
    expect(s.scheduled).toEqual([]);
  });

  it('같은 사건이 이미 기다리는 중이면 겹쳐 넣지 않는다', () => {
    const s = springGame('sched-dup');
    applyEffects(runCtx(ch1, s), [returnFx]);
    applyEffects(runCtx(ch1, s), [returnFx]);
    expect(s.scheduled.filter((x) => x.event === 'reed_lake_return')).toHaveLength(1);
  });
});
