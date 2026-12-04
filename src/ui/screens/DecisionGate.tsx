// 진행 화면에서 결정(중순 사건 · 계승 · 애도 · 남은 고기 처리)을 여는 곳 하나 (S3-B-d-2, docs/plan/s3-ui-b.md §2.2).
// 진행 화면은 결정을 직접 그리지 않고 이 파일의 두 가지만 쓴다:
//   useDecisionOpen — 사건 직전 문장 · "결정이 필요하다" 띠가 뜬 뒤 decideOpen × 속도 배율 뒤에 저절로 연다(지금 규칙).
//   DecisionView    — 결정 화면 = 사건 화면(EventView, S3-B-e). 명령 화면의 월초 사건도 같은 것을 연다.
// 남은 고기 처리도 같은 길이다 (decisionModel이 사건과 같은 모델로 만든다).

import { useEffect, useState } from 'react';
import type { ChapterDefinition, Command, GameState } from '../../engine';
import type { DecisionModel } from '../components/Decision';
import { decisionOpenDelay } from '../progressSummary';
import { PROGRESS_TIMING } from '../timing';
import { EventView } from './EventView';
import { devEventOpen } from '../dev/stage';

/**
 * 결정 창이 열렸는가. model이 없으면 늘 닫힘. textDone(그 단계 글이 다 나옴) 뒤 decideOpen × mul ms에 연다.
 * hold(개발용 단계 세우기)면 저절로 열지 않는다. 사용자가 닫으면 다시 열 때까지 닫힌 채(결정 띠 · "결정하기"로 다시 연다).
 */
export function useDecisionOpen(model: DecisionModel | undefined, textDone: boolean, hold: boolean, mul: number): [boolean, (v: boolean) => void] {
  const [open, setOpen] = useState(false);
  const key = model?.key;
  useEffect(() => {
    if (!key) {
      setOpen(false);
      return;
    }
    // 개발용 ?event=1: 세워 둔 단계에서도 바로 연다 (캡처 · 측정)
    const ms = devEventOpen() ? 0 : decisionOpenDelay({ waiting: true, textDone, hold, base: PROGRESS_TIMING.decideOpen, mul });
    if (ms === null) return;
    const t = setTimeout(() => setOpen(true), ms);
    return () => clearTimeout(t);
  }, [key, textDone, hold, mul]);
  return [open, setOpen];
}

/** 결정 화면 = 사건 화면 (S3-B-e). 닫으면(앞 글 다시 보기) 부르는 화면이 그대로 보이고, 결정 띠 · 결정하기로 다시 연다 */
export function DecisionView({ def, state, model, open, setOpen, send }: { def: ChapterDefinition; state: GameState; model: DecisionModel; open: boolean; setOpen: (v: boolean) => void; send: (c: Command) => void }) {
  return <EventView def={def} state={state} model={model} open={open} setOpen={setOpen} send={send} />;
}
