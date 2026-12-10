// 진행 화면과 이달의 결과가 함께 쓰는 글 만들기 (React와 무관한 순수 함수라 따로 시험한다)
// - 문단: 같은 무리의 연속된 줄을 한 문단으로. 사건은 "사건 직전 문장"을 제목 문단으로 먼저 둔다
// - 한 줄 회고: 순마다 첫 문장 하나 (중순 사건은 사건 이름과 고른 것)
// - 장부 행의 이름과 순서

import { eventText, findEvent, findPolicy, type ChapterDefinition, type EventWordsRec, type GameState, type LedgerLine, type Line, type LineParamValue, type PhaseReport, type PolicyTemplate } from '../engine';
import { PLACEHOLDER, type Params, type Translator } from '../i18n';
import { lineText } from './format';

/** 문단의 첫 문장 (마침표·물음표·느낌표까지) */
export function firstSentence(text: string): string {
  const m = text.match(/^.*?[.?!…](?=\s|$)/u);
  return (m ? m[0] : text).trim();
}

/** 사건 문장의 변수와 본문 키 (묶인 인물 actor_* · 자리 seat_* · 본문 변형 키). 엔진 eventText에서 나온다 */
export interface EventWords {
  params: Params;
  /** 본문 키 (변형이 맞으면 변형 키) */
  textKey: string;
}

/**
 * 고른 뒤의 사건 변수 (S3-B-e-2): 결정이 열린 동안에는 엔진 상태(work.decision.actors)에서 바로 얻지만,
 * 고르고 나면 묶인 인물이 상태에서 지워진다. S2-e-0(세이브 v18)부터 엔진이 사건 제목 줄 · 고른 것 줄에 변수를 남긴다(Line.ev) —
 * 줄에 있으면 그것을 쓴다. 기억(최근 턴만)은 줄에 값이 없는 옛 세이브(v17까지)를 위해 남긴다. 둘 다 없으면(옛 세이브를
 * 턴 중간에 불러옴) 변수를 못 채운 문장은 그리지 않는다(eventLead · chosenText). 엔진 동작에는 영향이 없다.
 */
const remembered = new Map<string, EventWords>();
const REMEMBER_MAX = 8;
const wordsKey = (s: GameState, eventId: string) => `${s.seed}:${s.turn}:${eventId}`;

function labelParams(tr: Translator, params: Record<string, LineParamValue>): Params {
  const out: Params = {};
  for (const [k, v] of Object.entries(params)) out[k] = typeof v === 'object' && v !== null ? tr.label(v) : v;
  return out;
}

/** 사건 문장의 변수: 열린 결정이면 엔진에서(그리고 기억), 아니면 줄에 남은 값(saved, v18), 없으면 같은 턴에 기억해 둔 값 */
export function eventWords(tr: Translator, def: ChapterDefinition, s: GameState, eventId: string, saved?: EventWordsRec): EventWords | undefined {
  const d = s.work.decision;
  const key = wordsKey(s, eventId);
  if (d?.kind === 'event' && d.eventId === eventId) {
    const text = eventText(def, s, findEvent(def, eventId), d.actors);
    const w: EventWords = { params: labelParams(tr, text.params), textKey: text.key };
    remembered.delete(key);
    remembered.set(key, w);
    while (remembered.size > REMEMBER_MAX) remembered.delete(remembered.keys().next().value!);
    return w;
  }
  if (saved) return { params: labelParams(tr, saved.params), textKey: saved.text };
  return remembered.get(key);
}

/** 채우지 못한 변수가 남았는가 ({actor_hero:이} 등) */
export const hasHole = (text: string) => new RegExp(PLACEHOLDER.source).test(text);

/**
 * 사건 직전 문장: event.<id>.lead가 있으면 그것, 없으면 본문(변형이 맞으면 변형) 첫 문장. 사건 변수로 채운다.
 * 변수를 채우지 못하면 빈 글(깨진 글 "{actor_hero:이}"를 보이지 않는다).
 */
export function eventLead(tr: Translator, eventId: string, words?: EventWords): string {
  const key = `event.${eventId}.lead`;
  const params = words?.params ?? {};
  const text = tr.has(key) ? tr.t(key, params) : firstSentence(tr.t(words?.textKey ?? `event.${eventId}.text`, params));
  return hasHole(text) ? '' : text;
}

/** 사건 제목 줄의 사건 id (event.<id>.title) */
const eventIdOf = (l: Line) => (l.group === 'event' && l.key.startsWith('event.') && l.key.endsWith('.title') ? l.key.slice('event.'.length, -'.title'.length) : undefined);

/** "고른 것" 줄의 선택지 글: 사건 선택지면 그 사건의 변수로 채운다 (계승 "{actor_tir:을} 세운다"). 못 채우면 사건 제목 없이 빈 글 */
export function chosenText(tr: Translator, def: ChapterDefinition, s: GameState, option: LineParamValue, saved?: EventWordsRec): string {
  if (typeof option !== 'object' || option === null || !('key' in option)) return typeof option === 'object' && option !== null ? tr.label(option) : String(option);
  const m = /^event\.(.+)\.opt\.[^.]+$/.exec(option.key);
  const words = m ? eventWords(tr, def, s, m[1]!, saved) : undefined;
  const text = words ? tr.t(option.key, { ...words.params, ...labelParams(tr, option.params ?? {}) }) : tr.label(option);
  return hasHole(text) ? '' : text;
}

export interface Para {
  label?: string;
  text: string;
  /** 사건 직전 문장 문단 (결정 팝업 앞에 먼저 보인다) */
  lead?: boolean;
}

/** 이번 달 전략 (plan 순서: 주 전략이 먼저) */
export function planPolicies(def: ChapterDefinition, state: GameState): PolicyTemplate[] {
  return state.work.plan.map((e) => findPolicy(def, e.bound.policyId));
}

/** 사람 줄 묶음 가운데 진행 서술에 그대로 보일 줄: 줄기 장면(arc.*)과 미리 알림(line.omen.*) (S2-d-2).
 *  나머지 사람 줄(죽음 · 다침 · 회복 등)은 알림과 겹치므로 따로 보여 준다 */
export const storyPeopleLine = (l: Line) => l.group === 'people' && (l.key.startsWith('arc.') || l.key.startsWith('line.omen.'));

/** 같은 무리의 연속된 줄을 한 문단으로. 사람 알림 줄은 따로 보여 준다 (줄기 장면 · 미리 알림은 문단으로) */
export function paragraphs(tr: Translator, def: ChapterDefinition, state: GameState, lines: readonly Line[]): Para[] {
  const out: (Para & { group?: string })[] = [];
  let cur: (Para & { group?: string }) | undefined;
  // 원정 무리의 이름표는 원정에 나간 전략의 것 (두 칸 중 원정인 쪽)
  const policy = planPolicies(def, state).find((p) => p.crew && !p.crew.atHome);
  for (const l of lines) {
    if (l.group === 'people' && !storyPeopleLine(l)) continue;
    const ev = eventIdOf(l);
    if (ev) {
      // 사건 제목 줄 → 사건 직전 문장 문단 (이름표는 사건 제목). 그 뒤 사건 줄은 새 문단으로
      out.push({ label: tr.t(l.key), text: eventLead(tr, ev, eventWords(tr, def, state, ev, l.ev)), lead: true, group: 'event-lead' });
      cur = undefined;
      continue;
    }
    // 고른 것: 사건 선택지 글을 사건 변수로 채운다 (못 채우면 줄을 뺀다)
    const chose = l.key === 'line.chose' && l.params?.['option'] !== undefined ? chosenText(tr, def, state, l.params['option'], l.ev) : undefined;
    if (chose === '') continue;
    if (!cur || cur.group !== l.group) {
      const label =
        l.group === 'crew'
          ? policy && tr.has(`policy.${policy.id}.crewLabel`)
            ? tr.t(`policy.${policy.id}.crewLabel`)
            : tr.t('group.crew')
          : l.group === 'village'
            ? tr.t('group.village')
            : l.group === 'growth'
              ? tr.t('group.growth')
              : undefined;
      cur = { ...(label ? { label } : {}), text: '', ...(l.group ? { group: l.group } : {}) };
      out.push(cur);
    }
    const t = chose !== undefined ? tr.t(l.key, { option: chose }) : lineText(tr, l);
    cur.text = cur.text ? `${cur.text} ${t}` : t;
  }
  // 사건 직전 문장 문단은 글이 비어도 남긴다 (이름표 = 사건 제목, 한 줄 회고가 이것을 쓴다)
  return out.filter((x) => x.text.length > 0 || x.lead).map(({ group: _g, ...p }) => p);
}

const HUNGER_LINE = /^line\.hunger\.\d$/;

/**
 * 계절 턴 진행 화면의 단계별 줄 (DESIGN.md §B2.3: 진행 서술에는 수치를 넣지 않는다).
 * - 문자열에 `<키>.season`(수치 없는 변형)이 있으면 그것을 쓴다 (마을 일, 고기 나르기, 배급 감축).
 * - 배급 줄은 단계(달)마다 마지막 하나만, 그것도 앞 단계에서 이미 말한 상태면 뺀다
 *   (순 셋의 "배급을 원래대로 돌렸다. 배급을 줄였다."가 한 단계에 겹치지 않게).
 * 수치는 이 철의 결과(장부)와 한가운데 사건 팝업의 칩에만 있다.
 */
export function seasonProgressLines(tr: Translator, stages: readonly (readonly Line[])[]): Line[][] {
  let said: string | undefined;
  return stages.map((lines) => {
    const last = [...lines].reverse().find((l) => HUNGER_LINE.test(l.key));
    const keep = last && last.key !== said ? last : undefined;
    if (last) said = last.key;
    return lines.filter((l) => !HUNGER_LINE.test(l.key) || l === keep).map((l) => (isStoryKey(l.key) && tr.has(`${l.key}.season`) ? { ...l, key: `${l.key}.season` } : l));
  });
}

/** 이야기 줄의 키 (화면 정보 키 ui.* 등은 `.season` 변형을 따로 쓰므로 건드리지 않는다) */
const isStoryKey = (key: string) => key.startsWith('line.') || key.startsWith('nar.');

/**
 * 결과 화면의 나무 한 줄 (R2-c-1): 정산의 칸 줄(켜짐·진척·저절로 나아감·신석기)을 짧은 한 줄로 모은다.
 * "갈돌 켜짐 · 천막 보수 50% · 저절로". focus는 나무 판에서 먼저 볼 칸(켜진 칸, 없으면 처음 나온 칸)
 */
export function techSummary(tr: Translator, lines: readonly Line[]): { text: string; focus?: string; done?: string } | undefined {
  const parts: string[] = [];
  let done: string | undefined;
  let first: string | undefined;
  for (const l of lines) {
    const kind = l.key.startsWith('line.tech.') ? l.key.slice('line.tech.'.length) : undefined;
    if (!kind || !tr.has(`ui.result.tree.${kind}`)) continue;
    // "갈돌 켜짐 · +50" · "갈돌 67% · +33" (이번 턴 시작 %가 있는 줄만 — 변화량은 부호로, 화살표 없이 S3-B-f. 선물로 켜진 칸 · 예전 세이브는 짧게)
    const from = l.params?.['from'];
    const hasFrom = typeof from === 'number';
    const key = kind === 'done' && hasFrom ? 'ui.result.tree.doneFrom' : kind === 'work' && !hasFrom ? 'ui.result.tree.workPct' : `ui.result.tree.${kind}`;
    const cell = l.params?.['cell'];
    const id = typeof cell === 'object' && 'key' in cell && cell.key.startsWith('tech.') ? cell.key.slice('tech.'.length) : undefined;
    if (id && kind === 'done') done ??= id;
    if (id) first ??= id;
    const pct = kind === 'done' ? 100 : l.params?.['pct'];
    const gain = hasFrom && typeof pct === 'number' ? Math.max(0, pct - from) : 0;
    parts.push(lineText(tr, { ...l, key, params: { ...l.params, gain } }));
  }
  if (parts.length === 0) return undefined;
  const focus = done ?? first;
  return { text: parts.join(' · '), ...(focus ? { focus } : {}), ...(done ? { done } : {}) };
}

export interface Recap {
  slot: 'early' | 'mid' | 'late';
  text: string;
  /** 중순 사건에서 고른 것 */
  chose?: string;
}

/** 한 순의 한 줄 회고: 사건이 있으면 사건 직전 문장 + 고른 것, 없으면 첫 문단의 첫 문장 */
export function recapOf(tr: Translator, def: ChapterDefinition, state: GameState, r: PhaseReport): Recap | undefined {
  if (r.slot !== 'early' && r.slot !== 'mid' && r.slot !== 'late') return undefined;
  const paras = paragraphs(tr, def, state, r.lines);
  const chose = r.lines.find((l) => l.key === 'line.chose');
  const lead = paras.find((p) => p.lead);
  const first = lead ?? paras[0];
  const option = chose?.params?.['option'];
  const chosen = option === undefined ? '' : chosenText(tr, def, state, option, chose?.ev);
  return {
    slot: r.slot,
    // 사건 직전 문장을 채우지 못했으면(변수 없음) 사건 제목
    text: first ? (first.text ? firstSentence(first.text) : (first.label ?? '')) : '',
    ...(chosen ? { chose: chosen } : {}),
  };
}

/**
 * 월초 · 계절 초 사건의 한 줄 회고 (S3-B-f 정산판 "있었던 일"): 첫 갈래 · 애도 · 계승처럼 명령 전에 결정한 사건.
 * 사건 이름(사건 직전 문단의 이름표) + 고른 것. 한 보고에 사건이 여럿이면(계승 뒤 애도) 고른 것 줄마다 하나. 고른 것이 없는 보고는 뺀다
 */
export function openingRecaps(tr: Translator, def: ChapterDefinition, state: GameState): { text: string; chose?: string }[] {
  const out: { text: string; chose?: string }[] = [];
  for (const r of state.work.reports) {
    if (r.slot !== 'briefing') continue;
    let from = 0;
    r.lines.forEach((l, i) => {
      if (l.key !== 'line.chose') return;
      const part = r.lines.slice(from, i + 1);
      from = i + 1;
      const option = l.params?.['option'];
      const paras = paragraphs(tr, def, state, part);
      const lead = paras.find((p) => p.lead);
      const chose = option === undefined ? '' : chosenText(tr, def, state, option, l.ev);
      const text = lead?.label ?? (paras[0] ? firstSentence(paras[0].text) : '');
      if (text || chose) out.push({ text, ...(chose ? { chose } : {}) });
    });
  }
  return out;
}

/**
 * 진행 화면의 접힌 단계 한 줄 (S3-B-d-1): 사건이 있었으면 "사건 이름 · 고른 것", 없으면 첫 문단의 첫 문장.
 * 글은 화면에 보인 문단(계절 턴은 수치 없는 변형)에서 만든다.
 */
export function phaseRecap(tr: Translator, def: ChapterDefinition, state: GameState, paras: readonly Para[], lines: readonly Line[]): string {
  const lead = paras.find((p) => p.lead);
  const choseLine = lines.find((l) => l.key === 'line.chose');
  const option = choseLine?.params?.['option'];
  if (lead?.label) {
    const chose = option === undefined ? '' : chosenText(tr, def, state, option, choseLine?.ev);
    if (!chose) return lead.label;
    return tr.t('ui.progress.recap.event', { event: lead.label, chose });
  }
  const first = paras[0];
  return first ? firstSentence(first.text) : '';
}

/** 이 장부 출처가 원정에 나간 전략인가 ("메고 온 고기"로 보인다) */
export function crewSourceTest(def: ChapterDefinition, state: GameState): (source: string) => boolean {
  const ids = new Set(planPolicies(def, state).filter((p) => p.crew && !p.crew.atHome).map((p) => `policy.${p.id}`));
  return (source) => ids.has(source);
}

export function rowLabel(tr: Translator, row: LedgerLine, isCrew: (source: string) => boolean): string {
  const s = row.source;
  if (s.startsWith('bonus.')) {
    const what = s.slice('bonus.'.length);
    return tr.t('row.bonus', { what: tr.has(what) ? tr.t(what) : tr.t('row.other') });
  }
  if (s.startsWith('catch.')) return tr.t(`row.${s}`, { n: row.params?.['n'] ?? 0 });
  if (s === 'upkeep.food') return tr.t('src.upkeep.food');
  if (s.startsWith('policy.')) return isCrew(s) && row.res === 'food' ? tr.t('row.carried') : tr.t(`${s}.name`);
  if (s.startsWith('event.')) return tr.t(`${s}.title`);
  // 발전 칸의 시작 비용
  if (s.startsWith('tech.') && tr.has(s)) return tr.t(s);
  const key = `row.${s}`;
  return tr.has(key) ? tr.t(key) : tr.t('row.other');
}

/** 장부 행 순서: 얻은 것(큰 것부터) → 쓴 것(큰 것부터). 0.5kg 미만은 뺀다 */
export function orderRows(rows: readonly LedgerLine[]): LedgerLine[] {
  const keep = rows.filter((r) => Math.abs(r.delta) >= 0.5);
  const gains = keep.filter((r) => r.delta > 0).sort((a, b) => b.delta - a.delta);
  const spends = keep.filter((r) => r.delta < 0).sort((a, b) => a.delta - b.delta);
  return [...gains, ...spends];
}

/** 묶이지 않는 장부 줄: 먹은 양(소비 줄) */
export const pinnedRow = (r: LedgerLine): boolean => r.source === 'upkeep.food';

/**
 * 행이 너무 많으면 양이 큰 것부터 남기고, 양이 작은 줄부터 "그 밖"으로 합친다 (스크롤 없는 화면).
 * pin에 맞는 줄(먹은 양)은 크기와 상관없이 늘 남는다. 줄 순서는 들어온 순서(크기 순) 그대로.
 */
export function foldRows(
  rows: readonly LedgerLine[],
  n: number,
  pin: (r: LedgerLine) => boolean = pinnedRow,
): { shown: LedgerLine[]; rest?: { delta: number; count: number } } {
  if (rows.length <= n) return { shown: [...rows] };
  const pinned = rows.filter(pin);
  const others = [...rows.filter((r) => !pin(r))].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  const keep = new Set([...pinned, ...others.slice(0, Math.max(0, n - 1 - pinned.length))]);
  const shown = rows.filter((r) => keep.has(r));
  const tail = others.filter((r) => !keep.has(r));
  return { shown, rest: { delta: tail.reduce((a, r) => a + r.delta, 0), count: tail.length } };
}
