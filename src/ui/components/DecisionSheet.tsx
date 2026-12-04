// 결정 팝업 (화면 시안 Decide, 2026-11-24 3차 피드백 · 2026-11-25 4차 피드백)
// 데스크톱은 화면 가운데 대화상자, 폭 640px 미만은 아래에서 올라오는 시트.
// 월초 사건, 중순 사건, 남은 고기 처리가 이 틀을 쓴다 (전략은 S3-B-c-2부터 명령판). 기본 글자 크기에서 세로 스크롤이 없다.
// 위: 제목과 핵심 수치 칩 / 가운데: 사건 틀 / 아래: 고른 것과 대가, 확정 버튼

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Hint, SceneSpec } from '../../engine';
import { useT } from '../i18n';
import type { DecisionModel, Choice } from './Decision';
import { Icon, RiskBadge } from './bits';
import { Portrait, SceneView } from './SceneView';
import d from './sheet.module.css';
import u from '../ui.module.css';

export interface Chip {
  text: string;
  tone: 'warn' | 'normal' | 'good';
  /** 기본 칩(식량·장작·날씨): 늘 맨 앞에 보인다. 그 밖(위험·기회)은 뒤에, 넘치면 "외 n개"로 */
  base?: boolean;
  /** 경고 칩 다음, 기회 칩 앞 (이번 턴 쓰는 양, S1-e). 기본 칩이 아니라 경고 칩을 밀어내지 않는다 */
  lead?: boolean;
  /** 누르거나 마우스를 올리면 보이는 계산 줄 (겨울 준비 칩, S1-d B1) */
  detail?: string[];
}

/** 칩 하나. 계산 줄이 있으면 누르거나 마우스를 올려 작은 팝오버로 본다 */
export function ChipView({ c }: { c: Chip }) {
  const [open, setOpen] = useState(false);
  const cls = `${d.chip} ${c.tone === 'warn' ? d.chipWarn : c.tone === 'good' ? d.chipGood : ''}`;
  const body = (
    <>
      {c.tone === 'warn' && <span aria-hidden="true">! </span>}
      {c.text}
    </>
  );
  if (!c.detail?.length) return <span className={cls}>{body}</span>;
  return (
    <span className={d.moreWrap} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button type="button" className={`${cls} ${d.detailChip}`} aria-expanded={open} onClick={() => setOpen((x) => !x)} onBlur={() => setOpen(false)} data-chip-detail="">
        {body}
      </button>
      {open && (
        <span className={`${d.morePop} ${d.detailPop}`} role="tooltip">
          <span className={d.detailInner}>
            {c.detail.map((t) => (
              <span key={t}>{t}</span>
            ))}
          </span>
        </span>
      )}
    </span>
  );
}

/** 머리 칩은 최대 이만큼의 줄로 보인다 (2026-11-25 5차 피드백) */
export const CHIP_LINES = 2;

/**
 * 기본 칩(식량·장작·날씨) → 경고 칩(위험) → 앞세울 칩(이번 턴 쓰는 양) → 나머지(기회 등). 같은 묶음 안에서는 들어온 순서 그대로.
 * 그래서 경고 칩이 "외 n개"로 들어가는 것은 경고 칩만으로 두 줄이 넘칠 때뿐이다.
 */
export function orderChips(chips: readonly Chip[]): Chip[] {
  const rank = (c: Chip) => (c.base ? 0 : c.tone === 'warn' ? 1 : c.lead ? 2 : 3);
  return [0, 1, 2, 3].flatMap((k) => chips.filter((c) => rank(c) === k));
}

/**
 * 머리 칩 줄: 최대 CHIP_LINES줄까지 줄바꿈해 보이고, 넘치면 마지막에 "외 n개" 칩을 둔다.
 * "외 n개"를 누르거나 마우스를 올리면 나머지가 작은 팝오버로 보인다. 흐리게 잘라 숨기지 않는다.
 * 몇 개가 들어가는지는 그린 뒤 재서(칩의 offsetTop으로 줄 수를 센다) 줄여 간다. 기본 칩은 숨기지 않는다.
 */
function ChipRow({ chips }: { chips: readonly Chip[] }) {
  const tr = useT();
  const sig = chips.map((c) => `${c.tone}:${c.base ? 1 : 0}:${c.lead ? 1 : 0}:${c.text}`).join('|');
  const ordered = orderChips(chips);
  const baseCount = ordered.filter((c) => c.base).length;
  const ref = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ sig: '', width: -1, shown: ordered.length });
  const [, setWidth] = useState(0);
  const [more, setMore] = useState(false);
  const fresh = fit.sig === sig;
  const shown = fresh ? fit.shown : ordered.length;

  // 폭이 바뀌면 다시 잰다 (높이만 바뀐 것은 무시)
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.clientWidth;
    // 칩이나 폭이 바뀌었으면 전부 그린 상태에서 다시 잰다
    if (!fresh || fit.width !== w) {
      if (shown !== ordered.length) {
        setFit({ sig, width: w, shown: ordered.length });
        return;
      }
    }
    const items = Array.from(el.children) as HTMLElement[];
    const tops = [...new Set(items.map((x) => Math.round(x.offsetTop)))].sort((a, b) => a - b);
    if (tops.length <= CHIP_LINES) {
      if (!fresh || fit.width !== w) setFit({ sig, width: w, shown });
      return;
    }
    const lastTop = tops[CHIP_LINES - 1]!;
    // 처음 넘쳤으면 두 줄 안에 든 만큼, "외 n개"가 있는데도 넘치면 하나씩 줄인다
    const fits = items.filter((x) => Math.round(x.offsetTop) <= lastTop).length;
    const next = Math.max(baseCount, shown === ordered.length ? Math.min(fits, ordered.length - 1) : shown - 1);
    if (next !== shown || !fresh || fit.width !== w) setFit({ sig, width: w, shown: next });
  });

  const visible = ordered.slice(0, shown);
  const hidden = ordered.slice(shown);
  const chip = (c: Chip, i: number) => <ChipView key={i} c={c} />;
  return (
    <div ref={ref} className={d.chips} data-chips={hidden.length > 0 ? 'more' : 'all'}>
      {visible.map(chip)}
      {hidden.length > 0 && (
        <span className={d.moreWrap} onMouseEnter={() => setMore(true)} onMouseLeave={() => setMore(false)}>
          <button
            type="button"
            className={`${d.chip} ${d.moreChip} ${hidden.some((c) => c.tone === 'warn') ? d.chipWarn : ''}`}
            aria-expanded={more}
            onClick={() => setMore((m) => !m)}
            onBlur={() => setMore(false)}
          >
            {tr.t('ui.sheet.moreChips', { n: hidden.length })}
          </button>
          {more && (
            <span className={d.morePop} role="tooltip">
              <span className={d.morePopInner}>{hidden.map(chip)}</span>
            </span>
          )}
        </span>
      )}
    </div>
  );
}

export interface Quote {
  key: string;
  seat?: string;
  name: string;
  /** 입장 이름 (대담, 신중...) */
  tag?: string;
  text: string;
  ailing?: boolean;
}

interface SheetProps {
  open: boolean;
  onClose: () => void;
  kicker: string;
  title: string;
  chips: Chip[];
  children: ReactNode;
  footer: ReactNode;
}

export function DecisionSheet({ open, onClose, kicker, title, chips, children, footer }: SheetProps) {
  const tr = useT();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className={d.backdrop} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} tabIndex={-1} className={d.sheet} role="dialog" aria-modal="true" aria-label={title} data-fit="sheet">
        <div className={d.head}>
          <div className={d.titles}>
            <h2 className={`${d.title} ${u.serif}`}>{title}</h2>
            <span className={d.kicker}>{kicker}</span>
          </div>
          <ChipRow chips={chips} />
          <button type="button" className={`${u.btnGhost} ${d.close}`} onClick={onClose} aria-label={tr.t('ui.sheet.close')}>
            {tr.t('ui.sheet.close')} <Icon name="close" size={14} />
          </button>
        </div>
        <div className={d.body}>{children}</div>
        <div className={d.foot}>{footer}</div>
      </div>
    </div>
  );
}

interface CardProps {
  title: string;
  brief?: string;
  meta?: string;
  /** 예상 수확 한 줄 (식량 카드, S1-d B6) */
  est?: string;
  /** "잘 안 상함" 이름표 */
  durable?: boolean;
  hint?: Hint;
  scene?: SceneSpec;
  num: number;
  selected: boolean;
  accent: 'food' | 'village' | 'option';
  disabled?: boolean;
  blockText?: string;
  full?: string;
  /** 위에 장면 그림(약 100px)을 두는 세로 카드 (전략 카드) */
  tall?: boolean;
  onPick: () => void;
}

/** 카드: (전략은 위에 그림 100px) 제목 / 위험 배지 / 한 줄 설명 / 대가 한 줄. 막힌 카드는 흐리게 + 이유 한 줄 */
export function ChoiceCard({ title, brief, meta, est, durable, hint, scene, num, selected, accent, disabled, blockText, full, tall, onPick }: CardProps) {
  const tr = useT();
  return (
    <button
      type="button"
      className={`${d.card} ${d[accent]} ${tall ? d.tall : ''} ${selected ? d.on : ''} ${disabled ? d.blocked : ''}`}
      aria-pressed={selected}
      aria-disabled={disabled}
      title={full}
      onClick={() => !disabled && onPick()}
    >
      {scene && (
        <span className={tall ? d.pic : d.thumb}>
          <SceneView scene={scene} />
        </span>
      )}
      {tall && !scene && <span className={`${d.pic} ${d.picEmpty}`} aria-hidden="true" />}
      <span className={d.cardBody}>
        <span className={d.cardTop}>
          <span className={d.num} aria-hidden="true">
            {num}
          </span>
          <b className={`${d.cardTitle} ${u.serif}`}>{title}</b>
        </span>
        {(hint || durable) && (
          <span className={d.badgeRow}>
            {hint && <RiskBadge hint={hint} />}
            {durable && <span className={d.durable}>{tr.t('ui.plan.durable')}</span>}
          </span>
        )}
        {brief && <span className={d.brief}>{brief}</span>}
        {est && <span className={d.est}>{est}</span>}
        {disabled && blockText ? <span className={d.blockText}>⊘ {blockText}</span> : meta && <span className={d.meta}>{meta}</span>}
      </span>
    </button>
  );
}

/** 사건 틀: 그림 + 본문·대사 → 선택지 한 줄 */
export function EventBody({ model, picked, onPick }: { model: DecisionModel; picked: string[]; onPick: (c: Choice) => void }) {
  const n = Math.max(2, Math.min(4, model.choices.length));
  return (
    <div className={d.event}>
      <div className={d.eventTop}>
        {model.intro?.scene && (
          <div className={d.eventScene}>
            <SceneView scene={model.intro.scene} />
          </div>
        )}
        <div className={d.eventText}>
          {model.intro && <p className={`${d.eventProse} ${u.serif}`}>{model.intro.text}</p>}
          {model.quotes.length > 0 && (
            <div className={d.eventQuotes}>
              {model.quotes.map((q) => (
                <div key={q.key} className={d.quote}>
                  <Portrait seat={q.seat} size={26} ailing={q.ailing} label={q.name} />
                  <span className={d.quoteText}>
                    <b>{q.name}</b> <span className={u.serif}>“{q.text}”</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className={d.row} style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {model.choices.map((c, i) => (
          <ChoiceCard
            key={c.id}
            num={i + 1}
            accent="option"
            title={c.title}
            brief={c.cost}
            hint={c.hint}
            disabled={c.disabled}
            blockText={c.lockText}
            selected={picked.includes(c.id)}
            onPick={() => onPick(c)}
          />
        ))}
      </div>
    </div>
  );
}
