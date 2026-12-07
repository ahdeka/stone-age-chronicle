// 정산판 장부 (S3-B-f, docs/plan/s3-ui-b.md §0 결정 2): 화면과 무관한 순수 함수.
// 줄마다 남은 값(크게) + 변화량(부호 · 색). 펼치면 열 제목 처음 · 얻음 · 씀 · 남음 (장부 순서 원칙: 시작 → 얻은 것 → 쓴 것 → 최종).
// 줄: 식량 · 장작 · 바뀐 물자(하나면 그 이름, 둘 이상이면 "물자" 한 줄 — 예전 "이달 말" 상자의 묶음 규칙) · 사람(바뀐 턴만).
// 경고가 걸린 줄(상단 띠 경고와 같은 잣대: 식량 며칠 · 가을 · 겨울 장작 며칠)은 처음부터 펼친다. 화살표 없음.

import { coldestMonthFirewood, foodDays, monthDef, monthStartOf, population, totalKg, type Alert, type ChapterDefinition, type GameState, type LedgerLine, type PhaseReport } from '../engine';
import type { Translator } from '../i18n';
import { resName } from './format';
import { crewSourceTest, foldRows, orderRows, rowLabel } from './story';

/** 펼친 줄의 얻음 · 씀 줄 수 (그 밖은 "그 밖 n개"로): 넉넉할 때 · 줄일 때 (정산판 줄임 단계) */
export const LEDGER_DETAIL = { full: 4, compact: 2 } as const;

export interface DetailLine {
  label: string;
  /** 부호 붙은 글 ("+182kg") */
  text: string;
  delta: number;
}

export interface DetailGroup {
  lines: DetailLine[];
  /** 줄일 때 보일 줄 (같은 묶음 규칙, 더 적게) */
  compact: DetailLine[];
}

export interface GoodsItem {
  id: string;
  name: string;
  start: string;
  gain: string;
  spend: string;
  end: string;
  delta: number;
}

export interface LedgerRow {
  /** food · firewood · goods(둘 이상) · people · 물자 id(하나) */
  id: string;
  icon: string;
  name: string;
  /** 남은 값 (크게) */
  value: string;
  /** 남은 값의 작은 글 (식량 kg 등) */
  small?: string;
  delta: number;
  /** 변화량 글: 부호 + 수 + 단위, 0이면 "0kg" (흐림은 화면이) */
  deltaText: string;
  /** 경고 (처음부터 펼침) */
  warn: boolean;
  /** 펼친 열: 처음 · 얻음 · 씀 · 남음 (물자 묶음 줄은 items가 대신) */
  totals?: { start: string; gain: string; spend: string; end: string };
  gains?: DetailGroup;
  spends?: DetailGroup;
  /** 물자 묶음 줄: 물자마다 처음 · 얻음 · 씀 · 남음 */
  items?: GoodsItem[];
  /** 펼친 줄 아래 작은 글 (덕분에 아낀 양) */
  notes?: string[];
  /** 묶음 줄의 머리 글 ("가죽 −3 · 그물 +1") — value 자리 */
  parts?: { name: string; deltaText: string; delta: number }[];
}

const num = (n: number) => Math.round(Math.abs(n)).toLocaleString('ko-KR');

/** 부호 글: "+182kg" · "−3장" · "0kg". 단위 글은 unit(n)이 만든다 (n은 절댓값) */
export function signedText(n: number, unit: (abs: string) => string): string {
  const r = Math.round(n);
  if (r === 0) return unit('0');
  return `${r > 0 ? '+' : '−'}${unit(num(r))}`;
}

const kgUnit = (v: string) => `${v}kg`;

/** 물자 단위 ("3장"). 단위가 없으면 "3개" */
function goodsUnit(tr: Translator, id: string): (v: string) => string {
  const key = tr.has(`unit.${id}`) ? `unit.${id}` : 'ui.result.amount';
  return (v) => tr.t(key, { n: v });
}

/** 같은 이름의 줄은 합친다 (출처는 달라도 화면 이름이 같으면 한 줄) */
function mergeByLabel(rows: readonly LedgerLine[], label: (r: LedgerLine) => string): LedgerLine[] {
  const out: LedgerLine[] = [];
  const by = new Map<string, LedgerLine>();
  for (const r of rows) {
    const k = `${label(r)}|${r.delta > 0}`;
    const hit = by.get(k);
    if (hit) hit.delta += r.delta;
    else {
      const x = { ...r };
      by.set(k, x);
      out.push(x);
    }
  }
  return out;
}

function detailGroup(tr: Translator, rows: readonly LedgerLine[], label: (r: LedgerLine) => string, unit: (v: string) => string): DetailGroup {
  const make = (n: number): DetailLine[] => {
    const f = foldRows(rows, n);
    const lines = f.shown.map((r) => ({ label: label(r), text: signedText(r.delta, unit), delta: r.delta }));
    if (f.rest) lines.push({ label: tr.t('ui.result.rest', { n: f.rest.count }), text: signedText(f.rest.delta, unit), delta: f.rest.delta });
    return lines;
  };
  return { lines: make(LEDGER_DETAIL.full), compact: make(LEDGER_DETAIL.compact) };
}

const sum = (rows: readonly { delta: number }[]) => rows.reduce((a, r) => a + r.delta, 0);

/** 상단 띠와 같은 잣대: 한겨울 하루에 태우는 양으로 센 장작 며칠치 */
function woodDaysOf(def: ChapterDefinition, state: GameState, kg: number): number | undefined {
  const perDay = coldestMonthFirewood(def, state) / 30;
  return perDay > 0 ? Math.floor(kg / perDay) : undefined;
}

/** 이 턴 사람의 늘고 줄어든 것 (죽음 · 떠남 · 돌아옴), 알림에서 */
function peopleMoves(reports: readonly PhaseReport[]): { death: number; departed: number; returned: number } {
  const seen = new Map<string, Alert['kind']>();
  for (const r of reports) for (const a of r.alerts) if (a.kind === 'death' || a.kind === 'departed' || a.kind === 'returned') seen.set(`${a.kind}|${a.personId}`, a.kind);
  const out = { death: 0, departed: 0, returned: 0 };
  for (const k of seen.values()) out[k as keyof typeof out] += 1;
  return out;
}

/** 이번 달 사람에게 일어난 일: 사람마다 마지막 일 하나 (죽음이 있으면 죽음). 족장 자리가 빔(S2-d-4)은 죽음과 따로 한 줄 */
export function peopleChanges(reports: readonly PhaseReport[]): Alert[] {
  const by = new Map<string, Alert>();
  for (const rep of reports)
    for (const a of rep.alerts) {
      const k = a.kind === 'chief' ? `chief|${a.personId}` : a.personId;
      const prev = by.get(k);
      if (prev?.kind === 'death') continue;
      by.set(k, a);
    }
  // 죽음 → 족장 자리 → 떠남 → 다침·병 → 회복 · 돌아옴 순
  const rank: Record<Alert['kind'], number> = { death: 0, chief: 0.5, departed: 1, injury: 2, sick: 2, healed: 3, returned: 3 };
  return [...by.values()].sort((a, b) => rank[a.kind] - rank[b.kind]);
}

/** 정산판 장부 줄 */
export function ledgerRows(tr: Translator, def: ChapterDefinition, state: GameState): LedgerRow[] {
  const reports = state.work.reports;
  const settle = reports.find((x) => x.slot === 'settlement');
  const rows = settle?.rows ?? [];
  const isCrew = crewSourceTest(def, state);
  const label = (r: LedgerLine) => rowLabel(tr, r, isCrew);
  const now = monthStartOf(def, state);
  const ui = def.balance.ui;
  const season = monthDef(def, state).season;
  const out: LedgerRow[] = [];

  // 식량
  const foodRows = mergeByLabel(orderRows(rows.filter((x) => x.res === 'food')), label);
  const foodFrom = settle?.from.food ?? state.work.start.food;
  const foodTo = settle?.to?.food ?? totalKg(state.stores.food);
  const fGain = foodRows.filter((x) => x.delta > 0);
  const fSpend = foodRows.filter((x) => x.delta < 0);
  const savings = settle?.savings ?? [];
  const saveNote = (res: 'food' | 'firewood') =>
    savings
      .filter((x) => (res === 'firewood' ? x.res === 'firewood' : x.res !== 'firewood') && x.kg >= 0.5)
      .map((x) => tr.t(`ui.result.saving.${res}`, { what: tr.has(x.source) ? tr.t(x.source) : tr.t('row.other'), kg: Math.round(x.kg) }));
  out.push({
    id: 'food',
    icon: 'food',
    name: tr.t('res.food'),
    value: tr.t('ui.top.foodDays', { days: Math.floor(foodDays(def, state)) }),
    small: `${num(foodTo)}kg`,
    delta: foodTo - foodFrom,
    deltaText: signedText(foodTo - foodFrom, kgUnit),
    warn: now.foodDays < ui.foodWarnDays,
    totals: { start: `${num(foodFrom)}kg`, gain: signedText(sum(fGain), kgUnit), spend: signedText(sum(fSpend), kgUnit), end: `${num(foodTo)}kg` },
    gains: detailGroup(tr, fGain, label, kgUnit),
    spends: detailGroup(tr, fSpend, label, kgUnit),
    notes: saveNote('food'),
  });

  // 장작 (남은 값은 상단 띠처럼 한겨울 기준 며칠치를 크게, kg 작게)
  const woodRows = mergeByLabel(orderRows(rows.filter((x) => x.res === 'firewood')), label);
  const woodFrom = settle?.from.firewood ?? state.work.start.firewood;
  const woodTo = settle?.to?.firewood ?? state.stores.firewood;
  const wGain = woodRows.filter((x) => x.delta > 0);
  const wSpend = woodRows.filter((x) => x.delta < 0);
  const wDays = woodDaysOf(def, state, woodTo);
  out.push({
    id: 'firewood',
    icon: 'firewood',
    name: tr.t('res.firewood'),
    value: wDays !== undefined ? tr.t('ui.top.firewoodDays', { days: wDays }) : `${num(woodTo)}kg`,
    ...(wDays !== undefined ? { small: `${num(woodTo)}kg` } : {}),
    delta: woodTo - woodFrom,
    deltaText: signedText(woodTo - woodFrom, kgUnit),
    warn: wDays !== undefined && wDays < ui.firewoodWarnDays && (season === 'winter' || season === 'autumn'),
    totals: { start: `${num(woodFrom)}kg`, gain: signedText(sum(wGain), kgUnit), spend: signedText(sum(wSpend), kgUnit), end: `${num(woodTo)}kg` },
    gains: detailGroup(tr, wGain, label, kgUnit),
    spends: detailGroup(tr, wSpend, label, kgUnit),
    notes: saveNote('firewood'),
  });

  // 바뀐 물자
  const goodsIds: string[] = [];
  const goodsRows = rows.filter((x) => x.res !== 'food' && x.res !== 'firewood');
  for (const x of goodsRows) if (!goodsIds.includes(x.res)) goodsIds.push(x.res);
  const items: GoodsItem[] = goodsIds
    .map((id) => {
      const mine = goodsRows.filter((x) => x.res === id);
      const delta = sum(mine);
      const end = state.stores.goods[id] ?? 0;
      const unit = goodsUnit(tr, id);
      return {
        id,
        name: resName(tr, id),
        start: unit(num(end - delta)),
        gain: signedText(sum(mine.filter((x) => x.delta > 0)), unit),
        spend: signedText(sum(mine.filter((x) => x.delta < 0)), unit),
        end: unit(num(end)),
        delta,
      };
    })
    .filter((x) => Math.round(x.delta) !== 0);
  if (items.length === 1) {
    const it = items[0]!;
    const unit = goodsUnit(tr, it.id);
    out.push({
      id: it.id,
      icon: it.id === 'hide' || it.id === 'bear_hide' ? 'hide' : 'bone',
      name: it.name,
      value: it.end,
      delta: it.delta,
      deltaText: signedText(it.delta, unit),
      warn: false,
      totals: { start: it.start, gain: it.gain, spend: it.spend, end: it.end },
    });
  } else if (items.length > 1) {
    out.push({
      id: 'goods',
      icon: 'bone',
      name: tr.t('ui.result.goods'),
      value: '',
      parts: items.map((it) => ({ name: it.name, deltaText: signedText(it.delta, goodsUnit(tr, it.id)), delta: it.delta })),
      delta: 0,
      deltaText: '',
      warn: false,
      items,
    });
  }

  // 사람 (바뀐 턴만)
  const popFrom = state.work.start.population;
  const popTo = population(state);
  if (popTo !== popFrom) {
    const m = peopleMoves(reports);
    const person = (v: string) => tr.t('ui.top.people', { n: v });
    const other = popTo - popFrom - (m.returned - m.death - m.departed);
    const gains: DetailLine[] = [];
    const spends: DetailLine[] = [];
    if (m.returned) gains.push({ label: tr.t('ui.board.pop.returned'), text: signedText(m.returned, person), delta: m.returned });
    if (other > 0) gains.push({ label: tr.t('row.other'), text: signedText(other, person), delta: other });
    if (m.death) spends.push({ label: tr.t('ui.board.pop.death'), text: signedText(-m.death, person), delta: -m.death });
    if (m.departed) spends.push({ label: tr.t('ui.board.pop.departed'), text: signedText(-m.departed, person), delta: -m.departed });
    if (other < 0) spends.push({ label: tr.t('row.other'), text: signedText(other, person), delta: other });
    out.push({
      id: 'people',
      icon: 'people',
      name: tr.t('ui.board.people.row'),
      value: person(String(popTo)),
      delta: popTo - popFrom,
      deltaText: signedText(popTo - popFrom, person),
      warn: false,
      totals: { start: person(String(popFrom)), gain: signedText(sum(gains), person), spend: signedText(sum(spends), person), end: person(String(popTo)) },
      gains: { lines: gains, compact: gains },
      spends: { lines: spends, compact: spends },
    });
  }
  return out;
}
