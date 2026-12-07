// 정산판 장부 줄 (S3-B-f-2): 예전 "이달 말 상자" · "장부 순서" 시험을 장부 줄(ledgerRows)로 옮겼다.
// 장부 순서 원칙(시작 → 얻은 것 → 쓴 것 → 최종)은 펼친 열(처음 · 얻음 · 씀 · 남음)과 얻음 · 씀 줄 차례로 본다.

import { describe, expect, it } from 'vitest';
import { chapters, commonStrings } from '../data/registry';
import { createGame, population, type GameState, type LedgerLine } from '../engine';
import { createTranslator } from '../i18n';
import { ch1, finishMonth, pick, pickFood, springGame } from '../test/fixtures';
import { ledgerRows, signedText } from './ledger';

const tr = createTranslator([commonStrings.ko, chapters['ch1']!.strings.ko], { tribe: '잿빛강 사람들' });
const kg = (v: string) => `${v}kg`;

/** 봄 3월 정산 상태에서 정산 줄만 바꿔 본다 */
function withRows(rows: LedgerLine[], fn?: (t: GameState) => void): GameState {
  const s0 = springGame('ledger');
  const s = finishMonth(ch1, pick(ch1, s0, s0.work.candidates[0]!.policyId));
  const t = structuredClone(s);
  const settle = t.work.reports.find((x) => x.slot === 'settlement')!;
  settle.rows = rows;
  fn?.(t);
  return t;
}

describe('장부 줄', () => {
  it('변화량 글: 부호 · 반올림 · 0 (부호 없는 "0kg")', () => {
    expect(signedText(182.4, kg)).toBe('+182kg');
    expect(signedText(-3, kg)).toBe('−3kg');
    expect(signedText(1234.6, kg)).toBe('+1,235kg');
    expect(signedText(0.3, kg)).toBe('0kg');
    expect(signedText(-0.4, kg)).toBe('0kg');
  });

  it('장부 순서: 얻은 것(큰 것부터) 다음 쓴 것(큰 것부터), 0.5kg 미만은 빼고, 펼친 열은 처음 · 얻음 · 씀 · 남음', () => {
    const t = withRows([
      { res: 'food', source: 'upkeep.food', delta: -285 },
      { res: 'food', source: 'village.gather', delta: 28 },
      { res: 'food', source: 'spoil', delta: -3 },
      { res: 'food', source: 'catch.reindeer', delta: 150 },
      { res: 'food', source: 'spoil', delta: 0.2 },
    ]);
    const food = ledgerRows(tr, ch1, t).find((r) => r.id === 'food')!;
    expect(food.gains!.lines.map((l) => l.delta)).toEqual([150, 28]);
    expect(food.spends!.lines.map((l) => l.delta)).toEqual([-285, -3]);
    expect(food.totals).toMatchObject({ gain: '+178kg', spend: '−288kg' });
    expect(Object.keys(food.totals!)).toEqual(['start', 'gain', 'spend', 'end']);
  });

  it('얻음 · 씀 줄은 넉넉할 때 넷, 줄일 때 둘 (넘치면 마지막 줄이 "그 밖 n개", 같은 묶음 규칙)', () => {
    const many: LedgerLine[] = [5, 4, 3, 2, 1, 0.9].map((d, i) => ({ res: 'food', source: `catch.x${i}`, delta: d * 10 }));
    const food = ledgerRows(tr, ch1, withRows(many)).find((r) => r.id === 'food')!;
    expect(food.gains!.lines).toHaveLength(4);
    expect(food.gains!.compact).toHaveLength(2);
    expect(food.gains!.lines.at(-1)!.label).toMatch(/그 밖/);
    expect(food.gains!.compact.at(-1)!.label).toMatch(/그 밖/);
    // 그 밖은 남은 줄의 합
    expect(food.gains!.compact.reduce((a, l) => a + l.delta, 0)).toBeCloseTo(159);
  });

  it('물자: 하나만 바뀌면 그 이름 줄(처음 · 얻음 · 씀 · 남음), 둘 이상이면 "물자" 한 줄(물자마다 부호 · 표), 0이면 줄 없음', () => {
    const one = ledgerRows(tr, ch1, withRows([{ res: 'hide', source: 'policy.tan_hides', delta: -3 }]));
    expect(one.map((r) => r.id)).toContain('hide');
    expect(one.map((r) => r.id)).not.toContain('goods');
    const hide = one.find((r) => r.id === 'hide')!;
    expect(hide.deltaText).toBe('−3장');
    expect(hide.totals).toBeDefined();

    const two = ledgerRows(
      tr,
      ch1,
      withRows([
        { res: 'hide', source: 'policy.tan_hides', delta: -3 },
        { res: 'net', source: 'policy.tan_hides', delta: 1 },
      ]),
    );
    const goods = two.find((r) => r.id === 'goods')!;
    expect(goods.name).toBe('물자');
    expect(goods.parts!.map((p) => [p.name, p.deltaText])).toEqual([
      ['가죽', '−3장'],
      ['그물', expect.stringMatching(/^\+1/)],
    ]);
    expect(goods.items!.map((x) => x.id)).toEqual(['hide', 'net']);
    // 식량 · 장작 + 물자 한 줄 (+ 사람) = 많아야 4줄
    expect(two.length).toBeLessThanOrEqual(4);

    const zero = ledgerRows(
      tr,
      ch1,
      withRows([
        { res: 'hide', source: 'policy.tan_hides', delta: -1 },
        { res: 'hide', source: 'policy.tan_hides', delta: 1 },
      ]),
    );
    expect(zero.map((r) => r.id)).not.toContain('hide');
    expect(zero.map((r) => r.id)).not.toContain('goods');
  });

  it('사람 줄은 사람 수가 바뀐 턴만, 바뀌지 않은 줄의 변화량은 "0kg"', () => {
    const t = withRows([{ res: 'food', source: 'upkeep.food', delta: -10 }], (x) => {
      const settle = x.work.reports.find((r) => r.slot === 'settlement')!;
      settle.from.firewood = x.stores.firewood;
      if (settle.to) settle.to.firewood = x.stores.firewood;
      x.work.start.firewood = x.stores.firewood;
      x.work.start.population = population(x);
    });
    const rows = ledgerRows(tr, ch1, t);
    expect(rows.map((r) => r.id)).not.toContain('people');
    expect(rows.find((r) => r.id === 'firewood')!.deltaText).toBe('0kg');
  });

  it('경고 줄: 식량은 상단 띠와 같은 잣대(며칠치), 장작은 가을 · 겨울에만', () => {
    // 1년차 2월(겨울)은 식량 · 장작이 모자라 경고가 걸린다
    const feb = finishMonth(ch1, pickFood(ch1, createGame(ch1, { seed: 'ui-feb', presetId: 'year1_feb' })));
    const rows = ledgerRows(tr, ch1, feb);
    expect(rows.find((r) => r.id === 'food')!.warn).toBe(true);
    // 봄 3월: 장작이 적어도 장작 경고는 없다
    const spring = ledgerRows(tr, ch1, withRows([]));
    expect(spring.find((r) => r.id === 'firewood')!.warn).toBe(false);
  });

  it('덕분에 아낀 양은 펼친 줄 아래 한 줄', () => {
    const t = withRows([{ res: 'food', source: 'upkeep.food', delta: -10 }], (x) => {
      x.work.reports.find((r) => r.slot === 'settlement')!.savings = [{ res: 'meat_dried', source: 'tech.drying', kg: 12.4 }];
    });
    expect(ledgerRows(tr, ch1, t).find((r) => r.id === 'food')!.notes).toEqual([expect.stringMatching(/덕분에 12kg 덜 상함$/)]);
  });
});
