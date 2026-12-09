// 큰 카드 (S3-C-1-1, docs/plan/s3-c.md §1.2): 카드 판에서 고르는 한 장. B안 부품 — 패널색 · 청동 테두리 · 고른 것만 황토.
// 위에서부터 그림 · 번호 · 이름 · 이름표 · 위험 단서(전체 문장) · 핵심 수치 · 보조 수치 · 설명 글 · 권하는 조언자 메달.
// 넘칠 때 줄임(카드 판 data-fit): 그림 높이 → 설명 글(.brief) → 보조 수치(.aux). 이름 · 위험 단서 · 핵심 수치 · 메달은 접지 않고 글자도 줄이지 않는다.
// 긴 글(긴 설명 · 대가)은 카드에 넣지 않고 마우스 풍선(title) · 화면 읽기(aria-describedby)로.

import { useId, type ReactNode, type KeyboardEvent, type Ref } from 'react';
import type { Hint } from '../../engine';
import { Portrait } from '../components/SceneView';
import { HintText, Medal } from './parts';
import { useT } from '../i18n';
import k from './choiceCard.module.css';

const cx = (...xs: (string | false | undefined)[]) => xs.filter(Boolean).join(' ');

export interface CardLine {
  text: string;
  warn?: boolean;
  good?: boolean;
  /** 줄을 찾는 data 속성 이름 (시험 · 측정용, 값 없음) */
  mark?: `data-${string}`;
}

export interface CardBacker {
  personId: string;
  seat?: string;
  name: string;
  title: string;
  hurt: boolean;
}

export interface ChoiceCardProps {
  id: string;
  num: number;
  title: string;
  /** 이름표 (큰 일 · 겨울 준비 · 잘 안 상함 · 지금 목표 · 짓는 중) */
  tags?: string[];
  hint?: Hint;
  /** 핵심 수치 (접지 않음) */
  core?: CardLine[];
  /** 보조 수치 (넘치면 접음) */
  aux?: CardLine[];
  /** 한 줄 설명 (넘치면 접음) */
  brief?: string;
  backers?: readonly CardBacker[];
  art: ReactNode;
  selected: boolean;
  /** 고를 수 없는 까닭 (흐리게 + 경고 한 줄) */
  blocked?: string;
  /** 긴 설명 · 대가 (마우스 풍선 · 화면 읽기) */
  describe?: string;
  onPick: () => void;
  onFocus?: () => void;
  /** 키 이름 (data-card) · 덧붙일 data 속성 */
  data?: Record<`data-${string}`, string>;
  buttonRef?: Ref<HTMLButtonElement>;
}

/** 누르고 있는 키(repeat)로는 고르지 않는다 (Enter · Space가 버튼을 다시 누르지 않게) */
export function blockRepeat(e: KeyboardEvent) {
  if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
}

export function ChoiceCard({ id, num, title, tags = [], hint, core = [], aux = [], brief, backers = [], art, selected, blocked, describe, onPick, onFocus, data, buttonRef }: ChoiceCardProps) {
  const tr = useT();
  const descId = useId();
  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={cx(k.card, selected && k.on, blocked && k.blocked)}
        aria-pressed={selected}
        aria-disabled={blocked ? true : undefined}
        {...(describe ? { 'aria-describedby': descId, title: describe } : {})}
        onClick={() => !blocked && onPick()}
        onFocus={onFocus}
        onMouseEnter={onFocus}
        onKeyDown={blockRepeat}
        data-card={id}
        data-num={num}
        {...data}
      >
        <span className={k.pic} aria-hidden="true">
          {art}
        </span>
        <span className={k.body}>
          <span className={k.top}>
            <span className={k.num} aria-hidden="true">
              {num}
            </span>
            <b className={k.name}>{title}</b>
          </span>
          {tags.length > 0 && <span className={k.tags}>{tags.join(' · ')}</span>}
          {hint && !blocked && <HintText hint={hint} className={k.hint} />}
          {blocked ? (
            <span className={cx(k.line, k.warn)}>
              {tr.t('ui.plan.whyTop')} · {blocked}
            </span>
          ) : (
            core.map((l) => (
              <span key={l.text} className={cx(k.line, k.core, l.warn && k.warn, l.good && k.good)}>
                {l.text}
              </span>
            ))
          )}
          {aux.map((l) => (
            <span key={l.text} className={cx(k.line, k.aux, l.warn && k.warn, l.good && k.good)} data-aux="" {...(l.mark ? { [l.mark]: '' } : {})}>
              {l.text}
            </span>
          ))}
          {brief && (
            <span className={cx(k.line, k.brief)} data-brief-line="">
              {brief}
            </span>
          )}
          {backers.length > 0 && (
            <span className={k.backers} title={tr.t('ui.cmd.backed', { names: backers.map((b) => b.name).join(' · ') })}>
              {backers.map((b) => (
                <Medal key={b.personId} seat={b.seat} size={26} hurt={b.hurt} label={tr.t('ui.cmd.backed', { names: b.title })}>
                  <Portrait seat={b.seat} size={22} ailing={b.hurt} label="" />
                </Medal>
              ))}
            </span>
          )}
        </span>
      </button>
      {describe && (
        <span id={descId} className="visually-hidden">
          {describe}
        </span>
      )}
    </>
  );
}
