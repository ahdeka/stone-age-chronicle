// 한 달의 화면 흐름: 월초 상황 화면 → (전략 확정) → 진행 화면(상순 → 중순 → 하순) → 이달의 결과 → 다음 달 상황 화면
// 1년차 2월 정산판 다음에는 넘어가기 화면(S3-B-g-2)을 한 번 보이고 다음 턴으로 간다 (화면 상태뿐, 엔진 명령은 예전과 같음).
// 엔진은 다음 결정 지점까지 미리 계산해 두고, 이 화면이 보고(work.reports)를 하나씩 보여 준다.

import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { reduce, type ChapterDefinition, type Command, type GameState } from '../../engine';
import { DebugPanel } from '../components/DebugPanel';
import type { BandMode } from '../b/TopBand';
import { TechBoard } from './TechBoard';
import { TreeContext, type TreeApi } from '../tree';
import { screenKey } from '../flow';
import { devEndingOpen, devSituationTab, devStageView, devTreeFocus, devYearOpen } from '../dev/stage';
import { EndingScreen } from './EndingScreen';
import { isYearTurn, YearTurnScreen } from './YearTurnScreen';
import { ProgressView } from './ProgressView';
import { SettlementBoard } from './SettlementBoard';
import { SituationScreen, type SituationTab } from './SituationScreen';

interface Props {
  def: ChapterDefinition;
  state: GameState;
  onChange: (s: GameState) => void;
  onQuit: () => void;
}

/** 지금 단계에서 상황 화면을 보여 줄 차례인가 (방침 선택 전, 또는 월초 사건) */
function situationTime(s: GameState): boolean {
  if (s.step === 'policy') return true;
  return s.step === 'decision' && s.work.decision?.kind === 'event' && s.work.decision.slot === 'briefing';
}

export function GameView({ def, state, onChange, onQuit }: Props) {
  // 진행 화면에서 보고 있는 보고 번호. 불러온 직후에는 마지막 보고부터
  // (개발 모드 ?stage=: 그 단계에서 시작, dev/stage.ts)
  const [view, setView] = useState<{ turn: number; index: number } | null>(() => devStageView(state));
  // 결말 화면 (개발용 ?ending=<결말 id>면 처음부터)
  const [showEnding, setShowEnding] = useState(devEndingOpen);
  // 넘어가기 화면을 보이는 턴 (1년차 2월 정산판의 큰 버튼 다음)
  // (개발용 ?year=1: 2월 정산판에 세웠으면 처음부터)
  const [yearTurn, setYearTurn] = useState<number | null>(() => (devYearOpen() && isYearTurn(def, state) ? state.turn : null));
  // 자동 진행 일시정지: 한 턴 동안 유지하고 새 턴에는 풀린다 (계절 턴은 턴 안에서 달이 바뀐다)
  const [pausedTurn, setPausedTurn] = useState<number | null>(null);
  const paused = pausedTurn === state.turn;
  const setPaused = useCallback((p: boolean) => setPausedTurn(p ? state.turn : null), [state.turn]);
  // 상황 화면의 탭 (상황 · 사람들 · 기록). 발전 나무 탭의 띠에서도 고르므로 여기서 정한다. 새 턴에는 상황으로
  const [sitTab, setSitTab] = useState<{ turn: number; tab: SituationTab }>(() => ({ turn: state.turn, tab: devSituationTab() ?? 'situation' }));
  const situationTab = sitTab.turn === state.turn ? sitTab.tab : 'situation';
  const pickSituationTab = useCallback((tab: SituationTab) => setSitTab({ turn: state.turn, tab }), [state.turn]);
  // 발전 나무 탭 (S3-B-g-1): 화면 전체를 덮는 탭. 닫아도 아래 화면(명령판에서 고른 것 · 진행 위치)은 그대로다
  // (개발용 ?tree=<칸 id>|1: 처음부터 열림)
  const [tree, setTree] = useState<{ focus?: string } | null>(devTreeFocus);
  const treeApi = useMemo<TreeApi>(
    () => ({
      open: (focus) => setTree(focus ? { focus } : {}),
      close: () => setTree(null),
      isOpen: tree !== null,
    }),
    [tree],
  );
  // T로 연다 (닫기는 판이 받는다). 글 입력 중이나 단축키 조합은 건드리지 않는다
  useEffect(() => {
    if (tree) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === 't' || e.key === 'T' || e.key === 'ㅅ') {
        e.preventDefault();
        setTree({});
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tree]);

  // 디버그 패널 (개발 모드): 기본은 숨김, ?debug=1 또는 ` 키(Backquote)로 켜고 끈다 (2026-12-04 사용자)
  const [debug, setDebug] = useState(devDebugDefault);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Backquote' || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      e.preventDefault();
      setDebug((d) => !d);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const send = useCallback(
    (cmd: Command) => {
      const r = reduce(def, state, cmd);
      if (r.error) {
        console.warn(r.error);
        return;
      }
      if (cmd.type === 'choosePlan') setView({ turn: r.state.turn, index: 1 });
      if (cmd.type === 'nextMonth') setView(null);
      onChange(r.state);
    },
    [def, state, onChange],
  );

  useEffect(() => {
    if (view && view.turn !== state.turn) setView(null);
  }, [state.turn, view]);

  let body;
  let key: string;
  // 판 위 지표 바의 기준: 아래 화면과 같게 (월초 상황 = 지금 값, 진행 중 = 턴 초 기준, 정산판 = 턴 끝 값)
  let barMode: BandMode = 'live';
  if (showEnding && state.step === 'ended') {
    key = screenKey('ending', state.turn);
    body = <EndingScreen def={def} state={state} onQuit={onQuit} />;
  } else if (situationTime(state)) {
    key = screenKey('situation', state.turn);
    body = <SituationScreen def={def} state={state} send={send} tab={situationTab} onTab={pickSituationTab} />;
  }
  else {
    const last = state.work.reports.length - 1;
    const index = view && view.turn === state.turn ? Math.min(view.index, last) : last;
    const finish = () => {
      if (state.step === 'settlement' && isYearTurn(def, state) && yearTurn !== state.turn) setYearTurn(state.turn);
      else if (state.step === 'settlement') send({ type: 'nextMonth' });
      else if (state.step === 'ended') setShowEnding(true);
    };
    const onNext = () => {
      if (index < last) setView({ turn: state.turn, index: index + 1 });
      else finish();
    };
    // 정산 보고는 정산판(S3-B-f), 그 밖(상순·중순·하순)은 진행 화면. 넘어가기를 고른 턴이면 넘어가기 화면
    const result = state.work.reports[index]?.slot === 'settlement';
    const year = result && yearTurn === state.turn && state.step === 'settlement';
    // 진행 화면은 한 턴 동안 한 화면이다 (세 순 또는 세 단계가 서술 칸에 쌓인다, 4차 피드백)
    key = year ? `year-${state.turn}` : result ? screenKey('result', state.turn) : screenKey('progress', state.turn);
    barMode = result ? 'end' : 'start';
    body = year ? (
      <YearTurnScreen def={def} state={state} onNext={() => send({ type: 'nextMonth' })} />
    ) : result ? (
      <SettlementBoard def={def} state={state} onNext={finish} />
    ) : (
      <ProgressView key={key} def={def} state={state} index={index} onNext={onNext} send={send} paused={paused} setPaused={setPaused} />
    );
  }

  return (
    <TreeContext.Provider value={treeApi}>
      <ScrollTop screen={key} />
      {/* 나무 탭이 열린 동안 아래 화면은 고를 수 없게(화면 읽기 · 탭 키도) */}
      <div inert={tree !== null} style={{ display: 'contents' }}>
        {body}
      </div>
      {tree && (
        <TechBoard
          key={`${state.turn}-${tree.focus ?? ''}`}
          def={def}
          state={state}
          {...(tree.focus ? { focus: tree.focus } : {})}
          barMode={barMode}
          {...(situationTime(state) ? { tab: { active: situationTab, onPick: (id: string) => pickSituationTab(id as SituationTab) } } : {})}
          onClose={treeApi.close}
          {...(state.step === 'ended' ? {} : { send })}
        />
      )}
      {import.meta.env.DEV && debug && <DebugPanel def={def} state={state} onChange={onChange} />}
    </TreeContext.Provider>
  );
}

/** 개발 모드에서 디버그 패널을 처음부터 보일까 (?debug=1) */
function devDebugDefault(): boolean {
  return import.meta.env.DEV && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('debug') === '1';
}

/** 화면이 바뀌면(새 달, 진행 화면 진입, 순 바뀜, 이달의 결과) 스크롤을 맨 위로 올린다. 그려지기 전에 올려 깜빡이지 않게 */
function ScrollTop({ screen }: { screen: string }) {
  useLayoutEffect(() => {
    try {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    } catch {
      window.scrollTo(0, 0);
    }
  }, [screen]);
  return null;
}
