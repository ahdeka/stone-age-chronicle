// localStorage 자동 저장 (DESIGN.md §11). 접근이 막힌 환경에서도 게임은 돌아가야 한다.

import { calendarDate, deserialize, serialize, type GameState } from '../engine';
import { getChapter } from '../data/registry';

const KEY = 'sac.save';
const PREV = 'sac.save.prev';

export function autosave(state: GameState): void {
  try {
    const cur = localStorage.getItem(KEY);
    if (cur) localStorage.setItem(PREV, cur);
    localStorage.setItem(KEY, serialize(state, new Date().toISOString()));
  } catch {
    // 저장 공간이 없거나 막혀 있으면 조용히 넘어간다
  }
}

export function loadAutosave(): GameState | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const r = deserialize(raw, (id) => getChapter(id)?.definition);
    return r.ok ? r.state : null;
  } catch {
    return null;
  }
}

export function clearAutosave(): void {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(PREV);
  } catch {
    // 무시
  }
}

/** 저장 파일 이름: 시드 · 년차 · 철 (1년차 달 턴은 달 숫자도), 예: stone-age-chronicle-seed-mx4bwqrw-y2-autumn.json (S1-e) */
export function saveFileName(state: GameState): string {
  const def = getChapter(state.chapterId)?.definition;
  if (!def) return `stone-age-chronicle-${state.seed}-m${state.month}.json`;
  const d = calendarDate(def, state);
  const month = state.work.turn.kind === 'month' ? `-m${d.number}` : '';
  return `stone-age-chronicle-${state.seed}-y${d.year}-${d.season}${month}.json`;
}

export function downloadSave(state: GameState): void {
  const blob = new Blob([serialize(state, new Date().toISOString())], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = saveFileName(state);
  a.click();
  URL.revokeObjectURL(url);
}
