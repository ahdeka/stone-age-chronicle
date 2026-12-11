// 밸런스 시뮬레이터 (DESIGN.md §10.8). 헤드리스로 자동 플레이하고 지표를 모은다.
// ③a(2026-11-25): 겨울 구간은 달력 기준(11~2월, §10.7), sure는 "거의 확실하다" 중 기대 식량이 가장 큰 전략,
// 결속 경로별 집계(work.cohesionBy), 겨울 전(봄~가을) 사망과 월초 식량 며칠치.
// R1-c(2026-11-26): 턴 단위로 돈다(1년차 달 12턴 + 2년차부터 철). 해별 지표: 사망, 배급 감축·굶주림 순 비율,
// 해 끝 켜진 칸 수와 결속, 신석기. 목표치는 R5에서 정한다(DESIGN.md §B7).
// S1-a(2026-11-30): 연구 목표와 마을 일 (§C3 · §C4). sure: 연구 목표가 비면 지금 일할 수 있는 칸 중 남은 일이 가장 적은 칸,
// 마을 일은 "거의 확실하다"인 겨울 준비 → 아무것도 하지 않음. random: 목표가 비거나 쉬면 열린 칸과 "쉰다" 중 무작위, 마을 일 무작위.
// 첫 턴(1년차 3월)에는 목표를 정하지 않는다 (4월 첫 갈래 사건이 정한다, §C2.2).
// S1-b(2026-11-30): sure의 마을 일 규칙(sureVillage, 위에서부터 처음 맞는 것): 가을 + 장작 < 다음 겨울 필요량(쌓을 수 있는 만큼) → 장작 쌓기 /
// 식량 15일치 미만 → 배급 줄이기 / 아프거나 다친 사람(돌보기 후보가 있음) → 돌보기 / (1년차) 거의 확실한 겨울 준비 /
// 겨울 앞 철(봄·여름·가을) + 식량 30일치 이상 → 연구에 박차 / 그 밖 아무것도 하지 않음. 철별 마을 일 선택률, 해·철별 철 끝 식량과 경제 표.

import {
  applyCommand,
  availableOptions,
  calendarDate,
  candidatesBySlot,
  canStartCell,
  cellAvailable,
  cellWork,
  findCell,
  findPolicy,
  firstChoice,
  planWith,
  createGame,
  dailyFoodTotal,
  findEvent,
  firewoodPerDay,
  stat,
  totalKg,
  workingAdults,
  foodDays,
  monthDef,
  optionStatuses,
  nextInt,
  playMonth,
  population,
  present,
  departedPeople,
  countBand,
  ailingCount,
  seedToState,
  type BoundPolicy,
  type ChapterDefinition,
  type GameState,
  type Id,
  type RngState,
  type Strategy,
} from '../../src/engine';

export type StrategyName = 'random' | 'first' | 'sure';

/** 첫 겨울 구간의 달 (달력 숫자): 1년차 11월(낙엽달) ~ 2월(얼음달). DESIGN.md §10.7 */
export const WINTER_MONTHS = [11, 12, 1, 2];
/** 겨울 몇 번째까지 따로 잰다 */
const WINTER_COUNT = 3;
/** sure 전략이 식량 전략의 기대 식량을 재는 표본 수 (상태를 복사해 다른 난수로 한 달을 돌려 본다) */
const PROBE_SAMPLES = 2;

/** sure 마을 일 규칙의 기준 (S1-b) */
export const SURE_VILLAGE = {
  /** 이 아래면 배급 줄이기 (식량 며칠치) */
  rationBelowDays: 15,
  /** 겨울 앞 철에 이 이상이면 연구에 박차 (식량 며칠치) */
  boostFromDays: 30,
  /** 마을 일 id: 계절 턴 / 1년차 달 턴 */
  firewood: { season: 'village_firewood', month: 'firewood_stockpile' },
  care: { season: 'village_care', month: 'nurse_sick' },
  ration: 'village_ration',
  boost: 'village_boost',
  /** 갈대호수와 교역 (S2-e-2 §2.7): 겨울이 아니고 식량 rationBelowDays일치 이상이면 돌보기 다음 · 박차 앞. 동맹이 되면 그만 (확장 ③을 위한 교역 — 연구 박차를 계속 밀어내지 않게, 가정) */
  trade: 'reed_lake_barter',
} as const;

/** 다음 겨울(겨울 달 전부)에 태울 장작 kg: 달력의 하루 소모 × 30일 × 지금 거처·옷 배율. 쌓을 수 있는 만큼(firewood.cap)까지 */
export function winterFirewoodNeed(def: ChapterDefinition, s: GameState): number {
  const here = monthDef(def, s).firewoodPerDay;
  const mul = here > 0 ? firewoodPerDay(def, s) / here : 1;
  const days = def.balance.daysPerPhase * 3;
  const need = def.calendar.months.filter((m) => m.season === 'winter').reduce((a, m) => a + m.firewoodPerDay * days * mul, 0);
  return Math.min(need, stat(def, s, 'firewood.cap'));
}

/** sure의 마을 일 후보 (위 규칙 순서, 맞는 것 모두). 식량 전략과 같이 고를 수 없으면 다음 것, 다 안 되면 아무것도 하지 않음 */
export function sureVillage(def: ChapterDefinition, s: GameState, jobs: readonly BoundPolicy[]): Id[] {
  const kind = s.work.turn.kind;
  const season = monthDef(def, s).season;
  const days = foodDays(def, s);
  const has = (id: string) => jobs.find((c) => c.policyId === id)?.uid;
  const out: (string | undefined)[] = [];
  if (season === 'autumn' && s.stores.firewood < winterFirewoodNeed(def, s)) out.push(has(SURE_VILLAGE.firewood[kind]));
  if (days < SURE_VILLAGE.rationBelowDays) out.push(has(SURE_VILLAGE.ration));
  out.push(has(SURE_VILLAGE.care[kind]));
  if (kind === 'season' && season !== 'winter' && days >= SURE_VILLAGE.rationBelowDays && s.neighbors['reed_lake']?.standing !== 'ally') out.push(has(SURE_VILLAGE.trade));
  // 1년차: 거의 확실한 겨울 준비 중 점수가 가장 높은 것 (S1-a 규칙)
  if (kind === 'month') out.push(jobs.filter((c) => c.hint === 'sure' && findPolicy(def, c.policyId).prep === 'winter').sort((a, b) => b.score - a.score)[0]?.uid);
  if (season !== 'winter' && days >= SURE_VILLAGE.boostFromDays) out.push(has(SURE_VILLAGE.boost));
  return out.filter((x): x is string => x !== undefined);
}

/** 식량 하나에 마을 일 후보를 앞에서부터 붙여 본다 (같이 고를 수 있는 첫 것, 없으면 아무것도 하지 않음) */
function planWithFirst(def: ChapterDefinition, s: GameState, food: Id, jobs: readonly Id[]): Id[] {
  for (const j of jobs) {
    const p = planWith(def, s, food, j);
    if (p[1] === j) return p;
  }
  return planWith(def, s, food);
}

/** 사건 선택지: '거의 확실하다' 중 첫 번째. 남은 고기는 짐꾼 */
const surePickOption: Strategy['pickOption'] = (def, s, d, o) => {
  if (d.kind !== 'event') return o.includes('porters') ? 'porters' : o[0]!;
  const st = optionStatuses(def, s, findEvent(def, d.eventId), d.actors).filter((x) => x.available && x.hint === 'sure');
  return st[0]?.option.id ?? o[0]!;
};

/** 이 전략으로 한 달을 돌렸을 때 들어온 식량 (먹은 것 빼기 전, 상한 것은 뺀다). 상태를 복사해 다른 난수로 돌린다 */
function probeIncome(def: ChapterDefinition, s: GameState, uids: Id[], tag: string): number {
  let sum = 0;
  for (let k = 0; k < PROBE_SAMPLES; k++) {
    const c = JSON.parse(JSON.stringify(s)) as GameState;
    c.rng = seedToState(`probe:${tag}:${s.month}:${k}`);
    if (applyCommand(def, c, { type: 'choosePlan', uids })) return -Infinity;
    playMonth(def, c, { pickPlan: () => uids, pickOption: surePickOption });
    const ledger = c.history[c.history.length - 1]?.ledger ?? [];
    sum += ledger.filter((l) => l.res === 'food' && l.source !== 'upkeep.food').reduce((a, l) => a + l.delta, 0);
  }
  return sum / PROBE_SAMPLES;
}

/** 연구 목표가 비었는가 (첫 턴은 고르지 않는다) */
const needsTarget = (s: GameState) => s.turn > 1 && s.research.target === undefined;

/** 지금 연구 일을 붙일 수 있는 칸 중 남은 일이 가장 적은 칸 (같으면 앞 칸, 앞 갈래) */
export function cheapestCell(def: ChapterDefinition, s: GameState): Id | undefined {
  const open = def.tech.cells.filter((c) => canStartCell(def, s, c.id));
  const left = (id: Id) => cellWork(findCell(def, id)) - (s.tech[id]?.progress ?? 0);
  open.sort((a, b) => left(a.id) - left(b.id) || a.order - b.order || def.tech.branches.indexOf(a.branch) - def.tech.branches.indexOf(b.branch));
  return open[0]?.id;
}

export function makeStrategy(name: StrategyName, rng: RngState, seed = ''): Strategy {
  if (name === 'first') {
    return { pickPlan: firstChoice.pickPlan, pickOption: (_d, _s, _x, o) => o[0]!, pickResearch: (def, s) => (needsTarget(s) ? cheapestCell(def, s) : undefined) };
  }
  if (name === 'sure') {
    // 연구: 목표가 비면 지금 일할 수 있는 칸 중 가장 싼 칸
    // 식량 칸: "거의 확실하다"인 식량·큰 일 중 기대 식량이 가장 큰 것 (없으면 마지막 식량 후보)
    // 마을 일: sureVillage 규칙 (S1-b). 사건 선택지는 '거의 확실하다' 중 첫 번째
    return {
      pickResearch: (def, s) => (needsTarget(s) ? cheapestCell(def, s) : undefined),
      pickPlan: (def, s) => {
        const by = candidatesBySlot(def, s);
        const jobs = sureVillage(def, s, by.village);
        const plans = [...by.food, ...by.major]
          .filter((c) => c.hint === 'sure')
          .map((c: BoundPolicy) => (by.major.includes(c) ? [c.uid] : planWithFirst(def, s, c.uid, jobs)));
        if (plans.length === 0) return planWithFirst(def, s, by.food[by.food.length - 1]!.uid, jobs);
        if (plans.length === 1) return plans[0]!;
        let best = plans[0]!;
        let bestKg = -Infinity;
        for (const p of plans) {
          const kg = probeIncome(def, s, p, seed);
          if (kg > bestKg) {
            best = p;
            bestKg = kg;
          }
        }
        return best;
      },
      pickOption: surePickOption,
    };
  }
  return {
    // 연구: 목표가 비거나 쉬는 중이면 열린 칸과 "쉰다" 중 무작위
    pickResearch: (def, s) => {
      if (s.turn <= 1 || (s.research.target !== undefined && s.research.target !== 'rest')) return undefined;
      const open = def.tech.cells.filter((c) => (s.tech[c.id]?.status === 'open' || s.tech[c.id]?.status === 'active') && cellAvailable(def, s, c)).map((c) => c.id);
      const options: (Id | 'rest')[] = [...open, 'rest'];
      return options[nextInt(rng, 0, options.length - 1)];
    },
    // 식량 하나를 무작위로, 마을 일도 무작위로. 큰 일은 식량 후보와 같은 자리로 친다
    pickPlan: (def, s) => {
      const by = candidatesBySlot(def, s);
      const main = [...by.food, ...by.major];
      const first = main[nextInt(rng, 0, main.length - 1)]!;
      if (by.major.includes(first)) return [first.uid];
      const g = nextInt(rng, 0, by.village.length - 1);
      return planWith(def, s, first.uid, by.village[g]?.uid);
    },
    pickOption: (_d, _s, _x, o) => o[nextInt(rng, 0, o.length - 1)]!,
  };
}

export interface WinterRecord {
  reached: boolean;
  deaths: number;
  /** 겨울 중 가장 심한 배급 단계 (0 정상, 1 감축, 2 굶주림) */
  maxHunger: number;
  minFoodDays: number;
}

/** 해(년차)마다의 기록. 1년차는 달 턴, 2년차부터 철 턴 */
export interface YearRecord {
  turns: number;
  deaths: number;
  /** 배급 단계별 순 수 [다 먹음, 감축, 굶주림] */
  rationPhases: [number, number, number];
  /** 해가 끝날 때(또는 마지막 턴) 켜진 칸 수와 결속 */
  cellsDone: number;
  cohesionEnd: number;
  /** 그 해에 연구를 쉰 턴 · 연구가 멈춘 턴(목표 없음·사람 없음 등, 쉬기 제외) */
  restTurns: number;
  stalledTurns: number;
}

export interface GameRecord {
  seed: string;
  ending: string;
  /** 마지막 턴이 끝난 달 (state.month) */
  months: number;
  /** 진행한 턴 수 */
  turns: number;
  years: Record<number, YearRecord>;
  /** 신석기 깃발이 선 턴 (없으면 undefined) */
  neolithicTurn?: number;
  /** 과제마다 점이 켜진 턴 (S2-b): 과제 id → [①, ②, ③] (안 켜졌으면 null) */
  goalTurns: Record<string, (number | null)[]>;
  /** 첫 겨울 전(봄 시작이면 3~10월) 사망 */
  preWinterDeaths: number;
  winters: Record<string, WinterRecord>;
  /** 첫 해 달력 숫자별 월초 식량 며칠치 */
  startFoodDays: Record<number, number>;
  /** 첫 해 달력 숫자별 결속 변화 (출처별) */
  cohesion: Record<number, Record<string, number>>;
  picks: Record<string, number>;
  presented: Record<string, number>;
  events: Record<string, number>;
  quietMonths: number;
  /** 고른 마을 일: `${턴 종류}.${철}` → 전략 id → 턴 수 (S1-b) */
  villagePicks: Record<string, Record<string, number>>;
  /** 계절 턴마다의 경제 한 줄 (S1-b, README "계절 경제 현황"과 같은 항목) */
  seasons: SeasonRow[];
  /** --at-month: 그 게임 달 월초 상태 (S1-c, 개발용 프리셋 year1_feb의 근거) */
  snapshot?: Snapshot;
  /** 조언자 관계 (S2-c) */
  bonds: BondRecord;
  /** 줄기 (S2-d) */
  arcs: ArcRecord;
  /** 족장 (S2-d-4) */
  chief: ChiefRecord;
  /** 이웃 (S2-e) */
  neighbors: NeighborRecord;
}

/** 이웃 기록 (S2-e §2.7 · §6.1.1): 이웃마다 이웃 사건 수 · 넘침으로 온 방문 수 · 끝 사이 · 만남, 이웃 사건이 밀어 낸 줄기 수,
 *  넘침 판정이 처음 선 턴, 확장 ③이 켜진 달 · 길 */
export interface NeighborRecord {
  events: Record<string, number>;
  overflowVisits: Record<string, number>;
  standing: Record<string, string>;
  met: Record<string, boolean>;
  arcsPushed: number;
  firstOverflowTurn: number | null;
  expansion3Month: number | null;
  expansionPath: string | null;
}

/** 족장 기록 (S2-d-4): 족장 죽음(까닭 · 턴 · 알림 두 번 뒤였나), 새로 준 알림, 계승(누구를 세웠나: child · named · eldest) */
export interface ChiefRecord {
  deaths: { cause: string; turn: number; omened: boolean }[];
  omensGiven: number;
  successions: string[];
}

/** 줄기 기록 (S2-d): 열린 턴, 1년차(달 턴)에 나온 장면, 밀려서 장면 변형으로 지나간 단계, 화해로 닫힘.
 *  reach: 관계 줄기 열림 조건(믿음 · 등 돌림에 두 판정 머묾)에 닿은 첫 턴 — 줄기 콘텐츠가 없는 자리 · 종류도 잰다 */
export interface ArcRecord {
  opened: Record<string, number>;
  stagesShown: number;
  passed: number;
  reconciled: number;
  y1Scenes: number;
  /** 줄기마다 1년차(달 턴)에 첫 장면이 나온 턴 */
  y1SceneTurn: Record<string, number>;
  reach: Record<string, number>;
  /** 줄기마다 어떻게 닫혔나 (끝 · 화해), 떠난 사람이 처음 생긴 턴 (S2-d-3) */
  closedBy: Record<string, string>;
  departTurn: Record<string, number>;
  /** 판 끝에 떠나 있는 사람 수 */
  departedEnd: number;
}

/** 조언자 관계 기록 (S2-c): 끝 단계, 판정 · 움직인 수, 처음 믿음 · 등 돌림에 닿은 턴, 조언자 죽음 (1년 안 죽음은 0이어야 한다) */
export interface BondRecord {
  /** 자리 → 끝 단계 ('empty' = 빈 자리) */
  end: Record<string, string>;
  everTurned: boolean;
  /** 어느 판정 뒤에든 넷(모든 자리)이 함께 믿음이었던 첫 턴 */
  allTrustTurn: number | null;
  judged: Record<string, number>;
  moved: Record<string, number>;
  firstTrust: Record<string, number | null>;
  firstTurned: Record<string, number | null>;
  advisorDeaths: number;
  /** 자리에 앉은 지 protectMonths 안에 죽은 조언자 */
  protectedDeaths: number;
  /** 조언자 죽음 까닭별 수 (S2-d-2) */
  deathCauses: Record<string, number>;
  /** 그 가운데 앞선 두 턴에 미리 알림을 받은 뒤의 죽음 (100%여야 한다) */
  omenedDeaths: number;
  /** 새로 준 알림 · 풀린 알림 수 */
  omensGiven: number;
  omensCleared: number;
  /** 어른 자리 경고(무시한 횟수)가 2에 처음 닿은 턴 */
  warn2Turn: number | null;
}

/** 게임 달 월초 상태 (월초 보고 직후, 사건 · 전략 고르기 전) */
export interface Snapshot {
  pop: number;
  adults: number;
  elders: number;
  children: number;
  dead: number;
  ailing: number;
  foodKg: number;
  foodDays: number;
  foodLots: Record<string, number>;
  firewood: number;
  cohesion: number;
  hunger: number;
  shelter: string;
  target: string;
  targetPct: number;
  cells: string[];
  /** 칸마다 진척 % (켜지지 않은 칸만, 0 초과) */
  cellPct: Record<string, number>;
  facilities: string[];
  knowledge: string[];
  goods: Record<string, number>;
  /** 짐승 상태 (id → 상태@곳) · 알아낸 곳 · 깃발 */
  animals: Record<string, string>;
  discovered: string[];
  flags: string[];
}

function snapshotOf(def: ChapterDefinition, s: GameState): Snapshot {
  const lots: Record<string, number> = {};
  for (const l of s.stores.food) lots[l.kind] = (lots[l.kind] ?? 0) + l.kg;
  const t = s.research.target;
  const cellPct: Record<string, number> = {};
  for (const c of def.tech.cells) {
    const st = s.tech[c.id];
    if (st && st.status !== 'done' && st.progress > 1e-9) cellPct[c.id] = Math.round((st.progress / cellWork(c)) * 100);
  }
  return {
    pop: population(s),
    adults: countBand(def, s, 'adult'),
    elders: countBand(def, s, 'elder'),
    children: countBand(def, s, 'child'),
    dead: Object.values(s.people).filter((p) => !p.alive).length,
    ailing: ailingCount(s),
    foodKg: totalKg(s.stores.food),
    foodDays: foodDays(def, s),
    foodLots: lots,
    firewood: s.stores.firewood,
    cohesion: s.cohesion,
    hunger: s.hungerStage,
    shelter: s.shelter.kind,
    target: t ?? '-',
    targetPct: t && t !== 'rest' ? Math.round(((s.tech[t]?.progress ?? 0) / cellWork(findCell(def, t))) * 100) : 0,
    cells: def.tech.cells.filter((c) => s.tech[c.id]?.status === 'done').map((c) => c.id),
    cellPct,
    facilities: Object.entries(s.facilities).filter(([, n]) => n > 0).map(([k, n]) => `${k}:${n}`),
    knowledge: [...s.knowledge.has].sort(),
    goods: { ...s.stores.goods },
    animals: Object.fromEntries(Object.entries(s.animals).map(([k, a]) => [k, `${a.state}${a.at ? '@' + a.at : ''}${a.known ? '' : '?'}`])),
    discovered: Object.entries(s.places).filter(([, p]) => p.discovered).map(([k]) => k).sort(),
    flags: Object.keys(s.flags).sort(),
  };
}

/** 해 · 철별 경제 요약 (수치는 p50, foods = 고른 식량 전략별 판 수) */
export type EconomyRow = { games: number; foods: Record<string, number> } & Record<(typeof ECON_NUMS)[number], number>;
export const ECON_NUMS = ['workers', 'foodCrew', 'researchCrew', 'jobCrew', 'pop', 'harvest', 'spoil', 'eaten', 'need', 'endKg', 'endDays', 'deaths'] as const;

export interface SeasonRow {
  year: number;
  season: string;
  food: string;
  village: string;
  /** 일할 사람 (철 초) */
  workers: number;
  /** 무리: 식량 / 연구 / 마을 일 (일할 사람 아닌 사람도 센다) */
  foodCrew: number;
  researchCrew: number;
  jobCrew: number;
  /** 철 초 인구 */
  pop: number;
  /** 장부: 들어온 식량(+) · 상한 것 · 먹은 양 · 필요량(철 초 인원 × 90일, 배급 100%) */
  harvest: number;
  spoil: number;
  eaten: number;
  need: number;
  /** 철 끝 식량 kg · 며칠치 */
  endKg: number;
  endDays: number;
  deaths: number;
}

/** 턴 maxTurns개를 진행한다 (1년차 한 달 = 1턴, 2년차부터 한 철 = 1턴). 결말이 나면 멈춘다 */
export function playGame(
  def: ChapterDefinition,
  seed: string,
  strategy: StrategyName,
  maxTurns: number,
  presetId?: string,
  atMonth?: number,
  /** 턴이 끝날 때마다(정산 단계) 부른다 — 플레이 세이브와 턴별로 견줄 때 (S1-e, tools/replay.ts) */
  onTurnEnd?: (s: GameState) => void,
): GameRecord {
  const s = createGame(def, { seed, ...(presetId ? { presetId } : {}) });
  const strat = makeStrategy(strategy, seedToState(`strategy:${seed}`), seed);
  const rec: GameRecord = {
    seed,
    ending: 'none',
    goalTurns: {},
    months: 0,
    turns: 0,
    years: {},
    preWinterDeaths: 0,
    winters: Object.fromEntries(
      Array.from({ length: WINTER_COUNT }, (_, i) => [`winter${i + 1}`, { reached: false, deaths: 0, maxHunger: 0, minFoodDays: Infinity }]),
    ),
    startFoodDays: {},
    cohesion: {},
    picks: {},
    presented: {},
    events: {},
    quietMonths: 0,
    villagePicks: {},
    seasons: [],
    bonds: {
      end: {},
      everTurned: false,
      allTrustTurn: null,
      judged: Object.fromEntries(def.seats.map((x) => [x.id, 0])),
      moved: Object.fromEntries(def.seats.map((x) => [x.id, 0])),
      firstTrust: Object.fromEntries(def.seats.map((x) => [x.id, null])),
      firstTurned: Object.fromEntries(def.seats.map((x) => [x.id, null])),
      advisorDeaths: 0,
      protectedDeaths: 0,
      deathCauses: {},
      omenedDeaths: 0,
      omensGiven: 0,
      omensCleared: 0,
      warn2Turn: null,
    },
    arcs: { opened: {}, stagesShown: 0, passed: 0, reconciled: 0, y1Scenes: 0, y1SceneTurn: {}, reach: {}, closedBy: {}, departTurn: {}, departedEnd: 0 },
    chief: { deaths: [], omensGiven: 0, successions: [] },
    neighbors: { events: {}, overflowVisits: {}, standing: {}, met: {}, arcsPushed: 0, firstOverflowTurn: null, expansion3Month: null, expansionPath: null },
  };
  let winterNo = 0;
  let inWinter = false;
  for (let t = 0; t < maxTurns && s.step !== 'ended'; t++) {
    if (s.step === 'settlement') applyCommand(def, s, { type: 'nextMonth' });
    if (atMonth !== undefined && s.month === atMonth && !rec.snapshot) rec.snapshot = snapshotOf(def, s);
    const cal = monthDef(def, s).number;
    const year = calendarDate(def, s).year;
    const firstYear = year === 1;
    const winterNow = WINTER_MONTHS.includes(cal);
    if (winterNow && !inWinter) winterNo += 1;
    inWinter = winterNow;
    const w = winterNow ? rec.winters[`winter${winterNo}`] : undefined;
    if (firstYear) rec.startFoodDays[cal] = foodDays(def, s);
    for (const c of s.work.candidates) rec.presented[c.policyId] = (rec.presented[c.policyId] ?? 0) + 1;
    if (w) w.minFoodDays = Math.min(w.minFoodDays, foodDays(def, s));
    const turnKind = s.work.turn.kind;
    const seasonNow = monthDef(def, s).season;
    const startPop = population(s);
    const startNeed = dailyFoodTotal(def, s) * def.balance.daysPerPhase * 9;
    const startWorkers = workingAdults(def, s);
    // 관계: 턴 전 자리마다 앉은 사람 · 단계 · 앉은 달
    // 족장: 턴 전 족장 · 앞선 알림 · 몇 대
    const chiefBefore = { id: present(s).find((p) => p.isChief)?.id, omens: [...s.chiefSeat.omens], line: s.chiefLine, prev: s.chiefSeat.vacant?.prev };
    const seatedBefore = def.seats.map((x) => ({
      seat: x.id,
      who: present(s).find((p) => p.advisor?.seat === x.id)?.id,
      level: s.bonds[x.id]?.level,
      since: s.bonds[x.id]?.seatedSince ?? 1,
      omens: [...(s.bonds[x.id]?.omens ?? [])],
    }));
    const overflowBefore = s.neighborVisit.overflow;
    for (let guard = 0; guard < 50 && (s.step === 'policy' || s.step === 'decision'); guard++) {
      if (s.step === 'decision') {
        const d = s.work.decision!;
        const err = applyCommand(def, s, { type: 'chooseOption', uid: d.uid, optionId: strat.pickOption(def, s, d, availableOptions(def, s, d)) });
        if (err) throw new Error(err);
      } else {
        const target = strat.pickResearch?.(def, s);
        if (target !== undefined && target !== s.research.target) {
          const err = applyCommand(def, s, { type: 'setResearch', target });
          if (err) throw new Error(err);
        }
        const uids = strat.pickPlan(def, s);
        for (const uid of uids) {
          const id = s.work.candidates.find((c) => c.uid === uid)!.policyId;
          rec.picks[id] = (rec.picks[id] ?? 0) + 1;
        }
        const err = applyCommand(def, s, { type: 'choosePlan', uids });
        if (err) throw new Error(err);
      }
    }
    const h = s.history[s.history.length - 1]!;
    if (h.quiet) rec.quietMonths++;
    const slotEntry = (slot: string) => s.work.plan.find((e) => e.slot === slot);
    const jobId = slotEntry('village')?.bound.policyId ?? (slotEntry('major') ? '(큰 일)' : '(없음)');
    const vp = (rec.villagePicks[`${turnKind}.${seasonNow}`] ??= {});
    vp[jobId] = (vp[jobId] ?? 0) + 1;
    if (turnKind === 'season') {
      const food = h.ledger.filter((l) => l.res === 'food');
      const sum = (f: (l: (typeof food)[number]) => boolean) => food.filter(f).reduce((a, l) => a + l.delta, 0);
      const crewOf = (slots: string[]) => s.work.plan.filter((e) => slots.includes(e.slot)).reduce((a, e) => a + e.bound.crew.length, 0);
      rec.seasons.push({
        year,
        season: seasonNow,
        food: (slotEntry('food') ?? slotEntry('major'))?.bound.policyId ?? '-',
        village: jobId,
        workers: startWorkers,
        foodCrew: crewOf(['food', 'major']),
        researchCrew: crewOf(['research']),
        jobCrew: crewOf(['village']),
        pop: startPop,
        harvest: sum((l) => l.delta > 0),
        spoil: -sum((l) => l.source === 'spoil'),
        eaten: -sum((l) => l.source === 'upkeep.food'),
        need: startNeed,
        endKg: totalKg(s.stores.food),
        endDays: foodDays(def, s),
        deaths: s.work.deaths.length,
      });
    }
    for (const e of s.work.events) rec.events[e] = (rec.events[e] ?? 0) + 1;
    if (firstYear) rec.cohesion[cal] = { ...(s.work.cohesionBy ?? {}) };
    if (w) {
      w.reached = true;
      w.deaths += s.work.deaths.length;
      w.maxHunger = Math.max(w.maxHunger, s.work.maxHunger);
      w.minFoodDays = Math.min(w.minFoodDays, foodDays(def, s));
    } else if (winterNo === 0) rec.preWinterDeaths += s.work.deaths.length;
    const y = (rec.years[year] ??= { turns: 0, deaths: 0, rationPhases: [0, 0, 0], cellsDone: 0, cohesionEnd: 0, restTurns: 0, stalledTurns: 0 });
    y.turns += 1;
    const researched = s.work.plan.some((e) => e.slot === 'research');
    if (!researched && s.research.target === 'rest') y.restTurns += 1;
    else if (!researched) y.stalledTurns += 1;
    y.deaths += s.work.deaths.length;
    const rp = s.work.rationPhases ?? [0, 0, 0];
    for (const i of [0, 1, 2] as const) y.rationPhases[i] += rp[i];
    y.cellsDone = Object.values(s.tech).filter((c) => c.status === 'done').length;
    y.cohesionEnd = s.cohesion;
    if (rec.neolithicTurn === undefined && s.flags['neolithic'] !== undefined) rec.neolithicTurn = s.turn;
    for (const [g, st] of Object.entries(s.goals ?? {})) {
      const row = (rec.goalTurns[g] ??= [null, null, null]);
      for (let i = 0; i < st.points; i++) row[i] ??= s.turn;
    }
    rec.months = s.month;
    rec.turns = s.turn;
    for (const b0 of seatedBefore) {
      const b = s.bonds[b0.seat];
      const p = b0.who ? s.people[b0.who] : undefined;
      if (p && !p.alive) {
        rec.bonds.advisorDeaths += 1;
        if ((p.diedMonth ?? s.month) - b0.since < def.balance.bonds.protectMonths) rec.bonds.protectedDeaths += 1;
        const cause = p.cause ?? '?';
        rec.bonds.deathCauses[cause] = (rec.bonds.deathCauses[cause] ?? 0) + 1;
        // 이 턴 전에 받은 알림이 need개 이상이었는가 (턴 안에 새로 받고 풀린 것은 셈하지 않는다)
        if (b0.omens.length >= def.balance.bonds.omen.need) rec.bonds.omenedDeaths += 1;
      }
      // 알림: 같은 사람이 자리에 있으면 이번 턴에 새로 받은 것 · 풀린 것
      if (b && p?.alive && p.advisor?.seat === b0.seat) {
        const given = b.omens.filter((t) => t === s.turn).length;
        rec.bonds.omensGiven += given;
        rec.bonds.omensCleared += Math.max(0, b0.omens.length + given - b.omens.length);
      }
      if (b && def.seats.find((x) => x.id === b0.seat)?.warns && b.warnings >= 2) rec.bonds.warn2Turn ??= s.turn;
      if (!b) continue;
      if (b.judgedAt === s.turn) {
        rec.bonds.judged[b0.seat] = (rec.bonds.judged[b0.seat] ?? 0) + 1;
        if (b0.level !== undefined && b.level !== b0.level && b.since === s.turn) rec.bonds.moved[b0.seat] = (rec.bonds.moved[b0.seat] ?? 0) + 1;
      }
      if (b.level === 'trust') rec.bonds.firstTrust[b0.seat] ??= s.turn;
      if (b.level === 'turned') {
        rec.bonds.firstTurned[b0.seat] ??= s.turn;
        rec.bonds.everTurned = true;
      }
    }
    if (def.seats.every((x) => s.bonds[x.id]?.level === 'trust')) rec.bonds.allTrustTurn ??= s.turn;
    // 줄기 (S2-d)
    for (const [id, a] of Object.entries(s.arcs)) {
      rec.arcs.opened[id] ??= a.opened;
      if (a.closedBy) rec.arcs.closedBy[id] = a.closedBy;
      for (const h of a.history) {
        if (h.turn !== s.turn) continue;
        if (h.option === 'reconcile') rec.arcs.reconciled += 1;
        else rec.arcs.stagesShown += 1;
        if (h.option === 'passed') rec.arcs.passed += 1;
        if (h.option === 'scene' && turnKind === 'month') {
          rec.arcs.y1Scenes += 1;
          rec.arcs.y1SceneTurn[id] ??= s.turn;
        }
      }
    }
    for (const x of def.seats) {
      const b = s.bonds[x.id];
      if (b && (b.level === 'trust' || b.level === 'turned') && b.stayed >= 2) rec.arcs.reach[`${x.id}.${b.level}`] ??= s.turn;
    }
    // 족장 (S2-d-4)
    {
      const c = chiefBefore.id ? s.people[chiefBefore.id] : undefined;
      if (c && !c.alive) rec.chief.deaths.push({ cause: c.cause ?? '?', turn: s.turn, omened: chiefBefore.omens.length >= def.balance.bonds.omen.need });
      else if (c?.isChief) rec.chief.omensGiven += s.chiefSeat.omens.filter((t) => t === s.turn).length;
      if (s.chiefLine > chiefBefore.line) {
        const now = present(s).find((p) => p.isChief);
        const prev = chiefBefore.prev ?? chiefBefore.id;
        rec.chief.successions.push(!now ? '?' : prev && now.parents.includes(prev) ? 'child' : now.named !== undefined ? now.id : 'eldest');
      }
    }
    // 이웃 (S2-e): 이번 턴에 열린 이웃 사건 · 그때 넘침이었나, 밀어 낸 줄기, 넘침 판정
    for (const e of s.work.events) {
      const ev = def.content.events.find((x) => x.id === e);
      if (ev?.scope !== 'neighbor' || !ev.neighbor) continue;
      rec.neighbors.events[ev.neighbor] = (rec.neighbors.events[ev.neighbor] ?? 0) + 1;
      if (overflowBefore) rec.neighbors.overflowVisits[ev.neighbor] = (rec.neighbors.overflowVisits[ev.neighbor] ?? 0) + 1;
    }
    rec.neighbors.arcsPushed += s.work.arcsPushed?.length ?? 0;
    if (s.neighborVisit.overflow) rec.neighbors.firstOverflowTurn ??= s.turn;
    // 떠난 사람 (S2-d-3): 줄기마다 처음 떠난 턴
    for (const p of departedPeople(s)) if (p.departed!.arc) rec.arcs.departTurn[p.departed!.arc] ??= s.turn;
    onTurnEnd?.(s);
  }
  rec.arcs.departedEnd = departedPeople(s).length;
  rec.ending = s.ending?.id ?? (population(s) === 0 ? 'extinct?' : 'running');
  for (const x of def.seats) rec.bonds.end[x.id] = s.bonds[x.id]?.level ?? 'empty';
  for (const n of def.neighbors) {
    rec.neighbors.standing[n.id] = s.neighbors[n.id]?.standing ?? 'none';
    rec.neighbors.met[n.id] = s.neighbors[n.id]?.met ?? false;
  }
  const ex = s.goals?.['expansion'];
  if (ex && ex.points >= 3) {
    rec.neighbors.expansion3Month = ex.at[2] ?? null;
    rec.neighbors.expansionPath = ex.path ?? null;
  }
  return rec;
}

/** 이웃 요약 (S2-e §2.7 · §6.1.1): 이웃마다 만난 판 · 끝 사이 분포 · 판당 이웃 사건(넘침으로 온 것), 판당 밀어 낸 줄기,
 *  넘침 판정이 처음 선 턴 p50(선 판 비율), 확장 ③ 길 분포 · 켜진 달 p50 */
export function neighborSummary(def: ChapterDefinition, recs: GameRecord[]) {
  const n = Math.max(1, recs.length);
  const firsts = recs.map((r) => r.neighbors.firstOverflowTurn).filter((x): x is number => x !== null);
  const ex3 = recs.map((r) => r.neighbors.expansion3Month).filter((x): x is number => x !== null);
  const paths: Record<string, number> = {};
  for (const r of recs) if (r.neighbors.expansionPath) paths[r.neighbors.expansionPath] = (paths[r.neighbors.expansionPath] ?? 0) + 1;
  return {
    per: Object.fromEntries(def.neighbors.map((x) => {
      const standing: Record<string, number> = {};
      for (const r of recs) standing[r.neighbors.standing[x.id] ?? 'none'] = (standing[r.neighbors.standing[x.id] ?? 'none'] ?? 0) + 1;
      return [x.id, {
        met: recs.filter((r) => r.neighbors.met[x.id]).length / n,
        standing,
        eventsPerGame: recs.reduce((a, r) => a + (r.neighbors.events[x.id] ?? 0), 0) / n,
        overflowPerGame: recs.reduce((a, r) => a + (r.neighbors.overflowVisits[x.id] ?? 0), 0) / n,
      }];
    })),
    arcsPushedPerGame: recs.reduce((a, r) => a + r.neighbors.arcsPushed, 0) / n,
    firstOverflow: { rate: firsts.length / n, turnP50: firsts.length ? pct(firsts, 0.5) : null },
    expansion3: { rate: ex3.length / n, monthP50: ex3.length ? pct(ex3, 0.5) : null, paths },
  };
}

const pct = (xs: number[], p: number) => {
  if (xs.length === 0) return NaN;
  const sorted = xs.slice().sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]!;
};

/** 첫 해 달 순서 (봄 시작 기준 화면 순서) */
export const CAL_ORDER = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2];

export function summarize(def: ChapterDefinition, recs: GameRecord[]) {
  const n = recs.length;
  const endings: Record<string, number> = {};
  for (const r of recs) endings[r.ending] = (endings[r.ending] ?? 0) + 1;
  const winters = Object.fromEntries(
    Object.keys(recs[0]?.winters ?? {}).map((name) => {
      const reached = recs.filter((r) => r.winters[name]!.reached);
      const ws = reached.map((r) => r.winters[name]!);
      const deaths = ws.map((w) => w.deaths);
      return [
        name,
        {
          reached: reached.length / n,
          deaths: { p10: pct(deaths, 0.1), p50: pct(deaths, 0.5), p90: pct(deaths, 0.9) },
          anyDeath: ws.filter((w) => w.deaths > 0).length / Math.max(1, ws.length),
          /** 배급 감축 이상을 겪은 판 */
          hungry: ws.filter((w) => w.maxHunger >= 1).length / Math.max(1, ws.length),
          /** 굶주림(2단계)을 겪은 판 */
          starved: ws.filter((w) => w.maxHunger >= 2).length / Math.max(1, ws.length),
          minFoodDaysP50: pct(ws.map((w) => w.minFoodDays), 0.5),
        },
      ];
    }),
  );
  const preWinter = recs.map((r) => r.preWinterDeaths);
  const startFoodDaysP50 = Object.fromEntries(
    CAL_ORDER.map((c) => [c, pct(recs.filter((r) => r.startFoodDays[c] !== undefined).map((r) => r.startFoodDays[c]!), 0.5)]),
  );
  // 결속 경로: 출처별, 달별 판당 평균 (그 달에 닿은 판 기준)
  const sources = new Set<string>();
  for (const r of recs) for (const by of Object.values(r.cohesion)) for (const k of Object.keys(by)) sources.add(k);
  const cohesionPaths: Record<string, Record<number, number> & { total: number }> = {};
  for (const src of [...sources].sort()) {
    const row = { total: 0 } as Record<number, number> & { total: number };
    for (const c of CAL_ORDER) {
      const had = recs.filter((r) => r.cohesion[c] !== undefined);
      const v = had.reduce((a, r) => a + (r.cohesion[c]![src] ?? 0), 0) / Math.max(1, had.length);
      row[c] = v;
      row.total += v;
    }
    cohesionPaths[src] = row;
  }
  const firstWinterExtinct = recs.filter((r) => r.ending === 'ruin_extinct' && r.winters['winter1']?.reached && !r.winters['winter2']?.reached).length / n;
  const presented: Record<string, number> = {};
  const picks: Record<string, number> = {};
  const events: Record<string, number> = {};
  for (const r of recs) {
    for (const [k, v] of Object.entries(r.presented)) presented[k] = (presented[k] ?? 0) + v;
    for (const [k, v] of Object.entries(r.picks)) picks[k] = (picks[k] ?? 0) + v;
    for (const [k, v] of Object.entries(r.events)) events[k] = (events[k] ?? 0) + v;
  }
  const pickRate = Object.fromEntries(Object.keys(presented).map((k) => [k, (picks[k] ?? 0) / presented[k]!]));
  const neverFired = def.content.events.map((e) => e.id).filter((id) => !events[id]);
  const totalMonths = recs.reduce((a, r) => a + r.months, 0);
  // 해별: 그 해에 닿은 판 기준
  const yearIds = [...new Set(recs.flatMap((r) => Object.keys(r.years).map(Number)))].sort((a, b) => a - b);
  const years = Object.fromEntries(
    yearIds.map((yr) => {
      const ys = recs.map((r) => r.years[yr]).filter((y): y is YearRecord => y !== undefined);
      const phases = ys.reduce((a, y) => a + y.rationPhases[0] + y.rationPhases[1] + y.rationPhases[2], 0);
      return [
        yr,
        {
          reached: ys.length / n,
          turnsP50: pct(ys.map((y) => y.turns), 0.5),
          deaths: { p50: pct(ys.map((y) => y.deaths), 0.5), p90: pct(ys.map((y) => y.deaths), 0.9) },
          /** 순 중 배급 감축(1단계) · 굶주림(2단계) 비율 */
          reducedRate: ys.reduce((a, y) => a + y.rationPhases[1], 0) / Math.max(1, phases),
          starveRate: ys.reduce((a, y) => a + y.rationPhases[2], 0) / Math.max(1, phases),
          cellsDone: { p10: pct(ys.map((y) => y.cellsDone), 0.1), p50: pct(ys.map((y) => y.cellsDone), 0.5), p90: pct(ys.map((y) => y.cellsDone), 0.9) },
          /** 해에 닿은 판 중 켜진 칸 수 분포 (0, 1, 2, …개인 판 수) */
          cellsHist: ys.reduce<Record<number, number>>((a, y) => ((a[y.cellsDone] = (a[y.cellsDone] ?? 0) + 1), a), {}),
          cohesionEndP50: pct(ys.map((y) => y.cohesionEnd), 0.5),
          /** 턴 중 연구를 쉰 비율 · 연구가 멈춘 비율 */
          restRate: ys.reduce((a, y) => a + y.restTurns, 0) / Math.max(1, ys.reduce((a, y) => a + y.turns, 0)),
          stallRate: ys.reduce((a, y) => a + y.stalledTurns, 0) / Math.max(1, ys.reduce((a, y) => a + y.turns, 0)),
        },
      ];
    }),
  );
  const neo = recs.filter((r) => r.neolithicTurn !== undefined).map((r) => r.neolithicTurn!);
  // 철별 마을 일 선택률: `${턴 종류}.${철}` → 전략 id → 그 철 턴 중 비율
  const villageCounts: Record<string, Record<string, number>> = {};
  for (const r of recs) for (const [k, by] of Object.entries(r.villagePicks)) for (const [id, v] of Object.entries(by)) ((villageCounts[k] ??= {})[id] = (villageCounts[k]![id] ?? 0) + v);
  const villagePickRate = Object.fromEntries(
    Object.entries(villageCounts).map(([k, by]) => {
      const all = Object.values(by).reduce((a, x) => a + x, 0);
      return [k, { turns: all, rate: Object.fromEntries(Object.entries(by).sort((a, b) => b[1] - a[1]).map(([id, v]) => [id, v / all])) }];
    }),
  );
  // 해 · 철별 경제 (계절 턴): 수치는 p50, 고른 식량 전략은 판 수
  const seasonKeys = [...new Set(recs.flatMap((r) => r.seasons.map((x) => `${x.year}.${x.season}`)))];
  const seasonOrder = ['spring', 'summer', 'autumn', 'winter'];
  seasonKeys.sort((a, b) => Number(a.split('.')[0]) - Number(b.split('.')[0]) || seasonOrder.indexOf(a.split('.')[1]!) - seasonOrder.indexOf(b.split('.')[1]!));
  const NUMS = ECON_NUMS;
  const economy = Object.fromEntries(
    seasonKeys.map((key) => {
      const rows = recs.flatMap((r) => r.seasons.filter((x) => `${x.year}.${x.season}` === key));
      const foods: Record<string, number> = {};
      for (const x of rows) foods[x.food] = (foods[x.food] ?? 0) + 1;
      return [key, { games: rows.length, foods, ...Object.fromEntries(NUMS.map((f) => [f, pct(rows.map((x) => x[f]), 0.5)])) } as EconomyRow];
    }),
  );
  return {
    games: n,
    endings,
    turns: { p10: pct(recs.map((r) => r.turns), 0.1), p50: pct(recs.map((r) => r.turns), 0.5), p90: pct(recs.map((r) => r.turns), 0.9) },
    years,
    neolithic: { rate: neo.length / Math.max(1, n), turnP50: pct(neo, 0.5), turnP10: pct(neo, 0.1), turnP90: pct(neo, 0.9) },
    // 과제마다 점이 켜진 턴 p50 (켜진 판만)과 켜진 판 비율 (S2-b)
    goalPoints: Object.fromEntries(
      def.goals.map((g) => [
        g.id,
        [0, 1, 2].map((i) => {
          const ts = recs.map((r) => r.goalTurns[g.id]?.[i]).filter((x): x is number => typeof x === 'number');
          return { rate: ts.length / Math.max(1, n), turnP50: ts.length ? pct(ts, 0.5) : null };
        }),
      ]),
    ),
    months: { p10: pct(recs.map((r) => r.months), 0.1), p50: pct(recs.map((r) => r.months), 0.5), p90: pct(recs.map((r) => r.months), 0.9) },
    preWinterDeaths: { p50: pct(preWinter, 0.5), p90: pct(preWinter, 0.9), anyDeath: preWinter.filter((x) => x > 0).length / Math.max(1, n) },
    startFoodDaysP50,
    firstWinterExtinct,
    winters,
    cohesionPaths,
    pickRate,
    eventsPerGame: Object.fromEntries(Object.entries(events).map(([k, v]) => [k, v / n])),
    neverFired,
    quietMonthRate: recs.reduce((a, r) => a + r.quietMonths, 0) / Math.max(1, totalMonths),
    villagePickRate,
    economy,
    bonds: bondSummary(def, recs),
    arcs: arcSummary(def, recs),
    chief: chiefSummary(recs),
    neighbors: neighborSummary(def, recs),
  };
}

/** 족장 요약 (S2-d-4): 100판당 죽음 · 까닭 · 알림 두 번 뒤 비율 · 첫 죽음 턴 p50, 계승 · 누구를, 이을 사람 없음 결말 */
export function chiefSummary(recs: GameRecord[]) {
  const deaths = recs.flatMap((r) => r.chief.deaths);
  const causes: Record<string, number> = {};
  for (const d of deaths) causes[d.cause] = (causes[d.cause] ?? 0) + 1;
  const picks: Record<string, number> = {};
  for (const r of recs) for (const k of r.chief.successions) picks[k] = (picks[k] ?? 0) + 1;
  const firsts = recs.map((r) => r.chief.deaths[0]?.turn).filter((x): x is number => x !== undefined);
  return {
    deaths: deaths.length,
    gamesWithDeath: recs.filter((r) => r.chief.deaths.length > 0).length / Math.max(1, recs.length),
    firstDeathTurnP50: firsts.length ? pct(firsts, 0.5) : null,
    causes,
    omened: deaths.filter((d) => d.omened).length,
    omensGiven: recs.reduce((a, r) => a + r.chief.omensGiven, 0),
    successions: recs.reduce((a, r) => a + r.chief.successions.length, 0),
    picks,
    leaderless: recs.filter((r) => r.ending === 'ruin_leaderless').length / Math.max(1, recs.length),
  };
}

/** 줄기 요약 (S2-d): 줄기마다 열린 판 비율 · 첫 열림 턴 p50, 관계 열림 조건에 닿은 판 비율(자리 × 믿음 · 등 돌림),
 *  한 판의 열린 줄기 수 p50, 지나간 단계 가운데 밀려서 장면 변형으로 지나간 비율, 1년차 장면이 나온 판 비율 */
export function arcSummary(def: ChapterDefinition, recs: GameRecord[]) {
  const n = Math.max(1, recs.length);
  const rate = (f: (r: GameRecord) => number | undefined) => {
    const ts = recs.map(f).filter((x): x is number => typeof x === 'number');
    return { rate: ts.length / n, turnP50: ts.length ? pct(ts, 0.5) : null };
  };
  const shown = recs.reduce((a, r) => a + r.arcs.stagesShown, 0);
  return {
    opened: Object.fromEntries(def.arcs.map((a) => [a.id, rate((r) => r.arcs.opened[a.id])])),
    reach: Object.fromEntries(def.seats.flatMap((x) => ['trust', 'turned'].map((k) => [`${x.id}.${k}`, rate((r) => r.arcs.reach[`${x.id}.${k}`])]))),
    perGameP50: pct(recs.map((r) => Object.keys(r.arcs.opened).length), 0.5),
    reachPerGameP50: pct(recs.map((r) => Object.keys(r.arcs.reach).length), 0.5),
    passedShare: shown ? recs.reduce((a, r) => a + r.arcs.passed, 0) / shown : 0,
    reconciled: recs.reduce((a, r) => a + r.arcs.reconciled, 0),
    y1SceneGames: recs.filter((r) => r.arcs.y1Scenes > 0).length / n,
    y1Scene: Object.fromEntries(def.arcs.map((a) => [a.id, rate((r) => r.arcs.y1SceneTurn[a.id])])),
    // 등 돌림 줄기 (S2-d-3): 화해로 닫힌 판 · 떠난 사람이 생긴 판 (첫 턴 p50)
    reconciledBy: Object.fromEntries(def.arcs.map((a) => [a.id, recs.filter((r) => r.arcs.closedBy[a.id] === 'reconcile').length / n])),
    departed: Object.fromEntries(def.arcs.map((a) => [a.id, rate((r) => r.arcs.departTurn[a.id])])),
    departedEndP50: pct(recs.map((r) => r.arcs.departedEnd), 0.5),
    departedEndAny: recs.filter((r) => r.arcs.departedEnd > 0).length / n,
  };
}

/** 관계 요약 (S2-c): 자리별 끝 단계 분포(판 수), 넷 모두 믿음 · 등 돌림이 한 번이라도 나온 판 비율,
 *  자리별 움직인 판정 / 판정한 수, 처음 믿음 · 등 돌림에 닿은 턴 p50(닿은 판 비율), 조언자 죽음 · 1년 안 죽음 */
export function bondSummary(def: ChapterDefinition, recs: GameRecord[]) {
  const n = Math.max(1, recs.length);
  const seats = def.seats.map((x) => x.id);
  const first = (k: 'firstTrust' | 'firstTurned', seat: string) => {
    const ts = recs.map((r) => r.bonds[k][seat]).filter((x): x is number => typeof x === 'number');
    return { rate: ts.length / n, turnP50: ts.length ? pct(ts, 0.5) : null };
  };
  return {
    end: Object.fromEntries(seats.map((seat) => {
      const m: Record<string, number> = {};
      for (const r of recs) m[r.bonds.end[seat] ?? 'empty'] = (m[r.bonds.end[seat] ?? 'empty'] ?? 0) + 1;
      return [seat, m];
    })),
    allTrust: recs.filter((r) => seats.every((seat) => r.bonds.end[seat] === 'trust')).length / n,
    everTurned: recs.filter((r) => r.bonds.everTurned).length / n,
    allTrustEver: recs.filter((r) => r.bonds.allTrustTurn !== null).length / n,
    allTrustEverTurnP50: (() => { const ts = recs.map((r) => r.bonds.allTrustTurn).filter((x): x is number => x !== null); return ts.length ? pct(ts, 0.5) : null; })(),
    movedRate: Object.fromEntries(seats.map((seat) => {
      const j = recs.reduce((a, r) => a + (r.bonds.judged[seat] ?? 0), 0);
      return [seat, j ? recs.reduce((a, r) => a + (r.bonds.moved[seat] ?? 0), 0) / j : NaN];
    })),
    firstTrust: Object.fromEntries(seats.map((seat) => [seat, first('firstTrust', seat)])),
    firstTurned: Object.fromEntries(seats.map((seat) => [seat, first('firstTurned', seat)])),
    advisorDeaths: recs.reduce((a, r) => a + r.bonds.advisorDeaths, 0),
    protectedDeaths: recs.reduce((a, r) => a + r.bonds.protectedDeaths, 0),
    deathCauses: recs.reduce<Record<string, number>>((m, r) => {
      for (const [k, v] of Object.entries(r.bonds.deathCauses)) m[k] = (m[k] ?? 0) + v;
      return m;
    }, {}),
    omenedDeaths: recs.reduce((a, r) => a + r.bonds.omenedDeaths, 0),
    omensGiven: recs.reduce((a, r) => a + r.bonds.omensGiven, 0),
    omensCleared: recs.reduce((a, r) => a + r.bonds.omensCleared, 0),
    warn2: (() => {
      const ts = recs.map((r) => r.bonds.warn2Turn).filter((x): x is number => x !== null);
      return { rate: ts.length / n, turnP50: ts.length ? pct(ts, 0.5) : null };
    })(),
  };
}
