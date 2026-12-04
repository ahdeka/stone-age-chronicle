// 진행 화면에서 결정(중순 사건 · 계승 · 애도 · 남은 고기 처리)을 여는 곳 하나 (S3-B-d-2, docs/plan/s3-ui-b.md §2.2).
// 진행 화면은 결정을 직접 그리지 않고 이 파일의 두 가지만 쓴다:
//   useDecisionOpen — 사건 직전 문장 · "결정이 필요하다" 띠가 뜬 뒤 decideOpen × 속도 배율 뒤에 저절로 연다(지금 규칙).
//   DecisionView    — 결정 화면. d에서는 예전 결정 팝업(DecisionPopup)을 연다. e에서 사건 화면(EventView)으로 이것만 바꾼다.
// 남은 고기 처리도 같은 길이다 (decisionModel이 사건과 같은 모델로 만든다).

import { useEffect, useState } from 'react';
import type { Command } from '../../engine';
import { DecisionPopup, type DecisionModel } from '../components/Decision';
import { decisionOpenDelay } from '../progressSummary';
import { PROGRESS_TIMING } from '../timing';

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
    const ms = decisionOpenDelay({ waiting: true, textDone, hold, base: PROGRESS_TIMING.decideOpen, mul });
    if (ms === null) return;
    const t = setTimeout(() => setOpen(true), ms);
    return () => clearTimeout(t);
  }, [key, textDone, hold, mul]);
  return [open, setOpen];
}

/** 결정 화면 (d: 예전 팝업 · e: 사건 화면으로 바꿀 자리) */
export function DecisionView({ model, open, setOpen, send }: { model: DecisionModel; open: boolean; setOpen: (v: boolean) => void; send: (c: Command) => void }) {
  return <DecisionPopup model={model} open={open} setOpen={setOpen} send={send} />;
}
