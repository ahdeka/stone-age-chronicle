// 진행 화면·이달의 결과의 글 만들기: 첫 문장, 사건 직전 문장, 한 줄 회고, 장부 접기
import { describe, expect, it } from 'vitest';
import { chapters, commonStrings } from '../data/registry';
import { createTranslator } from '../i18n';
import { ch1, newGame, run } from '../test/fixtures';
import { availableOptions, createGame, deserialize, reduce, serialize, type Line, type PhaseReport } from '../engine';
import { chosenText, eventLead, firstSentence, foldRows, paragraphs, recapOf, seasonProgressLines, techSummary } from './story';
import { lineText } from './format';

const tr = createTranslator([commonStrings.ko, chapters['ch1']!.strings.ko], { tribe: '잿빛강 사람들' });

describe('글 만들기', () => {
  it('첫 문장: 마침표·물음표까지, 마침표가 없으면 전체', () => {
    expect(firstSentence('곰이 왔다. 불을 키웠다.')).toBe('곰이 왔다.');
    expect(firstSentence('어디로 갈까? 모른다.')).toBe('어디로 갈까?');
    expect(firstSentence('끝없는 눈')).toBe('끝없는 눈');
  });

  it('사람 줄은 알림으로 따로 보이지만, 줄기 장면과 미리 알림 줄은 진행 서술 문단에 나온다 (S2-d-2)', () => {
    const s = newGame('story-people');
    const lines: Line[] = [
      { key: 'line.death', params: { name: 'x', cause: 'y' }, group: 'people' },
      { key: 'arc.kern_last_winter.cough', params: { name: '케른' }, group: 'people' },
      { key: 'line.omen.elder.1', params: { name: '케른' }, group: 'people' },
    ];
    const ps = paragraphs(tr, ch1, s, lines);
    expect(ps).toHaveLength(1);
    expect(ps[0]!.text).toContain('기침');
    expect(ps[0]!.text).not.toContain(tr.t('line.death', { name: 'x', cause: 'y' }));
  });

  it('사건 제목 줄은 사건 직전 문장 문단이 되고, 그 뒤 사건 줄은 새 문단이다', () => {
    const s = newGame('story');
    const ev = ch1.content.events[0]!.id;
    const lines: Line[] = [
      { key: 'line.chose', params: { option: 'x' }, group: 'village' },
      { key: `event.${ev}.title`, group: 'event' },
      { key: 'line.chose', params: { option: 'y' }, group: 'event' },
    ];
    const ps = paragraphs(tr, ch1, s, lines);
    expect(ps).toHaveLength(3);
    expect(ps[1]).toMatchObject({ label: tr.t(`event.${ev}.title`), text: eventLead(tr, ev), lead: true });
    expect(ps[2]!.lead).toBeUndefined();
  });

  it('사건 직전 글과 고른 것은 사건 변수로 채운다 — 모든 사건, 고르기 전과 고른 뒤 (S3-B-e-2: 줄기 사건의 "{actor_hero:이}")', () => {
    const base = newGame('story-lead');
    const mourning = structuredClone(base);
    const gone = Object.values(mourning.people).find((x) => x.alive && !x.advisor && !x.isChief)!;
    gone.alive = false;
    gone.diedMonth = mourning.month - 1;
    const bad = /[{⟨]/;
    for (const ev of ch1.content.events) {
      const from = Object.values(ev.actors ?? {}).some((q) => q.alive === false) ? mourning : base;
      const r = reduce(ch1, from, { type: 'debug', debug: { op: 'forceEvent', eventId: ev.id } });
      expect(r.error, ev.id).toBeUndefined();
      const s = r.state;
      // 줄기 사건은 엔진이 주인공(hero = 줄기 자리에 앉은 사람)을 묶어 연다 — 강제로 열면 묶이지 않으므로 같은 규칙으로 묶는다
      const arc = (ch1.arcs ?? []).find((a) => a.stages.some((st) => st.event === ev.id));
      if (arc?.seat && s.work.decision?.kind === 'event' && !s.work.decision.actors['hero']) {
        s.work.decision.actors['hero'] = Object.values(s.people).find((p) => p.alive && !p.departed && p.advisor?.seat === arc.seat)!.id;
      }
      const report = s.work.reports[s.work.reports.length - 1]!;
      // 고르기 전: 결정이 열려 있어 엔진에서 변수를 얻는다 — 글이 비지 않고 깨지지 않는다
      const lead = paragraphs(tr, ch1, s, report.lines).find((p) => p.lead);
      expect(lead, ev.id).toBeDefined();
      expect(lead!.text, ev.id).not.toBe('');
      expect(lead!.text, ev.id).not.toMatch(bad);
      // 고른 뒤: 같은 턴이면 기억한 변수로 (사건 직전 글 · 고른 것 · 회고)
      // (계승 사건은 족장 자리가 비어야 선택지가 있다 — 고른 뒤는 렌더 시험의 계승 흐름에서 본다)
      const opt = availableOptions(ch1, s, s.work.decision!)[0];
      if (!opt) continue;
      const s2r = reduce(ch1, s, { type: 'chooseOption', uid: s.work.decision!.uid, optionId: opt });
      expect(s2r.error, ev.id).toBeUndefined();
      const s2 = s2r.state;
      const lines = s2.work.reports.flatMap((x) => x.lines).filter((l) => l.group === 'event');
      for (const p of paragraphs(tr, ch1, s2, lines)) expect(p.text, `${ev.id} 고른 뒤`).not.toMatch(bad);
      expect(lines.some((l) => l.key === 'line.chose'), ev.id).toBe(true);
      const chose = paragraphs(tr, ch1, s2, lines).map((p) => p.text).join(' ');
      expect(chose, ev.id).toContain(tr.t('line.chose', { option: '' }).trim());
    }
  }, 30_000);

  it('변수를 모르면(턴 중간에 불러와 기억이 없음) 깨진 글 대신 빈 글 · 사건 제목', () => {
    const s = newGame('story-lead-unknown');
    const ev = 'rokan_demand';
    expect(eventLead(tr, ev)).toBe('');
    const r: PhaseReport = {
      slot: 'mid',
      scene: { bg: 'x' },
      lines: [{ key: `event.${ev}.title`, group: 'event' }],
      deltas: {},
      rows: [],
      alerts: [],
      from: { food: 0, firewood: 0 },
    };
    expect(recapOf(tr, ch1, s, r)!.text).toBe(tr.t(`event.${ev}.title`));
    expect(chosenText(tr, ch1, s, { key: 'event.chief_succession.opt.tir' })).toBe('');
  });

  it('줄에 남은 사건 변수(v18)로 고른 뒤 · 불러온 뒤에도 사건 직전 글과 고른 것을 채운다 (S2-e-0)', () => {
    const s0 = createGame(ch1, { seed: 'story-saved-words', presetId: 'chief_succession' });
    const out = run(ch1, s0, { type: 'chooseOption', uid: s0.work.decision!.uid, optionId: 'tir' });
    // 세이브 왕복 + 다른 시드 열쇠: 같은 턴 기억(remembered)이 걸리지 않는 상태 = 턴 중간에 불러온 판
    const loaded = deserialize(serialize(out), ch1);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    const s = { ...loaded.state, seed: 'story-saved-words-reloaded' };
    const lines = s.work.reports.flatMap((r) => r.lines).filter((l) => l.group === 'event');
    const ps = paragraphs(tr, ch1, s, lines);
    const lead = ps.find((p) => p.lead)!;
    expect(lead.text).not.toBe('');
    expect(lead.text).not.toMatch(/[{⟨]/);
    const choseLine = lines.find((l) => l.key === 'line.chose')!;
    const chose = chosenText(tr, ch1, s, choseLine.params!['option']!, choseLine.ev);
    expect(chose).toContain('티르');
    // 줄에 값이 없으면(옛 세이브) 지금처럼 빈 글
    expect(chosenText(tr, ch1, s, choseLine.params!['option']!)).toBe('');
  });

  it('한 줄 회고: 사건이 있으면 사건 직전 문장과 고른 것', () => {
    const s = newGame('story');
    const ev = ch1.content.events[0]!;
    const opt = ev.options[0]!.id;
    const r: PhaseReport = {
      slot: 'mid',
      scene: { bg: 'x' },
      lines: [
        { key: `event.${ev.id}.title`, group: 'event' },
        { key: 'line.chose', params: { option: { key: `event.${ev.id}.opt.${opt}` } }, group: 'event' },
      ],
      deltas: {},
      rows: [],
      alerts: [],
      from: { food: 0, firewood: 0 },
    };
    const rc = recapOf(tr, ch1, s, r)!;
    expect(rc.text).toBe(eventLead(tr, ev.id));
    expect(rc.chose).toBe(tr.t(`event.${ev.id}.opt.${opt}`));
  });

  it('장부 행이 넘치면 큰 것만 두고 나머지는 "그 밖"으로 합친다', () => {
    const rows = [5, 4, 3, 2, 1].map((d) => ({ res: 'food', source: `s${d}`, delta: d }));
    expect(foldRows(rows, 5).rest).toBeUndefined();
    const f = foldRows(rows, 4);
    expect(f.shown.map((r) => r.delta)).toEqual([5, 4, 3]);
    expect(f.rest).toEqual({ delta: 3, count: 2 });
  });

  it('"그 밖"에는 양이 작은 줄부터 들어가고, 먹은 양 줄은 작아도 묶이지 않는다', () => {
    const rows = [
      { res: 'food', source: 'spoil', delta: -90 },
      { res: 'food', source: 'feast', delta: -40 },
      { res: 'food', source: 'upkeep.food', delta: -12 },
      { res: 'food', source: 'gift', delta: -8 },
      { res: 'food', source: 'wolves', delta: -3 },
    ];
    const f = foldRows(rows, 3);
    expect(f.shown.map((r) => r.source)).toEqual(['spoil', 'upkeep.food']);
    expect(f.rest).toEqual({ delta: -51, count: 3 });
    // 들어온 순서가 크기 순이 아니어도 작은 것부터 묶인다
    const g = foldRows([rows[4]!, rows[0]!, rows[3]!, rows[1]!], 3);
    expect(g.shown.map((r) => r.source)).toEqual(['spoil', 'feast']);
  });
});

describe('계절 턴 진행 글 (R2-c-1, §B2.3: 진행 서술에는 수치가 없다)', () => {
  const v = (key: string, params?: Line['params']): Line => ({ key, group: 'village', ...(params ? { params } : {}) });

  it('수치 없는 .season 변형을 쓰고, 배급 줄은 단계마다 마지막 하나를 바뀐 때만', () => {
    const out = seasonProgressLines(tr, [
      [v('nar.village_work.warm.1', { gathered: 246, wood: 102 }), v('line.hunger.1')],
      [v('nar.village_work.warm.2'), v('line.hunger.0'), v('line.hunger.1')],
      [v('line.carry', { carried: 90 }), v('line.hunger.0')],
    ]);
    expect(out.map((ls) => ls.map((l) => l.key))).toEqual([
      ['nar.village_work.warm.1.season', 'line.hunger.1.season'],
      ['nar.village_work.warm.2.season'],
      ['line.carry.season', 'line.hunger.0'],
    ]);
    for (const ls of out) for (const l of ls) expect(lineText(tr, l)).not.toMatch(/[0-9]|kg/);
  });

  it('변형이 없는 줄과 화면 정보 키는 그대로다', () => {
    const out = seasonProgressLines(tr, [[{ key: 'line.chose', params: { option: 'x' }, group: 'event' }, { key: 'settle.food', group: 'info' }]]);
    expect(out[0]!.map((l) => l.key)).toEqual(['line.chose', 'settle.food']);
  });
});

describe('결과 화면의 나무 한 줄 (R2-c-1)', () => {
  const g = (key: string, cell?: string, pct?: number): Line => ({ key, group: 'growth', params: { ...(cell ? { cell: { key: `tech.${cell}` } } : {}), ...(pct !== undefined ? { pct } : {}) } });

  it('켜짐·진척·저절로를 한 줄로, 먼저 볼 칸은 켜진 칸', () => {
    const t = techSummary(tr, [g('line.tech.drift', 'tent_repair', 50), g('line.tech.done', 'grinding_stone'), { key: 'line.knowledge', group: 'info' }]);
    expect(t).toEqual({ text: '천막 보수 50% · 저절로 · 갈돌 켜짐', focus: 'grinding_stone', done: 'grinding_stone' });
  });

  it('연구 줄은 끝 % · 이번 턴 변화량(부호), 켜진 칸은 "켜짐 · +n" — 화살표 없음 (S3-B-f, 내부 단위 일 없음)', () => {
    const w: Line = { key: 'line.tech.work', group: 'growth', params: { cell: { key: 'tech.sled' }, from: 0, pct: 50 } };
    const d: Line = { key: 'line.tech.done', group: 'growth', params: { cell: { key: 'tech.stone_spear' }, from: 50 } };
    expect(techSummary(tr, [w])?.text).toBe('끌개 50% · +50');
    expect(techSummary(tr, [d])?.text).toBe('돌창 손질 켜짐 · +50');
  });

  it('칸 줄이 없으면 없다', () => {
    expect(techSummary(tr, [{ key: 'line.knowledge', group: 'info' }])).toBeUndefined();
  });
});
