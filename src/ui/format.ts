// 엔진의 줄(Line)과 수치를 화면 문자열로

import { calendarDate, groupLabel, isDescription, personLabel, personTitled, type Alert, type ChapterDefinition, type GameState, type Label, type Line, type LineParamValue, type Person } from '../engine';
import { getChapter } from '../data/registry';
import type { Translator } from '../i18n';

/** 화면 날짜 "1년차 · 봄 · 3월" (docs/project-brief.md "시간") */
export function dateText(tr: Translator, def: ChapterDefinition, state: GameState, month?: number): string {
  // 계절 턴의 지금 날짜는 철까지만: "2년차 · 봄" (DESIGN.md §B2.3)
  if (month === undefined && state.work.turn.kind === 'season') {
    const d = calendarDate(def, state, state.work.turn.firstMonth);
    return tr.t('ui.date.season', { year: d.year, season: tr.t(`season.${d.season}`) });
  }
  const d = calendarDate(def, state, month ?? state.month);
  return tr.t('ui.date', { year: d.year, season: tr.t(`season.${d.season}`), num: d.number });
}

/** 진행 단계 이름: 1년차는 상순·중순·하순, 계절 턴은 초입·한가운데·끝자락 (진행 화면 StageTrail, 정산판 회고) */
export function stepLabel(tr: Translator, state: GameState, step: string): string {
  return tr.t(state.work.turn.kind === 'season' ? `ui.stage.${step}` : `ui.step.${step}`);
}

/** 진행 화면의 순 소제목: "상순 · 1~10일" / 계절 턴 "초입 · 3월" */
export function phaseHead(tr: Translator, def: ChapterDefinition, state: GameState, slot: string, month?: number): string {
  if (month !== undefined) return tr.t(`ui.stage.${slot}.month`, { num: calendarDate(def, state, month).number });
  return tr.t(`ui.phase.${slot}.days`);
}

/** 연대기 같은 좁은 자리의 날짜 "1년차 3월" */
export function shortDateText(tr: Translator, def: ChapterDefinition, state: GameState, month = state.month): string {
  const d = calendarDate(def, state, month);
  return tr.t('ui.date.short', { year: d.year, num: d.number });
}

/** 화면에 보일 부족 이름: 플레이어가 정한 이름, 없으면 프리셋의 첫 추천 이름 */
export function tribeDisplayName(tr: Translator, def: ChapterDefinition, state: GameState | null): string {
  if (state?.tribeName) return state.tribeName;
  const preset = def.presets.find((p) => p.id === state?.presetId) ?? def.presets.find((p) => !p.hidden) ?? def.presets[0];
  const key = preset?.presentation.nameSuggestions[0];
  return key ? tr.t(key) : '';
}

/** 사람을 부르는 말 (2026-12-02 이름 체계): 족장은 "족장", 핵심 인물은 이름, 나머지는 관계 → 역할과 나이 */
export function personText(tr: Translator, s: GameState, p: Person, def?: ChapterDefinition): string {
  return tr.label(personLabel(def ?? getChapter(s.chapterId)!.definition, s, p));
}

/** 이름표: "사냥꾼 로칸" (핵심 인물은 역할을 붙인다) */
export function personTitledText(tr: Translator, s: GameState, p: Person, def?: ChapterDefinition): string {
  return tr.label(personTitled(def ?? getChapter(s.chapterId)!.definition, s, p));
}

/** 알림을 같은 일 · 같은 설명끼리 묶는다: "젊은 사냥꾼 2명 — 숨을 거뒀다" (화면 정보라 아라비아 숫자). 핵심 인물은 묶지 않는다 */
export interface AlertGroup {
  alert: Alert;
  name: string;
  n: number;
}
export function groupAlerts(tr: Translator, s: GameState, alerts: Alert[], def?: ChapterDefinition): AlertGroup[] {
  const d = def ?? getChapter(s.chapterId)!.definition;
  const out: { alert: Alert; label?: Label; n: number; k?: string }[] = [];
  for (const a of alerts) {
    const p = s.people[a.personId];
    const label = p ? personLabel(d, s, p) : undefined;
    const k = isDescription(label) ? `${a.kind}|${a.what}|${JSON.stringify(label)}` : undefined;
    const hit = k ? out.find((g) => g.k === k) : undefined;
    if (hit) hit.n += 1;
    else out.push({ alert: a, n: 1, ...(label ? { label } : {}), ...(k ? { k } : {}) });
  }
  return out.map((g) => ({ alert: g.alert, n: g.n, name: g.label ? tr.label(groupLabel(g.label, g.n)) : '' }));
}

function isLabel(v: LineParamValue): v is Label {
  return typeof v === 'object' && v !== null;
}

/** 알림의 무엇: 죽음은 까닭, 떠남 · 돌아옴은 떠난 까닭 (S2-d-3), 그 밖은 부상 · 병 */
export function alertWhat(tr: Translator, a: Alert): string {
  if (a.kind === 'death') return tr.t(`cause.${a.what}`);
  if (a.kind === 'departed' || a.kind === 'returned') return tr.t(`depart.${a.what}`);
  if (a.kind === 'chief') return tr.t(`chief.${a.what}`);
  return tr.t(`ailment.${a.what}`);
}

export function lineText(tr: Translator, line: Line): string {
  const params: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(line.params ?? {})) params[k] = isLabel(v) ? tr.label(v) : v;
  return tr.t(line.key, params);
}

export function kg(n: number): string {
  return `${Math.round(n).toLocaleString('ko-KR')}kg`;
}

/** 정산 장부의 출처 키 → 화면 이름 */
export function sourceName(tr: Translator, source: string): string {
  if (source.startsWith('policy.')) return tr.t(`${source}.name`);
  if (source.startsWith('event.')) return tr.t(`${source}.title`);
  return tr.t(`src.${source}`);
}

export function resName(tr: Translator, res: string): string {
  return tr.t(`res.${res}`);
}

/** 이번 달 날씨를 한 줄로: 서로 다른 날씨만, 순서대로 (맑음, 서리) */
export function weatherSummary(tr: Translator, state: GameState): string {
  return [...new Set(state.work.weather.filter(Boolean))].map((w) => tr.t(`weather.${w}`)).join(', ');
}
