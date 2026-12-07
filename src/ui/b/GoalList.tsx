// 세 과제 줄 (S3-B-g-2): 이야기 이름 · 과제 이름과 켜진 수 · 점 셋. 넘어가기 화면과 결말 화면이 같이 쓴다.
// 상황 화면 ResearchGoals와 같은 글(goal.<id> · ui.goal.task · ui.goal.done)이라 이름이 갈라지지 않는다.

import { goalView, type ChapterDefinition, type GameState } from '../../engine';
import { useT } from '../i18n';
import { PointDots } from './parts';
import g from './goalList.module.css';

/** row = 가로 한 줄 (넘어가기 화면 아래 띠) */
export function GoalList({ def, state, className, row = false }: { def: ChapterDefinition; state: GameState; className?: string; row?: boolean }) {
  const tr = useT();
  return (
    <ul className={`${g.list} ${row ? g.row : ''} ${className ?? ''}`}>
      {goalView(def, state).map((x) => {
        const task = x.points >= 3 ? `${tr.t(`goal.${x.id}.task`)} · ${tr.t('ui.goal.done')}` : tr.t('ui.goal.task', { task: tr.t(`goal.${x.id}.task`), n: x.points });
        return (
          <li key={x.id} className={g.goal} data-goal={x.id}>
            <span className={g.name}>{tr.t(`goal.${x.id}`)}</span>
            <span className={g.task}>{task}</span>
            <PointDots on={x.points} label={tr.t('ui.goal.points', { n: x.points })} />
          </li>
        );
      })}
    </ul>
  );
}
