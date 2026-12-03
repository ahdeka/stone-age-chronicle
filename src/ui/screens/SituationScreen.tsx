// 상황 화면 = 명령 화면 (B안 「부족의 땅」, S3-B-c-1: 땅 · 배치 · 패널 틀). docs/plan/s3-ui-b.md §2 · §7.
// 바탕은 땅 그림(LandMap, 화면 전체), 위에 상단 띠, 왼쪽 기둥(연구 · 세 길 / 불가의 회의 / 이번 계절의 상황),
// 오른쪽 기둥(명령판 / 큰 버튼). 패널 사이 가운데가 안전 영역이다(표식 · 장소 이름 · 경로 끝점, layout.ts · layout.test.ts).
// 페이지 스크롤 없음 — 안쪽 스크롤은 상황 글과 탭 판(사람들 · 기록)에만.
// c-1에서는 명령판이 지금 고른 것을 보여 주는 틀뿐이고, 고르는 일은 큰 버튼이 여는 전략 팝업에서 한다(c-2에서 명령판으로 옮긴다).
// 부족원 개인 기록(이름·나이·건강)은 엔진에만 둔다 (이름 있는 죽음·부상 서술에 쓴다).

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  band,
  calendarDate,
  countBand,
  foodDays,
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
import { decisionModel, DecisionPopup, hungerNow, turnUseText, winterChip } from '../components/Decision';
import { ChipView, type Chip } from '../components/DecisionSheet';
import { Portrait } from '../components/SceneView';
import { TopBand } from '../b/TopBand';
import { LandMap } from '../b/LandMap';
import { landMarks } from '../b/landMarks';
import { layoutVars } from '../b/layout';
import { BigButton, Diamond, Kicker, Medal, Panel, PointDots, Ring } from '../b/parts';
import { FaceIcon } from '../b/icons';
import { dateText, lineText, personText, personTitledText, shortDateText } from '../format';
import { typedLines, typeSchedule, useClock } from '../hooks/useClock';
import { useInView } from '../hooks/useInView';
import { useT } from '../i18n';
import { useMotion } from '../motion';
import { cellName, cellPct, workDur } from '../techText';
import c from './command.module.css';
import v from './situation.module.css';
import u from '../ui.module.css';

interface Props {
  def: ChapterDefinition;
  state: GameState;
  send: (c: Command) => void;
}

export type SituationTab = 'situation' | 'people' | 'record';

export function SituationScreen({ def, state, send }: Props) {
  const tr = useT();
  const { mul, settings } = useMotion();
  const brief = state.work.brief;
  const news = useMemo(() => (brief?.news ?? []).map((l) => lineText(tr, l)), [brief, tr]);
  // 월초 소식 타이핑은 예전 속도 그대로 (새 속도 표는 진행 화면에만, timing.ts)
  const sched = useMemo(() => typeSchedule(news, { startAt: 700 * mul, perChar: 32 * mul, gap: 500 * mul }), [news, mul]);
  // 소식 타이핑은 소식 글(바로 위의 머리글로 잰다)이 화면에 보일 때 시작한다
  const newsRef = useRef<HTMLHeadingElement>(null);
  const newsSeen = useInView(newsRef, state.turn);
  const clock = useClock(sched.end, `brief-${state.turn}`, { hold: !newsSeen });
  const typed = typedLines(news, sched, clock.elapsed, 32 * mul);
  const [tab, setTab] = useState<SituationTab>('situation');

  const model = decisionModel(tr, def, state);
  const [open, setOpen] = useState(false);
  const [autoDone, setAutoDone] = useState<number | null>(null);
  useEffect(() => {
    if (clock.done && settings.autoOpenPlan && autoDone !== state.turn && model) {
      setOpen(true);
      setAutoDone(state.turn);
    }
  }, [clock.done, settings.autoOpenPlan, autoDone, state.turn, model]);

  const season = monthDef(def, state).season;
  const marks = useMemo(() => landMarks(state, (brief?.news ?? []).map((n) => n.key)), [state, brief]);
  const seasonTurn = state.work.turn.kind === 'season';
  const isPolicy = state.step === 'policy';

  return (
    <div className={c.screen} style={layoutVars()} data-screen="command">
      <LandMap state={state} season={season} marks={marks} dim={tab !== 'situation'} />
      <TopBand def={def} state={state} mode="live" tab={{ active: tab, onPick: (id) => setTab(id as SituationTab) }} />

      <div className={c.left}>
        <ResearchGoals def={def} state={state} />
        <Council def={def} state={state} />
        <Panel className={c.brief} label={tr.t(seasonTurn ? 'ui.cmd.brief.season' : 'ui.cmd.brief.month')}>
          <div className={c.briefScroll} onClick={clock.skip}>
            <Kicker>{tr.t(seasonTurn ? 'ui.cmd.brief.season' : 'ui.cmd.brief.month')}</Kicker>
            <h1 ref={newsRef} className={c.headline}>
              {brief ? lineText(tr, brief.headline) : ''}
            </h1>
            <div className={c.news} aria-live="polite">
              {typed.map((l, i) => (
                <p key={i}>
                  {l.text}
                  {l.typing && <Caret />}
                </p>
              ))}
            </div>
            {/* 화면 읽기 프로그램에는 소식 전체를 바로 준다 */}
            <div className="visually-hidden">{news.join(' ')}</div>
          </div>
        </Panel>
      </div>

      <div className={c.right}>
        <CommandFrame def={def} state={state} />
        {model && (
          <BigButton
            title={isPolicy ? tr.t('ui.bar.open') : tr.t('ui.bar.decide')}
            sub={isPolicy ? tr.t('ui.cmd.sub', { date: dateText(tr, def, state) }) : tr.t('ui.bar.eventPending')}
            onClick={() => setOpen(true)}
          />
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

      {model && <DecisionPopup model={model} open={open} setOpen={setOpen} send={send} bar={false} />}
    </div>
  );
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
function ResearchGoals({ def, state }: { def: ChapterDefinition; state: GameState }) {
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
        <Ring pct={pct} size={56} label={tr.t('ui.cmd.research.pct', { pct })}>
          <FaceIcon name="research" size={20} />
        </Ring>
        <div className={c.researchText}>
          <Kicker>{tr.t(cell ? 'ui.cmd.research.now' : 'ui.cmd.research')}</Kicker>
          <b className={c.researchName}>{head}</b>
          {sub && <span className={c.researchSub}>{sub}</span>}
        </div>
      </div>
      <div className={c.goalsHead}>
        <Kicker>{tr.t('goals.era')}</Kicker>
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
function Council({ def, state }: { def: ChapterDefinition; state: GameState }) {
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
              <Medal seat={p.advisor?.seat} size={46} hurt={hurt} say={has} label={personTitledText(tr, state, p, def)}>
                <Portrait seat={p.advisor?.seat} size={42} ailing={hurt} label="" />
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

/** 오른쪽: 명령판 틀 (c-1). 칸 셋의 머리와 지금 고른 것 · 이번 턴 쓰는 양. 고르기는 전략 팝업(큰 버튼) */
function CommandFrame({ def, state }: { def: ChapterDefinition; state: GameState }) {
  const tr = useT();
  const seasonTurn = state.work.turn.kind === 'season';
  const view = techView(def, state);
  const target = view.research.target;
  const closed = researchClosed(def, state);
  const research = closed ? tr.t('ui.cmd.research.closed') : target === 'rest' ? tr.t('ui.cmd.research.rest') : target ? cellName(tr, target) : tr.t('ui.cmd.research.none');
  const rows: { id: string; icon: string; tone: 'growth' | 'accent' | 'water'; label: string; value: string }[] = [
    { id: 'research', icon: 'research', tone: 'growth', label: tr.t('ui.cmd.research'), value: research },
    { id: 'food', icon: 'food', tone: 'accent', label: tr.t('ui.cmd.food'), value: tr.t('ui.cmd.pickInPopup') },
    { id: 'village', icon: 'village', tone: 'water', label: tr.t('ui.cmd.village'), value: tr.t('ui.cmd.pickInPopup') },
  ];
  return (
    <Panel className={c.command} label={tr.t(seasonTurn ? 'ui.cmd.title.season' : 'ui.cmd.title.month')}>
      <h2 className={c.commandTitle}>{tr.t(seasonTurn ? 'ui.cmd.title.season' : 'ui.cmd.title.month')}</h2>
      <ul className={c.slots}>
        {rows.map((r) => (
          <li key={r.id} className={c.slot} data-slot={r.id}>
            <Diamond size={40} state="open" tone={r.tone}>
              <FaceIcon name={r.icon} size={16} />
            </Diamond>
            <span className={c.slotText}>
              <span className={c.slotLabel}>{r.label}</span>
              <b className={c.slotValue}>{r.value}</b>
            </span>
          </li>
        ))}
      </ul>
      <SituationNotes def={def} state={state} />
    </Panel>
  );
}

/** 이번 턴 쓰는 양 · 지금 저장분(S1-e), 겨울 준비(S1-d B1), 굶은 날(B7). 누르면 계산 줄 · 규칙 줄 */
function SituationNotes({ def, state }: { def: ChapterDefinition; state: GameState }) {
  const tr = useT();
  const chips: Chip[] = [
    { text: turnUseText(tr, def, state), tone: 'normal' },
    { text: tr.t('ui.use.stores', { kg: Math.round(totalKg(state.stores.food)), days: Math.floor(foodDays(def, state)), wood: Math.round(state.stores.firewood) }), tone: 'normal' },
  ];
  const winter = winterChip(tr, def, state);
  if (winter) chips.push(winter);
  const h = hungerNow(state);
  if (h >= 1) {
    const r = def.balance.ration;
    const rule = state.work.turn.kind === 'season' ? tr.t('ui.village.hunger.rule', { full: r.recoverPerPhase, chosen: r.chosenRecoverPerPhase }) : tr.t('ui.sit.hunger.rule.month', { full: r.recoverPerPhase });
    chips.push({ text: tr.t('ui.sit.hunger.now', { n: Math.round(h) }), tone: 'warn', detail: [rule] });
  }
  return (
    <div className={c.notes} data-situation-notes="">
      {chips.map((x) => (
        <ChipView key={x.text} c={x} />
      ))}
    </div>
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
        <h2 className={u.h2}>{tr.t(land.title)}</h2>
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
        <h2 className={u.h2}>{tr.t('ui.people.title')}</h2>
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
                {line && <span className={`${v.personLine} ${u.serif}`}>“{line}”</span>}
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
      <h2 className={u.h2accent}>{tr.t('ui.memory')}</h2>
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
      <h2 className={u.h2accent}>{tr.t('ui.chronicle')}</h2>
      {entries.map((x, i) => (
        <p key={i} className={`${v.chron} ${u.serif}`}>
          <span className={v.chronMonth}>{tr.t('ui.chronicle.month', { date: shortDateText(tr, def, state, x.month) })}</span> {lineText(tr, x)}
        </p>
      ))}
    </section>
  );
}
