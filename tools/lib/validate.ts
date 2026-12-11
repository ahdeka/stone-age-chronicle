// 콘텐츠 검증 (npm run validate:content). DESIGN.md §12, §18, docs/project-brief.md "재미 검증 도구"
// 오류: 없는 id 참조, 중복 id, 없는 문자열, 고를 수 없는 구조 / 경고: 공짜 선택지, 문장 길이, 변형 부족, 도달 불가

import type { BondRef, ChapterDefinition, Condition, Effect, EventDef, Id, Narrative, PolicyStep, PolicyTemplate, SceneSpec, TechCellDef } from '../../src/engine';
import { GOAL_TESTS, PHASES, seasonsAllowed } from '../../src/engine';

/** 이웃과의 사이 (NeighborStanding) */
const STANDINGS = new Set(['none', 'trade', 'debt', 'adopted', 'ally', 'vassal', 'subject', 'enemy']);

const BOND_LEVEL_SET = new Set(['trust', 'follow', 'normal', 'hurt', 'turned']);

/** 관계 태그 중 아직 어떤 전략 · 사건 선택지에도 붙지 않은 것 ("태그만 정의", 정보 목록 — 오류 · 경고가 아니다) */
export function unusedBondTags(def: ChapterDefinition): { id: string; note: string }[] {
  const used = new Set([...def.content.policies.flatMap((p) => p.tags ?? []), ...def.content.events.flatMap((e) => e.options.flatMap((o) => o.tags ?? []))]);
  return (def.bondTags ?? []).filter((t) => !used.has(t.id));
}

/** 이웃 사건이 아직 없는 이웃 (later 표시, S2-e: 너울 일행 = S4b). 검증기의 오류 · 경고가 아니라 정보 목록이다 */
export function laterNeighbors(def: ChapterDefinition): { id: string; note: string }[] {
  return def.neighbors.filter((n) => n.later).map((n) => ({ id: n.id, note: n.later! }));
}

/** once 사건을 두 곳 이상에서 예약한다 (S2-e §2.5: 엔진이 이미 일어났거나 기다리는 같은 사건은 다시 넣지 않는다). 정보 목록 */
export function onceScheduledMany(def: ChapterDefinition): { id: string; count: number }[] {
  const count: Record<string, number> = {};
  const walk = (x: unknown): void => {
    if (Array.isArray(x)) for (const v of x) walk(v);
    else if (x && typeof x === 'object') {
      const r = x as Record<string, unknown>;
      if (r['type'] === 'schedule' && typeof r['event'] === 'string') count[r['event']] = (count[r['event']] ?? 0) + 1;
      for (const v of Object.values(r)) walk(v);
    }
  };
  walk([def.content.policies, def.content.events, def.arcs]);
  return Object.entries(count)
    .filter(([id, n]) => n > 1 && def.content.events.find((e) => e.id === id)?.once)
    .map(([id, n]) => ({ id, count: n }));
}

/** 확장 ③에 닿는 사이 (DESIGN.md §C5.1) */
const TOP_STANDINGS = ['ally', 'vassal', 'subject'];

/** 값 안의 효과 neighbor를 모두 찾는다 (선택지 · 판정 결과 · 줄기 단계 어디에 있든) */
function neighborEffects(x: unknown, out: Extract<Effect, { type: 'neighbor' }>[] = []): Extract<Effect, { type: 'neighbor' }>[] {
  if (Array.isArray(x)) for (const v of x) neighborEffects(v, out);
  else if (x && typeof x === 'object') {
    const r = x as Record<string, unknown>;
    if (r['type'] === 'neighbor' && typeof r['id'] === 'string') out.push(r as Extract<Effect, { type: 'neighbor' }>);
    for (const v of Object.values(r)) neighborEffects(v, out);
  }
  return out;
}

/** 사건의 when이 이 이웃의 상태에서 맞을 수 있는가 (정적: 그 이웃을 가리키는 조건 neighbor만 대어 본다, 맨 위 · all 안) */
function whenFitsNeighbor(cs: readonly Condition[], id: Id, st: { met: boolean; standing: string; stage?: string; contact?: number }): boolean {
  return cs.every((c) => {
    if (c.type === 'all') return whenFitsNeighbor(c.of, id, st);
    if (c.type !== 'neighbor' || c.id !== id) return true;
    if (c.met !== undefined && c.met !== st.met) return false;
    if (c.standing && !c.standing.includes(st.standing as never)) return false;
    if (c.stage && st.stage !== undefined && !c.stage.includes(st.stage)) return false;
    if (c.since && st.contact === undefined && c.since.max !== undefined) return false;
    return true;
  });
}

const needsOverflow = (cs: readonly Condition[]): boolean => cs.some((c) => c.type === 'overflow' || (c.type === 'all' && needsOverflow(c.of)));

/** 이웃마다 다시 열리는 사건 (S2-e 결정 5, s2-e.md §2.6): 이번 범위의 이웃(later 없음)마다
 *  ① 만나지 않은 상태에서 맞을 수 있는 이웃 사건 ② 만났지만 사이 none에서 맞을 수 있는 이웃 사건 ③ 사이를 동맹 · 산하 · 복종으로 바꾸는 효과,
 *  ④ 넘침 없이도 오는 이웃 사건. 빠진 것을 이웃마다 한 오류로 (S2-e-3부터 오류, 그 전에는 경고) */
export function neighborIssues(def: ChapterDefinition): Issue[] {
  const issues: Issue[] = [];
  const nbEvents = def.content.events.filter((e) => e.scope === 'neighbor');
  for (const ev of nbEvents) if (!ev.neighbor) issues.push({ level: 'error', where: `event.${ev.id}`, msg: '이웃 사건은 어느 이웃의 사건인지(neighbor)를 적는다' });
  const fx = neighborEffects([def.content.events, def.content.policies, def.arcs]);
  for (const n of def.neighbors) {
    if (n.later) continue;
    const mine = nbEvents.filter((e) => e.neighbor === n.id);
    const missing: string[] = [];
    if (!mine.some((e) => whenFitsNeighbor(e.when, n.id, { met: false, standing: 'none', stage: 'none' }))) missing.push('만나지 않은 때 오는 사건');
    if (!mine.some((e) => whenFitsNeighbor(e.when, n.id, { met: true, standing: 'none', contact: 0 }))) missing.push('만났지만 사이 없음에서 오는 사건');
    if (!fx.some((e) => e.id === n.id && e.standing !== undefined && TOP_STANDINGS.includes(e.standing))) missing.push('동맹 · 산하 · 복종으로 바꾸는 선택');
    if (mine.length > 0 && mine.every((e) => needsOverflow(e.when))) missing.push('넘침 없이도 오는 사건');
    if (missing.length > 0) issues.push({ level: 'error', where: `neighbor.${n.id}`, msg: `다시 찾아오는 길이 모자란다 (막다른 길): ${missing.join(' · ')}` });
  }
  return issues;
}

/** S4a에서 본편으로 바꿀 시험용 콘텐츠 (trial 표시): 칸 · 전략 · 사건. 검증기의 오류 · 경고가 아니라 정보 목록이다 */
export function trialContent(def: ChapterDefinition): { kind: 'tech' | 'policy' | 'event' | 'arc'; id: string; note: string }[] {
  return [
    ...def.arcs.filter((a) => a.trial).map((a) => ({ kind: 'arc' as const, id: a.id, note: a.trial! })),
    ...def.tech.cells.filter((c) => c.trial).map((c) => ({ kind: 'tech' as const, id: c.id, note: c.trial! })),
    ...def.content.policies.filter((p) => p.trial).map((p) => ({ kind: 'policy' as const, id: p.id, note: p.trial! })),
    ...def.content.events.filter((e) => e.trial).map((e) => ({ kind: 'event' as const, id: e.id, note: e.trial! })),
  ];
}
import { PLACEHOLDER } from '../../src/i18n';
import { isJosaFormat } from '../../src/i18n/josa';
import { FORMATTERS } from '../../src/i18n/numerals';

export interface Issue {
  level: 'error' | 'warn';
  where: string;
  msg: string;
}

/** 서술 결과의 등급별 최소 변형 수 (M1: 1 → M2: 2 → M6: 3, DESIGN.md §12) */
export const MIN_VARIANTS = 1;
export const MAX_LABEL = 15;
export const MAX_SPEECH = 40;
/** 결정 팝업 카드의 한 줄 설명 최대 글자 수 (넘으면 경고, 카드 한 줄 약 18자) */
export const MAX_BRIEF = 18;
export const SENTENCES = { min: 1, max: 3 };
export const EVENT_TEXT_SENTENCES = { min: 2, max: 4 };

function sentences(s: string): number {
  return s.split(/(?<=[.!?])\s+/).filter((x) => x.trim().length > 0).length;
}

/** sceneIds: 그림 매니페스트에 있는 id (없으면 형식만 검사) */
export function validate(def: ChapterDefinition, strings: Record<string, string>, sceneIds?: ReadonlySet<string>): Issue[] {
  const issues: Issue[] = [];
  const err = (where: string, msg: string) => issues.push({ level: 'error', where, msg });
  const warn = (where: string, msg: string) => issues.push({ level: 'warn', where, msg });
  const ids = <T extends { id: string }>(list: readonly T[]) => new Set(list.map((x) => x.id));

  const sets = {
    policy: ids(def.content.policies),
    event: ids(def.content.events),
    narrative: ids(def.content.narratives),
    place: ids(def.places),
    animal: ids(def.animals),
    food: ids(def.foodKinds),
    goods: new Set(def.goods),
    shelter: ids(def.shelters),
    weather: ids(def.weather),
    ailment: ids(def.ailments),
    trait: ids(def.traits),
    knowledge: ids(def.knowledge),
    facility: ids(def.facilities),
    clue: ids(def.clues),
    month: ids(def.calendar.months),
    season: new Set(def.seasons),
    yield: ids(def.yields),
    tech: ids(def.tech.cells),
    neighbor: ids(def.neighbors),
    goal: ids(def.goals),
    arc: ids(def.arcs),
  };
  const seatSet = new Set(def.seats.map((s) => s.id));
  // 프리셋에 있는 사람 (칸의 열쇠 사람 id, 자리 데이터)
  const presetPeople = new Set(def.presets.flatMap((pr) => pr.people.map((pp) => pp.id)));
  const namedPeople = new Set(def.presets.flatMap((pr) => pr.people.filter((p) => p.named !== undefined).map((p) => p.id)));
  const needPerson = (id: string, where: string) => {
    if (!presetPeople.has(id)) err(where, `없는 사람 id: ${id}`);
  };
  const need = (kind: keyof typeof sets, id: string, where: string) => {
    if (!sets[kind].has(id)) err(where, `없는 ${kind} id: ${id}`);
  };
  const str = (key: string, where: string) => {
    if (strings[key] === undefined) err(where, `문자열 없음: ${key}`);
    return strings[key] ?? '';
  };

  // ── 중복 id ──
  const dupCheck = (name: string, list: readonly { id: string }[]) => {
    const seen = new Set<string>();
    for (const x of list) {
      if (seen.has(x.id)) err(name, `중복 id: ${x.id}`);
      seen.add(x.id);
    }
  };
  dupCheck('policies', def.content.policies);
  dupCheck('events', def.content.events);
  dupCheck('narratives', def.content.narratives);
  dupCheck('places', def.places);
  dupCheck('animals', def.animals);
  dupCheck('knowledge', def.knowledge);
  dupCheck('facilities', def.facilities);

  // ── 참조 사용 기록 (도달 가능성 검사용) ──
  const scheduledEvents = new Set<string>();
  // 족장 계승 사건 (S2-d-4): 엔진이 연다
  if (def.succession) scheduledEvents.add(def.succession.event);
  const pooledEvents = new Set<string>();
  const usedNarratives = new Set<string>();
  const flagsSet = new Set<string>();
  const flagsRead: { id: string; where: string }[] = [];

  function checkCond(c: Condition, where: string): void {
    switch (c.type) {
      case 'animal': {
        need('animal', c.id, where);
        const a = def.animals.find((x) => x.id === c.id);
        for (const st of c.state ?? []) if (a && !a.states.includes(st)) err(where, `${c.id}에 없는 상태: ${st}`);
        if (c.at && c.at !== '$place') need('place', c.at, where);
        return;
      }
      case 'animalVar':
        return need('animal', c.id, where);
      case 'place':
      case 'placeStock':
        return need('place', c.id, where);
      case 'goods':
        return need('goods', c.id, where);
      case 'food':
        for (const k of c.kinds ?? []) need('food', k, where);
        return;
      case 'knowledge':
        return need('knowledge', c.id, where);
      case 'tech':
        return need('tech', c.id, where);
      case 'facility':
        return need('facility', c.id, where);
      case 'clue':
        return need('clue', c.id, where);
      case 'shelter':
        for (const k of c.in) need('shelter', k, where);
        return;
      case 'season':
        for (const k of c.in) need('season', k, where);
        return;
      case 'monthOfYear':
        for (const k of c.in) need('month', k, where);
        return;
      case 'weather':
        for (const k of c.in) need('weather', k, where);
        return;
      case 'cache':
        if (c.at && c.at !== '$place') need('place', c.at, where);
        return;
      case 'policy':
        if (c.id) need('policy', c.id, where);
        return;
      case 'flag':
        flagsRead.push({ id: c.id, where });
        return;
      case 'person':
        if (c.match.trait) need('trait', c.match.trait, where);
        if (c.match.id) needPerson(c.match.id, where);
        return;
      case 'neighbor':
        need('neighbor', c.id, where);
        for (const s of c.standing ?? []) if (!STANDINGS.has(s)) err(where, `없는 사이: ${s}`);
        return;
      case 'goal':
        return need('goal', c.id, where);
      case 'arc': {
        need('arc', c.id, where);
        const a = def.arcs.find((x) => x.id === c.id);
        for (const st of c.stage ?? []) if (a && !a.stages.some((x) => x.id === st)) err(where, `${c.id}에 없는 단계: ${st}`);
        return;
      }
      case 'bond':
        if (!seatSet.has(c.seat)) err(where, `없는 자리: ${c.seat}`);
        for (const l of c.level ?? []) if (!BOND_LEVEL_SET.has(l)) err(where, `없는 관계 단계: ${l}`);
        if (c.warnings && !def.seats.find((x) => x.id === c.seat)?.warns) err(where, `경고를 세지 않는 자리의 경고 조건: ${c.seat}`);
        return;
      case 'all':
      case 'any':
        for (const x of c.of) checkCond(x, where);
        return;
      case 'not':
        return checkCond(c.of, where);
      default:
        return;
    }
  }
  const conds = (cs: readonly Condition[] | undefined, where: string) => {
    for (const c of cs ?? []) checkCond(c, where);
  };

  function checkEffect(e: Effect, where: string): void {
    switch (e.type) {
      case 'food':
        return need('food', e.kind, where);
      case 'catch':
        return need('animal', e.animal, where);
      case 'goods':
        return need('goods', e.id, where);
      case 'injure':
        need('ailment', e.ailment, where);
        str(`ailment.${e.ailment}`, where);
        return;
      case 'death':
        str(`cause.${e.cause}`, where);
        return;
      case 'animal': {
        need('animal', e.id, where);
        const a = def.animals.find((x) => x.id === e.id);
        if (e.state && a && !a.states.includes(e.state)) err(where, `${e.id}에 없는 상태: ${e.state}`);
        if (e.at) need('place', e.at, where);
        return;
      }
      case 'place':
        need('place', e.id, where);
        if (e.stock) need('yield', e.stock.yield, where);
        return;
      case 'shelter':
        need('shelter', e.kind, where);
        if (e.place) need('place', e.place, where);
        return;
      case 'knowledge':
        return need('knowledge', e.id, where);
      case 'tech':
        if (!e.progress && !e.gift) err(where, `칸 효과에 progress나 gift가 없다: ${e.id}`);
        // 칸 일의 비율 (§C3.4)
        if ((e.gift ?? 0) > 1 || (e.progress ?? 0) > 1) err(where, `칸 효과는 칸 일의 비율(0~1)이다: ${e.id}`);
        return need('tech', e.id, where);
      case 'research':
        if (e.target !== 'rest') need('tech', e.target, where);
        return;
      case 'neighbor':
        need('neighbor', e.id, where);
        if (e.standing && !STANDINGS.has(e.standing)) err(where, `없는 사이: ${e.standing}`);
        if (e.met === undefined && e.standing === undefined && e.stage === undefined && !e.favor && !e.grudge) err(where, `이웃 효과에 바꾸는 것이 없다: ${e.id}`);
        return;
      case 'bond':
        if (!seatSet.has(e.seat)) err(where, `없는 자리: ${e.seat}`);
        if (!e.step && !e.tally && !e.to) err(where, `관계 효과에 step · tally · to가 없다: ${e.seat}`);
        return;
      case 'omen':
        if (!seatSet.has(e.seat)) err(where, `없는 자리: ${e.seat}`);
        return;
      case 'depart':
        str(`depart.${e.reason}`, where);
        if (e.arc) need('arc', e.arc, where);
        return;
      case 'return':
        if (!e.arc && !e.person) err(where, '돌아옴 효과에 arc나 person이 없다');
        if (e.arc) need('arc', e.arc, where);
        if (e.person) needPerson(e.person, where);
        return;
      case 'facility':
        need('facility', e.id, where);
        if (!e.level && !e.progress) err(where, `시설 효과에 level이나 progress가 없다: ${e.id}`);
        return;
      case 'clue':
        need('clue', e.id, where);
        str(`clue.${e.id}`, where);
        return;
      case 'cache':
        if (e.at !== '$place') need('place', e.at, where);
        return;
      case 'foodLoss':
        if (!(e.share > 0 && e.share <= 1)) err(where, `식량 비율은 0보다 크고 1 이하다: ${e.share}`);
        return;
      case 'preserve':
        for (const k of e.from) need('food', k, where);
        need('food', e.to, where);
        return;
      case 'schedule':
        need('event', e.event, where);
        scheduledEvents.add(e.event);
        conds(e.when, where);
        // 계절 · 달 조건이 장 달력에서 한 번도 맞을 수 없으면 손님이 오지 않는다 (S2-e §2.5)
        if (seasonsAllowed(def, e.when).size === 0) err(where, `예약 조건의 계절 · 달이 장 달력에서 한 번도 맞지 않는다: ${e.event}`);
        return;
      case 'flag':
        if (e.set) flagsSet.add(e.id);
        return;
      case 'modifier':
        conds(e.mod.when, where);
        if (def.balance.stats[e.mod.stat] === undefined) err(where, `없는 스탯: ${e.mod.stat}`);
        if ((e.months === undefined) === (e.turns === undefined)) err(where, `모디파이어 기간은 months · turns 중 하나: ${e.mod.stat}`);
        else if (!((e.months ?? e.turns)! >= 1)) err(where, `모디파이어 기간은 1 이상: ${e.mod.stat}`);
        return;
      case 'random':
        for (const o of e.outcomes) effects(o.effects, where);
        return;
      case 'if':
        conds(e.when, where);
        effects(e.then, where);
        effects(e.else, where);
        return;
      case 'line':
        str(e.key, where);
        return;
      case 'narrative':
        need('narrative', e.id, where);
        usedNarratives.add(e.id);
        return;
      case 'chronicle':
        str(e.key, where);
        return;
      default:
        return;
    }
  }
  function effects(es: readonly Effect[] | undefined, where: string): void {
    for (const e of es ?? []) checkEffect(e, where);
  }

  const sceneId = (id: string, where: string) => {
    if (id.startsWith('{')) {
      if (!['{place}', '{camp}', '{weather}'].includes(id)) err(where, `알 수 없는 장면 자리표시자: ${id}`);
      return;
    }
    if (!/^(bg|ground|sub|ov|portrait)\.[a-z_]+$/.test(id)) err(where, `장면 id 형식이 아니다: ${id}`);
    else if (sceneIds && !sceneIds.has(id)) err(where, `매니페스트에 없는 그림: ${id}`);
  };
  const scene = (s: SceneSpec | undefined, where: string) => {
    if (!s) return;
    sceneId(s.bg, where);
    if (s.ground && s.ground !== 'none') sceneId(s.ground, where);
    for (const x of s.subjects ?? []) sceneId(x, where);
    if (s.overlay) sceneId(s.overlay, where);
  };

  // ── 방침 ──
  for (const p of def.content.policies) {
    const w = `policy.${p.id}`;
    str(`policy.${p.id}.name`, w);
    str(`policy.${p.id}.summary`, w);
    // 결정 팝업 카드의 한 줄 설명 (2026-11-24 3차 피드백)
    str(`policy.${p.id}.brief`, w);
    const brief = strings[`policy.${p.id}.brief`];
    if (brief && [...brief].length > MAX_BRIEF) warn(w, `한 줄 설명 ${[...brief].length}자 (최대 ${MAX_BRIEF}): ${brief}`);
    conds(p.appearsWhen, w);
    for (const r of p.relevance ?? []) conds(r.when, w);
    if (p.place) need('place', p.place, w);
    for (const m of p.monthMods ?? []) if (def.balance.stats[m.stat] === undefined) err(w, `없는 스탯: ${m.stat}`);
    for (const k of Object.keys(p.knowledgeProgress ?? {})) need('knowledge', k, w);
    if (p.builds) {
      need('facility', p.builds.facility, w);
      if (!(p.builds.months >= 1)) err(w, `공사 달 수는 1 이상: ${p.builds.months}`);
    }
    // 전략 칸 (DESIGN.md §C2): 버티기는 식량 칸, 마을 일은 공짜가 아니다(§C4.1: 인원·물자·결속·수확 중 하나 이상을 쓴다)
    if (!['food', 'village', 'major', 'research'].includes(p.slot)) err(w, `없는 전략 칸: ${p.slot}`);
    if (p.fallback && p.slot !== 'food') err(w, '버티기 방침은 식량 칸이어야 한다');
    if (p.idle && p.slot !== 'village') err(w, '"아무것도 하지 않음"은 마을 일 칸이어야 한다');
    if (p.slot === 'village' && !p.idle && !villageCosts(p)) err(w, '마을 일이 공짜다 (인원·물자·결속·수확 감소 중 하나 이상을 써야 한다)');
    if (p.slot === 'research' && !p.tech) err(w, '연구 항목에 칸이 없다');
    scene(p.scene, w);
    let hasCarry = false;
    for (const ph of PHASES) {
      for (const st of (p.steps[ph] ?? []) as PolicyStep[]) {
        const sw = `${w}.${ph}`;
        conds(st.when, sw);
        if (st.kind === 'narrate') {
          if (st.narrative) {
            need('narrative', st.narrative, sw);
            usedNarratives.add(st.narrative);
          }
          effects(st.effects, sw);
        } else if (st.kind === 'activity') {
          for (const t of st.activity.power) if (t.src === 'stat' && def.balance.stats[t.id] === undefined) err(sw, `없는 스탯: ${t.id}`);
          for (const [tier, out] of Object.entries(st.activity.outcomes)) {
            if (out.narrative) {
              need('narrative', out.narrative, `${sw}.${tier}`);
              usedNarratives.add(out.narrative);
            }
            effects(out.effects, `${sw}.${tier}`);
            scene(out.scene, `${sw}.${tier}`);
          }
          for (const c of st.activity.costs ?? []) {
            conds(c.when, `${sw}.cost`);
            effects(c.effects, `${sw}.cost`);
          }
          for (const h of st.activity.hidden ?? []) conds(h.knownWhen, `${sw}.hidden`);
        } else if (st.kind === 'eventWindow') {
          for (const id of st.pool) {
            need('event', id, sw);
            pooledEvents.add(id);
          }
        } else if (st.kind === 'carry') hasCarry = true;
      }
    }
    if (p.crew && !hasCarry && JSON.stringify(p.steps).includes('"haul":true')) warn(w, '짐을 만들지만 운반 단계가 없다');
    const narrateFx = PHASES.flatMap((ph) => ((p.steps[ph] ?? []) as PolicyStep[]).flatMap((st) => (st.kind === 'narrate' ? (st.effects ?? []) : [])));
    if (!p.once && !(p.cooldown > 0) && raisesCohesionUncapped(narrateFx)) warn(w, COHESION_UNCAPPED);
    for (const v of p.costVariants ?? []) {
      conds(v.when, w);
      str(v.key, w);
    }
    if (p.crew && JSON.stringify(p.steps).includes('"type":"catch"') && !hasCarry) warn(w, '사냥감을 잡지만 운반 단계가 없다');
  }
  // 턴 종류(달 / 철)마다 식량 버티기가 있어야 그 턴의 식량 칸이 비지 않는다 (DESIGN.md §B2)
  const turnKinds = new Set(def.content.policies.map((p) => p.turn ?? 'month').filter((t) => t !== 'any'));
  turnKinds.add('month');
  for (const kind of turnKinds) {
    if (!def.content.policies.some((p) => p.fallback && (p.turn ?? 'month') === kind)) err('policies', `버티기 방침(fallback)이 없는 턴 종류: ${kind}`);
  }

  // ── 사건 ──
  const checkEvent = (ev: EventDef) => {
    const w = `event.${ev.id}`;
    str(`event.${ev.id}.title`, w);
    const text = str(`event.${ev.id}.text`, w);
    const n = sentences(text);
    if (text && (n < EVENT_TEXT_SENTENCES.min || n > EVENT_TEXT_SENTENCES.max)) warn(w, `본문 ${n}문장 (권장 ${EVENT_TEXT_SENTENCES.min}~${EVENT_TEXT_SENTENCES.max})`);
    conds(ev.when, w);
    for (const q of Object.values(ev.actors ?? {})) if (q.trait) need('trait', q.trait, w);
    scene(ev.scene, w);
    for (const sp of ev.speakers ?? []) {
      const line = str(sp.line, w);
      if (line.length > MAX_SPEECH) warn(w, `대사 ${line.length}자 (최대 ${MAX_SPEECH}): ${sp.line}`);
    }
    // actor가 있는 선택지는 그 슬롯이 묶였을 때만 보인다 (S2-d-4 계승 사건): 한 번에 보이는 수의 최댓값으로 센다
    const actorOpts = ev.options.filter((o) => o.actor);
    const isSuccession = ev.id === def.succession?.event;
    // replaces가 있는 선택지는 다른 선택지 하나를 대신하므로 한 번에 보이는 수에서 뺀다 (S2-e-3)
    const replacing = ev.options.filter((o) => o.replaces !== undefined);
    for (const o of replacing) if (!ev.options.some((x) => x.id === o.replaces && x !== o)) err(`${w}.${o.id}`, `replaces가 가리키는 선택지가 없다: ${o.replaces}`);
    const plain = ev.options.length - replacing.length;
    const shown = plain - actorOpts.length + (actorOpts.length > 0 && isSuccession ? Math.min(actorOpts.length, def.balance.chief.candidates.total) : actorOpts.length);
    if (actorOpts.length === 0 ? plain < 2 || plain > 4 : shown > 4) err(w, `선택지 ${shown}개 (2~4개)`);
    const succSlots = new Set(['child', 'eldest', ...(def.succession?.named ?? [])]);
    for (const o of actorOpts) if (!(isSuccession ? succSlots.has(o.actor!) : o.actor! in (ev.actors ?? {}))) err(`${w}.${o.id}`, `묶이지 않는 인물 슬롯: ${o.actor}`);
    const sigs = new Set<string>();
    for (const o of ev.options) {
      const ow = `${w}.${o.id}`;
      const label = str(`event.${ev.id}.opt.${o.id}`, ow);
      // 변수({actor_tir:을} 등)는 네 글자로 센다
      const labelLen = label.replace(/{[^}]+}/g, '사람이름').length;
      if (labelLen > MAX_LABEL) warn(ow, `선택지 라벨 ${labelLen}자 (최대 ${MAX_LABEL}): ${label}`);
      conds(o.requires, ow);
      conds(o.shownWhen, ow);
      effects(o.effects, ow);
      if (o.narrative) {
        need('narrative', o.narrative, ow);
        usedNarratives.add(o.narrative);
      }
      if (o.activity)
        for (const out of Object.values(o.activity.outcomes)) {
          effects(out.effects, ow);
          if (out.narrative) {
            need('narrative', out.narrative, ow);
            usedNarratives.add(out.narrative);
          }
        }
      if (!o.activity && !hasCost(o.effects)) warn(ow, '비용·위험·기회비용이 보이지 않는 선택지');
      if (!ev.once && !(ev.cooldown > 0) && raisesCohesionUncapped(o.effects)) warn(ow, COHESION_UNCAPPED);
      for (const v of o.costVariants ?? []) {
        conds(v.when, ow);
        str(v.key, ow);
      }
      const sig = JSON.stringify({ e: o.effects, a: o.activity });
      if (sigs.has(sig)) err(ow, '결과가 같은 선택지 (가짜 선택지)');
      sigs.add(sig);
    }
    if (ev.scope === 'policy' && !pooledEvents.has(ev.id)) warn(w, '어느 방침의 사건 창에도 들어 있지 않다 (도달 불가)');
    if (ev.scope === 'scheduled' && !scheduledEvents.has(ev.id)) warn(w, '어디서도 예약하지 않는다 (도달 불가)');
    if (ev.scope === 'person' && !ev.slots.includes('mid')) err(w, '인물 사건은 한가운데(mid)에 열린다 (DESIGN.md §B5.1)');
    if (ev.scope === 'person' && !def.content.policies.some((p) => p.turn === 'season')) warn(w, '계절 전략이 없어 인물 사건 창이 열리지 않는다 (도달 불가)');
  };
  // 사건 검사 전에 모든 방침·사건의 예약과 풀을 모아 둔다 (위에서 방침은 끝남; 사건 안의 예약을 먼저 훑는다)
  for (const ev of def.content.events) for (const o of ev.options) effects(o.effects, `event.${ev.id}.${o.id}`);
  for (const ev of def.content.events) checkEvent(ev);
  checkArcs();

  /** 줄기 (DESIGN.md §C6.3, S2-d): 단계 · 사건 · 문장 · 다음 단계가 있다, 단계 깃발은 세운 깃발로 센다,
   *  등 돌림 줄기는 되돌릴 길(close)이 있다, 사건 단계는 밀렸을 때의 장면(passed)이 있다, 줄기 사건(scope 'arc')은 어느 단계에 쓰인다 */
  function checkArcs(): void {
    dupCheck('arcs', def.arcs);
    // 턴 셈 (S2-d-3): 조건이 맞는지
    for (const c of def.turnCounters ?? []) conds(c.when, `turnCounter.${c.id}`);
    const arcEvents = new Set<string>();
    for (const a of def.arcs) {
      const w = `arc.${a.id}`;
      dupCheck(w, a.stages);
      if (a.stages.length === 0) err(w, '단계가 없다');
      if (a.seat && !seatSet.has(a.seat)) err(w, `없는 자리: ${a.seat}`);
      if (a.holder) {
        // holder: 그 자리에 앉을 수 있는 이름 있는 사람 (처음 사람 또는 다음 사람)
        const seat = def.seats.find((x) => x.id === a.seat);
        if (!a.seat) err(w, 'holder가 있는데 자리(seat)가 없다');
        else if (seat && seat.first !== a.holder && !(seat.next ?? []).includes(a.holder)) err(w, `holder가 그 자리에 앉을 수 없는 사람이다: ${a.holder}`);
      }
      conds(a.opens, w);
      if (a.opens.length === 0) err(w, '열림 조건이 없다');
      if (a.kind === 'turned' && !a.close) err(w, '등 돌림 줄기에 되돌릴 길(close)이 없다 (arcs.md §0.4)');
      if (a.close) {
        conds(a.close.when, `${w}.close`);
        str(a.close.text, `${w}.close`);
        effects(a.close.effects, `${w}.close`);
      }
      const stageIds = new Set(a.stages.map((s) => s.id));
      const nextOk = (n: string | undefined, where: string) => {
        if (n !== undefined && n !== 'end' && !stageIds.has(n)) err(where, `없는 단계: ${n}`);
      };
      for (const s of a.stages) {
        const sw = `${w}.${s.id}`;
        conds(s.when, sw);
        effects(s.effects, sw);
        nextOk(s.next, sw);
        for (const f of s.flags ?? []) flagsSet.add(f);
        for (const id of Object.values(s.people ?? {})) if (!namedPeople.has(id)) err(sw, `장면의 사람이 이름 있는 사람이 아니다: ${id}`);
        if (s.chronicle) str(s.chronicle, sw);
        if (s.at === 'turnEnd' && s.type !== 'scene') err(sw, "턴 끝(at 'turnEnd')은 장면 단계에서만 쓴다");
        if (s.type === 'scene') {
          if (!s.text) err(sw, '장면 단계에 문장(text)이 없다');
          else str(s.text, sw);
          if (s.event) err(sw, '장면 단계에 사건이 있다');
        } else {
          if (!s.event) {
            err(sw, '사건 단계에 사건(event)이 없다');
            continue;
          }
          need('event', s.event, sw);
          arcEvents.add(s.event);
          const ev = def.content.events.find((e) => e.id === s.event);
          if (ev && ev.scope !== 'arc') err(sw, `줄기 사건은 scope 'arc'여야 한다: ${s.event}`);
          if (ev && !ev.slots.includes('mid')) err(sw, `줄기 사건은 한가운데(mid)에 열린다: ${s.event}`);
          for (const o of ev?.options ?? []) nextOk(o.arcNext, `${sw}.${o.id}`);
          if (!s.passed) err(sw, '사건 단계에 밀렸을 때의 장면(passed)이 없다 (arcs.md §0.2)');
          else {
            str(s.passed.text, `${sw}.passed`);
            effects(s.passed.effects, `${sw}.passed`);
            nextOk(s.passed.next, `${sw}.passed`);
            for (const f of s.passed.flags ?? []) flagsSet.add(f);
          }
        }
      }
    }
    for (const ev of def.content.events) {
      if (ev.scope === 'arc' && !arcEvents.has(ev.id)) warn(`event.${ev.id}`, '어느 줄기 단계에도 쓰이지 않는다 (도달 불가)');
      if (ev.scope !== 'arc' && arcEvents.has(ev.id)) err(`event.${ev.id}`, "줄기 단계의 사건인데 scope가 'arc'가 아니다");
      for (const o of ev.options) if (o.arcNext !== undefined && ev.scope !== 'arc') err(`event.${ev.id}.${o.id}`, "arcNext는 줄기 사건(scope 'arc')에서만 쓴다");
    }
  }

  for (const k of def.knowledge) effects(k.grantEffects, `knowledge.${k.id}`);
  /** 달 턴에 나오고, 철·달 조건이 1년차 4~2월 중 하나와 맞는가 (맨 위 조건만 본다) */
  const firstYearReachable = (p: (typeof def.content.policies)[number]): boolean => {
    if ((p.turn ?? 'month') === 'season') return false;
    const start = def.presets.find((x) => !x.hidden) ?? def.presets[0];
    const n = def.calendar.months.length;
    const months = Array.from({ length: n - 1 }, (_, i) => def.calendar.months[((start?.startMonthIndex ?? 0) + 1 + i) % n]!);
    return months.some((m) =>
      p.appearsWhen.every((c) => {
        if (c.type === 'season') return c.in.includes(m.season);
        if (c.type === 'monthOfYear') return c.in.includes(m.id);
        if (c.type === 'turnKind') return c.in.includes('month');
        return true;
      }),
    );
  };
  // ── 발전 나무 (DESIGN.md §B3, §B1: 칸은 새 행동을 반드시 연다) ──
  dupCheck('tech', def.tech.cells);
  const branches = new Set(def.tech.branches);
  for (const cell of def.tech.cells) {
    const w = `tech.${cell.id}`;
    str(`tech.${cell.id}`, w);
    str(`tech.${cell.id}.work`, w);
    if (!branches.has(cell.branch)) err(w, `없는 갈래: ${cell.branch}`);
    if (!(cell.seasons > 0)) err(w, `철 수는 0보다 커야 한다: ${cell.seasons}`);
    // 일의 양 (§C3.1)
    const work = cell.work ?? cell.crew.adults * cell.seasons;
    if (!(work > 0)) err(w, `일의 양은 0보다 커야 한다: ${work}`);
    if (!def.content.policies.some((p) => p.slot === 'research' && p.tech === cell.id)) err(w, '연구 항목(research_<칸>)이 없다');
    const r = cell.requires;
    if ('all' in r) for (const id of r.all) need('tech', id, w);
    else if ('any' in r) {
      for (const id of r.any) need('tech', id, w);
      conds(r.or, w);
    } else if (!branches.has(r.branchDone)) err(w, `없는 갈래: ${r.branchDone}`);
    else if (r.branchDone !== cell.branch) err(w, '갈래 끝 조건은 같은 갈래를 가리켜야 한다');
    for (const k of cell.grants?.knowledge ?? []) need('knowledge', k, w);
    for (const f of cell.grants?.facility ?? []) need('facility', f, w);
    for (const g of Object.keys(cell.cost?.goods ?? {})) need('goods', g, w);
    for (const s of cell.startSeasons ?? []) need('season', s, w);
    conds(cell.when, w);
    // 효과가 조건부(when)인 칸이 그 조건 없이도 연구 후보에 나오면 경고 (S2-c3: 천막에서 켠 굴 다지기 = 효과 0)
    for (const m of cell.mods ?? []) if (m.when?.length && !impliedBy(m.when, cell.when)) warn(w, `효과(${m.stat})는 조건부인데 칸이 그 조건 없이도 연구 후보에 나온다 (칸의 when에 같은 조건을 둔다)`);
    for (const m of cell.mods ?? []) {
      if (def.balance.stats[m.stat] === undefined) err(w, `없는 스탯: ${m.stat}`);
      conds(m.when, w);
    }
    scene(cell.scene, w);
    for (const q of [cell.crew.person, cell.crew.fallback]) if (q?.id) needPerson(q.id, w);
    // 숫자 보정만 있는 칸은 금지: 여는 것이 1개 이상, 있는 id, 그리고 그 행동이 이 칸의 켜짐을 조건으로 쓴다
    if (cell.unlocks.length === 0) err(w, '여는 것이 없다 (숫자 보정만 있는 칸은 금지, §B1)');
    const usesCell = (cs: readonly Condition[] | undefined) => JSON.stringify(cs ?? []).includes(`"type":"tech","id":"${cell.id}"`);
    for (const u of cell.unlocks) {
      if (u.kind === 'policy') {
        const p = def.content.policies.find((x) => x.id === u.id);
        if (!p) err(w, `없는 policy id: ${u.id}`);
        else if (!usesCell(p.appearsWhen)) err(w, `연 전략이 이 칸을 조건으로 쓰지 않는다: ${u.id}`);
        // 1년차에 켤 수 있는 첫 칸(앞 칸 없음)이 연 전략은 1년차 남은 달(4~2월)에 쓰여야 한다 (§B2.2)
        else if ('all' in cell.requires && cell.requires.all.length === 0 && !firstYearReachable(p)) warn(w, `1년차 첫 칸이 연 전략이 1년차에 나올 수 없다: ${u.id}`);
      } else {
        const ev = def.content.events.find((x) => x.id === (u.kind === 'event' ? u.id : u.event));
        if (!ev) err(w, `없는 event id: ${u.kind === 'event' ? u.id : u.event}`);
        else if (u.kind === 'event' && !usesCell(ev.when)) err(w, `연 사건이 이 칸을 조건으로 쓰지 않는다: ${u.id}`);
        else if (u.kind === 'option') {
          const o = ev.options.find((x) => x.id === u.option);
          if (!o) err(w, `없는 선택지: ${u.event}.${u.option}`);
          else if (!usesCell(o.requires)) err(w, `연 선택지가 이 칸을 조건으로 쓰지 않는다: ${u.event}.${u.option}`);
        }
      }
    }
  }
  for (const b of def.tech.branches) if (!def.tech.cells.some((c) => c.branch === b)) warn(`tech.${b}`, '칸이 없는 갈래');
  // 첫 갈래 사건 (§C2.2): 1년차 첫 연구 목표를 정하는 사건이 있고, 갈래마다 그 갈래의 첫 칸(앞 칸 없음)을 목표로 하는 선택지가 있다
  const setsTarget = (o: { effects: Effect[] }, id: string) => o.effects.some((e) => e.type === 'research' && e.target === id);
  const branchEvents = def.content.events.filter((ev) => ev.options.some((o) => o.effects.some((e) => e.type === 'research')));
  if (branchEvents.length === 0) err('tech', '첫 연구 목표를 정하는 사건이 없다 (4월 첫 갈래, §C2.2)');
  for (const ev of branchEvents) {
    if (!JSON.stringify(ev.when).includes('"type":"research"')) warn(`event.${ev.id}`, '연구 목표를 정하는 사건이 목표가 없을 때만 나오게 하지 않았다');
    for (const b of def.tech.branches) {
      const first = def.tech.cells.find((c) => c.branch === b && 'all' in c.requires && c.requires.all.length === 0);
      if (first && !ev.options.some((o) => setsTarget(o, first.id))) warn(`event.${ev.id}`, `갈래 ${b}의 첫 칸(${first.id})을 고르는 선택지가 없다`);
    }
  }
  // 나무 화면 (R2-b-2): 갈래 이름, 준비 중 칸(엔진 효과 없음 — 이름과 여는 것 글만), 칸 자리(갈래 × order)가 겹치지 않는다
  for (const b of def.tech.branches) str(`branch.${b}`, `tech.${b}`);
  const slots = new Map<string, string>();
  const slot = (id: string, branch: string, order: number) => {
    const k = `${branch}#${order}`;
    if (slots.has(k)) err(`tech.${id}`, `칸 자리가 겹친다: ${branch} ${order}번째 (${slots.get(k)})`);
    slots.set(k, id);
  };
  // 쌍둥이 칸 (S2-c3): 같은 자리의 엔진 칸 둘은 연구 후보 조건이 서로 갈마들어야 한다 (한쪽 when = 다른 쪽 when의 not)
  const engineSlots = new Map<string, TechCellDef[]>();
  for (const cell of def.tech.cells) engineSlots.set(`${cell.branch}#${cell.order}`, [...(engineSlots.get(`${cell.branch}#${cell.order}`) ?? []), cell]);
  for (const [k, cells] of engineSlots) {
    if (cells.length === 1) slot(cells[0]!.id, cells[0]!.branch, cells[0]!.order);
    else if (cells.length > 2 || !twinWhen(cells[0]!, cells[1]!)) err(`tech.${cells[1]!.id}`, `칸 자리가 겹친다: ${k} (${cells.map((c) => c.id).join(', ')}) — 쌍둥이 칸은 둘이고 when이 서로 갈마들어야 한다`);
    else slots.set(k, cells.map((c) => c.id).join('/'));
  }
  for (const p of def.tech.planned ?? []) {
    const w = `tech.${p.id}`;
    if (def.tech.cells.some((c) => c.id === p.id)) err(w, '준비 중 칸과 엔진 칸의 id가 겹친다');
    if (!branches.has(p.branch)) err(w, `없는 갈래: ${p.branch}`);
    if (!(p.seasons > 0)) err(w, `철 수는 0보다 커야 한다: ${p.seasons}`);
    if (p.opens.length === 0) err(w, '여는 것이 없다 (준비 중 칸도 여는 것 글은 있어야 한다)');
    str(w, w);
    for (const o of p.opens) str(o.name, w);
    slot(p.id, p.branch, p.order);
  }

  // ── 서술 ──
  need('narrative', def.hooks.villageNarrative, 'hooks');
  usedNarratives.add(def.hooks.villageNarrative);
  const village = def.content.narratives.find((n) => n.id === def.hooks.villageNarrative);
  if (village) {
    const seasons = [...new Set(def.calendar.months.map((m) => m.season))];
    const gap = uncoveredSeasons(village, seasons);
    if (gap.length > 0) warn('hooks', `마을 서술에 맞는 변형이 없는 계절 (그 계절 순의 서술이 빌 수 있다): ${gap.join(', ')}`);
    // 계절 턴 진행 화면은 수치 없는 변형(<키>.season)을 쓴다 (§B2.3). 마을 서술은 모든 변형에 있어야 한다
    for (const v of village.variants) if (strings[`${v.text}.season`] === undefined) err('hooks', `마을 서술의 계절 턴 변형 없음: ${v.text}.season`);
  }
  // 계절 턴 진행 서술의 변형(line.*·nar.* 의 .season)에는 수치가 없어야 한다: 숫자, kg, 수 서식
  for (const [k, t] of Object.entries(strings)) {
    if (!k.endsWith('.season') || !(k.startsWith('line.') || k.startsWith('nar.'))) continue;
    if (/[0-9]|kg|\{[^}]*:(count|num|days)\}/.test(t)) err(k, `계절 턴 진행 서술에 수치가 있다: ${t}`);
  }
  for (const n of def.content.narratives) {
    const w = `narrative.${n.id}`;
    if (n.variants.length < MIN_VARIANTS) warn(w, `변형 ${n.variants.length}개 (최소 ${MIN_VARIANTS})`);
    for (const v of n.variants) {
      const t = str(v.text, w);
      const k = sentences(t);
      if (t && (k < SENTENCES.min || k > SENTENCES.max)) warn(w, `${v.text}: ${k}문장 (권장 ${SENTENCES.min}~${SENTENCES.max})`);
      conds(v.when, w);
    }
    effects(n.facts, w);
    if (!usedNarratives.has(n.id)) warn(w, '아무 데서도 쓰지 않는 서술');
  }

  // ── 깃발: 읽기만 하고 세우지 않는 깃발 ──
  for (const f of flagsRead) if (!flagsSet.has(f.id)) warn(f.where, `어디서도 세우지 않는 깃발: ${f.id}`);

  // ── 세계와 문자열 ──
  for (const m of def.calendar.months) {
    str(`month.${m.id}`, `month.${m.id}`);
    need('season', m.season, `month.${m.id}`);
    for (const w of Object.keys(m.weather)) need('weather', w, `month.${m.id}`);
  }
  for (const s of def.seasons) str(`season.${s}`, 'seasons');
  for (const w of def.weather) str(`weather.${w.id}`, `weather.${w.id}`);
  for (const p of def.places) {
    str(`place.${p.id}`, `place.${p.id}`);
    sceneId(p.scene, `place.${p.id}`);
    for (const y of Object.keys(p.stockMax)) need('yield', y, `place.${p.id}`);
  }
  for (const a of def.animals) {
    for (const st of a.states) str(`animal.${a.id}.${st}`, `animal.${a.id}`);
    for (const sc of a.schedule) {
      need('month', sc.month, `animal.${a.id}`);
      if (!a.states.includes(sc.to)) err(`animal.${a.id}`, `없는 상태로 전이: ${sc.to}`);
      if (sc.at) need('place', sc.at, `animal.${a.id}`);
    }
    need('food', a.foodKind, `animal.${a.id}`);
    for (const g of Object.keys(a.goods ?? {})) need('goods', g, `animal.${a.id}`);
  }
  for (const a of def.ailments) {
    str(`ailment.${a.id}`, `ailment.${a.id}`);
    str(`cause.${a.id}`, `ailment.${a.id}`);
  }
  for (const g of def.goods) str(`res.${g}`, 'goods');
  for (const f of def.foodKinds) str(`food.${f.id}`, 'food');
  for (const s of def.shelters) str(`shelter.${s.id}`, 'shelters');
  for (const k of def.knowledge) str(`knowledge.${k.id}`, `knowledge.${k.id}`);
  for (const f of def.facilities) {
    const fw = `facility.${f.id}`;
    str(fw, fw);
    if (!(f.max >= 1)) err(fw, `최대 단계는 1 이상: ${f.max}`);
    for (const m of f.mods) {
      if (def.balance.stats[m.stat] === undefined) err(fw, `없는 스탯: ${m.stat}`);
      conds(m.when, fw);
    }
    effects(f.perPhase, fw);
  }
  if (!def.content.policies.some((p) => p.slot === 'food')) err('policies', '식량 칸 전략이 하나도 없다');
  for (const c of def.clues) str(`clue.${c.id}`, `clue.${c.id}`);
  for (const e of def.content.endings) {
    str(`ending.${e.id}.title`, `ending.${e.id}`);
    str(`ending.${e.id}.chron`, `ending.${e.id}`);
    conds(e.check, `ending.${e.id}`);
  }
  for (const pr of def.presets) {
    const w = `preset.${pr.id}`;
    need('place', pr.campPlace, w);
    need('shelter', pr.shelter, w);
    for (const f of pr.food) need('food', f.kind, w);
    for (const g of Object.keys(pr.goods)) need('goods', g, w);
    for (const d of pr.discovered) need('place', d, w);
    for (const k of pr.knowledge) need('knowledge', k, w);
    for (const f of Object.keys(pr.facilities ?? {})) need('facility', f, w);
    const elapsed = pr.elapsedMonths ?? 0;
    for (const t of pr.techDone ?? []) {
      if (!def.tech.cells.some((c) => c.id === t.id)) err(w, `없는 칸: ${t.id}`);
      if (t.workedMonths.some((m) => m < 1 || m > elapsed)) err(w, `${t.id}의 일한 달이 시작 전(1~${elapsed})이 아니다`);
    }
    for (const a of def.animals) if (!pr.animals[a.id]) err(w, `동물 시작 상태 없음: ${a.id}`);
    for (const [id, st] of Object.entries(pr.animals)) {
      const a = def.animals.find((x) => x.id === id);
      if (!a) err(w, `없는 동물: ${id}`);
      else if (!a.states.includes(st.state)) err(w, `${id}에 없는 상태: ${st.state}`);
    }
    const ppl = new Set(pr.people.map((p) => p.id));
    // 이름은 핵심 인물(named)에게만 (2026-12-02 이름 체계)
    const named = pr.people.filter((p) => p.named !== undefined);
    const maxNamed = def.naming?.maxNamed ?? 10;
    if (named.length > maxNamed) err(w, `이름 있는 사람이 ${named.length}명이다 (${maxNamed}명 이하)`);
    if (new Set(named.map((p) => p.named)).size !== named.length) err(w, '이름 있는 사람의 차례(named)가 겹친다');
    for (const p of pr.people) {
      if (p.named !== undefined) {
        str(`person.${p.id}`, w);
        if (!p.isChief) str(`title.${p.id}`, w);
      } else if (strings[`person.${p.id}`] !== undefined) err(w, `이름 없는 사람에게 이름 문자열이 있다: person.${p.id}`);
      for (const par of p.parents ?? []) if (!ppl.has(par)) err(w, `${p.id}의 부모가 없다: ${par}`);
      for (const t of p.traits ?? []) need('trait', t, w);
    }
    if (pr.people.filter((p) => p.isChief).length !== 1) err(w, '족장은 정확히 한 명이어야 한다');
  }
  for (const k of ['ration', 'cold'] as const) need('ailment', def.balance[k].sickness, `balance.${k}`);
  need('animal', def.balance.cache.raidAnimal, 'balance.cache');
  need('knowledge', def.balance.carry.dryKnowledge, 'balance.carry');
  need('food', def.balance.carry.dryKind, 'balance.carry');
  scene(def.scenes.briefing, 'scenes.briefing');
  scene(def.scenes.settlement, 'scenes.settlement');
  scene(def.scenes.intro, 'scenes.intro');
  for (const [sn, g] of Object.entries(def.scenes.groundBySeason ?? {})) {
    need('season', sn, 'scenes.groundBySeason');
    sceneId(g, 'scenes.groundBySeason');
  }
  for (const sh of def.shelters) for (const m of sh.mods ?? []) if (def.balance.stats[m.stat] === undefined) err(`shelter.${sh.id}`, `없는 스탯: ${m.stat}`);
  for (const m of def.globalMods) {
    if (def.balance.stats[m.stat] === undefined) err('globalMods', `없는 스탯: ${m.stat}`);
    conds(m.when, 'globalMods');
  }
  for (const k of def.knowledge) for (const m of k.mods) if (def.balance.stats[m.stat] === undefined) err(`knowledge.${k.id}`, `없는 스탯: ${m.stat}`);
  for (const c of def.clues) for (const m of c.mods ?? []) if (def.balance.stats[m.stat] === undefined) err(`clue.${c.id}`, `없는 스탯: ${m.stat}`);
  for (const y of def.yields) if (def.balance.stats[`yield.${y.id}`] === undefined) err(`yield.${y.id}`, `스탯 기본값 없음: yield.${y.id}`);
  for (const w of def.weather) if (w.overlay) sceneId(w.overlay, `weather.${w.id}`);
  for (const sh of def.shelters) sceneId(sh.scene, `shelter.${sh.id}`);

  // ── 화면용 글 (M2 화면 시안) ──
  for (const pr of def.presets) {
    const w = `preset.${pr.id}`;
    const ps = pr.presentation;
    for (const k of [ps.chapterLabel, ps.meta, ps.tagline, ps.land.title, ps.land.subtitle, ps.land.intro, ps.chronicleOpening, ...ps.introLines, ...ps.nameSuggestions])
      str(k, w);
    if (ps.nameSuggestions.length === 0) err(w, '추천 부족 이름이 없다');
    for (const f of ps.land.facts) for (const k of [f.label, f.value]) str(k, w);
  }
  for (const m of def.calendar.months) str(`month.${m.id}.when`, `month.${m.id}`);
  for (const sname of def.seasons) str(`brief.headline.${sname}`, 'briefing');
  const br = def.briefing;
  for (const h of br.headlines) {
    str(h.key, 'briefing.headlines');
    conds(h.when, 'briefing.headlines');
  }
  for (const n of br.news) {
    str(n.key, 'briefing.news');
    if (n.chip) str(n.chip, 'briefing.news');
    conds(n.when, 'briefing.news');
  }
  for (const c of br.chips) {
    str(c.key, 'briefing.chips');
    conds(c.when, 'briefing.chips');
  }
  for (const sc of br.scenes) {
    scene(sc.scene, 'briefing.scenes');
    conds(sc.when, 'briefing.scenes');
  }
  // 조언: 조언자마다 입장이 있어야 하고, 대사 키가 있어야 한다
  const stanceIds = new Set(def.advisors.stances.map((x) => x.id));
  for (const pr of def.presets)
    for (const pp of pr.people)
      if (pp.advisor) {
        if (!stanceIds.has(pp.advisor.stance)) err(`preset.${pr.id}`, `없는 입장: ${pp.advisor.stance}`);
        str(`seat.${pp.advisor.seat}`, `preset.${pr.id}`);
        str(`advice.generic.${pp.advisor.stance}`, 'advisors');
        if (sceneIds && !sceneIds.has(`portrait.${pp.advisor.seat}`)) warn(`preset.${pr.id}`, `초상이 없는 자리: ${pp.advisor.seat}`);
      }
  for (const st of def.advisors.stances) str(`stance.${st.id}`, 'advisors');
  for (const l of def.advisors.lines) {
    str(l.text, 'advisors.lines');
    if (l.policy) need('policy', l.policy, 'advisors.lines');
    if (l.stance && !stanceIds.has(l.stance)) err('advisors.lines', `없는 입장: ${l.stance}`);
    conds(l.when, 'advisors.lines');
  }
  // 세 과제 (§C5.1): 이름 · 점 이름 · 판정기와 그 변수가 가리키는 것
  dupCheck('goals', def.goals);
  for (const g of def.goals) {
    const w = `goal.${g.id}`;
    str(w, w);
    if (g.points.length !== 3) err(w, `점은 셋이어야 한다: ${g.points.length}`);
    g.points.forEach((pt, i) => {
      str(`${w}.point.${i + 1}`, w);
      str(`${w}.short.${i + 1}`, w);
      if (!GOAL_TESTS[pt.test]) return err(w, `없는 판정기: ${pt.test}`);
      const p = pt.params ?? {};
      if (pt.test === 'branchCells' && !def.tech.branches.includes(String(p['branch']))) err(w, `없는 갈래: ${String(p['branch'])}`);
      if ((pt.test === 'cellDone' || pt.test === 'fedWinterAfter') && !sets.tech.has(String(p['cell']))) err(w, `없는 tech id: ${String(p['cell'])}`);
      if (pt.test === 'flag' && !flagsSet.has(String(p['flag']))) err(w, `어디서도 세우지 않는 깃발: ${String(p['flag'])}`);
      if (pt.test === 'neighborStanding') for (const s of String(p['in'] ?? '').split(',')) if (!STANDINGS.has(s)) err(w, `없는 사이: ${s}`);
    });
  }
  // 이웃 (§C7): 이름
  dupCheck('neighbors', def.neighbors);
  for (const n of def.neighbors) {
    str(`neighbor.${n.id}`, `neighbor.${n.id}`);
    if (n.place) need('place', n.place, `neighbor.${n.id}`);
  }
  // 조언자 자리 (§C6.1, 이름표의 맡은 일): 자리마다 맡은 일 문자열, 처음 사람과 곁의 사람은 프리셋에 있고 이름 있는 사람
  dupCheck('seats', def.seats);
  const seatIds = new Set(def.seats.map((s) => s.id));
  for (const s of def.seats) {
    const w = `seat.${s.id}`;
    str(s.role, w);
    if (!namedPeople.has(s.first)) err(w, `처음 사람이 이름 있는 사람이 아니다: ${s.first}`);
    for (const m of s.members ?? []) {
      str(m.role, w);
      if (m.note) {
        const t = str(m.note, w);
        if (m.of === undefined && t.includes('{who')) err(w, `관계 문구에 {who}가 있는데 of가 없다: ${m.note}`);
      }
      if (!namedPeople.has(m.person)) err(w, `곁의 사람이 이름 있는 사람이 아니다: ${m.person}`);
      if (m.of !== undefined && !namedPeople.has(m.of)) err(w, `없는 사람 id: ${m.of}`);
    }
  }
  // 관계 (§C6.2, S2-c): 좋아함 · 싫어함이 가리키는 것이 있다, 같은 것을 좋아하고 싫어하지 않는다, 다음 사람, 관계 대사
  const bondTagIds = new Set((def.bondTags ?? []).map((t) => t.id));
  const categories = new Set(def.content.policies.map((p) => p.category));
  const hints = new Set(['sure', 'fair', 'risky', 'unknown']);
  const refKey = (r: BondRef) => JSON.stringify(r);
  for (const s of def.seats) {
    const w = `seat.${s.id}`;
    for (const r of [...(s.likes ?? []), ...(s.dislikes ?? [])]) {
      if ('policy' in r) need('policy', r.policy, w);
      else if ('category' in r) {
        if (!categories.has(r.category)) err(w, `없는 전략 범주: ${r.category}`);
      } else if ('branch' in r) {
        if (!def.tech.branches.includes(r.branch)) err(w, `없는 연구 갈래: ${r.branch}`);
      } else if ('tag' in r) {
        if (!bondTagIds.has(r.tag)) err(w, `bondTags에 없는 태그: ${r.tag}`);
      } else if ('hint' in r) {
        if (!hints.has(r.hint)) err(w, `없는 위험 단서: ${r.hint}`);
      }
    }
    const likes = new Set((s.likes ?? []).map(refKey));
    for (const r of s.dislikes ?? []) if (likes.has(refKey(r))) err(w, `같은 것을 좋아하고 싫어한다: ${refKey(r)}`);
    for (const id of s.next ?? []) if (!namedPeople.has(id)) err(w, `다음 사람이 이름 있는 사람이 아니다: ${id}`);
    for (const l of ['trust', 'follow', 'normal', 'hurt', 'turned', 'turned.act']) str(`bond.${s.id}.${l}`, w);
    // 미리 알림 (S2-d-2): 조언 칸 대사 · 결과 줄, 자리마다 1 · 2
    for (const n of [1, 2]) {
      str(`omen.${s.id}.${n}`, w);
      str(`line.omen.${s.id}.${n}`, w);
      // 돌보기 카드의 대상 (S2-d-3: 막을 길을 화면에)
      str(`ui.omen.who.${s.id}.${n}`, w);
    }
    // 제자 (S2-d-2): 다음 사람 가운데 하나이고, 깃발을 어느 줄기 단계 · 효과가 세운다
    if (s.disciple) {
      if (!(s.next ?? []).includes(s.disciple.person)) err(w, `제자가 다음 사람이 아니다: ${s.disciple.person}`);
      if (!flagsSet.has(s.disciple.flag)) err(w, `제자 깃발을 세우는 곳이 없다: ${s.disciple.flag}`);
    }
  }
  for (const k of ['line.omen.clear', 'line.seat.succeed.follow', 'line.bond.mourned', 'chron.bond.mourned']) str(k, 'seats');
  // 족장 (S2-d-4): 미리 알림 줄 · 돌보기 대상, 계승 사건과 줄
  for (const n of [1, 2]) {
    str(`line.omen.chief.${n}`, 'chief');
    str(`ui.omen.who.chief.${n}`, 'chief');
  }
  for (const k of ['line.chief.vacant', 'line.chief.crowned', 'chron.chief.death', 'chron.chief.crowned', 'chief.vacant', 'desc.chief.former']) str(k, 'chief');
  if (def.succession) {
    const ev = def.content.events.find((e) => e.id === def.succession!.event);
    if (!ev) err('succession', `없는 계승 사건: ${def.succession.event}`);
    else if (!ev.options.every((o) => o.actor && o.effects.some((e) => e.type === 'chief'))) err('succession', '계승 사건의 선택지는 모두 후보 슬롯(actor)과 chief 효과를 가진다');
    for (const id of def.succession.named) if (!namedPeople.has(id)) err('succession', `이름 있는 사람이 아니다: ${id}`);
  }
  dupCheck('bondTags', def.bondTags ?? []);
  for (const p of def.content.policies) for (const t of p.tags ?? []) if (!bondTagIds.has(t)) err(`policy.${p.id}`, `bondTags에 없는 태그: ${t}`);
  for (const ev of def.content.events) for (const o of ev.options) for (const t of o.tags ?? []) if (!bondTagIds.has(t)) err(`event.${ev.id}.${o.id}`, `bondTags에 없는 태그: ${t}`);
  for (const pr of def.presets) for (const pp of pr.people) if (pp.advisor && !seatIds.has(pp.advisor.seat)) err(`preset.${pr.id}`, `자리 데이터에 없는 자리: ${pp.advisor.seat}`);
  // 진행 화면의 장부 행과 알림, 방침 카드의 대가
  for (const a of def.animals) if (a.meatKg > 0) str(`row.catch.${a.id}`, `animal.${a.id}`);
  for (const a of def.ailments) str(`ailment.${a.id}.effect`, `ailment.${a.id}`);
  // 연구 항목은 고르는 카드가 아니라 대가 문구가 없다 (연구 줄과 나무 판이 보여 준다)
  for (const p of def.content.policies) if (p.slot !== 'research') str(`policy.${p.id}.cost`, `policy.${p.id}`);

  // ── 표기 규칙 (CLAUDE.md "화면 표기 원칙") ──
  const tribeNames = new Set(def.presets.flatMap((pr) => pr.presentation.nameSuggestions.map((k) => strings[k] ?? '')).filter(Boolean));
  for (const [key, text] of Object.entries(strings)) issues.push(...notationIssues(key, text, tribeNames), ...seasonWordIssues(key, text), ...symbolIssues(key, text));
  if (def.naming) for (const [key, text] of Object.entries(strings)) issues.push(...retiredNameIssues(key, text, def.naming));

  // ── 효과 0인 수확 스탯 (S1 ⚑ 1차: 얼음 낚시가 겨울 수확표에 없는 fish를 올리고 있었다) ──
  for (const d of deadYieldMods(def)) warn(d.where, d.msg);
  issues.push(...neighborIssues(def));

  return issues;
}


/**
 * 전략 · 지식 · 시설 · 발전 칸이 올리는 수확 스탯(yield.<수확>) 중, 걸릴 수 있는 철 모두에서 어느 장소의 수확표에도
 * 그 수확이 없는 것 (효과 0). 철은 모디파이어의 when과 전략의 등장 조건(최상위 season · monthOfYear)으로 좁힌다
 */
export function deadYieldMods(def: ChapterDefinition): { where: string; msg: string }[] {
  const out: { where: string; msg: string }[] = [];
  const yields = new Set(def.yields.map((y) => y.id));
  const inTable = (y: Id, season: Id) => def.places.some((p) => (p.yields as Record<Id, Record<Id, number> | undefined>)[season]?.[y] !== undefined);
  const check = (where: string, mods: readonly { stat: string; when?: Condition[] }[] | undefined, outer?: readonly Condition[]) => {
    const base = seasonsAllowed(def, outer);
    for (const m of mods ?? []) {
      if (!m.stat.startsWith('yield.')) continue;
      const y = m.stat.slice('yield.'.length);
      if (!yields.has(y)) continue;
      const own = seasonsAllowed(def, m.when);
      const seasons = [...base].filter((s) => own.has(s));
      if (seasons.length > 0 && !seasons.some((s) => inTable(y, s))) out.push({ where, msg: `${m.stat}를 올리지만 걸리는 철(${seasons.join(', ')})의 수확표에 ${y}가 없다 (효과 0)` });
    }
  };
  for (const p of def.content.policies) check(`policy.${p.id}`, p.monthMods, p.appearsWhen);
  for (const k of def.knowledge) check(`knowledge.${k.id}`, k.mods);
  for (const f of def.facilities) check(`facility.${f.id}`, f.mods);
  for (const c of def.tech.cells) check(`tech.${c.id}`, c.mods);
  return out;
}

/** 조건 목록 a의 조건이 모두 b에 그대로 들어 있는가 (모디파이어 when이 칸의 연구 후보 조건으로 보장되는가) */
export function impliedBy(a: readonly Condition[], b: readonly Condition[] | undefined): boolean {
  const have = new Set((b ?? []).map((c) => JSON.stringify(c)));
  return a.every((c) => have.has(JSON.stringify(c)));
}

/** 쌍둥이 칸의 연구 후보 조건이 서로 갈마드는가: 한쪽 when이 조건 하나 x, 다른 쪽이 { not: x } */
export function twinWhen(a: TechCellDef, b: TechCellDef): boolean {
  const one = (c: TechCellDef) => (c.when?.length === 1 ? c.when[0]! : undefined);
  const x = one(a);
  const y = one(b);
  if (!x || !y) return false;
  const neg = (p: Condition, q: Condition) => q.type === 'not' && JSON.stringify(q.of) === JSON.stringify(p);
  return neg(x, y) || neg(y, x);
}

/** 화면 정보용 키: 아라비아 숫자만 쓴다 (우리말 수 서식 금지) */
export function isScreenKey(key: string): boolean {
  return (
    SCREEN_PREFIXES.some((p) => key.startsWith(p)) ||
    key.endsWith('.cost') ||
    key.endsWith('.brief') ||
    key.endsWith('.lock') ||
    /^preset\.[^.]+\.(land\.|meta$)/.test(key)
  );
}
const SCREEN_PREFIXES = ['ui.', 'chip.', 'row.', 'settle.', 'brief.', 'alert.', 'tier.', 'hint.', 'cohesion.', 'goal.', 'goals.'];
/** 우리말로 읽는 수 서식 */
const NATIVE_FORMATS = new Set(['count', 'num']);
const JOSA_CHARS = /^(은|는|이|가|을|를|와|과|으로|로)(?![가-힣])/u;

/** 문자열 하나의 표기 검사: 서식 이름, 조사, 화면용 숫자, 부족 이름 */
/** 옛 이름이 글에 사람으로 나오는가 (2026-12-02 이름 체계). 부족 이름 추천과 장소 · 날씨 이름은 보지 않는다 */
export function retiredNameIssues(key: string, text: string, naming: NonNullable<ChapterDefinition['naming']>): Issue[] {
  if (/^(tribe\.suggest|weather|place|res|food|goods|animal|knowledge|facility)\./.test(key)) return [];
  const out: Issue[] = [];
  let t = text;
  for (const ph of naming.wordPhrases ?? []) t = t.split(ph).join('');
  for (const n of naming.retired) if (t.includes(n)) out.push({ level: 'error', where: `ko.${key}`, msg: `옛 이름이 글에 있다: ${n} (이름은 핵심 인물만)` });
  for (const n of naming.retiredWords) {
    const re = new RegExp(`(?<![가-힣])${n}(이|가|은|는|와|과|에게|의)(?=[\\s.,!?”"’)]|$)`);
    if (re.test(t)) out.push({ level: 'error', where: `ko.${key}`, msg: `옛 이름이 사람처럼 쓰였다: ${n} (이름은 핵심 인물만)` });
  }
  return out;
}

/** 화면 정보에 낱말 "철" (S2-c3, 2026-12-03 결정: 화면 정보는 "계절", 이야기 문장의 "철"은 그대로).
 *  낱말 경계: 앞이 한글이 아니고, 뒤가 한글이 아니거나 조사 · 붙는 말(에 · 을 · 이 · 의 · 은 · 도 · 로 · 마다 · 씩 · 부터 · 까지 · 에는)뿐.
 *  "철새" · "철기" · "쇠철"은 걸리지 않는다. 화면용 키(isScreenKey)와 전략 카드 이름 · 줄 설명(policy.*.name · summary) */
export function seasonWordIssues(key: string, text: string): Issue[] {
  if (!isScreenKey(key) && !/^policy\.[^.]+\.(name|summary)$/.test(key)) return [];
  return SEASON_WORD.test(text) ? [{ level: 'warn', where: `ko.${key}`, msg: '화면 정보에 낱말 "철"이 있다 (화면에는 "계절")' }] : [];
}
const SEASON_WORD = /(?<![가-힣])철(?:에는|마다|부터|까지|에|을|이|의|은|도|로|씩)?(?![가-힣])/u;

/** 화살표 · 기호 문자 (2026-12-03 사용자 결정: 화면 문자열에 화살표 · 원 숫자를 쓰지 않는다).
 *  방향 · 변화 · 순서는 말, 숫자 부호(+3 / −2), 색, 배치, 표의 열 제목으로. ko 문자열 전체(화면 키 · 콘텐츠 · 이야기 문장)를 본다.
 *  S3-B-f 전까지는 남은 오른쪽 화살표 때문에 경고였고, S3-B-f-2(2026-12-07)에서 ko 문자열의 금지 문자가 0이 되어 오류로 올렸다 */
export const SYMBOL_LEVEL: Issue['level'] = 'error';
/** 화살표(U+2190~21FF · 27A1 · 2794~27BF · 2B05~2B07 · 2B60~2B95) · 원 숫자(U+2460~24FF · 2776~2793) */
const SYMBOL_CHARS = /[←-⇿➡➔-➿⬅-⬇⭠-⮕①-⓿❶-➓]/gu;
export function symbolIssues(key: string, text: string, level: Issue['level'] = SYMBOL_LEVEL): Issue[] {
  const found = [...new Set(text.match(SYMBOL_CHARS) ?? [])];
  if (found.length === 0) return [];
  return [{ level, where: `ko.${key}`, msg: `화살표 · 기호 문자가 있다: ${found.join(' ')} (말 · 숫자 부호 · 색 · 배치로)` }];
}

export function notationIssues(key: string, text: string, tribeNames: ReadonlySet<string>): Issue[] {
  const out: Issue[] = [];
  const err = (msg: string) => out.push({ level: 'error', where: `ko.${key}`, msg });
  for (const m of text.matchAll(PLACEHOLDER)) {
    const fmt = m[2];
    const after = text.slice((m.index ?? 0) + m[0].length);
    if (fmt && !FORMATTERS[fmt] && !isJosaFormat(fmt)) err(`없는 서식: ${m[0]}`);
    if (fmt && NATIVE_FORMATS.has(fmt) && isScreenKey(key)) err(`화면 정보에는 우리말 수를 쓰지 않는다: ${m[0]} (아라비아 숫자로)`);
    if (fmt === 'count' && after.startsWith(' ')) err(`{n:count} 뒤는 띄우지 않는다 (서식이 띄어쓰기를 넣는다): ${m[0]}`);
    if (!fmt && JOSA_CHARS.test(after)) err(`변수 바로 뒤의 조사는 서식으로: ${m[0]}${after.slice(0, 2)} → {${m[1]}:${after.match(JOSA_CHARS)![1]}}`);
  }
  if (!key.startsWith('tribe.suggest.')) for (const n of tribeNames) if (text.includes(n)) err(`부족 이름을 직접 쓰지 않는다: "${n}" → {tribe}`);
  return out;
}

/** 오르면 나쁜 스탯 */
const BAD_WHEN_UP = new Set(['spoil.mul', 'cache.raid', 'firewood.burnMul']);

/**
 * 서술이 빈 순 막기: 마을 서술(hooks.villageNarrative)은 순마다 늘 나오는 유일한 서술이라
 * 어느 계절에도 맞는 변형이 하나는 있어야 한다. 계절 조건이 없거나 그 계절을 포함한 변형이면 덮는다고 본다
 * (날씨로 나눈 변형은 서로 덮는다고 가정한다). 덮이지 않는 계절을 돌려준다.
 */
export function uncoveredSeasons(n: Narrative, seasons: readonly Id[]): Id[] {
  const covers = (s: Id) =>
    n.variants.some((v) => (v.when ?? []).every((c) => c.type !== 'season' || c.in.includes(s)));
  return seasons.filter((s) => !covers(s));
}

/** 발전 전략이 지속되는 무언가를 남기는가: 지식 진행, 공사, 또는 단계의 효과 중 남는 것 */
/** 마을 일의 대가 (§C4.1 공짜 금지): 무리(인원), 물자·장작·식량을 덜어 냄, 결속 감소, 수확·배급을 줄이는 모디파이어, 쿨다운 */
export function villageCosts(p: PolicyTemplate): boolean {
  if (p.crew && p.crew.min > 0) return true;
  if (p.leader) return true;
  // 마을 일손 일부를 장작으로 돌린다 (그만큼 거두는 양이 준다)
  if ((p.firewoodShare ?? 0) > 0) return true;
  if ((p.monthMods ?? []).some((m) => m.op === 'mul' && m.value < 1)) return true;
  const outs: Effect[] = [];
  for (const ph of PHASES) for (const st of (p.steps[ph] ?? []) as PolicyStep[]) if (st.kind === 'narrate') outs.push(...(st.effects ?? []));
  const flat = (es: Effect[]): Effect[] => es.flatMap((e) => (e.type === 'if' ? [e, ...flat(e.then), ...flat(e.else ?? [])] : [e]));
  return flat(outs).some(
    (e) =>
      (e.type === 'goods' && typeof e.delta === 'number' && e.delta < 0) ||
      (e.type === 'food' && typeof e.kg === 'number' && e.kg < 0) ||
      (e.type === 'firewood' && typeof e.kg === 'number' && e.kg < 0) ||
      (e.type === 'cohesion' && e.delta < 0),
  );
}

export function growthLasts(p: PolicyTemplate): boolean {
  if (p.builds || Object.keys(p.knowledgeProgress ?? {}).length > 0) return true;
  const outs: Effect[] = [];
  for (const ph of PHASES) {
    for (const st of (p.steps[ph] ?? []) as PolicyStep[]) {
      if (st.kind === 'narrate') outs.push(...(st.effects ?? []));
      else if (st.kind === 'activity') for (const o of Object.values(st.activity.outcomes)) outs.push(...o.effects);
      // 사건 창은 사건이 남길 것을 정한다 (이웃 만나기, 굴 찾기)
      else if (st.kind === 'eventWindow') return true;
    }
  }
  return lastingEffects(outs);
}

const LASTING = new Set(['facility', 'knowledge', 'clue', 'flag', 'place', 'shelter', 'schedule', 'counter', 'heal']);
function lastingEffects(es: readonly Effect[]): boolean {
  return es.some((e) => {
    if (LASTING.has(e.type)) return true;
    if (e.type === 'goods') return typeof e.delta === 'number' ? e.delta > 0 : e.delta[1] > 0;
    if (e.type === 'if') return lastingEffects(e.then) || lastingEffects(e.else ?? []);
    if (e.type === 'random') return e.outcomes.some((o) => lastingEffects(o.effects));
    return false;
  });
}

const COHESION_UNCAPPED = '결속을 올리는 선택지에 상한(upTo)도 쿨다운도 없다 — 매번 골라 결속을 끝없이 올릴 수 있다 (S1-e)';
/** 상한(upTo) 없이 결속을 올리는 효과가 있는가 (활동 판정의 등급 결과는 위험을 거친 보상이라 세지 않는다) */
export function raisesCohesionUncapped(es: readonly Effect[]): boolean {
  return es.some((e) => {
    if (e.type === 'cohesion') return e.delta > 0 && e.upTo === undefined;
    if (e.type === 'if') return raisesCohesionUncapped(e.then) || raisesCohesionUncapped(e.else ?? []);
    if (e.type === 'random') return e.outcomes.some((o) => raisesCohesionUncapped(o.effects));
    return false;
  });
}

/** 비용·위험이 보이는 효과가 있는가 (기회비용은 opportunity로 표시) */
export function hasCost(es: readonly Effect[]): boolean {
  return es.some((e) => {
    switch (e.type) {
      case 'food':
      case 'firewood':
        return typeof e.kg === 'number' ? e.kg < 0 : e.kg[0] < 0;
      case 'goods':
        return typeof e.delta === 'number' ? e.delta < 0 : e.delta[0] < 0;
      case 'cohesion':
        return e.delta < 0;
      // 연구 목표를 정하는 것은 다른 갈래를 미루는 기회비용이다 (4월 첫 갈래)
      case 'research':
        return true;
      case 'injure':
      case 'death':
      case 'random':
      case 'foodLoss':
      // 사람이 떠난다 (S2-d-3)
      case 'depart':
      // 족장을 세운다: 다른 후보를 세우지 않는 기회비용 (S2-d-4)
      case 'chief':
        return true;
      // 조언자 관계가 내려간다
      case 'bond':
        return (e.tally ?? 0) < 0 || (e.step ?? 0) < 0;
      case 'modifier':
        // 오르면 나쁜 스탯(부패, 짐승의 습격, 장작 소모)은 올리는 것이 비용이다
        if (BAD_WHEN_UP.has(e.mod.stat)) return e.mod.op === 'add' ? e.mod.value > 0 : e.mod.value > 1;
        return e.mod.op === 'add' ? e.mod.value < 0 : e.mod.value < 1;
      case 'flag':
        // 기회비용 깃발: 'opportunity.'로 시작하거나 다음 단계를 건너뛰게 하는 깃발
        return e.set && (e.id.startsWith('hunt_called_off') || e.id.startsWith('opportunity.'));
      case 'if':
        return hasCost(e.then) || hasCost(e.else ?? []);
      default:
        return false;
    }
  });
}
