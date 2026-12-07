// 발전 나무 탭 (B안, S3-B-g-1). 예전 겹쳐 뜨는 나무 판(TechTree)을 대신한다. docs/plan/s3-ui-b.md §2 · §2.2 · §7.
// 상단 띠의 탭 "발전 나무"(또는 T)로 연다. 바탕 땅은 다른 탭 판 아래처럼 어둡게 물러난다(LandMap dim).
// 왼쪽 판: 갈래가 가로 줄, 칸 1~4가 왼쪽에서 오른쪽, 칸은 마름모. 오른쪽: 칸 자세히 + 연구 목표와 길.
// 살린 것(§2.2): 상태 넷(잠김 · 열림 · 진행 중 · 켜짐) · 갈래 끝 · 부족 몫 / 선물 막대(선물은 출처 한 줄) · 잠김 까닭 ·
//   준비 중 칸 · 쌍둥이 칸은 하나만(엔진 techView) · "연구 목표로" · 연구 목표와 길(화살표 없이 말로) ·
//   1년차 달 눈금 / 계절 턴 계절 눈금 · 방향키 · Esc · T · 칸 조언 한마디 자리(tech.<id>.say가 있으면).
// 키보드: 탭이 열려 있는 동안은 이 판이 먼저 받는다(아래 화면의 1~4 · Enter · Backspace를 막는다). 방향키 칸 옮기기, T · Esc 닫기.
// 페이지 스크롤 없음. 넘치면 글자가 아니라 정보를 줄인다(data-tree-fit, 칸 자세히 data-detail-fit).

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { monthDef, researchClosed, researchPath, techView, type CellView, type ChapterDefinition, type Command, type GameState, type TechView } from '../../engine';
import { TECH_ICONS } from '../../assets/techIcons';
import { useT } from '../i18n';
import { LandMap } from '../b/LandMap';
import { TopBand, type BandMode } from '../b/TopBand';
import { Diamond, Kicker, Panel, type DiamondState } from '../b/parts';
import {
  branchName,
  cellGiftSource,
  cellName,
  cellPct,
  costText,
  crewLine,
  crewWho,
  doneAtText,
  extraText,
  giftText,
  lockText,
  logText,
  openKind,
  openName,
  shortageText,
  workDur,
} from '../techText';
import { personText } from '../format';
import t from './techBoard.module.css';

const cx = (...xs: (string | false | undefined)[]) => xs.filter(Boolean).join(' ');

/** 줄임 단계 끝 (판 · 칸 자세히) */
const FIT_MAX = { tree: 2, detail: 3 } as const;

interface Props {
  def: ChapterDefinition;
  state: GameState;
  /** 처음 볼 칸 (명령판 연구 칸 · 정산판 연구 줄에서 열 때) */
  focus?: string;
  /** 띠의 기준: 아래 화면과 같게 (상황 = 지금 값, 진행 = 턴 초, 정산판 = 턴 끝) */
  barMode: BandMode;
  /** 상황 화면에서 열었으면 사람들 · 기록 탭도 띠에 (누르면 나무를 닫고 그 탭으로) */
  tab?: { active: string; onPick: (id: string) => void };
  onClose: () => void;
  /** 연구 목표를 바꾸는 명령. 없으면 보기만 한다 (결말 뒤) */
  send?: (c: Command) => void;
}

/** 칸 그림 (선 그림, 칸 id로 찾음) */
export function CellIcon({ id, size = 26 }: { id: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className={t.icon}>
      <path d={TECH_ICONS[id] ?? TECH_ICONS['none']} />
    </svg>
  );
}

/** 진척 막대: 부족 몫(초록) · 선물(빗금) · 켜짐(황토), 눈금 = 연구 무리가 한 턴에 하는 일 (1년차 한 달 · 계절 턴 한 계절) */
export function Prog({ v, step, thick = false }: { v: CellView; step: number; thick?: boolean }) {
  const parts = v.status === 'done' ? [{ k: t.done, x: v.work }] : [{ k: t.worked, x: v.worked }, { k: t.gift, x: v.gifted }];
  const n = Math.max(1, Math.min(24, Math.round(v.work / Math.max(step, 1e-9))));
  return (
    <span className={cx(t.prog, thick && t.progThick)} aria-hidden="true">
      {parts
        .filter((p) => p.x > 1e-9)
        .map((p, i) => (
          <span key={i} className={p.k} style={{ width: `${Math.min(100, (100 * p.x) / v.work)}%` }} />
        ))}
      {Array.from({ length: n - 1 }, (_, i) => (
        <span key={`t${i}`} className={t.tick} style={{ left: `${(100 * (i + 1)) / n}%` }} />
      ))}
    </span>
  );
}

const diamondState = (v: CellView): DiamondState => (v.status === 'done' ? 'done' : v.target ? 'target' : v.status === 'locked' ? 'locked' : 'open');

export function TechBoard({ def, state, focus, barMode, tab, onClose, send }: Props) {
  const tr = useT();
  const view = useMemo(() => techView(def, state, (id) => tr.has(`tech.${id}.need`)), [def, state, tr]);
  const kind = view.turnKind;
  const lanes = useMemo(() => view.branches.map((b) => view.cells.filter((c) => c.branch === b)), [view]);
  const [sel, setSel] = useState(() => {
    const target = view.research.target !== 'rest' ? view.research.target : undefined;
    const pick = (focus && view.cells.some((c) => c.id === focus) ? focus : undefined) ?? target ?? view.cells.find((c) => c.inPlan)?.id ?? view.cells.find((c) => c.status === 'active' || c.status === 'open')?.id;
    return pick ?? view.cells[0]?.id ?? '';
  });
  const refs = useRef(new Map<string, HTMLButtonElement>());

  // 고른 칸에 초점 (처음 열 때 · 방향키)
  useEffect(() => {
    refs.current.get(sel)?.focus();
  }, [sel]);

  // 키보드: 탭이 열려 있는 동안 먼저 받는다
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key;
      if (k === 'Escape' || k === 't' || k === 'T' || k === 'ㅅ') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
        return;
      }
      const dir = ({ ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] } as Record<string, [number, number]>)[k];
      if (dir) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const r = Math.max(0, lanes.findIndex((l) => l.some((c) => c.id === sel)));
        const c = Math.max(0, lanes[r]!.findIndex((x) => x.id === sel));
        const lane = lanes[Math.max(0, Math.min(lanes.length - 1, r + dir[0]))]!;
        const next = lane[Math.max(0, Math.min(lane.length - 1, c + dir[1]))];
        if (next) setSel(next.id);
        return;
      }
      // 아래 화면의 단축키를 막는다 (전파만 막으므로 초점 단추의 Enter · Space는 그대로 된다)
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [lanes, sel, onClose]);

  // 넘치면 줄인다 (그린 뒤 DOM에서): 판 = 칸 아래 줄을 덜 보임, 칸 자세히 = 기록 · 덧말 · 표 줄을 덜 보임
  const rootRef = useRef<HTMLDivElement>(null);
  const refit = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    for (const part of ['tree', 'detail'] as const) {
      const el = root.querySelector<HTMLElement>(`[data-tree-part=${part}]`);
      if (!el) continue;
      for (let l = 0; l <= FIT_MAX[part]; l++) {
        root.setAttribute(`data-${part}-fit`, String(l));
        if (el.scrollHeight <= el.clientHeight + 1) break;
      }
    }
  }, []);
  useLayoutEffect(refit, [refit, sel, state]);
  useEffect(() => {
    let frame = 0;
    const on = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(refit);
    };
    window.addEventListener('resize', on);
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    fonts?.addEventListener?.('loadingdone', refit);
    fonts?.ready.then(refit).catch(() => {});
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', on);
      fonts?.removeEventListener?.('loadingdone', refit);
    };
  }, [refit]);

  const selected = view.cells.find((c) => c.id === sel) ?? view.cells[0]!;
  const season = monthDef(def, state).season;

  return (
    <div ref={rootRef} className={t.screen} data-screen="tree" data-tree-fit="0" data-detail-fit="0">
      <LandMap state={state} season={season} dim quiet bare />
      <TopBand def={def} state={state} mode={barMode} treeOn {...(tab ? { tab } : {})} />
      <div className={t.body} role="tabpanel" aria-label={tr.t('ui.tree.title')} data-tabpanel="tree">
        <Panel className={t.board} data-tree-part="tree">
          <div className={t.head}>
            <h2 className={t.title}>{tr.t('ui.tree.title')}</h2>
            <span className={t.sum}>{tr.t('ui.tree.sum', { done: view.done, total: view.total })}</span>
            <ul className={t.legend} aria-label={tr.t('ui.tree.legend')}>
              <li>
                <i className={cx(t.sw, t.worked)} aria-hidden="true" />
                {tr.t('ui.tree.legend.worked')}
              </li>
              <li>
                <i className={cx(t.sw, t.gift)} aria-hidden="true" />
                {tr.t('ui.tree.legend.gift')}
              </li>
              <li>
                <i className={cx(t.sw, t.done)} aria-hidden="true" />
                {tr.t('ui.tree.legend.done')}
              </li>
              <li>
                <i className={cx(t.sw, t.swTick)} aria-hidden="true" />
                {tr.t(`ui.tree.legend.tick.${kind}`)}
              </li>
            </ul>
          </div>
          <div className={t.lanes}>
            {lanes.map((lane, i) => {
              const b = view.branches[i]!;
              return (
                <div key={b} className={t.lane} style={{ ['--bc' as string]: `var(--br-${b}, var(--bronze))` }} role="group" aria-label={branchName(tr, b)}>
                  <div className={t.laneHead}>
                    <b className={t.laneName}>{branchName(tr, b)}</b>
                    <span className={t.laneDone}>{tr.t('ui.tree.laneDone', { n: lane.filter((c) => c.status === 'done').length, m: lane.length })}</span>
                  </div>
                  <div className={t.cells}>
                    {lane.map((v, j) => (
                      <Cell
                        key={v.id}
                        def={def}
                        state={state}
                        v={v}
                        view={view}
                        prevDone={j > 0 && lane[j - 1]!.status === 'done'}
                        first={j === 0}
                        selected={v.id === sel}
                        onSelect={() => setSel(v.id)}
                        refFn={(el) => {
                          if (el) refs.current.set(v.id, el);
                          else refs.current.delete(v.id);
                        }}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <div className={t.foot}>
            <span className={t.footText}>{tr.t(`ui.tree.foot.${kind}`)}</span>
            <span className={t.keys}>{tr.t('ui.tree.keys')}</span>
          </div>
        </Panel>

        <Panel as="aside" className={t.side} label={tr.t('ui.tree.side')}>
          <Detail def={def} state={state} v={selected} view={view} send={send} />
          <Research def={def} state={state} view={view} send={send} />
        </Panel>
      </div>
    </div>
  );
}

interface CellProps {
  def: ChapterDefinition;
  state: GameState;
  v: CellView;
  view: TechView;
  prevDone: boolean;
  first: boolean;
  selected: boolean;
  onSelect: () => void;
  refFn: (el: HTMLButtonElement | null) => void;
}

/** 나무의 칸 하나: 마름모 · 이름 · 상태 줄 · 막대 · 여는 것 한 줄 */
function Cell({ def, state, v, view, prevDone, first, selected, onSelect, refFn }: CellProps) {
  const tr = useT();
  const name = cellName(tr, v.id);
  const status = tr.t(`ui.tree.status.${v.status}`);
  // 상태 줄 뒤쪽: 켜짐 = 켜진 때, 목표 = "연구 목표", 길 = "목표로 가는 길", 열림 · 진행 중 = 걸리는 때와 맡을 사람
  const tail =
    v.status === 'done'
      ? v.doneMonth !== undefined
        ? doneAtText(tr, def, state, v.doneMonth)
        : ''
      : v.target
        ? tr.t('ui.tree.cont')
        : v.onPath
          ? tr.t('ui.tree.onPath')
          : v.status !== 'locked'
            ? crewLine(tr, state, v, view.turnKind, view.rate)
            : v.planned
              ? tr.t('ui.tree.lock.planned')
              : '';
  const open0 = v.opens[0];
  const showBar = v.status !== 'locked' || v.progress > 1e-9;
  const line = !first ? (v.status === 'done' ? t.lineDone : prevDone ? t.lineOpen : t.lineOff) : undefined;
  const aria = [name, status, tail, v.isEnd ? tr.t('ui.tree.endMark') : '', v.status === 'locked' && v.lock ? lockText(tr, v.lock) : ''].filter(Boolean).join(' · ');
  return (
    <button
      type="button"
      ref={refFn}
      className={cx(t.cell, t[`s_${v.status}`], selected && t.on, v.isEnd && t.end, v.onPath && t.path, line)}
      aria-pressed={selected}
      aria-label={aria}
      onClick={onSelect}
      data-cell={v.id}
      data-status={v.status}
    >
      <span className={t.dia}>
        {v.isEnd && <span className={t.endMark}>{tr.t('ui.tree.endMark')}</span>}
        <Diamond state={diamondState(v)} size={v.isEnd ? 60 : 52}>
          <CellIcon id={v.id} size={v.isEnd ? 26 : 24} />
        </Diamond>
      </span>
      <span className={t.cellName}>{name}</span>
      <span className={t.cellLine}>
        <span className={t[`st_${v.target ? 'target' : v.status}`]}>{v.target ? tr.t('ui.tree.cont') : status}</span>
        {tail && !v.target && <span className={t.cellTail}> · {tail}</span>}
      </span>
      {showBar && (
        <span className={t.cellBar}>
          <Prog v={v} step={view.rate} />
        </span>
      )}
      {open0 && (
        <span className={cx(t.cellLine, t.cellOpens)} data-cell-opens="">
          {tr.t('ui.tree.opensShort', { name: openName(tr, open0) })}
          {v.opens.length > 1 && <span className={t.more}> {tr.t('ui.tree.opensMore', { n: v.opens.length - 1 })}</span>}
        </span>
      )}
    </button>
  );
}

/** 칸 자세히: 이름 · 상태 · 막대와 몫 · 표(다 되기까지 · 한 턴에 · 처음 손댈 때 · 켜지면) · 잠김 까닭 · 조언 한마디 자리 · 기록 · 연구 목표로 */
function Detail({ def, state, v, view, send }: { def: ChapterDefinition; state: GameState; v: CellView; view: TechView; send?: (c: Command) => void }) {
  const tr = useT();
  const kind = view.turnKind;
  const extra = extraText(tr, v.id);
  const who = crewWho(tr, state, v);
  const pct = cellPct(v);
  const left = v.status === 'done' ? tr.t('ui.tree.d.leftDone') : v.planned ? tr.t('ui.tree.lock.planned') : tr.t('ui.tree.d.leftDur', { dur: workDur(tr, Math.max(0, v.work - v.progress), view.rate, kind) });
  const short = v.status !== 'done' ? shortageText(tr, v) : '';
  const source = cellGiftSource(tr, state, v) ?? (v.status !== 'done' ? giftText(tr, state, v) : undefined);
  const say = tr.has(`tech.${v.id}.say`) ? tr.t(`tech.${v.id}.say`) : undefined;
  const sayPerson = say ? (state.people[v.crew?.person ?? ''] ?? state.people[v.crew?.fallback ?? '']) : undefined;
  const sayWho = sayPerson ? personText(tr, state, sayPerson) : undefined;
  const log = v.log.slice(-3);
  const closed = researchClosed(def, state);
  const canSet = !!send && !v.planned && v.status !== 'done' && !v.target;
  const path = canSet ? researchPath(def, state, v.id) : [];
  const first = path[0] && path[0] !== v.id ? path[0] : undefined;
  return (
    <section className={t.detail} aria-live="polite" data-tree-part="detail" data-detail={v.id}>
      <Kicker>{tr.t('ui.tree.detail', { branch: branchName(tr, v.branch), n: v.order })}</Kicker>
      <h3 className={t.dName}>{cellName(tr, v.id)}</h3>
      <p className={t.dState}>
        <span className={t[`st_${v.status}`]}>{tr.t(`ui.tree.status.${v.status}`)}</span>
        {v.isEnd && <span> · {tr.t('ui.tree.endMark')}</span>}
        {v.target ? <span className={t.st_target}> · {tr.t('ui.tree.cont')}</span> : v.onPath ? <span> · {tr.t('ui.tree.onPath')}</span> : null}
        {v.inPlan && <span> · {tr.t(`ui.tree.d.inPlan.${kind}`)}</span>}
      </p>
      {(v.status !== 'locked' || v.progress > 1e-9) && (
        <div className={t.dBar}>
          <Prog v={v} step={view.rate} thick />
          <span className={t.dPct}>{v.status === 'done' && v.doneMonth !== undefined ? doneAtText(tr, def, state, v.doneMonth) : `${pct}%`}</span>
        </div>
      )}
      {source && (
        <p className={t.dGift} data-tree-gift="">
          {source}
        </p>
      )}
      <dl className={t.dl}>
        <dt>{tr.t('ui.tree.d.left')}</dt>
        <dd>{left}</dd>
        {!v.planned && v.status !== 'done' && (
          <>
            <dt className={t.fit3}>{tr.t(`ui.tree.d.per.${kind}`)}</dt>
            <dd className={t.fit3}>{[v.crew ? tr.t('ui.plan.crewN', { n: v.crew.n }) : '', who].filter(Boolean).join(' · ')}</dd>
            <dt className={t.fit3}>{tr.t('ui.tree.d.cost')}</dt>
            <dd className={t.fit3}>
              {costText(tr, v)}
              {short && <span className={t.warn}> · {short}</span>}
            </dd>
          </>
        )}
        <dt>{tr.t('ui.tree.d.opens')}</dt>
        <dd>
          <ul className={t.opens}>
            {v.opens.map((o, i) => (
              <li key={i}>
                <span className={t.kind}>{openKind(tr, o)} · </span>
                {openName(tr, o)}
              </li>
            ))}
            {extra && (
              <li>
                <span className={t.kind}>{tr.t('ui.tree.kind.extra')} · </span>
                {extra}
              </li>
            )}
          </ul>
        </dd>
      </dl>
      {v.status === 'locked' && v.lock && (
        <p className={t.dLock} data-tree-lock="">
          {lockText(tr, v.lock)}
        </p>
      )}
      {/* 칸 조언 한마디 자리 (tech.<id>.say, 지금은 없음 — S4b 콘텐츠) */}
      {say && (
        <p className={t.dSay} data-cell-say="">
          {sayWho && <b>{sayWho}</b>} “{say}”
        </p>
      )}
      {log.length > 0 && (
        <ul className={t.log}>
          {log.map((l, i) => (
            <li key={i} className={i < log.length - 1 ? t.logOld : undefined}>
              {logText(tr, def, state, l, v.work)}
            </li>
          ))}
        </ul>
      )}
      {v.gifted > 1e-9 && !v.target && v.status !== 'done' && <p className={t.dNote}>{tr.t('ui.tree.d.note')}</p>}
      {canSet && (
        <div className={t.setRow}>
          <button type="button" className={t.setBtn} disabled={closed} onClick={() => send!({ type: 'setResearch', target: v.id })} data-set-target={v.id}>
            {tr.t('ui.tree.setTarget')}
          </button>
          {(closed || first) && (
            <span className={t.setNote} data-target-row={v.id}>
              {closed ? tr.t('ui.tree.setTarget.closed') : tr.t('ui.tree.setTarget.path', { cell: cellName(tr, first!) })}
            </span>
          )}
        </div>
      )}
    </section>
  );
}

/** 연구 목표와 길 (판 오른쪽 아래): 목표 · 진척, 길(말로), 지금 무리로 걸리는 때, 쉰다 */
function Research({ def, state, view, send }: { def: ChapterDefinition; state: GameState; view: TechView; send?: (c: Command) => void }) {
  const tr = useT();
  const r = view.research;
  const closed = researchClosed(def, state);
  const kind = view.turnKind;
  const target = r.target && r.target !== 'rest' ? view.cells.find((c) => c.id === r.target) : undefined;
  const left = r.path.reduce((a, id) => {
    const c = view.cells.find((x) => x.id === id);
    return a + (c ? Math.max(0, c.work - c.progress) : 0);
  }, 0);
  const n = def.balance.research.crew[kind];
  const head = closed ? tr.t('ui.plan.research.closed') : r.target === 'rest' ? tr.t('ui.tree.rp.rest') : target ? cellName(tr, target.id) : tr.t('ui.tree.rp.none');
  return (
    <section className={t.research} data-tree-research="">
      <div className={t.rTop}>
        <Kicker>{tr.t('ui.tree.rp')}</Kicker>
        {send && !closed && r.target !== 'rest' && (
          <button type="button" className={t.restBtn} onClick={() => send({ type: 'setResearch', target: 'rest' })} data-set-target="rest">
            {tr.t('ui.tree.rp.restBtn')}
          </button>
        )}
      </div>
      <p className={target ? t.rName : t.rNone}>
        {head}
        {target && <span className={t.rPct}> {cellPct(target)}%</span>}
      </p>
      {target && r.path.length > 1 && (
        <p className={t.rLine} data-tree-path="">
          {tr.t('ui.tree.rp.path', { path: r.path.map((id) => cellName(tr, id)).join(', ') })}
        </p>
      )}
      {target && <p className={t.rLine}>{tr.t('ui.tree.rp.dur', { n, dur: workDur(tr, left, view.rate, kind) })}</p>}
    </section>
  );
}
