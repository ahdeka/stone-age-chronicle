// 1년차 비교 시험 (S2-c 끝 값으로 다시 찍음, 2026-12-02. 그 전은 S2-a · 처음은 S1-c-1 끝 값).
// S2-c에서 바뀐 까닭 (실험으로 확인: 1년 규칙을 끄면(protectMonths 0) 시드 4개는 S2-a 값과 같고, base-1은 11월까지 같다.
//   base-1의 12월 차이는 11월에 로칸이 굶어 죽어 티르가 자리를 이은 것 — 자리 잇기):
//   ① 1년 규칙: 1년차 조언자는 굶주림 쓰러짐에서 빠지고 죽음 효과는 다침으로 (판정 난수 차례도 달라진다)
//   ② 자리 잇기: 조언자가 죽으면 다음 사람이 자리에 앉는다
//   관계 단계 · 미는 카드는 수치를 바꾸지 않는다. 연대기 줄 수는 관계 판정 줄(5 · 8 · 11 · 2월)만큼 늘었다
// S2-c2(판정 방식: 1년차 달마다 부호 · 문턱 2 · 오르는 사람 상한 2)에서 다시 찍음: 연대기 줄 수만 바뀌고(관계 판정 줄이 줄어듦) 다른 값은 같다
// (S2-a 기록)
// S2-a에서 바뀐 까닭 (실험으로 확인: 두 가지를 되돌리면 시드 5개 모두 S1-c-1 값과 같다. 나이 바꿈은 영향 없음):
//   ① 사람 id가 새 이름으로 바뀌어(bawi → rokan 등) 엔진이 사람을 id 순으로 도는 차례가 달라졌다
//      (병 · 추위 · 회복 판정 upkeep, 무리 고르기 sortForCrew, 누구 고르기 resolveWho) → 같은 시드에서 난수를 쓰는 사람이 달라짐
//   ② 어른 자리가 서리(66) → 케른(68)으로 옮겨 어른 자리를 고르는 사건 · 조건의 사람이 달라졌다
// 화면 작업(S1-c-2 · S3)이 엔진 결과를 바꾸지 않는지 보는 그물이다. 엔진·콘텐츠·밸런스를 일부러 바꿨으면
// 바뀐 값을 확인한 뒤 `npx vitest run -u src/engine/month/year1.baseline.test.ts`로 다시 찍는다.
//
// 비교하는 것: 시드 5개 × 1년차 12달(3월~2월, 봄 프리셋), 달마다
//   고른 전략(식량 · 마을 일) · 연구 목표와 연구 칸 · 인구 · 사망 누계 · 식량 kg · 장작 kg · 결속 · 굶주림 단계 · 켜진 칸 · 연대기 줄 수
// 전략: 첫 번째 후보(firstChoice) + 목표가 비면 열린 칸 중 데이터 순서로 첫 칸(3월 제외), 사건은 첫 선택지

import { describe, expect, it } from 'vitest';
import { ch1 } from '../../test/fixtures';
import { createGame } from '../core/createGame';
import { applyCommand } from '../core/reduce';
import { findPolicy } from '../core/lookup';
import { firstChoice, playTurn, type Strategy } from '../headless';
import { totalKg } from '../stores/food';
import { researchClosed } from '../tech/tech';
import { population } from '../people/people';

const SEEDS = ['base-1', 'base-2', 'base-3', 'base-4', 'base-5'];

const strat: Strategy = {
  ...firstChoice,
  pickResearch: (def, s) => {
    if (researchClosed(def, s) || s.research.target !== undefined) return undefined;
    return def.tech.cells.find((c) => s.tech[c.id]?.status === 'open' || s.tech[c.id]?.status === 'active')?.id;
  },
};

function year1(seed: string) {
  const s = createGame(ch1, { seed });
  const rows: string[] = [];
  for (let m = 0; m < 12 && s.step !== 'ended'; m++) {
    playTurn(ch1, s, strat);
    const plan = s.work.plan.map((e) => `${findPolicy(ch1, e.bound.policyId).slot}:${e.bound.policyId}`).join(',');
    const done = ch1.tech.cells.filter((c) => s.tech[c.id]?.status === 'done').map((c) => c.id).join(',');
    const dead = Object.values(s.people).filter((p) => !p.alive).length;
    rows.push(
      [
        `m${s.month}`,
        plan,
        `r=${s.research.target ?? '-'}`,
        `pop=${population(s)}`,
        `dead=${dead}`,
        `food=${Math.round(totalKg(s.stores.food))}`,
        `wood=${Math.round(s.stores.firewood)}`,
        `coh=${Math.round(s.cohesion)}`,
        `hunger=${s.hungerStage}`,
        `cells=${done || '-'}`,
        `chron=${s.chronicle.length}`,
      ].join(' '),
    );
    if (s.step === 'settlement') applyCommand(ch1, s, { type: 'nextMonth' });
  }
  return rows;
}

describe('1년차 비교 (S2-c 끝 값)', () => {
  for (const seed of SEEDS) {
    it(`시드 ${seed}: 12달 값이 찍어 둔 것과 같다`, () => {
      expect(year1(seed)).toMatchSnapshot();
    });
  }
});
