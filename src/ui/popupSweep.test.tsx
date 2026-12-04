// 명령판 훑기 (S3-B-c-2, 예전 전략 팝업 훑기 — S1 ⚑ 1차: 1년차 10월 큰 일 "순록 떼 대사냥"을 고르면 researchStatus가 멈추던 오류의 재발 막기)
// 봄 시작 1년차 12달 × 시드 3개, 계절 턴(year2_spring) 1턴에서 달마다 나오는 후보 조합
// (식량 전략 각각 × 마을 일 각각, 큰 일 각각, 연구 목표 없음 / 카드마다 / 쉰다)으로 명령판(CommandPanel)을 칸마다 펼쳐 그린다.
// 줄임 단계도 0과 끝(FIT_MAX)을 그린다.

import { renderToString } from 'react-dom/server';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { chapters, commonStrings } from '../data/registry';
import { applyCommand, createGame, firstChoice, playTurn, refreshVillageCandidates, researchClosed, type GameState } from '../engine';
import { createTranslator } from '../i18n';
import { ch1, keepAlive, passBriefing } from '../test/fixtures';
import { decisionModel } from './components/Decision';
import { CommandPanel, FIT_MAX } from './screens/CommandPanel';
import { TreeContext, type TreeApi } from './tree';
import { I18nProvider } from './i18n';
import { MotionProvider } from './motion';

const tables = [commonStrings.ko, chapters['ch1']!.strings.ko];
const tr = createTranslator(tables, { tribe: '잿빛강 사람들' });
const noop = () => {};
const treeApi: TreeApi = { open: noop, close: noop, isOpen: false };

function html(node: ReactNode): string {
  return renderToString(
    <MotionProvider>
      <I18nProvider tables={tables} globals={{ tribe: '잿빛강 사람들' }}>
        <TreeContext.Provider value={treeApi}>{node}</TreeContext.Provider>
      </I18nProvider>
    </MotionProvider>,
  );
}

/** 연구 목표 갈래: 없음, 카드마다(지금 목표 · 갈래별 다음 칸), 쉰다 */
function researchVariants(s: GameState): { label: string; state: GameState }[] {
  if (researchClosed(ch1, s)) return [{ label: 'closed', state: s }];
  const out: { label: string; state: GameState }[] = [];
  const none = structuredClone(s);
  delete none.research.target;
  refreshVillageCandidates(ch1, none);
  out.push({ label: 'none', state: none });
  const cards = decisionModel(tr, ch1, s)!.plan!.research.cards;
  for (const card of cards) {
    const v = structuredClone(s);
    const err = applyCommand(ch1, v, { type: 'setResearch', target: card.id as string });
    if (err) continue; // 고를 수 없는 카드(잠김 등)
    out.push({ label: String(card.id), state: v });
  }
  if (!cards.some((c) => c.id === 'rest')) {
    const rest = structuredClone(s);
    if (!applyCommand(ch1, rest, { type: 'setResearch', target: 'rest' })) out.push({ label: 'rest', state: rest });
  }
  return out;
}

/** 한 상태의 전략 팝업을 모든 조합으로 그린다. 그린 조합 수와 큰 일 수를 돌려준다 */
function sweep(s: GameState, where: string): { combos: number; majors: number } {
  let combos = 0;
  let majors = 0;
  for (const { label, state } of researchVariants(s)) {
    const at = `${where} research=${label}`;
    const model = decisionModel(tr, ch1, state);
    if (!model?.plan) throw new Error(`${at}: no plan model`);
    const plan = model.plan;
    const food = model.choices.filter((c) => c.group === 'food');
    const village = model.choices.filter((c) => c.group === 'village');
    const major = model.choices.filter((c) => c.group === 'major');
    const sections = plan.sections.map((x) => x.id);
    expect(sections[0], at).toBe('research');
    majors += major.length;
    const draw = (open: string, picked: string[], fit = 0) => {
      try {
        const research = plan.researchStatus(picked);
        expect(research.text, `${at} ${picked.join('+')}`).toBeTruthy();
        plan.check(picked);
        const h = html(<CommandPanel def={ch1} state={state} model={model} send={noop} initialOpen={open} initialPicked={picked} initialFit={fit} />);
        expect(h, `${at} 누락 문자열`).not.toContain('⟨');
        combos += 1;
      } catch (e) {
        throw new Error(`${at} open ${open} picked=${picked.join('+')}: ${(e as Error).message}`);
      }
    };
    // 예전 팝업 훑기(S3-B-c-1까지)의 그리기를 모두 덮는다 — 예전 ⓪ 연구 단계 = 연구 칸, ① = 식량 칸, ② = 마을 일 칸 (2026-12-04 범위 확인)
    // 처음 모습 (이어지는 마을 일이 골라져 있음, 예전 팝업 전체) 칸마다 + 줄임 끝 단계
    for (const sec of sections) draw(sec, plan.initial);
    draw('food', plan.initial, FIT_MAX);
    // 아무것도 고르지 않음 (예전 ⓪ · ①의 빈 상태)
    draw('research', []);
    draw('food', []);
    for (const f of food) {
      draw('research', [f.id]);
      draw('food', [f.id]);
      for (const v of village) {
        draw('village', [f.id, v.id]);
        draw('research', [f.id, v.id]);
      }
    }
    for (const m of major) {
      draw('research', [m.id]);
      draw('food', [m.id]);
      draw('village', [m.id]);
      // 마을 일이 골라진 채로 큰 일을 누른 순간 (상태가 잠깐 이렇게 될 수 있다)
      for (const v of village) draw('research', [m.id, v.id]);
    }
  }
  return { combos, majors };
}

// 기본 npm test는 시드 하나(약 30초), 시드 셋 전체는 `npm run test:sweep` (--mode sweep, 단계 끝에 한 번)
const FULL = import.meta.env.MODE === 'sweep';
const SEEDS = FULL ? ['sweep-a', 'sweep-b', 'sweep-c'] : ['sweep-a'];

describe('명령판 훑기 (S1 ⚑ 1차 재발 막기, S3-B-c-2부터 명령판)', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

  it(`봄 시작 1년차 12달 × 시드 ${SEEDS.length}개: 모든 후보 조합으로 명령판 칸을 펼쳐 그려도 오류가 없다 (큰 일 포함)`, () => {
    let majors = 0;
    let combos = 0;
    for (const seed of SEEDS) {
      const s = createGame(ch1, { seed });
      for (let m = 0; m < 12; m++) {
        keepAlive(ch1, s);
        const at = passBriefing(ch1, structuredClone(s));
        expect(at.step, `${seed} m${m}`).toBe('policy');
        const r = sweep(at, `${seed} turn${at.turn} ${at.month}월`);
        majors += r.majors;
        combos += r.combos;
        playTurn(ch1, s, firstChoice);
        if (s.step === 'ended') throw new Error(`${seed}: ended ${s.ending?.id}`);
        applyCommand(ch1, s, { type: 'nextMonth' });
      }
    }
    expect(majors, '큰 일 후보가 한 번은 나와야 시험이 뜻이 있다').toBeGreaterThan(0);
    expect(combos).toBeGreaterThan(30 * SEEDS.length);
    expect(warn).not.toHaveBeenCalled();
  }, 600_000); // 혼자 286초 (2026-12-03), 한도 600초

  it('계절 턴(year2_spring) 1턴: 모든 후보 조합으로 명령판 칸을 펼쳐 그려도 오류가 없다', () => {
    const s = createGame(ch1, { seed: 'sweep-season', presetId: 'year2_spring' });
    const at = passBriefing(ch1, s);
    expect(at.work.turn.kind).toBe('season');
    const r = sweep(at, 'year2_spring');
    expect(r.combos).toBeGreaterThan(10);
    expect(warn).not.toHaveBeenCalled();
  }, 120_000);
});
