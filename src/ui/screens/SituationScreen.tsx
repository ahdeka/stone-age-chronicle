// 상황 화면 = 명령 화면 (B안 「부족의 땅」, S3-B-c-1: 땅 · 배치 · 패널 틀). docs/plan/s3-ui-b.md §2 · §7.
// 바탕은 땅 그림(LandMap, 화면 전체), 위에 상단 띠, 왼쪽 기둥(연구 · 세 길 / 불가의 회의 / 이번 계절의 상황),
// 오른쪽 기둥(명령판 / 큰 버튼). 패널 사이 가운데가 안전 영역이다(표식 · 장소 이름 · 경로 끝점, layout.ts · layout.test.ts).
// 페이지 스크롤 없음 — 안쪽 스크롤은 상황 글과 탭 판(사람들 · 기록)에만.
// 고르기는 명령판(CommandPanel, S3-B-c-2)에서 하고 큰 버튼이 보낸다. 월초 사건이 있으면 큰 버튼이 사건 화면(EventView)을 연다.
// 땅은 분위기: 명령 화면에서는 어둡고 흐리게 물러나 표식 · 글자가 떠 보이게 한다(계획 §7 가시성 원칙).
// 부족원 개인 기록(이름·나이·건강)은 엔진에만 둔다 (이름 있는 죽음·부상 서술에 쓴다).

import { useMemo, useRef, useState, type ReactNode } from 'react';
import {
  band,
  calendarDate,
  countBand,
  goalView,
  laborUnits,
  monthDef,
  personRole,
  present,
  researchClosed,
  seasonsLeft,
  seatRank,
  techView,
  totalKg,
  workingAdults,
  type ChapterDefinition,
  type Command,
  type GameState,
  type LandIcon,
} from '../../engine';
import type { Translator } from '../../i18n';
import { Caret } from '../components/bits';
import { decisionModel, type DecisionModel } from '../components/Decision';
import { Portrait } from '../components/SceneView';
import { TopBand } from '../b/TopBand';
import { LandMap, type PartyMark } from '../b/LandMap';
import { crewIcon, fogStages, landMarks, routeTarget } from '../b/landMarks';
import { layoutVars } from '../b/layout';
import { BigButton, Kicker, Medal, Panel, PointDots, Ring } from '../b/parts';
import { FaceIcon } from '../b/icons';
import { lineText, personText, personTitledText, shortDateText } from '../format';
import { typedLines, typeSchedule, useClock } from '../hooks/useClock';
import { useInView } from '../hooks/useInView';
import { useT } from '../i18n';
import { useMotion } from '../motion';
import { cellName, cellPct, workDur } from '../techText';
import { useTree } from '../tree';
import { useTight } from '../hooks/useTight';
import { CommandPanel } from './CommandPanel';
import { DecisionView } from './DecisionGate';
import { devEventOpen } from '../dev/stage';
import c from './command.module.css';
import v from './situation.module.css';
import u from '../ui.module.css';

interface Props {
  def: ChapterDefinition;
  state: GameState;
  send: (c: Command) => void;
  /** 탭 (사람들 · 기록). 주면 바깥(GameView)이 정한다 — 발전 나무 탭의 띠에서도 고를 수 있게 (S3-B-g-1) */
  tab?: SituationTab;
  onTab?: (t: SituationTab) => void;
}

export type SituationTab = 'situation' | 'people' | 'record';

export function SituationScreen({ def, state, send, tab: tabProp, onTab }: Props) {
  const tr = useT();
  const { mul } = useMotion();
  const brief = state.work.brief;
  const news = useMemo(() => (brief?.news ?? []).map((l) => lineText(tr, l)), [brief, tr]);
  // 월초 소식 타이핑은 예전 속도 그대로 (새 속도 표는 진행 화면에만, timing.ts)
  const sched = useMemo(() => typeSchedule(news, { startAt: 700 * mul, perChar: 32 * mul, gap: 500 * mul }), [news, mul]);
  // 소식 타이핑은 소식 글(바로 위의 머리글로 잰다)이 화면에 보일 때 시작한다
  const newsRef = useRef<HTMLHeadingElement>(null);
  const newsSeen = useInView(newsRef, state.turn);
  const clock = useClock(sched.end, `brief-${state.turn}`, { hold: !newsSeen });
  const typed = typedLines(news, sched, clock.elapsed, 32 * mul);
  const [tabOwn, setTabOwn] = useState<SituationTab>('situation');
  const tab = tabProp ?? tabOwn;
  const setTab = onTab ?? setTabOwn;

  // 시계가 그림마다 다시 그리므로 모델은 상태가 바뀔 때만 만든다 (C-1-1: 그림마다 새 후보 배열 → 명령판 후보 맞추기 effect가 매번 돌아 갱신 깊이 경고)
  const model = useMemo(() => decisionModel(tr, def, state), [tr, def, state]);
  // 월초 사건 팝업 (전략은 팝업 없이 명령판에서)
  // 개발용 ?event=1: 월초 사건 화면을 바로 연다 (캡처 · 측정)
  const [open, setOpen] = useState(devEventOpen);
  const tree = useTree();
  const tight = useTight();

  const season = monthDef(def, state).season;
  const marks = useMemo(() => landMarks(state, (brief?.news ?? []).map((n) => n.key), fogStages(def, state)), [def, state, brief]);
  const seasonTurn = state.work.turn.kind === 'season';
  const isPolicy = state.step === 'policy' && model?.plan;
  // 땅 위 경로: 명령판에서 고른 식량 · 큰 일
  const [food, setFood] = useState<string | undefined>();
  // 카드 판이 열린 동안 왼쪽 기둥을 숨긴다 (지우지 않음 — 닫으면 그대로, S3-C-1-1)
  const [cards, setCards] = useState(false);
  const cardsOpen = cards && !!isPolicy && tab === 'situation';
  const route = food ? routeTarget(def, food, state.caches[0]?.place) : null;
  // 고른 식량의 도착점에 무리 아이콘을 흐리게 — 아직 떠나지 않음 (S3-C-2-2, 계획 §4.2). 야영지 둘레 일은 없음
  const pendingParty: PartyMark | undefined =
    food && route && route !== '$camp' ? { text: tr.has(`policy.${food}.crewLabel`) ? tr.t(`policy.${food}.crewLabel`) : tr.t(`policy.${food}.name`), icon: crewIcon(def, food), pending: true } : undefined;

  return (
    <div className={c.screen} style={layoutVars()} data-screen="command" {...(tight ? { 'data-tight': '' } : {})} {...(model && !isPolicy && open ? { 'data-event-open': '' } : {})} {...(cardsOpen ? { 'data-cards-open': '' } : {})}>
      <LandMap state={state} season={season} def={def} reveal marks={marks} dim={tab !== 'situation'} quiet route={isPolicy ? route : null} {...(isPolicy && pendingParty && !cardsOpen ? { party: pendingParty } : {})} bare={!!model && !isPolicy && open} />
      <TopBand def={def} state={state} mode="live" tab={{ active: tab, onPick: (id) => setTab(id as SituationTab) }} />

      <div className={c.left} inert={cardsOpen}>
        <ResearchGoals def={def} state={state} tight={tight} />
        <Council def={def} state={state} tight={tight} />
        <Panel className={c.brief} label={tr.t(seasonTurn ? 'ui.cmd.brief.season' : 'ui.cmd.brief.month')}>
          <div className={c.briefScroll} onClick={clock.skip} data-brief="">
            <Kicker>{tr.t(seasonTurn ? 'ui.cmd.brief.season' : 'ui.cmd.brief.month')}</Kicker>
            <h1 ref={newsRef} className={c.headline}>
              {brief ? lineText(tr, brief.headline) : ''}
            </h1>
            <div className={c.news} aria-live="polite" data-news="">
              {typed.map((l, i) => (
                <p key={i}>
                  {l.text}
                  {l.typing && <Caret />}
                </p>
              ))}
            </div>
            {/* 위험 · 기회 줄 (예전 전략 팝업 머리 칩, S3-B-c-2): 늑대 무리 · 순록 떼 지나감 같은 이번 턴의 때 — 알약이 아니라 글 한 줄씩 */}
            {(brief?.chips.length ?? 0) > 0 && (
              <ul className={c.cues} data-cues="">
                {brief!.chips.map((ch, i) => (
                  <li key={i} className={ch.tone === 'warn' ? c.cueWarn : ch.tone === 'good' ? c.cueGood : undefined}>
                    {lineText(tr, ch)}
                  </li>
                ))}
              </ul>
            )}
            {/* 화면 읽기 프로그램에는 소식 전체를 바로 준다 */}
            <div className="visually-hidden">{news.join(' ')}</div>
          </div>
        </Panel>
      </div>

      <div className={c.right}>
        {model && isPolicy ? (
          <CommandPanel def={def} state={state} model={model} send={send} active={tab === 'situation' && !tree?.isOpen} hidden={tab !== 'situation'} onFood={setFood} onStage={setCards} boundSample={devBoundSample()} {...devPick(model)} />
        ) : (
          model && (
            <>
              <Panel className={c.waiting} label={tr.t(seasonTurn ? 'ui.cmd.title.season' : 'ui.cmd.title.month')}>
                <h2 className={c.commandTitle}>{tr.t(seasonTurn ? 'ui.cmd.title.season' : 'ui.cmd.title.month')}</h2>
                <p className={c.waitText}>{tr.t('ui.bar.eventPending')}</p>
              </Panel>
              <BigButton title={tr.t('ui.bar.decide')} sub={tr.t('ui.bar.eventPending')} onClick={() => setOpen(true)} />
            </>
          )
        )}
      </div>

      <TabSheet id="people" active={tab} label={tr.t('ui.tab.people')}>
        <PeopleCard def={def} state={state} />
      </TabSheet>
      <TabSheet id="record" active={tab} label={tr.t('ui.tab.record')}>
        <MemoryCard def={def} state={state} />
        <ChronicleCard def={def} state={state} />
        <LandCard def={def} state={state} />
      </TabSheet>

      {model && !isPolicy && <DecisionView def={def} state={state} model={model} open={open} setOpen={setOpen} send={send} />}
    </div>
  );
}

/**
 * 개발 모드에서만 (캡처 · 측정용, S3-C-1-1): ?pick=<전략 id>[,<전략 id>]면 그 카드들을 고른 상태로 마지막 카드의 칸 판을 연다.
 * ?cards=research|food|village면 카드 판을 그 칸으로 열어 둔다(?pick과 함께 쓰면 이쪽이 앞선다). 저절로 고른 것은 넣지 않는다
 */
function devPick(model: DecisionModel): { initialPicked?: string[]; initialStep?: string } {
  if (!import.meta.env.DEV || typeof window === 'undefined') return {};
  const q = new URLSearchParams(window.location.search);
  const chs = (q.get('pick') ?? '').split(',').filter(Boolean).map((id) => model.choices.find((c) => c.policyId === id)).filter((c): c is NonNullable<typeof c> => !!c?.group);
  const last = chs[chs.length - 1];
  const step = q.get('cards') ?? (last ? (last.group === 'major' ? 'food' : last.group) : undefined);
  return { ...(chs.length ? { initialPicked: chs.map((c) => c.id) } : {}), ...(step ? { initialStep: step } : {}) };
}

/** 개발 모드에서만: ?bound=1이면 명령판 "묶인 일" 줄에 보기 한 줄 (그 줄이 들어갈 높이를 재려고, 계획 §8.1) */
function devBoundSample(): boolean {
  return import.meta.env.DEV && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('bound') === '1';
}

/** 탭 판: 가운데 안전 영역에 겹쳐 뜬다. 고르지 않은 탭도 DOM에 두고 숨긴다(화면 읽기 · 렌더 시험) */
function TabSheet({ id, active, label, children }: { id: SituationTab; active: SituationTab; label: string; children: ReactNode }) {
  return (
    <div className={c.sheet} role="tabpanel" aria-label={label} hidden={active !== id} data-tabpanel={id}>
      <Panel className={c.sheetPanel}>{children}</Panel>
    </div>
  );
}

/** 왼쪽 위: 연구 다이얼 + 신석기로 가는 세 길 + 남은 기한 */
function ResearchGoals({ def, state, tight }: { def: ChapterDefinition; state: GameState; tight: boolean }) {
  const tr = useT();
  const view = techView(def, state);
  const target = view.research.target;
  const cell = target && target !== 'rest' ? view.cells.find((x) => x.id === target) : undefined;
  const pct = cell ? cellPct(cell) : 0;
  const closed = researchClosed(def, state);
  const head = closed ? tr.t('ui.cmd.research.closed') : target === 'rest' ? tr.t('ui.cmd.research.rest') : cell ? cellName(tr, cell.id) : tr.t('ui.cmd.research.none');
  const sub = cell ? tr.t('ui.cmd.research.left', { left: workDur(tr, Math.max(0, cell.work - cell.progress), view.rate, view.turnKind), pct }) : undefined;
  const goals = goalView(def, state);
  const left = seasonsLeft(def, state);
  const year = calendarDate(def, state, def.balance.monthLimit).year;
  const lastSeason = tr.t(`season.${monthDef(def, state, def.balance.monthLimit).season}`);
  return (
    <Panel className={c.research} label={tr.t('ui.cmd.research')}>
      <div className={c.researchHead}>
        <Ring pct={pct} size={tight ? 44 : 56} label={tr.t('ui.cmd.research.pct', { pct })}>
          <FaceIcon name="research" size={20} />
        </Ring>
        <div className={c.researchText}>
          <Kicker>{tr.t(cell ? 'ui.cmd.research.now' : 'ui.cmd.research')}</Kicker>
          <b className={c.researchName}>{head}</b>
          {sub && <span className={c.researchSub}>{sub}</span>}
        </div>
      </div>
      <div className={c.goalsHead}>
        <Kicker className={c.goalsKicker}>{tr.t('goals.era')}</Kicker>
        <span className={`${c.deadline} ${left <= 1 ? c.deadlineLast : ''}`} data-seasons-left={left}>
          {left <= 1 ? tr.t('ui.goal.deadline.last', { year, season: lastSeason }) : tr.t('ui.goal.deadline', { year, season: lastSeason, n: left })}
        </span>
      </div>
      {/* 세 길: 한 줄에 이름 + 다음 점 + 점 셋 (계획 §7). 과제 이름 · 켜진 수와 점마다 이름은 화면 읽기 · 풍선 글로 */}
      <ul className={c.goals}>
        {goals.map((g) => {
          const task = g.points >= 3 ? `${tr.t(`goal.${g.id}.task`)} · ${tr.t('ui.goal.done')}` : tr.t('ui.goal.task', { task: tr.t(`goal.${g.id}.task`), n: g.points });
          return (
            <li key={g.id} className={c.goal} title={task}>
              <span className={c.goalName}>{tr.t(`goal.${g.id}`)}</span>
              <span className={c.goalNext}>{g.points < 3 ? tr.t(`goal.${g.id}.short.${g.points + 1}`) : ''}</span>
              <PointDots on={g.points} label={tr.t('ui.goal.points', { n: g.points })} />
              <span className="visually-hidden">{task}</span>
              <ol className="visually-hidden">
                {[1, 2, 3].map((i) => (
                  <li key={i} {...(i === g.points + 1 ? { 'aria-current': 'step' as const } : {})}>
                    {tr.t(`goal.${g.id}.short.${i}`)}
                  </li>
                ))}
              </ol>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/** 불가의 회의: 조언자 넷(자리 순서). 메달을 누르면 그 조언자의 말 */
function Council({ def, state, tight }: { def: ChapterDefinition; state: GameState; tight: boolean }) {
  const tr = useT();
  const advisors = present(state)
    .filter((p) => p.advisor)
    .sort((a, b) => seatRank(def, a) - seatRank(def, b))
    .slice(0, 4);
  const advice = new Map(state.work.advice.map((a) => [a.personId, lineText(tr, a.line)]));
  const [said, setSaid] = useState<string | null>(null);
  const line = said ? advice.get(said) : undefined;
  const who = said ? state.people[said] : undefined;
  return (
    <Panel className={c.council} label={tr.t('ui.cmd.council')}>
      <Kicker>{tr.t('ui.cmd.council')}</Kicker>
      <div className={c.medals}>
        {advisors.map((p) => {
          const role = personRole(def, state, p);
          const hurt = p.ailments.length > 0;
          const has = advice.has(p.id);
          return (
            <button key={p.id} type="button" className={`${c.medalBtn} ${said === p.id ? c.medalOn : ''}`} onClick={() => setSaid(said === p.id ? null : p.id)} aria-pressed={said === p.id} disabled={!has}>
              <Medal seat={p.advisor?.seat} size={tight ? 38 : 46} hurt={hurt} say={has} label={personTitledText(tr, state, p, def)}>
                <Portrait seat={p.advisor?.seat} size={tight ? 34 : 42} ailing={hurt} label="" />
              </Medal>
              {/* 이름표 (2026-12-02): 이름을 크게, 그 아래 맡은 일을 작게 한 단어 (자리 데이터) */}
              <span className={c.medalWho}>
                <b className={c.medalName}>{personText(tr, state, p, def)}</b>
                {role && <span className={c.medalRole}>{tr.label(role.role)}</span>}
              </span>
            </button>
          );
        })}
      </div>
      {line && who && (
        <p className={c.said}>
          <b>{personText(tr, state, who, def)}</b> “{line}”
        </p>
      )}
    </Panel>
  );
}

/** 땅 정보의 선 아이콘 (화면 시안 Situation의 SVG, 이모지 금지) */
const LAND_ICONS: Record<LandIcon, string[]> = {
  terrain: ['M2 19 L8.5 9 L12 14 L15 10 L22 19 Z', 'M7 11.3 L8.5 9 L10 11.3'],
  climate: ['M9 5.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z', 'M9 2.5v1.5M9 14v1.5M2.5 9H4M3.9 3.9l1 1M13.1 4.9l1-1', 'M17 13v8M13.5 15l7 4M20.5 15l-7 4'],
  rain: ['M6.5 14.5a4 4 0 0 1 .6-8 5 5 0 0 1 9.6 1.4 3.3 3.3 0 0 1-.2 6.6Z', 'M8 18l-1 2.5M12 18l-1 2.5M16 18l-1 2.5'],
  river: ['M2 8c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0', 'M2 13c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0', 'M2 18c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0'],
  soil: ['M3 8h18M3 13h18M3 18h18', 'M6 10.5h.01M11 10.5h.01M16 15.5h.01M8 15.5h.01M18 10.5h.01'],
  danger: ['M12 3.5 L21.5 20 H2.5 Z', 'M12 10v4.5M12 17.2v.01'],
};

function LandCard({ def, state }: { def: ChapterDefinition; state: GameState }) {
  const tr = useT();
  const preset = def.presets.find((p) => p.id === state.presetId) ?? def.presets[0]!;
  const land = preset.presentation.land;
  return (
    <section className={c.sheetSection}>
      <div className={v.cardHead}>
        <h2 className={v.sheetTitle}>{tr.t(land.title)}</h2>
        <span className={`${u.muted} ${u.small}`}>{tr.t(land.subtitle)}</span>
      </div>
      <p className={`${v.landIntro} ${u.serif}`}>{tr.t(land.intro)}</p>
      <div className={v.facts}>
        {land.facts.map((f) => (
          <div key={f.label} className={`${v.fact} ${f.tone === 'warn' ? v.factWarn : ''}`}>
            <svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true" className={v.factIcon}>
              {LAND_ICONS[f.icon].map((d) => (
                <path key={d} className={u.icon} d={d} />
              ))}
            </svg>
            <div className={v.factText}>
              <span className={v.factLabel}>{tr.t(f.label)}</span>
              <span className={v.factValue}>{tr.t(f.value)}</span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** 사람들 탭: 인구 비율 · 일할 사람 · 아픈 사람 · 거처 · 가죽 */
function PeopleCard({ def, state }: { def: ChapterDefinition; state: GameState }) {
  const tr = useT();
  const people = present(state);
  const start = state.work.start;
  const adults = countBand(def, state, 'adult');
  const elders = countBand(def, state, 'elder');
  const children = countBand(def, state, 'child');
  const total = Math.max(1, adults + elders + children);
  const working = (b: 'adult' | 'elder') => people.filter((p) => band(def, state, p) === b && laborUnits(def, state, p) > 0).length;
  // 아픈 사람의 병 이름 (서로 다른 것만)
  const kinds = [...new Set(people.flatMap((p) => p.ailments.map((a) => a.kind)))].map((k) => tr.t(`ailment.${k}`));
  // 조언자 넷의 건강 · 말 (메달 아래에는 이름과 맡은 일만, 여기에 자세히)
  const advisors = people
    .filter((p) => p.advisor)
    .sort((a, b) => seatRank(def, a) - seatRank(def, b))
    .slice(0, 4);
  const advice = new Map(state.work.advice.map((a) => [a.personId, lineText(tr, a.line)]));
  return (
    <section className={c.sheetSection}>
      <div className={v.cardHead}>
        <h2 className={v.sheetTitle}>{tr.t('ui.people.title')}</h2>
        <span className={`${u.muted} ${u.small}`}>
          {tr.t('ui.people.line', {
            workers: start.workers,
            sick: start.sick,
            injured: start.injured,
            shelter: tr.t(`shelter.${state.shelter.kind}`),
            units: state.shelter.units,
            hides: state.stores.goods['hide'] ?? 0,
          })}
        </span>
      </div>
      <div className={v.mix}>
        <div className={v.mixBar} aria-hidden="true">
          <div className={v.mixAdult} style={{ width: `${(adults / total) * 100}%` }} />
          <div className={v.mixElder} style={{ width: `${(elders / total) * 100}%` }} />
          <div className={v.mixChild} style={{ width: `${(children / total) * 100}%` }} />
        </div>
        <div className={v.mixText}>
          <span>
            <b className={v.inkAdult}>{tr.t('ui.people.adults', { n: adults })}</b> {tr.t('ui.people.adultsWork', { n: workingAdults(def, state) })}
          </span>
          <span>
            <b className={v.inkElder}>{tr.t('ui.people.elders', { n: elders })}</b> {tr.t('ui.people.eldersWork', { n: working('elder') })}
          </span>
          <span>
            <b className={v.inkChild}>{tr.t('ui.people.children', { n: children })}</b>
          </span>
          {kinds.length > 0 && <span className={v.inkWarn}>{tr.t('ui.people.ailments', { n: start.sick + start.injured, what: kinds.join(', ') })}</span>}
        </div>
      </div>
      <div className={v.people}>
        {advisors.map((p) => {
          const elder = band(def, state, p) === 'elder';
          const health = p.ailments.length > 0 ? p.ailments.map((a) => tr.t(`ailment.${a.kind}`)).join(', ') : tr.t('ui.state.healthy');
          const line = advice.get(p.id);
          return (
            <div key={p.id} className={v.person}>
              <Portrait seat={p.advisor?.seat} ailing={p.ailments.length > 0} label={personTitledText(tr, state, p, def)} />
              <div className={v.personText}>
                <span className={v.personState}>
                  {personText(tr, state, p, def)} · {elder ? `${tr.t('ui.state.elder')} · ` : ''}
                  {health}
                </span>
                {line && <span className={`${v.personLine} ${u.serif}`} data-quote>“{line}”</span>}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** "아직 남은 일": 묻어 둔 고기, 기다리는 손님, 단서 (이달의 결과에도 한 줄로 보인다) */
export function memoryItems(tr: Translator, def: ChapterDefinition, state: GameState): string[] {
  const stale = def.balance.cache.staleAfterMonths;
  const items: string[] = [];
  for (const x of state.caches) {
    items.push(
      state.month - x.checkedMonth < stale
        ? tr.t('brief.cache.known', { place: tr.t(`place.${x.place}`), kg: Math.round(totalKg(x.lots)) })
        : tr.t('brief.cache.unknown', { place: tr.t(`place.${x.place}`) }),
    );
  }
  for (const x of state.scheduled) if (tr.has(`event.${x.event}.memo`)) items.push(tr.t(`event.${x.event}.memo`));
  for (const x of state.clues) items.push(tr.t(`clue.${x.id}`));
  return items;
}

function MemoryCard({ def, state }: { def: ChapterDefinition; state: GameState }) {
  const tr = useT();
  const items = memoryItems(tr, def, state);
  return (
    <section className={c.sheetSection}>
      <h2 className={v.sheetTitle}>{tr.t('ui.memory')}</h2>
      {items.length === 0 ? (
        <p className={`${v.memoryEmpty} ${u.muted}`}>{tr.t('ui.memory.empty')}</p>
      ) : (
        <ul className={v.memory}>
          {items.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ChronicleCard({ def, state }: { def: ChapterDefinition; state: GameState }) {
  const tr = useT();
  const entries = state.chronicle.slice(-4).reverse();
  return (
    <section className={c.sheetSection}>
      <h2 className={v.sheetTitle}>{tr.t('ui.chronicle')}</h2>
      {entries.map((x, i) => (
        <p key={i} className={`${v.chron} ${u.serif}`}>
          <span className={v.chronMonth}>{tr.t('ui.chronicle.month', { date: shortDateText(tr, def, state, x.month) })}</span> {lineText(tr, x)}
        </p>
      ))}
    </section>
  );
}
