// 앱 흐름: 시작 화면 → (새 게임이면) 인트로 → 게임
// 설정(속도, 움직임, 글자 크기)과 번역기, 장 테마를 여기서 깐다.

import { useEffect, useMemo, useState } from 'react';
import { createGame, type GameState } from '../engine';
import { DEFAULT_CHAPTER, commonStrings, getChapter } from '../data/registry';
import { createTranslator } from '../i18n';
import { tribeDisplayName } from './format';
import { I18nProvider } from './i18n';
import { MotionProvider } from './motion';
import { GameView } from './screens/GameView';
import { IntroScreen } from './screens/IntroScreen';
import { TitleScreen } from './screens/TitleScreen';
import { LandGallery, PortraitGallery } from './dev/LandGallery';
import { measure, measureLater } from './dev/measure';
import { devPlayTo, devResearch, devSaveState, devStage, devTurns } from './dev/stage';
import { autosave, clearAutosave, loadAutosave } from './storage';
import { applyTheme } from './theme/applyTheme';

type Screen = 'title' | 'intro' | 'game';

/** 개발 모드에서만: ?go=1이면 시작 화면 · 서막을 건너뛰고 ?preset(없으면 보이는 시작)으로 바로 게임 (캡처용, S3-B-c-1) */
function devQuickStart(): GameState | null {
  if (!import.meta.env.DEV) return null;
  const q = new URLSearchParams(window.location.search);
  // ?save=<docs/playtest 파일 이름>: 그 세이브로 바로 게임 (S3-B-g-1, 나무 캡처)
  const loaded = devSaveState();
  if (loaded) return loaded;
  if (q.get('go') !== '1') return null;
  const def = getChapter(DEFAULT_CHAPTER)!.definition;
  const preset = def.presets.find((p) => p.id === q.get('preset')) ?? def.presets.find((p) => !p.hidden) ?? def.presets[0]!;
  const s = createGame(def, { seed: q.get('seed') ?? 'dev', presetId: preset.id });
  // ?stage=early|mid|late: 첫 턴을 그 단계까지 돌려 진행 화면에 세운다 (S3-B-d-1, 캡처용)
  // ?turns=N: 그 전에 N턴을 끝까지 보낸다 (S3-B-d-2, 여름 · 가을 캡처)
  const stage = devStage();
  const turns = devTurns();
  const r = devResearch(def, s);
  return stage || turns ? devPlayTo(def, r, stage, turns) : r;
}

export function App() {
  const [state, setState] = useState<GameState | null>(devQuickStart);
  const [screen, setScreen] = useState<Screen>(() => (state ? 'game' : 'title'));
  // 개발 모드에서만: ?measure=1이면 그린 뒤 화면을 재서 DOM에 남긴다 (tools/probe/capture.ts --measure)
  useEffect(() => {
    if (import.meta.env.DEV && new URLSearchParams(window.location.search).get('measure') === '1') measureLater();
    // ?probe=1: 측정 함수를 창에 걸어 둔다 (tools/probe/progress-probe.ts가 단계마다 부른다, S3-B-d-2)
    if (import.meta.env.DEV && new URLSearchParams(window.location.search).get('probe') === '1') (window as unknown as { __measure: typeof measure }).__measure = measure;
  }, []);
  const [saved, setSaved] = useState<GameState | null>(() => loadAutosave());

  const chapterId = state?.chapterId ?? saved?.chapterId ?? DEFAULT_CHAPTER;
  const entry = getChapter(chapterId) ?? getChapter(DEFAULT_CHAPTER)!;
  const def = entry.definition;

  useEffect(() => applyTheme(def.theme), [def]);

  const tables = useMemo(() => [commonStrings.ko, entry.strings.ko], [entry]);
  // 부족 이름은 모든 문자열의 {tribe}로 들어간다. 추천 이름 키에는 {tribe}가 없어서 기본 번역기로 읽는다.
  const tribe = tribeDisplayName(createTranslator(tables), def, state ?? saved);
  // 개발 모드에서만 주소의 ?preset=<id>로 숨은 프리셋(시험 플레이 재현용 늦가을 시작 등)을 고를 수 있다
  const devPreset = import.meta.env.DEV ? new URLSearchParams(window.location.search).get('preset') : null;
  const startPreset = def.presets.find((p) => p.id === devPreset) ?? def.presets.find((p) => !p.hidden) ?? def.presets[0]!;

  const update = (next: GameState) => {
    setState(next);
    autosave(next);
  };

  const quit = () => {
    clearAutosave();
    setSaved(null);
    setState(null);
    setScreen('title');
  };

  // 개발 모드에서만 ?dev=land · ?dev=portraits로 그림 보기 (S3-B-b)
  const devView = import.meta.env.DEV ? new URLSearchParams(window.location.search).get('dev') : null;

  let body;
  if (devView === 'land') body = <LandGallery def={def} />;
  else if (devView === 'portraits') body = <PortraitGallery />;
  else if (screen === 'intro' && state) body = <IntroScreen def={def} state={state} onStart={() => setScreen('game')} />;
  else if (screen === 'game' && state) body = <GameView def={def} state={state} onChange={update} onQuit={quit} />;
  else
    body = (
      <TitleScreen
        scene={def.scenes.intro}
        canContinue={saved !== null && saved.step !== 'ended'}
        onContinue={() => {
          if (!saved) return;
          setState(saved);
          setScreen('game');
        }}
        onStart={(seed) => {
          update(createGame(def, { seed, presetId: startPreset.id }));
          setScreen('intro');
        }}
        onLoad={(s) => {
          update(s);
          setScreen('game');
        }}
      />
    );

  return (
    <MotionProvider>
      <I18nProvider tables={tables} globals={{ tribe }}>
        {body}
      </I18nProvider>
    </MotionProvider>
  );
}
