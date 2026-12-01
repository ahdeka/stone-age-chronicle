import { describe, expect, it } from 'vitest';
import { chapters, commonStrings } from '../../src/data/registry';
import { ch1, tweakDef } from '../../src/test/fixtures';
import { SCENE_IDS } from '../../src/assets/sceneIds';
import { deadYieldMods, notationIssues, uncoveredSeasons, validate } from './validate';

const strings = { ...commonStrings.ko, ...chapters['ch1']!.strings.ko };
const msgs = (def: Parameters<typeof validate>[0], s = strings) => validate(def, s).map((i) => `${i.level}:${i.where}:${i.msg}`);

describe('콘텐츠 검증기', () => {
  it('효과 0인 수확 스탯: 걸리는 철의 수확표에 없는 수확을 올리면 경고 (S1 ⚑ 1차, 예전 얼음 낚시)', () => {
    expect(deadYieldMods(ch1)).toEqual([]);
    const def = tweakDef((d) => {
      d.knowledge.find((k) => k.id === 'ice_fishing')!.mods = [{ stat: 'yield.fish', op: 'add', value: 1, when: [{ type: 'season', in: ['winter'] }] }];
      d.content.policies.find((p) => p.id === 'ice_hole_fishing')!.monthMods = [{ stat: 'yield.fish', op: 'add', value: 0.5 }];
      // 여름에만 나오는 전략이 견과(가을)를 올린다
      d.content.policies.find((p) => p.id === 'waterside_camp')!.monthMods = [{ stat: 'yield.nuts', op: 'mul', value: 2 }];
    });
    const m = msgs(def).filter((x) => x.includes('효과 0'));
    expect(m.some((x) => x.startsWith('warn:knowledge.ice_fishing:') && x.includes('winter'))).toBe(true);
    expect(m.some((x) => x.startsWith('warn:policy.ice_hole_fishing:'))).toBe(true);
    expect(m.some((x) => x.startsWith('warn:policy.waterside_camp:') && x.includes('yield.nuts'))).toBe(true);
    expect(m).toHaveLength(3);
  });

  it('결속을 올리는 선택지에 상한도 쿨다운도 없으면 경고 (S1-e, 불가의 긴 밤)', () => {
    const now = msgs(ch1).filter((x) => x.includes('상한(upTo)'));
    expect(now.some((x) => x.includes('season_fireside'))).toBe(false);
    const def = tweakDef((d) => {
      const ev = d.content.events.find((e) => e.id === 'season_fireside')!;
      ev.cooldown = 0;
      ev.options.find((o) => o.id === 'big_fire')!.effects = [{ type: 'firewood', kg: -40 }, { type: 'cohesion', delta: 2 }];
    });
    expect(msgs(def).some((x) => x.startsWith('warn:event.season_fireside.big_fire:') && x.includes('상한(upTo)'))).toBe(true);
    // 상한만 있어도, 쿨다운만 있어도 경고 없음
    const capped = tweakDef((d) => {
      d.content.events.find((e) => e.id === 'season_fireside')!.cooldown = 0;
    });
    expect(msgs(capped).some((x) => x.includes('season_fireside') && x.includes('상한(upTo)'))).toBe(false);
  });

  it('실제 1장 콘텐츠는 오류가 없다', () => {
    expect(validate(chapters['ch1']!.definition, strings).filter((i) => i.level === 'error')).toEqual([]);
  });

  it('표기 규칙: 화면 정보의 우리말 수, 변수 뒤 조사, 부족 이름 직접 쓰기, 없는 서식', () => {
    const names = new Set(['잿빛강 사람들']);
    const m = (k: string, t: string) => notationIssues(k, t, names).map((i) => i.msg);
    expect(m('ui.top.people', '{n:count}명')[0]).toContain('우리말 수');
    expect(m('policy.x.cost', '사냥꾼 {n:num}')[0]).toContain('우리말 수');
    expect(m('nar.x.1', '순록 {n:count}마리')).toEqual([]);
    expect(m('nar.x.2', '순록 {n:count} 마리')[0]).toContain('띄우지 않는다');
    expect(m('nar.x.3', '{name}이 돌아왔다.')[0]).toContain('{name:이}');
    expect(m('nar.x.4', '{place}에 묻었다.')).toEqual([]);
    expect(m('nar.x.5', '{name:이} 왔다.')).toEqual([]);
    expect(m('ending.x', '잿빛강 사람들은 흩어졌다.')[0]).toContain('{tribe}');
    expect(m('tribe.suggest.grey_river', '잿빛강 사람들')).toEqual([]);
    expect(m('nar.x.6', '{n:foo}')[0]).toContain('없는 서식');
    expect(m('preset.p.land.river.value', '{n:num}')[0]).toContain('우리말 수');
  });

  it('턴 종류마다 버티기 방침, 인물 사건은 한가운데 (R1-a)', () => {
    const def = tweakDef((d) => {
      for (const p of d.content.policies) if (p.turn === 'season') delete p.fallback;
      const ev = d.content.events.find((e) => e.scope === 'person')!;
      ev.slots = ['early'];
    });
    const m = msgs(def);
    expect(m.some((x) => x.startsWith('error:') && x.includes('버티기 방침(fallback)이 없는 턴 종류: season'))).toBe(true);
    expect(m.some((x) => x.startsWith('error:') && x.includes('인물 사건은 한가운데'))).toBe(true);
  });

  it('발전 칸: 여는 것 1개 이상, 있는 id, 연 행동이 칸을 조건으로 쓴다 (R1-b)', () => {
    const def = tweakDef((d) => {
      const [a, b, c] = d.tech.cells;
      a!.unlocks = []; // 숫자 보정만 있는 칸
      b!.unlocks = [{ kind: 'policy', id: 'season_camp_work' }]; // 칸을 조건으로 쓰지 않는 전략
      c!.unlocks = [{ kind: 'option', event: 'wolves_circle_camp', option: 'nope' }];
      c!.requires = { all: ['ghost_cell'] };
      d.content.events[0]!.options[0]!.effects.push({ type: 'tech', id: 'ghost_cell', gift: 0.5 });
    });
    const m = msgs(def).filter((x) => x.startsWith('error:'));
    expect(m.some((x) => x.includes('여는 것이 없다'))).toBe(true);
    expect(m.some((x) => x.includes('연 전략이 이 칸을 조건으로 쓰지 않는다: season_camp_work'))).toBe(true);
    expect(m.some((x) => x.includes('없는 선택지: wolves_circle_camp.nope'))).toBe(true);
    // 앞 칸 조건 하나 + 사건 효과 (사건 효과는 검증기가 두 번 훑는다)
    expect(m.filter((x) => x.includes('없는 tech id: ghost_cell')).length).toBeGreaterThanOrEqual(2);
  });

  it('1년차 첫 칸이 연 전략이 1년차에 나올 수 없으면 경고 (§B2.2)', () => {
    const def = tweakDef((d) => {
      d.content.policies.find((p) => p.id === 'bison_drive')!.turn = 'season';
    });
    expect(msgs(def).some((x) => x.startsWith('warn:') && x.includes('1년차 첫 칸이 연 전략이 1년차에 나올 수 없다: bison_drive'))).toBe(true);
  });

  it('없는 id 참조와 없는 동물 상태를 잡는다', () => {
    const def = tweakDef((d) => {
      d.content.policies[0]!.appearsWhen.push({ type: 'animal', id: 'mammoth' }, { type: 'animal', id: 'reindeer', state: ['flying'] });
      d.content.events[0]!.options[0]!.effects.push({ type: 'goods', id: 'gold', delta: 1 });
    });
    const m = msgs(def);
    expect(m.some((x) => x.includes('없는 animal id: mammoth'))).toBe(true);
    expect(m.some((x) => x.includes('없는 상태: flying'))).toBe(true);
    expect(m.some((x) => x.includes('없는 goods id: gold'))).toBe(true);
  });

  it('없는 문자열, 긴 라벨, 중복 id를 잡는다', () => {
    const def = tweakDef((d) => {
      d.content.policies.push({ ...d.content.policies[0]! });
    });
    const s = { ...strings, 'event.herd_vs_wolves.opt.stay_all': '아주 아주 아주 긴 선택지 라벨이다' };
    delete (s as Record<string, string>)['policy.river_gather.summary'];
    const m = msgs(def, s);
    expect(m.some((x) => x.includes(`중복 id: ${ch1.content.policies[0]!.id}`))).toBe(true);
    expect(m.some((x) => x.includes('문자열 없음: policy.river_gather.summary'))).toBe(true);
    expect(m.some((x) => x.includes('선택지 라벨'))).toBe(true);
  });

  it('전략 카드의 한 줄 설명(brief)이 없으면 오류, 18자를 넘으면 경고', () => {
    const s = { ...strings, 'policy.river_gather.brief': '아주 길게 늘어진 한 줄 설명이라서 카드에 다 들어가지 않는다' };
    delete (s as Record<string, string>)['policy.snare_hunt.brief'];
    const m = msgs(ch1, s);
    expect(m.some((x) => x.includes('문자열 없음: policy.snare_hunt.brief'))).toBe(true);
    expect(m.some((x) => x.startsWith('warn:policy.river_gather') && x.includes('한 줄 설명'))).toBe(true);
  });

  it('공짜 선택지와 가짜 선택지를 잡는다', () => {
    const def = tweakDef((d) => {
      const ev = d.content.events.find((e) => e.id === 'wolves_circle_camp')!;
      ev.options[1] = { id: 'watch', effects: [{ type: 'line', key: 'line.wolves_circled' }] };
      ev.options[2] = { id: 'ignore', effects: [{ type: 'line', key: 'line.wolves_circled' }] };
    });
    const m = msgs(def);
    expect(m.some((x) => x.startsWith('warn:event.wolves_circle_camp.watch') && x.includes('비용'))).toBe(true);
    expect(m.some((x) => x.startsWith('error:event.wolves_circle_camp.ignore') && x.includes('가짜 선택지'))).toBe(true);
  });

  it('매니페스트에 없는 그림과 없는 측정기를 잡는다', () => {
    const def = tweakDef((d) => {
      d.content.policies[0]!.scene = { bg: 'bg.moon_base' };
      d.goals[0]!.paths[0]!.measure = { id: 'nope', target: 1 };
    });
    const m = msgs(def).concat(validate(def, strings, SCENE_IDS).map((i) => i.msg));
    expect(m.some((x) => x.includes('매니페스트에 없는 그림: bg.moon_base'))).toBe(true);
    expect(m.some((x) => x.includes('없는 측정기: nope'))).toBe(true);
  });

  it('도달할 수 없는 사건과 세우지 않는 깃발을 경고한다', () => {
    const def = tweakDef((d) => {
      const ev = d.content.events.find((e) => e.id === 'cave_bear_last_sack')!;
      ev.options.find((o) => o.id === 'use_mouth')!.effects = [{ type: 'cohesion', delta: -1 }];
      d.content.policies[0]!.appearsWhen.push({ type: 'flag', id: 'never_set' });
    });
    const m = msgs(def);
    expect(m.some((x) => x.includes('event.bear_wakes') && x.includes('예약하지 않는다'))).toBe(true);
    expect(m.some((x) => x.includes('세우지 않는 깃발: never_set'))).toBe(true);
  });
});

describe('서술이 빈 순', () => {
  it('마을 서술에 맞는 변형이 없는 계절을 잡는다', () => {
    const n = {
      id: 'v',
      variants: [
        { when: [{ type: 'season' as const, in: ['spring', 'summer'] }], text: 'a' },
        { when: [{ type: 'season' as const, in: ['winter'] }, { type: 'weather' as const, in: ['blizzard'] }], text: 'b' },
      ],
    };
    expect(uncoveredSeasons(n, ['spring', 'summer', 'autumn', 'winter'])).toEqual(['autumn']);
    expect(uncoveredSeasons({ id: 'w', variants: [{ text: 'c' }] }, ['spring', 'autumn'])).toEqual([]);
    const ch = chapters['ch1']!.definition;
    const village = ch.content.narratives.find((x) => x.id === ch.hooks.villageNarrative)!;
    expect(uncoveredSeasons(village, [...new Set(ch.calendar.months.map((m) => m.season))])).toEqual([]);
  });
});
