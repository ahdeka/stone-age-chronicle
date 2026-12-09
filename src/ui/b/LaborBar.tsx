// 인원 배분 막대 (S3-C-1-1, docs/plan/s3-c.md §2): 요약판과 카드 판 아래 줄에 같은 부품.
// 막대 = 일할 사람(식량 · 마을 일 · 연구 · 남는 사람) + 아픈 · 다친 어른(빗금, 따로). 막대는 aria-hidden, 말 줄이 그대로 읽힌다.
// 값은 엔진 미리 보기(PlanLabor)를 그대로 쓴다 — 무엇을 넣어 셀지는 laborView가 정한다(식량만 고른 동안은 "모두 먹을 것 모으기"를 계산에만).

import type { ChapterDefinition, GameState, PlanLabor } from '../../engine';
import { band, laborUnits, present } from '../../engine';
import { useT } from '../i18n';
import l from './laborBar.module.css';

const cx = (...xs: (string | false | undefined)[]) => xs.filter(Boolean).join(' ');

export interface LaborView {
  /** 일할 사람 (workingAdults) */
  total: number;
  /** 없으면 아직 정하지 않음 (식량을 안 골랐다) */
  labor?: PlanLabor;
  /** 마을 일을 아직 안 골랐다 (식량만 고름) */
  jobUnset: boolean;
  /** 아픈 · 다친 어른 (일할 사람에 들지 않음) */
  ailing: number;
  /** 족장과 노인 (일할 사람에 들지 않고 마을 일을 함) */
  helpers: number;
}

/** 아픈 · 다친 어른: 여기 있는 어른(족장 아님) 중 병 · 다침 때문에 일하지 못하는 사람 — workingAdults에 들지 않는 사람 */
export function ailingAdults(def: ChapterDefinition, s: GameState): number {
  return present(s).filter((p) => !p.isChief && band(def, s, p) === 'adult' && p.ailments.length > 0 && laborUnits(def, s, p) === 0).length;
}

/**
 * 막대에 넣을 값 (C-1 시작 전 결정): 식량도 안 골랐으면 계산하지 않음 · 식량만 골랐으면 idle 후보를 계산에만 넣은 값 ·
 * 큰 일이면 그것 하나 · 그 밖은 고른 것. 계산이 막히면(엔진 오류 — 일할 사람 0으로 옴) 아직 정하지 않음으로.
 */
export function laborView(
  labor: (ids: string[]) => PlanLabor,
  picked: { food?: string; major?: string; village?: string; idle?: string },
  base: { total: number; ailing: number; helpers: number },
): LaborView {
  const ids = picked.major ? [picked.major] : picked.food ? [picked.food, ...(picked.village ? [picked.village] : picked.idle ? [picked.idle] : [])] : [];
  const jobUnset = !picked.major && !!picked.food && !picked.village;
  if (ids.length === 0) return { ...base, jobUnset: false };
  const lb = labor(ids);
  if (lb.food + lb.job + lb.research === 0) return { ...base, jobUnset: false };
  return { ...base, total: lb.total, helpers: lb.helpers, labor: lb, jobUnset };
}

export function LaborBar({ view, className }: { view: LaborView; className?: string }) {
  const tr = useT();
  const { labor, total, ailing, helpers, jobUnset } = view;
  const all = Math.max(1, total + ailing);
  const parts: { k: string; n: number; cls: string }[] = labor
    ? [
        { k: 'food', n: labor.food, cls: l.food! },
        { k: 'job', n: labor.job, cls: l.job! },
        { k: 'research', n: labor.research, cls: l.research! },
        { k: 'spare', n: labor.village, cls: l.spare! },
      ]
    : [{ k: 'unset', n: total, cls: l.unset! }];
  const words = labor
    ? [
        tr.t('ui.labor.food', { n: labor.food }),
        ...(jobUnset ? [] : [tr.t('ui.labor.job', { n: labor.job })]),
        tr.t('ui.labor.research', { n: labor.research }),
        tr.t('ui.labor.spare', { n: labor.village }),
      ]
    : [tr.t('ui.labor.unset', { n: total })];
  // 막대 밖 사람 (S3-C-1-2): 일 못 하는 아픈 · 다친 어른과 마을 일을 돕는 족장 · 노인을 말로 나눠 다음 줄에
  const apart = [...(ailing > 0 ? [{ k: 'ailing', text: tr.t('ui.labor.ailing', { n: ailing }) }] : []), ...(helpers > 0 ? [{ k: 'helpers', text: tr.t('ui.labor.helpers', { n: helpers }) }] : [])];
  return (
    <div className={cx(l.wrap, className)} role="group" aria-label={tr.t('ui.labor.aria', { n: total })} data-labor={labor ? (jobUnset ? 'food' : 'set') : 'unset'}>
      <div className={l.bar} aria-hidden="true">
        {parts.map((p) => p.n > 0 && <span key={p.k} className={p.cls} style={{ flexGrow: p.n / all }} data-part={p.k} />)}
        {ailing > 0 && <span className={l.ailing} style={{ flexGrow: ailing / all }} data-part="ailing" />}
      </div>
      <p className={l.text}>
        {words.join(' · ')}
        {jobUnset && <span className={l.todo}> · {tr.t('ui.labor.jobUnset')}</span>}
      </p>
      {apart.length > 0 && (
        <p className={l.apart}>
          {apart.map((a, i) => (
            <span key={a.k} className={a.k === 'ailing' ? l.apartAiling : undefined} data-apart={a.k}>
              {i > 0 && ' · '}
              {a.text}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
