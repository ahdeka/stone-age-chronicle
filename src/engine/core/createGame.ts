// 시작 프리셋 → 게임 상태. 이전 장의 결과(ChapterResult)로 시작하는 길은 M5에서 붙인다 (DESIGN.md §3.6).

import type { ChapterDefinition, GameState, Person, PlaceState } from '../types';
import { byId, monthDef } from './lookup';
import { seedToState, nextInt } from '../rng/rng';
import { SAVE_VERSION } from '../save/version';
import { freshWork, startTurn } from '../month/month';
import { addLot } from '../stores/food';
import { population } from '../people/people';
import { EMPTY_START } from '../display';
import { presetCellsDone, presetResearch } from '../tech/tech';
import { ensureNeighbors } from '../world/neighbors';
import { ensureGoals, refreshGoals } from '../goals/progress';
import { ensureBonds } from '../people/bonds';

export interface NewGameOptions {
  presetId?: string;
  seed: string;
  /** 플레이어가 정한 부족 이름. 없거나 비면 프리셋의 기본 이름 */
  tribeName?: string;
}

/** 부족 이름의 길이 한계 (글자). 화면 머리글과 상단 바에 들어가야 한다 */
export const TRIBE_NAME_MAX = 12;

export function cleanTribeName(name: string | undefined): string {
  return [...(name ?? '').replace(/\s+/g, ' ').trim()].slice(0, TRIBE_NAME_MAX).join('');
}

export function createGame(def: ChapterDefinition, opts: NewGameOptions): GameState {
  // 프리셋을 고르지 않으면 화면에 보이는 첫 프리셋 (숨은 프리셋은 테스트용)
  const preset = opts.presetId ? byId(def.presets, opts.presetId, 'preset') : (def.presets.find((p) => !p.hidden) ?? def.presets[0]);
  if (!preset) throw new Error(`chapter ${def.id} has no presets`);
  const rng = seedToState(opts.seed);
  // 개발용 프리셋은 이미 지난 달 수만큼 달 번호를 앞당겨 시작한다 (2년차 봄 시작 등)
  const elapsed = preset.elapsedMonths ?? 0;

  const people: Record<string, Person> = {};
  for (const pp of preset.people) {
    // 태어난 달: 시작 달(elapsed + 1) 기준으로 나이만큼 거슬러 가고, 생일은 시드로 흩는다
    const birthMonth = elapsed + 1 - pp.age * 12 - nextInt(rng, 0, 11);
    people[pp.id] = {
      id: pp.id,
      ...(pp.named !== undefined ? { named: pp.named } : {}),
      sex: pp.sex,
      birthMonth,
      alive: true,
      parents: pp.parents ?? [],
      traits: pp.traits ?? [],
      skills: pp.skills ?? {},
      ...(pp.advisor ? { advisor: pp.advisor } : {}),
      ...(pp.isChief ? { isChief: true } : {}),
      // 낫는 때는 절대 순 번호: 시작 달 첫 순(elapsed × 3)에서 phases 뒤 (개발용 프리셋은 달을 앞당겨 시작한다)
      ailments: pp.ailing ? [{ kind: pp.ailing.kind, severity: pp.ailing.severity ?? 2, healsAt: elapsed * 3 + pp.ailing.phases }] : [],
      hungerDays: 0,
    };
  }

  const places: Record<string, PlaceState> = {};
  for (const p of def.places) {
    const stock: Record<string, number> = {};
    for (const [y, max] of Object.entries(p.stockMax)) if (max !== undefined) stock[y] = max;
    places[p.id] = { discovered: preset.discovered.includes(p.id), stock, facts: [] };
  }

  const food: GameState['stores']['food'] = [];
  for (const f of preset.food) addLot(food, f.kind, f.kg);

  const state: GameState = {
    saveVersion: SAVE_VERSION,
    chapterId: def.id,
    presetId: preset.id,
    seed: opts.seed,
    rng,
    tribeName: cleanTribeName(opts.tribeName),
    month: elapsed,
    turn: 0,
    startMonthIndex: preset.startMonthIndex,
    step: 'policy',
    campPlace: preset.campPlace,
    shelter: { kind: preset.shelter, place: preset.campPlace, units: preset.shelterUnits },
    people,
    chiefLine: 1,
    chiefSeat: { seatedSince: 1, omens: [] },
    stores: { food, firewood: preset.firewood, goods: { ...preset.goods } },
    cohesion: preset.cohesion,
    hungerStage: 0,
    places,
    animals: structuredClone(preset.animals),
    knowledge: { has: [...preset.knowledge], progress: {} },
    facilities: { ...(preset.facilities ?? {}) },
    projects: {},
    tech: {},
    research: { carry: 0 },
    arcs: {},
    bonds: {},
    neighbors: {},
    neighborVisit: { overflow: false },
    goals: {},
    clues: [],
    caches: [],
    scheduled: [],
    modifiers: [],
    flags: {},
    counters: {},
    cooldowns: {},
    usedOnce: [],
    narrativeRecent: {},
    work: freshWork(['', '', ''], EMPTY_START),
    history: [],
    chronicle: [],
    seq: 0,
    commands: { complete: true, list: [] },
  };
  ensureNeighbors(def, state);
  for (const [id, n] of Object.entries(preset.neighbors ?? {})) Object.assign(state.neighbors[id]!, n);
  ensureGoals(def, state);
  if (preset.techDone?.length) presetCellsDone(def, state, preset.techDone);
  if (preset.research) presetResearch(def, state, preset.research);
  // 프리셋 상태로 이미 맞은 점 (개발용 프리셋)
  refreshGoals(def, state);
  // 줄기 개발용 프리셋 (S2-d-3): 관계 · 줄기 · 턴 셈 · 깃발
  if (preset.bonds) {
    ensureBonds(def, state);
    for (const [seat, b] of Object.entries(preset.bonds)) if (state.bonds[seat]) Object.assign(state.bonds[seat]!, structuredClone(b));
  }
  for (const [id, a] of Object.entries(preset.arcs ?? {})) state.arcs[id] = structuredClone(a);
  Object.assign(state.counters, preset.counters ?? {});
  for (const id of preset.flags ?? []) state.flags[id] = elapsed;
  // 족장 계승 개발용 프리셋: 족장이 시작 직전 달에 죽었다 (vacateChief와 같은 모양, 결과 줄 · 알림은 없음)
  if (preset.chiefVacant) {
    const chief = Object.values(state.people).find((p) => p.isChief);
    if (chief) {
      chief.alive = false;
      chief.diedMonth = elapsed;
      chief.chiefUntil = elapsed;
      delete chief.isChief;
      state.chiefSeat = { seatedSince: 1, omens: [], vacant: { month: elapsed, prev: chief.id } };
    }
  }
  startTurn(def, state);
  // 연대기의 첫 문장 (기록자 시점)
  state.chronicle.push({ month: state.month, monthId: monthDef(def, state).id, key: preset.presentation.chronicleOpening, params: { pop: population(state) } });
  return state;
}
