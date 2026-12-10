// B안 공통 부품 (S3-B-a, docs/plan/s3-ui-b.md §2): 패널 · 메달 · 마름모 · 위험 단서 글 · 큰 버튼 · 탭 · 링 · 자원 값 · 계절 바퀴.
// 원칙: 선 대신 면, 빛은 하나(황토), 상자는 화면당 몇 개, 고른 것만 강조, 알약 칩 없음 (계획 §11).

import type { ReactNode, Ref } from 'react';
import type { Hint } from '../../engine';
import { useT } from '../i18n';
import { FaceIcon } from './icons';
import b from './parts.module.css';

const cx = (...xs: (string | false | undefined)[]) => xs.filter(Boolean).join(' ');

/** 청동 이중 테두리 패널. as로 section · aside 등 */
export function Panel({ children, className, as: Tag = 'section', label, ...rest }: { children: ReactNode; className?: string; as?: 'section' | 'aside' | 'div' | 'header'; label?: string } & Record<`data-${string}`, string>) {
  return (
    <Tag className={cx(b.panel, className)} {...(label ? { 'aria-label': label } : {})} {...rest}>
      {children}
    </Tag>
  );
}

/** 패널 안 작은 라벨 (청동 글자, 13px — 시안의 11px는 본문 기준에 맞춰 올림) */
export function Kicker({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx(b.kicker, className)}>{children}</div>;
}

/**
 * 조언자 메달: 청동 테두리 원 안에 초상. seat 색이 테두리빛.
 * hurt = 미리 알림(테두리 끊김 + 경고 점), say = 할 말이 있음(황토 점)
 */
export function Medal({ seat, size = 44, hurt = false, say = false, children, label }: { seat?: string; size?: number; hurt?: boolean; say?: boolean; children?: ReactNode; label: string }) {
  return (
    <span
      className={cx(b.medal, hurt && b.medalHurt)}
      style={{ width: size, height: size, ...(seat ? { ['--seat' as string]: `var(--seat-${seat}, var(--bronze))` } : {}) }}
      role="img"
      aria-label={label}
    >
      <span className={b.medalFace}>{children}</span>
      {say && <span className={b.say} aria-hidden="true" />}
      {hurt && <span className={b.hurtMark} aria-hidden="true" />}
    </span>
  );
}

export type DiamondState = 'done' | 'target' | 'open' | 'locked' | 'plain';

/** 마름모: 명령 칸 아이콘 · 발전 나무 칸 · 세 길 점 */
export function Diamond({ state = 'plain', size = 40, children, tone }: { state?: DiamondState; size?: number; children?: ReactNode; tone?: 'growth' | 'accent' | 'water' }) {
  return (
    <span className={cx(b.diamond, b[`d_${state}`], tone && b[`t_${tone}`])} style={{ width: size, height: size }} aria-hidden="true">
      <span className={b.diamondIn}>{children}</span>
    </span>
  );
}

/** 세 길 점 셋 (켜진 수 · 다음 점 강조) */
export function PointDots({ on, label }: { on: number; label: string }) {
  return (
    <span className={b.dots} role="img" aria-label={label}>
      {[1, 2, 3].map((i) => (
        <span key={i} className={cx(b.dot, i <= on && b.dotOn, i === on + 1 && b.dotNext)} />
      ))}
    </span>
  );
}

const MARK: Record<Hint, string> = { sure: '●', fair: '◆', risky: '▲', unknown: '?' };

/** 위험 단서: 늘 전체 문장 (거의 확실하다 / 해볼 만하다 / 위험해 보인다 / 결과를 알 수 없다). 색 + 모양, 상자 없음 */
export function HintText({ hint, className }: { hint: Hint; className?: string }) {
  const tr = useT();
  return (
    <span className={cx(b.hint, b[`h_${hint}`], className)}>
      <span aria-hidden="true" className={b.hintMark}>
        {MARK[hint]}
      </span>
      {tr.t(`hint.${hint}`)}
    </span>
  );
}

/** 큰 황토 버튼 (안쪽 테두리 둘). icon은 왼쪽 원. 누르고 있는 Enter · Space(repeat)로는 다시 누르지 않는다 (S3-C-1-1) */
/** compact: 카드 판 아래 줄의 작은 판 (S3-C-1-2) */
export function BigButton({
  title,
  sub,
  onClick,
  disabled = false,
  icon = 'flame',
  autoFocus,
  buttonRef,
  compact = false,
  meter,
  meterPaused = false,
  ...data
}: {
  title: string;
  sub?: string;
  onClick?: () => void;
  disabled?: boolean;
  icon?: string;
  autoFocus?: boolean;
  buttonRef?: Ref<HTMLButtonElement>;
  compact?: boolean;
  /** 버튼 아래 가장자리의 차오르는 막대 0~1 (진행 화면 "결과 보기" — 저절로 넘어가기까지, S3-C-4). 없으면 막대 없음 */
  meter?: number;
  /** 막대가 멈춤 (일시정지) */
  meterPaused?: boolean;
} & Record<`data-${string}`, string>) {
  return (
    <button
      ref={buttonRef}
      type="button"
      className={compact ? `${b.big} ${b.bigCompact}` : b.big}
      onClick={onClick}
      disabled={disabled}
      autoFocus={autoFocus}
      onKeyDown={(e) => e.repeat && (e.key === 'Enter' || e.key === ' ') && e.preventDefault()}
      {...data}
    >
      <span className={b.bigIcon} aria-hidden="true">
        <FaceIcon name={icon} size={compact ? 20 : 26} />
      </span>
      <span className={b.bigText}>
        <span className={b.bigTitle}>{title}</span>
        {sub && <span className={b.bigSub}>{sub}</span>}
      </span>
      {meter !== undefined && (
        <span className={b.bigMeter} aria-hidden="true" data-meter={meterPaused ? 'paused' : 'run'}>
          <span className={b.bigMeterFill} style={{ transform: `scaleX(${Math.max(0, Math.min(1, meter))})` }} />
        </span>
      )}
    </button>
  );
}

export interface TabItem {
  id: string;
  label: string;
  extra?: string;
  title?: string;
}

/** 상단 탭 (role=tablist). 고른 탭만 황토 밑줄 */
export function Tabs({ items, active, onPick, label }: { items: readonly TabItem[]; active: string; onPick: (id: string) => void; label: string }) {
  return (
    <div className={b.tabs} role="tablist" aria-label={label}>
      {items.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={t.id === active}
          className={cx(b.tab, t.id === active && b.tabOn)}
          onClick={() => onPick(t.id)}
          {...(t.title ? { title: t.title } : {})}
          data-tab={t.id}
        >
          {t.label}
          {t.extra && <span className={b.tabExtra}>{t.extra}</span>}
        </button>
      ))}
    </div>
  );
}

/** 진척 링 (연구 다이얼): pct 0~100, 가운데 아이콘 */
export function Ring({ pct, size = 64, children, label }: { pct: number; size?: number; children?: ReactNode; label: string }) {
  const r = size / 2 - 4;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, pct));
  return (
    <span className={b.ring} style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} className={b.ringTrack} />
        <circle cx={size / 2} cy={size / 2} r={r} className={b.ringFill} strokeDasharray={`${(c * p) / 100} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      <span className={b.ringIn}>{children}</span>
    </span>
  );
}

/** 자원 값: 아이콘 + 라벨(작게) + 큰 값 + 작은 값. 알약 없음 */
export function ResValue({ icon, label, value, small, warn = false, title }: { icon: string; label: string; value: ReactNode; small?: ReactNode; warn?: boolean; title?: string }) {
  return (
    <div className={cx(b.res, warn && b.resWarn)} {...(title ? { title } : {})}>
      <FaceIcon name={icon} size={18} className={b.resIcon} />
      <div className={b.resText}>
        <span className={b.resLabel}>{label}</span>
        <span className={b.resValue}>
          {value}
          {small !== undefined && small !== '' && <span className={b.resSmall}>{small}</span>}
        </span>
      </div>
    </div>
  );
}

const SEASONS: readonly string[] = ['spring', 'summer', 'autumn', 'winter'];
/** 사분면: 봄 = 위 오른쪽부터 시계 방향 (시안 계절 바퀴) */
const QUAD = ['M18 18 V3 A15 15 0 0 1 33 18Z', 'M18 18 H33 A15 15 0 0 1 18 33Z', 'M18 18 V33 A15 15 0 0 1 3 18Z', 'M18 18 H3 A15 15 0 0 1 18 3Z'];

/** 계절 바퀴: 지금 계절만 색 */
export function SeasonWheel({ season, size = 36 }: { season: string; size?: number }) {
  const tr = useT();
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" role="img" aria-label={tr.t('ui.band.season', { season: tr.t(`season.${season}`) })} className={b.wheel}>
      <circle cx="18" cy="18" r="17" className={b.wheelRim} />
      {SEASONS.map((s, i) => (
        <path key={s} d={QUAD[i]} className={s === season ? b[`w_${s}`] : b.wheelOff} />
      ))}
      <circle cx="18" cy="18" r="3" className={b.wheelHub} />
    </svg>
  );
}

/** 보조 버튼: 청동 이중 테두리 (S3-B-g-2). 큰 버튼(황토) 다음 차례의 길 */
export const subButtonClass = (strong = false) => cx(b.sub, strong && b.subStrong);
