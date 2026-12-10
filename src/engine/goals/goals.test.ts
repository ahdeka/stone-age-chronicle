// 세 과제 · 결말 · 이웃 상태 (S2-b, DESIGN.md §C5 · §C7)

import { describe, expect, it } from 'vitest';
import { ch1, choose, finishMonth, keepAlive, passBriefing, pickFood, run, springGame, toFirstSeason, tweakDef } from '../../test/fixtures';
import { applyCommand } from '../core/reduce';
import { firstChoice, playTurn } from '../headless';
import { living } from '../people/people';
import { refreshGoals } from './progress';
import { chapterResult } from './result';
import { deserialize, SAVE_FORMAT } from '../save/save';
import { SAVE_VERSION } from '../save/version';
import type { ChapterDefinition, GameState, Id } from '../types';

const done = (s: GameState, ...ids: Id[]) => {
  for (const id of ids) Object.assign(s.tech[id]!, { status: 'done', progress: 99, doneMonth: s.month - 1 });
};
const points = (s: GameState) => Object.fromEntries(Object.entries(s.goals).map(([id, g]) => [id, g.points]));
/** 사건 없이 한 턴을 정산까지 */
const quiet = tweakDef((d) => {
  d.content.events = d.content.events.filter((e) => e.scope !== 'person' && e.scope !== 'village');
});
const settleTurn = (def: ChapterDefinition, s: GameState) => finishMonth(def, pickFood(def, s));

/** 세 과제의 점이 모두 맞는 상태 (식량 ③은 첫 수확 뒤 겨울 석 달) */
function allSolved(s: GameState): void {
  done(s, 'grinding_stone', 'first_harvest', 'tent_repair', 'pit_house');
  // 지나간 겨울을 굶주림 없이 넘긴 것은 맞은 점(reached)으로 남아 있다 (달마다 이어짐은 정산이 다시 센다)
  s.goals['food_stability']!.reached[2] = true;
  s.flags['village_founded'] = s.month;
  s.flags['village_site.river'] = s.month;
  s.neighbors['reed_lake']!.met = true;
  s.neighbors['reed_lake']!.standing = 'ally';
}

describe('세 과제의 점', () => {
  it('새 판: 이웃 셋과 과제 셋이 빈 채로 있다', () => {
    const s = springGame('g0');
    expect(Object.keys(s.neighbors)).toEqual(['reed_lake', 'marsh_folk', 'drifters']);
    expect(s.neighbors['reed_lake']).toEqual({ met: false, stage: 'none', standing: 'none', grudge: 0, favor: 0 });
    expect(points(s)).toEqual({ food_stability: 0, permanent_home: 0, expansion: 0 });
  });

  it('점은 앞에서부터: 뒷 점(움집)이 먼저 맞아도 앞 점(집 갈래 칸 둘)이 맞기 전에는 켜지지 않고, 맞는 턴에 함께 켜진다', () => {
    const s = springGame('g1');
    done(s, 'pit_house');
    refreshGoals(ch1, s);
    expect(s.goals['permanent_home']!.points).toBe(0);
    expect(s.goals['permanent_home']!.reached).toEqual([false, true, false]);
    done(s, 'tent_repair');
    const lit = refreshGoals(ch1, s);
    expect(s.goals['permanent_home']!.points).toBe(2);
    expect(lit.filter((x) => x.goal === 'permanent_home').map((x) => x.point)).toEqual([1, 2]);
  });

  it('한 번 맞은 점은 남는다 (이웃 사이가 나중에 바뀌어도)', () => {
    const s = springGame('g2');
    s.neighbors['marsh_folk']!.standing = 'trade';
    refreshGoals(ch1, s);
    expect(s.goals['expansion']!.points).toBe(2);
    s.neighbors['marsh_folk']!.standing = 'enemy';
    refreshGoals(ch1, s);
    expect(s.goals['expansion']!.points).toBe(2);
  });

  it('부족의 확장: ② 오가는 사이 = 교역 · 빚 · 받아들임 이상, ③ 협력 = 동맹 · 산하 · 복종 (길 = 이웃.사이)', () => {
    for (const [standing, want] of [['debt', 2], ['adopted', 2], ['enemy', 1], ['vassal', 3], ['subject', 3]] as const) {
      const s = springGame('g3');
      s.neighbors['marsh_folk']!.standing = standing;
      refreshGoals(ch1, s);
      expect(s.goals['expansion']!.points, standing).toBe(want);
      if (want >= 2) expect(s.goals['expansion']!.path).toBe(`marsh_folk.${standing}`);
    }
  });

  it('1년차에 갈대호수를 만나면(사건 효과) 그 턴 정산에서 확장 ①이 켜진다', () => {
    const ev = ch1.content.events.find((e) => e.id === 'reed_lake_first_meeting')!;
    expect(JSON.stringify(ev.options)).toContain('"type":"neighbor","id":"reed_lake","met":true');
    const s = springGame('g4');
    const next = run(ch1, s, { type: 'debug', debug: { op: 'forceEvent', eventId: 'reed_lake_first_meeting' } } as never);
    const opt = ev.options.find((o) => JSON.stringify(o.effects).includes('"met":true'))!.id;
    const e = finishMonth(quiet, pickFood(quiet, passBriefingWith(next, opt)));
    expect(e.neighbors['reed_lake']!.met).toBe(true);
    expect(e.goals['expansion']!.points).toBe(1);
    expect(e.goals['expansion']!.at).toEqual([e.month]);
    expect(e.work.reports.at(-1)!.lines.some((l) => l.key === 'line.goal.point')).toBe(true);
  });

  it('식량 ③: 첫 수확이 켜진 뒤 시작한 겨울 한 철을 굶주림 없이 넘기면 (배급 감축은 괜찮다)', () => {
    const s = springGame('g5');
    done(s, 'grinding_stone', 'first_harvest');
    s.tech['first_harvest']!.doneMonth = 9;
    // 겨울 석 달 이어짐이 수확 뒤에 시작했다
    s.counters['winter_fed_streak'] = 3;
    s.counters['winter_fed_from'] = 10;
    refreshGoals(ch1, s);
    expect(s.goals['food_stability']!.points).toBe(3);
    expect(s.goals['food_stability']!.path).toBe('first_harvest');
    // 수확이 겨울 한가운데 켜졌으면 그 겨울은 세지 않는다
    const t = springGame('g6');
    done(t, 'grinding_stone', 'first_harvest');
    t.tech['first_harvest']!.doneMonth = 11;
    t.counters['winter_fed_streak'] = 3;
    t.counters['winter_fed_from'] = 10;
    refreshGoals(ch1, t);
    expect(t.goals['food_stability']!.points).toBe(2);
  });

  it('식량 ③ (턴 진행): 첫 수확 뒤 계절 턴 겨울을 넉넉히 넘기면 켜지고, 굶주리면 켜지지 않는다', () => {
    const run4 = (starve: boolean) => {
      const s = toFirstSeason(quiet);
      done(s, 'grinding_stone', 'first_harvest');
      for (let t = 0; t < 4 && s.step !== 'ended'; t++) {
        const winter = s.work.turn.firstMonth % 12 === 10; // 12월에 시작하는 철
        keepAlive(quiet, s);
        if (starve && winter) s.stores.food = [];
        playTurn(quiet, s, firstChoice);
        if (s.step === 'settlement') applyCommand(quiet, s, { type: 'nextMonth' });
        passBriefing(quiet, s);
      }
      return s;
    };
    expect(run4(false).goals['food_stability']!.points).toBe(3);
    expect(run4(true).goals['food_stability']!.points).toBe(2);
  });
});

/** 월초 사건 결정에서 이 선택지를 고른다 */
function passBriefingWith(s: GameState, option: string): GameState {
  return s.step === 'decision' ? choose(ch1, s, option) : s;
}

describe('신석기와 결말 넷 (고정 상태)', () => {
  it('세 과제가 모두 풀린 턴의 끝 = 신석기 (깃발 neolithic, 결말 neolithic)', () => {
    const s = springGame('e1');
    allSolved(s);
    const e = settleTurn(quiet, s);
    expect(points(e)).toEqual({ food_stability: 3, permanent_home: 3, expansion: 3 });
    expect(e.flags['neolithic']).toBe(e.month);
    expect(e.ending).toEqual({ id: 'neolithic', kind: 'victory', month: e.month });
    expect(e.step).toBe('ended');
  });

  it('두 과제만 풀리면 신석기가 아니다', () => {
    const s = springGame('e2');
    allSolved(s);
    s.neighbors['reed_lake']!.standing = 'trade';
    const e = settleTurn(quiet, s);
    expect(e.flags['neolithic']).toBeUndefined();
    expect(e.ending).toBeUndefined();
  });

  it('60달 → 떠도는 사람들로 남다. 같은 턴에 세 과제가 풀리면 신석기가 앞선다', () => {
    const s = springGame('e3');
    s.month = 60;
    expect(settleTurn(quiet, structuredClone(s)).ending?.id).toBe('wanderers');
    allSolved(s);
    expect(settleTurn(quiet, s).ending?.id).toBe('neolithic');
  });

  it('분열과 멸족', () => {
    const s = springGame('e4');
    s.cohesion = 1;
    s.counters['low_cohesion_months'] = 2;
    expect(settleTurn(quiet, s).ending?.id).toBe('ruin_split');
    let t = springGame('e5');
    for (const p of living(t)) t = run(quiet, t, { type: 'debug', debug: { op: 'kill', personId: p.id } });
    expect(settleTurn(quiet, t).ending).toMatchObject({ id: 'ruin_extinct', kind: 'defeat' });
  });
});

describe('ChapterResult', () => {
  it('과제마다 점과 푼 길, 남은 조언자(처음 사람인가), 떠난 사람 칸, 이웃 장부', () => {
    const s = springGame('r1');
    allSolved(s);
    s.neighbors['marsh_folk']!.grudge = 2;
    const e = settleTurn(quiet, s);
    const r = chapterResult(ch1, e);
    expect(r.ending?.id).toBe('neolithic');
    expect(r.goals).toEqual({
      food_stability: { points: 3, path: 'first_harvest' },
      permanent_home: { points: 3, path: 'river' },
      expansion: { points: 3, path: 'reed_lake.ally' },
    });
    expect(r.advisors).toEqual([
      { seat: 'elder', person: 'kern', first: true },
      { seat: 'hunt_leader', person: 'rokan', first: true },
      { seat: 'seed', person: 'asha', first: true },
      { seat: 'artisan', person: 'mora', first: true },
    ]);
    expect(r.departed).toEqual([]);
    expect(r.neighbors['reed_lake']).toEqual({ met: true, standing: 'ally', favor: 0, grudge: 0 });
    expect(r.neighbors['marsh_folk']).toEqual({ met: false, standing: 'none', favor: 0, grudge: 2 });
    expect(r.cellsDone).toEqual(expect.arrayContaining(['grinding_stone', 'first_harvest', 'pit_house']));
  });
});

describe('세이브 v10 → v11 (이웃 깃발)', () => {
  it('옛 갈대호수 깃발 · 계수를 이웃 상태로 옮기고 지운다. 만난 판은 확장 ①이 켜진 채로', () => {
    const s = springGame('m1');
    const v10 = structuredClone(s) as unknown as Record<string, unknown>;
    v10['saveVersion'] = 10;
    v10['neighbors'] = {};
    v10['goals'] = {};
    v10['flags'] = { ...s.flags, reed_lake_met: 3, turned_away_reed_lake: 2, reed_lake_grudge: 4, winter_fed_full: 1 };
    v10['counters'] = { ...s.counters, reed_lake_relation: 3 };
    const r = deserialize(JSON.stringify({ format: SAVE_FORMAT, generation: 'monthly', saveVersion: 10, chapterId: 'ch1', savedAt: null, state: v10 }), ch1);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.saveVersion).toBe(SAVE_VERSION);
    expect(r.state.neighbors['reed_lake']).toEqual({ met: true, stage: 'none', standing: 'none', favor: 3, grudge: 3, contact: r.state.turn });
    expect(r.state.neighbors['drifters']).toEqual({ met: false, stage: 'none', standing: 'none', favor: 0, grudge: 0 });
    for (const k of ['reed_lake_met', 'turned_away_reed_lake', 'reed_lake_grudge', 'winter_fed_full']) expect(r.state.flags[k]).toBeUndefined();
    expect(r.state.counters['reed_lake_relation']).toBeUndefined();
    expect(r.state.goals['expansion']!.points).toBe(1);
    // 옮긴 판이 이어서 돈다
    const e = settleTurn(ch1, r.state);
    expect(['settlement', 'decision']).toContain(e.step);
  });
});
