// 개발 모드에서만: ?stage=early|mid|late (S3-B-d-1, 캡처용).
// ?go=1과 함께 쓰면 첫 턴의 명령을 보내고(?pick=<전략 id>가 있으면 그 전략) 그 단계 보고가 생길 때까지 결정을 첫 선택지로 넘긴 뒤,
// 진행 화면을 그 단계에 세워 둔다: 자동 진행 멈춤 · 결정 팝업 저절로 열지 않음. 빌드에서는 늘 꺼져 있다.

import { commonStrings, getChapter } from '../../data/registry';
import { reduce, type ChapterDefinition, type GameState } from '../../engine';
import { createTranslator } from '../../i18n';
import { decisionModel } from '../components/Decision';

type Stage = 'early' | 'mid' | 'late';

export function devStage(): Stage | null {
  if (!import.meta.env.DEV || typeof window === 'undefined') return null;
  const v = new URLSearchParams(window.location.search).get('stage');
  return v === 'early' || v === 'mid' || v === 'late' ? v : null;
}

const stageIndex = (s: GameState, stage: Stage) => s.work.reports.findIndex((r) => r.slot === stage);

/** 첫 턴을 그 단계까지 돌린다 (명령 · 결정은 화면 모델과 같은 길로) */
export function devPlayTo(def: ChapterDefinition, s0: GameState, stage: Stage): GameState {
  const tr = createTranslator([commonStrings.ko, getChapter(s0.chapterId)!.strings.ko], { tribe: s0.tribeName ?? '' });
  let s = s0;
  const step = (cmd: Parameters<typeof reduce>[2]) => {
    const r = reduce(def, s, cmd);
    if (r.error) throw new Error(r.error);
    s = r.state;
  };
  const decideFirst = () => {
    const m = decisionModel(tr, def, s)!;
    const ch = m.choices.find((c) => !c.disabled) ?? m.choices[0]!;
    step(m.command(ch.id));
  };
  for (let guard = 0; guard < 20; guard++) {
    if (s.step === 'policy') {
      const m = decisionModel(tr, def, s)!;
      const plan = m.plan!;
      const id = new URLSearchParams(window.location.search).get('pick');
      // 고를 전략: ?pick, 없으면 첫 식량 전략
      const ch = (id ? m.choices.find((c) => c.policyId === id) : undefined) ?? m.choices.find((c) => c.group === 'food' && !c.disabled);
      const picked = ch?.group ? (ch.group === 'major' ? [ch.id] : [...plan.initial.filter((x) => m.choices.find((c) => c.id === x)?.group !== ch.group), ch.id]) : plan.initial;
      step(plan.command(picked));
    } else if (s.step === 'decision' && stageIndex(s, stage) < 0) decideFirst();
    else break;
  }
  return s;
}

/** 진행 화면이 처음 보일 보고 번호 */
export function devStageView(s: GameState): { turn: number; index: number } | null {
  const stage = devStage();
  if (!stage) return null;
  const i = stageIndex(s, stage);
  return i >= 0 ? { turn: s.turn, index: i } : null;
}
