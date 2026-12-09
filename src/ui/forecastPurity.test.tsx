// 미리 보기의 순수성 (S3-B-c-2 확인, 2026-12-04): 명령판의 끝 예상 · 카드 예상 수확 · 박차 미리 보기 · 연구 한 줄 · 막힘 검사는
// 게임 상태와 난수 상태(시드 진행)를 바꾸지 않는다. 같은 세이브에서
//  (a) 미리 보기를 여러 번 돌린 뒤 턴을 보낸 결과와
//  (b) 미리 보기 없이 턴을 보낸 결과가
// 한 글자도 다르지 않아야 한다. 1년차 달 턴(봄 시작 3월 · 2월)과 계절 턴(2년차 봄)에서 본다.

import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { chapters, commonStrings } from '../data/registry';
import { applyCommand, createGame, findPolicy, type GameState } from '../engine';
import { createTranslator } from '../i18n';
import { ch1, finishMonth, passBriefing } from '../test/fixtures';
import { decisionModel } from './components/Decision';
import { CommandPanel } from './screens/CommandPanel';
import { TreeContext, type TreeApi } from './tree';
import { I18nProvider } from './i18n';
import { MotionProvider } from './motion';

const tables = [commonStrings.ko, chapters['ch1']!.strings.ko];
const tr = createTranslator(tables, { tribe: '잿빛강 사람들' });
const noop = () => {};
const treeApi: TreeApi = { open: noop, close: noop, isOpen: false };

/** 세이브처럼 JSON 글로 둔 전략 고르기 직전 상태 */
function saveAt(presetId: string | undefined, seed: string): string {
  const s = passBriefing(ch1, createGame(ch1, { seed, ...(presetId ? { presetId } : {}) }));
  expect(s.step).toBe('policy');
  return JSON.stringify(s);
}

/** 미리 보기와 상관없이 정한 계획: 첫 식량 후보 + "모두 먹을 것 모으기" */
function planOf(s: GameState): string[] {
  const slot = (uid: string) => findPolicy(ch1, s.work.candidates.find((c) => c.uid === uid)!.policyId);
  const food = s.work.candidates.find((c) => slot(c.uid).slot === 'food')!.uid;
  const idle = s.work.candidates.find((c) => slot(c.uid).idle)?.uid;
  return idle ? [food, idle] : [food];
}

/** 턴을 보내고 끝까지(사건은 첫 선택지) — 결과 상태 글 */
function sendTurn(s: GameState): string {
  const err = applyCommand(ch1, s, { type: 'choosePlan', uids: planOf(s) });
  expect(err).toBeUndefined();
  return JSON.stringify(finishMonth(ch1, s));
}

/** 명령판이 하는 미리 보기를 모두, 여러 번 */
function previewAll(s: GameState): number {
  let n = 0;
  for (let round = 0; round < 3; round++) {
    const model = decisionModel(tr, ch1, s)!; // 식량 카드 예상 수확 (probeTurn)
    const plan = model.plan!;
    const food = model.choices.filter((c) => c.group === 'food');
    const village = model.choices.filter((c) => c.group === 'village');
    const major = model.choices.filter((c) => c.group === 'major');
    for (const f of food) {
      plan.boostNote(f.id);
      for (const v of village) {
        const ids = [f.id, v.id];
        plan.forecast(ids);
        plan.researchStatus(ids);
        plan.check(ids);
        plan.labor(ids);
        plan.growthMeta(f.id, v.id);
        n += 1;
      }
    }
    for (const m of major) {
      plan.forecast([m.id]);
      plan.researchStatus([m.id]);
      n += 1;
    }
    // 명령판 그리기 (고른 상태 · 줄임 단계 포함)
    renderToString(
      <MotionProvider>
        <I18nProvider tables={tables} globals={{ tribe: '잿빛강 사람들' }}>
          <TreeContext.Provider value={treeApi}>
            <CommandPanel def={ch1} state={s} model={model} send={noop} initialPicked={planOf(s)} initialStep="village" />
          </TreeContext.Provider>
        </I18nProvider>
      </MotionProvider>,
    );
  }
  return n;
}

describe('미리 보기의 순수성 (끝 예상 · 예상 수확 · 박차 미리 보기)', () => {
  const cases: [string, string | undefined, string][] = [
    ['1년차 봄 3월 (달 턴)', undefined, 'pure-spring'],
    ['1년차 2월 (달 턴, year1_feb)', 'year1_feb', 'pure-feb'],
    ['2년차 봄 (계절 턴, year2_spring)', 'year2_spring', 'pure-season'],
  ];
  for (const [name, preset, seed] of cases) {
    it(`${name}: 미리 보기를 여러 번 돌려도 상태 · 난수가 그대로이고, 보낸 턴의 결과가 미리 보기 없이 보낸 것과 같다`, () => {
      const saved = saveAt(preset, seed);
      // (a) 미리 보기를 돌린 뒤
      const a = JSON.parse(saved) as GameState;
      const rngBefore = JSON.stringify(a.rng);
      expect(previewAll(a)).toBeGreaterThan(0);
      expect(JSON.stringify(a.rng), '난수 상태').toBe(rngBefore);
      expect(JSON.stringify(a), '상태 전체').toBe(saved);
      const afterPreview = sendTurn(a);
      // (b) 미리 보기 없이
      const b = JSON.parse(saved) as GameState;
      const plain = sendTurn(b);
      expect(afterPreview).toBe(plain);
      // 헛돌지 않았다: 턴이 실제로 정산까지 갔다
      expect((JSON.parse(plain) as GameState).step).toMatch(/settlement|ended/);
      expect(plain).not.toBe(saved);
    }, 60_000);
  }
});
