// 인트로 (화면 시안 Main, S3-B-g-2부터 땅 그림 바탕): 땅이 1.5초에 나타남 → 배경 설명 4줄 타이핑(48ms/글자, 줄 사이 700ms, timing.ts INTRO_TIMING)
// → 지나간 줄은 흐리게 → 부족 이름과 "첫 달을 시작한다". 시작부터 버튼까지 약 10초 (2026-12-03 S2-c3, 예전 약 8초).
// 건너뛰기, 남은 초, 진행 막대, 다시 보기. 땅 그림은 그 판의 계절 · 야영지(글 없이 그림만), 버튼은 B안 부품(큰 버튼 · 보조 버튼).
// 문장은 시작 프리셋의 브리핑 데이터에서 온다.

import { useEffect } from 'react';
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
  const showTitle = clock.done;
  const current = typed.length - 1;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      if (!clock.done) clock.skip();
      else onStart();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [clock, onStart]);

  return (
    <div className={i.page} data-screen="intro">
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
        {!showTitle && (
          <div className={i.topRight}>
            <span className={i.seconds}>{tr.t('ui.intro.seconds', { n: Math.max(0, Math.ceil((end - clock.elapsed) / 1000)) })}</span>
            <button type="button" className={subButtonClass()} onClick={clock.skip}>
              {tr.t('ui.intro.skip')}
            </button>
          </div>
        )}
      </div>

      {!showTitle ? (
        <div className={i.lines} aria-live="polite">
          {typed.map((l, n) => (
            <p key={n} className={`${i.line} ${n === current ? i.now : i.past}`}>
              {l.text}
              {l.typing && <Caret />}
            </p>
          ))}
          <div className="visually-hidden">{lines.join(' ')}</div>
        </div>
      ) : (
        <div className={i.titleWrap}>
          <p className={`${i.meta} ${i.later}`}>{tr.t(pres.meta, params)}</p>
          <h1 className={i.title}>{tribeDisplayName(tr, def, state)}</h1>
          <p className={`${i.tagline} ${i.later}`}>{tr.t(pres.tagline)}</p>
          <div className={`${i.buttons} ${i.later2}`}>
            <div className={i.go}>
              <BigButton title={tr.t('ui.intro.start')} onClick={onStart} autoFocus />
            </div>
            <button type="button" className={subButtonClass()} onClick={clock.replay}>
              {tr.t('ui.intro.replay')}
            </button>
          </div>
        </div>
      )}

      <div className={i.progress} aria-hidden="true">
        <div className={i.progressFill} style={{ width: `${Math.min(100, Math.round((clock.elapsed / end) * 100))}%` }} />
      </div>
    </div>
  );
}
