// 명령판 = 요약판 + 카드 판 (S3-C-1-1, docs/plan/s3-c.md §1 · §2 · "C-1 시작 전 결정"). 예전 줄 목록 명령판(S3-B-c-2)을 바꿨다.
// - 오른쪽 기둥의 요약판: 칸 줄 셋(아이콘 · 칸 이름 · 고른 것 또는 "아직 고르지 않음" · 바꾸기 · 확인이 풀린 까닭) · 식량 머리 줄 ·
//   연구 한 줄 · 인원 막대 · 끝 예상 · 큰 버튼. 칸은 PlanModel.sections에서 나온다(칸 이름 · 개수를 박지 않는다, 계획 s3-ui-b §9-3).
// - 카드 판(CardStage): 큰 버튼이나 칸 줄을 눌러 연다(닫힌 채 시작, Q1). 차례 연구 · 식량 · 마을 일.
//   S3-C-1-2 (사용자 플레이 후기): 카드를 누르면 고르기만 하고 판에 남는다(눌러 보고 비교). 다른 카드를 누르면 바뀐다.
//   넘어가기는 판 아래 큰 버튼 — 고르기 전에는 흐림, 고르면 "다음 · 마을 일을 고른다", 마지막 칸이면 "한 달을 보낸다"로 판에서 바로 보낸다.
//   "바꾸기"로 연 칸(열 때 이미 고른 칸)은 "확인": 아직 안 고른 칸으로, 다 골랐으면 판을 닫는다.
// - 고른 것 = 이번 턴에 플레이어가 직접 누른 것. 저절로 고르는 것은 없다 — 세 칸이 다 확인되기 전에는 어떤 길로도 보내지 않는다.
//   진행 중인 연구 목표만 확인된 채 시작한다(Q2, cardFlow.initialConfirmed).
// - 키보드(한 곳): 닫힘 — Enter = 큰 버튼, 1~9 = 그 칸의 카드 판. 열림 — 1~9 = 카드를 고름(판 큰 버튼으로 포커스), 좌우 방향키 = 카드 포커스,
//   Enter = 판 큰 버튼(카드에 포커스면 그 카드를 고름), Backspace = 앞 칸, Esc = 닫기. 누르고 있는 키(repeat)는 무시.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { calendarDate, monthDef, researchClosed, techView, type ChapterDefinition, type Command, type GameState } from '../../engine';
import { lostText, reconcilePicked, togglePick, type Choice, type DecisionModel, type PlanSection, type Chip } from '../components/Decision';
import { Portrait, SceneView } from '../components/SceneView';
import { BigButton, Diamond, Medal, Panel } from '../b/parts';
import { FaceIcon } from '../b/icons';
import { type ChoiceCardProps, type CardLine } from '../b/ChoiceCard';
import { ailingAdults, laborView } from '../b/LaborBar';
import { LaborBar } from '../b/LaborBar';
import { StripArt, stripCrop } from '../b/StageStrip';
import { CellIcon } from './TechBoard';
import { afterPick, canOpen, countDone, initialConfirmed, nextStep, prevStep, stepState, type FlowInput, type Unpicked } from '../cardFlow';
import { CardStage, type StageStep } from './CardStage';
import { useT } from '../i18n';
import { useTree } from '../tree';
import { cellName, cellPct } from '../techText';
import p from './commandPanel.module.css';

const cx = (...xs: (string | false | undefined)[]) => xs.filter(Boolean).join(' ');

/** 요약판이 넘칠 때 줄이는 마지막 단계 (1 = 연구를 이끄는 사람 줄, 2 = 끝 예상 · 식량 머리 줄의 둘째 줄부터). 멈춤 경고 · 큰 버튼은 줄이지 않는다 */
export const FIT_MAX = 2;

interface Props {
  def: ChapterDefinition;
  state: GameState;
  /** 전략 결정 모델 (decisionModel, kind 'policy') */
  model: DecisionModel;
  send: (c: Command) => void;
  /** 키보드를 받을까 (상황 탭이 보이고 다른 판이 없을 때) */
  active?: boolean;
  /** 카드 판을 그리지 않는다 (다른 탭이 보일 때) */
  hidden?: boolean;
  /** 시험 · 측정용: 카드 판을 이 칸으로 열어 둠 */
  initialStep?: string;
  /** 시험 · 측정용: 처음 고른 카드 (직접 고른 것으로 본다) */
  initialPicked?: string[];
  /** 시험용: 연구 칸 처음 확인 상태 (없으면 규칙대로) */
  initialResearchConfirmed?: boolean;
  /** 요약판 · 카드 판 처음 줄임 단계 */
  initialFit?: number;
  initialCardFit?: number;
  /** 개발 측정용: "묶인 일" 줄에 보기 한 줄 (?bound=1) */
  boundSample?: boolean;
  /** 고른 식량 전략이 바뀌면 (땅 위 경로) */
  onFood?: (policyId: string | undefined) => void;
  /** 카드 판이 열리고 닫힐 때 (왼쪽 기둥을 숨김) */
  onStage?: (open: boolean) => void;
}

/** 칸 머리의 아이콘 · 색 */
const SECTION_LOOK: Record<string, { icon: string; tone: 'growth' | 'accent' | 'water' }> = {
  research: { icon: 'research', tone: 'growth' },
  food: { icon: 'food', tone: 'accent' },
  village: { icon: 'village', tone: 'water' },
};
const lookOf = (id: string) => SECTION_LOOK[id] ?? SECTION_LOOK.village!;

export function CommandPanel({
  def,
  state,
  model,
  send,
  active = true,
  hidden = false,
  initialStep,
  initialPicked,
  initialResearchConfirmed,
  initialFit = 0,
  initialCardFit = 0,
  boundSample = false,
  onFood,
  onStage,
}: Props) {
  const tr = useT();
  const tree = useTree();
  const plan = model.plan!;
  const seasonTurn = plan.turnKind === 'season';
  const closed = researchClosed(def, state);
  const sections = plan.sections;
  const labelOf = (id: string) => (tr.has(`ui.cmd.${id}`) ? tr.t(`ui.cmd.${id}`) : id);

  // 턴 시작의 연구 확인 상태 (Q2): 진행 중인 목표면 확인됨. 턴 시작에 한 번만 잰다
  const startConfirmed = () => {
    if (initialResearchConfirmed !== undefined) return new Set(initialResearchConfirmed ? ['research'] : []);
    return initialConfirmed(plan.research, state.research?.target, plan.researchStatus([]).stop);
  };
  const [picked, setPicked] = useState<string[]>(initialPicked ?? []);
  const [confirmed, setConfirmed] = useState<Set<string>>(startConfirmed);
  const [step, setStep] = useState<string | null>(initialStep ?? null);
  const [unpicked, setUnpicked] = useState<Unpicked | undefined>();
  const [focusCard, setFocusCard] = useState<string | undefined>();
  /** 지금 칸을 "바꾸기"로 열었나 (열 때 이미 고른 칸) — 판 큰 버튼이 "확인" */
  const [changing, setChanging] = useState(false);
  const startTarget = useRef(state.research?.target);
  const goRef = useRef<HTMLButtonElement>(null);
  const stageGoRef = useRef<HTMLButtonElement>(null);
  const headRef = useRef<HTMLHeadingElement>(null);

  // 턴이 바뀌면 처음으로 (닫힌 채, 아무것도 고르지 않음)
  useEffect(() => {
    setPicked(initialPicked ?? []);
    setConfirmed(startConfirmed());
    setStep(initialStep ?? null);
    setUnpicked(undefined);
    setFocusCard(undefined);
    setChanging(false);
    startTarget.current = state.research?.target;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model.key]);

  // 같은 턴 안에서 후보가 바뀌면(연구 목표를 바꿈) 남은 것은 두고 없어진 것은 푼다 — 대신 골라 주지 않는다
  const prevChoices = useRef(model.choices);
  useEffect(() => {
    const prev = prevChoices.current;
    prevChoices.current = model.choices;
    if (prev === model.choices) return;
    setPicked((cur) => {
      const r = reconcilePicked(cur, prev, model.choices);
      if (r.lost.length) setUnpicked({ section: r.lost[0]!.group ?? 'village', kind: 'lost', name: lostText(tr, r.lost) ?? '' });
      return r.lost.length ? r.picked : cur;
    });
  }, [model.choices, tr]);

  const byId = useMemo(() => new Map(model.choices.map((c) => [c.id, c])), [model]);
  const groupOf = (id: string) => byId.get(id)?.group;
  const pickedFood = picked.find((id) => groupOf(id) === 'food');
  const pickedMajor = picked.find((id) => groupOf(id) === 'major');
  const pickedVillage = picked.find((id) => groupOf(id) === 'village');
  const idleId = model.choices.find((c) => c.idle)?.id;

  const flowOf = useCallback(
    (ids: readonly string[], conf: ReadonlySet<string>): FlowInput => ({
      sections,
      confirmed: conf,
      pickedGroups: new Set(ids.map((id) => byId.get(id)?.group).filter((g): g is NonNullable<typeof g> => !!g)),
      researchClosed: closed,
    }),
    [sections, byId, closed],
  );
  const flow = flowOf(picked, confirmed);
  const todo = nextStep(flow);
  const ready = todo === undefined;
  const pickedIds = picked.filter((id) => byId.has(id));
  const error = ready ? plan.check(pickedIds) : undefined;
  const research = plan.researchStatus(pickedIds);
  const base = useMemo(() => plan.labor([]), [plan]);
  const ailing = useMemo(() => ailingAdults(def, state), [def, state]);
  const labor = laborView(plan.labor, { food: pickedFood, major: pickedMajor, village: pickedVillage, idle: idleId }, { total: base.total, helpers: base.helpers, ailing });
  const forecast = useMemo(() => (ready && !error ? plan.forecast(pickedIds) : undefined), [ready, error, plan, pickedIds.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const boost = useMemo(() => plan.boostNote(pickedFood), [plan, pickedFood]);

  // 마을 일 카드: 지금 고른 식량과 같이 고를 수 있는가, 덧붙일 줄(배급 줄이기의 굶은 날)
  const growthInfo = useMemo(() => {
    const m = new Map<string, { meta: string; blocked?: string; extra?: string[] }>();
    for (const ch of model.choices) if (ch.group === 'village') m.set(ch.id, plan.growthMeta(pickedFood, ch.id));
    return m;
  }, [model, plan, pickedFood]);

  // 땅 위 경로 (고른 식량 · 큰 일)
  const foodPolicy = picked.map((id) => byId.get(id)).find((c) => c?.group === 'food' || c?.group === 'major')?.policyId;
  useEffect(() => onFood?.(foodPolicy), [foodPolicy, onFood]);
  useEffect(() => onStage?.(step !== null && !hidden), [step, hidden, onStage]);

  /** 고른 뒤: 판에 남고 포커스만 판 큰 버튼으로 (Enter 한 번이면 다음) */
  const focusStageGo = useCallback(() => requestAnimationFrame(() => stageGoRef.current?.focus({ preventScroll: true })), []);

  const blockedOf = useCallback((v: string, f: string) => plan.growthMeta(f, v).blocked, [plan]);
  const pick = useCallback(
    (ch: Choice) => {
      if (ch.disabled || (ch.group === 'village' && growthInfo.get(ch.id)?.blocked)) return;
      const next = picked.includes(ch.id) ? picked : togglePick(model, picked, ch);
      const r = afterPick(picked, next, model.choices, blockedOf);
      setPicked(r.picked);
      if (ch.group === 'village') setUnpicked(undefined);
      else if (r.unpicked) setUnpicked(r.unpicked);
      setFocusCard(ch.id); // 조언 줄이 고른 카드 것으로
      focusStageGo();
    },
    [picked, model, growthInfo, blockedOf, focusStageGo],
  );
  const pickResearch = useCallback(
    (id: string) => {
      if (plan.research.closed) return;
      if (state.research?.target !== id) send(plan.research.command(id));
      setConfirmed((c) => new Set(c).add('research'));
      focusStageGo();
    },
    [plan, send, focusStageGo, state.research?.target],
  );
  const confirm = useCallback(() => {
    if (!ready || error) return;
    send(plan.command(pickedIds));
  }, [ready, error, send, plan, pickedIds]);

  /** 칸으로 간다: 열 때 이미 고른 칸이면 "바꾸기"(판 큰 버튼 "확인") */
  const goTo = useCallback(
    (id: string) => {
      const sec = sections.find((x) => x.id === id);
      setStep(id);
      setChanging(!!sec && stepState(sec, flow) === 'done');
    },
    [sections, flow],
  );
  /** 요약판 큰 버튼: 다음 할 단계를 열거나, 다 골랐으면 보낸다 */
  const goAction = useCallback(() => {
    if (todo) goTo(todo);
    else confirm();
  }, [todo, confirm, goTo]);
  const open = useCallback((id: string) => canOpen(flow, id) && goTo(id), [flow, goTo]);
  const closeStage = useCallback(() => {
    setStep(null);
    setChanging(false);
    requestAnimationFrame(() => goRef.current?.focus());
  }, []);

  const stepSec = step ? sections.find((x) => x.id === step) : undefined;
  const stepDone = !!stepSec && stepState(stepSec, flow) !== 'todo';
  // 판 큰 버튼의 이름은 이 칸을 고른 뒤의 흐름으로 미리 정한다 (고르기 전에는 흐린 채 같은 이름)
  const afterFlow: FlowInput | undefined = stepSec
    ? stepSec.kind === 'research'
      ? { ...flow, confirmed: new Set(confirmed).add('research') }
      : { ...flow, pickedGroups: new Set([...flow.pickedGroups, stepSec.groups.find((g) => g !== 'major') ?? stepSec.groups[0]!]) }
    : undefined;
  const stageNext = afterFlow ? nextStep(afterFlow) : undefined;
  /** 판 큰 버튼: 고르기 전에는 아무것도 안 함 · 바꾸기면 확인 · 다음 칸 · 마지막 칸이면 보낸다 */
  const stageGo = useCallback(() => {
    if (!stepDone) return;
    const nx = nextStep(flow);
    if (nx) {
      setStep(nx);
      setChanging(false);
    } else if (changing) closeStage();
    else confirm();
  }, [stepDone, flow, changing, closeStage, confirm]);
  const rowsOf = useCallback((sec: PlanSection): Choice[] => (sec.kind === 'research' ? [] : sec.groups.flatMap((g) => model.choices.filter((c) => c.group === g))), [model]);

  // 카드 판을 열면 첫 포커스: 이미 고른 칸이면 판 큰 버튼, 짓는 중 카드, 그 밖은 제목 (Enter 연타로 첫 카드가 골라지지 않게)
  const stageRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!step || hidden) return;
    const f = requestAnimationFrame(() => {
      const root = stageRef.current;
      if (!root) return;
      const el = (root.querySelector('[data-card][aria-pressed=true]') ? stageGoRef.current : null) ?? (plan.going ? root.querySelector<HTMLElement>(`[data-card="${plan.going}"]`) : null) ?? headRef.current;
      el?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(f);
  }, [step, hidden, model.key, plan.going]);

  // 키보드 (한 곳)
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      if (tree?.isOpen) return;
      const onButton = e.target instanceof HTMLButtonElement;
      if (e.repeat && (/^[1-9]$/.test(e.key) || e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        return;
      }
      if (step && stepSec && !hidden) {
        if (/^[1-9]$/.test(e.key)) {
          const n = Number(e.key) - 1;
          if (stepSec.kind === 'research') {
            const card = plan.research.cards[n];
            if (card) pickResearch(card.id);
          } else {
            const ch = rowsOf(stepSec)[n];
            if (ch) pick(ch);
          }
        } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          const cards = [...(stageRef.current?.querySelectorAll<HTMLElement>('[data-card]') ?? [])];
          if (cards.length === 0) return;
          e.preventDefault();
          const i = cards.indexOf(document.activeElement as HTMLElement);
          const j = i < 0 ? (e.key === 'ArrowRight' ? 0 : cards.length - 1) : Math.min(cards.length - 1, Math.max(0, i + (e.key === 'ArrowRight' ? 1 : -1)));
          cards[j]!.focus();
        } else if (e.key === 'Enter' && !onButton) {
          e.preventDefault();
          stageGo();
        } else if (e.key === 'Backspace') {
          const prev = prevStep(flow, step);
          if (prev) {
            e.preventDefault();
            goTo(prev);
          }
        } else if (e.key === 'Escape') {
          e.preventDefault();
          closeStage();
        }
        return;
      }
      if (/^[1-9]$/.test(e.key)) {
        const sec = sections[Number(e.key) - 1];
        if (sec) open(sec.id);
      } else if (e.key === 'Enter' && !onButton) {
        e.preventDefault();
        goAction();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // 요약판이 넘치면 줄인다 (계획 §7.2): 줄일 것은 모두 그려 두고 CSS(data-fit)로 숨긴다. 0단계부터 재며 올린다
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
    let frame = 0;
    const ro = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(refit);
    });
    if (body) ro?.observe(body);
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
  const count = countDone(flow);
  const unpickedText = (u: Unpicked) => (u.kind === 'lost' ? (u.name ?? '') : u.kind === 'major' ? tr.t('ui.cmd.unpicked.major') : tr.t('ui.cmd.unpicked.blocked', { name: u.name ?? '' }));

  // 요약판 칸 줄의 값
  const tv = techView(def, state);
  const researchValue = (): string => {
    if (closed) return tr.t('ui.cmd.research.closed');
    if (!confirmed.has('research')) return tr.t('ui.cmd.none');
    const target = state.research?.target;
    if (!target) return tr.t('ui.cmd.research.none');
    if (target === 'rest') return tr.t('ui.cmd.research.rest');
    const v = tv.cells.find((c) => c.id === target);
    const pct = v ? cellPct(v) : 0;
    return target === startTarget.current ? tr.t('ui.cmd.research.going', { cell: cellName(tr, target), pct }) : `${cellName(tr, target)} ${pct}%`;
  };

  // ── 카드 판 ──
  let stage: ReactNode = null;
  if (step && stepSec && !hidden) {
    const steps: StageStep[] = sections.map((x) => ({ id: x.id, label: labelOf(x.id), state: stepState(x, flow), icon: lookOf(x.id).icon, tone: lookOf(x.id).tone }));
    const kind = seasonTurn ? 'season' : 'month';
    let lead = { text: tr.has(`ui.cards.lead.${step}.${kind}`) ? tr.t(`ui.cards.lead.${step}.${kind}`) : tr.t('ui.cards.lead.other'), warn: false };
    if (stepSec.kind === 'research' && plan.research.notice && !confirmed.has('research')) lead = { text: plan.research.notice, warn: true };
    if (unpicked && unpicked.section === step && stepState(stepSec, flow) === 'todo') lead = { text: unpickedText(unpicked), warn: true };
    const cardOf = (c: Choice, i: number): ChoiceCardProps => {
      const info = c.group === 'village' ? growthInfo.get(c.id) : undefined;
      const food = c.group === 'food' || c.group === 'major';
      const core: CardLine[] = food ? (c.est ?? c.meta ? [{ text: (c.est ?? c.meta)! }] : []) : info?.meta || c.meta ? [{ text: (info?.meta ?? c.meta)! }] : [];
      if (c.category === 'research' && boost) core.push({ text: boost, warn: true });
      const aux: CardLine[] = food ? (c.est && c.meta ? [{ text: c.meta }] : []) : (info?.extra ?? []).map((t) => ({ text: t }));
      const tags = [c.group === 'major' ? tr.t('ui.cmd.major') : '', c.prep ? tr.t('ui.plan.prep') : '', c.durable ? tr.t('ui.plan.durable') : '', plan.going === c.id ? tr.t('ui.cards.tag.going') : ''].filter(Boolean);
      const describe = [c.desc, c.cost].filter(Boolean).join(' ');
      const blocked = info?.blocked ?? (c.disabled ? (c.lockText ?? '') : undefined);
      return {
        id: c.id,
        num: i + 1,
        title: c.title,
        tags,
        ...(c.hint ? { hint: c.hint } : {}),
        core,
        aux,
        ...(c.brief ? { brief: c.brief } : {}),
        backers: plan.backers.get(c.id) ?? [],
        art: c.scene ? <SceneView scene={c.scene} /> : null,
        selected: picked.includes(c.id),
        ...(blocked !== undefined ? { blocked } : {}),
        ...(describe ? { describe } : {}),
        onPick: () => pick(c),
        onFocus: () => setFocusCard(c.id),
        data: { 'data-row': c.policyId ?? c.id },
      };
    };
    const cards: ChoiceCardProps[] =
      stepSec.kind === 'research'
        ? plan.research.cards.map((c, i) => {
            const warn = c.lines.slice(1).filter((l) => l.warn);
            return {
              id: c.id,
              num: i + 1,
              title: c.title,
              tags: c.tag ? [c.tag] : [],
              core: [...(c.lines[0] ? [c.lines[0]] : []), ...warn],
              aux: [...(c.gift ? [{ text: c.gift, good: true, mark: 'data-research-gift' as const }] : []), ...c.lines.slice(1).filter((l) => !l.warn)],
              art: <ResearchArt def={def} state={state} id={c.id} />,
              selected: c.selected && confirmed.has('research'),
              onPick: () => pickResearch(c.id),
              onFocus: () => setFocusCard(c.id),
              data: { 'data-research-card': c.id },
            };
          })
        : rowsOf(stepSec).map((c, i) => cardOf(c, i));
    // 조언 줄: 포커스한 카드 → 고른 카드 → 칸의 첫 조언. 연구 칸은 연구 한 줄
    let advice: ReactNode = null;
    if (stepSec.kind === 'research') advice = !closed && <span className={cx(p.adviceText, research.warn && p.warn)}>{research.text}</span>;
    else {
      const ids = cards.map((c) => c.id);
      const from = [focusCard, ...ids.filter((id) => picked.includes(id)), ...ids].filter((x): x is string => !!x && ids.includes(x));
      const b = from.map((id) => plan.backers.get(id)?.[0]).find((x) => !!x);
      if (b) {
        const text = `${b.name} “${b.line}”`;
        advice = (
          <>
            <Medal seat={b.seat} size={26} hurt={b.hurt} label={b.title}>
              <Portrait seat={b.seat} size={22} ailing={b.hurt} label="" />
            </Medal>
            <span className={p.adviceText} title={text}>
              <b>{b.name}</b> “{b.line}”
            </span>
          </>
        );
      }
    }
    stage = (
      <div ref={stageRef}>
        <CardStage
          steps={steps}
          step={step}
          lead={lead}
          cards={cards}
          advice={advice}
          labor={labor}
          go={
            <BigButton
              compact
              buttonRef={stageGoRef}
              title={changing ? tr.t('ui.cards.go.confirm') : stageNext ? tr.t('ui.cards.go.next', { name: labelOf(stageNext) }) : tr.t(seasonTurn ? 'ui.cmd.go.season' : 'ui.cmd.go.month')}
              {...(!changing && !stageNext ? { sub: (stepDone && error) || goText(tr, def, state) } : {})}
              onClick={stageGo}
              disabled={!stepDone || (!changing && !stageNext && !!error)}
              data-cards-go={changing ? 'confirm' : (stageNext ?? 'send')}
            />
          }
          {...(stepSec.kind === 'research' && tree && !closed ? { treeLink: () => tree.open(plan.research.cards.find((c) => c.selected && c.id !== 'rest')?.id) } : {})}
          onJump={(id) => open(id)}
          onClose={closeStage}
          headRef={headRef}
          initialFit={initialCardFit}
        />
      </div>
    );
  }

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
              const look = lookOf(sec.id);
              const label = labelOf(sec.id);
              const st = stepState(sec, flow);
              const isOpen = step === sec.id && !hidden;
              const value =
                sec.kind === 'research'
                  ? researchValue()
                  : st === 'skipped'
                    ? tr.t('ui.cmd.majorHolds')
                    : (picked.map((id) => byId.get(id)).find((c) => c?.group && sec.groups.includes(c.group))?.title ?? tr.t('ui.cmd.none'));
              const lockedResearch = sec.kind === 'research' && closed;
              const why = unpicked && unpicked.section === sec.id && st === 'todo' ? unpickedText(unpicked) : sec.kind === 'research' && st === 'todo' && plan.research.notice ? plan.research.notice : undefined;
              const bound = sec.id === 'food' && boundSample ? [tr.t('ui.cmd.bound.dev')] : [];
              return (
                <section key={sec.id} className={cx(p.sec, isOpen && p.secOpen)} data-section={sec.id} data-step-state={st} aria-label={label}>
                  {bound.length > 0 && <BoundWork items={bound} />}
                  <button type="button" className={p.secHead} aria-expanded={isOpen} onClick={() => open(sec.id)} disabled={st === 'skipped'}>
                    <Diamond size={28} state={st === 'done' ? 'done' : st === 'todo' ? 'target' : 'open'} tone={look.tone}>
                      <FaceIcon name={look.icon} size={14} />
                    </Diamond>
                    <span className={p.secText}>
                      <span className={p.secLabel}>{label}</span>
                      <b className={cx(p.secValue, st === 'todo' && !lockedResearch && p.todo)}>{value}</b>
                    </span>
                    {st === 'done' && <span className={p.change}>{tr.t('ui.cmd.change')}</span>}
                  </button>
                  {why && (
                    <p className={p.lost} role="status" data-unpicked="">
                      {why}
                    </p>
                  )}
                  {/* 연구 잠김(1년차 3월): 연구 단계를 건너뛰고 잠긴 까닭만 (Q2) */}
                  {lockedResearch && <p className={p.sub}>{tr.t('ui.cmd.research.closedSub')}</p>}
                  {sec.kind === 'research' && !closed && (
                    <p className={cx(p.sub, research.warn ? p.warn : undefined)} data-research-line="">
                      {research.text}
                      {research.leader && <span className={p.f1}> · {research.leader}</span>}
                    </p>
                  )}
                  {sec.id === 'food' && plan.foodNotes.map((n, i) => <Note key={n.text} note={n} cls={i > 0 ? p.f2 : undefined} />)}
                  {sec.id === 'village' && pickedVillage && byId.get(pickedVillage)?.category === 'research' && boost && <p className={cx(p.sub, p.warn)}>{boost}</p>}
                </section>
              );
            })}
          </div>
          <div className={p.foot}>
            <LaborBar view={labor} />
            {forecast && <span className={cx(p.forecast, p.f2)}>{forecast}</span>}
          </div>
        </div>
      </Panel>
      {error && (
        <p className={p.error} role="alert">
          {error}
        </p>
      )}
      <BigButton
        buttonRef={goRef}
        title={ready ? tr.t(seasonTurn ? 'ui.cmd.go.season' : 'ui.cmd.go.month') : tr.t('ui.cmd.next', { name: labelOf(todo!) })}
        sub={ready ? goText(tr, def, state) : tr.t('ui.cmd.count', count)}
        onClick={goAction}
        disabled={ready && !!error}
        data-go={ready ? 'send' : todo!}
      />
      {stage}
    </>
  );
}

/**
 * 연구 카드 그림: 야영지 둘레 땅 띠 위에 그 칸의 그림을 마름모에 (새 그림 없음). "쉰다"는 불.
 * S3-C-1-2: 아이콘이 먼저 보이게 — 마름모 76 · 아이콘 46, 갈래 색(발전 나무의 --br-<갈래>), 땅 띠는 흐리게 뒤로.
 * 줄임 단계에서도 아이콘은 줄이지 않는다(연구 카드 그림 칸의 가장 작은 높이, choiceCard.module.css).
 */
function ResearchArt({ def, state, id }: { def: ChapterDefinition; state: GameState; id: string }) {
  const season = monthDef(def, state).season;
  const branch = techView(def, state).cells.find((c) => c.id === id)?.branch;
  return (
    <>
      <span className={p.artStrip}>
        <StripArt state={state} spec={{ season, box: stripCrop(state, 'early', null, 300), shelter: state.shelter?.kind ?? 'tent' }} />
      </span>
      <span className={p.artIcon} style={{ ['--bc' as string]: branch ? `var(--br-${branch}, var(--bronze))` : 'var(--cta)' }} data-research-icon={branch ?? 'rest'}>
        <Diamond size={76} state="target" tone="growth">
          {id === 'rest' ? <FaceIcon name="flame" size={34} /> : <CellIcon id={id} size={46} />}
        </Diamond>
      </span>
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
function Note({ note, cls }: { note: Chip; cls?: string }) {
  const tr = useT();
  const [open, setOpen] = useState(false);
  const c = cx(p.note, note.tone === 'warn' && p.warn, note.tone === 'good' && p.good, cls);
  if (!note.detail?.length) return <p className={c}>{note.text}</p>;
  return (
    <div className={cx(p.noteWrap, cls)}>
      <button type="button" className={cx(c, p.noteBtn)} aria-expanded={open} onClick={() => setOpen((x) => !x)} data-note-detail="">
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

/** "발전 나무에서 보기"로 열 칸: 고른 연구 카드의 칸 (쉰다면 없음 — 나무가 목표 칸을 고른다) */
export function researchFocus(cards: readonly { id: string; selected: boolean }[]): string | undefined {
  const c = cards.find((x) => x.selected);
  return c && c.id !== 'rest' ? c.id : undefined;
}
