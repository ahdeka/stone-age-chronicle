// 결정 팝업의 내용 만들기 + 하단 결정 바 (화면 시안 Decide, 2026-11-24 3차 피드백)
// 엔진 상태(전략 후보, 사건, 남은 고기)를 팝업에 넣을 글과 카드로 바꾼다.
// 두 틀: 전략 틀(식량 줄 + 발전 줄 + 큰 일 한 줄)과 사건 틀(그림·본문·대사 + 선택지 한 줄).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  crewSplit,
  seatRank,
  currentEntry,
  currentPlace,
  eventText,
  optionCostKey,
  policyCostKey,
  findEvent,
  findPolicy,
  firewoodDays,
  foodDays,
  LEFTOVER_OPTIONS,
  leftoverAvailable,
  optionStatuses,
  previewPlan,
  resolveSceneSpec,
  techView,
  totalKg,
  branchNext,
  researchClosed,
  researchPath,
  villageEffects,
  present,
  isPresent,
  policyDurable,
  probeTurn,
  turnFirewood,
  turnEat,
  winterPrep,
  winterPrepShown,
  omenHolders,
  type ProbeResult,
  type BoundPolicy,
  type CellView,
  type TechView,
  type ChapterDefinition,
  type PlanLabor,
  type PlanPreview,
  type Command,
  type GameState,
  type LineParamValue,
  type Hint,
  type PolicySlot,
  type SceneSpec,
} from '../../engine';
import type { Translator } from '../../i18n';
import { dateText, lineText, personText, personTitledText, stepLabel, weatherSummary } from '../format';
import { useT } from '../i18n';
import { eventLead } from '../story';
import { cellName, cellPct, costText, crewLine, crewWho, openName, personName, shortageText, workDur, branchName } from '../techText';
import { villageEffectText } from '../villageText';

import { DecisionSheet, EventBody, PlanBody, PlanSteps, type Chip, type PlanStep, type Quote } from './DecisionSheet';
import c from './chrome.module.css';
import u from '../ui.module.css';

export interface Choice {
  id: string;
  /** 전략 id (전략 고르기에서만) */
  policyId?: string;
  /** 전략 범주 (마을 일 'research' = 연구에 박차) */
  category?: string;
  title: string;
  /** 한 줄 설명 (전략은 policy.<id>.brief) */
  brief?: string;
  /** 긴 설명 (전략은 summary). 카드에는 없고 팝업 아래 줄에 보인다 */
  desc?: string;
  /** 대가 글 (긴 문장). 팝업 아래 줄의 "고른 전략의 대가" */
  cost?: string;
  /** 카드의 대가 한 줄 (사람 수 · 곳 · 식량 kg) */
  meta?: string;
  hint?: Hint;
  scene?: SceneSpec;
  disabled?: boolean;
  lockText?: string;
  /** 전략 칸 (전략 고르기에서만). 칸마다 하나씩 고른다 */
  group?: PolicySlot;
  /** 발전 나무 칸 전략이면 그 칸 (R2-b-2: 카드에 갈래·진척·여는 것) */
  cell?: CellView;
  /** 1년차 마을 일의 "겨울 준비" 이름표 (§C4.2) */
  prep?: boolean;
  /** 마을 일 "아무것도 하지 않음" */
  idle?: boolean;
  /** 이끄는 사람 이름 (식량 한 줄 "노을이 이끈다") */
  leader?: string;
  /** 칸 카드의 무리 줄: "1철 · 3명 · 바위 또는 이끼" / 비용을 이미 냈으면 짧게 "2명 · 노을 또는 버들" */
  cellCrew?: string;
  cellCrewShort?: string;
  /** 식량 카드의 예상 수확 한 줄 (S1-d B6): "예상 수확 약 1,220kg · 한 달 먹는 양 약 1,000kg" */
  est?: string;
  /** 오래 가는 식량 (견과 · 말린 것): "잘 안 상함" 이름표 */
  durable?: boolean;
}


export interface PlanModel {
  /** 턴 종류: 계절 턴이면 팝업 머리·①단계·시작 단추가 "이번 철 / 한 철" (R2-c-1. ②단계 카드 안은 그대로) */
  turnKind: 'month' | 'season';
  command: (ids: string[]) => Command;
  /** 고를 수 없는 조합이면 이유 */
  check: (ids: string[]) => string | undefined;
  /** 고른 카드들의 일할 사람 (전체, 식량 무리, 발전 무리, 마을, 족장과 노인) */
  labor: (ids: string[]) => PlanLabor;
  /** 발전 카드의 대가 한 줄과 막힘 이유, 식량 대가 kg: 지금 고른 식량 전략 기준 */
  growthMeta: (foodId: string | undefined, growthId: string) => { meta: string; blocked?: string; kg?: number; extra?: string[] };
  /** 고른 발전 칸의 아래 줄 대가 글 (칸 전략만, R2-b-2): "가죽 6장 · 3명이 한 철 마을 일에서 빠진다 · 식량 약 −210kg · …" */
  growthFoot: (foodId: string | undefined, growthId: string) => string | undefined;
  /** 발전 나무 보기 (카드의 칸, 균형 규칙 한 줄, 숨은 칸 수) */
  tech: TechView;
  /** 처음부터 골라 둘 카드 (이어지는 공사) */
  initial: string[];
  /** ⓪ 연구 (S1-c) */
  research: ResearchModel;
  /** 고른 카드 기준 연구 한 줄과 이끄는 사람 줄 (멈추면 warn) */
  researchStatus: (ids: string[]) => ResearchStatus;
}

export interface ResearchCard {
  /** 칸 id, 'rest' = 쉰다 */
  id: string;
  title: string;
  /** 위 작은 이름표: 지금 목표 / 갈래 · n번째 */
  tag: string;
  now: boolean;
  lines: { text: string; warn?: boolean }[];
  selected: boolean;
}

export interface ResearchModel {
  /** 1년차 첫 달: 목표를 정할 수 없다 */
  closed: boolean;
  /** 지난 턴에 켜진 목표 칸 알림 */
  notice?: string;
  cards: ResearchCard[];
  command: (target: string) => Command;
}

export interface ResearchStatus {
  text: string;
  leader?: string;
  warn?: boolean;
}

export interface DecisionModel {
  kind: 'policy' | 'event' | 'leftover';
  /** 결정을 구분하는 키 (바뀌면 고른 것을 지운다) */
  key: string;
  kicker: string;
  title: string;
  chips: Chip[];
  quotes: Quote[];
  intro?: { text: string; scene?: SceneSpec };
  /** 진행 화면에서 결정 직전에 먼저 보여 줄 문장 */
  lead?: string;
  choices: Choice[];
  command: (id: string) => Command;
  plan?: PlanModel;
}

const opt = (tr: Translator, key: string) => (tr.has(key) ? tr.t(key) : undefined);
const optWith = (tr: Translator, key: string, params: Record<string, string | number>) => (tr.has(key) ? tr.t(key, params) : undefined);
/** 문장 변수 (Label은 글로 푼다) */
function textParams(tr: Translator, params: Record<string, LineParamValue>): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(params)) out[k] = typeof v === 'object' && v !== null ? tr.label(v) : v;
  return out;
}

/** 이번 턴을 돌려 본 결과 (S1-d B6 · B7). 상태(불변 객체)마다 기억해 다시 그릴 때 다시 돌리지 않는다 */
const probeCache = new WeakMap<GameState, Map<string, ProbeResult[]>>();
/** 카드 예상 수확을 재는 횟수 (5장 × 4번 ≈ 80ms, S1-d 측정) */
export const ESTIMATE_SAMPLES = 4;
function probe(def: ChapterDefinition, s: GameState, uids: string[], k = ESTIMATE_SAMPLES): ProbeResult[] {
  let m = probeCache.get(s);
  if (!m) probeCache.set(s, (m = new Map()));
  const key = `${uids.join(',')}#${k}`;
  let r = m.get(key);
  if (!r) m.set(key, (r = probeTurn(def, s, uids, k)));
  return r;
}

const round = (x: number, step: number) => Math.max(0, Math.round(x / step) * step);

/** 식량 카드 예상 수확 (B6): 사냥은 폭(가장 적은 · 가장 많은 값), 그 밖은 평균.
 *  S1-e: 먹는 양 줄 대신 남음 · 모자람(예상 수확 − 한 달(한 철) 먹는 양, 먹는 양은 상황 화면 "이번 턴 쓰는 양"에 한 번만). 사냥은 차이도 폭 */
function estimateText(tr: Translator, def: ChapterDefinition, s: GameState, uids: string[], hunt: boolean): string | undefined {
  const r = probe(def, s, uids);
  if (r.length === 0) return undefined;
  const xs = r.map((x) => x.income);
  const eat = turnEat(def, s);
  if (hunt) {
    const lo = round(Math.min(...xs), 50);
    const hi = round(Math.max(...xs), 50);
    return `${tr.t('ui.plan.est.range', { lo, hi })} · ${gapRangeText(tr, Math.round((Math.min(...xs) - eat) / 50) * 50, Math.round((Math.max(...xs) - eat) / 50) * 50)}`;
  }
  const avg = xs.reduce((a, x) => a + x, 0) / xs.length;
  return `${tr.t('ui.plan.est.one', { kg: round(avg, 10) })} · ${gapText(tr, Math.round((avg - eat) / 10) * 10)}`;
}

/** 남음 +n kg / 모자람 −n kg */
function gapText(tr: Translator, d: number): string {
  return d >= 0 ? tr.t('ui.plan.est.left', { kg: d }) : tr.t('ui.plan.est.short', { kg: -d });
}

/** 폭의 남음 · 모자람 (lo ≤ hi): 둘 다 남음 / 둘 다 모자람 / 모자람에서 남음까지 */
function gapRangeText(tr: Translator, lo: number, hi: number): string {
  if (lo === hi) return gapText(tr, lo);
  if (lo >= 0) return tr.t('ui.plan.est.leftRange', { lo, hi });
  if (hi <= 0) return tr.t('ui.plan.est.shortRange', { lo: -hi, hi: -lo });
  return tr.t('ui.plan.est.mixedRange', { short: -lo, left: hi });
}

/** 이번 턴 쓰는 양 (S1-e): 사람 수 · 한 달(한 철) 먹는 식량 · 태우는 장작. 상황 화면 칸과 팝업 머리 칩 */
export function turnUseText(tr: Translator, def: ChapterDefinition, s: GameState): string {
  return tr.t(`ui.use.${s.work.turn.kind}`, { n: present(s).length, food: round(turnEat(def, s), 10), wood: round(turnFirewood(def, s), 10) });
}

/** 겨울 준비 칩 (B1): 모자랄 양 또는 넉넉, 팝오버에 계산 세 줄 */
export function winterChip(tr: Translator, def: ChapterDefinition, s: GameState): Chip | undefined {
  if (!winterPrepShown(def, s)) return undefined;
  const w = winterPrep(def, s);
  const detail = [
    tr.t('ui.chip.winter.eat', { kg: round(w.eat, 10), months: w.months, n: present(s).length }),
    tr.t('ui.chip.winter.stores', { kg: Math.round(w.stores) }),
    tr.t('ui.chip.winter.harvest', { kg: round(w.harvest, 10) }),
  ];
  return w.short > 0
    ? { text: tr.t('ui.chip.winter.short', { kg: round(w.short, 10) }), tone: 'warn', detail }
    : { text: tr.t('ui.chip.winter.ok'), tone: 'good', detail };
}

/** 굶은 날이 쌓인 사람 중 가장 많은 날 (없으면 0) */
export function hungerNow(s: GameState): number {
  return Math.max(0, ...present(s).map((p) => p.hungerDays));
}

/** 팝업 머리의 기본 칩 (식량 · 장작 · 날씨) + 위험·기회 칩.
 *  계절 턴 한가운데의 사건은 단계 시작 때 값(work.stageStart)을 쓴다: 중간 정산은 이 칩으로만 보인다 (§B2.3, §B9 5번) */
function keyChips(tr: Translator, def: ChapterDefinition, s: GameState, slot?: string): Chip[] {
  const at = s.work.turn.kind === 'season' && slot === 'mid' ? s.work.stageStart : undefined;
  const days = Math.floor(at ? at.foodDays : foodDays(def, s));
  const kg = at ? at.foodKg : totalKg(s.stores.food);
  const wood = at ? at.firewood : s.stores.firewood;
  const woodDays = at ? at.firewoodDays : firewoodDays(def, s);
  const chips: Chip[] = [
    { text: tr.t('ui.chip.food', { kg: Math.round(kg), days }), tone: days < def.balance.ui.foodWarnDays ? 'warn' : 'normal', base: true },
    { text: tr.t('ui.chip.firewood', { kg: Math.round(wood) }), tone: woodDays < def.balance.ui.firewoodWarnDays ? 'warn' : 'normal', base: true },
    { text: weatherSummary(tr, s), tone: 'normal', base: true },
  ];
  // 이번 턴 쓰는 양 (S1-e): 전략을 고를 때만 (사건 · 남은 고기 팝업에는 넣지 않는다). 경고 칩 다음 자리
  if (slot === 'plan') chips.push({ text: turnUseText(tr, def, s), tone: 'normal', lead: true });
  // 겨울 준비 칩 (S1-d B1): 위험이면 경고 칩 묶음 맨 앞에
  const winter = slot === 'mid' ? undefined : winterChip(tr, def, s);
  if (winter) chips.push(winter);
  // 위험·기회 칩 (늑대 무리, 곰, 물고기 떼 등)은 기본 칩 뒤에. 넘치면 팝업 머리에서 "외 n개"로 접힌다
  for (const ch of s.work.brief?.chips ?? []) chips.push({ text: lineText(tr, ch), tone: ch.tone });
  return chips;
}

function kicker(tr: Translator, def: ChapterDefinition, s: GameState, slot?: string): string {
  const date = dateText(tr, def, s);
  // 계절 턴은 초입·한가운데·끝자락 (1년차는 상순·중순·하순)
  return slot && slot !== 'briefing' ? tr.t('ui.kicker.slot', { date, slot: stepLabel(tr, s, slot) }) : tr.t('ui.kicker', { date });
}

/** 함께 고를 수 없는 까닭 한 줄 (일할 사람 수, 이미 다른 전략을 맡은 사람) */
function planError(tr: Translator, s: GameState, pv: PlanPreview): string | undefined {
  const err = pv.error;
  if (!err) return undefined;
  const x = pv.errorParams ?? {};
  const person = typeof x['person'] === 'string' ? s.people[x['person']] : undefined;
  const params = {
    ...(typeof x['n'] === 'number' ? { n: x['n'] } : {}),
    ...(typeof x['need'] === 'number' ? { need: x['need'] } : {}),
    ...(typeof x['have'] === 'number' ? { have: x['have'] } : {}),
    ...(person ? { name: personText(tr, s, person) } : {}),
    ...(typeof x['policy'] === 'string' ? { policy: tr.t(`policy.${x['policy']}.name`) } : {}),
  };
  // 마을에 남길 사람이 모자라면 숫자판 (R2-b-2: keepHome은 일할 사람 수 기준)
  const key = err === 'error.planLabor' && typeof x['need'] === 'number' ? 'ui.plan.error.planKeepHome' : `ui.plan.${err}`;
  return tr.t(tr.has(key) ? key : 'ui.plan.error', params);
}

/** 카드의 대가 한 줄: 사람 수 (원정이면 나가는 사람·남는 사람, 이끄는 사람) */
function crewMeta(tr: Translator, def: ChapterDefinition, s: GameState, cand: BoundPolicy): string {
  const p = findPolicy(def, cand.policyId);
  const leader = cand.leaderId ? s.people[cand.leaderId] : undefined;
  const split = crewSplit(def, s, cand);
  if (p.slot === 'village') {
    const who = cand.crew.length > 0 ? tr.t('ui.plan.crewN', { n: cand.crew.length }) : leader ? tr.t('ui.plan.leaderOnly', { name: personText(tr, s, leader) }) : '';
    const proj = p.builds ? tr.t('ui.plan.project', { done: (s.projects[p.builds.facility] ?? 0) + 1, months: p.builds.months }) : '';
    return [proj, who].filter(Boolean).join(' · ');
  }
  if (p.crew && !p.crew.atHome)
    // "남는 사람 3명 · 족장과 노인은 따로": 남는 사람은 일할 사람만 센다 (줄어든 숫자가 마을이 빈다는 뜻으로 읽히지 않게, R2-b-2)
    return [tr.t('ui.crew.expedition', { crew: split.crew, village: split.village }), tr.t('ui.crew.helpers'), leader ? tr.t('ui.crew.leader', { name: personText(tr, s, leader) }) : ''].filter(Boolean).join(' · ');
  return tr.t('ui.crew.village', { village: split.village });
}

/** 연구 칸 카드 한 장 (⓪단계): 진척 · 남은 일 · 걸리는 때, 무리 · 열쇠 사람, 잠김 길 또는 비용, 여는 것 */
function researchCard(tr: Translator, def: ChapterDefinition, s: GameState, tech: TechView, id: string, now: boolean): ResearchCard | undefined {
  const v = tech.cells.find((c) => c.id === id && !c.planned);
  if (!v) return undefined;
  const kind = tech.turnKind;
  const left = Math.max(0, v.work - v.progress);
  const lines: ResearchCard['lines'] = [
    { text: tr.t('ui.plan.research.card.progress', { pct: cellPct(v), dur: workDur(tr, left, tech.rate, kind) }) },
  ];
  const who = crewWho(tr, s, v);
  const n = def.balance.research.crew[kind];
  lines.push({ text: who ? tr.t('ui.plan.research.card.crewWho', { n, who }) : tr.t('ui.plan.research.card.crew', { n }) });
  const path = researchPath(def, s, id);
  if (path[0] && path[0] !== id) lines.push({ text: tr.t('ui.plan.research.card.locked', { cell: cellName(tr, path[0]) }) });
  else if (v.shortage) lines.push({ text: tr.t('ui.plan.research.card.short', { short: shortageText(tr, v) }), warn: true });
  else if (v.cost && !v.costPaid) lines.push({ text: tr.t('ui.plan.research.card.cost', { cost: costText(tr, v) }) });
  const open = v.opens[0];
  if (open) lines.push({ text: tr.t('ui.plan.research.card.opens', { name: openName(tr, open) }) });
  return {
    id,
    title: cellName(tr, id),
    tag: now ? tr.t('ui.plan.research.card.now') : tr.t('ui.plan.research.card.branch', { branch: branchName(tr, v.branch), n: v.order }),
    now,
    lines,
    selected: tech.research.target === id,
  };
}

/** ⓪단계 (S1-c): 지금 목표 + 갈래마다 "다음에 채울 칸"(branchNext, 점수를 보지 않는다) + 쉰다 */
function researchModel(tr: Translator, def: ChapterDefinition, s: GameState, tech: TechView): ResearchModel {
  const closed = researchClosed(def, s);
  const target = tech.research.target;
  const cards: ResearchCard[] = [];
  if (!closed) {
    if (target && target !== 'rest') {
      const c = researchCard(tr, def, s, tech, target, true);
      if (c) cards.push(c);
    }
    for (const b of tech.branches) {
      const id = branchNext(def, s, b);
      if (!id || cards.some((c) => c.id === id)) continue;
      const c = researchCard(tr, def, s, tech, id, false);
      if (c) cards.push(c);
    }
    cards.push({
      id: 'rest',
      title: tr.t('ui.plan.research.rest.title'),
      tag: '',
      now: target === 'rest',
      lines: [{ text: tr.t('ui.plan.research.rest.l1', { n: def.balance.research.crew[tech.turnKind] }) }, { text: tr.t('ui.plan.research.rest.l2') }],
      selected: target === 'rest',
    });
  }
  // 지난 턴에 목표 칸이 켜져 목표가 비었으면 알린다 (자동으로 고르지 않는다)
  let notice: string | undefined;
  const last = s.history[s.history.length - 1];
  if (!closed && target === undefined && last) {
    const done = tech.cells.filter((c) => c.status === 'done' && c.doneMonth !== undefined && c.doneMonth >= last.firstMonth && c.doneMonth <= last.month);
    const cell = done.sort((a, b) => (b.doneMonth ?? 0) - (a.doneMonth ?? 0))[0];
    if (cell) notice = tr.t('ui.plan.research.doneNotice', { cell: cellName(tr, cell.id) });
  }
  return { closed, ...(notice ? { notice } : {}), cards, command: (t) => ({ type: 'setResearch', target: t }) };
}

/** 고른 카드 기준 연구 한 줄 (미리보기): 목표 · 길 · 무리 · 쌓일 일, 이끄는 사람, 멈추는 까닭 */
function researchStatus(tr: Translator, def: ChapterDefinition, s: GameState, ids: string[], major = false): ResearchStatus {
  const kind = s.work.turn.kind;
  if (researchClosed(def, s)) return { text: tr.t('ui.plan.research.closed') };
  const pv = previewPlan(def, s, ids);
  const r = pv.research;
  // 고른 조합으로 무리를 짤 수 없으면(전략 오류) 엔진은 연구 칸도 멈춤 까닭도 정하지 않는다
  if (pv.error || (!r.stop && !r.cell)) {
    if (!s.research?.target) return { text: tr.t(`ui.plan.research.none.${kind}`), warn: true };
    if (s.research.target === 'rest') return { text: tr.t('ui.plan.research.restLine') };
    return { text: tr.t('ui.plan.research.unsettled') };
  }
  const stop = r.stop;
  if (stop?.reason === 'none' || stop?.reason === 'done') return { text: tr.t(`ui.plan.research.none.${kind}`), warn: true };
  if (stop?.reason === 'rest') return { text: tr.t('ui.plan.research.restLine') };
  if (stop) {
    const cell = cellName(tr, stop.cell);
    if (stop.reason === 'season') return { text: tr.t('ui.plan.research.stop.season', { cell }), warn: true };
    if (stop.reason === 'cost') {
      const v = techView(def, s).cells.find((c) => c.id === stop.cell);
      return { text: tr.t('ui.plan.research.stop.cost', { cell, short: v ? shortageText(tr, v) : '' }), warn: true };
    }
    if (stop.reason === 'crew') return { text: tr.t('ui.plan.research.stop.crew', { n: stop.n }), warn: true };
    const name = personName(tr, s, stop.person);
    return name && stop.policy
      ? { text: tr.t(`ui.plan.research.stop.person.${kind}`, { name, policy: tr.t(`policy.${stop.policy}.name`) }), warn: true }
      : { text: tr.t('ui.plan.research.stop.nobody', { cell }), warn: true };
  }
  const cellId = r.cell!;
  const v = techView(def, s).cells.find((c) => c.id === cellId)!;
  // 이번 턴이 끝나면 될 % (남은 일까지, 내부 단위 "일"은 보이지 않는다)
  const to = Math.min(100, Math.floor(((v.progress + Math.min(r.work, r.remaining)) / v.work) * 100 + 1e-6));
  const run = tr.t('ui.plan.research.run', { cell: cellName(tr, cellId), pct: cellPct(v), to, n: r.crew });
  const line = r.target && r.target !== 'rest' && r.target !== cellId ? `${tr.t('ui.plan.research.path', { target: cellName(tr, r.target), cell: cellName(tr, cellId) })} · ${run}` : run;
  // 큰 일을 고른 턴에도 남는 사람으로 연구는 이어진다 (§C2.1)
  const text = major ? `${tr.t('ui.plan.research.duringMajor')} · ${line}` : line;
  const leader = personName(tr, s, r.leader);
  return { text, ...(leader ? { leader: tr.t(`ui.plan.research.leader.${kind}`, { name: leader }) } : {}) };
}

/** 막을 길 (S2-d-3): 미리 알림이 남은 조언자 — "누워 있는 케른을 돌봄", 여럿이면 묶는다. 없으면 undefined */
export function omenCareText(tr: Translator, def: ChapterDefinition, s: GameState): string | undefined {
  // 조언자 자리 차례 → 족장 (S2-d-4: 족장도 같은 규칙으로 알림을 받는다)
  const who = omenHolders(def, s).flatMap(({ person: p, base, rec }) => {
    const n = Math.min(rec.omens.length, def.balance.bonds.omen.need);
    return n > 0 ? [tr.t(`ui.omen.who.${base}.${n}`, { name: personText(tr, s, p) })] : [];
  });
  return who.length > 0 ? tr.t('ui.village.omenCare', { who: who.join(' · ') }) : undefined;
}

function policyModel(tr: Translator, def: ChapterDefinition, s: GameState): DecisionModel {
  // 조언자 순서는 자리 정의 순서 (어른 · 사냥 · 씨앗 · 손재주, 2026-12-02). 엔진의 조언 순서는 그대로 둔다
  const advice = s.work.advice.slice().sort((a, b) => seatRank(def, s.people[a.personId]!) - seatRank(def, s.people[b.personId]!));
  const quotes: Quote[] = advice.map((a) => {
    const p = s.people[a.personId]!;
    return {
      key: a.personId,
      seat: p.advisor?.seat,
      name: personTitledText(tr, s, p),
      tag: p.advisor ? tr.t(`stance.${p.advisor.stance}`) : undefined,
      text: lineText(tr, a.line),
      ailing: p.ailments.length > 0,
    };
  });
  const cands = s.work.candidates;
  const slotOf = (uid: string) => {
    const c = cands.find((x) => x.uid === uid);
    return c ? findPolicy(def, c.policyId).slot : undefined;
  };
  const real = (ids: string[]) => ids;
  const firstFood = cands.find((c) => findPolicy(def, c.policyId).slot === 'food')?.uid;
  const idle = cands.find((c) => findPolicy(def, c.policyId).idle)?.uid;

  const tech = techView(def, s, (id) => tr.has(`tech.${id}.need`));
  const ailing = present(s).filter((p) => p.ailments.length > 0).length;
  const omenCare = omenCareText(tr, def, s);
  const choices: Choice[] = cands.map((cand) => {
    const p = findPolicy(def, cand.policyId);
    // 식량 · 큰 일 카드의 예상 수확 (B6): 식량은 "아무것도 하지 않음"과 함께, 큰 일은 혼자
    const est = p.slot === 'food' || p.slot === 'major' ? estimateText(tr, def, s, p.slot === 'major' || !idle ? [cand.uid] : [cand.uid, idle], p.category === 'hunt') : undefined;
    const effects = p.slot === 'village' ? villageEffects(def, s, cand) : [];
    // 돌보기 카드 (B5): 아픈 · 다친 사람 수와 일을 못 한다는 것
    const sick = effects.some((e) => e.k === 'heal') && ailing > 0 ? tr.t('ui.village.sick', { n: ailing }) : undefined;
    // 막을 길 (S2-d-3): 미리 알림을 풀 수 있는 카드(돌보기 범주)에 알림이 남은 조언자
    const omen = omenCare && def.balance.bonds.warn.careCategories.includes(p.category) ? omenCare : undefined;
    const leader = cand.leaderId ? s.people[cand.leaderId] : undefined;
    const cell = p.tech ? tech.cells.find((c) => c.id === p.tech) : undefined;
    return {
      ...(cell
        ? {
            cell,
            cellCrew: crewLine(tr, s, cell, s.work.turn.kind),
            cellCrewShort: [cell.crew ? tr.t('ui.plan.crewN', { n: cell.crew.n }) : '', crewWho(tr, s, cell)].filter(Boolean).join(' · '),
          }
        : {}),
      ...(p.prep ? { prep: true } : {}),
      ...(p.idle ? { idle: true } : {}),
      ...(leader ? { leader: personText(tr, s, leader) } : {}),
      id: cand.uid,
      policyId: p.id,
      category: p.category,
      title: tr.t(`policy.${p.id}.name`),
      brief: opt(tr, `policy.${p.id}.brief`),
      desc: tr.t(`policy.${p.id}.summary`, {
        crew: cand.crew.length,
        ...(leader ? { leader: personText(tr, s, leader) } : {}),
        ...((cand.place ?? p.place) ? { place: tr.t(`place.${cand.place ?? p.place}`) } : {}),
      }),
      cost: opt(tr, policyCostKey(def, s, p)),
      // 마을 일은 실제 효과 한 줄 (S1-c), 그 밖은 사람 수
      meta: p.slot === 'village' ? [omen, sick, villageEffectText(tr, effects, s.work.turn.kind)].filter(Boolean).join(' · ') : crewMeta(tr, def, s, cand),
      ...(est ? { est } : {}),
      ...((p.slot === 'food' || p.slot === 'major') && policyDurable(def, p.id) ? { durable: true } : {}),
      hint: cand.hint,
      scene: resolveSceneSpec(def, s, p.scene, cand.place ?? p.place ?? s.campPlace, s.work.weather[0] ?? ''),
      group: p.slot,
    };
  });
  // 이어지는 공사는 처음부터 골라 둔다 (여러 달짜리 공사를 매달 다시 찾지 않게, §6.4.1.4). 없으면 "아무것도 하지 않음"
  const going = cands.find((c) => {
    const p = findPolicy(def, c.policyId);
    return p.slot === 'village' && p.builds && (s.projects[p.builds.facility] ?? 0) > 0;
  });
  const initialVillage = going?.uid ?? idle;

  return {
    kind: 'policy',
    // 고르는 중 연구 목표가 바뀌면 마을 일 후보가 바뀐다: 키는 턴으로만 (고른 것과 단계를 지우지 않게, S1-c)
    key: `policy-${s.turn}-${s.month}`,
    kicker: kicker(tr, def, s),
    title: tr.t(s.work.turn.kind === 'season' ? 'ui.sheet.policies.season' : 'ui.sheet.policies'),
    chips: keyChips(tr, def, s, 'plan'),
    quotes,
    choices,
    command: (uid) => ({ type: 'choosePlan', uids: [uid] }),
    plan: {
      command: (ids) => ({ type: 'choosePlan', uids: real(ids) }),
      check: (ids) => planError(tr, s, previewPlan(def, s, real(ids))),
      labor: (ids) => previewPlan(def, s, real(ids)).labor,
      growthMeta: (foodId, growthId) => {
        const base = choices.find((x) => x.id === growthId)?.meta ?? '';
        const food = foodId && slotOf(foodId) === 'food' ? foodId : firstFood;
        if (!food) return { meta: base };
        const pv = previewPlan(def, s, [food, growthId]);
        if (pv.error) return { meta: base, blocked: planError(tr, s, pv) };
        // 배급 줄이기 (B7, 계절 턴): 굶은 날이 쌓인 사람이 있으면 굶은 날 규칙과 이번 철 끝 굶은 날 어림 (규칙은 그대로)
        const g = cands.find((x) => x.uid === growthId);
        const rationJob = g && villageEffects(def, s, g).some((e) => e.k === 'ration');
        if (rationJob && s.work.turn.kind === 'season' && hungerNow(s) >= 1) {
          const r = probe(def, s, [food, growthId], 2);
          const end = r.length ? r.reduce((a, x) => a + x.hungerMax, 0) / r.length : hungerNow(s);
          const rr = def.balance.ration;
          // 규칙은 카드 폭에 맞게 두 줄로 나눈다 (한 줄이면 1366px에서 두 줄 넘게 잘린다, S1-d 측정)
          const rule = [tr.t('ui.village.hunger.rule.fed', { full: rr.recoverPerPhase }), tr.t('ui.village.hunger.rule.cut', { chosen: rr.chosenRecoverPerPhase })];
          return { meta: base, extra: [...rule, tr.t('ui.village.hunger.end', { now: Math.round(hungerNow(s)), n: Math.round(end) })] };
        }
        return { meta: base };
      },
      // 마을 일 카드에는 칸 대가 글이 없다 (연구 줄은 S1-c)
      growthFoot: () => undefined,
      tech,
      turnKind: s.work.turn.kind,
      initial: initialVillage ? [initialVillage] : [],
      research: researchModel(tr, def, s, tech),
      researchStatus: (ids) => {
        const food = ids.find((id) => slotOf(id) === 'food' || slotOf(id) === 'major') ?? firstFood;
        // 큰 일은 식량 + 마을 일 두 칸을 함께 쓴다: 마을 일을 붙이면 error.planMajorAlone (S1 ⚑ 1차 10월 큰 일 오류)
        if (food && slotOf(food) === 'major') return researchStatus(tr, def, s, [food], true);
        const rest = ids.filter((id) => id !== food && slotOf(id) !== 'major');
        return researchStatus(tr, def, s, food ? [food, ...(rest.length ? rest : idle ? [idle] : [])] : ids);
      },
    },
  };
}

export function decisionModel(tr: Translator, def: ChapterDefinition, s: GameState): DecisionModel | undefined {
  const d = s.work.decision;
  if (s.step === 'policy') return policyModel(tr, def, s);
  if (s.step !== 'decision' || !d) return undefined;

  if (d.kind === 'leftover') {
    return {
      kind: 'leftover',
      key: d.uid,
      kicker: kicker(tr, def, s, 'late'),
      title: tr.t('leftover.title'),
      chips: keyChips(tr, def, s),
      quotes: [],
      intro: { text: tr.t('leftover.text', { kg: Math.round(d.kg) }) },
      choices: LEFTOVER_OPTIONS.map((id) => {
        const ok = leftoverAvailable(def, s, id);
        return {
          id,
          title: tr.t(`leftover.${id}`),
          cost: opt(tr, `leftover.${id}.cost`),
          disabled: !ok,
          lockText: ok ? undefined : tr.t(`leftover.${id}.lock`),
        };
      }),
      command: (optionId) => ({ type: 'chooseOption', uid: d.uid, optionId }),
    };
  }

  const ev = findEvent(def, d.eventId);
  const leaderId = currentEntry(s)?.bound.leaderId;
  const quotes: Quote[] = [];
  for (const sp of ev.speakers ?? []) {
    const who = sp.who;
    let id: string | undefined;
    if (who === 'leader') id = leaderId;
    else if (who === 'chief') id = Object.values(s.people).find((p) => isPresent(p) && p.isChief)?.id;
    else if (typeof who === 'object' && 'seat' in who) id = Object.values(s.people).find((p) => isPresent(p) && p.advisor?.seat === who.seat)?.id;
    else if (typeof who === 'object' && 'actor' in who) id = d.actors[who.actor];
    const p = id ? s.people[id] : undefined;
    if (!isPresent(p)) continue;
    quotes.push({ key: `${sp.line}-${p.id}`, seat: p.advisor?.seat, name: personTitledText(tr, s, p), text: tr.t(sp.line), ailing: p.ailments.length > 0 });
  }
  // 선택지 · 대가 문구에도 사건 본문의 변수(묶인 인물 actor_<슬롯>, 자리에 앉은 사람 seat_<자리>)를 쓴다 (S2-d-4 계승 사건)
  const text = eventText(def, s, ev, d.actors);
  const tp = textParams(tr, text.params);
  return {
    kind: 'event',
    key: d.uid,
    kicker: kicker(tr, def, s, d.slot),
    title: tr.t(`event.${ev.id}.title`),
    chips: keyChips(tr, def, s, d.slot),
    quotes,
    intro: { text: lineText(tr, text), scene: resolveSceneSpec(def, s, ev.scene, currentPlace(s) ?? s.campPlace, s.work.weather[1] ?? '') },
    lead: eventLead(tr, ev.id),
    choices: optionStatuses(def, s, ev, d.actors).map(({ option, available, hint }) => ({
      id: option.id,
      title: tr.t(`event.${ev.id}.opt.${option.id}`, tp),
      cost: optWith(tr, optionCostKey(def, s, ev, option, d.actors), tp),
      hint,
      disabled: !available,
      lockText: available ? undefined : (opt(tr, `event.${ev.id}.opt.${option.id}.lock`) ?? tr.t('ui.sheet.locked')),
    })),
    command: (optionId) => ({ type: 'chooseOption', uid: d.uid, optionId }),
  };
}

/** 고른 카드 목록 갱신: 전략은 칸마다 하나 (큰 일은 혼자), 그 밖은 하나 */
export function togglePick(model: DecisionModel, prev: string[], ch: Choice): string[] {
  if (prev.includes(ch.id)) return prev.filter((x) => x !== ch.id);
  if (!model.plan || !ch.group) return [ch.id];
  const groupOf = (id: string) => model.choices.find((c) => c.id === id)?.group;
  const keep = prev.filter((id) => ch.group !== 'major' && groupOf(id) !== 'major' && groupOf(id) !== ch.group);
  return [...keep, ch.id];
}

/**
 * 후보가 바뀌었을 때(고르는 중 연구 목표를 바꿔 마을 일 후보가 다시 골라짐, S1-c) 고른 것 맞추기:
 * 새 후보에도 있는 것은 그대로, 없어진 것은 푼다. 풀린 카드(lost)는 ② 맨 위 한 줄로 알린다.
 */
export function reconcilePicked(picked: readonly string[], prev: readonly Choice[], next: readonly Choice[]): { picked: string[]; lost: Choice[] } {
  const now = new Set(next.map((c) => c.id));
  const lost = picked.filter((id) => !now.has(id)).map((id) => prev.find((c) => c.id === id)).filter((c): c is Choice => !!c);
  return { picked: picked.filter((id) => now.has(id)), lost };
}

/** 풀린 마을 일 알림 한 줄: 박차는 "목표가 없어 연구에 박차를 고를 수 없다" */
export function lostText(tr: Translator, lost: readonly Choice[]): string | undefined {
  const c = lost[0];
  if (!c) return undefined;
  return c.category === 'research' ? tr.t('ui.plan.lost.boost') : tr.t('ui.plan.lost', { name: c.title });
}

interface PopupProps {
  model: DecisionModel;
  open: boolean;
  setOpen: (o: boolean) => void;
  send: (c: Command) => void;
  /** 하단 고정 결정 바를 보일까 (진행 화면은 자기 띠를 쓴다) */
  bar?: boolean;
}

/** 팝업 + 하단 결정 바. 고른 것과 전략의 단계는 팝업을 닫아도 남는다. 확정해야 다음으로 간다 */
export function DecisionPopup({ model, open, setOpen, send, bar = true }: PopupProps) {
  const tr = useT();
  const [picked, setPicked] = useState<string[]>(model.plan?.initial ?? []);
  // 전략 팝업의 단계: ⓪ 연구 → ① 식량(또는 큰 일) → ② 마을 일 (S1-c: 늘 ⓪에서 연다)
  const [step, setStep] = useState<PlanStep>(0);
  const [lost, setLost] = useState<string | undefined>();
  // 결정이 바뀌면(새 달, 새 사건) 고른 것과 단계를 처음으로 되돌린다
  useEffect(() => {
    setPicked(model.plan?.initial ?? []);
    setStep(0);
    setLost(undefined);
  }, [model.key]);

  // 같은 결정 안에서 후보가 바뀌면(⓪에서 목표를 바꿈) 남은 것은 두고 없어진 것은 푼다
  const prevChoices = useRef(model.choices);
  useEffect(() => {
    const prev = prevChoices.current;
    prevChoices.current = model.choices;
    if (prev === model.choices) return;
    setPicked((cur) => {
      const r = reconcilePicked(cur, prev, model.choices);
      if (r.lost.length) setLost(lostText(tr, r.lost));
      return r.lost.length ? r.picked : cur;
    });
  }, [model.choices, tr]);

  const byId = useMemo(() => new Map(model.choices.map((c) => [c.id, c])), [model]);
  const pickedFood = picked.find((id) => byId.get(id)?.group === 'food');
  const majorPicked = picked.some((id) => byId.get(id)?.group === 'major');

  // 마을 일 카드: 지금 고른 식량 전략과 같이 고를 수 있는가
  const growthInfo = useMemo(() => {
    const m = new Map<string, { meta: string; blocked?: string }>();
    if (!model.plan) return m;
    for (const ch of model.choices) if (ch.group === 'village') m.set(ch.id, model.plan.growthMeta(pickedFood, ch.id));
    return m;
  }, [model, pickedFood]);

  // 고른 마을 일이 새로 고른 식량과 함께 못 가면 "아무것도 하지 않음"으로 돌린다 (시안)
  const idleId = model.choices.find((c) => c.idle)?.id;
  useEffect(() => {
    const g = picked.find((id) => byId.get(id)?.group === 'village');
    if (g && g !== idleId && growthInfo.get(g)?.blocked) setPicked((prev) => [...prev.filter((x) => x !== g), ...(idleId ? [idleId] : [])]);
  }, [growthInfo, picked, byId, idleId]);

  const toggle = useCallback(
    (ch: Choice) => {
      if (ch.group === 'village') setLost(undefined);
      setPicked((prev) => togglePick(model, prev, ch));
    },
    [model],
  );
  const pickResearch = useCallback(
    (id: string) => {
      const r = model.plan?.research;
      if (!r || r.closed) return;
      send(r.command(id));
    },
    [model, send],
  );
  const pickedChoices = picked.map((id) => byId.get(id)).filter((c): c is Choice => !!c && !c.disabled);
  const ready = model.plan ? pickedChoices.some((c) => c.group === 'food' || c.group === 'major') : pickedChoices.length === 1;
  const error = model.plan && ready ? model.plan.check(pickedChoices.map((c) => c.id)) : undefined;
  const pickedTitle = pickedChoices.map((c) => c.title).join(tr.t('ui.phase.planJoin'));
  const confirm = useCallback(() => {
    if (!ready || error || !pickedChoices[0]) return;
    if (model.kind === 'policy') setOpen(false);
    send(model.plan ? model.plan.command(pickedChoices.map((c) => c.id)) : model.command(pickedChoices[0].id));
  }, [ready, error, pickedChoices, model, send, setOpen]);

  const isPolicy = model.kind === 'policy';
  const foodPicked = pickedChoices.some((c) => c.group === 'food');
  // ②단계로 갈 수 있는가: 식량을 골랐고 큰 일이 아니다
  const canGrowth = foodPicked && !majorPicked;
  // ⓪ → ① 은 늘 "다음", ①에서 식량을 골랐으면 "다음", 큰 일을 골랐으면 바로 시작
  const nextStep = !!model.plan && (step === 0 || (step === 1 && !majorPicked));
  const goNext = useCallback(() => {
    if (step === 0) setStep(1);
    else if (canGrowth) setStep(2);
  }, [step, canGrowth]);
  // 큰 일을 고르면 ②단계는 없다
  useEffect(() => {
    if (step === 2 && !canGrowth) setStep(1);
  }, [step, canGrowth]);

  // 키보드: 1~5 고르기(지금 단계의 카드, ①단계 0은 큰 일). Enter 다음/확정, Backspace 이전 단계
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (/^[0-9]$/.test(e.key)) {
        const n = Number(e.key);
        let ch: Choice | undefined;
        if (model.plan) {
          if (step === 0) {
            const card = n >= 1 ? model.plan.research.cards[n - 1] : undefined;
            if (card) pickResearch(card.id);
            return;
          }
          const food = model.choices.filter((c) => c.group === 'food');
          const growth = model.choices.filter((c) => c.group === 'village');
          const major = model.choices.filter((c) => c.group === 'major');
          if (step === 1) ch = n === 0 ? major[0] : food[n - 1];
          else ch = n >= 1 ? growth[n - 1] : undefined;
        } else ch = n >= 1 ? model.choices[n - 1] : undefined;
        if (ch && !ch.disabled && !(ch.group === 'village' && growthInfo.get(ch.id)?.blocked)) toggle(ch);
      } else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        if (nextStep) goNext();
        else if (ready) confirm();
      } else if (e.key === 'Backspace' && model.plan && step > 0) {
        e.preventDefault();
        setStep((step - 1) as PlanStep);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, model, ready, confirm, toggle, growthInfo, step, nextStep, goNext, pickResearch]);

  const seasonTurn = model.plan?.turnKind === 'season';
  const startLabel = isPolicy ? tr.t(seasonTurn ? 'ui.bar.start.season' : 'ui.bar.start') : tr.t('ui.bar.confirm');
  const research = model.plan ? model.plan.researchStatus(pickedChoices.map((c) => c.id)) : undefined;

  // 아래 줄: 첫 줄은 고른 것, 둘째 줄은 고른 것의 대가 글 (또는 막힌 이유)
  // 전략 ⓪단계는 연구 한 줄과 이끄는 사람, ①단계는 식량(큰 일)의 대가, ②단계는 마을 일의 대가
  const costOf = (() => {
    if (!model.plan) return pickedChoices[pickedChoices.length - 1];
    if (step === 0) return undefined;
    if (step === 1) return pickedChoices.find((c) => c.group === 'food' || c.group === 'major');
    return pickedChoices.find((c) => c.group === 'village');
  })();
  const shownError = model.plan && step < 2 && !majorPicked ? undefined : error;
  const researchFoot = model.plan && step === 0 ? research?.leader : undefined;
  const costLine = shownError ?? researchFoot ?? (costOf?.cost ? tr.t(isPolicy ? 'ui.sheet.pickedCost' : 'ui.sheet.optionCost', { cost: costOf.cost }) : undefined);
  const summary = (() => {
    if (!isPolicy) return ready ? `${tr.t('ui.bar.pickedOption')}: ${pickedTitle}` : tr.t('ui.sheet.eventHint');
    if (step === 0 && research) return research.text;
    if (!ready) return tr.t('ui.sheet.policyHint');
    if (majorPicked) return tr.t('ui.sheet.pickedMajor', { major: pickedChoices[0]!.title });
    const food = pickedChoices.find((c) => c.group === 'food');
    if (step === 1) return tr.t('ui.sheet.pickedFood', { food: food?.title ?? '' });
    const growth = pickedChoices.find((c) => c.group === 'village');
    return growth ? tr.t('ui.sheet.pickedPlan', { food: food?.title ?? '', growth: growth.title }) : tr.t('ui.sheet.pickedFood', { food: food?.title ?? '' });
  })();

  const nextLabel = step === 0 ? tr.t('ui.plan.next.research') : tr.t('ui.plan.next');
  const footButton = nextStep ? (
    step === 0 || canGrowth ? (
      <button type="button" className={u.btnPrimary} onClick={goNext}>
        {nextLabel}
      </button>
    ) : (
      <span className={u.btnDisabled} aria-disabled="true">
        {nextLabel}
      </span>
    )
  ) : ready && !error ? (
    <button type="button" className={u.btnPrimary} onClick={confirm}>
      {startLabel}
    </button>
  ) : (
    <span className={u.btnDisabled} aria-disabled="true">
      {startLabel}
    </span>
  );

  return (
    <>
      {bar && (
        <div className={c.bar}>
          {/* 전략은 ②단계까지 보았거나 큰 일을 골랐을 때만 바에서 바로 시작한다 */}
          {ready && !error && (!model.plan || majorPicked || step === 2) ? (
            <>
              <span className={c.barText}>
                {tr.t(isPolicy ? 'ui.bar.picked' : 'ui.bar.pickedOption')}: <b style={{ color: 'var(--accent)' }}>{pickedTitle}</b>
              </span>
              <div className={c.barButtons}>
                <button type="button" className={u.btnGhost} onClick={() => setOpen(true)}>
                  {tr.t('ui.bar.review')}
                </button>
                <button type="button" className={u.btnPrimary} onClick={confirm}>
                  {startLabel}
                </button>
              </div>
            </>
          ) : (
            <>
              <span className={c.barText}>
                {isPolicy ? tr.t(seasonTurn ? 'ui.bar.pending.season' : 'ui.bar.pending') : tr.t('ui.bar.eventPending')}
                {isPolicy && <span className={u.muted}> · {tr.t('ui.bar.slots')}</span>}
              </span>
              <button type="button" className={`${u.btnPrimary} ${u.call}`} onClick={() => setOpen(true)}>
                {isPolicy ? tr.t('ui.bar.open') : tr.t('ui.bar.decide')}
              </button>
            </>
          )}
        </div>
      )}

      <DecisionSheet
        open={open}
        onClose={() => setOpen(false)}
        kicker={model.kicker}
        title={model.title}
        chips={model.chips}
        steps={model.plan && <PlanSteps step={step} canGrowth={canGrowth} onStep={setStep} />}
        footer={
          <>
            <span className={c.footText}>
              <span className={`${c.footMain} ${step === 0 && research?.warn ? c.footError : ''}`}>{summary}</span>
              {costLine && <span className={shownError ? c.footError : c.footSub}>{costLine}</span>}
            </span>
            {footButton}
          </>
        }
      >
        {model.plan ? (
          <PlanBody
            model={model}
            step={step}
            picked={picked}
            labor={model.plan.labor(picked)}
            growthInfo={growthInfo}
            majorPicked={majorPicked}
            research={research}
            lost={lost}
            onPick={toggle}
            onPickResearch={pickResearch}
            onStep={setStep}
          />
        ) : (
          <EventBody model={model} picked={picked} onPick={toggle} />
        )}
      </DecisionSheet>
    </>
  );
}
