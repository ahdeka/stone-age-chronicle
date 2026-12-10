// 저장/불러오기. 엔진은 문자열만 다룬다 — localStorage와 파일은 UI 계층의 일이다.

import type { ChapterDefinition, GameState } from '../types';
import { SAVE_VERSION } from './version';
import { turnEndStats } from '../month/month';
import { personLabel } from '../people/names';
import { refreshGoals } from '../goals/progress';

export const SAVE_FORMAT = 'stone-age-chronicle-save';
/** 재설계 이후의 세이브 구분자. 이전 설계(카드 방식)의 세이브를 확실히 거부하기 위해 둔다 */
export const SAVE_GENERATION = 'monthly';

export interface SaveFile {
  format: typeof SAVE_FORMAT;
  generation: typeof SAVE_GENERATION;
  saveVersion: number;
  chapterId: string;
  /** UI가 넣는 저장 시각 (엔진은 시계를 읽지 않는다) */
  savedAt: string | null;
  state: GameState;
}

/** n → n+1 변환. 예: migrations[1] = v1 상태를 v2로 바꾸는 함수. def는 장 정의(있으면): 칸의 일의 양처럼 데이터가 필요한 변환이 쓴다.
 *  변환할 수 없으면 오류 키(문자열)를 돌려준다 */
type Migration = (state: Record<string, unknown>, def?: ChapterDefinition) => Record<string, unknown> | string;

type Rec = Record<string, unknown>;
const OLD_CELL = 'cell_';
const NEW_CELL = 'research_';
export const migrations: Record<number, Migration> = {
  /** v1 → v2: 새 필드를 기본값으로 채운다. 월초 보고와 조언은 다음 달부터 생긴다 */
  1: (st) => {
    const shelter = (st['shelter'] ?? {}) as Record<string, unknown>;
    const work = (st['work'] ?? {}) as Record<string, unknown>;
    const fixReport = (r: Record<string, unknown>) => ({ rows: [], alerts: [], from: { food: 0, firewood: 0 }, ...r });
    const reports = Array.isArray(work['reports']) ? (work['reports'] as Record<string, unknown>[]).map(fixReport) : [];
    const history = Array.isArray(st['history'])
      ? (st['history'] as Record<string, unknown>[]).map((h) => ({
          ...h,
          reports: Array.isArray(h['reports']) ? (h['reports'] as Record<string, unknown>[]).map(fixReport) : [],
        }))
      : [];
    return {
      ...st,
      shelter: { units: 1, ...shelter },
      work: { advice: [], maxHunger: 0, ...work, reports },
      history,
    };
  },
  /** v2 → v3: 부족 이름. 이전 세이브는 빈 문자열(= 프리셋의 기본 이름)로 둔다 */
  2: (st) => ({ tribeName: '', ...st }),
  /** v3 → v4: 전략 두 칸. 고른 방침 하나는 주 전략(식량 칸)으로 옮긴다. 칸은 방침 정의에서 다시 읽으므로 정확하지 않아도 된다.
   *  1장의 장작 덧집은 깃발(wood_shed)이었다 → 시설로 */
  3: (st) => {
    const work = (st['work'] ?? {}) as Record<string, unknown>;
    const { chosen, place, ...rest } = work;
    const plan = chosen ? [{ slot: 'food', bound: chosen, ...(place ? { place } : {}), haul: Array.isArray(work['haul']) ? work['haul'] : [] }] : [];
    const flags = (st['flags'] ?? {}) as Record<string, unknown>;
    const history = Array.isArray(st['history'])
      ? (st['history'] as Record<string, unknown>[]).map(({ policyId, ...h }) => ({ ...h, policyIds: policyId ? [policyId] : [] }))
      : [];
    return {
      ...st,
      facilities: flags['wood_shed'] !== undefined ? { wood_shed: 1 } : {},
      projects: {},
      history,
      work: { ...rest, plan, planIndex: 0, savings: [], haul: chosen ? [] : (work['haul'] ?? []) },
    };
  },
  /** v4 → v5: 월초 지표를 더 남긴다. 이전 세이브는 모르는 값을 지금 값으로 채운다(그 달의 증감은 0으로 보인다) */
  4: (st) => {
    const work = (st['work'] ?? {}) as Record<string, unknown>;
    const start = (work['start'] ?? {}) as Record<string, unknown>;
    const people = Object.values((st['people'] ?? {}) as Record<string, { alive?: boolean; ailments?: unknown[] }>).filter((p) => p.alive);
    const ailing = people.filter((p) => (p.ailments ?? []).length > 0).length;
    return {
      ...st,
      work: {
        ...work,
        start: {
          food: 0,
          firewood: 0,
          population: people.length,
          foodDays: 0,
          cohesion: typeof st['cohesion'] === 'number' ? st['cohesion'] : 0,
          workers: 0,
          sick: ailing,
          injured: 0,
          ...start,
        },
      },
    };
  },
  /** v5 → v6: 턴. v5 세이브는 모두 1년차(달 턴)라 턴 번호 = 달. 칸·줄기 상태는 비워 둔다(칸은 장 정의에서 계산한다).
   *  짓다 만 공사(projects)는 그대로 둔다 — 칸 진척으로 바꾸는 것은 발전 나무(R1-b)가 맡는다 */
  5: (st) => {
    const month = typeof st['month'] === 'number' ? st['month'] : 1;
    const work = (st['work'] ?? {}) as Record<string, unknown>;
    const history = Array.isArray(st['history'])
      ? (st['history'] as Record<string, unknown>[]).map((h) => ({ turn: h['month'], kind: 'month', firstMonth: h['month'], ...h }))
      : [];
    return {
      tech: {},
      arcs: {},
      ...st,
      turn: month,
      history,
      work: { turn: { kind: 'month', months: 1, stage: 0, firstMonth: month }, ...work },
    };
  },
  /** v6 → v7: 쿨다운이 달에서 턴 단위로. 1년차(턴 = 달)는 그대로, 계절 턴 세이브는 남은 달을 철로 올려 센다.
   *  칸 상태는 다음 턴 첫머리에 장 정의에서 만든다 (예전 지식의 진척을 흡수) */
  6: (st) => {
    const work = (st['work'] ?? {}) as Record<string, unknown>;
    const turnInfo = (work['turn'] ?? {}) as Record<string, unknown>;
    if (turnInfo['kind'] !== 'season') return st;
    const month = typeof st['month'] === 'number' ? st['month'] : 1;
    const turn = typeof st['turn'] === 'number' ? st['turn'] : month;
    const cooldowns: Record<string, number> = {};
    for (const [id, until] of Object.entries((st['cooldowns'] ?? {}) as Record<string, number>)) {
      const left = until - month;
      if (left > 0) cooldowns[id] = turn + Math.ceil(left / 3);
    }
    return { ...st, cooldowns };
  },
  /** v7 → v8 (S1, DESIGN.md §C13): 연구. 칸 진척 철 → 일(× 칸의 일의 양 ÷ 철 = 칸 인원), lastProgress 없앰.
   *  연구 목표 = 진행 중이던 턴의 칸 전략, 없으면 마지막으로 부족이 일한 켜지지 않은 칸(예전 "이어 가던 칸").
   *  계획의 칸 전략(cell_<칸>, 발전 칸) → 연구 항목(research_<칸>), 그 밖의 발전 칸 → 마을 일 칸. 진행 중 턴의 칸 일은 연구 일로 셈.
   *  전략을 고르던 중이면 칸 전략 후보를 빼고 "아무것도 하지 않음" 후보를 더한다. 기록의 전략 id도 바꾼다 */
  7: (st, def) => {
    const tech = { ...((st['tech'] ?? {}) as Record<string, Rec>) };
    const hasProgress = Object.values(tech).some((c) => typeof c['progress'] === 'number' && (c['progress'] as number) > 0);
    if (hasProgress && !def) return 'error.save.needsChapter';
    for (const [id, c] of Object.entries(tech)) {
      const cell = def?.tech.cells.find((x) => x.id === id);
      const f = cell ? (cell.work ?? cell.crew.adults * cell.seasons) / cell.seasons : 1;
      const { lastProgress: _lp, ...rest } = c;
      tech[id] = {
        ...rest,
        progress: ((c['progress'] as number) ?? 0) * f,
        gifted: ((c['gifted'] as number) ?? 0) * f,
        log: ((c['log'] ?? []) as Rec[]).map((l) => ({ ...l, amount: ((l['amount'] as number) ?? 0) * f })),
      };
    }
    const work = (st['work'] ?? {}) as Rec;
    const plan = ((work['plan'] ?? []) as Rec[]).map((e) => {
      const bound = (e['bound'] ?? {}) as Rec;
      const pid = String(bound['policyId'] ?? '');
      if (pid.startsWith(OLD_CELL)) {
        const cell = pid.slice(OLD_CELL.length);
        return { ...e, slot: 'research', bound: { ...bound, policyId: `${NEW_CELL}${cell}`, uid: `research:${cell}` } };
      }
      return e['slot'] === 'growth' ? { ...e, slot: 'village' } : e;
    });
    // 연구 목표: 진행 중 턴의 칸 → 마지막으로 일한 켜지지 않은 칸
    let target: string | undefined;
    const planCell = plan.find((e) => e['slot'] === 'research');
    if (planCell) target = String(((planCell['bound'] as Rec)['policyId'] as string).slice(NEW_CELL.length));
    if (!target) {
      let at = -Infinity;
      for (const [id, c] of Object.entries(tech)) {
        if (c['status'] !== 'open' && c['status'] !== 'active') continue;
        for (const l of (c['log'] ?? []) as Rec[]) {
          if ((l['kind'] === 'work' || l['kind'] === 'winter') && (l['month'] as number) > at) {
            at = l['month'] as number;
            target = id;
          }
        }
      }
    }
    if (target && tech[target]?.['status'] === 'done') target = undefined;
    let candidates = ((work['candidates'] ?? []) as Rec[]).filter((c) => !String(c['policyId'] ?? '').startsWith(OLD_CELL));
    const idle = def?.content.policies.find((p) => p.idle);
    if (st['step'] === 'policy' && idle && !candidates.some((c) => c['policyId'] === idle.id)) {
      candidates = [...candidates, { uid: 'p-v8-idle', policyId: idle.id, crew: [], hint: 'sure', score: 0 }];
    }
    const history = Array.isArray(st['history'])
      ? (st['history'] as Rec[]).map((h) => ({
          ...h,
          policyIds: ((h['policyIds'] ?? []) as string[]).map((id) => (id.startsWith(OLD_CELL) ? `${NEW_CELL}${id.slice(OLD_CELL.length)}` : id)),
        }))
      : [];
    const cooldowns = Object.fromEntries(Object.entries((st['cooldowns'] ?? {}) as Record<string, number>).filter(([id]) => !id.startsWith(OLD_CELL)));
    return {
      ...st,
      tech,
      research: { ...(target ? { target } : {}), carry: 0 },
      history,
      cooldowns,
      work: { ...work, plan, candidates },
    };
  },
  /** v8 → v9: 명령 기록을 빈 채로 둔다(complete false: 이 판은 기록으로 다시 만들 수 없다).
   *  턴 기록의 결속 · 굶은 날은 모른다 — 정산 화면에서 저장한 판이면 마지막 턴만 지금 값으로 채운다 */
  8: (st) => {
    const history = Array.isArray(st['history']) ? [...(st['history'] as Rec[])] : [];
    const last = history[history.length - 1];
    if (last && (st['step'] === 'settlement' || st['step'] === 'ended')) {
      history[history.length - 1] = { ...turnEndStats(st as unknown as GameState), ...last };
    }
    return { ...st, history, commands: { complete: false, list: [] } };
  },
  /** v9 → v10 (S2-a, 2026-12-02 이름 체계): 이름은 핵심 인물 10명만.
   *  사람 · 사건 · 깃발 · 자리 id를 새 이름으로, 저장된 줄의 사람 이름(person.<옛 id>)을 새 이름 또는 설명으로,
   *  어른 자리를 옛 서리(seori)에서 케른(kern, 옛 neuti)으로, 나이를 설정표에 맞춘다. 관계 · 이웃 · 과제 점은 빈 채로 둔다 */
  9: (st, def) => migrateNames(st, def),
  /** v10 → v11 (S2-b): 이웃 상태와 세 과제의 점. 1년차 갈대호수 깃발을 이웃 상태로 옮긴다 (옛 깃발은 여기서만 읽는다) */
  10: (st, def) => migrateNeighbors(st, def),
  11: (st, def) => migrateBonds(st, def),
  12: (st) => migrateBondTurn(st),
  13: (st) => migrateArcs(st),
  14: (st) => migrateOmens(st),
  /** v15 → v16 (S2-d-3): 떠난 사람(Person.departed). v15까지 떠난 사람이 없었으므로 모양은 그대로다 (필드는 있을 때만) */
  15: (st) => st,
  16: (st) => migrateChiefSeat(st),
  /** v17 → v18 (S2-e-0): 사건 줄의 변수(Line.ev)는 새 줄에만 붙는다. 옛 줄은 값 없이 그대로 (화면은 같은 턴 기억 → 없으면 빈 글) */
  17: (st) => st,
  // v18 → v19 (S2-e-1): 이웃 방문(neighborVisit), 만난 이웃의 마지막으로 오간 턴 = 지금 턴, 쓰지 않던 깃발 지움
  18: (st) => migrateNeighborVisit(st),
};

// ── v18 → v19 이웃 방문 (S2-e-1) ──

/** 넘침은 꺼진 채로 시작. 만난 이웃은 불러온 턴부터 센다(옛 판에서 곧바로 재회가 쏟아지지 않게, s2-e.md §2.2) */
function migrateNeighborVisit(st: Rec): Rec {
  st['neighborVisit'] = { overflow: false };
  const turn = st['turn'] as number;
  for (const n of Object.values((st['neighbors'] ?? {}) as Record<string, Rec>)) if (n['met']) n['contact'] = turn;
  const flags = st['flags'] as Rec | undefined;
  if (flags) delete flags['opportunity.fireside_skipped'];
  return st;
}

// ── v16 → v17 족장의 자리 (S2-d-4) ──

/** 족장의 자리(chiefSeat): 처음 족장이 1달부터 앉아 있었다, 알림 없음. v16까지는 족장이 죽어도 계승이 없었다 —
 *  산 족장이 없고 죽은 족장(isChief)이 있으면 그 사람을 옛 족장으로 돌리고 자리를 비운다 (다음 턴 시작에 계승 사건) */
function migrateChiefSeat(st: Rec): Rec {
  const people = { ...((st['people'] ?? {}) as Record<string, Rec>) };
  const seat: Rec = { seatedSince: 1, omens: [] };
  const all = Object.values(people);
  const livingChief = all.some((p) => p['isChief'] === true && p['alive'] === true);
  if (!livingChief) {
    const dead = all.filter((p) => p['isChief'] === true && p['alive'] === false).sort((a, b) => Number(b['diedMonth'] ?? 0) - Number(a['diedMonth'] ?? 0))[0];
    if (dead) {
      const id = String(dead['id']);
      const { isChief: _gone, ...rest } = dead;
      people[id] = { ...rest, chiefUntil: Number(dead['diedMonth'] ?? 0) };
      seat['vacant'] = { month: Number(dead['diedMonth'] ?? 0), prev: id };
    }
  }
  return { ...st, people, chiefSeat: seat };
}

// ── v14 → v15 미리 알림 (S2-d-2) ──

/** 자리마다 알림 없음(omens: []). 경고 셈은 그대로 둔다 (S2-d-2에서 세는 법이 바뀌었지만 지난 창의 무시 여부는 되살릴 수 없다) */
function migrateOmens(st: Rec): Rec {
  const bonds = { ...((st['bonds'] ?? {}) as Record<string, Rec>) };
  for (const [k, b] of Object.entries(bonds)) bonds[k] = { omens: [], ...b };
  return { ...st, bonds };
}

// ── v13 → v14 줄기 (S2-d-1) ──

/** v13까지 arcs는 늘 비어 있었다 (R1 자리만 있었고 채운 곳이 없다). 혹시 있는 항목은 새 모양으로 채운다 */
function migrateArcs(st: Rec): Rec {
  const arcs = { ...((st['arcs'] ?? {}) as Record<string, Rec>) };
  for (const [k, a] of Object.entries(arcs)) {
    const since = Number(a['since'] ?? 0);
    const history = Array.isArray(a['history']) ? (a['history'] as Rec[]).map((h) => ({ turn: Number(h['month'] ?? 0), ...h })) : [];
    arcs[k] = { opened: since, pushed: 0, ...a, history };
  }
  return { ...st, arcs };
}

// ── v12 → v13 관계 셈 나누기 (S2-c2) ──

/** turnTally · pushTaken = 0. 창 셈은 부호만 남긴다: v12의 1년차 창 셈은 항목 합이었고 달마다의 부호로 되살릴 수 없어서
 *  (한 판정에 한 단계라 방향만 남기면 판정 결과는 같다. 크기는 오르는 사람 상한의 순서에만 쓰인다) */
function migrateBondTurn(st: Rec): Rec {
  const bonds = { ...((st['bonds'] ?? {}) as Record<string, Rec>) };
  for (const [k, b] of Object.entries(bonds)) bonds[k] = { ...b, tally: Math.sign(Number(b['tally'] ?? 0)), turnTally: 0, pushTaken: 0 };
  return { ...st, bonds };
}

// ── v11 → v12 조언자 관계 ──

/** 자리마다 관계를 채운다: 살아 있는 사람이 앉은 자리는 보통, 빈 자리는 없음.
 *  seatedSince = 1(게임 시작 달): v12 전에는 자리 잇기가 없었으므로 자리에 앉은 사람은 모두 처음 넷이고, 처음 넷은 게임 시작부터 앉아 있었다
 *  (숨은 프리셋 year1_feb · year2_spring도 이야기상 1년차 3월부터 앉아 있던 사람들). 단계는 보통, 셈 0 (v11까지 관계 판정이 없었다) */
function migrateBonds(st: Rec, def?: ChapterDefinition): Rec {
  const bonds = { ...((st['bonds'] ?? {}) as Record<string, Rec>) };
  const people = (st['people'] ?? {}) as Record<string, { alive?: boolean; advisor?: { seat: string } }>;
  const seats = def ? def.seats.map((s) => s.id) : [...new Set(Object.values(people).flatMap((p) => (p.advisor ? [p.advisor.seat] : [])))];
  const turn = typeof st['turn'] === 'number' ? st['turn'] : 0;
  for (const seat of seats) {
    const seated = Object.values(people).some((p) => p.alive && p.advisor?.seat === seat);
    if (!seated) {
      delete bonds[seat];
      continue;
    }
    bonds[seat] = { level: 'normal', since: turn, stayed: 0, warnings: 0, seatedSince: 1, tally: 0, ...(bonds[seat] ?? {}) };
  }
  return { ...st, bonds };
}

// ── v10 → v11 이웃 상태 · 과제 점 ──

/** 갈대호수의 옛 기록: reed_lake_met → met, 계수 reed_lake_relation → favor, turned_away_reed_lake(겨울 손님을 내쫓음) → grudge +1,
 *  reed_lake_grudge(겨울 손님의 물고기를 빼앗음) → grudge +2. 옛 깃발 · 계수는 지운다. winter_fed_full(옛 목표 측정)도 지운다 */
export const V11_OLD_REED_LAKE = { met: 'reed_lake_met', relation: 'reed_lake_relation', turnedAway: 'turned_away_reed_lake', grudge: 'reed_lake_grudge' } as const;

function migrateNeighbors(st: Rec, def?: ChapterDefinition): Rec {
  const flags = { ...((st['flags'] ?? {}) as Record<string, number>) };
  const counters = { ...((st['counters'] ?? {}) as Record<string, number>) };
  const neighbors = { ...((st['neighbors'] ?? {}) as Record<string, Rec>) };
  const fresh = () => ({ met: false, stage: 'none', standing: 'none', grudge: 0, favor: 0 });
  for (const n of def?.neighbors ?? []) neighbors[n.id] ??= fresh();
  const o = V11_OLD_REED_LAKE;
  const had = o.met in flags || o.relation in counters || o.turnedAway in flags || o.grudge in flags;
  if (had || def === undefined) {
    const reed = (neighbors['reed_lake'] ??= fresh()) as { met: boolean; favor: number; grudge: number };
    if (o.met in flags) reed.met = true;
    reed.favor += counters[o.relation] ?? 0;
    if (o.turnedAway in flags) reed.grudge += 1;
    if (o.grudge in flags) reed.grudge += 2;
  }
  delete flags[o.met];
  delete flags[o.turnedAway];
  delete flags[o.grudge];
  delete flags['winter_fed_full'];
  delete counters[o.relation];
  const goals = { ...((st['goals'] ?? {}) as Record<string, Rec>) };
  for (const g of def?.goals ?? []) goals[g.id] ??= { points: 0, at: [], reached: [false, false, false] };
  const out: Rec = { ...st, flags, counters, neighbors, goals };
  // 지금 상태로 이미 맞은 점 (예: 1년차에 갈대호수를 만난 판의 확장 ①). 지나간 겨울처럼 지금 상태로 알 수 없는 점은 다음 정산부터
  if (def) refreshGoals(def, out as unknown as GameState);
  return out;
}

// ── v9 → v10 이름 체계 ──

/** 옛 id → 새 id (사람, 자리, 이름이 든 사건 · 깃발 id). 값과 키, 점으로 이은 문자열 키의 마디에 모두 쓴다 */
export const V10_IDS: Record<string, string> = {
  maru: 'naru', bawi: 'rokan', noeul: 'asha', ikki: 'mora', neuti: 'kern', galdae: 'tir', nari: 'ruma', ssari: 'jeka', iseul: 'eru', doljjeogwi: 'bar',
  healer: 'seed',
  ikki_proposal: 'mora_proposal', seori_summer_story: 'kern_summer_story', ikki_idea_sled: 'mora_idea_sled', ikki_idea_harpoon: 'mora_idea_harpoon',
};
/** 문자열 키의 마디로만 바뀌는 것: 어른 자리의 말(advice.seori.* → advice.kern.*). 사람 id seori는 그대로(이름 없는 노인) */
const V10_KEY_SEGMENTS: Record<string, string> = { ...V10_IDS, seori: 'kern' };
/** 핵심 인물의 차례 */
const V10_NAMED: Record<string, number> = { naru: 1, rokan: 2, asha: 3, mora: 4, kern: 5, tir: 6, ruma: 7, jeka: 8, eru: 9, bar: 10 };
/** 설정표에 맞춘 나이 (옛 나이와의 차이, 해): 아샤 22 → 35, 모라 20 → 45, 티르 17 → 22, 제카 10 → 9 */
const V10_AGE_SHIFT: Record<string, number> = { asha: 13, mora: 25, tir: 5, jeka: -1 };

function renameString(s: string): string {
  if (s.includes('.')) {
    if (s.startsWith('person.')) return s; // 사람 이름표는 사람을 고친 뒤 따로 바꾼다
    return s
      .split('.')
      .map((seg) => V10_KEY_SEGMENTS[seg] ?? seg)
      .join('.');
  }
  return V10_IDS[s] ?? s;
}

function renameDeep(v: unknown): unknown {
  if (typeof v === 'string') return renameString(v);
  if (Array.isArray(v)) return v.map(renameDeep);
  if (v && typeof v === 'object') {
    const out: Rec = {};
    for (const [k, x] of Object.entries(v as Rec)) out[renameString(k)] = renameDeep(x);
    return out;
  }
  return v;
}

/** 저장된 줄의 { key: 'person.<옛 id>' }를 지금 부르는 말로 (핵심 인물은 이름, 나머지는 설명) */
function relabelPeople(v: unknown, label: (id: string) => unknown): unknown {
  if (Array.isArray(v)) return v.map((x) => relabelPeople(x, label));
  if (v && typeof v === 'object') {
    const r = v as Rec;
    if (typeof r['key'] === 'string' && r['key'].startsWith('person.') && Object.keys(r).length === 1) {
      const old = r['key'].slice('person.'.length);
      return label(V10_IDS[old] ?? old) ?? v;
    }
    const out: Rec = {};
    for (const [k, x] of Object.entries(r)) out[k] = relabelPeople(x, label);
    return out;
  }
  return v;
}

function migrateNames(st0: Rec, def?: ChapterDefinition): Rec {
  // 옛 id로 있던 사람만 나이를 옮긴다 (이미 새 id인 상태를 다시 옮기지 않게)
  const oldPeople = (st0['people'] ?? {}) as Rec;
  const renamed = new Set(Object.entries(V10_IDS).filter(([old]) => old in oldPeople).map(([, id]) => id));
  const st = renameDeep(st0) as Rec;
  const people = (st['people'] ?? {}) as Record<string, Rec>;
  for (const [id, p] of Object.entries(people)) {
    delete p['name'];
    if (V10_NAMED[id] !== undefined) p['named'] = V10_NAMED[id];
    const shift = V10_AGE_SHIFT[id];
    if (shift !== undefined && renamed.has(id) && typeof p['birthMonth'] === 'number') p['birthMonth'] = p['birthMonth'] - shift * 12;
  }
  // 어른 자리: 옛 서리 → 케른 (이야기꾼 솜씨와 함께)
  const seori = people['seori'];
  const kern = people['kern'];
  if (seori && kern && seori['advisor']) {
    kern['advisor'] = seori['advisor'];
    kern['skills'] = seori['skills'];
    kern['traits'] = [...new Set([...((kern['traits'] as string[]) ?? []), 'storyteller'])];
    delete seori['advisor'];
    seori['skills'] = { lore: 1 };
    seori['traits'] = ((seori['traits'] as string[]) ?? []).filter((t) => t !== 'storyteller');
  }
  const state = { ...st, bonds: {}, neighbors: {}, goals: {} } as unknown as GameState;
  const label = (id: string) => {
    const p = state.people[id];
    if (!p) return undefined;
    if (def) return personLabel(def, state, p);
    return p.named !== undefined ? { key: p.isChief ? 'desc.chief' : `person.${id}` } : { key: 'desc.adult' };
  };
  const { people: _p, ...rest } = state as unknown as Rec;
  return { ...(relabelPeople(rest, label) as Rec), people: state.people };
}

export function serialize(state: GameState, savedAt: string | null = null): string {
  const file: SaveFile = {
    format: SAVE_FORMAT,
    generation: SAVE_GENERATION,
    saveVersion: state.saveVersion,
    chapterId: state.chapterId,
    savedAt,
    state,
  };
  return JSON.stringify(file);
}

export type LoadResult = { ok: true; state: GameState; savedAt: string | null } | { ok: false; error: string };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** 세이브 문자열을 읽는다. 장 정의(또는 장 id로 장 정의를 찾는 함수)를 주면 데이터가 필요한 변환(v7 → v8 칸 진척 단위)을 할 수 있다 */
export function deserialize(json: string, chapter?: ChapterDefinition | ((chapterId: string) => ChapterDefinition | undefined)): LoadResult {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: 'error.save.notJson' };
  }
  if (!isRecord(raw) || raw.format !== SAVE_FORMAT) return { ok: false, error: 'error.save.format' };
  if (raw.generation !== SAVE_GENERATION) return { ok: false, error: 'error.save.oldDesign' };
  if (typeof raw.saveVersion !== 'number' || !isRecord(raw.state)) return { ok: false, error: 'error.save.format' };
  if (raw.saveVersion > SAVE_VERSION) return { ok: false, error: 'error.save.newer' };

  let state = raw.state;
  const def = typeof chapter === 'function' ? chapter(String(raw.chapterId ?? state['chapterId'] ?? '')) : chapter;
  for (let v = raw.saveVersion; v < SAVE_VERSION; v++) {
    const m = migrations[v];
    if (!m) return { ok: false, error: 'error.save.noMigration' };
    const next = m(state, def);
    if (typeof next === 'string') return { ok: false, error: next };
    state = next;
    state.saveVersion = v + 1;
  }

  // 최소 구조 확인 — 깨진 파일이 엔진 깊숙이 들어가지 않게
  const required = ['chapterId', 'seed', 'rng', 'month', 'step', 'people', 'stores', 'work', 'places', 'animals'];
  for (const k of required) if (!(k in state)) return { ok: false, error: 'error.save.corrupt' };
  if (!Array.isArray(state.rng) || state.rng.length !== 4) return { ok: false, error: 'error.save.corrupt' };

  return { ok: true, state: state as unknown as GameState, savedAt: typeof raw.savedAt === 'string' ? raw.savedAt : null };
}
