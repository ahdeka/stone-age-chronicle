import { describe, expect, it } from 'vitest';
import { chapters, commonStrings } from '../../src/data/registry';
import { ch1, tweakDef } from '../../src/test/fixtures';
import { SCENE_IDS } from '../../src/assets/sceneIds';
import { deadYieldMods, laterNeighbors, neighborIssues, notationIssues, retiredNameIssues, seasonWordIssues, SYMBOL_LEVEL, symbolIssues, uncoveredSeasons, validate } from './validate';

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

  it('조건부 효과 칸이 그 조건 없이 연구 후보에 나오면 경고, 쌍둥이 칸 자리 (S2-c3, 천막에서 켠 굴 다지기)', () => {
    const cond = (x: string) => msgs(ch1).filter((m) => m.includes(x));
    expect(cond('조건부인데')).toEqual([]);
    expect(cond('칸 자리가 겹친다')).toEqual([]);
    // 예전 굴 다지기: 연구 후보 조건(when)이 없다
    const old = tweakDef((d) => {
      delete d.tech.cells.find((c) => c.id === 'cave_fortify')!.when;
    });
    const m = msgs(old);
    expect(m.some((x) => x.startsWith('warn:tech.cave_fortify:') && x.includes('조건부인데'))).toBe(true);
    // when을 잃은 쌍둥이 칸은 자리가 겹친다 (오류)
    expect(m.some((x) => x.startsWith('error:') && x.includes('칸 자리가 겹친다'))).toBe(true);
  });

  it('화면 정보에 낱말 "철"이면 경고, 이야기 문장 · 다른 낱말은 그대로 (S2-c3)', () => {
    const w = (k: string, t: string) => seasonWordIssues(k, t).length;
    expect(w('ui.x', '이번 철 전략')).toBe(1);
    expect(w('ui.x', '{n}철')).toBe(1);
    expect(w('ui.x', '한 철에 하나')).toBe(1);
    expect(w('policy.p.name', '한 철 숲 사냥')).toBe(1);
    expect(w('policy.p.cost', '철마다 줄어든다')).toBe(1);
    expect(w('ui.x', '철새가 돌아온다')).toBe(0);
    expect(w('ui.x', '철기 시대')).toBe(0);
    expect(w('ui.x', '이번 계절 전략')).toBe(0);
    expect(w('nar.x.1', '철이 반쯤 지난 밤')).toBe(0);
    expect(w('event.x.text', '이번 철')).toBe(0);
  });

  it('화살표 · 원 숫자는 모든 ko 문자열에서 잡는다, f 단계 전까지 경고 (2026-12-03)', () => {
    const s = (k: string, t: string) => symbolIssues(k, t);
    expect(s('ui.tree.back', '← 돌아가기')).toHaveLength(1);
    expect(s('settle.food', '식량 {from} → {to}kg')[0]!.level).toBe(SYMBOL_LEVEL);
    expect(s('nar.x.1', '바위가 ⇒ 가리켰다')).toHaveLength(1);
    expect(s('event.x.opt.y.cost', '가죽 3장 ➔ 물고기')).toHaveLength(1);
    expect(s('preset.x.tagline', '모라 3-B ① 뒤')).toHaveLength(1);
    expect(s('ui.x', '⓪ ② ③')[0]!.msg).toContain('⓪');
    expect(s('ui.x', '식량 +3 · 결속 −2 · 상황으로')).toEqual([]);
    expect(symbolIssues('ui.x', '{a} → {b}', 'error')[0]!.level).toBe('error');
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

  it('매니페스트에 없는 그림과 없는 판정기를 잡는다', () => {
    const def = tweakDef((d) => {
      d.content.policies[0]!.scene = { bg: 'bg.moon_base' };
      d.goals[0]!.points[0] = { test: 'nope' };
    });
    const m = msgs(def).concat(validate(def, strings, SCENE_IDS).map((i) => i.msg));
    expect(m.some((x) => x.includes('매니페스트에 없는 그림: bg.moon_base'))).toBe(true);
    expect(m.some((x) => x.includes('없는 판정기: nope'))).toBe(true);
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

describe('줄기 (S2-d-1)', () => {
  it('1장 줄기는 오류 · 경고가 없다', () => {
    expect(msgs(ch1).filter((x) => x.includes(':arc.'))).toEqual([]);
  });

  it('되돌릴 길 없는 등 돌림 줄기 · passed 없는 사건 단계 · scope가 arc가 아닌 사건 · 없는 다음 단계 · 쓰이지 않는 줄기 사건을 잡는다', () => {
    const def = tweakDef((d) => {
      d.content.events.push({ ...structuredClone(d.content.events.find((e) => e.id === 'season_fireside')!), id: 'orphan_arc_ev', scope: 'arc' });
      d.arcs.push({
        id: 'bad',
        kind: 'turned',
        seat: 'artisan',
        opens: [{ type: 'bond', seat: 'artisan', level: ['turned'], since: { min: 2 } }],
        stages: [
          { id: 'a', type: 'event', event: 'season_fireside', next: 'nowhere' },
          { id: 'b', type: 'scene', text: 'arc.no_such_text', when: [{ type: 'flag', id: 'bad_flag_never' }] },
        ],
      });
    });
    const m = msgs(def);
    expect(m).toContain('error:arc.bad:등 돌림 줄기에 되돌릴 길(close)이 없다 (arcs.md §0.4)');
    expect(m).toContain('error:arc.bad.a:사건 단계에 밀렸을 때의 장면(passed)이 없다 (arcs.md §0.2)');
    expect(m).toContain("error:arc.bad.a:줄기 사건은 scope 'arc'여야 한다: season_fireside");
    expect(m).toContain('error:arc.bad.a:없는 단계: nowhere');
    expect(m).toContain('error:arc.bad.b:문자열 없음: arc.no_such_text');
    expect(m).toContain('warn:event.orphan_arc_ev:어느 줄기 단계에도 쓰이지 않는다 (도달 불가)');
    expect(m.some((x) => x.includes('세우지 않는 깃발: bad_flag_never'))).toBe(true);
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

describe('이웃: 다시 찾아오는 길 (S2-e 결정 5, s2-e.md §2.6)', () => {
  it('지금(S2-e-3): 갈대호수 · 늪가 모두 길이 다 있어 오류 없음, 너울 일행은 나중(S4b) 정보', () => {
    const w = neighborIssues(ch1);
    expect(w).toEqual([]);
    // 늪가 사건을 빼면 막다른 길 오류 (S2-e-3부터 경고가 아니라 오류)
    const noMarsh = tweakDef((d) => (d.content.events = d.content.events.filter((e) => e.neighbor !== 'marsh_folk')));
    const e = neighborIssues(noMarsh).find((i) => i.where === 'neighbor.marsh_folk')!;
    expect(e.level).toBe('error');
    expect(e.msg).toContain('만나지 않은 때 오는 사건');
    expect(laterNeighbors(ch1)).toEqual([{ id: 'drifters', note: 'S4b' }]);
  });

  it('만나지 않음 · 사이 없음에서 오는 사건과 동맹으로 바꾸는 선택이 있으면 경고 없음, 넘침에만 오면 경고, 이웃을 적지 않으면 오류', () => {
    const base = ch1.content.events.find((e) => e.id === 'season_fireside')!;
    const ev = (id: string, when: import('../../src/engine').Condition[], ally = false) => ({
      ...structuredClone(base),
      id,
      scope: 'neighbor' as const,
      neighbor: 'reed_lake',
      when,
      options: [{ id: 'ok', hint: 'sure' as const, effects: ally ? [{ type: 'neighbor' as const, id: 'reed_lake', standing: 'ally' as const }] : [] }],
    });
    const meet = ev('t_meet', [{ type: 'neighbor', id: 'reed_lake', met: false }]);
    const again = ev('t_again', [{ type: 'neighbor', id: 'reed_lake', met: true, standing: ['none'], since: { min: 4 } }], true);
    // 1장의 갈대호수 사건(S2-e-2)을 빼고 시험용 사건만으로 본다 (혼인의 동맹 효과도 함께 빠진다)
    const bare = tweakDef((d) => (d.content.events = d.content.events.filter((e) => e.neighbor !== 'reed_lake')));
    expect(neighborIssues(bare).find((i) => i.where === 'neighbor.reed_lake')!.msg).toContain('동맹');
    const ok = tweakDef((d) => d.content.events.push(meet, again), bare);
    expect(neighborIssues(ok).filter((i) => i.where === 'neighbor.reed_lake')).toEqual([]);
    const onlyOverflow = tweakDef((d) => d.content.events.push({ ...meet, when: [...meet.when, { type: 'overflow' }] }, { ...again, when: [...again.when, { type: 'overflow' }] }), bare);
    expect(neighborIssues(onlyOverflow).find((i) => i.where === 'neighbor.reed_lake')!.msg).toContain('넘침 없이도');
    // 만난 뒤만 오는 사건 둘 → 만나지 않은 때가 빠진다
    const noMeet = tweakDef((d) => d.content.events.push(again), bare);
    expect(neighborIssues(noMeet).find((i) => i.where === 'neighbor.reed_lake')!.msg).toContain('만나지 않은 때');
    const noId = tweakDef((d) => d.content.events.push({ ...meet, neighbor: undefined }));
    expect(neighborIssues(noId).some((i) => i.level === 'error' && i.where === 'event.t_meet')).toBe(true);
  });
});

describe('옛 이름 낱말 검사 (S2-e §5.3)', () => {
  it('갈대 · 왜가리는 자연물 낱말로 쓴다 (조사가 붙어도 오류 아님), 다른 옛 이름 낱말은 그대로 오류', () => {
    const naming = ch1.naming!;
    expect(naming.retiredWords).not.toContain('갈대');
    expect(naming.retiredWords).not.toContain('왜가리');
    expect(retiredNameIssues('nar.x.1', '갈대가 바람에 눕고 왜가리는 물가에 섰다.', naming)).toEqual([]);
    expect(retiredNameIssues('nar.x.2', '바위가 창을 들었다.', naming).map((i) => i.level)).toEqual(['error']);
  });
});
