// 개발 모드에서만 (캡처 · 측정용). 빌드에서는 늘 꺼져 있다.
// - ?stage=early|mid|late (S3-B-d-1): ?go=1과 함께 쓰면 첫 턴의 명령을 보내고(?pick=<전략 id>가 있으면 그 전략) 그 단계 보고가
//   생길 때까지 결정을 첫 선택지로 넘긴 뒤, 진행 화면을 그 단계에 세워 둔다: 자동 진행 멈춤 · 결정 팝업 저절로 열지 않음.
// - ?turns=N (S3-B-d-2): 그 전에 N턴을 끝까지 보낸다(명령은 첫 식량 전략, 결정은 첫 선택지). year2_spring에서 여름 · 가을을 볼 때.
// - ?fill=N (S3-B-d-2): 진행 화면의 단계마다 서술을 N자 시험 글 한 문단으로 바꾼다(1366×650에서 지금 단계가 다 보이는지 잴 때).
// - ?event=1 (S3-B-e): 기다리는 결정(중순 사건 · 월초 사건 · 남은 고기)이 있으면 사건 화면을 바로 연다(?stage=로 세워 둔 때도).
// - ?tree=<칸 id>|1 (S3-B-g-1): 발전 나무 탭을 처음부터 연다.
// - ?save=<파일 이름> (S3-B-g-1): docs/playtest/의 세이브를 열어 바로 게임.
// - ?at=<턴> (2026-12-08): ?save=와 함께 쓰면 그 세이브의 명령 기록을 처음부터 다시 넣어 그 턴의 정산판에 세운다(장부 겹침 재현용).
//   ?at=<턴>:plan이면 그 턴의 명령 화면(땅 그림)에 세운다. ?goods=<물자 id>:<수>를 더하면 그 정산에 물자 장부 줄을 넣고, ?wide=1은 정산판 장부를 넓은 장부로 (가장 긴 줄 조합 측정).
// - ?research=<칸 id> (S3-B-g-1): 연구 목표를 그 칸으로.
// - ?stage=result (S3-B-f): 첫 턴을 정산까지 돌려 정산판에 세운다(결정은 첫 선택지).
// - ?kill=<사람 id>[:<까닭 id>][,<사람 id>[:<까닭 id>]…] (S3-B-f, 여러 사람은 g-1): ?turns 뒤, 첫 턴의 명령 전에 그 사람을 죽인다(디버그 명령) — 족장 자리 빔 · 사람 칸 캡처용.
//   까닭(`cause.<id>` 문자열이 있는 것: hunger · cold · hunt · bear …)을 주면 디버그 까닭을 그 까닭으로 바꿔 적는다(화면에 "디버그"가 보이지 않게, f-2).
//   엔진은 그대로 — 개발용 상태 고치기다.
// - ?year=1 (S3-B-g-2): ?stage=result로 1년차 2월 정산판에 세웠을 때 넘어가기 화면을 바로 연다.
// - ?tab=people|record (S3-B-g-2): 상황 화면의 그 탭을 처음부터 (캡처용).
// - ?intro=1 (S3-B-g-2): ?go=1 대신 서막부터 (새 판, ?preset · ?seed는 같음).
// - ?title=1 (S3-B-g-2): ?save=와 함께 쓰면 그 세이브를 "이어 할 판"으로 두고 시작 화면을 연다.
// - ?force=<사건 id> (S3-C-3): ?turns · ?kill 뒤 첫 턴의 명령 전에 그 사건을 월초 사건으로 띄운다(디버그 forceEvent, 줄기 사건은 그 자리 사람을 주인공으로 묶음).
//   ?event=1과 함께 쓰면 사건 화면을 바로 연다 — 사건 무게 셋 캡처 · 측정용. ?stage와는 함께 쓰지 않는다.
// - ?ending=<결말 id> (S3-B-g-2): 판을 그 결말로 끝난 상태로 바꿔 결말 화면을 바로 연다(?save=와 함께 쓰면 그 판의 연대기로). 개발용 상태 고치기.

import { commonStrings, getChapter } from '../../data/registry';
import { applyCommand, createGame, deserialize, reduce, type ChapterDefinition, type GameState } from '../../engine';
import { createTranslator } from '../../i18n';
import { decisionModel } from '../components/Decision';

type Stage = 'early' | 'mid' | 'late' | 'result';

const param = (k: string): string | null => (import.meta.env.DEV && typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get(k) : null);

export function devStage(): Stage | null {
  const v = param('stage');
  return v === 'early' || v === 'mid' || v === 'late' || v === 'result' ? v : null;
}

/** ?event=1: 사건 화면을 바로 연다 */
export function devEventOpen(): boolean {
  return param('event') === '1';
}

/** ?force=<사건 id>: 명령 화면 턴이면 그 사건을 월초 사건으로 띄운다 (개발용 디버그 명령). 못 띄우면 그대로 */
export function devForceEvent(def: ChapterDefinition, s: GameState): GameState {
  const id = param('force');
  if (!id || s.step !== 'policy') return s;
  const r = reduce(def, s, { type: 'debug', debug: { op: 'forceEvent', eventId: id } });
  if (r.error) {
    console.warn(`?force=${id}: ${r.error}`);
    return s;
  }
  // 줄기 사건은 엔진이 주인공(hero = 줄기 자리에 앉은 사람)을 묶어 연다 — 강제로 열면 묶이지 않으므로 같은 규칙으로 묶는다 (render.test와 같음)
  const arc = (def.arcs ?? []).find((a) => a.stages.some((st) => st.event === id));
  const d = r.state.work.decision;
  if (arc?.seat && d?.kind === 'event' && !d.actors['hero']) {
    const hero = Object.values(r.state.people).find((p) => p.alive && !p.departed && p.advisor?.seat === arc.seat);
    if (hero) d.actors['hero'] = hero.id;
  }
  return r.state;
}

/** ?fill=N: 단계마다 N자 시험 글 (없으면 null) */
export function devFill(): number | null {
  const n = Number(param('fill'));
  return Number.isFinite(n) && n > 0 ? Math.min(2000, Math.floor(n)) : null;
}

/** ?bondfill=N: 정산판 관계 줄 끝에 N자 시험 글 (접힘 · 펼치기 측정, S3-C-1-2) */
export function devBondFill(): number | null {
  const n = Number(param('bondfill'));
  return Number.isFinite(n) && n > 0 ? Math.min(600, Math.floor(n)) : null;
}

/** ?bondopen=1: 정산판 관계 줄을 펼친 채 연다 (넘칠 때만 펼침 칸이 보인다) */
export function devBondOpen(): boolean {
  return param('bondopen') === '1';
}

/** ?turns=N: 먼저 끝까지 보낼 턴 수 */
export function devTurns(): number {
  const n = Number(param('turns'));
  return Number.isFinite(n) && n > 0 ? Math.min(40, Math.floor(n)) : 0;
}

const FILL_UNIT = '사냥꾼들은 새벽에 강을 따라 올라가 젖은 모래에 찍힌 발자국을 살폈다. ';

/** N자 시험 글 (띄어쓰기 포함 글자 수) */
export function fillText(n: number): string {
  let s = '';
  while (s.length < n) s += FILL_UNIT;
  return s.slice(0, n).trimEnd();
}

const stageIndex = (s: GameState, stage: Stage) => s.work.reports.findIndex((r) => r.slot === (stage === 'result' ? 'settlement' : stage));

/** 첫 턴을 그 단계까지 돌린다 (명령 · 결정은 화면 모델과 같은 길로). stage가 없으면 다음 명령 앞에서 멈춘다 */
export function devPlayTo(def: ChapterDefinition, s0: GameState, stage: Stage | null, turns = 0): GameState {
  const tr = createTranslator([commonStrings.ko, getChapter(s0.chapterId)!.strings.ko], { tribe: s0.tribeName ?? '' });
  let s = s0;
  const step = (cmd: Parameters<typeof reduce>[2]) => {
    const r = reduce(def, s, cmd);
    if (r.error) throw new Error(r.error);
    s = r.state;
  };
  const decideFirst = () => {
    const m = decisionModel(tr, def, s)!;
    const ch = m.choices.find((c) => !c.disabled) ?? m.choices[0]!;
    step(m.command(ch.id));
  };
  const sendPlan = (usePick: boolean) => {
    const m = decisionModel(tr, def, s)!;
    const plan = m.plan!;
    const id = usePick ? param('pick') : null;
    // 고를 전략: ?pick, 없으면 첫 식량 전략
    const ch = (id ? m.choices.find((c) => c.policyId === id) : undefined) ?? m.choices.find((c) => c.group === 'food' && !c.disabled);
    const picked = ch?.group ? (ch.group === 'major' ? [ch.id] : [...plan.initial.filter((x) => m.choices.find((c) => c.id === x)?.group !== ch.group), ch.id]) : plan.initial;
    step(plan.command(picked));
  };
  // 먼저 보낼 턴들
  const until = s.turn + turns;
  for (let guard = 0; guard < turns * 20 && s.turn < until && s.step !== 'ended'; guard++) {
    if (s.step === 'policy') sendPlan(false);
    else if (s.step === 'decision') decideFirst();
    else if (s.step === 'settlement') step({ type: 'nextMonth' });
  }
  // 여러 사람: ?kill=bar:hunt,tir:hunger (g-1). 한 사람씩 죽이고 바로 까닭을 바꿔 적는다
  for (const one of (param('kill') ?? '').split(',')) {
    const [kill, cause] = one.trim().split(':');
    if (!kill || !s.people[kill] || !s.people[kill]!.alive) continue;
    step({ type: 'debug', debug: { op: 'kill', personId: kill } });
    if (cause && tr.has(`cause.${cause}`)) s = retagDeath(s, kill, cause);
  }
  if (!stage) return s;
  for (let guard = 0; guard < 20; guard++) {
    if (s.step === 'policy') sendPlan(true);
    else if (s.step === 'decision' && stageIndex(s, stage) < 0) decideFirst();
    else break;
  }
  return s;
}

/** 디버그로 죽인 사람의 까닭을 바꿔 적는다 (개발용): 사람의 cause, 죽음 알림의 what, 줄 · 연대기의 'cause.debug', 결속 출처 'death.debug' */
export function retagDeath(s0: GameState, personId: string, cause: string): GameState {
  const s = structuredClone(s0);
  const walk = (x: unknown): unknown => {
    if (x === 'cause.debug') return `cause.${cause}`;
    if (Array.isArray(x)) return x.map(walk);
    if (x && typeof x === 'object') {
      const o = x as Record<string, unknown>;
      for (const k of Object.keys(o)) o[k] = walk(o[k]);
      if (o['kind'] === 'death' && o['personId'] === personId && o['what'] === 'debug') o['what'] = cause;
    }
    return x;
  };
  walk(s.work);
  walk(s.chronicle);
  const p = s.people[personId];
  if (p?.cause === 'debug') p.cause = cause;
  const by = s.work.cohesionBy;
  if (by && by['death.debug'] !== undefined) {
    by[`death.${cause}`] = (by[`death.${cause}`] ?? 0) + by['death.debug']!;
    delete by['death.debug'];
  }
  return s;
}

/** 진행 화면이 처음 보일 보고 번호 */
export function devStageView(s: GameState): { turn: number; index: number } | null {
  const stage = devStage();
  // 정산판은 GameView가 마지막 보고로 고른다
  if (!stage || stage === 'result') return null;
  const i = stageIndex(s, stage);
  return i >= 0 ? { turn: s.turn, index: i } : null;
}

/** ?tree=<칸 id> 또는 ?tree=1 (S3-B-g-1): 발전 나무 탭을 처음부터 연다 (칸 id면 그 칸을 본다) */
export function devTreeFocus(): { focus?: string } | null {
  const v = param('tree');
  if (!v) return null;
  return v === '1' ? {} : { focus: v };
}

/**
 * ?save=<파일 이름> (S3-B-g-1): docs/playtest/의 세이브를 열어 바로 게임 (마이그레이션은 엔진 deserialize 그대로).
 * 개발 서버가 저장소 파일을 그대로 내주므로 같은 주소에서 동기로 읽는다. 파일 이름만 받는다(폴더 밖은 읽지 않음)
 */
export function devSaveState(): GameState | null {
  const name = param('save');
  if (!name || !/^[\w.-]+\.json$/.test(name)) return null;
  try {
    const x = new XMLHttpRequest();
    x.open('GET', `/docs/playtest/${name}`, false);
    x.send();
    if (x.status !== 200) return null;
    const r = deserialize(x.responseText, (id) => getChapter(id)?.definition);
    if (!r.ok) return null;
    const [turn, where] = (param('at') ?? '').split(':');
    const at = Number(turn);
    return at > 0 ? replayTo(r.state, at, where === 'plan' ? 'policy' : 'settlement') : r.state;
  } catch {
    return null;
  }
}

/** ?at=<턴>[:plan]: 세이브의 명령 기록을 처음부터 넣어 그 턴의 정산 단계(:plan이면 명령 단계)에서 멈춘다 (닿지 못하면 끝까지 간 상태) */
function replayTo(saved: GameState, turn: number, stop: 'policy' | 'settlement'): GameState {
  const def = getChapter(saved.chapterId)?.definition;
  if (!def) return saved;
  const s = createGame(def, { seed: saved.seed, presetId: saved.presetId, tribeName: saved.tribeName });
  for (const cmd of saved.commands.list) {
    if (s.turn === turn && s.step === stop) break;
    if (applyCommand(def, s, cmd)) break;
  }
  return addGoods(s);
}

/**
 * ?goods=<물자 id>:<수>[,…] (2026-12-08): ?at=로 세운 정산에 그 물자의 장부 줄을 더한다(남은 값도 그만큼) — 이름이 긴 물자를
 * 큰 수의 턴에 넣어 장부의 가장 긴 줄 조합을 재는 개발용 상태 고치기. 엔진은 그대로
 */
function addGoods(s: GameState): GameState {
  const spec = param('goods');
  const settle = s.work.reports.find((x) => x.slot === 'settlement');
  if (!spec || !settle) return s;
  for (const part of spec.split(',')) {
    const [id, n] = part.split(':');
    const delta = Number(n);
    if (!id || !Number.isFinite(delta) || delta === 0) continue;
    settle.rows = [...(settle.rows ?? []), { res: id, source: 'row.other', delta }];
    s.stores.goods[id] = (s.stores.goods[id] ?? 0) + delta;
  }
  return s;
}

/** ?wide=1 (2026-12-08): 정산판 장부를 경고 줄 수와 상관없이 넓은 장부(두 줄 묶음)로 — 가장 좁은 장부 칸을 잴 때 */
export function devWideLedger(): boolean {
  return param('wide') === '1';
}

/** ?research=<칸 id> (S3-B-g-1): 연구 목표를 그 칸으로 (setResearch 명령, 명령 단계에서만) — 길이 긴 목표 캡처용 */
export function devResearch(def: ChapterDefinition, s: GameState): GameState {
  const id = param('research');
  if (!id || s.step !== 'policy') return s;
  const r = reduce(def, s, { type: 'setResearch', target: id });
  return r.error ? s : r.state;
}

/** ?ending=<결말 id> (S3-B-g-2): 장에 있는 결말 id만 */
function devEndingId(def: ChapterDefinition): string | null {
  const id = param('ending');
  return id && def.content.endings.some((e) => e.id === id) ? id : null;
}

/** 결말 화면을 처음부터 열까 (GameView) */
export function devEndingOpen(): boolean {
  return param('ending') !== null;
}

/** 판을 그 결말로 끝난 상태로 (개발용 상태 고치기, 결말 화면 캡처 · 측정용) */
export function devEnding(def: ChapterDefinition, s0: GameState): GameState {
  const id = devEndingId(def);
  if (!id) return s0;
  const s = structuredClone(s0);
  const e = def.content.endings.find((x) => x.id === id)!;
  s.step = 'ended';
  s.ending = { id, kind: e.kind, month: s.month };
  return s;
}

/** ?year=1 (S3-B-g-2): 넘어가기 화면을 바로 연다 (GameView가 1년차 2월 정산일 때만 쓴다) */
export function devYearOpen(): boolean {
  return param('year') === '1';
}

/** ?title=1 (S3-B-g-2): 시작 화면부터 (?save=의 판은 이어 할 판으로) */
export function devTitle(): boolean {
  return param('title') === '1';
}

/** ?intro=1 (S3-B-g-2): 서막부터 */
export function devIntro(): boolean {
  return param('intro') === '1';
}

/** ?tab=people|record (S3-B-g-2): 상황 화면 탭을 처음부터 */
export function devSituationTab(): 'people' | 'record' | null {
  const v = param('tab');
  return v === 'people' || v === 'record' ? v : null;
}

/** ?fogfrom=<장소>:<단계>[,…] (S3-C-2-3): 상황 화면 안개 기억이 없을 때 "지난번에 보인 단계"로 넣는다 — 걷힘 연출 재기 · 캡처용 */
export function devFogFrom(): Record<string, string> {
  const v = param('fogfrom');
  if (!v) return {};
  return Object.fromEntries(v.split(',').map((x) => x.split(':') as [string, string]).filter(([a, b]) => a && b));
}

// - ?ui=0.75 (S3-C-2-3, §8.1 시험): 앱 전체를 그 배율(0.5~1)로 보인다 — 브라우저 확대 75%와 같게.
//   CSS zoom · rem으로는 미디어 쿼리(낮은 화면 760px · 너비 단계)와 matchMedia(useTight)가 실제 창을 보므로 맞지 않는다.
//   그래서 창 크기 ÷ 배율의 iframe(같은 주소 + uiframe=1)을 열고 transform으로 줄인다: 안쪽의 뷰포트 · dvh · 미디어 쿼리 · measure가
//   브라우저 확대와 같다. &uicards=1이면 iframe 안에서 카드 판 내용만 1 ÷ 배율로 키워 100%로 보인다. 설정에는 없다(기본 100%).
export function devUiScale(): number | null {
  const v = Number(param('ui'));
  return Number.isFinite(v) && v >= 0.5 && v < 1 ? v : null;
}
export const devUiFrame = (): boolean => param('uiframe') === '1';
export const devUiCards = (): boolean => param('uicards') === '1';
