// 저장/불러오기. 엔진은 문자열만 다룬다 — localStorage와 파일은 UI 계층의 일이다.

import type { ChapterDefinition, GameState } from '../types';
import { SAVE_VERSION } from './version';
import { turnEndStats } from '../month/month';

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
};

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
