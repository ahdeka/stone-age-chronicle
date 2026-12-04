// 진행 화면 오른쪽 기둥 · 띠 그림의 순수 함수 시험 (S3-B-d-2)
// - 명령 요약 값은 지금 단계 글보다 앞서지 않는다 (글이 다 나온 단계의 끝 값까지만)
// - 단계 띠의 지난 것 · 지금 것 · 남은 것
// - 결정 창을 저절로 여는 시간 (결정 띠 뒤 decideOpen × 속도 배율)
// - 띠 그림을 자르는 자리: 단계 셋이 서로 다르고, 도착지가 없으면 야영지 넓게 · 가까이, 굴 야영지

import { describe, expect, it } from 'vitest';
import { availableOptions, createGame, type GameState } from '../engine';
import { ch1, choose, finishMonth, newGame, pick, toFirstSeason } from '../test/fixtures';
import { EVENT_PLACES, STRIP_SPAN, reportEvent, stripCrop } from './b/StageStrip';
import { LAND_POINTS, planRoute } from './b/landMarks';
import { decisionOpenDelay, orderTotals, signedText, stageTrail } from './progressSummary';

const isPhase = (slot: string) => slot === 'early' || slot === 'mid' || slot === 'late';

/** 대사냥 한 달: 결정을 기다리는 상태들과 끝 상태 */
function huntStates(): GameState[] {
  const out: GameState[] = [];
  let s = pick(ch1, newGame('sum-hunt'), 'reindeer_big_hunt');
  out.push(s);
  for (let guard = 0; guard < 5 && s.step === 'decision'; guard++) {
    const opts = availableOptions(ch1, s, s.work.decision!);
    s = choose(ch1, s, opts[0]!);
    out.push(s);
  }
  return out;
}

describe('명령 요약 (OrderSummary)', () => {
  it('지금 단계 글이 나오는 중이면 그 단계 시작 값, 다 나온 뒤에야 그 단계 끝 값 (앞서지 않는다)', () => {
    const states = [...huntStates(), finishMonth(ch1, pick(ch1, toFirstSeason(), 'season_forest_hunt'))];
    let checked = 0;
    for (const s of states) {
      const reports = s.work.reports;
      // 지금 단계 앞의 끝 값: 앞 단계의 끝, 첫 단계면 턴 초 값(상단 띠와 같은 기준 — 계절 턴은 초입 전에 들어온 몫이 있어 초입 시작 값과 다르다)
      let prev = { food: s.work.start.food, firewood: s.work.start.firewood };
      reports.forEach((r, i) => {
        if (!isPhase(r.slot)) return;
        const typing = orderTotals(s, i, false);
        expect(Math.round(typing.food.value), `${s.turn}/${i} 글 나오는 중`).toBe(Math.round(prev.food));
        expect(Math.round(typing.firewood.value)).toBe(Math.round(prev.firewood));
        const done = orderTotals(s, i, true);
        const end = r.to ?? reports[i + 1]?.from;
        if (end) {
          expect(Math.round(done.food.value), `${s.turn}/${i} 다 나옴`).toBe(Math.round(end.food));
          expect(done.counted).toBe(typing.counted + 1);
          prev = end;
        } else {
          // 결정을 기다리는 단계: 끝 값이 없으니 세지 않는다
          expect(done.counted).toBe(typing.counted);
        }
        checked++;
      });
    }
    expect(checked).toBeGreaterThan(6);
  });

  it('사람은 지난 단계의 죽음 · 떠남만큼 줄고 돌아옴만큼 는다, 턴 초 값은 상단 띠와 같은 기준(work.start)', () => {
    const s = structuredClone(finishMonth(ch1, pick(ch1, newGame('sum-people'), 'reindeer_big_hunt')));
    const early = s.work.reports.findIndex((r) => r.slot === 'early');
    s.work.reports[early]!.alerts.push({ kind: 'death', personId: 'x', what: 'cold' }, { kind: 'returned', personId: 'y', what: '' }, { kind: 'departed', personId: 'z', what: '' });
    expect(orderTotals(s, early, false).people.delta).toBe(0);
    expect(orderTotals(s, early, true).people.delta).toBe(-1);
    expect(orderTotals(s, early, true).people.value).toBe(s.work.start.population - 1);
    expect(orderTotals(s, 0, false).food.value).toBe(s.work.start.food);
  });

  it('부호 글: 화살표 없이 +n · −n · 0', () => {
    expect(signedText(60.4)).toBe('+60');
    expect(signedText(-1234)).toBe('−1,234');
    expect(signedText(0.3)).toBe('0');
  });
});

describe('단계 띠 (StageTrail)', () => {
  it('지난 것 · 지금 것 · 남은 것, 결과는 맨 끝 (계절 턴은 단계마다 달)', () => {
    const s = finishMonth(ch1, pick(ch1, toFirstSeason(), 'season_camp_work'));
    const mid = s.work.reports.findIndex((r) => r.slot === 'mid');
    const t = stageTrail(s, mid);
    expect(t.map((x) => x.slot)).toEqual(['early', 'mid', 'late', 'settlement']);
    expect(t.map((x) => x.mark)).toEqual(['past', 'now', 'next', 'next']);
    expect(t.slice(0, 3).every((x) => x.month !== undefined)).toBe(true);
    const settle = s.work.reports.findIndex((r) => r.slot === 'settlement');
    expect(stageTrail(s, settle).map((x) => x.mark)).toEqual(['past', 'past', 'past', 'now']);
  });
});

describe('결정 띠 여는 함수', () => {
  const base = 1500;
  it('결정을 기다리고 그 단계 글이 다 나왔을 때만, decideOpen × 속도 배율 뒤', () => {
    expect(decisionOpenDelay({ waiting: true, textDone: true, hold: false, base, mul: 0.6 })).toBe(900);
    expect(decisionOpenDelay({ waiting: true, textDone: true, hold: false, base, mul: 1 })).toBe(1500);
    expect(decisionOpenDelay({ waiting: true, textDone: false, hold: false, base, mul: 1 })).toBeNull();
    expect(decisionOpenDelay({ waiting: false, textDone: true, hold: false, base, mul: 1 })).toBeNull();
    // 개발용 단계 세우기(?stage=)에서는 열지 않는다
    expect(decisionOpenDelay({ waiting: true, textDone: true, hold: true, base, mul: 1 })).toBeNull();
  });
});

describe('단계 띠 그림 자르기 (stripCrop)', () => {
  const H = 108;
  const w = (box: string) => Number(box.split(' ')[2]);
  it('도착지가 있으면 단계 셋이 서로 다른 자리 (초입 = 야영지 · 한가운데 = 도착지 · 끝자락 = 둘 다 넓게)', () => {
    const s = newGame('strip');
    const boxes = (['early', 'mid', 'late'] as const).map((slot) => stripCrop(s, slot, 'north_forest', H));
    expect(new Set(boxes).size).toBe(3);
    expect(w(boxes[0]!)).toBe(STRIP_SPAN.normal);
    expect(w(boxes[2]!)).toBeGreaterThanOrEqual(STRIP_SPAN.wide);
    // 끝자락은 야영지와 도착지를 가로로 함께 담는다
    const [x, , ww] = boxes[2]!.split(' ').map(Number) as [number, number, number];
    const camp = LAND_POINTS[s.campPlace]!;
    const dest = LAND_POINTS['north_forest']!;
    expect(x <= Math.min(camp.x, dest.x) && x + ww >= Math.max(camp.x, dest.x)).toBe(true);
  });

  it('도착지가 없거나 야영지 자신이면: 초입 · 끝자락 = 야영지 넓게, 한가운데 = 야영지 가까이', () => {
    const s = newGame('strip');
    for (const target of [null, '$camp']) {
      const [e, m, l] = (['early', 'mid', 'late'] as const).map((slot) => stripCrop(s, slot, target, H));
      expect(e).toBe(l);
      expect(m).not.toBe(e);
      expect(w(e!)).toBe(STRIP_SPAN.wide);
      expect(w(m!)).toBe(STRIP_SPAN.close);
    }
  });

  it('굴 야영지: 굴 둘레에서 떠나 숲으로, 사건 장소가 있으면 한가운데는 그 장소', () => {
    const s = createGame(ch1, { seed: 'strip-cave', presetId: 'year2_cave' });
    expect(s.campPlace).toBe('north_cave');
    const early = stripCrop(s, 'early', 'north_forest', 72);
    const mid = stripCrop(s, 'mid', 'north_forest', 72);
    const midEvent = stripCrop(s, 'mid', 'north_forest', 72, 'ice_breakup');
    expect(new Set([early, mid, midEvent]).size).toBe(3);
    // 굴에 살며 굴 근처 일(도착지 = 야영지 자신)이면 야영지 넓게 · 가까이
    expect(stripCrop(s, 'early', 'north_cave', 72)).toBe(stripCrop(s, 'late', 'north_cave', 72));
    // 땅 밖으로 나가지 않는다
    for (const b of [early, mid, midEvent, stripCrop(s, 'late', 'reed_lake', 72)]) {
      const [x, y, ww, hh] = b.split(' ').map(Number) as [number, number, number, number];
      expect(x >= 0 && y >= 0 && x + ww <= 1600 && y + hh <= 1000, b).toBe(true);
    }
  });

  it('사건 장소 표: 모두 장 정의의 사건, 자리는 땅 위 자리 · 닻 · 야영지', () => {
    const ids = new Set(ch1.content.events.map((e) => e.id));
    for (const [ev, at] of Object.entries(EVENT_PLACES)) {
      expect(ids.has(ev), ev).toBe(true);
      expect(at in LAND_POINTS || at === '$camp' || at === '$near', at).toBe(true);
    }
  });

  it('보고의 사건과 경로로 실제 한 턴의 자리를 고른다 (대사냥 한가운데 사건)', () => {
    const states = huntStates();
    const end = states[states.length - 1]!;
    const route = planRoute(ch1, end);
    const mid = end.work.reports.find((r) => r.slot === 'mid')!;
    expect(reportEvent(mid)).toBeDefined();
    const boxes = end.work.reports.filter((r) => isPhase(r.slot)).map((r) => stripCrop(end, r.slot as 'early', route?.target ?? null, H, reportEvent(r)));
    expect(new Set(boxes).size).toBe(3);
  });
});
