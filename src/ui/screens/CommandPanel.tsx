// 명령판 (S3-B-c-2, docs/plan/s3-ui-b.md §2 · §7 · §8.0): 상황 화면 오른쪽 기둥에서 이번 턴의 명령 셋을 고른다.
// 칸은 PlanModel.sections에서 나온다(연구 · 식량(+큰 일) · 마을 일 — 칸 이름 · 개수를 박지 않는다, 계획 §9-3).
// 한 번에 한 칸만 펼친다. 펼친 칸의 줄: 이름 · 위험 단서(전체 문장) · 핵심 수치 · 권하는 조언자 메달, 고른 줄은 자세히 + 조언자의 말.
// 1366×650에서도 칸 셋의 머리와 큰 버튼은 스크롤 없이 보인다: 넘치면 차례로 줄인다(fit 단계) — 말을 접고(메달만),
// 고른 줄의 자세히를 접고, 고르지 않은 줄을 한 줄로. 글자는 줄이지 않는다 (§7 가시성 원칙).
// 키보드: 숫자 = 펼친 칸의 줄, Enter = 다음 칸 / 마지막이면 보낸다, Backspace = 앞 칸.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { calendarDate, researchClosed, type ChapterDefinition, type Command, type GameState } from '../../engine';
import { lostText, reconcilePicked, togglePick, type Backer, type Choice, type DecisionModel, type PlanSection, type ResearchCard } from '../components/Decision';
import { type Chip } from '../components/Decision';
import { Portrait } from '../components/SceneView';
import { BigButton, Diamond, HintText, Medal, Panel } from '../b/parts';
import { FaceIcon } from '../b/icons';
import { useT } from '../i18n';
import { useTree } from '../tree';
import { cellName } from '../techText';
import p from './commandPanel.module.css';

const cx = (...xs: (string | false | undefined)[]) => xs.filter(Boolean).join(' ');

/** 넘칠 때 줄이는 단계 (0 = 다 보임). 3까지 줄여도 넘치면 펼친 칸 안쪽이 스크롤된다(측정이 잡는다) */
export const FIT_MAX = 3;

interface Props {
  def: ChapterDefinition;
  state: GameState;
  /** 전략 결정 모델 (decisionModel, kind 'policy') */
  model: DecisionModel;
  send: (c: Command) => void;
  /** 키보드를 받을까 (상황 탭이 보이고 다른 판이 없을 때) */
  active?: boolean;
  /** 시험 · 훑기용: 처음 펼친 칸 · 처음 고른 것 · 줄임 단계 */
  initialOpen?: string;
  initialPicked?: string[];
  initialFit?: number;
  /** 개발 측정용: "묶인 일" 줄에 보기 한 줄 (?bound=1) */
  boundSample?: boolean;
  /** 고른 식량 전략이 바뀌면 (땅 위 경로) */
  onFood?: (policyId: string | undefined) => void;
}

/** 칸 머리의 아이콘 · 색 */
const SECTION_LOOK: Record<string, { icon: string; tone: 'growth' | 'accent' | 'water' }> = {
  research: { icon: 'research', tone: 'growth' },
  food: { icon: 'food', tone: 'accent' },
  village: { icon: 'village', tone: 'water' },
};

export function CommandPanel({ def, state, model, send, active = true, initialOpen, initialPicked, initialFit = 0, boundSample = false, onFood }: Props) {
  const tr = useT();
  const tree = useTree();
  const plan = model.plan!;
  const seasonTurn = plan.turnKind === 'season';
  const closed = researchClosed(def, state);
  const sections = plan.sections;
  const firstOpen = initialOpen ?? (closed || (plan.research.cards.some((c) => c.selected) && !plan.research.notice) ? 'food' : 'research');
  const [open, setOpen] = useState<string>(firstOpen);
  const [picked, setPicked] = useState<string[]>(initialPicked ?? plan.initial);
  const [lost, setLost] = useState<string | undefined>();

  // 턴이 바뀌면 처음으로
  useEffect(() => {
    setPicked(initialPicked ?? plan.initial);
    setOpen(firstOpen);
    setLost(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model.key]);

  // 같은 턴 안에서 후보가 바뀌면(연구 목표를 바꿈) 남은 것은 두고 없어진 것은 푼다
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

  // 마을 일 줄: 지금 고른 식량과 같이 고를 수 있는가, 덧붙일 줄(배급 줄이기의 굶은 날)
  const growthInfo = useMemo(() => {
    const m = new Map<string, { meta: string; blocked?: string; extra?: string[] }>();
    for (const ch of model.choices) if (ch.group === 'village') m.set(ch.id, plan.growthMeta(pickedFood, ch.id));
    return m;
  }, [model, plan, pickedFood]);

  // 고른 마을 일이 새로 고른 식량과 함께 못 가면 "모두 먹을 것 모으기"로 돌린다
  const idleId = model.choices.find((c) => c.idle)?.id;
  useEffect(() => {
    const g = picked.find((id) => byId.get(id)?.group === 'village');
    if (g && g !== idleId && growthInfo.get(g)?.blocked) setPicked((prev) => [...prev.filter((x) => x !== g), ...(idleId ? [idleId] : [])]);
  }, [growthInfo, picked, byId, idleId]);

  // 땅 위 경로 (고른 식량 · 큰 일)
  const foodPolicy = picked.map((id) => byId.get(id)).find((c) => c?.group === 'food' || c?.group === 'major')?.policyId;
  useEffect(() => onFood?.(foodPolicy), [foodPolicy, onFood]);

  const pickedChoices = picked.map((id) => byId.get(id)).filter((c): c is Choice => !!c && !c.disabled);
  const pickedIds = pickedChoices.map((c) => c.id);
  const ready = pickedChoices.some((c) => c.group === 'food' || c.group === 'major');
  const error = ready ? plan.check(pickedIds) : undefined;
  const research = plan.researchStatus(pickedIds);
  const labor = plan.labor(pickedIds);
  const forecast = useMemo(() => (ready && !error ? plan.forecast(pickedIds) : undefined), [ready, error, plan, pickedIds.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const boost = useMemo(() => plan.boostNote(pickedFood), [plan, pickedFood]);

  const toggle = useCallback(
    (ch: Choice) => {
      if (ch.group === 'village') setLost(undefined);
      // 이미 고른 줄을 다시 누르면 그대로 둔다 (칸마다 하나는 늘 골라져 있게 — 풀려면 다른 줄을 고른다)
      setPicked((prev) => (prev.includes(ch.id) ? prev : togglePick(model, prev, ch)));
    },
    [model],
  );
  const pickResearch = useCallback(
    (id: string) => {
      if (plan.research.closed) return;
      send(plan.research.command(id));
    },
    [plan, send],
  );
  const confirm = useCallback(() => {
    if (!ready || error) return;
    send(plan.command(pickedIds));
  }, [ready, error, send, plan, pickedIds]);

  // 칸마다 줄 (키보드 · 그리기가 같은 차례를 본다)
  const rowsOf = useCallback(
    (sec: PlanSection): Choice[] => (sec.kind === 'research' ? [] : sec.groups.flatMap((g) => model.choices.filter((c) => c.group === g))),
    [model],
  );
  const openIdx = Math.max(0, sections.findIndex((s) => s.id === open));
  const openSec = sections[openIdx]!;
  const majorLocks = (sec: PlanSection) => majorPicked && !sec.groups.includes('major') && sec.kind === 'policy';

  // 키보드
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      if (tree?.isOpen) return;
      if (/^[1-9]$/.test(e.key)) {
        const n = Number(e.key) - 1;
        if (openSec.kind === 'research') {
          const card = plan.research.cards[n];
          if (card) pickResearch(card.id);
          return;
        }
        if (majorLocks(openSec)) return;
        const ch = rowsOf(openSec)[n];
        if (ch && !ch.disabled && !(ch.group === 'village' && growthInfo.get(ch.id)?.blocked)) toggle(ch);
      } else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        const next = sections.slice(openIdx + 1).find((s) => !majorLocks(s));
        if (next) setOpen(next.id);
        else confirm();
      } else if (e.key === 'Backspace' && openIdx > 0) {
        e.preventDefault();
        setOpen(sections[openIdx - 1]!.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // 넘치면 줄인다 (계획 §7): 줄일 것은 모두 그려 두고 CSS(data-fit)로 숨긴다. 그린 뒤 같은 틀 안에서 0단계부터 재며 올린다
  // (React 상태를 거치지 않아 깜빡이지 않고, 글꼴이 늦게 들어오거나 화면 크기가 바뀌면 다시 잰다)
  const wrapRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const refit = useCallback(() => {
    const wrap = wrapRef.current;
    const body = bodyRef.current;
    if (!wrap || !body) return;
    for (let l = initialFit; l <= FIT_MAX; l++) {
      wrap.dataset.fit = String(l);
      if (body.scrollHeight <= body.clientHeight + 1) break;
    }
  }, [initialFit]);
  useLayoutEffect(refit);
  useEffect(() => {
    const body = bodyRef.current;
    // 칸 상자 크기(화면 크기)와 칸 속 줄 크기(글꼴이 늦게 들어와 줄 높이가 바뀜)를 함께 본다
    // 다음 그림 틀로 미룬다: 관찰 중에 줄을 숨기면 'ResizeObserver loop' 경고가 난다
    let frame = 0;
    const ro = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(refit);
    });
    if (body) {
      ro?.observe(body);
      for (const ch of body.children) ro?.observe(ch);
    }
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    fonts?.addEventListener?.('loadingdone', refit);
    fonts?.ready.then(refit).catch(() => {});
    return () => {
      cancelAnimationFrame(frame);
      ro?.disconnect();
      fonts?.removeEventListener?.('loadingdone', refit);
    };
  }, [refit]);

  const title = tr.t(seasonTurn ? 'ui.cmd.title.season' : 'ui.cmd.title.month');
  const go = goText(tr, def, state);

  return (
    <>
      <Panel className={p.panel} label={title}>
        <div ref={wrapRef} className={p.wrap} data-fit={String(initialFit)} data-cmd-fit="">
        <div className={p.head}>
          <h2 className={p.title}>{title}</h2>
          <span className={p.lead}>{tr.t('ui.cmd.lead')}</span>
        </div>
        <div ref={bodyRef} className={p.body} data-cmd-body="">
          {sections.map((sec) => {
            const isOpen = sec.id === openSec.id;
            const look = SECTION_LOOK[sec.id] ?? SECTION_LOOK.village!;
            const label = tr.has(`ui.cmd.${sec.id}`) ? tr.t(`ui.cmd.${sec.id}`) : sec.id;
            const locked = majorLocks(sec);
            const chosen = sec.kind === 'research' ? researchValue(tr, plan.research.cards, closed) : locked ? tr.t('ui.cmd.majorHolds') : (pickedChoices.find((c) => c.group && sec.groups.includes(c.group))?.title ?? tr.t('ui.cmd.none'));
            const bound = sec.id === 'food' && boundSample ? [tr.t('ui.cmd.bound.dev')] : [];
            return (
              <section key={sec.id} className={cx(p.sec, isOpen && p.secOpen)} data-section={sec.id} aria-label={label}>
                {bound.length > 0 && <BoundWork items={bound} />}
                <button type="button" className={cx(p.secHead, !isOpen && p.secShut)} aria-expanded={isOpen} onClick={() => setOpen(sec.id)} disabled={locked && !isOpen}>
                  <Diamond size={isOpen ? 34 : 28} state={isOpen ? 'target' : 'open'} tone={look.tone}>
                    <FaceIcon name={look.icon} size={14} />
                  </Diamond>
                  <span className={p.secText}>
                    <span className={p.secLabel}>
                      {label}
                      {isOpen && sec.kind === 'policy' && !locked && ` · ${tr.t('ui.cmd.picking')}`}
                    </span>
                    <b className={p.secValue}>{chosen}</b>
                    {sec.kind === 'research' && !isOpen && !closed && (
                      <span className={cx(p.secSub, research.warn ? p.warn : p.f1)}>
                        {research.text}
                        {research.leader && <span className={p.f2}> · {research.leader}</span>}
                      </span>
                    )}
                  </span>
                  {!isOpen && !locked && !(sec.kind === 'research' && closed) && <span className={p.change}>{tr.t('ui.cmd.change')}</span>}
                </button>
                {isOpen &&
                  (sec.kind === 'research' ? (
                    <ResearchRows cards={plan.research.cards} closed={plan.research.closed} notice={plan.research.notice} status={research} onPick={pickResearch} treeLink={tree ? () => tree.open(researchFocus(plan.research.cards)) : undefined} />
                  ) : (
                    <div className={p.rows} role="group" aria-label={label}>
                      {sec.id === 'food' && plan.foodNotes.map((n) => <Note key={n.text} note={n} />)}
                      {sec.id === 'village' && lost && (
                        <p className={p.lost} role="status">
                          {lost}
                        </p>
                      )}
                      {locked ? (
                        <p className={p.muted}>{tr.t('ui.plan.majorPicked', { major: pickedChoices[0]?.title ?? '' })}</p>
                      ) : (
                        rowsOf(sec).map((c, i) => {
                          const info = c.group === 'village' ? growthInfo.get(c.id) : undefined;
                          return (
                            <ChoiceRow
                              key={c.id}
                              c={c}
                              num={i + 1}
                              selected={picked.includes(c.id)}
                              info={info}
                              boost={c.category === 'research' ? boost : undefined}
                              backers={plan.backers.get(c.id) ?? []}
                              onPick={() => toggle(c)}
                            />
                          );
                        })
                      )}
                    </div>
                  ))}
              </section>
            );
          })}
        </div>
        <div className={p.foot} hidden={!ready}>
          {ready && <span className={cx(p.labor, p.f2)}>{tr.t('ui.cmd.labor', { food: labor.food, job: labor.job, research: labor.research, village: labor.village })}</span>}
          {forecast && <span className={p.forecast}>{forecast}</span>}
        </div>
        </div>
      </Panel>
      {error && (
        <p className={p.error} role="alert">
          {error}
        </p>
      )}
      <BigButton title={tr.t(seasonTurn ? 'ui.cmd.go.season' : 'ui.cmd.go.month')} sub={ready ? go : tr.t('ui.cmd.go.needFood')} onClick={confirm} disabled={!ready || !!error} />
    </>
  );
}

/** 큰 버튼 아래 줄: "봄 3월부터 5월까지 · 명령 셋 확정" / "3월 · 명령 셋 확정" (화살표 없이) */
function goText(tr: ReturnType<typeof useT>, def: ChapterDefinition, s: GameState): string {
  const t = s.work.turn;
  if (t.kind === 'season') {
    const a = calendarDate(def, s, t.firstMonth);
    const b = calendarDate(def, s, t.firstMonth + t.months - 1);
    return tr.t('ui.cmd.go.sub.season', { season: tr.t(`season.${a.season}`), from: a.number, to: b.number });
  }
  return tr.t('ui.cmd.go.sub.month', { num: calendarDate(def, s, s.month).number });
}

function researchValue(tr: ReturnType<typeof useT>, cards: readonly ResearchCard[], closed: boolean): string {
  if (closed) return tr.t('ui.cmd.research.closed');
  const sel = cards.find((c) => c.selected);
  if (!sel) return tr.t('ui.cmd.research.none');
  return sel.id === 'rest' ? tr.t('ui.cmd.research.rest') : cellName(tr, sel.id);
}

/** "묶인 일" 줄: 여러 턴 사람이 빠져 있는 일 (S4a 밭 구조 자리, 지금은 보일 것이 없다 — 계획 §8.1) */
function BoundWork({ items }: { items: readonly string[] }) {
  const tr = useT();
  return (
    <p className={p.bound} data-bound="">
      <span className={p.boundLabel}>{tr.t('ui.cmd.bound')}</span> {items.join(' · ')}
    </p>
  );
}

/** 식량 칸 머리 줄 (겨울 준비 · 굶은 날). 계산 줄이 있으면 눌러 펼친다 — 알약 칩이 아니라 글 한 줄 */
function Note({ note }: { note: Chip }) {
  const tr = useT();
  const [open, setOpen] = useState(false);
  const cls = cx(p.note, note.tone === 'warn' && p.warn, note.tone === 'good' && p.good);
  if (!note.detail?.length) return <p className={cls}>{note.text}</p>;
  return (
    <div className={p.noteWrap}>
      <button type="button" className={cx(cls, p.noteBtn)} aria-expanded={open} onClick={() => setOpen((x) => !x)} data-note-detail="">
        {note.text} <span className={p.noteMore}>{tr.t('ui.cmd.more')}</span>
      </button>
      {open && (
        <ul className={p.noteDetail}>
          {note.detail.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface RowProps {
  c: Choice;
  num: number;
  selected: boolean;
  info?: { meta: string; blocked?: string; extra?: string[] };
  boost?: string;
  backers: readonly Backer[];
  onPick: () => void;
}

/**
 * 선택지 한 줄: 이름 · 위험 단서(전체 문장) · 권하는 메달 / 이름표 · 핵심 수치 / (고르면) 자세히 · 조언자의 말.
 * 줄이는 단계(data-fit, CSS): 1 = 말 접음(메달만, p.f1), 2 = 고른 줄 자세히 접음(p.f2), 3 = 고르지 않은 줄은 이름 · 단서만(p.k3)
 */
function ChoiceRow({ c, num, selected, info, boost, backers, onPick }: RowProps) {
  const tr = useT();
  const blocked = info?.blocked;
  const key = c.group === 'village' ? (info?.meta ?? c.meta) : c.group === 'food' || c.group === 'major' ? (c.est ?? c.meta) : c.meta;
  const tags = [c.group === 'major' ? tr.t('ui.cmd.major') : '', c.prep ? tr.t('ui.plan.prep') : '', c.durable ? tr.t('ui.plan.durable') : ''].filter(Boolean);
  const detail: string[] = [];
  if (c.group === 'food' || c.group === 'major') {
    if (c.meta) detail.push(c.meta);
  } else for (const x of info?.extra ?? []) detail.push(x);
  if (c.brief) detail.push(c.brief);
  if (c.cost) detail.push(c.cost);
  const quote = backers[0];
  return (
    <button type="button" className={cx(p.row, selected && p.rowOn, blocked && p.rowBlocked)} aria-pressed={selected} aria-disabled={!!blocked} onClick={() => !blocked && onPick()} data-row={c.policyId ?? c.id} title={[c.desc, c.cost].filter(Boolean).join(' ')}>
      <span className={p.rowTop}>
        <span className={p.num} aria-hidden="true">
          {num}
        </span>
        <b className={p.rowName}>{c.title}</b>
        {c.hint && !blocked && <HintText hint={c.hint} className={p.hint} />}
        {backers.length > 0 && (
          <span className={p.backers} title={tr.t('ui.cmd.backed', { names: backers.map((b) => b.name).join(' · ') })}>
            {backers.map((b) => (
              <Medal key={b.personId} seat={b.seat} size={26} hurt={b.hurt} label={tr.t('ui.cmd.backed', { names: b.title })}>
                <Portrait seat={b.seat} size={22} ailing={b.hurt} label="" />
              </Medal>
            ))}
          </span>
        )}
      </span>
      {blocked ? (
        <span className={cx(p.rowLine, p.warn)}>
          {tr.t('ui.plan.whyTop')} · {blocked}
        </span>
      ) : (
        (tags.length > 0 || key) && (
          <span className={cx(p.rowLine, p.k3)}>
            {tags.map((t) => (
              <span key={t} className={p.tag}>
                {t}
                {' · '}
              </span>
            ))}
            {key && <span className={p.key}>{key}</span>}
          </span>
        )
      )}
      {boost && !blocked && <span className={cx(p.rowLine, p.boost)}>{boost}</span>}
      {selected && detail.map((d) => <span key={d} className={cx(p.rowLine, p.detail, p.f2)}>{d}</span>)}
      {selected && quote && (
        <span className={cx(p.quote, p.f1)}>
          <b>{quote.name}</b> “{quote.line}”
        </span>
      )}
    </button>
  );
}

/** "발전 나무에서 보기"로 열 칸: 고른 연구 카드의 칸 (쉰다면 없음 — 나무가 목표 칸을 고른다) */
export function researchFocus(cards: readonly ResearchCard[]): string | undefined {
  const c = cards.find((x) => x.selected);
  return c && c.id !== 'rest' ? c.id : undefined;
}

/** 연구 칸 줄: 지금 목표 + 갈래마다 다음 칸 + 쉰다. 고르면 바로 목표가 바뀐다. 첫 달은 안내만 */
function ResearchRows({ cards, closed, notice, status, onPick, treeLink }: { cards: readonly ResearchCard[]; closed: boolean; notice?: string; status: { text: string; leader?: string; warn?: boolean }; onPick: (id: string) => void; treeLink?: () => void }) {
  const tr = useT();
  if (closed) return <p className={p.muted}>{tr.t('ui.plan.research.closed')}</p>;
  return (
    <div className={p.rows} role="group" aria-label={tr.t('ui.cmd.research')}>
      {notice && (
        <p className={p.lost} role="status">
          {notice}
        </p>
      )}
      <p className={cx(p.note, status.warn && p.warn)} data-research-line="">
        {status.text}
        {status.leader && <span className={p.f2}> · {status.leader}</span>}
      </p>
      {cards.map((c, i) => (
        <button key={c.id} type="button" className={cx(p.row, c.selected && p.rowOn)} aria-pressed={c.selected} onClick={() => onPick(c.id)} data-research-card={c.id}>
          <span className={p.rowTop}>
            <span className={p.num} aria-hidden="true">
              {i + 1}
            </span>
            <b className={p.rowName}>{c.title}</b>
            {c.tag && <span className={cx(p.tag, c.now && p.tagNow)}>{c.tag}</span>}
          </span>
          {c.lines[0] && <span className={cx(p.rowLine, p.k3, c.lines[0].warn && p.warn)}>{c.lines[0].text}</span>}
          {c.gift && (
            <span className={cx(p.rowLine, p.k3, p.gift)} data-research-gift="">
              {c.gift}
            </span>
          )}
          {c.selected &&
            c.lines.slice(1).map((l) => (
              <span key={l.text} className={cx(p.rowLine, p.detail, p.f2, l.warn && p.warn)}>
                {l.text}
              </span>
            ))}
        </button>
      ))}
      {treeLink && (
        <button type="button" className={cx(p.link, p.f2)} onClick={treeLink}>
          {tr.t('ui.plan.research.treeLink')}
        </button>
      )}
    </div>
  );
}
