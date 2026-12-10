// 정산판 (S3-B-f, docs/plan/s3-ui-b.md §2 SettlementBoard · §0 결정 2): 예전 "이달의 결과"(ResultScreen)를 대신한다.
// 땅 바탕(물러남) 위에 판 하나: 제목("2년차 · 봄이 끝났다" / "1년차 · 봄 · 3월이 끝났다") + 이 턴 한 줄(연대기) · 등급 하나,
// 세 칸 — 있었던 일(단계 회고 · 사건과 고른 것 · 정산의 이야기 줄) | 장부(남은 값 크게 + 변화량, 펼치면 처음 · 얻음 · 씀 · 남음) |
// 사람(죽음 · 떠남 · 돌아옴 · 다침 · 족장 자리 빔과 언제 정하는지 · 자리 잇기),
// 아래 띠 — 연구 링 + 나무 한 줄(+ 이 턴 받은 선물의 출처), 세 길 점과 새로 켜진 점, 관계 판정 한 줄, 큰 버튼("다음 계절로 · 여름").
// 넘치면 글자를 줄이지 않고 정보를 줄인다(계획 §7.2): 있었던 일 칸은 안쪽 스크롤. 장부 · 사람 칸은 넘치는 칸만 따로 줄인다 —
//   장부(data-ledger-fit) 1 = 경고 아닌 펼친 줄 중 마지막으로 연 것 말고는 접음, 2 = 펼친 줄의 얻음 · 씀을 줄여 보임,
//   3 = 펼친 줄은 처음 · 얻음 · 씀 · 남음 열만 (그래도 넘치면 장부 칸 안쪽 스크롤) / 사람(data-people-fit) 1 = 셋 + "외 n명", 2 = 둘, 3 = 하나 (g-1).
// 수치는 이 화면에서만 보인다. 화살표 · 기호 없음 (변화는 부호와 색, 순서는 열 제목).

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { PORTRAIT_MEDAL_VIEWBOX } from '../../assets/portraits/portraits';
import { calendarDate, goalView, monthDef, techView, turnKindAt, type ChapterDefinition, type GameState, type Line, type Tier } from '../../engine';
import { BigButton, Kicker, Medal, Panel, PointDots, Ring } from '../b/parts';
import { FaceIcon } from '../b/icons';
import { LandMap } from '../b/LandMap';
import { TopBand } from '../b/TopBand';
import { personPortrait } from '../components/Decision';
import { Layer } from '../components/SceneView';
import { alertWhat, dateText, groupAlerts, lineText, stepLabel } from '../format';
import { useT } from '../i18n';
import { devBondFill, devBondOpen, devWideLedger, fillText } from '../dev/stage';
import { ledgerRows, peopleChanges, type DetailGroup, type LedgerRow } from '../ledger';
import { openingRecaps, recapOf, techSummary } from '../story';
import { cellName, cellPct, giftSourceText } from '../techText';
import { useTree } from '../tree';
import s from './settlement.module.css';

interface Props {
  def: ChapterDefinition;
  state: GameState;
  onNext: () => void;
}

/** 머리 등급: 이 턴의 일을 가장 잘 말해 주는 것 하나 (큰 실패와 대가 있는 성공이 먼저) */
const TIER_ORDER: Tier[] = ['disaster', 'costly', 'failure', 'triumph', 'success'];
/** 사람 칸에서 줄일 때 보일 사람 수 (사람 줄임 1 = 셋, 2 = 둘, 3 = 하나 + "외 n명", g-1) */
const PEOPLE_FIT = 3;
/** 사람 칸 i번째 줄이 숨는 줄임 단계들 (공백으로 나눔): 셋째 뒤는 1부터, 셋째는 2부터, 둘째는 3에서 */
const hideLevels = (i: number) => [1, 2, 3].filter((level) => i >= PEOPLE_FIT + 1 - level).join(' ');
/** 줄임 단계의 끝: 장부 · 사람 */
const FIT_MAX = { ledger: 3, people: PEOPLE_FIT } as const;

/**
 * 큰 버튼 글 (S3-C §7): 큰 제목은 하는 일, 작은 줄은 다음 턴의 이름.
 * 1년차 "다음 달로 / 4월", 계절 턴 "다음 계절로 / 여름", 해가 바뀌면 "다음 계절로 / 3년차 · 봄",
 * 1년차 2월 정산판(넘어가기 화면이 이어짐)은 "첫해를 돌아본다"(작은 줄 없음), 넘어가기 화면은 afterYearTurn으로 "다음 계절로 / 2년차 · 봄".
 */
export function nextTurnText(tr: ReturnType<typeof useT>, def: ChapterDefinition, state: GameState, opts: { afterYearTurn?: boolean } = {}): { title: string; sub?: string } {
  if (state.step === 'ended') return { title: tr.t('ui.next.ending') };
  const next = state.month + 1;
  const d = calendarDate(def, state, next);
  const season = tr.t(`season.${d.season}`);
  const kind = turnKindAt(def, state, next);
  const firstSeason = kind === 'season' && state.work.turn.kind !== 'season';
  if (firstSeason && !opts.afterYearTurn) return { title: tr.t('ui.board.next.firstYear') };
  if (kind === 'season') {
    const newYear = firstSeason || d.year !== calendarDate(def, state, state.month).year;
    return { title: tr.t('ui.board.next.season'), sub: newYear ? tr.t('ui.board.next.sub.year', { year: d.year, season }) : tr.t('ui.board.next.sub.season', { season }) };
  }
  return { title: tr.t('ui.board.next.month'), sub: tr.t('ui.board.next.sub.month', { num: d.number }) };
}

/** 판 제목: "2년차 · 봄이 끝났다" / "1년차 · 봄 · 3월이 끝났다" */
export function boardTitle(tr: ReturnType<typeof useT>, def: ChapterDefinition, state: GameState): string {
  return tr.t('ui.board.title', { date: dateText(tr, def, state) });
}

/**
 * 머리 한 줄: 이 턴의 연대기 중 첫 줄. 관계 · 과제 점은 아래 띠에 따로 보이고 시작 서막 줄은 이 턴의 일이 아니라서 뺀다
 * (그것뿐이면 과제 점 줄, 그것도 없으면 없음 — 등급만)
 */
export function summaryEntry(state: GameState) {
  const mine = state.chronicle.filter((c) => c.month >= state.work.turn.firstMonth && c.month <= state.month && !c.key.startsWith('preset.'));
  return mine.find((c) => !c.key.startsWith('chron.bond.') && !c.key.startsWith('chron.goal.')) ?? mine.find((c) => c.key.startsWith('chron.goal.'));
}

/** 정산 줄 나누기: 있었던 일 · 사람 칸 · 새 점 · 관계 */
function splitSettleLines(lines: readonly Line[]) {
  const story = lines.filter((l) => l.key.startsWith('line.') || l.key.startsWith('arc.'));
  return {
    notes: story.filter((l) => !l.key.startsWith('line.tech.') && !l.key.startsWith('line.goal.point') && !l.key.startsWith('line.bond.') && !l.key.startsWith('line.seat.')),
    seats: story.filter((l) => l.key.startsWith('line.seat.')),
    goals: story.filter((l) => l.key === 'line.goal.point'),
    bonds: story.filter((l) => l.key.startsWith('line.bond.')),
    tech: story,
  };
}

/** 이 턴에 들어온 선물의 출처 줄 ("아샤가 이미 알던 것 · 갈돌 1/3", 4월 첫 갈래 등) */
export function turnGiftLines(tr: ReturnType<typeof useT>, def: ChapterDefinition, state: GameState): string[] {
  const first = state.work.turn.firstMonth;
  const out: string[] = [];
  for (const c of techView(def, state).cells) {
    const gifts = c.log.filter((l) => l.kind === 'gift' && l.month >= first && l.month <= state.month);
    for (const g of gifts) {
      const t = giftSourceText(tr, state, g.by, c.id, g.amount / c.work);
      if (t && !out.includes(t)) out.push(t);
    }
  }
  return out;
}

export function SettlementBoard({ def, state, onNext }: Props) {
  const tr = useT();
  const tree = useTree();
  const reports = state.work.reports;
  const season = state.work.turn.kind === 'season';
  const settle = reports.find((x) => x.slot === 'settlement');
  const split = splitSettleLines(settle?.lines ?? []);
  const recaps = reports.map((x) => recapOf(tr, def, state, x)).filter((x): x is NonNullable<typeof x> => !!x);
  const openings = openingRecaps(tr, def, state);
  const tiers = reports.map((x) => x.tier).filter((t): t is Tier => !!t);
  const tier = TIER_ORDER.find((t) => tiers.includes(t));
  const first = state.work.turn.firstMonth;
  const chronicle = summaryEntry(state);
  const rows = ledgerRows(tr, def, state);
  const people = groupAlerts(tr, state, peopleChanges(reports), def);
  const landSeason = monthDef(def, state).season;
  // 경고 줄이 둘 이상인 턴(겨울의 식량 · 장작): 장부 칸을 넓혀 줄을 두 줄기로 놓고, 사람 칸은 있었던 일 아래로 (f-2 결정: 1536 · 1920은 줄임 2단계까지)
  const wide = devWideLedger() || rows.filter((r) => r.warn).length >= 2;
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  // 장부 줄 펼침: 경고 줄은 처음부터. 경고 아닌 줄은 한 번에 하나(마지막으로 연 것)
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(rows.filter((r) => r.warn).map((r) => r.id)));
  const [lastOpened, setLastOpened] = useState<string | null>(null);
  const toggle = useCallback(
    (row: LedgerRow) => {
      setOpen((prev) => {
        const next = new Set(prev);
        if (next.has(row.id)) next.delete(row.id);
        else {
          // 경고 아닌 줄은 하나만: 다른 경고 아닌 펼친 줄을 접는다
          if (!row.warn) for (const r of rows) if (!r.warn && r.id !== row.id) next.delete(r.id);
          next.add(row.id);
        }
        return next;
      });
      setLastOpened(row.id);
    },
    [rows],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      if (e.target instanceof HTMLButtonElement) return;
      if (tree?.isOpen) return;
      e.preventDefault();
      onNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onNext, tree?.isOpen]);

  // 넘치면 줄인다: 장부 칸 · 사람 칸이 안쪽 스크롤 없이 들어올 때까지 그 칸의 단계를 올린다 (그린 뒤 DOM에서, 깜빡임 없이)
  const boardRef = useRef<HTMLDivElement>(null);
  const refit = useCallback(() => {
    const board = boardRef.current;
    if (!board) return;
    for (const col of ['ledger', 'people'] as const) {
      const el = board.querySelector<HTMLElement>(`[data-board-fit=${col}]`);
      if (!el) continue;
      for (let l = 0; l <= FIT_MAX[col]; l++) {
        board.setAttribute(`data-${col}-fit`, String(l));
        if (el.scrollHeight <= el.clientHeight + 1) break;
      }
    }
  }, []);
  useLayoutEffect(refit, [refit, open]);
  useEffect(() => {
    const board = boardRef.current;
    let frame = 0;
    const ro =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(() => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(refit);
          });
    if (board) ro?.observe(board);
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    fonts?.addEventListener?.('loadingdone', refit);
    fonts?.ready.then(refit).catch(() => {});
    return () => {
      cancelAnimationFrame(frame);
      ro?.disconnect();
      fonts?.removeEventListener?.('loadingdone', refit);
    };
  }, [refit]);

  const stageName = (slot: 'early' | 'mid' | 'late') => {
    if (!season) return stepLabel(tr, state, slot);
    const i = slot === 'early' ? 0 : slot === 'mid' ? 1 : 2;
    return tr.t('ui.board.month', { num: calendarDate(def, state, first + i).number });
  };

  return (
    <div className={s.screen} data-screen="result">
      <LandMap state={state} season={landSeason} def={def} quiet dim />
      <TopBand def={def} state={state} mode="end" />

      <div ref={boardRef} className={s.boardWrap} data-ledger-fit="0" data-people-fit="0" data-board="" {...(wide ? { 'data-wide': '' } : {})}>
        <Panel className={s.board} label={boardTitle(tr, def, state)}>
          <header className={s.head}>
            <span className={s.rule} aria-hidden="true" />
            <div className={s.headText}>
              <h1 className={s.title}>{boardTitle(tr, def, state)}</h1>
              {(chronicle || tier) && (
                <p className={s.summary}>
                  {chronicle && <span className={s.summaryText}>{lineText(tr, chronicle)}</span>}
                  {tier && (
                    <span className={`${s.tier} ${s[`tier_${tier}`] ?? ''}`} data-tier={tier}>
                      {tr.t(`tier.${tier}`)}
                    </span>
                  )}
                </p>
              )}
            </div>
            <span className={s.rule} aria-hidden="true" />
          </header>

          <div className={s.cols}>
            {/* 있었던 일: 안쪽 스크롤이 생길 수 있는 곳 (계획 §7) */}
            <section className={`${s.col} ${s.colHappened}`} aria-label={tr.t(season ? 'ui.board.happened.season' : 'ui.board.happened.month')}>
              <Kicker>{tr.t(season ? 'ui.board.happened.season' : 'ui.board.happened.month')}</Kicker>
              <ol className={s.happened} data-happened="" tabIndex={0}>
                {openings.map((x, i) => (
                  <li key={`o-${i}`} className={s.recap} data-recap="opening">
                    <span className={s.recapLabel}>{tr.t(season ? 'ui.board.opening.season' : 'ui.board.opening.month')}</span>
                    <p className={s.recapText}>
                      {x.text}
                      {x.chose && <span className={s.chose}> {tr.t('ui.result.chose', { option: x.chose })}</span>}
                    </p>
                  </li>
                ))}
                {recaps.map((x) => (
                  <li key={x.slot} className={s.recap}>
                    <span className={s.recapLabel}>{stageName(x.slot)}</span>
                    <p className={s.recapText}>
                      {x.text}
                      {x.chose && <span className={s.chose}> {tr.t('ui.result.chose', { option: x.chose })}</span>}
                    </p>
                  </li>
                ))}
                {split.notes.map((l, i) => (
                  <li key={`n-${i}`} className={s.recap}>
                    <span className={s.recapLabel}>{tr.t(season ? 'ui.result.note.season' : 'ui.result.note')}</span>
                    <p className={s.recapText}>{lineText(tr, l)}</p>
                  </li>
                ))}
              </ol>
            </section>

            <section className={`${s.col} ${s.colLedger}`} aria-label={tr.t(season ? 'ui.board.ledger.season' : 'ui.board.ledger.month')} data-board-fit="ledger">
              <Kicker>{tr.t(season ? 'ui.board.ledger.season' : 'ui.board.ledger.month')}</Kicker>
              <ul className={s.ledger} data-ledger="" style={{ ['--ledger-name' as string]: ledgerNameWidth(rows) }}>
                {rows.map((r) => (
                  <LedgerRowView key={r.id} row={r} open={open.has(r.id)} keep={r.warn || r.id === lastOpened} onToggle={() => toggle(r)} />
                ))}
              </ul>
            </section>

            <section className={`${s.col} ${s.colPeople}`} aria-label={tr.t('ui.board.people')} data-board-fit="people">
              <Kicker>{tr.t('ui.board.people')}</Kicker>
              <ul className={s.people} data-people="">
                {people.length === 0 && split.seats.length === 0 && <li className={s.empty}>{tr.t('ui.result.people.none')}</li>}
                {people.map(({ alert: a, name }, i) => {
                  const p = state.people[a.personId];
                  const hurt = a.kind === 'injury' || a.kind === 'sick';
                  const pic = p ? personPortrait(def, state, p, hurt) : undefined;
                  const effect = hurt && tr.has(`ailment.${a.what}.effect`) ? tr.t(`ailment.${a.what}.effect`) : '';
                  const bad = a.kind !== 'healed' && a.kind !== 'returned';
                  return (
                    <li key={`${a.personId}-${i}`} className={`${s.person} ${a.kind === 'death' ? s.dead : ''}`} data-person-kind={a.kind} {...(i >= 1 ? { 'data-hide': hideLevels(i) } : {})}>
                      {pic && (
                        <Medal seat={pic.rim} size={30} hurt={hurt} label={name}>
                          <svg viewBox={PORTRAIT_MEDAL_VIEWBOX} preserveAspectRatio="xMidYMin slice" aria-hidden="true" focusable="false">
                            <Layer id={pic.id} uid={`${uid}-${i}`} />
                          </svg>
                        </Medal>
                      )}
                      <span className={`${s.personText} ${bad ? s.personBad : ''}`}>
                        {tr.t(`ui.result.person.${a.kind}`, { name, what: alertWhat(tr, a) })}
                        {effect && <span className={s.muted}> · {effect}</span>}
                      </span>
                    </li>
                  );
                })}
                {[1, 2, 3].map(
                  (level) =>
                    people.length > PEOPLE_FIT + 1 - level && (
                      <li key={`more-${level}`} className={s.more} data-more={level}>
                        {tr.t('ui.board.more', { n: people.length - (PEOPLE_FIT + 1 - level) })}
                      </li>
                    ),
                )}
                {split.seats.map((l, i) => (
                  <li key={`s-${i}`} className={s.seatLine}>
                    {lineText(tr, l)}
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <Footer def={def} state={state} goals={split.goals} bonds={split.bonds} tech={split.tech} onNext={onNext} />
        </Panel>
      </div>
    </div>
  );
}

/**
 * 장부 줄 이름 칸 폭: 이 턴의 가장 긴 이름(글자 수, 띄어쓰기 포함)만큼 · 3자 아래는 3자 · 7자에서 멈춤.
 * 넘으면 낱말 사이에서 둘째 줄로 (rowName keep-all). 줄마다 같은 폭이라 값 칸이 세로로 맞는다.
 * 예전 44px 고정은 "버드나무 껍질"(7자)이 값 위로 겹쳤다 (2026-12-08 후기 5)
 */
export const LEDGER_NAME = { min: 3, max: 7 } as const;
export function ledgerNameWidth(rows: readonly { name: string }[]): string {
  const n = Math.max(LEDGER_NAME.min, ...rows.map((r) => Array.from(r.name).length));
  return `calc(var(--fs-sm) * ${Math.min(n, LEDGER_NAME.max)})`;
}

/**
 * 관계 판정 줄 (S3-C-1-2): 자리가 있으면 다 보인다(높이 800 이상은 네 줄, 그 아래는 두 줄).
 * 그래도 넘치면 "펼치기" 단추(키보드로도)가 나오고, 누르면 줄 위에 전문 칸이 뜬다(Esc · 다시 누르면 닫힘). 글자는 줄이지 않는다.
 */
function BondLine({ text }: { text: string }) {
  const tr = useT();
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);
  const [over, setOver] = useState(false);
  const [open, setOpen] = useState(devBondOpen);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setOver(el.scrollHeight > el.clientHeight + 1);
    check();
    const ro = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(check);
    ro?.observe(el);
    document.fonts?.ready.then(check).catch(() => {});
    return () => ro?.disconnect();
  }, [text]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);
  const act = tr.t(open ? 'ui.progress.fold.close' : 'ui.progress.fold.open');
  return (
    <div className={s.bond} data-bond="" {...(open ? { 'data-bond-open': '' } : {})}>
      <span className={s.footKicker}>{tr.t('ui.board.bond')}</span>
      <span ref={ref} className={s.bondText} {...(over ? { 'data-folded': '' } : {})}>
        {text}
      </span>
      {over && (
        <button type="button" className={s.bondMore} aria-expanded={open} aria-controls={id} aria-label={tr.t('ui.board.bond.more', { act })} onClick={() => setOpen((x) => !x)} data-bond-more="">
          <span className={s.mark} aria-hidden="true" />
          {act}
        </button>
      )}
      {open && (
        <div id={id} className={s.bondPop} role="region" aria-label={tr.t('ui.board.bond')} data-bond-pop="">
          {text}
        </div>
      )}
    </div>
  );
}

/** 장부 한 줄: 머리(아이콘 · 이름 · 남은 값 크게 · 작은 값 · 변화량) 단추 + 펼친 열 */
function LedgerRowView({ row: r, open, keep, onToggle }: { row: LedgerRow; open: boolean; keep: boolean; onToggle: () => void }) {
  const tr = useT();
  const id = `ledger-${r.id}`;
  const tone = (d: number) => (Math.round(d) > 0 ? s.up : Math.round(d) < 0 ? s.down : s.zero);
  // 펼침 표시: 마름모 + 진행 화면 접힌 줄과 같은 글자 ("펼치기" · "접기"). 화면 읽기에는 줄 이름 · 남은 값 · 펼치기
  const act = tr.t(open ? 'ui.progress.fold.close' : 'ui.progress.fold.open');
  const value = r.parts ? r.parts.map((p) => `${p.name} ${p.deltaText}`).join(' · ') : [r.value, r.small, r.deltaText].filter(Boolean).join(' ');
  return (
    <li className={`${s.row} ${r.warn ? s.rowWarn : ''} ${open ? s.rowOpen : ''}`} data-row={r.id} data-open={open ? '1' : '0'} {...(keep ? { 'data-keep': '' } : {})} {...(r.warn ? { 'data-warn': '' } : {})}>
      <button type="button" className={s.rowHead} aria-expanded={open} aria-controls={id} aria-label={tr.t('ui.board.row.aria', { name: r.name, value, act })} onClick={onToggle}>
        <FaceIcon name={r.icon} size={18} className={s.rowIcon} />
        <span className={s.rowName} data-cell="name">{r.name}</span>
        {r.parts ? (
          <span className={s.rowParts} data-cell="parts">
            {r.parts.map((p, i) => (
              <span key={p.name}>
                {i > 0 && ' · '}
                {p.name} <span className={tone(p.delta)}>{p.deltaText}</span>
              </span>
            ))}
          </span>
        ) : (
          <>
            <span className={s.rowValue} data-cell="value">
              {r.value}
              {r.small && <span className={s.rowSmall}>{r.small}</span>}
            </span>
            <span className={`${s.rowDelta} ${tone(r.delta)}`} data-delta="" data-cell="delta">
              {r.deltaText}
            </span>
          </>
        )}
        <span className={s.fold} aria-hidden="true" data-cell="fold">
          <span className={s.mark} />
          <span className={s.foldText}>{act}</span>
        </span>
      </button>
      {open && (
        <div id={id} className={s.detail} data-detail="">
          {r.totals && (
            <table className={s.totals}>
              <thead>
                <tr>
                  <th scope="col">{tr.t('ui.board.col.start')}</th>
                  <th scope="col">{tr.t('ui.board.col.gain')}</th>
                  <th scope="col">{tr.t('ui.board.col.spend')}</th>
                  <th scope="col">{tr.t('ui.board.col.end')}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{r.totals.start}</td>
                  <td className={s.up}>{r.totals.gain}</td>
                  <td className={s.down}>{r.totals.spend}</td>
                  <td className={s.endCell}>{r.totals.end}</td>
                </tr>
              </tbody>
            </table>
          )}
          {r.items && (
            <table className={`${s.totals} ${s.items}`}>
              <thead>
                <tr>
                  <th scope="col">{tr.t('ui.board.col.item')}</th>
                  <th scope="col">{tr.t('ui.board.col.start')}</th>
                  <th scope="col">{tr.t('ui.board.col.gain')}</th>
                  <th scope="col">{tr.t('ui.board.col.spend')}</th>
                  <th scope="col">{tr.t('ui.board.col.end')}</th>
                </tr>
              </thead>
              <tbody>
                {r.items.map((it) => (
                  <tr key={it.id}>
                    <th scope="row">{it.name}</th>
                    <td>{it.start}</td>
                    <td className={s.up}>{it.gain}</td>
                    <td className={s.down}>{it.spend}</td>
                    <td className={s.endCell}>{it.end}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {r.gains && r.gains.lines.length > 0 && <Group title={tr.t('ui.board.col.gain')} group={r.gains} />}
          {r.spends && r.spends.lines.length > 0 && <Group title={tr.t('ui.board.col.spend')} group={r.spends} />}
          {r.notes?.map((n) => (
            <p key={n} className={s.note}>
              {n}
            </p>
          ))}
        </div>
      )}
    </li>
  );
}

/** 펼친 줄의 얻음 · 씀 묶음: 넉넉할 때 줄 넷 + 그 밖, 줄일 때(장부 줄임 2) 줄 둘 + 그 밖 — 둘 다 그려 두고 CSS로 고른다 */
function Group({ title, group }: { title: string; group: DetailGroup }) {
  const list = (lines: DetailGroup['lines'], cls?: string) => (
    <ul className={`${s.lines} ${cls ?? ''}`}>
      {lines.map((x, i) => (
        <li key={`${x.label}-${i}`}>
          <span className={s.lineLabel}>{x.label}</span>
          <span className={x.delta > 0 ? s.up : s.down}>{x.text}</span>
        </li>
      ))}
    </ul>
  );
  const same = group.compact.length === group.lines.length;
  return (
    <div className={s.group}>
      <span className={s.groupTitle}>{title}</span>
      {list(group.lines, same ? '' : s.full)}
      {!same && list(group.compact, s.compact)}
    </div>
  );
}

/** 아래 띠: 연구 링 + 나무 한 줄 · 선물 출처 | 세 길 점 · 새로 켜진 점 | 관계 판정 | 큰 버튼 */
function Footer({ def, state, goals, bonds, tech, onNext }: { def: ChapterDefinition; state: GameState; goals: readonly Line[]; bonds: readonly Line[]; tech: readonly Line[]; onNext: () => void }) {
  const tr = useT();
  const tree = useTree();
  const view = techView(def, state);
  const summary = techSummary(tr, tech);
  const target = view.research.target;
  const focusId = summary?.focus ?? (target && target !== 'rest' ? target : undefined);
  const cell = focusId ? view.cells.find((c) => c.id === focusId) : undefined;
  const pct = cell ? cellPct(cell) : 0;
  const researchText = summary?.text ?? (cell ? tr.t('ui.result.tree.workPct', { cell: cellName(tr, cell.id), pct }) : tr.t(target === 'rest' ? 'ui.cmd.research.rest' : 'ui.cmd.research.none'));
  const next = summary?.done && target === undefined ? tr.t(`ui.result.tree.next.${state.work.turn.kind}`) : undefined;
  const gifts = turnGiftLines(tr, def, state);
  // 이 턴 새로 켜진 점: 과제 id → 점 번호
  const lit = new Map<string, number>();
  for (const l of goals) {
    const g = l.params?.['goal'];
    const n = l.params?.['n'];
    if (typeof g === 'object' && 'key' in g && typeof n === 'number') lit.set(g.key.slice('goal.'.length), n);
  }
  const bondFill = devBondFill();
  const bondText = [...bonds.map((l) => lineText(tr, l)), ...(bondFill ? [fillText(bondFill)] : [])].join(' ');
  return (
    <footer className={s.foot}>
      <button type="button" className={s.research} onClick={() => tree?.open(focusId)} title={tr.t('ui.board.research.open')} data-board-research="">
        <Ring pct={pct} size={44} label={tr.t('ui.cmd.research.pct', { pct })}>
          <FaceIcon name="research" size={18} />
        </Ring>
        <span className={s.researchText}>
          <span className={s.footKicker}>{tr.t('ui.board.research')}</span>
          <span className={s.researchLine}>{researchText}</span>
          {next && <span className={s.footSub}>{next}</span>}
          {gifts.map((g) => (
            <span key={g} className={s.footSub} data-gift="">
              {g}
            </span>
          ))}
        </span>
      </button>
      <ul className={s.goals}>
        {goalView(def, state).map((g) => {
          const n = lit.get(g.id);
          return (
            <li key={g.id} className={s.goal} data-goal={g.id}>
              <span className={s.goalName}>{tr.t(`goal.${g.id}`)}</span>
              <PointDots on={g.points} label={tr.t('ui.goal.points', { n: g.points })} />
              {n !== undefined && <span className={s.goalNew}>{tr.t('ui.board.goal.new', { point: tr.t(`goal.${g.id}.short.${n}`) })}</span>}
            </li>
          );
        })}
      </ul>
      {bondText ? (
        <BondLine text={bondText} />
      ) : (
        <span className={s.bond} />
      )}
      <div className={s.go} data-board-next="">
        <BigButton {...nextTurnText(tr, def, state)} onClick={onNext} autoFocus />
      </div>
    </footer>
  );
}
