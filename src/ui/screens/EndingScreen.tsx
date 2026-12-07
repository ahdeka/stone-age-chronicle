// 결말 화면 (S3-B-g-2, 모양만 B안): 땅 바탕(물러남, 글 없이 그림만) 위 판 하나.
// 머리: "이야기의 끝" · 끝난 때, 결말 이름(크게), 결말 문장 | 세 과제 점 | 부족의 기록(연대기 전부, 안쪽 스크롤) | 처음으로 · 저장 파일 내보내기.
// 문장과 흐름은 예전 그대로(결말 이름 · 문장 · 연대기 · 처음으로 · 내보내기). 결말 다섯: 신석기 · 떠돎 · 분열 · 멸족 · 이을 사람 없음.

import { monthDef, type ChapterDefinition, type GameState } from '../../engine';
import { GoalList } from '../b/GoalList';
import { BigButton, Kicker, Panel, subButtonClass } from '../b/parts';
import { LandMap } from '../b/LandMap';
import { ExportButton } from '../components/SaveControls';
import { dateText, lineText, shortDateText } from '../format';
import { useT } from '../i18n';
import e from './ending.module.css';

export function EndingScreen({ def, state, onQuit }: { def: ChapterDefinition; state: GameState; onQuit: () => void }) {
  const tr = useT();
  const ending = state.ending;
  if (!ending) return null;
  const title = tr.t(`ending.${ending.id}.title`);
  return (
    <div className={e.screen} data-screen="ending" data-ending={ending.id} data-kind={ending.kind}>
      <LandMap state={state} season={monthDef(def, state).season} quiet dim bare />
      <div className={e.wrap}>
        <Panel className={e.board} label={title}>
          <header className={e.head}>
            <Kicker className={e.kicker}>
              {tr.t('ui.ended')} · {dateText(tr, def, state, ending.month)}
            </Kicker>
            <h1 className={e.title}>{title}</h1>
            <p className={e.lead}>{tr.t(`ending.${ending.id}.chron`)}</p>
          </header>

          <div className={e.cols}>
            <section className={e.goals} aria-label={tr.t('ui.goals.three')}>
              <Kicker>{tr.t('ui.goals.three')}</Kicker>
              <GoalList def={def} state={state} />
            </section>
            <section className={e.chron} aria-label={tr.t('ui.ending.chronicle')}>
              <Kicker>{tr.t('ui.ending.chronicle')}</Kicker>
              <ol className={e.list} tabIndex={0} data-ending-chronicle="">
                {state.chronicle.map((c, i) => (
                  <li key={i}>
                    <span className={e.month}>{tr.t('ui.chronicle.month', { date: shortDateText(tr, def, state, c.month) })}</span> {lineText(tr, c)}
                  </li>
                ))}
              </ol>
            </section>
          </div>

          <footer className={e.foot}>
            <ExportButton state={state} className={subButtonClass()} />
            <div className={e.go}>
              <BigButton title={tr.t('ui.quit')} onClick={onQuit} autoFocus />
            </div>
          </footer>
        </Panel>
      </div>
    </div>
  );
}
