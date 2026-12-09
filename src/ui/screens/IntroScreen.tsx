// 인트로 (화면 시안 Main, S3-B-g-2부터 땅 그림 바탕, S3-C §7.1부터 한 화면에서 이어짐):
// 땅이 나타남 → 날짜 줄과 부족 이름 → 배경 설명 4줄 타이핑(48ms/글자, 줄 사이 700ms, timing.ts INTRO_TIMING)
// → 다 나오면 네 줄은 그 자리에 남아 같은 밝기로 돌아오고, 아래 비워 둔 자리에 "첫 달을 시작한다"가 나타난다. 약 10초.
// 네 줄은 처음부터 전문 자리를 잡아 둔다(아직 안 친 글자는 보이지 않게) — 끝날 때 다시 그리지 않고 글이 움직이지 않는다.
// 건너뛰기 · 남은 초 · 진행 막대는 타자 중에만. Enter · Space = 건너뛰기, 한 번 더 = 시작(누르고 있는 키로는 시작하지 않음).
// 땅 그림은 그 판의 계절 · 야영지(글 없이 그림만). 문장은 시작 프리셋의 브리핑 데이터에서 온다.

import { useEffect, useRef } from 'react';
import { countBand, foodDays, monthDef, population, type ChapterDefinition, type GameState } from '../../engine';
import { BigButton, Diamond, subButtonClass } from '../b/parts';
import { FaceIcon } from '../b/icons';
import { LandMap } from '../b/LandMap';
import { Caret } from '../components/bits';
import { dateText, tribeDisplayName } from '../format';
import { typedLines, typeSchedule, useClock } from '../hooks/useClock';
import { useT } from '../i18n';
import { useMotion } from '../motion';
import { INTRO_TIMING } from '../timing';
import i from './intro.module.css';

interface Props {
  def: ChapterDefinition;
  state: GameState;
  onStart: () => void;
}

export function IntroScreen({ def, state, onStart }: Props) {
  const tr = useT();
  const { mul } = useMotion();
  const preset = def.presets.find((p) => p.id === state.presetId) ?? def.presets[0]!;
  const pres = preset.presentation;
  const m = monthDef(def, state);
  const params = {
    pop: population(state),
    adults: countBand(def, state, 'adult'),
    elders: countBand(def, state, 'elder'),
    children: countBand(def, state, 'child'),
    days: Math.floor(foodDays(def, state)),
    tents: state.shelter.units,
    /** 이야기 문장(인트로 줄)에서 쓰는 달 이름 */
    month: tr.t(`month.${m.id}`),
    when: tr.t(`month.${m.id}.when`),
    /** 화면 정보(제목 위 한 줄)에서 쓰는 날짜 */
    date: dateText(tr, def, state),
  };
  const lines = pres.introLines.map((k) => tr.t(k, params));
  const perChar = INTRO_TIMING.perChar * mul;
  const sched = typeSchedule(lines, { startAt: INTRO_TIMING.startAt * mul, perChar, gap: INTRO_TIMING.lineGap * mul });
  // typeSchedule은 마지막 줄 뒤에도 줄 사이 시간을 더한다. 그 대신 tail만 쉰다
  const end = sched.end - INTRO_TIMING.lineGap * mul + INTRO_TIMING.tail * mul;
  const clock = useClock(end, 'intro');
  const typed = typedLines(lines, sched, clock.elapsed, perChar);
  const done = clock.done;
  const current = typed.length - 1;

  // 끝나면 비워 둔 자리의 버튼에 포커스 (자리는 처음부터 있지만 보이지 않는 동안은 포커스를 받지 않는다)
  const goRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (done) goRef.current?.focus({ preventScroll: true });
  }, [done]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      if (!clock.done) clock.skip();
      else if (!e.repeat) onStart();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [clock, onStart]);

  return (
    <div className={i.page} data-screen="intro" {...(done ? { 'data-intro-done': '' } : {})}>
      <div className={i.scene}>
        <LandMap state={state} season={m.season} quiet bare />
      </div>
      <div className={i.shade} aria-hidden="true" />

      <div className={i.top}>
        <p className={i.chapter}>
          <Diamond state="target" size={30}>
            <FaceIcon name="flame" size={14} />
          </Diamond>
          {tr.t(pres.chapterLabel)}
        </p>
        {!done && (
          <div className={i.topRight}>
            <span className={i.seconds}>{tr.t('ui.intro.seconds', { n: Math.max(0, Math.ceil((end - clock.elapsed) / 1000)) })}</span>
            <button type="button" className={subButtonClass()} onClick={clock.skip}>
              {tr.t('ui.intro.skip')}
            </button>
          </div>
        )}
      </div>

      <div className={i.wrap}>
        <p className={`${i.meta} ${i.early}`}>{tr.t(pres.meta, params)}</p>
        <h1 className={i.title}>{tribeDisplayName(tr, def, state)}</h1>
        <div className={i.lines}>
          {lines.map((full, n) => {
            const l = typed[n];
            const shown = l?.text ?? '';
            const rest = [...full].slice([...shown].length).join('');
            return (
              <p key={n} className={`${i.line} ${done || n === current ? i.now : i.past}`} aria-hidden="true" data-intro-line={n}>
                {shown}
                {l?.typing && <Caret />}
                {rest && <span className={i.rest}>{rest}</span>}
              </p>
            );
          })}
          <div className="visually-hidden" aria-live="polite">
            {lines.join(' ')}
          </div>
        </div>
        <div className={`${i.go} ${done ? i.goShown : i.goWait}`} data-intro-go="">
          <BigButton title={tr.t('ui.intro.start')} onClick={onStart} buttonRef={goRef} />
        </div>
      </div>

      {!done && (
        <div className={i.progress} aria-hidden="true">
          <div className={i.progressFill} style={{ width: `${Math.min(100, Math.round((clock.elapsed / end) * 100))}%` }} />
        </div>
      )}
    </div>
  );
}
