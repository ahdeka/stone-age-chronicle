// 진행 화면 (B안 「부족의 땅」, S3-B-d-1). docs/plan/s3-ui-b.md §2 ProgressView · §2.2 · §7.
// 바탕은 땅 그림(LandMap, 명령 화면보다 한 단계 더 물러남): 고른 식량 전략의 경로와 진행 중 무리 표식.
// 왼쪽 이야기 패널(StoryPanel): 단계마다 덩이 하나 — 지금 단계는 머리에 단계 띠 그림(StageStrip) + 소제목(타자) + 본문,
// 지난 단계는 한 줄 회고로 접힌다(누르면 펼침). 글 노드는 지우거나 다시 만들지 않는다: 같은 열쇠, 접힘은 클래스 · 높이로.
// 지금 단계만 타이핑하고, 안쪽 스크롤은 이 칸에만 (새 글을 따라 내려가고, 위로 올려 읽는 중이면 "새 글 아래에 있음").
// 계절 턴 서술에는 수치가 없다(seasonProgressLines). 지표(상단 띠)는 계절 초 / 달 초 기준 그대로.
// 오른쪽 기둥(S3-B-d-2): 단계 띠(StageTrail, 단계 이름을 말로 — 지난 것 흐림 · 지금 것 강조) · 명령 요약(OrderSummary,
// 이번 턴 명령 셋 + "계절 초부터 지금까지" — 글이 다 나온 단계의 끝 값까지만) · 아래 버튼(일시정지 · 글 바로 보기 / 결과 보기).
// 결정(중순 사건 · 남은 고기)은 DecisionGate 한 곳에서 사건 화면(EventView)으로 연다. 열린 동안 이 화면의 패널은 숨긴다(지우지 않음).
// 흐름(자동 진행 · 일시정지 · 다음 단계 · 결과 보기 · 결정)은 flow.ts 그대로.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactElement, type WheelEvent } from 'react';
import { calendarDate, monthDef, researchClosed, type ChapterDefinition, type Command, type GameState, type PhaseReport } from '../../engine';
import { Caret } from '../components/bits';
import { decisionModel } from '../components/Decision';
import { TopBand } from '../b/TopBand';
import { LandMap, type PartyMark } from '../b/LandMap';
import { crewIcon, planRoute } from '../b/landMarks';
import { LAYOUT, progressVars } from '../b/layout';
import { BigButton, Panel } from '../b/parts';
import { reportEvent, StageStrip, stripCrop, type StripSlot } from '../b/StageStrip';
import { devFill, devStage, fillText } from '../dev/stage';
import { autoAdvanceDue, autoWait, canPause, progressAction, resultWaitFraction } from '../flow';
import { alertWhat, groupAlerts, kg, personText, phaseHead } from '../format';
import { typedLines, typeSchedule, useClock } from '../hooks/useClock';
import { useInView } from '../hooks/useInView';
import { useMaxHeight, useTight } from '../hooks/useTight';
import { useT } from '../i18n';
import { useMotion } from '../motion';
import { orderTotals, signedText, stageTrail } from '../progressSummary';
import { cellName } from '../techText';
import { paragraphs, phaseRecap, planPolicies, seasonProgressLines, type Para } from '../story';
import { AUTO_DELAY_MS, PROGRESS_TIMING } from '../timing';
import { DecisionView, useDecisionOpen } from './DecisionGate';
import p from './progress.module.css';

interface Props {
  def: ChapterDefinition;
  state: GameState;
  /** 지금 보고 있는 보고 번호 (그 앞의 단계는 위에 접혀 있다) */
  index: number;
  onNext: () => void;
  send: (c: Command) => void;
  /** 자동 진행 일시정지 (한 턴 동안 유지된다) */
  paused?: boolean;
  setPaused?: (p: boolean) => void;
}

/** 바닥에서 이만큼 안쪽이면 "바닥에 있다"(새 글을 따라간다)고 본다 */
const FOLLOW_SLACK_PX = 40;
/** 휠 · 터치 · 끌기 · 키 뒤 이 시간(ms) 안의 위로 스크롤만 사용자의 다시 읽기로 센다 (S3-C-4 일시정지) */
const USER_SCROLL_MS = 800;
/** 단계 띠 그림 높이: 보통 · 낮은 화면(높이 760 아래) · 더 낮은 화면(680 아래, 1366×650) */
export const STRIP_H = { normal: 108, tight: 72, short: 56 } as const;

const isPhase = (r: PhaseReport) => r.slot === 'early' || r.slot === 'mid' || r.slot === 'late';

export function ProgressView({ def, state, index, onNext, send, paused = false, setPaused }: Props) {
  const tr = useT();
  const { progressMul: pm, settings, reduced } = useMotion();
  const tight = useTight();
  const short = useMaxHeight(LAYOUT.shortH);
  const reports = state.work.reports;
  const report = reports[index] as PhaseReport | undefined;
  const isLast = index === reports.length - 1;
  const nextReport = reports[index + 1];
  const seasonTurn = state.work.turn.kind === 'season';

  // 이 턴에 지금까지 나온 단계 (지난 단계는 전문 그대로, 지금 단계는 타이핑)
  // 계절 턴은 진행 서술에 수치를 넣지 않는다 (수치 없는 변형, 단계마다 배급 줄 하나, §B2.3)
  const phases = useMemo(() => {
    const shown = reports.slice(0, index + 1).filter(isPhase);
    const lines = seasonTurn ? seasonProgressLines(tr, shown.map((r) => r.lines)) : shown.map((r) => r.lines);
    return shown.map((r, i) => {
      // 개발용 ?fill=N: 단계마다 N자 시험 글 한 문단 (측정용, 빌드에서는 늘 null)
      const fill = devFill();
      const paras = fill ? [{ text: fillText(fill) }] : paragraphs(tr, def, state, lines[i]!);
      return { report: r, head: phaseHead(tr, def, state, r.slot, r.month), paras, recap: phaseRecap(tr, def, state, paras, r.lines) };
    });
  }, [reports, index, tr, def, state, seasonTurn]);
  const current = report && isPhase(report) ? phases[phases.length - 1] : undefined;
  // 지금 단계의 타이핑: 소제목 → 문단들 (소제목도 글처럼 이어서 나타난다)
  const texts = current ? [current.head, ...current.paras.map((x) => x.text)] : [];
  const perChar = PROGRESS_TIMING.perChar * pm;
  const sched = typeSchedule(texts, { startAt: PROGRESS_TIMING.startAt * pm, perChar, gap: PROGRESS_TIMING.paraGap * pm });
  const end = sched.end;

  // 결정 (중순 사건, 남은 고기): 이 단계의 글이 다 나온 뒤에 띠 → 사건 화면
  const model = isLast && state.step === 'decision' ? decisionModel(tr, def, state) : undefined;

  // 자동 진행: 서술이 보일 때 타이핑을 시작하고, 끝나면 잠시 쉰 뒤 다음 단계로
  // (결정과 마지막 단계 끝 — 결과 앞 — 에서는 멈춘다)
  const key = `${state.turn}-${index}`;
  const storyRef = useRef<HTMLDivElement>(null);
  // 이야기 칸은 한 턴 내내 같은 칸이라 한 번 보이면 된다 (단계마다 다시 재지 않는다)
  const inView = useInView(storyRef, state.turn);
  // 개발 모드 ?stage=: 그 단계에 세워 둔다 (자동 진행 · 결정 팝업 저절로 열기 끔, 캡처용)
  const hold = devStage() !== null;
  const auto = !settings.stepByStep && !hold;
  const hasNext = !!nextReport && isPhase(nextReport);
  const toResult = !model && (!nextReport || nextReport.slot === 'settlement');
  // 마지막 단계 끝도 저절로 정산판으로 (S3-C-4): 같은 규칙, 기다리는 시간만 × RESULT_WAIT_MUL
  const pausable = canPause(auto, hasNext, !!model, toResult);
  const delay = AUTO_DELAY_MS[settings.autoDelay] * pm;
  const clock = useClock(end, key, {
    hold: !inView || (paused && pausable),
    // 결정을 기다리는 동안 시간이 쌓이면 결정 뒤 이어지는 글이 한꺼번에 나와 버린다
    stopAtEnd: !!model,
    tail: pausable ? autoWait(delay, toResult && !hasNext) : 0,
  });
  // 단계가 바뀌어도 화면은 그대로 남으므로, 자동 넘김 표시는 단계마다 새로
  const advanced = useRef<string | null>(null);
  useEffect(() => {
    if (advanced.current === key) return;
    if (autoAdvanceDue({ auto, paused, hasNext, toResult, deciding: !!model, run: clock.run, end, delay })) {
      advanced.current = key;
      onNext();
    }
  }, [auto, paused, hasNext, toResult, model, clock.run, end, delay, onNext, key]);
  const typed = typedLines(texts, sched, clock.elapsed, perChar);

  // 결정 띠가 뜬 뒤 잠시 있다가 결정 창을 연다 (결정을 기다리는 곳이라 늘 자동으로 연다, DecisionGate)
  const deciding = !!model && clock.done;
  const [open, setOpen] = useDecisionOpen(model, clock.done, hold, pm);

  const action = progressAction({ done: clock.done, deciding: !!model, toResult, hasNext, auto });
  const act = useCallback(() => {
    if (action === 'skip') clock.skip();
    else if (action === 'decide') setOpen(true);
    else if (action === 'result' || action === 'nextPhase') onNext();
  }, [action, clock, onNext]);

  // 키보드: Space/Enter = 아래 버튼과 같다 (글 바로 보기 / 결정하기 / 결과 보기). 버튼 위에서는 그 버튼이 받는다(접힌 단계 펼치기)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (open || (e.key !== ' ' && e.key !== 'Enter')) return;
      if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement) return;
      e.preventDefault();
      act();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [act, open]);

  // 지난 단계 펼치기 (누르면 · Enter). 펼친 것은 이 턴 동안 그대로
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = (slot: string) =>
    setExpanded((s) => {
      const n = new Set(s);
      if (n.has(slot)) n.delete(slot);
      else n.add(slot);
      return n;
    });

  // ── 이야기 칸 따라가기 ──
  // 바닥 근처에 있으면 새 글을 따라 내려간다. 사용자가 위로 올려 읽고 있으면 따라가지 않고 버튼을 띄운다.
  const follow = useRef(true);
  const lastHeight = useRef(0);
  const programmatic = useRef(0);
  const [newBelow, setNewBelow] = useState(false);
  const toBottom = useCallback(
    (smooth: boolean) => {
      const el = storyRef.current;
      if (!el) return;
      programmatic.current = performance.now();
      el.scrollTo({ top: el.scrollHeight, behavior: smooth && !reduced ? 'smooth' : 'auto' });
      follow.current = true;
      setNewBelow(false);
    },
    [reduced],
  );
  // 그릴 때마다 이야기 칸 높이를 보고, 늘었으면 따라가거나 버튼을 띄운다 (지난 단계가 접혀 줄어든 높이도 기억한다)
  useLayoutEffect(() => {
    const el = storyRef.current;
    if (!el) return;
    const h = el.scrollHeight;
    const grew = h > lastHeight.current;
    lastHeight.current = h;
    if (!grew || h <= el.clientHeight + 1) return;
    if (follow.current) toBottom(true);
    else setNewBelow(true);
  });
  // 사용자가 이야기 칸을 위로 올려 다시 읽으면 이 턴의 자동 넘어감을 일시정지로 (S3-C-4, 일시정지 버튼과 같은 상태).
  // 사용자의 손이 닿은 직후(휠 · 터치 · 끌기 · 키)의 위로 스크롤만 센다 — 따라가기 · 맨 위로 올리기 · 접힘으로 줄어든 높이는 세지 않는다
  const userIntent = useRef(0);
  const lastTop = useRef(0);
  const markIntent = () => {
    userIntent.current = performance.now();
  };
  const onScroll = () => {
    const el = storyRef.current;
    if (!el) return;
    const up = el.scrollTop < lastTop.current - 1;
    lastTop.current = el.scrollTop;
    if (up && pausable && !paused && setPaused && performance.now() - userIntent.current < USER_SCROLL_MS) setPaused(true);
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < FOLLOW_SLACK_PX;
    if (atBottom) {
      follow.current = true;
      setNewBelow(false);
      return;
    }
    // 따라 내려가는 부드러운 스크롤 도중의 위치는 사용자의 뜻이 아니다
    if (performance.now() - programmatic.current < 600) return;
    follow.current = false;
  };
  // 위로 굴리면 곧바로 따라가기를 멈춘다 (부드러운 스크롤 도중이라도)
  const onWheel = (e: WheelEvent) => {
    if (e.deltaY < 0) {
      programmatic.current = 0;
      follow.current = false;
      markIntent();
    }
  };

  if (!report) return null;

  // 땅 위 경로와 무리: 고른 식량 전략(큰 일이면 큰 일)의 도착점, "사냥대 6명 · 로칸" (이끄는 사람이 없으면 "6명")
  const route = planRoute(def, state);
  const leader = route?.leaderId ? state.people[route.leaderId] : undefined;
  const crewLabel = route && tr.has(`policy.${route.policyId}.crewLabel`) ? tr.t(`policy.${route.policyId}.crewLabel`) : undefined;
  const partyText =
    route && route.crew > 0
      ? leader
        ? crewLabel
          ? tr.t('ui.land.party.crewLed', { label: crewLabel, n: route.crew, leader: personText(tr, state, leader, def) })
          : tr.t('ui.land.party.led', { n: route.crew, leader: personText(tr, state, leader, def) })
        : tr.t('ui.land.party', { n: route.crew })
      : undefined;
  // 무리 아이콘 (S3-C-2-2): 범주 아이콘 + 숫자, 글은 정보창 · 화면 읽기에
  const party: PartyMark | undefined = route && partyText ? { text: partyText, n: route.crew, icon: crewIcon(def, route.policyId) } : undefined;
  const season = monthDef(def, state).season;
  // 단계 띠 그림: 그 단계의 달의 계절, 자르는 자리는 단계마다 (초입 = 야영지 · 한가운데 = 도착지나 사건 장소 · 끝자락 = 둘 다, stripCrop)
  const stripSeason = (r: PhaseReport) => (r.month !== undefined ? calendarDate(def, state, r.month).season : season);
  const stripH = short ? STRIP_H.short : tight ? STRIP_H.tight : STRIP_H.normal;

  // 패널 머리: "봄의 기록" / "3월의 기록" + 이번 턴 명령 이름
  const title = seasonTurn
    ? tr.t('ui.progress.title.season', { season: tr.t(`season.${calendarDate(def, state, state.work.turn.firstMonth).season}`) })
    : tr.t('ui.progress.title.month', { num: calendarDate(def, state, state.month).number });
  const planLine = planPolicies(def, state)
    .map((x) => tr.t(`policy.${x.id}.name`))
    .join(' · ');

  const para = (x: Para, i: number, text: string, typing: boolean) => (
    // 이름표는 문단 앞에 붙여 쓴다
    <p key={i} className={p.para}>
      {x.label && <span className={x.lead ? p.leadLabel : p.paraLabel}>{x.label}</span>}
      {text}
      {typing && <Caret />}
    </p>
  );
  const alertLines = (r: PhaseReport) =>
    r.alerts.length > 0 && (
      <ul className={p.alerts}>
        {groupAlerts(tr, state, r.alerts).map(({ alert: a, name }, i) => {
          const what = alertWhat(tr, a);
          return (
            <li key={i} className={a.kind === 'healed' || a.kind === 'returned' ? p.alertGood : p.alert}>
              {tr.t(`alert.${a.kind}`, { name, what })}
            </li>
          );
        })}
      </ul>
    );

  const button = (() => {
    switch (action) {
      case 'skip':
        return (
          <button type="button" className={p.btn} onClick={act}>
            {tr.t('ui.progress.skip')}
          </button>
        );
      case 'decide':
        return (
          <button type="button" className={`${p.btn} ${p.btnMain}`} onClick={act}>
            {tr.t('ui.next.decide')}
          </button>
        );
      case 'result':
        // 턴 끝 (S3-C-2-3, 후기 "결과 보기 버튼이 작고 턴이 끝났다는 표시가 없다"): 끝 한 줄 + 상황 화면과 같은 큰 버튼, 서서히 나타남.
        // 화면 구조는 C-4(진행 화면 정리)에서 다시 정한다
        return (
          <div className={p.end} data-progress-end="">
            <p className={p.endLine} role="status">
              {tr.t(seasonTurn ? 'ui.progress.end.season' : 'ui.progress.end.month')}
            </p>
            <BigButton
              title={tr.t('ui.progress.result')}
              onClick={act}
              autoFocus
              icon="flame"
              data-progress-result=""
              // 저절로 넘어가기까지 남은 시간 (S3-C-4): 막대가 차오름, 움직임 줄이기면 막대 대신 짧은 글. 일시정지면 막대가 멈춤
              {...(pausable ? (reduced ? (paused ? {} : { sub: tr.t('ui.progress.autoSoon') }) : { meter: resultWaitFraction(clock.run, end, delay), meterPaused: paused }) : {})}
            />
          </div>
        );
      case 'nextPhase':
        return (
          <button type="button" className={`${p.btn} ${p.btnMain}`} onClick={act}>
            {tr.t('ui.progress.nextPhase')}
          </button>
        );
      default:
        return (
          <button type="button" className={p.btn} disabled>
            {tr.t('ui.progress.skip')}
          </button>
        );
    }
  })();

  // 단계 덩이들. 지금 단계 앞에 띠 그림(같은 열쇠 — 단계가 바뀌어도 다시 만들지 않고 자리만 옮긴다)
  const items: ReactElement[] = [];
  const strip = (r: PhaseReport) => (
    <div key="strip" className={p.stripWrap} aria-hidden="true">
      <StageStrip
        state={state}
        spec={{ season: stripSeason(r), box: stripCrop(state, r.slot as StripSlot, route?.target ?? null, stripH, reportEvent(r)), shelter: state.shelter?.kind ?? 'tent' }}
        height={stripH}
        scene={r.scene}
      />
    </div>
  );
  phases.forEach((ph, i) => {
    // 지난 단계와 지금 단계는 같은 틀(같은 자리, 같은 열쇠)로 그린다: 지금 단계가 지난 단계가 되어도
    // 글과 칸이 새로 그려지지 않는다. 접힘은 클래스 · 높이로만
    const live = ph === current;
    const [head, ...body] = live ? typed : [];
    // 지금 단계: 소제목이 나오기 시작할 때 덩이가 생긴다 (빈 덩이가 먼저 자리를 차지하지 않게). 띠 그림은 그 앞에 늘 있다
    if (i === phases.length - 1) items.push(strip(ph.report));
    if (live && !head) return;
    const past = !live;
    const folded = past && !expanded.has(ph.report.slot);
    const finished = past || clock.done;
    const lines = live ? body.map((t, j) => ({ x: ph.paras[j] ?? { text: '' }, text: t.text, typing: t.typing })) : ph.paras.map((x) => ({ x, text: x.text, typing: false }));
    items.push(
      <article key={ph.report.slot} className={`${p.phase} ${live ? p.live : ''} ${folded ? p.folded : ''}`} data-phase={ph.report.slot} {...(folded ? { 'data-folded': '' } : {})} {...(live ? { 'data-live': '' } : {})}>
        <h2 className={p.phaseHead}>
          <button
            type="button"
            className={p.headBtn}
            disabled={live}
            {...(past ? { 'aria-expanded': !folded } : {})}
            // 접힌 회고 한 줄은 말줄임으로 줄어들 수 있다: 화면 읽기에는 소제목 · 온전한 회고 문장 · 펼치기를 그대로
            {...(past ? { 'aria-label': tr.t('ui.progress.fold.aria', { head: ph.head, recap: ph.recap, act: tr.t(folded ? 'ui.progress.fold.open' : 'ui.progress.fold.close') }) } : {})}
            onClick={(e) => {
              e.stopPropagation();
              toggle(ph.report.slot);
            }}
          >
            <span className={p.headText}>
              {live ? head!.text : ph.head}
              {live && head!.typing && <Caret />}
            </span>
            {ph.report.tier && finished && <span className={p.tier}>{tr.t(`tier.${ph.report.tier}`)}</span>}
            {past && (
              <span className={p.recap} title={ph.recap} data-recap="">
                {ph.recap}
              </span>
            )}
            {past && <span className={p.foldHint}>{tr.t(folded ? 'ui.progress.fold.open' : 'ui.progress.fold.close')}</span>}
          </button>
        </h2>
        <div className={p.body}>
          <div className={p.bodyInner}>
            {lines.map((l, j) => para(l.x, j, l.text, l.typing))}
            {finished && alertLines(ph.report)}
          </div>
        </div>
      </article>,
    );
  });

  return (
    <div className={p.screen} style={progressVars()} data-screen="progress" data-turn={state.work.turn.kind} {...(tight ? { 'data-tight': '' } : {})} {...(model && open ? { 'data-event-open': '' } : {})}>
      <LandMap state={state} season={season} def={def} route={route?.target ?? null} {...(party ? { party } : {})} frame="progress" bare={!!model && open} />
      <TopBand def={def} state={state} mode="start" />

      <Panel className={p.story} label={title}>
        <header className={p.head}>
          <h1 className={p.title}>{title}</h1>
          <span className={p.planLine}>{planLine}</span>
        </header>
        <div ref={storyRef} className={p.scroll} aria-live="polite" onClick={clock.skip} onScroll={onScroll} onWheel={onWheel} onPointerDown={markIntent} onTouchMove={markIntent} onKeyDown={markIntent} data-fit="story">
          {items}

          {/* 화면 읽기용 지금 단계 전문: 타이핑 전에도 있다. 칸 밖으로 빠져 있어 자리를 차지하지 않는다 */}
          <div className="visually-hidden">{texts.join(' ')}</div>

          {deciding && (
            <button type="button" className={p.decide} onClick={() => setOpen(true)}>
              <span className={p.decideMark} aria-hidden="true" />
              {tr.t('ui.progress.decideAuto')}
            </button>
          )}
        </div>

        {newBelow && (
          <button type="button" className={p.newBelow} onClick={() => toBottom(true)}>
            {tr.t('ui.progress.newBelow')}
          </button>
        )}
      </Panel>

      <div className={p.right}>
        <StageTrail def={def} state={state} index={index} />
        <OrderSummary def={def} state={state} index={index} liveDone={clock.done} />
        <div className={p.foot}>
          {pausable && setPaused && (
            <button type="button" className={p.btn} aria-pressed={paused} onClick={() => setPaused(!paused)}>
              {tr.t(paused ? 'ui.resume' : 'ui.pause')}
            </button>
          )}
          {button}
        </div>
      </div>

      {model && <DecisionView def={def} state={state} model={model} open={open} setOpen={setOpen} send={send} />}
    </div>
  );
}

/** 단계 띠 (오른쪽 위): 단계 이름을 말로. 지난 것은 흐리게(화면 읽기에는 "완료"), 지금 것은 강조. 화살표 · 체크 기호 없음 */
function StageTrail({ def, state, index }: { def: ChapterDefinition; state: GameState; index: number }) {
  const tr = useT();
  const season = state.work.turn.kind === 'season';
  const items = stageTrail(state, index);
  const name = (slot: string) => (slot === 'settlement' ? tr.t(season ? 'ui.stage.trail.settlement' : 'ui.phase.settlement') : tr.t(season ? `ui.stage.${slot}` : `ui.phase.${slot}`));
  const sub = (slot: string, month?: number) => {
    if (slot === 'settlement') return '';
    if (season) return month !== undefined ? tr.t('ui.trail.month', { num: calendarDate(def, state, month).number }) : '';
    return tr.t(`ui.trail.days.${slot}`);
  };
  return (
    <Panel className={p.trail} label={tr.t(season ? 'ui.steps.season' : 'ui.steps')}>
      <ol className={p.trailList} data-trail="">
        {items.map((x) => (
          <li key={x.slot} className={`${p.trailItem} ${x.mark === 'past' ? p.trailPast : x.mark === 'now' ? p.trailNow : p.trailNext}`} {...(x.mark === 'now' ? { 'aria-current': 'step' as const } : {})} data-mark={x.mark}>
            <span className={p.trailDot} aria-hidden="true" />
            <span className={p.trailName}>{name(x.slot)}</span>
            <span className={p.trailSub}>{sub(x.slot, x.month)}</span>
            {x.mark === 'past' && <span className="visually-hidden">{tr.t('ui.trail.done')}</span>}
          </li>
        ))}
      </ol>
    </Panel>
  );
}

/**
 * 명령 요약 (오른쪽): 이번 턴 명령 셋(연구 · 식량 · 마을 일)과 "계절 초부터 지금까지"(1년차 "달 초부터 지금까지").
 * 값은 글이 다 나온 단계 보고의 끝 값까지만(orderTotals) — 지금 단계 글보다 숫자가 앞서지 않는다. 변화는 부호 + 색.
 */
function OrderSummary({ def, state, index, liveDone }: { def: ChapterDefinition; state: GameState; index: number; liveDone: boolean }) {
  const tr = useT();
  const season = state.work.turn.kind === 'season';
  const plan = state.work.plan;
  const major = plan.find((x) => x.slot === 'major');
  const food = major ?? plan.find((x) => x.slot === 'food');
  const village = plan.find((x) => x.slot === 'village');
  const target = state.research.target;
  const research = researchClosed(def, state) ? tr.t('ui.cmd.research.closed') : !target ? tr.t('ui.cmd.research.none') : target === 'rest' ? tr.t('ui.cmd.research.rest') : cellName(tr, target);
  const orders: { kind: string; label: string; value: string }[] = [
    { kind: 'research', label: tr.t('ui.cmd.research'), value: research },
    { kind: 'food', label: tr.t('ui.cmd.food'), value: food ? tr.t(`policy.${food.bound.policyId}.name`) : tr.t('ui.cmd.none') },
    { kind: 'village', label: tr.t('ui.cmd.village'), value: major ? tr.t('ui.cmd.majorHolds') : village ? tr.t(`policy.${village.bound.policyId}.name`) : tr.t('ui.cmd.none') },
  ];
  const t = orderTotals(state, index, liveDone);
  const rows = [
    { key: 'food', label: tr.t('res.food'), value: kg(t.food.value), delta: t.food.delta, unit: 'kg' },
    { key: 'firewood', label: tr.t('res.firewood'), value: kg(t.firewood.value), delta: t.firewood.delta, unit: 'kg' },
    { key: 'people', label: tr.t('ui.order.people'), value: tr.t('ui.top.people', { n: t.people.value }), delta: t.people.delta, unit: '' },
  ];
  return (
    <Panel className={p.order} label={tr.t(season ? 'ui.cmd.title.season' : 'ui.cmd.title.month')}>
      <h2 className={p.orderHead}>{tr.t(season ? 'ui.cmd.title.season' : 'ui.cmd.title.month')}</h2>
      <ul className={p.orderList}>
        {orders.map((o) => (
          <li key={o.kind} className={p.orderRow} data-order={o.kind}>
            <span className={p.orderLabel}>{o.label}</span>
            <span className={p.orderValue}>{o.value}</span>
          </li>
        ))}
      </ul>
      <h3 className={p.orderHead}>{tr.t(season ? 'ui.order.since.season' : 'ui.order.since.month')}</h3>
      <ul className={p.orderList} data-order-totals={t.counted}>
        {rows.map((r) => (
          <li key={r.key} className={p.totalRow} data-total={r.key}>
            <span className={p.orderLabel}>{r.label}</span>
            <span className={p.totalValue}>{r.value}</span>
            <span className={`${p.totalDelta} ${Math.round(r.delta) > 0 ? p.up : Math.round(r.delta) < 0 ? p.down : ''}`}>
              {signedText(r.delta)}
              {r.unit && Math.round(r.delta) !== 0 ? r.unit : ''}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
