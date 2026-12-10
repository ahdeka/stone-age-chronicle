// 여러 턴 줄기 (DESIGN.md §C6.3 · docs/story/arcs.md §0, S2-d-1)
//
// 열림: 턴 정산에서 관계 판정 뒤, 줄기의 opens 조건이 맞으면 첫 단계가 기다리기 시작한다 (줄기마다 한 판에 한 번).
// 단계: 앞 단계(또는 열린 턴) 뒤 wait 턴이 지나고 when이 맞으면 나온다.
//   - 장면(scene): 그 턴 첫 진행 단계(상순 · 초입)의 서술 속 한두 문장. 한가운데 자리를 차지하지 않는다 (2026-12-02 Q3).
//   - 사건(event): 계절 턴 한가운데의 사건 자리 하나를 두고 우선순위로 겨룬다
//     (balance.arcs.rank: 죽음 · 경고 → 등 돌림 → 이웃 → 믿음 → 작은 부탁 → 철 사건). 진 줄기는 pushed +1,
//     pushLimit 철을 넘게 밀리면 그 철에 장면 변형(passed)으로 짧게 지나간다.
// 1년차(달 턴): 관계 줄기(믿음 · 등 돌림)는 첫 단계의 장면만 나온다 (사건 단계는 2년차 계절 턴까지 기다린다).
// 턴 끝 장면 (at 'turnEnd', S2-d-2): 정산에서 관계 판정 전에 나온다 (케른의 마지막 겨울 — 겨울 철의 끝).
// 닫힘: close 조건이 맞으면 화해 장면으로 닫힌다 (되돌릴 길, 장면과 같은 때에 본다).
// 주인공은 자리(seat)로 적는다: 자리가 비면 줄기가 멈추고, 자리를 이은 사람이 잇는다 (holder가 있으면 그 사람만).

import type { ArcStageDef, ArcState, ChapterDefinition, GameState, Id, Line, LineParamValue, StoryArcDef } from '../types';
import { allTrue } from '../conditions/evaluate';
import { applyEffects, offerChronicle, setFlag, type RunCtx } from '../effects/apply';
import { personLabel } from './names';
import { seatHolder } from './bonds';
import { isPresent } from './people';

export function findArc(def: ChapterDefinition, id: Id): StoryArcDef {
  const a = def.arcs.find((x) => x.id === id);
  if (!a) throw new Error(`unknown arc: ${id}`);
  return a;
}

export function findStage(arc: StoryArcDef, id: Id): ArcStageDef {
  const s = arc.stages.find((x) => x.id === id);
  if (!s) throw new Error(`unknown arc stage: ${arc.id}.${id}`);
  return s;
}

/** 줄기의 주인공 (자리에 앉은 사람, holder가 있으면 그 사람일 때만). 자리가 없는 줄기(이웃 등)는 undefined */
function heroOf(state: GameState, arc: StoryArcDef): Id | undefined {
  const id = arc.seat ? seatHolder(state, arc.seat)?.id : undefined;
  return arc.holder && id !== arc.holder ? undefined : id;
}

function ctxOf(def: ChapterDefinition, state: GameState, arc: StoryArcDef): RunCtx {
  const hero = heroOf(state, arc);
  return { def, state, actors: hero ? { hero } : {}, crew: [], source: `arc.${arc.id}`, group: 'people' };
}

/** 줄기를 이어 갈 수 있는가: 자리가 있는 줄기는 자리에 사람이 있어야 한다 */
function heroPresent(state: GameState, arc: StoryArcDef): boolean {
  return !arc.seat || !!heroOf(state, arc);
}

/** 턴 정산 (관계 판정 뒤): 열림 조건이 맞은 줄기를 연다. 새로 연 줄기 id */
export function openArcs(def: ChapterDefinition, state: GameState): Id[] {
  const out: Id[] = [];
  for (const arc of def.arcs) {
    if (state.arcs[arc.id] || !heroPresent(state, arc) || arc.stages.length === 0) continue;
    const ctx = ctxOf(def, state, arc);
    if (!allTrue(def, state, arc.opens, ctx.actors)) continue;
    state.arcs[arc.id] = { stage: arc.stages[0]!.id, since: state.turn, opened: state.turn, pushed: 0, history: [] };
    out.push(arc.id);
  }
  return out;
}

/** 지금 단계가 나올 때가 되었는가 (기다림 · 조건 · 사람 · 1년차 규칙) */
export function stageReady(def: ChapterDefinition, state: GameState, arc: StoryArcDef, st: ArcState): boolean {
  if (st.ended || !heroPresent(state, arc)) return false;
  const stage = findStage(arc, st.stage);
  if (state.turn - st.since < (stage.wait ?? def.balance.arcs.defaultWait)) return false;
  const bondArc = arc.kind === 'trust' || arc.kind === 'turned';
  if (bondArc && state.work.turn.kind === 'month' && def.balance.arcs.monthTurnFirstSceneOnly && (stage.type !== 'scene' || arc.stages[0]!.id !== stage.id)) return false;
  for (const id of Object.values(stage.people ?? {})) if (!isPresent(state.people[id])) return false;
  return allTrue(def, state, stage.when, ctxOf(def, state, arc).actors);
}

function sceneParams(def: ChapterDefinition, state: GameState, arc: StoryArcDef, stage: ArcStageDef | undefined): Record<string, LineParamValue> {
  const params: Record<string, LineParamValue> = {};
  const hero = heroOf(state, arc);
  if (hero) params['name'] = personLabel(def, state, state.people[hero]!);
  for (const [k, id] of Object.entries(stage?.people ?? {})) params[k] = personLabel(def, state, state.people[id]!);
  return params;
}

/** 단계가 지나갔다: 기록, 깃발, 다음 단계로 (또는 끝) */
function advance(state: GameState, arc: StoryArcDef, st: ArcState, option: Id, flags: readonly Id[] | undefined, next: Id | 'end' | undefined): void {
  const stage = findStage(arc, st.stage);
  st.history.push({ stage: stage.id, option, month: state.month, turn: state.turn });
  for (const f of flags ?? []) setFlag(state, f, true);
  const i = arc.stages.findIndex((x) => x.id === stage.id);
  const to = next ?? stage.next ?? arc.stages[i + 1]?.id ?? 'end';
  st.pushed = 0;
  st.since = state.turn;
  if (to === 'end') {
    st.ended = true;
    st.closedBy = 'end';
    return;
  }
  findStage(arc, to);
  st.stage = to;
}

/** 장면 한 줄을 넣는다 (사람 줄 묶음) */
function pushScene(lines: Line[], key: string, params: Record<string, LineParamValue>): void {
  lines.push({ key, params, group: 'people' });
}

/** 첫 진행 단계(상순 · 초입)에서: 화해로 닫힘, 때가 된 장면 단계. 줄기 정의 순서로 모두 (장면은 자리를 차지하지 않는다) */
export function runArcScenes(def: ChapterDefinition, state: GameState, lines: Line[]): void {
  for (const arc of def.arcs) {
    const st = state.arcs[arc.id];
    if (!st || st.ended) continue;
    const ctx = ctxOf(def, state, arc);
    if (arc.close && heroPresent(state, arc) && allTrue(def, state, arc.close.when, ctx.actors)) {
      pushScene(lines, arc.close.text, sceneParams(def, state, arc, undefined));
      applyEffects(ctx, arc.close.effects);
      st.history.push({ stage: st.stage, option: 'reconcile', month: state.month, turn: state.turn });
      st.ended = true;
      st.closedBy = 'reconcile';
      state.work.notable = true;
      continue;
    }
    if (!stageReady(def, state, arc, st)) continue;
    const stage = findStage(arc, st.stage);
    if (stage.type !== 'scene' || stage.at === 'turnEnd') continue;
    playScene(def, state, arc, st, stage, lines);
  }
}

/** 장면 단계를 보인다: 문장(효과 전에 이름을 묶는다), 효과, 연대기 후보, 다음 단계로 */
function playScene(def: ChapterDefinition, state: GameState, arc: StoryArcDef, st: ArcState, stage: ArcStageDef, lines: Line[]): void {
  const params = sceneParams(def, state, arc, stage);
  pushScene(lines, stage.text!, params);
  applyEffects(ctxOf(def, state, arc), stage.effects);
  if (stage.chronicle) offerChronicle(state, stage.chronicle, def.balance.arcs.chronicleImportance, params);
  state.work.notable = true;
  advance(state, arc, st, 'scene', stage.flags, undefined);
}

/** 턴 정산에서 (관계 판정 전): 때가 된 턴 끝 장면 (at 'turnEnd'). 줄기 정의 순서로 모두 */
export function runArcTurnEnd(def: ChapterDefinition, state: GameState, lines: Line[]): void {
  for (const arc of def.arcs) {
    const st = state.arcs[arc.id];
    if (!st || !stageReady(def, state, arc, st)) continue;
    const stage = findStage(arc, st.stage);
    if (stage.type === 'scene' && stage.at === 'turnEnd') playScene(def, state, arc, st, stage, lines);
  }
}

/** 한가운데 사건 자리의 줄기 후보 (계절 턴): 때가 된 사건 단계, 우선순위 순 (같으면 줄기 정의 순서) */
export function readyArcEvents(def: ChapterDefinition, state: GameState): StoryArcDef[] {
  if (state.work.turn.kind !== 'season') return [];
  const rank = def.balance.arcs.rank;
  return def.arcs
    .filter((arc) => {
      const st = state.arcs[arc.id];
      return !!st && stageReady(def, state, arc, st) && findStage(arc, st.stage).type === 'event';
    })
    .sort((a, b) => rank[a.kind] - rank[b.kind]);
}

/** 한가운데 자리를 고른 결과: 줄기 사건(arc 있음) 또는 이웃 사건(arc 없음, S2-e) */
export interface MidPick {
  arc?: Id;
  event: Id;
  actors: Record<string, Id>;
}

/** 한가운데 자리를 고른다: 이긴 줄기의 사건 (주인공을 hero로 묶음). 진 줄기는 밀리고, pushLimit를 넘으면 장면 변형으로 지나간다.
 *  room = 이번 철에 사건을 더 열 수 있는가 (없으면 때가 된 줄기는 모두 밀린다). bind = 사건 인물 묶기.
 *  neighbor = 이웃 사건 고르기 (S2-e §2.1): 계절 턴에 rank가 balance.arcs.rank.neighbor보다 높은(수가 작은) 줄기 다음, 낮은 줄기 앞에서
 *  한 번 부른다. 이웃 사건이 이기면 뒤의 줄기는 밀리고 work.arcsPushed에 적는다 */
export function pickArcEvent(
  def: ChapterDefinition,
  state: GameState,
  room: boolean,
  lines: Line[],
  bind: (eventId: Id, base: Record<string, Id>) => Record<string, Id> | undefined,
  neighbor?: () => { event: Id; actors: Record<string, Id> } | undefined,
): MidPick | undefined {
  const rank = def.balance.arcs.rank;
  const season = state.work.turn.kind === 'season';
  let won: MidPick | undefined;
  let neighborTried = false;
  const tryNeighbor = (): void => {
    neighborTried = true;
    if (!room || won || !season || !neighbor) return;
    const n = neighbor();
    if (n) won = n;
  };
  for (const arc of readyArcEvents(def, state)) {
    const st = state.arcs[arc.id]!;
    const stage = findStage(arc, st.stage);
    if (!neighborTried && rank[arc.kind] > rank.neighbor) tryNeighbor();
    if (room && !won) {
      const hero = heroOf(state, arc);
      const actors = bind(stage.event!, hero ? { hero } : {});
      if (actors) {
        won = { arc: arc.id, event: stage.event!, actors };
        continue;
      }
    }
    st.pushed += 1;
    if (won && won.arc === undefined) (state.work.arcsPushed ??= []).push({ arc: arc.id, by: won.event });
    if (st.pushed > def.balance.arcs.pushLimit && stage.passed) {
      pushScene(lines, stage.passed.text, sceneParams(def, state, arc, stage));
      applyEffects(ctxOf(def, state, arc), stage.passed.effects);
      state.work.notable = true;
      advance(state, arc, st, 'passed', [...(stage.flags ?? []), ...(stage.passed.flags ?? [])], stage.passed.next);
    }
  }
  if (!neighborTried) tryNeighbor();
  return won;
}

/** 줄기 사건의 선택지를 골랐다: 단계 깃발, 다음 단계 (선택지의 arcNext → 단계의 next → 배열 다음) */
export function arcEventChosen(def: ChapterDefinition, state: GameState, arcId: Id, optionId: Id, arcNext: Id | 'end' | undefined): void {
  const arc = findArc(def, arcId);
  const st = state.arcs[arcId];
  if (!st || st.ended) return;
  advance(state, arc, st, optionId, findStage(arc, st.stage).flags, arcNext);
}
