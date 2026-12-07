// 시작 화면 (S3-B-g-2, 시안 docs/design/ui-b/html/0-title.html): 왼쪽 판 + 오른쪽 땅 그림.
// 판: 문장(마름모) · 장 이름 · 제목 · 부제 · 이어 하기(있으면 큰 버튼, 날짜 · 사람 수) · 새로 시작 · 불러오기 · 플레이 방법 · 세계 번호.
// 설정(톱니)은 오른쪽 위. 땅 그림은 이어 할 판이 있으면 그 판의 계절 · 야영지, 없으면 시작 프리셋의 모습(글 없이 그림만).
// 부족 이름 입력은 보류했다(2026-11-24 플레이 피드백). 새 게임은 프리셋의 기본 이름으로 시작한다.
// 기반(GameState.tribeName, {tribe} 서식)은 남아 있어 입력 화면은 나중에 여기 다시 붙이면 된다.

import { useState } from 'react';
import { monthDef, population, type ChapterDefinition, type GameState } from '../../engine';
import { BigButton, Diamond, subButtonClass } from '../b/parts';
import { FaceIcon } from '../b/icons';
import { LandMap } from '../b/LandMap';
import { HowToPlayButton } from '../components/HowToPlay';
import { LoadButton } from '../components/SaveControls';
import { SettingsMenu } from '../components/SettingsMenu';
import { dateText } from '../format';
import { useT } from '../i18n';
import t from './title.module.css';

interface Props {
  def: ChapterDefinition;
  /** 땅 그림에 쓸 판 (이어 할 판, 없으면 시작 프리셋으로 만든 판) */
  preview: GameState;
  /** 이어 할 판 (없으면 "이어 하기"가 없다) */
  saved: GameState | null;
  onContinue: () => void;
  onStart: (seed: string) => void;
  onLoad: (state: GameState) => void;
}

/** 세계 번호 기본값: 시계를 엔진에 넣지 않으려고 화면에서 만든다 */
function defaultSeed(): string {
  return `seed-${Date.now().toString(36)}`;
}

export function TitleScreen({ def, preview, saved, onContinue, onStart, onLoad }: Props) {
  const tr = useT();
  const [seed, setSeed] = useState(defaultSeed);
  const preset = def.presets.find((p) => p.id === preview.presetId) ?? def.presets[0]!;
  const words = tr.t('ui.title').split(' ');
  const start = () => onStart(seed.trim() || defaultSeed());
  return (
    <main className={t.page} data-screen="title">
      {/* 땅은 판 오른쪽 영역에만 (야영지가 그 가운데 오게) */}
      <div className={t.land}>
        <LandMap state={preview} season={monthDef(def, preview).season} bare />
        <div className={t.shade} aria-hidden="true" />
      </div>
      <div className={t.side} aria-hidden="true" />

      <div className={t.settings}>
        <SettingsMenu />
      </div>

      <div className={t.col}>
        <div className={t.crest}>
          <Diamond state="target" size={40}>
            <FaceIcon name="flame" size={18} />
          </Diamond>
          <span className={t.chapter}>{tr.t(preset.presentation.chapterLabel)}</span>
        </div>
        <h1 className={t.title}>
          {words.map((w, i) => (
            <span key={i} className={t.titleWord}>
              {w}
            </span>
          ))}
        </h1>
        <div className={t.subRow}>
          <span className={t.subRule} aria-hidden="true" />
          <span className={t.subMark} aria-hidden="true" />
          <span className={t.subtitle}>{tr.t('ui.subtitle')}</span>
        </div>

        <form
          className={t.form}
          onSubmit={(e) => {
            e.preventDefault();
            start();
          }}
        >
          <div className={t.buttons}>
            {saved ? (
              <>
                <BigButton title={tr.t('ui.continue')} sub={tr.t('ui.title.saved', { date: dateText(tr, def, saved), pop: population(saved) })} onClick={onContinue} autoFocus />
                <button type="submit" className={subButtonClass(true)}>
                  {tr.t('ui.newGame')}
                </button>
              </>
            ) : (
              <BigButton title={tr.t('ui.newGame')} onClick={start} autoFocus />
            )}
            <div className={t.row}>
              <LoadButton onLoad={onLoad} className={subButtonClass()} />
              <HowToPlayButton className={subButtonClass()} />
            </div>
          </div>
          <label className={t.seed}>
            <span>{tr.t('ui.seed')}</span>
            <input value={seed} onChange={(e) => setSeed(e.target.value)} />
          </label>
        </form>
      </div>

      <p className={t.story}>{tr.t(preset.presentation.tagline)}</p>
    </main>
  );
}
