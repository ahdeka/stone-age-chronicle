// 사건 화면 (B안 「부족의 땅」, S3-B-e-1). docs/plan/s3-ui-b.md §2 EventView · §2.2 사건 · §7 사건 · §7.2.
// 결정 팝업(DecisionPopup, S3-B-e-2에 지움)을 대신한다. 사건 · 계승(후보 메달) · 애도 · 남은 고기 처리 · 첫 갈래(선물 출처 줄)가 모두 이 화면이다. 땅 바탕(물러난 상태) 위 화면이고 상단 띠는 그대로 둔다 — 부르는 화면(진행 · 명령)의
// 땅 그림과 상단 띠 위에 이 층이 덮이고, 부르는 화면의 패널은 숨긴다(지우지 않음: 앞 글을 다시 보러 닫으면 그대로).
//   머리: "사건" · 사건 이름(제목 글꼴) · 날짜와 단계 · 한 줄 요약(식량 며칠 · 장작 · 사람, 그 단계 시작 값)
//   본문: 이야기(17px · 줄 높이 1.7 · 36em) + 아치에 서지 않은 사람의 대사 — 넘치면 이 칸만 안쪽 스크롤
//   말하는 사람(Speakers): 아치 둘 / 하나 / 없음(장면 그림 — 땅 그림을 사건 장소로 잘라 씀)
//   선택지(OptionList): 모두 같은 무게의 버튼, 데이터 순서 그대로. 고른 것만 황토.
// 넘치면 글자를 줄이지 않는다: 본문 칸이 먼저 줄어 안쪽 스크롤, 그래도 모자라면 버튼 안 대가 문장을 접는다(고른 것만 보임, data-fit).
// 키보드: 숫자 = 선택지, Enter = 확정, Esc = 앞 글 다시 보기(닫음 — 결정하지 않고 넘어가는 길은 없다).
// 사건 무게 (S3-C-3, docs/plan/s3-c.md §6, 표 src/ui/b/eventWeight.ts): data-weight = small · fork · crisis.
//   작은 일 = 가운데 한 사람(대사가 있는 첫 말하는 사람, 없으면 장면 그림) + 좁은 판, "쪽에 선다" 줄 없음, 머리 라벨 "일". 다른 사람의 대사는 본문 아래 인용 줄.
//   갈림길 = 아치 둘(pickArches) 그대로. 큰 위기 = 갈림길 + 가장자리 붉은 그늘 · 사건 이름 경고 색 · 머리 라벨 "위기" ·
//   짧은 등장(그늘 360ms · 판 12px 올라옴, 결정마다 처음 열 때 한 번 — 움직임 줄이기 · 빠르게면 없음).

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { calendarDate, type ChapterDefinition, type Command, type GameState } from '../../engine';
import { Layer } from '../components/SceneView';
import { togglePick, type Choice, type DecisionModel, type EventPerson } from '../components/Decision';
import { PORTRAIT_VIEWBOX } from '../../assets/portraits/portraits';
import { landStyle } from '../b/LandMap';
import { planRoute } from '../b/landMarks';
import { HintText, Medal } from '../b/parts';
import { eventWeight, smallCenter } from '../b/eventWeight';
import { useMotion } from '../motion';
import { StripArt, stripCrop } from '../b/StageStrip';
import m from '../b/land.module.css';
import { useT } from '../i18n';
import e from './event.module.css';

/** 아치 하나: 서는 사람 + 그 사람이 미는 선택지(있으면) */
export interface Arch {
  person: EventPerson;
  /** 이 사람이 미는 첫 선택지 (데이터 순서) */
  backs?: Choice;
}

/** 아치는 많아야 둘 */
export const MAX_ARCHES = 2;

/**
 * 아치에 설 사람 (순수 함수, 시험 eventView.test).
 * 1) 선택지를 데이터 순서로 보며, 그 선택지를 미는 조언자(optionBackers 좋아함, 자리 순서) 중 아직 서지 않은 첫 사람 — 선택지마다 한 사람.
 *    그래서 여기서 나온 둘은 늘 서로 다른 선택지를 민다.
 * 2) 둘이 안 되면 사건 데이터의 말하는 사람(데이터 순서) 중 아직 서지 않은 사람으로 채운다 — 이 사람에게는 backs가 없다.
 * 대사는 데이터에 그 사람의 말이 있을 때만(지어내지 않는다). "○○ 쪽에 선다" 줄은 backs가 있을 때(1에서 선 사람)만.
 * 아무도 없으면 빈 배열 → 장면 그림.
 */
export function pickArches(people: readonly EventPerson[], choices: readonly Choice[]): Arch[] {
  const out: Arch[] = [];
  const taken = new Set<string>();
  const lineOf = (id: string) => people.find((p) => p.personId === id)?.line;
  for (const c of choices) {
    if (out.length >= MAX_ARCHES) break;
    const b = c.backers?.find((x) => !taken.has(x.personId));
    if (!b) continue;
    taken.add(b.personId);
    const line = lineOf(b.personId);
    out.push({ person: line ? { ...b, line } : b, backs: c });
  }
  for (const p of people) {
    if (out.length >= MAX_ARCHES) break;
    if (taken.has(p.personId)) continue;
    taken.add(p.personId);
    // 데이터에서 채운 사람은 대사(있으면) · 이름 · 초상만: "쪽에 선다" 줄을 붙이지 않는다 (없는 의견 대립을 만들지 않음, e-2 결정)
    out.push({ person: p });
  }
  return out;
}

/** 줄이는 단계 (data-fit): 0 = 다 보임, 1 = 고르지 않은 버튼의 대가 문장을 접음, 2 = 버튼 속 미는 사람 메달도 접음 */
const FIT_MAX = 2;
/** 본문 칸이 이만큼(이야기 글 줄 수)보다 작아지면 다음 단계로 줄인다 */
const MIN_BODY_LINES = 3;
/** 본문 칸 넘침이 이만큼(px) 이하면 스크롤 대신 숨긴다 (넘침 판정 1px 여유) */
const SNUG_PX = 1;

interface Props {
  def: ChapterDefinition;
  state: GameState;
  model: DecisionModel;
  open: boolean;
  setOpen: (v: boolean) => void;
  send: (c: Command) => void;
}

/**
 * 사건 화면. open이 아니면 아무것도 그리지 않지만 고른 것은 남는다(앞 글을 보러 닫았다 다시 열어도 그대로).
 */
export function EventView({ def, state, model, open, setOpen, send }: Props) {
  const tr = useT();
  const motion = useMotion();
  const [picked, setPicked] = useState<string[]>([]);
  // 결정이 바뀌면(새 사건) 고른 것을 지운다
  useEffect(() => setPicked([]), [model.key]);
  const toggle = useCallback((ch: Choice) => setPicked((prev) => togglePick(model, prev, ch)), [model]);
  const pickedChoice = picked.map((id) => model.choices.find((c) => c.id === id)).find((c): c is Choice => !!c && !c.disabled);
  const confirm = useCallback(() => {
    if (pickedChoice) send(model.command(pickedChoice.id));
  }, [pickedChoice, model, send]);
  const close = useCallback(() => setOpen(false), [setOpen]);

  const rootRef = useRef<HTMLDivElement>(null);
  // 열리면 이 화면으로 초점 (뒤 화면의 버튼이 Enter를 받지 않게)
  useEffect(() => {
    if (open) rootRef.current?.focus();
  }, [open]);
  // 큰 위기의 짧은 등장은 결정마다 처음 열 때 한 번 (앞 글을 보러 닫았다 다시 열면 바로 다 보인다)
  //   seen = 등장을 이미 시작한 결정, animKey = 지금 열린 동안 등장 속성을 둘 결정 (다시 그려도 움직임이 끊기지 않게, StrictMode 두 번 그리기에도 같음)
  const seen = useRef<string | null>(null);
  const [animKey, setAnimKey] = useState<string | null>(null);
  const firstOpen = open && (animKey === model.key || seen.current !== model.key);
  useEffect(() => {
    if (!open) return setAnimKey(null);
    if (seen.current === model.key) return;
    seen.current = model.key;
    setAnimKey(model.key);
  }, [open, model.key]);

  // 키보드: 1~9 고르기, Enter 확정(버튼 위에서는 그 버튼), Esc 앞 글 다시 보기
  useEffect(() => {
    if (!open) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.target instanceof HTMLInputElement) return;
      if (/^[1-9]$/.test(ev.key)) {
        const ch = model.choices[Number(ev.key) - 1];
        if (ch && !ch.disabled) toggle(ch);
      } else if (ev.key === 'Enter' && !(ev.target instanceof HTMLButtonElement)) {
        ev.preventDefault();
        confirm();
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        close();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, model, confirm, toggle, close]);

  // 넘치면 줄인다: 본문 칸이 MIN_BODY_LINES줄보다 작아지면 다음 단계 (CommandPanel과 같은 방식 — 그린 뒤 DOM에서 바로 잼)
  const colRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const refit = useCallback(() => {
    const col = colRef.current;
    const body = bodyRef.current;
    if (!col || !body) return;
    const lh = parseFloat(getComputedStyle(body).fontSize || '17') * 1.7;
    for (let l = 0; l <= FIT_MAX; l++) {
      col.dataset.fit = String(l);
      const tooSmall = body.clientHeight < Math.min(body.scrollHeight, lh * MIN_BODY_LINES) - 1;
      if (!tooSmall && col.scrollHeight <= col.clientHeight + 1) break;
    }
    // 1px 이하 넘침(소수점 높이 반올림 · 마지막 줄의 줄 높이 여백 — 글자는 잘리지 않음)은 안쪽 스크롤로 만들지 않는다 (S3-C-3, 1536 굴 속의 잠든 곰)
    body.dataset.snug = '';
    const over = body.scrollHeight - body.clientHeight;
    body.dataset.snug = over > 0 && over <= SNUG_PX ? '1' : '';
  }, []);
  useLayoutEffect(() => {
    if (open) refit();
  });
  useEffect(() => {
    if (!open) return;
    let frame = 0;
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(refit);
    };
    window.addEventListener('resize', later);
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    fonts?.addEventListener?.('loadingdone', later);
    fonts?.ready.then(later).catch(() => {});
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', later);
      fonts?.removeEventListener?.('loadingdone', later);
    };
  }, [open, refit]);

  if (!open) return null;

  const weight = eventWeight(model);
  // 작은 일: 가운데 한 사람(미는 선택지 없음 — "쪽에 선다" 줄이 나오지 않는다), 없으면 장면 그림
  const center = weight === 'small' ? smallCenter(model.people ?? []) : undefined;
  const arches: Arch[] = weight === 'small' ? (center ? [{ person: center }] : []) : pickArches(model.people ?? [], model.choices);
  const standing = new Set(arches.map((a) => a.person.personId));
  // 아치에 서지 않은 사람의 대사는 본문 아래에 (데이터의 대사를 하나도 빠뜨리지 않는다)
  const rest = (model.people ?? []).filter((p) => p.line && !standing.has(p.personId));
  const cast = arches.length >= 2 ? 'two' : arches.length === 1 ? 'one' : 'none';
  // 짧은 등장: 큰 위기 · 처음 열 때 · 움직임 줄이기와 빠르게가 아닐 때
  const enter = weight === 'crisis' && firstOpen && !motion.reduced && motion.settings.speed !== 'fast';
  const kicker = model.kind === 'leftover' ? 'ui.event.kicker.leftover' : weight === 'small' ? 'ui.event.kicker.small' : weight === 'crisis' ? 'ui.event.kicker.crisis' : 'ui.event.kicker';

  return (
    <div ref={rootRef} className={e.layer} role="dialog" aria-modal="true" aria-label={tr.t('ui.event.dialog', { title: model.title })} tabIndex={-1} data-screen="event" data-cast={cast} data-weight={weight} data-enter={enter ? 'on' : undefined}>
      <div className={e.stage} data-cast={cast} data-weight={weight}>
        {arches[0] ? <ArchView arch={arches[0]} side="left" /> : <SceneArch def={def} state={state} model={model} />}

        <div ref={colRef} className={e.col} data-fit="0" data-event-col="">
          <header className={e.head}>
            <div className={e.kicker} aria-hidden="true">
              <span className={e.rule} />
              <span className={e.diamond} />
              {tr.t(kicker)}
              <span className={e.diamond} />
              <span className={e.rule} />
            </div>
            <h1 className={e.title}>{model.title}</h1>
            <p className={e.meta}>
              <span>{model.kicker}</span>
              {(model.summary ?? []).map((s, i) => (
                <span key={i} className={s.warn ? e.warn : undefined} data-sum="">
                  {s.text}
                </span>
              ))}
            </p>
          </header>

          <div ref={bodyRef} className={e.body} data-event-body="">
            {model.intro && <p className={e.prose}>{model.intro.text}</p>}
            {rest.map((p) => (
              <p key={p.personId} className={e.quote}>
                <b className={e.quoteWho}>{p.name}</b> “{p.line}”
              </p>
            ))}
          </div>

          <ol className={e.options} data-options="">
            {model.choices.map((c, i) => (
              <li key={c.id}>
                <OptionButton choice={c} num={i + 1} selected={pickedChoice?.id === c.id} onPick={() => toggle(c)} />
              </li>
            ))}
          </ol>

          <div className={e.foot}>
            <button type="button" className={e.back} onClick={close} data-event-back="">
              {tr.t('ui.event.back')}
            </button>
            <span className={e.pickedLine} aria-live="polite">
              {pickedChoice ? tr.t('ui.event.picked', { name: pickedChoice.title }) : tr.t('ui.event.pickFirst')}
            </span>
            <button type="button" className={e.confirm} onClick={confirm} disabled={!pickedChoice} data-event-confirm="">
              {tr.t('ui.bar.confirm')}
            </button>
          </div>
        </div>

        {arches[1] && <ArchView arch={arches[1]} side="right" />}
      </div>
    </div>
  );
}

/** 선택지 버튼: 이름 · 위험 단서(전체 문장) · 대가 문장(데이터 그대로) · 미는 조언자 메달. 잠기면 흐리게 + 까닭 한 줄 */
function OptionButton({ choice: c, num, selected, onPick }: { choice: Choice; num: number; selected: boolean; onPick: () => void }) {
  const tr = useT();
  const backers = c.backers ?? [];
  return (
    <button
      type="button"
      className={`${e.opt} ${selected ? e.optOn : ''} ${c.disabled ? e.optLocked : ''}`}
      aria-pressed={selected}
      aria-disabled={c.disabled || undefined}
      onClick={() => !c.disabled && onPick()}
      data-option={c.id}
    >
      <span className={e.optTop}>
        <span className={e.optNum} aria-hidden="true">
          {num}
        </span>
        {c.candidate && (
          // 이 선택지가 세우는 사람 (계승 후보): 초상 메달 — 이름 없는 후보는 나이대 공통 실루엣
          <span className={e.optWho} data-opt-candidate={c.candidate.personId}>
            <Medal seat={c.candidate.rim} size={34} hurt={c.candidate.hurt} label={c.candidate.title}>
              <PortraitFace id={c.candidate.portrait} medal />
            </Medal>
          </span>
        )}
        <b className={e.optName}>{c.title}</b>
        {c.hint && <HintText hint={c.hint} className={e.optHint} />}
      </span>
      {c.gift && (
        <span className={e.optGift} data-opt-gift="">
          {c.gift}
        </span>
      )}
      {c.disabled && c.lockText ? (
        <span className={e.optLock}>{c.lockText}</span>
      ) : (
        c.cost && (
          <span className={e.optCost} data-opt-cost="">
            {c.cost}
          </span>
        )
      )}
      {backers.length > 0 && (
        <span className={e.optBackers} data-opt-backers="">
          {backers.map((b) => (
            <Medal key={b.personId} seat={b.rim} size={26} hurt={b.hurt} label={b.title}>
              <PortraitFace id={b.portrait} medal />
            </Medal>
          ))}
          <span className={e.optBackersText}>{tr.t('ui.event.backers', { names: backers.map((b) => b.name).join(' · ') })}</span>
        </span>
      )}
    </button>
  );
}

/** 초상 그림 (아치 = 100×130 전체, 메달 = 머리와 어깨) */
function PortraitFace({ id, medal = false }: { id: string; medal?: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg viewBox={medal ? '18 22 64 64' : PORTRAIT_VIEWBOX} preserveAspectRatio="xMidYMin slice" aria-hidden="true" focusable="false">
      <Layer id={id} uid={uid} />
    </svg>
  );
}

/** 아치 액자 + 이름(크게) · 맡은 일(작게) + 대사(데이터에 있을 때) 또는 미는 선택지 한 줄 */
function ArchView({ arch, side }: { arch: Arch; side: 'left' | 'right' }) {
  const tr = useT();
  const p = arch.person;
  const style = (p.rim ? { ['--seat' as string]: `var(--seat-${p.rim}, var(--bronze))` } : {}) as CSSProperties;
  return (
    <figure className={`${e.arch} ${side === 'right' ? e.archRight : ''}`} style={style} data-arch={p.personId}>
      <div className={`${e.frame} ${p.hurt ? e.frameHurt : ''}`}>
        <PortraitFace id={p.portrait} />
      </div>
      <figcaption className={e.who}>
        <b className={e.whoName}>{p.name}</b>
        {p.role && <span className={e.whoRole}>{p.role}</span>}
        <span className="visually-hidden">{p.title}</span>
      </figcaption>
      {p.line ? (
        <p className={e.archLine}>“{p.line}”</p>
      ) : (
        arch.backs && <p className={e.archBacks}>{tr.t('ui.event.backs', { option: arch.backs.title })}</p>
      )}
    </figure>
  );
}

/** 말하는 사람이 없을 때: 아치 자리에 장면 그림 — 새 그림 없이 땅 그림을 사건 장소(없으면 도착지 · 야영지) 둘레로 자른다 */
function SceneArch({ def, state, model }: { def: ChapterDefinition; state: GameState; model: DecisionModel }) {
  const season = calendarDate(def, state, state.month).season;
  const target = planRoute(def, state)?.target ?? null;
  // 세로 아치(300×380)에 맞는 세로 자르기: stripCrop의 높이 값 = 폭 560 기준 땅 단위
  const box = stripCrop(state, 'mid', target, ARCH_CROP_H, model.eventId);
  const spec = { season, box, shelter: state.shelter?.kind ?? 'tent' };
  return (
    <figure className={e.arch} data-arch="scene" aria-hidden="true">
      <div className={`${e.frame} ${m.paint}`} style={landStyle(season)} data-measure-skip="">
        <StripArt state={state} spec={spec} />
      </div>
    </figure>
  );
}

/** 아치 장면 그림의 세로 자르기 값 (폭 560 땅 단위일 때 세로 709 = 300:380) */
const ARCH_CROP_H = 709;
