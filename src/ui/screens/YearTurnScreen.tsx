// 넘어가기 화면 (S3-B-g-2, DESIGN §C5.4 "1년 회고 + 넘어가기"): 1년차 2월 정산판의 큰 버튼 다음, 2년차 봄 명령 화면 앞에 한 번.
// 땅 바탕(물러남) 위 판 하나 — 머리: "첫해의 끝" · "이제부터 한 계절씩" · 규칙 두 줄 |
// 첫해의 기록(연대기, 안쪽 스크롤) | 첫해 정리(사람 · 잃은 사람 · 켜진 칸 · 남은 식량 · 장작) | 아래 띠: 세 과제 점 · 큰 버튼 "다음 계절로 · 2년차 · 봄".
// 엔진 · flow.ts는 그대로다: 이 화면은 GameView의 UI 상태이고, 큰 버튼이 예전처럼 nextMonth를 보낸다.
// 느티(케른)가 불가에서 첫해를 이야기하는 회고 문장은 콘텐츠라 S4b에서 (지금은 이미 쓰인 연대기 줄을 그대로 보인다).

import { useEffect } from 'react';
import { calendarDate, foodDays, monthDef, population, techView, totalKg, turnKindAt, type ChapterDefinition, type GameState } from '../../engine';
import { GoalList } from '../b/GoalList';
import { BigButton, Kicker, Panel } from '../b/parts';
import { LandMap } from '../b/LandMap';
import { TopBand } from '../b/TopBand';
import { lineText, personText, shortDateText } from '../format';
import { useT } from '../i18n';
import { cellName } from '../techText';
import { useTree } from '../tree';
import { nextTurnText } from './SettlementBoard';
import y from './yearTurn.module.css';

interface Props {
  def: ChapterDefinition;
  state: GameState;
  onNext: () => void;
}

/** 이 정산 다음이 달 턴에서 계절 턴으로 넘어가는 때인가 (1년차 2월 정산) */
export function isYearTurn(def: ChapterDefinition, state: GameState): boolean {
  return state.step === 'settlement' && state.work.turn.kind !== 'season' && turnKindAt(def, state, state.month + 1) === 'season';
}

/** 잃은 사람: 이 판에서 숨진 사람, 같은 설명은 묶어 "젊은 사냥꾼 2명" */
export function lostPeople(tr: ReturnType<typeof useT>, def: ChapterDefinition, state: GameState): string[] {
  const count = new Map<string, number>();
  for (const p of Object.values(state.people)) {
    if (p.alive || p.diedMonth === undefined || p.diedMonth < 1) continue;
    const name = personText(tr, state, p, def);
    count.set(name, (count.get(name) ?? 0) + 1);
  }
  return [...count].map(([name, n]) => (n > 1 ? tr.t('ui.year.lost.many', { name, n }) : name));
}

export function YearTurnScreen({ def, state, onNext }: Props) {
  const tr = useT();
  const tree = useTree();
  const lost = lostPeople(tr, def, state);
  const cells = techView(def, state).cells.filter((c) => c.status === 'done');
  const next = calendarDate(def, state, state.month + 1);
  const chronicle = state.chronicle.filter((c) => c.month <= state.month);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      if (e.target instanceof HTMLButtonElement) return;
      if (tree?.isOpen) return;
      e.preventDefault();
      onNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onNext, tree?.isOpen]);

  const rows: { label: string; value: string; warn?: boolean }[] = [
    { label: tr.t('ui.year.people'), value: tr.t('ui.year.pop', { n: population(state) }) },
    { label: tr.t('ui.year.lost'), value: lost.length ? lost.join(', ') : tr.t('ui.year.none'), warn: lost.length > 0 },
    { label: tr.t('ui.year.cells'), value: cells.length ? cells.map((c) => cellName(tr, c.id)).join(', ') : tr.t('ui.year.none') },
    { label: tr.t('ui.year.food'), value: tr.t('ui.year.food.value', { days: Math.floor(foodDays(def, state)), kg: Math.round(totalKg(state.stores.food)) }) },
    { label: tr.t('ui.year.wood'), value: tr.t('ui.year.wood.value', { kg: Math.round(state.stores.firewood) }) },
  ];

  return (
    <div className={y.screen} data-screen="year">
      <LandMap state={state} season={monthDef(def, state).season} def={def} quiet dim />
      <TopBand def={def} state={state} mode="end" />
      <div className={y.wrap}>
        <Panel className={y.board} label={tr.t('ui.year.title')}>
          <header className={y.head}>
            <Kicker className={y.kicker}>{tr.t('ui.year.kicker')}</Kicker>
            <h1 className={y.title}>{tr.t('ui.year.title')}</h1>
            <p className={y.rule}>{tr.t('ui.year.rule.1', { year: next.year })}</p>
            <p className={y.rule2}>{tr.t('ui.year.rule.2')}</p>
          </header>

          <div className={y.cols}>
            <section className={y.chron} aria-label={tr.t('ui.year.chronicle')}>
              <Kicker>{tr.t('ui.year.chronicle')}</Kicker>
              <ol className={y.list} tabIndex={0} data-year-chronicle="">
                {chronicle.map((c, i) => (
                  <li key={i}>
                    <span className={y.month}>{tr.t('ui.chronicle.month', { date: shortDateText(tr, def, state, c.month) })}</span> {lineText(tr, c)}
                  </li>
                ))}
              </ol>
            </section>
            <section className={y.sum} aria-label={tr.t('ui.year.sum')}>
              <Kicker>{tr.t('ui.year.sum')}</Kicker>
              <dl className={y.facts}>
                {rows.map((r) => (
                  <div key={r.label} className={y.fact}>
                    <dt>{r.label}</dt>
                    <dd className={r.warn ? y.warn : ''}>{r.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>

          <footer className={y.foot}>
            <section className={y.goals} aria-label={tr.t('ui.goals.three')}>
              <Kicker>{tr.t('ui.goals.three')}</Kicker>
              <GoalList def={def} state={state} row />
            </section>
            <div className={y.go} data-year-next="">
              <BigButton {...nextTurnText(tr, def, state, { afterYearTurn: true })} onClick={onNext} autoFocus />
            </div>
          </footer>
        </Panel>
      </div>
    </div>
  );
}
