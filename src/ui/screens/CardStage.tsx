// 카드 판 (S3-C-1-1, docs/plan/s3-c.md §1.2 · §1.4): 상황 화면 위 층에서 한 칸씩 큰 카드로 고른다.
// 땅은 그대로(물러남), 왼쪽 기둥은 판이 열린 동안 숨는다(SituationScreen). 상단 띠 · 오른쪽 요약판은 남는다.
// 모달이 아니다(role=region). 키보드는 명령판(CommandPanel)이 한 곳에서 받는다.
// 머리: 칸 이름 · 단계 점(칸마다, 누르면 그 칸) · 안내 한 줄 · 닫기. 몸: 카드 3~5장 한 줄. 아래: 조언 줄 · 인원 막대 · 키 안내 · 판 큰 버튼
// (S3-C-1-2: 카드를 누르면 고르기만 하고 판에 남는다 — 넘어가기와 보내기는 판 큰 버튼, 명령판이 만들어 넘긴다).
// 넘칠 때 줄임(data-fit, 그린 뒤 같은 틀 안에서 0부터 재며 올림): 1 = 그림 80 · 2 = 그림 64 · 3 = 설명 글 접음 · 4 = 보조 수치 접음.
// 글자 크기는 줄이지 않고, 이름 · 위험 단서 전체 문장 · 핵심 수치 · 조언자 메달은 접지 않는다(Q3).

import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode, type Ref } from 'react';
import { ChoiceCard, type ChoiceCardProps } from '../b/ChoiceCard';
import { LaborBar, type LaborView } from '../b/LaborBar';
import { Diamond, Panel } from '../b/parts';
import { FaceIcon } from '../b/icons';
import type { StepState } from '../cardFlow';
import { useT } from '../i18n';
import s from './cardStage.module.css';

const cx = (...xs: (string | false | undefined)[]) => xs.filter(Boolean).join(' ');

/** 넘칠 때 줄이는 마지막 단계 */
export const CARD_FIT_MAX = 4;

export interface StageStep {
  id: string;
  label: string;
  state: StepState;
  icon: string;
  tone: 'growth' | 'accent' | 'water';
}

interface Props {
  steps: readonly StageStep[];
  step: string;
  lead: { text: string; warn?: boolean };
  cards: readonly ChoiceCardProps[];
  /** 조언 줄 (포커스한 카드를 미는 사람의 말 · 연구는 연구 한 줄) */
  advice?: ReactNode;
  labor: LaborView;
  /** 판 큰 버튼 (다음 칸 · 확인 · 보낸다) */
  go?: ReactNode;
  /** 연구 칸의 "발전 나무에서 보기" */
  treeLink?: () => void;
  onJump: (id: string) => void;
  onClose: () => void;
  headRef?: Ref<HTMLHeadingElement>;
  initialFit?: number;
}

export function CardStage({ steps, step, lead, cards, advice, labor, go, treeLink, onJump, onClose, headRef, initialFit = 0 }: Props) {
  const tr = useT();
  const cur = steps.find((x) => x.id === step);
  const label = cur?.label ?? step;

  // 넘치면 줄인다: 모두 그려 두고 CSS(data-fit)로 숨긴다. 같은 틀 안에서 0단계부터 재며 올린다 (명령판 줄임과 같은 방식)
  const wrapRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const refit = useCallback(() => {
    const wrap = wrapRef.current;
    const row = rowRef.current;
    if (!wrap || !row) return;
    const over = () => row.scrollHeight > row.clientHeight + 1 || [...row.querySelectorAll<HTMLElement>('[data-card]')].some((c) => c.scrollHeight > c.clientHeight + 1);
    for (let f = initialFit; f <= CARD_FIT_MAX; f++) {
      wrap.dataset.fit = String(f);
      if (!over()) break;
    }
  }, [initialFit]);
  useLayoutEffect(refit);
  useEffect(() => {
    const row = rowRef.current;
    let frame = 0;
    const ro = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(refit);
    });
    if (row) ro?.observe(row);
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    fonts?.addEventListener?.('loadingdone', refit);
    fonts?.ready.then(refit).catch(() => {});
    return () => {
      cancelAnimationFrame(frame);
      ro?.disconnect();
      fonts?.removeEventListener?.('loadingdone', refit);
    };
  }, [refit]);

  return (
    <div className={s.stage} role="region" aria-label={label} data-cards={step} data-n={cards.length}>
      <Panel className={s.panel} as="div">
        <div ref={wrapRef} className={s.wrap} data-fit={String(initialFit)} data-card-fit="">
          <div className={s.head}>
            <h2 ref={headRef} className={s.title} tabIndex={-1} data-cards-title="">
              {label}
            </h2>
            <ol className={s.steps} aria-label={tr.t('ui.cards.steps')}>
              {steps.map((x) => (
                <li key={x.id}>
                  <button
                    type="button"
                    className={cx(s.stepBtn, x.id === step && s.stepNow, x.state === 'done' && s.stepDone, x.state === 'skipped' && s.stepSkip)}
                    onClick={() => onJump(x.id)}
                    disabled={x.state === 'skipped'}
                    aria-current={x.id === step ? 'step' : undefined}
                    aria-label={tr.t(`ui.cards.step.${x.state}`, { name: x.label })}
                    data-step={x.id}
                    data-step-state={x.state}
                  >
                    <Diamond size={22} state={x.id === step ? 'target' : x.state === 'done' ? 'done' : 'open'} tone={x.tone}>
                      <FaceIcon name={x.icon} size={10} />
                    </Diamond>
                    <span className={s.stepName}>{x.label}</span>
                  </button>
                </li>
              ))}
            </ol>
            <button type="button" className={s.close} onClick={onClose}>
              {tr.t('ui.cards.close')}
            </button>
            <p className={cx(s.lead, lead.warn && s.warn)} role={lead.warn ? 'status' : undefined} data-cards-lead="">
              <span className={s.leadText}>{lead.text}</span>
              {treeLink && (
                <button type="button" className={s.link} onClick={treeLink}>
                  {tr.t('ui.plan.research.treeLink')}
                </button>
              )}
            </p>
          </div>
          <div ref={rowRef} className={s.row}>
            <div className={s.cards} role="group" aria-label={label}>
              {cards.map((c) => (
                <ChoiceCard key={c.id} {...c} />
              ))}
            </div>
          </div>
          <div className={s.advice} data-advice="">
            {advice}
          </div>
          <div className={s.foot}>
            <div className={s.footLeft}>
              <LaborBar view={labor} className={s.labor} />
              <span className={s.keys}>{tr.t('ui.cards.keys')}</span>
            </div>
            {go && (
              <div className={s.go} data-cards-go-wrap="">
                {go}
              </div>
            )}
          </div>
        </div>
      </Panel>
    </div>
  );
}
