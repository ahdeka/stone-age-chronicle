// 명령 기록 다시 넣기 (S1 ⚑ 1차). 플레이 세이브를 같은 결과로 다시 만들어 분석할 때 쓴다.

import type { ChapterDefinition, GameState } from '../types';
import { createGame } from '../core/createGame';
import { applyCommand } from '../core/reduce';

export type ReplayResult = { ok: true; state: GameState } | { ok: false; error: string; at: number };

/** 판의 시드 · 프리셋 · 부족 이름으로 새 판을 만들고 기록된 명령을 차례로 넣는다. 기록이 처음부터 빠짐없지 않으면 거부한다 */
export function replayCommands(def: ChapterDefinition, from: Pick<GameState, 'seed' | 'presetId' | 'tribeName' | 'commands'>): ReplayResult {
  if (!from.commands.complete) return { ok: false, error: 'error.replay.incomplete', at: 0 };
  const s = createGame(def, { seed: from.seed, presetId: from.presetId, tribeName: from.tribeName });
  for (const [i, cmd] of from.commands.list.entries()) {
    const err = applyCommand(def, s, cmd);
    if (err) return { ok: false, error: err, at: i };
  }
  return { ok: true, state: s };
}
