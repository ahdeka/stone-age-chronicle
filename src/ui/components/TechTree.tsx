// 발전 나무 판 (R2-b-2, 시안 docs/design/r2/tree.html). 지금 화면 위에 겹쳐 뜬다.
// 갈래 셋이 가로 줄, 칸 1~4가 왼쪽에서 오른쪽. 옆줄 위 "칸 자세히", 아래 "신석기".
// 칸 상태 넷(잠김 / 열림 / 진행 중 / 켜짐), 갈래 끝 두 겹 테두리, 진척 막대(부족 몫 초록 · 선물 빗금 · 켜짐 황토 · 눈금).
// 키보드: T·Esc 닫기, 방향키 칸 옮기기. 판이 열려 있는 동안 아래 화면(전략 팝업)의 키는 막는다.
// 숨은 칸은 여기서 고를 수 없다 (보기만 한다).

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { researchClosed, researchPath, techView, type CellView, type ChapterDefinition, type Command, type GameState, type TechView } from '../../engine';
import { TECH_ICONS } from '../../assets/techIcons';
import { useT } from '../i18n';
import {
  branchName,
  cellName,
  cellPct,
  costText,
  crewLine,
  crewWho,
  doneAtText,
  workDur,
  extraText,
  giftText,
  lockText,
  logText,
  openKind,
  openName,
} from '../techText';
import { StatusBar, type StatusMode } from './StatusBar';
import t from './tree.module.css';
import u from '../ui.module.css';

export function CellIcon({ id, size = 26, dim = false }: { id: string; size?: number; dim?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path className={dim ? t.lnDim : t.ln} d={TECH_ICONS[id] ?? TECH_ICONS['none']} />
    </svg>
  );
}

/** 진척 막대: 칸의 철 수, 조각(부족 몫 w · 선물 g · 켜짐 d · 이번 턴에 저절로 찰 몫 next), 눈금 간격(철) */
export function Prog({ total, parts, step, height }: { total: number; parts: { k: 'w' | 'g' | 'd' | 'next'; v: number }[]; step: number; height?: number }) {
  const n = Math.max(1, Math.round(total / step));
  return (
    <span className={t.prog} style={height ? { height } : undefined} aria-hidden="true">
      {parts
        .filter((p) => p.v > 1e-9)
        .map((p, i) => (
          <span key={i} className={t[p.k]} style={{ width: `${Math.min(100, (100 * p.v) / total)}%` }} />
        ))}
      {Array.from({ length: n - 1 }, (_, i) => (
        <span key={`t${i}`} className={t.tick} style={{ left: `calc(${(100 * (i + 1)) / n}% - 1px)` }} />
      ))}
    </span>
  );
}

export function cellParts(v: CellView): { k: 'w' | 'g' | 'd'; v: number }[] {
  return v.status === 'done' ? [{ k: 'd', v: v.work }] : [{ k: 'w', v: v.worked }, { k: 'g', v: v.gifted }];
}

function StatusTag({ v }: { v: CellView }) {
  const tr = useT();
  const cls = { locked: t.tagLock, open: t.tagOpen, active: t.tagAct, done: t.tagDone }[v.status];
  return (
    <span className={`${t.tag} ${cls}`}>
      {v.status === 'locked' && <CellIcon id="lock" size={13} dim />}
      {tr.t(`ui.tree.status.${v.status}`)}
    </span>
  );
}

interface Props {
  def: ChapterDefinition;
  state: GameState;
  /** 처음 볼 칸 */
  focus?: string;
  /** 전략 팝업에서 왔다 ("← 전략으로 돌아가기") */
  fromPlan: boolean;
  /** 판 위의 지표 바: 아래 화면과 같은 기준 (월초 상황은 지금 값, 진행 중은 월초 기준) */
  barMode: StatusMode;
  onClose: () => void;
  /** 연구 목표를 바꾸는 명령 (S1-c "연구 목표로"). 없으면 보기만 한다 */
  send?: (c: Command) => void;
}

export function TechTree({ def, state, focus, fromPlan, barMode, onClose, send }: Props) {
  const tr = useT();
  const view = useMemo(() => techView(def, state, (id) => tr.has(`tech.${id}.need`)), [def, state, tr]);
  const kind = view.turnKind;
  // 눈금 = 기본 연구 무리로 한 턴에 쌓이는 일
  const step = view.rate;
  const lanes = view.branches.map((b) => view.cells.filter((c) => c.branch === b));
  const initial = useMemo(() => {
    const target = view.research.target !== 'rest' ? view.research.target : undefined;
    const pick = focus ?? target ?? view.cells.find((c) => c.inPlan)?.id ?? view.cells.find((c) => c.status === 'active' || c.status === 'open')?.id ?? view.cells[0]?.id;
    return pick ?? '';
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [sel, setSel] = useState(initial);
  const refs = useRef(new Map<string, HTMLButtonElement>());

  // 처음 열 때 보는 칸에 초점
  useEffect(() => {
    refs.current.get(sel)?.focus();
  }, [sel]);

  // 키보드: 판이 열려 있는 동안은 판이 먼저 받는다 (아래 팝업의 1~4·Enter·Backspace·Esc를 막는다)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'Tab') return;
      const k = e.key;
      if (k === 'Escape' || k === 't' || k === 'T' || k === 'ㅅ') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
        return;
      }
      const dir = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[k] as [number, number] | undefined;
      if (dir) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const r = lanes.findIndex((l) => l.some((c) => c.id === sel));
        const c = r >= 0 ? lanes[r]!.findIndex((x) => x.id === sel) : 0;
        const nr = Math.max(0, Math.min(lanes.length - 1, r + dir[0]));
        const lane = lanes[nr]!;
        const nc = Math.max(0, Math.min(lane.length - 1, c + dir[1]));
        if (lane[nc]) setSel(lane[nc]!.id);
        return;
      }
      // 판 밖(아래 화면)의 단축키를 막는다. 전파만 막으므로 초점 단추의 Enter·Space(칸 고르기)는 그대로 된다
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [lanes, sel, onClose]);

  const selected = view.cells.find((c) => c.id === sel) ?? view.cells[0]!;

  return (
    <div className={t.overlay} role="dialog" aria-modal="true" aria-label={tr.t('ui.tree.title')} data-fit="tree">
      <StatusBar def={def} state={state} mode={barMode} compact treeOn />
      <div className={t.head}>
        <h2 className={`${t.h2} ${u.serif}`}>{tr.t('ui.tree.title')}</h2>
        <span className={t.sum}>
          {tr.t('ui.tree.sum.cells')} <b>{view.done}</b> / {view.total}
        </span>
        <div className={t.legend} aria-hidden="true">
          <span>
            <i className={t.sw} style={{ background: 'var(--growth)' }} />
            {tr.t('ui.tree.legend.worked')}
          </span>
          <span>
            <i className={`${t.sw} ${t.swGift}`} />
            {tr.t('ui.tree.legend.gift')}
          </span>
          <span>
            <i className={t.sw} style={{ background: 'var(--accent)' }} />
            {tr.t('ui.tree.legend.done')}
          </span>
          <span>
            <i className={`${t.sw} ${t.swCont}`} />
            {tr.t('ui.tree.legend.cont')}
          </span>
          <span>{tr.t(`ui.tree.legend.tick.${kind}`)}</span>
        </div>
        <button type="button" className={u.btnGhost} onClick={onClose}>
          {tr.t(fromPlan ? 'ui.tree.backPlan' : 'ui.tree.back')}
        </button>
      </div>

      <div className={t.main}>
        <div className={t.lanes}>
          {lanes.map((lane, i) => {
            const b = view.branches[i]!;
            return (
              <div key={b} className={t.lane} style={{ ['--bc' as string]: `var(--br-${b})` }}>
                <div className={t.laneHead}>
                  <b className={u.serif}>{branchName(tr, b)}</b>
                  <span>{tr.t('ui.tree.laneDone', { n: lane.filter((c) => c.status === 'done').length, m: lane.length })}</span>
                </div>
                {lane.map((v) => (
                  <CellBox
                    key={v.id}
                    def={def}
                    state={state}
                    v={v}
                    step={step}
                    kind={kind}
                    selected={v.id === sel}
                    onSelect={() => setSel(v.id)}
                    refFn={(el) => {
                      if (el) refs.current.set(v.id, el);
                      else refs.current.delete(v.id);
                    }}
                  />
                ))}
              </div>
            );
          })}
        </div>

        <div className={t.side}>
          <Detail def={def} state={state} v={selected} step={step} kind={kind} rate={view.rate} send={send} />
          <ResearchPanel def={def} state={state} view={view} send={send} />
        </div>
      </div>

      <div className={t.foot}>
        <span>{tr.t(`ui.tree.foot.${kind}`)}</span>
        <span className={t.keys}>{tr.t('ui.tree.keys')}</span>
      </div>
    </div>
  );
}

interface CellProps {
  def: ChapterDefinition;
  state: GameState;
  v: CellView;
  step: number;
  kind: 'month' | 'season';
  selected: boolean;
  onSelect: () => void;
  refFn: (el: HTMLButtonElement | null) => void;
}

function CellBox({ def, state, v, step, kind, selected, onSelect, refFn }: CellProps) {
  const tr = useT();
  const cls = [t.cell, t[`s_${v.status}`], v.isEnd ? t.end : '', v.onPath ? t.cont : '', selected ? t.focus : ''].filter(Boolean).join(' ');
  const opens = v.opens.map((o, i) => (
    <span key={i} className={`${t.line} ${i > 0 ? t.extra : ''}`}>
      <span className={t.k}>{openKind(tr, o)}</span>
      {openName(tr, o)}
    </span>
  ));
  const gift = giftText(tr, state, v);
  let tail: ReactNode = null;
  if (v.status === 'locked') {
    tail = (
      <>
        {gift && <span className={`${t.line} ${t.gift}`}>{gift}</span>}
        <span className={`${t.line} ${t.m}`}>
          <CellIcon id="lock" size={12} dim /> {lockText(tr, v.lock)}
        </span>
      </>
    );
  } else if (v.status !== 'done') {
    tail = v.target ? (
      <span className={t.line}>
        <span className={`${t.tag} ${t.tagCont}`}>{tr.t('ui.tree.cont')}</span>
      </span>
    ) : v.onPath ? (
      <span className={`${t.line} ${t.inPlan}`}>{tr.t('ui.tree.onPath')}</span>
    ) : gift ? (
      <span className={`${t.line} ${t.gift}`}>{gift}</span>
    ) : null;
  }
  return (
    <button type="button" ref={refFn} className={cls} aria-pressed={selected} title={cellName(tr, v.id)} onClick={onSelect} data-cell={v.id}>
      {selected && <span className={t.hereMark}>{tr.t('ui.tree.here')}</span>}
      {v.isEnd && <span className={t.endMark}>{tr.t('ui.tree.endMark')}</span>}
      <span className={t.clip} data-fit={`cell-${v.id}`}>
        <span className={t.cellTop}>
          <span className={t.ic}>
            <CellIcon id={v.id} dim={v.status === 'locked'} />
          </span>
          <span className={`${t.cellName} ${u.serif}`}>{cellName(tr, v.id)}</span>
          <StatusTag v={v} />
        </span>
        <span className={t.progRow}>
          <Prog total={v.work} parts={cellParts(v)} step={step} />
          <span className={t.pct}>{v.status === 'done' && v.doneMonth !== undefined ? doneAtText(tr, def, state, v.doneMonth) : `${cellPct(v)}%`}</span>
        </span>
        {v.status === 'done' ? (
          opens
        ) : v.status === 'locked' ? (
          <>
            {opens}
            {tail}
          </>
        ) : (
          <>
            <span className={`${t.line} ${t.m}`}>{crewLine(tr, state, v, kind, step)}</span>
            <span className={`${t.line} ${t.m} ${t.extra}`}>{costText(tr, v)}</span>
            {opens}
            {tail}
          </>
        )}
      </span>
    </button>
  );
}

function Detail({ def, state, v, step, kind, rate, send }: { def: ChapterDefinition; state: GameState; v: CellView; step: number; kind: 'month' | 'season'; rate: number; send?: (c: Command) => void }) {
  const tr = useT();
  const extra = extraText(tr, v.id);
  const who = crewWho(tr, state, v);
  const left = v.status === 'done' ? tr.t('ui.tree.d.leftDone') : v.planned ? tr.t('ui.tree.lock.planned') : tr.t('ui.tree.d.leftDur', { dur: workDur(tr, Math.max(0, v.work - v.progress), rate, kind) });
  const log = v.log.slice(-3);
  return (
    <section className={`${t.panel} ${t.detail}`} data-fit="detail" aria-live="polite">
      <h3 className={t.dh}>{tr.t('ui.tree.detail', { branch: branchName(tr, v.branch), n: v.order })}</h3>
      <div className={`${t.dn} ${u.serif}`}>{cellName(tr, v.id)}</div>
      <div className={t.row2}>
        <StatusTag v={v} />
        {v.target && <span className={`${t.tag} ${t.tagCont}`}>{tr.t('ui.tree.cont')}</span>}
        {v.inPlan && <span className={`${t.tag} ${t.tagOpen}`}>{tr.t(`ui.tree.d.inPlan.${kind}`)}</span>}
        <TargetButton def={def} state={state} v={v} send={send} />
      </div>
      <TargetNote def={def} state={state} v={v} send={send} />
      <Prog total={v.work} parts={cellParts(v)} step={step} height={10} />
      <dl className={t.dl}>
        <dt>{tr.t('ui.tree.d.left')}</dt>
        <dd>{left}</dd>
        {!v.planned && v.status !== 'done' && (
          <>
            <dt>{tr.t(`ui.tree.d.per.${kind}`)}</dt>
            <dd>{[v.crew ? tr.t('ui.plan.crewN', { n: v.crew.n }) : '', who].filter(Boolean).join(' · ')}</dd>
            <dt>{tr.t('ui.tree.d.cost')}</dt>
            <dd>{costText(tr, v)}</dd>
          </>
        )}
        <dt>{tr.t('ui.tree.d.opens')}</dt>
        <dd>
          <ul className={t.opens}>
            {v.opens.map((o, i) => (
              <li key={i}>
                <span className={t.kind}>{openKind(tr, o)}</span>
                <span>{openName(tr, o)}</span>
              </li>
            ))}
            {extra && (
              <li>
                <span className={t.kind}>{tr.t('ui.tree.kind.extra')}</span>
                <span>{extra}</span>
              </li>
            )}
          </ul>
        </dd>
      </dl>
      {v.status === 'locked' && v.lock && <div className={t.note}>{lockText(tr, v.lock)}</div>}
      {log.map((l, i) => (
        <div key={i} className={t.logline}>
          {logText(tr, def, state, l, v.work)}
        </div>
      ))}
      {v.gifted > 1e-9 && !v.target && <div className={`${t.note} ${t.bigOnly}`}>{tr.t('ui.tree.d.note')}</div>}
    </section>
  );
}

/** 칸 자세히의 "연구 목표로" (S1-c): 이름표 줄 안의 작은 단추. 누르면 바로 목표가 바뀐다. 켜진 칸 · 준비 중 칸 · 이미 목표인 칸은 없음, 첫 달은 잠김 */
function TargetButton({ def, state, v, send }: { def: ChapterDefinition; state: GameState; v: CellView; send?: (c: Command) => void }) {
  const tr = useT();
  if (!send || v.planned || v.status === 'done' || v.target) return null;
  return (
    <button type="button" className={t.mini} disabled={researchClosed(def, state)} onClick={() => send({ type: 'setResearch', target: v.id })} data-set-target={v.id}>
      {tr.t('ui.tree.setTarget')}
    </button>
  );
}

/** 단추 아래 한 줄: 첫 달이면 까닭, 잠긴 칸이면 길("잠긴 칸이라 돌창 손질부터 채운다"). 이미 목표면 길은 오른쪽 "연구 목표" 칸에 */
function TargetNote({ def, state, v, send }: { def: ChapterDefinition; state: GameState; v: CellView; send?: (c: Command) => void }) {
  const tr = useT();
  if (!send || v.planned || v.status === 'done' || v.target) return null;
  const path = researchPath(def, state, v.id);
  const first = path[0] && path[0] !== v.id ? path[0] : undefined;
  const note = researchClosed(def, state) ? tr.t('ui.tree.setTarget.closed') : first ? tr.t('ui.tree.setTarget.path', { cell: cellName(tr, first) }) : '';
  return note ? <div className={t.note} data-target-row={v.id}>{note}</div> : null;
}

/** 옆줄 아래 "연구 목표" 칸 (S1-c, "신석기 n/2" 자리. 세 과제 칸은 S2): 목표 · 진척, 길, 지금 무리로 걸리는 때, 쉰다 */
function ResearchPanel({ def, state, view, send }: { def: ChapterDefinition; state: GameState; view: TechView; send?: (c: Command) => void }) {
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
  return (
    <section className={`${t.panel} ${t.neo}`} data-fit="research">
      <div className={t.neoTop}>
        <b className={u.serif}>{tr.t('ui.tree.rp')}</b>
        {target && <span>{cellPct(target)}%</span>}
        {send && !closed && r.target !== 'rest' && (
          <button type="button" className={t.mini} onClick={() => send({ type: 'setResearch', target: 'rest' })} data-set-target="rest">
            {tr.t('ui.tree.rp.restBtn')}
          </button>
        )}
      </div>
      <div className={t.rule}>
        {closed
          ? tr.t('ui.plan.research.closed')
          : r.target === 'rest'
            ? tr.t('ui.tree.rp.rest')
            : target
              ? cellName(tr, target.id)
              : tr.t('ui.tree.rp.none')}
      </div>
      {target && r.path.length > 1 && <div className={t.note}>{tr.t('ui.tree.rp.path', { path: r.path.map((id) => cellName(tr, id)).join(' → ') })}</div>}
      {target && <div className={t.note}>{tr.t('ui.tree.rp.dur', { n, dur: workDur(tr, left, view.rate, kind) })}</div>}
    </section>
  );
}
