import { describe, expect, it } from 'vitest';
import { ch1, newGame, pick, springGame } from '../../test/fixtures';
import { firstChoice, playMonths } from '../headless';
import { createGame } from '../core/createGame';
import { deserialize, serialize, SAVE_FORMAT } from './save';
import { SAVE_VERSION } from './version';

describe('저장/불러오기', () => {
  it('결정 대기 중에 저장해도 그대로 돌아오고, 이어서 진행한 결과가 같다', () => {
    const a = pick(ch1, newGame('save'), 'reindeer_big_hunt');
    const r = deserialize(serialize(a, '2026-11-20T00:00:00Z'));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.savedAt).toBe('2026-11-20T00:00:00Z');
    expect(r.state).toEqual(a);
    const b = r.state;
    playMonths(ch1, a, firstChoice, 4);
    playMonths(ch1, b, firstChoice, 4);
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });

  it('v1(재설계 M1) 저장 파일은 최신 버전으로 옮겨진다', () => {
    const s = newGame('mig');
    const v1 = structuredClone(s) as unknown as Record<string, unknown>;
    v1['saveVersion'] = 1;
    delete (v1['shelter'] as Record<string, unknown>)['units'];
    const w = v1['work'] as Record<string, unknown>;
    delete w['advice'];
    delete w['maxHunger'];
    for (const r of w['reports'] as Record<string, unknown>[]) delete r['rows'];
    const file = JSON.stringify({ format: SAVE_FORMAT, generation: 'monthly', saveVersion: 1, chapterId: 'ch1', savedAt: null, state: v1 });
    const r = deserialize(file);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.saveVersion).toBe(SAVE_VERSION);
    expect(r.state.shelter.units).toBe(1);
    expect(r.state.work.advice).toEqual([]);
    expect(r.state.work.reports[0]!.rows).toEqual([]);
  });

  it('v2 저장 파일은 최신으로 옮겨지고 부족 이름은 빈 문자열(= 기본 이름)이 된다', () => {
    const v2 = structuredClone(newGame('mig3')) as unknown as Record<string, unknown>;
    v2['saveVersion'] = 2;
    delete v2['tribeName'];
    const file = JSON.stringify({ format: SAVE_FORMAT, generation: 'monthly', saveVersion: 2, chapterId: 'ch1', savedAt: null, state: v2 });
    const r = deserialize(file);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.saveVersion).toBe(SAVE_VERSION);
    expect(r.state.tribeName).toBe('');
  });

  it('v3 저장 파일: 고른 방침은 주 전략으로, 장작 덧집 깃발은 시설로 옮겨진다', () => {
    const s = pick(ch1, newGame('mig4'), 'reindeer_big_hunt');
    const v3 = structuredClone(s) as unknown as Record<string, unknown>;
    v3['saveVersion'] = 3;
    delete v3['facilities'];
    delete v3['projects'];
    (v3['flags'] as Record<string, number>)['wood_shed'] = 1;
    const w = v3['work'] as Record<string, unknown>;
    const entry = s.work.plan[0]!;
    w['chosen'] = entry.bound;
    w['place'] = entry.place;
    w['haul'] = [{ kind: 'raw_meat', kg: 40 }];
    delete w['plan'];
    delete w['planIndex'];
    delete w['savings'];
    v3['history'] = s.history.map(({ policyIds, ...h }) => ({ ...h, policyId: policyIds[0] }));
    const file = JSON.stringify({ format: SAVE_FORMAT, generation: 'monthly', saveVersion: 3, chapterId: 'ch1', savedAt: null, state: v3 });
    const r = deserialize(file);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.saveVersion).toBe(SAVE_VERSION);
    expect(r.state.facilities).toEqual({ wood_shed: 1 });
    expect(r.state.projects).toEqual({});
    expect(r.state.work.plan).toEqual([{ slot: 'food', bound: entry.bound, place: entry.place, haul: [{ kind: 'raw_meat', kg: 40 }] }]);
    expect(r.state.work.haul).toEqual([]);
    expect(r.state.work.savings).toEqual([]);
    expect(r.state.history.map((h) => h.policyIds)).toEqual(s.history.map((h) => h.policyIds));
  });

  it('v4 세이브는 월초 지표(며칠치·결속·일손·아픈 사람)를 채워 v5로 옮긴다', () => {
    const s = newGame();
    const v4 = structuredClone(s) as unknown as Record<string, unknown>;
    v4['saveVersion'] = 4;
    (v4['work'] as Record<string, unknown>)['start'] = { food: 300, firewood: 50, population: 30 };
    const file = JSON.stringify({ format: SAVE_FORMAT, generation: 'monthly', saveVersion: 4, chapterId: 'ch1', savedAt: null, state: v4 });
    const r = deserialize(file);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.work.start).toMatchObject({ food: 300, firewood: 50, population: 30, cohesion: s.cohesion });
    expect(typeof r.state.work.start.foodDays).toBe('number');
    expect(typeof r.state.work.start.sick).toBe('number');
  });

  it('새 달의 work.start는 그 달이 열릴 때의 지표다', () => {
    const s = newGame();
    expect(s.work.start.population).toBeGreaterThan(0);
    expect(s.work.start.cohesion).toBe(s.cohesion);
    expect(s.work.start.workers).toBeGreaterThan(0);
  });

  it('부족 이름이 저장 왕복에서 그대로 남는다', () => {
    const s = createGame(ch1, { seed: 'name', tribeName: '  흰여울   사람들 ' });
    expect(s.tribeName).toBe('흰여울 사람들');
    const r = deserialize(serialize(s));
    expect(r.ok && r.state.tribeName).toBe('흰여울 사람들');
  });

  it('이전 설계(카드 방식)의 저장 파일은 거부한다', () => {
    const old = JSON.stringify({ format: SAVE_FORMAT, saveVersion: 2, chapterId: 'ch1', savedAt: null, state: { turn: 3 } });
    expect(deserialize(old)).toEqual({ ok: false, error: 'error.save.oldDesign' });
  });

  it('JSON이 아니거나, 형식이 다르거나, 더 새 버전이거나, 깨진 파일은 거부한다', () => {
    expect(deserialize('{')).toEqual({ ok: false, error: 'error.save.notJson' });
    expect(deserialize('{"format":"x"}')).toEqual({ ok: false, error: 'error.save.format' });
    const good = JSON.parse(serialize(newGame())) as Record<string, unknown>;
    expect(deserialize(JSON.stringify({ ...good, saveVersion: 999 }))).toEqual({ ok: false, error: 'error.save.newer' });
    expect(deserialize(JSON.stringify({ ...good, state: { chapterId: 'ch1' } }))).toEqual({ ok: false, error: 'error.save.corrupt' });
  });
});

describe('세이브 v7 → v8 (S1, 연구)', () => {
  const file7 = (v7: Record<string, unknown>) => JSON.stringify({ format: SAVE_FORMAT, generation: 'monthly', saveVersion: 7, chapterId: 'ch1', savedAt: null, state: v7 });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const asV7 = (seed: string): Record<string, any> => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const v7 = structuredClone(springGame(seed)) as unknown as Record<string, any>;
    v7['saveVersion'] = 7;
    delete v7['research'];
    return v7;
  };

  it('칸 진척 철 → 일(× 칸 인원, 같은 비율), 연구 목표 = 마지막으로 일한 칸, 칸 전략 후보·기록·쿨다운', () => {
    // 돌창 손질(3명 칸)을 2/3철 일했고, 갈돌(2명 칸)은 선물로 절반을 받았다 (전략 고르기 단계)
    const v7 = asV7('mig8');
    v7['tech']['stone_spear'] = { status: 'active', progress: 2 / 3, gifted: 0, lastProgress: 2, log: [{ kind: 'work', amount: 1 / 3, month: 1 }, { kind: 'work', amount: 1 / 3, month: 2 }] };
    v7['tech']['grinding_stone'] = { status: 'active', progress: 0.5, gifted: 0.5, log: [{ kind: 'gift', amount: 0.5, month: 3 }] };
    v7['work']['candidates'] = [
      ...v7['work']['candidates'].filter((c: { policyId: string }) => !ch1.content.policies.find((p) => p.id === c.policyId)?.idle),
      { uid: 'old-cell', policyId: 'cell_stone_spear', crew: [], hint: 'sure', score: 0 },
    ];
    v7['history'] = [{ month: 1, monthId: 'thaw', turn: 1, kind: 'month', firstMonth: 1, policyIds: ['river_gather', 'cell_stone_spear'], reports: [], ledger: [], quiet: true }];
    v7['cooldowns'] = { cell_stone_spear: 9 };
    // 칸 진척이 있으면 장 정의 없이는 옮길 수 없다
    expect(deserialize(file7(v7))).toEqual({ ok: false, error: 'error.save.needsChapter' });
    const r = deserialize(file7(v7), (id) => (id === 'ch1' ? ch1 : undefined));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const st = r.state;
    expect(st.saveVersion).toBe(SAVE_VERSION);
    // 같은 비율: 2/3철 → 일 2 (칸 일 3의 2/3), 갈돌 절반 → 일 1 (칸 일 2의 절반)
    expect(st.tech['stone_spear']!.progress).toBeCloseTo(2, 6);
    expect(st.tech['grinding_stone']!.progress).toBeCloseTo(1, 6);
    expect(st.tech['grinding_stone']!.gifted).toBeCloseTo(1, 6);
    expect(st.tech['stone_spear']!.log.map((l) => l.amount)).toEqual([1, 1]);
    expect('lastProgress' in st.tech['stone_spear']!).toBe(false);
    // 연구 목표 = 마지막으로 부족이 일한 켜지지 않은 칸 (선물만 받은 갈돌이 아니다)
    expect(st.research).toEqual({ target: 'stone_spear', carry: 0 });
    expect(st.work.candidates.some((c) => c.policyId.startsWith('cell_'))).toBe(false);
    expect(st.work.candidates.some((c) => c.policyId === 'village_idle')).toBe(true);
    expect(st.history[0]!.policyIds).toEqual(['river_gather', 'research_stone_spear']);
    expect(st.cooldowns).toEqual({});
  });

  it('진행 중 턴의 칸 전략은 연구 항목으로 (그 턴의 칸 일은 연구 일로 셈)', () => {
    const v7 = asV7('mig8b');
    v7['step'] = 'decision';
    v7['tech']['tent_repair'] = { status: 'active', progress: 1 / 3, gifted: 0, log: [{ kind: 'work', amount: 1 / 3, month: 1 }] };
    v7['work']['plan'] = [
      { slot: 'food', bound: { uid: 'a', policyId: 'river_gather', crew: [], hint: 'sure', score: 0 }, haul: [] },
      { slot: 'growth', bound: { uid: 'b', policyId: 'cell_tent_repair', crew: ['bawi'], hint: 'sure', score: 0 }, haul: [] },
    ];
    const r = deserialize(file7(v7), ch1);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.work.plan.map((e) => [e.slot, e.bound.policyId])).toEqual([
      ['food', 'river_gather'],
      ['research', 'research_tent_repair'],
    ]);
    expect(r.state.research.target).toBe('tent_repair');
    expect(r.state.tech['tent_repair']!.progress).toBeCloseTo(1, 6);
  });

  it('발전 칸(작은 발전)은 마을 일 칸으로, 칸 진척이 없으면 장 정의 없이도 된다', () => {
    const v7 = asV7('mig8c');
    v7['work']['plan'] = [{ slot: 'growth', bound: { uid: 'b', policyId: 'net_making', crew: [], hint: 'sure', score: 0 }, haul: [] }];
    const r = deserialize(file7(v7));
    expect(r.ok && r.state.work.plan[0]!.slot).toBe('village');
    expect(r.ok && r.state.research).toEqual({ carry: 0 });
  });
});
