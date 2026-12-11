// 화면 스모크 테스트: 주요 화면(인트로, 상황 화면, 사건 화면, 진행 단계, 정산, 결말)을 서버 렌더링으로 그려
// 렌더 오류와 누락 문자열(⟨키⟩)을 잡는다. 타이핑 전 상태라도 화면 읽기용 전체 글이 들어 있다.

import { renderToString } from 'react-dom/server';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { chapters, commonStrings } from '../data/registry';
import { applyCommand, availableOptions, band, createGame, laborUnits, reduce, seasonsLeft, workingAdults, type GameState } from '../engine';
import { ailingAdults, laborView } from './b/LaborBar';
import { ledgerRows } from './ledger';
import { HOWTO_LINES, HowToPlayDialog } from './components/HowToPlay';
import { createTranslator } from '../i18n';
import { ch1, choose, finishMonth, keepAlive, newGame, passBriefing, pick, pickFood, run, springGame, toFirstSeason } from '../test/fixtures';
import { decisionModel, lostText, reconcilePicked } from './components/Decision';
import { ensureTech } from '../engine/tech/tech';
import { generateCandidates } from '../engine/policy/candidates';
import { CommandPanel } from './screens/CommandPanel';
import { TechBoard } from './screens/TechBoard';
import { researchFocus } from './screens/CommandPanel';
import { TreeContext, type TreeApi } from './tree';
import { I18nProvider } from './i18n';
import { MotionProvider } from './motion';
import { EndingScreen } from './screens/EndingScreen';
import { EventView, pickArches } from './screens/EventView';
import { EVENT_WEIGHT } from './b/eventWeight';
import { BigButton } from './b/parts';
import { IntroScreen } from './screens/IntroScreen';
import { ProgressView } from './screens/ProgressView';
import { LEDGER_NAME, SettlementBoard, ledgerNameWidth, nextTurnText } from './screens/SettlementBoard';
import { SituationScreen } from './screens/SituationScreen';
import { TitleScreen } from './screens/TitleScreen';
import { isYearTurn, YearTurnScreen } from './screens/YearTurnScreen';
import { eventLead, orderRows, paragraphs } from './story';

const tables = [commonStrings.ko, chapters['ch1']!.strings.ko];
const tr = createTranslator(tables, { tribe: '잿빛강 사람들' });
const noop = () => {};

function html(node: ReactNode, tribe = '잿빛강 사람들'): string {
  return renderToString(
    <MotionProvider>
      <I18nProvider tables={tables} globals={{ tribe }}>
        {node}
      </I18nProvider>
    </MotionProvider>,
  );
}

const treeApi: TreeApi = { open: noop, close: noop, isOpen: false };
const withTree = (node: ReactNode) => <TreeContext.Provider value={treeApi}>{node}</TreeContext.Provider>;

/** 정산판 (S3-B-f, 예전 ResultScreen 자리). 서버 렌더는 줄임 단계 0 */
const board = (s: GameState) => html(withTree(<SettlementBoard def={ch1} state={s} onNext={noop} />));
/** 상단 띠 부분만 */
const bandOf = (h: string) => /<header[^>]*data-band="[^"]+"[\s\S]*?<\/header>/.exec(h)?.[0] ?? '';

/** 명령판 (S3-C-1-1: 요약판 + 카드 판): open 칸의 카드 판을 열고 picked를 고른 상태. 줄임 단계 0 (서버 렌더는 재지 않는다) */
function panel(s: GameState, open?: string, picked?: string[], research?: boolean): string {
  const model = decisionModel(tr, ch1, s)!;
  return html(withTree(<CommandPanel def={ch1} state={s} model={model} send={noop} {...(open ? { initialStep: open } : {})} {...(picked ? { initialPicked: picked } : {})} {...(research !== undefined ? { initialResearchConfirmed: research } : {})} />));
}

/** 요약판 큰 버튼 (제목 · 아래 줄 · 다음 할 일 data-go) */
function goOf(h: string): { title: string; sub: string; go: string } {
  const m = /<button[^>]*data-go="([^"]+)"[^>]*>[\s\S]*?<span class="[^"]*bigTitle[^"]*">([^<]*)<\/span>(?:<span class="[^"]*bigSub[^"]*">([^<]*)<\/span>)?/.exec(h);
  return { go: m?.[1] ?? '', title: m?.[2] ?? '', sub: m?.[3] ?? '' };
}

/** 카드 판 큰 버튼 (S3-C-1-2: 제목 · 아래 줄 · 다음 data-cards-go · 흐림) */
function stageGoOf(h: string): { title: string; sub: string; go: string; disabled: boolean } {
  const m = /<button([^>]*)data-cards-go="([^"]+)"[^>]*>[\s\S]*?<span class="[^"]*bigTitle[^"]*">([^<]*)<\/span>(?:<span class="[^"]*bigSub[^"]*">([^<]*)<\/span>)?/.exec(h);
  return { go: m?.[2] ?? '', title: m?.[3] ?? '', sub: m?.[4] ?? '', disabled: /disabled=""/.test(m?.[1] ?? '') };
}

/** 명령판 마을 일 칸 (첫 식량 줄을 고른 상태, 예전 전략 팝업 ②단계) */
function step2(s: GameState): string {
  const model = decisionModel(tr, ch1, s)!;
  const food = model.choices.find((c) => c.group === 'food')!;
  return panel(s, 'village', [food.id, ...model.plan!.initial]);
}

/** 명령판 식량 칸 (예전 전략 팝업 ①단계) */
function step1(s: GameState): string {
  return panel(s, 'food', []);
}

/** 결정: 전략이면 명령판(처음 모습), 사건 · 계승 · 애도 · 남은 고기면 사건 화면 (S3-B-e) */
function sheet(s: GameState): string {
  const model = decisionModel(tr, ch1, s);
  if (!model) throw new Error('no decision');
  if (model.plan) return panel(s);
  return html(<EventView def={ch1} state={s} model={model} open setOpen={noop} send={noop} />);
}

/** 대사냥 한 달을 사건과 남은 고기를 처리하며 끝까지 진행하고, 지나간 상태들을 모은다 */
function huntMonth(): GameState[] {
  const states: GameState[] = [];
  let s = pick(ch1, newGame('ui-hunt'), 'reindeer_big_hunt');
  states.push(s);
  for (let guard = 0; guard < 5 && s.step === 'decision'; guard++) {
    const opts = availableOptions(ch1, s, s.work.decision!);
    const want = s.work.decision!.kind === 'leftover' ? 'cache' : 'keep_fires';
    s = choose(ch1, s, opts.includes(want) ? want : opts[0]!);
    states.push(s);
  }
  return states;
}

describe('화면', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

  it('시작 화면과 인트로', () => {
    const s = newGame('ui');
    const t = html(<TitleScreen def={ch1} preview={s} saved={s} onContinue={noop} onStart={noop} onLoad={noop} />);
    expect(t).not.toMatch(/[{⟨]/);
    // S3-B-g-2: 왼쪽 판 + 땅 그림, 이어 하기는 큰 버튼(날짜 · 사람 수), 새로 시작 · 불러오기 · 플레이 방법 · 세계 번호 · 설정
    expect(t).toContain('data-screen="title"');
    expect(t).toContain('이어 하기');
    expect(t).toContain('1년차 · 가을 · 11월 · 34명');
    for (const w of ['새로 시작', '저장 파일 불러오기', '플레이 방법', '세계 번호', 'aria-label="설정"']) expect(t).toContain(w);
    expect(t).toContain('data-season=');
    const fresh = html(<TitleScreen def={ch1} preview={s} saved={null} onContinue={noop} onStart={noop} onLoad={noop} />);
    expect(fresh).not.toContain('이어 하기');
    expect(fresh).toContain('새로 시작');
    // 부족 이름 입력은 보류했다 (기본 이름으로 시작)
    expect(t).not.toContain('부족 이름');
    expect(s.tribeName).toBe('');
    const i = html(<IntroScreen def={ch1} state={s} onStart={noop} />);
    // 인트로 4줄 (4차 피드백)
    expect(i).toContain('가죽 천막 다섯 채, 34명.');
    expect(i).toContain('남은 식량은 18일치.');
    expect(i).toContain('당신은 잿빛강 사람들의 족장이다.');
    expect(i).not.toContain('⟨');
    // 서막 끝 화면 (S3-C §7.1): 처음부터 이름 · 네 줄 자리 · 비워 둔 버튼 자리가 한 덩이, "다시 보기" · 부제 없음
    expect(i).toContain('잿빛강 사람들</h1>');
    expect(i.match(/data-intro-line="\d"/g)).toEqual(['data-intro-line="0"', 'data-intro-line="1"', 'data-intro-line="2"', 'data-intro-line="3"']);
    expect(i).toMatch(/data-intro-go=""[\s\S]*첫 달을 시작한다/);
    expect(i).not.toContain('data-intro-done');
    expect(i).not.toContain('다시 보기');
    const preset = ch1.presets.find((p) => p.id === s.presetId)!;
    expect(i).not.toContain(tr.t(preset.presentation.tagline));
  });

  it('내부 기반: 다른 부족 이름도 인트로, 연대기, 결말에 조사와 함께 들어간다', () => {
    const s = createGame(ch1, { seed: 'ui-name', tribeName: '새벽불 부족' });
    const i = html(<IntroScreen def={ch1} state={s} onStart={noop} />, s.tribeName);
    expect(i).toContain('당신은 새벽불 부족의 족장이다.');
    expect(i).not.toContain('잿빛강 사람들');
    const h = html(<SituationScreen def={ch1} state={s} send={noop} />, s.tribeName);
    expect(h).toContain('새벽불 부족 34명이');
    expect(h).toContain('잿빛강 땅');
    let e = structuredClone(s);
    e.cohesion = 1;
    e.counters['low_cohesion_months'] = 2;
    e = finishMonth(ch1, pickFood(ch1, e));
    expect(html(<EndingScreen def={ch1} state={e} onQuit={noop} />, s.tribeName)).toContain('새벽불 부족은 서로를 믿지 못해');
  });

  it('월초 상황 화면: 머리글, 땅, 사람들, 시대 목표, 연대기 첫 문장', () => {
    const s = newGame('ui');
    const h = html(<SituationScreen def={ch1} state={s} send={noop} />);
    expect(h).toContain('순록 떼가 내려오고, 늑대가 가까이 있다');
    expect(h).toContain('잿빛강 땅');
    // 이름표: 이름을 크게, 그 아래 맡은 일 한 단어 (2026-12-02). 조언자 순서는 자리 순서: 어른 · 사냥 · 씨앗 · 손재주
    expect(h).toMatch(/<b class="[^"]*">로칸<\/b><span class="[^"]*">사냥<\/span>/);
    const order = ['케른', '로칸', '아샤', '모라'].map((n) => h.indexOf(`">${n}</b>`));
    expect(order.every((x) => x >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // 세 과제: 이야기 이름 + 과제 이름 + 다음 점
    expect(h).toContain('굶지 않는 땅');
    expect(h).toContain('식량 안정');
    // S2-c3: 과제 이름 · 켜진 수/3, 점마다 짧은 이름, 다음 점 강조(aria-current), 남은 기한 (숨은 늦가을 시작: 60달째가 5년차 가을)
    expect(h).toContain('부족의 확장 · 0/3');
    expect(h).toMatch(/aria-current="step"[^>]*>.*?이웃 만남/);
    expect(h).toMatch(/\d년차 가을까지 · 남은 계절 \d+/);
    expect(h).toContain('잿빛강 사람들 34명이 첫 겨울을 앞두고 있었다');
    expect(h).toContain('1년차 11월');
    // 요약판 (S3-C-1-1): 고르기는 카드 판, 처음에는 닫힌 채 — 큰 버튼이 다음 할 일("연구를 고른다" · "식량을 고른다")과 명령 n/3
    expect(h).toContain('이번 달의 명령');
    expect(h).toMatch(/(연구|식량)을 고른다/);
    expect(h).toMatch(/명령 \d\/3/);
    expect(h).not.toContain('data-cards=');
    expect(h).not.toContain('전략 정하기');
    // 소식 아래 위험 · 기회 줄 (예전 팝업 머리 칩): 상황 글 안에 글 한 줄로
    expect(h).toContain('순록 떼 15일 안에 지나감');
    // 사람들: 주요 인물 4명과 비율·일할 사람. 부족원 개인 명단은 화면에 없다 (3차 피드백)
    expect(h).toContain('그중 일할 사람 17');
    expect(h).toContain('다친 사람');
    expect(h).not.toContain('부족원 명단');
    expect(h).not.toContain('⟨');
  });

  it('카드 판 (S3-C-1-1): 닫힌 채 시작 · 식량 카드 — 그림 · 위험 단서 전체 문장 · 두 칸을 씀 · 저절로 고르지 않음 · 조언 줄 · 큰 일은 마을 일을 건너뜀', () => {
    const s0 = newGame('ui');
    const p0 = sheet(s0);
    // 닫힌 채 시작 (Q1): 칸 줄 셋, 카드 판 없음, 열린 칸 없음
    expect(p0).toContain('이번 달의 명령');
    for (const id of ['research', 'food', 'village']) expect(p0).toContain(`data-section="${id}"`);
    expect(p0).not.toContain('aria-expanded="true"');
    expect(p0).not.toContain('data-cards=');
    expect(p0).toContain('아직 고르지 않음');
    const h1 = panel(s0, 'food', []);
    expect(h1).toContain('data-cards="food"');
    expect(h1).toContain('aria-expanded="true"');
    expect(h1).toMatch(/거의 확실하다|해볼 만하다|위험해 보인다|결과를 알 수 없다/);
    expect(h1).toContain('두 칸을 씀');
    // 카드마다 장면 그림 (SVG — 전략 데이터의 scene, 새 그림 없음)
    const n = (h1.match(/data-card="/g) ?? []).length;
    expect(n).toBeGreaterThanOrEqual(3);
    expect(n).toBeLessThanOrEqual(5);
    expect((h1.match(/data-card="[^"]*"[^>]*><span[^>]*><svg/g) ?? []).length).toBe(n);
    // 고른 카드 없음: 첫 카드도 눌려 있지 않다 (저절로 고르지 않음)
    expect(h1).not.toMatch(/aria-pressed="true"[^>]*data-card=/);
    // 큰 일을 고르면: 권하는 조언자(로칸)의 말이 조언 줄에, 마을 일 칸은 "큰 일이 두 칸을 쓴다"(건너뜀), 보낼 수 있다
    const model = decisionModel(tr, ch1, s0)!;
    const big = model.choices.find((c) => c.policyId === 'reindeer_big_hunt')!;
    expect(model.plan!.backers.get(big.id)?.map((b) => b.personId)).toContain('rokan');
    const h = panel(s0, 'food', [big.id], true);
    expect(h).toMatch(/aria-pressed="true"[^>]*data-card="[^"]*"[^>]*data-row="reindeer_big_hunt"/);
    expect(h).toMatch(/data-advice=""[\s\S]*순록 떼를 놓치면 겨울을 못 넘깁니다/);
    // 사람 수 줄(보조 수치) · 한 줄 설명, 대가 · 긴 설명은 마우스 풍선 · 화면 읽기로
    expect(h).toMatch(/나가는 사람 14명 · 남는 사람 \d+명 · 족장과 노인은 따로 · 이끄는 사람 로칸/);
    expect(h).toContain('그동안 마을이 비고');
    expect(h).toContain(tr.t('policy.reindeer_big_hunt.brief'));
    expect(h).toContain('큰 일이 두 칸을 쓴다');
    expect(h).toMatch(/data-section="village" data-step-state="skipped"/);
    expect(goOf(h)).toMatchObject({ go: 'send', title: '한 달을 보낸다', sub: '11월 · 명령 셋 확정' });
    expect(h).toMatch(/data-labor="set"/);
    expect(h).not.toContain('⟨');
  });

  it('요약판 · 큰 버튼 (S3-C-1-1): 다음 할 일 · 명령 n/3, 1년차 3월은 연구를 건너뜀, "모두 먹을 것 모으기"도 고르기 전에는 확인 안 됨', () => {
    const s = springGame('ui-step2');
    const model = decisionModel(tr, ch1, s)!;
    const food = model.choices.find((c) => c.group === 'food')!;
    const idle = model.choices.find((c) => c.idle)!;
    // 아무것도 안 고름: 연구 잠김(첫 달은 살아남기)은 건너뛰고 "식량을 고른다" · 명령 1/3, 인원 막대 "아직 정하지 않음"
    const h0 = panel(s);
    expect(goOf(h0)).toMatchObject({ go: 'food', title: '식량을 고른다', sub: '명령 1/3' });
    expect(h0).toMatch(/첫 달은 살아남기[\s\S]*다음 달부터 연구 목표를 정한다/);
    expect(h0).toMatch(/data-section="research" data-step-state="skipped"/);
    expect(h0).toMatch(/data-labor="unset"[\s\S]*아직 정하지 않음 \d+/);
    // 식량만: 마을 일은 "아직 고르지 않음", 큰 버튼 "마을 일을 고른다" · 명령 2/3, 막대는 식량 몫 + "마을 일 아직 안 고름"
    const h1 = panel(s, undefined, [food.id]);
    expect(goOf(h1)).toMatchObject({ go: 'village', title: '마을 일을 고른다', sub: '명령 2/3' });
    expect(h1).toMatch(/data-section="village" data-step-state="todo"/);
    expect(h1).toMatch(/data-labor="food"[\s\S]*식량 [1-9]\d*[\s\S]*마을 일 아직 안 고름/);
    // 마을 일 카드 판: "모두 먹을 것 모으기"도 고르기 전에는 눌려 있지 않다, 실제 효과 줄
    const hv = panel(s, 'village', [food.id]);
    expect(hv).toContain('모두 먹을 것 모으기');
    expect(hv).not.toMatch(/aria-pressed="true"[^>]*data-card=/);
    expect(hv).toContain('마을 수확 +10%');
    expect(hv).not.toContain('식량 약 −');
    // 셋 다: 보낸다, 막대 넷, 끝 예상
    const h2 = panel(s, undefined, [food.id, idle.id]);
    expect(goOf(h2)).toMatchObject({ go: 'send', title: '한 달을 보낸다', sub: '3월 · 명령 셋 확정' });
    expect(h2).toMatch(/data-labor="set"[\s\S]*식량 \d+ · 마을 일 \d+ · 연구 \d+ · 남는 사람 \d+/);
    expect(h2).toMatch(/달 끝 예상 · 식량 약 \d+일치/);
    expect(h2).toContain('바꾸기');
    expect(h2).not.toContain('⟨');
  });

  it('판 큰 버튼 (S3-C-1-2): 고르기 전 흐림 · 고르면 판에 남고 "다음 · 마을 일을 고른다" · 마지막 칸이면 판에서 바로 보낸다', () => {
    const s = springGame('ui-stage-go');
    const model = decisionModel(tr, ch1, s)!;
    const food = model.choices.find((c) => c.group === 'food')!;
    const idle = model.choices.find((c) => c.idle)!;
    // 식량 칸: 고르기 전에는 흐린 채 같은 이름
    expect(stageGoOf(panel(s, 'food', []))).toMatchObject({ go: 'village', title: '다음 · 마을 일을 고른다', disabled: true });
    // 고르면 판에 남는다 (같은 칸 · 고른 카드가 눌림) · 버튼이 켜짐
    const f1 = panel(s, 'food', [food.id]);
    expect(f1).toContain('data-cards="food"');
    expect(f1).toMatch(new RegExp(`aria-pressed="true"[^>]*data-card="${food.id}"`));
    expect(stageGoOf(f1)).toMatchObject({ go: 'village', title: '다음 · 마을 일을 고른다', disabled: false });
    // 마지막 칸(마을 일): "한 달을 보낸다", 고르기 전에는 흐림
    expect(stageGoOf(panel(s, 'village', [food.id]))).toMatchObject({ go: 'send', title: '한 달을 보낸다', sub: '3월 · 명령 셋 확정', disabled: true });
    expect(stageGoOf(panel(s, 'village', [food.id, idle.id]))).toMatchObject({ go: 'send', title: '한 달을 보낸다', disabled: false });
    // 계절 턴, 연구 이어 감: 연구 칸을 열면 다음은 식량, 식량 칸의 다음은 마을 일
    const y = toFirstSeason();
    y.research = { carry: 0, target: 'stone_spear' };
    y.work.candidates = generateCandidates(ch1, y);
    expect(stageGoOf(panel(y, 'research'))).toMatchObject({ go: 'food', title: '다음 · 식량을 고른다', disabled: false });
    expect(stageGoOf(panel(y, 'food'))).toMatchObject({ go: 'village', title: '다음 · 마을 일을 고른다', disabled: true });
    // 식량을 건너뛰고 마을 일 칸을 열었으면 다음은 아직 안 고른 식량
    expect(stageGoOf(panel(y, 'village'))).toMatchObject({ go: 'food', title: '다음 · 식량을 고른다', disabled: true });
  });

  it('연구 칸 시작 상태 (Q2): 이어 감이면 확인된 채 "식량을 고른다", 목표 없음 · 쉰다면 "연구를 고른다"', () => {
    const s = toFirstSeason();
    s.research = { carry: 0, target: 'stone_spear' };
    s.work.candidates = generateCandidates(ch1, s);
    const going = panel(s);
    expect(going).toMatch(/data-section="research" data-step-state="done"/);
    expect(going).toMatch(/이어 감 · 돌창 손질 \d+%/);
    expect(goOf(going)).toMatchObject({ go: 'food', title: '식량을 고른다', sub: '명령 1/3' });
    // 카드 판 연구 칸: 이어 가는 칸이 눌려 있다 (첫 포커스 자리)
    expect(panel(s, 'research')).toMatch(/aria-pressed="true"[^>]*data-card="stone_spear"/);
    for (const target of [undefined, 'rest'] as const) {
      const v = structuredClone(s);
      if (target) v.research.target = target;
      else delete v.research.target;
      v.work.candidates = generateCandidates(ch1, v);
      const h = panel(v);
      expect(h, String(target)).toMatch(/data-section="research" data-step-state="todo"/);
      expect(goOf(h), String(target)).toMatchObject({ go: 'research', title: '연구를 고른다', sub: '명령 0/3' });
      // 쉰다 카드도 직접 골라야 한다: 지금 목표여도 눌려 있지 않다
      expect(panel(v, 'research'), String(target)).not.toMatch(/aria-pressed="true"[^>]*data-card=/);
    }
  });

  it('인원 막대 (S3-C-1-1, §2): 합 = 일할 사람, 아픈 · 다친 어른은 합에 넣지 않고 따로, 큰 일은 그것 하나로', () => {
    const s = toFirstSeason();
    const model = decisionModel(tr, ch1, s)!;
    const plan = model.plan!;
    const base = plan.labor([]);
    const b0 = { total: base.total, helpers: base.helpers, ailing: 0 };
    const food = model.choices.find((c) => c.group === 'food')!;
    const idle = model.choices.find((c) => c.idle)!;
    const job = model.choices.find((c) => c.group === 'village' && !c.idle && !plan.growthMeta(food.id, c.id).blocked) ?? idle;
    const sum = (l: { food: number; job: number; research: number; village: number }) => l.food + l.job + l.research + l.village;
    expect(laborView(plan.labor, {}, b0).labor).toBeUndefined();
    const only = laborView(plan.labor, { food: food.id, idle: idle.id }, b0);
    expect(only.jobUnset).toBe(true);
    expect(only.labor!.food).toBeGreaterThan(0);
    expect(sum(only.labor!)).toBe(workingAdults(ch1, s));
    const both = laborView(plan.labor, { food: food.id, village: job.id, idle: idle.id }, b0);
    expect(both.jobUnset).toBe(false);
    expect(sum(both.labor!)).toBe(workingAdults(ch1, s));
    const s0 = newGame('ui');
    const m0 = decisionModel(tr, ch1, s0)!;
    const big = m0.choices.find((c) => c.policyId === 'reindeer_big_hunt')!;
    const mb = laborView(m0.plan!.labor, { major: big.id }, { total: workingAdults(ch1, s0), helpers: 0, ailing: 0 });
    expect(sum(mb.labor!)).toBe(workingAdults(ch1, s0));
    expect(mb.labor!.food).toBeGreaterThan(0);
    // 아픈 · 다친 어른: 일할 사람에서 빠지고 막대 끝 빗금 칸 · "따로" 줄
    expect(ailingAdults(ch1, s)).toBe(0);
    expect(panel(s)).not.toContain('data-part="ailing"');
    const sick = structuredClone(s);
    const worker = Object.values(sick.people).find((p) => p.alive && !p.isChief && !p.advisor && laborUnits(ch1, sick, p) > 0 && band(ch1, sick, p) === 'adult')!;
    worker.ailments = [{ kind: 'fracture', severity: 1, healsAt: sick.month + 3 }];
    expect(ailingAdults(ch1, sick)).toBe(1);
    expect(workingAdults(ch1, sick)).toBe(workingAdults(ch1, s) - 1);
    const hs = panel(sick);
    expect(hs).toContain('data-part="ailing"');
    // 막대 밖 사람은 말로 나눔 (S3-C-1-2): 일 못 하는 어른 · 마을 일을 돕는 족장과 노인
    expect(hs).toMatch(/data-apart="ailing">아프거나 다쳐 쉬는 어른 1</);
    expect(hs).toMatch(/data-apart="helpers">[\s\S]*마을 일을 돕는 족장과 노인 \d+</);
    expect(hs).not.toContain('따로 ·');
  });


  it('발전 나무 탭 (S3-B-g-1): 1년차는 12칸 전체 · 마름모 · 달 눈금 · 갈래 끝 · 준비 중 · 잠김 까닭 · 연구 목표 칸, 겹쳐 뜨는 판 아님', () => {
    const s = springGame('ui-tree1');
    const h = html(withTree(<TechBoard def={ch1} state={s} focus="sled" barMode="live" onClose={noop} />));
    expect((h.match(/data-cell="/g) ?? []).length).toBe(12);
    expect(h).toContain('data-screen="tree"');
    expect(h).toContain('role="tabpanel"');
    expect(h).not.toContain('aria-modal');
    expect(h).toContain('켜진 칸 0 / 12');
    expect(h).toContain('눈금 한 칸 = 한 달');
    // 잠김 까닭 (보는 칸 자세히)
    expect(h).toContain('사냥·물가 칸 하나가 켜져야 함');
    expect(h).toContain('준비 중');
    expect(h).toContain('갈래 끝');
    // 상태 넷의 말
    expect(h).toContain('잠김');
    expect(h).toContain('열림');
    expect(h).not.toContain('신석기');
    expect(h).toContain('data-tree-research=""');
    expect(h).toContain('첫 달은 살아남기');
    // 띠의 탭 "발전 나무"가 고른 것
    expect(h).toMatch(/aria-selected="true"[^>]*data-tab="tree"/);
    // 예전 판의 돌아가기 단추는 없다 (탭 "상황" · Esc · T가 대신)
    expect(h).not.toContain('상황으로');
    expect(h).not.toMatch(/[{⟨]/);
  });

  it('발전 나무 탭: 계절 턴은 계절 눈금, 보는 칸 (focus) · 칸 자세히', () => {
    const s = toFirstSeason();
    const h = html(withTree(<TechBoard def={ch1} state={s} focus="grinding_stone" barMode="live" onClose={noop} />));
    expect(h).toContain('눈금 한 칸 = 한 계절');
    expect(h).toMatch(/aria-pressed="true"[^>]*data-cell="grinding_stone"/);
    expect(h).toContain('data-detail="grinding_stone"');
    expect(h).toContain('칸 자세히 · 씨앗 1번째 칸');
    expect(h).not.toContain('⟨');
  });

  it('발전 나무 탭: 연구 목표와 길을 말로 (화살표 없음 — 잠긴 끌개를 목표로 하면 돌창 손질이 길에 든다)', () => {
    const s = toFirstSeason();
    s.tech = {};
    s.research = { carry: 0 };
    ensureTech(ch1, s);
    s.research.target = 'sled';
    const h = html(withTree(<TechBoard def={ch1} state={s} barMode="live" onClose={noop} />));
    expect(h).toContain('연구 목표');
    expect(h).toContain('목표로 가는 길');
    expect(h).toContain('길: 돌창 손질, 끌개 순서로');
    expect(h).not.toMatch(/[→←]/);
    expect(h).not.toContain('⟨');
  });

  it('발전 나무 탭: 첫 갈래 선물의 출처 한 줄 · 부족 몫과 선물 막대 (S3-B-g-1)', () => {
    let s = springGame('ui-branch-1');
    s = pickFood(ch1, s);
    s = finishMonth(ch1, s);
    s = run(ch1, s, { type: 'nextMonth' });
    s = choose(ch1, s, 'seed');
    const h = html(withTree(<TechBoard def={ch1} state={s} barMode="live" onClose={noop} send={noop} />));
    expect(h).toContain('data-detail="grinding_stone"');
    expect(h).toMatch(/data-tree-gift="">아샤가 이미 알던 것 · 갈돌 1\/3</);
    expect(h).toContain('사람·이웃이 준 몫');
    expect(h).not.toMatch(/[{⟨]/);
  });

  it('"발전 나무에서 보기"는 고른 연구 카드의 칸으로 연다 (쉰다면 목표 칸을 나무가 고른다)', () => {
    const card = (id: string, selected: boolean) => ({ id, title: id, tag: '', now: false, lines: [], selected });
    expect(researchFocus([card('grinding_stone', false), card('tent_repair', true)])).toBe('tent_repair');
    expect(researchFocus([card('rest', true)])).toBeUndefined();
    expect(researchFocus([])).toBeUndefined();
  });

  it('전략 팝업 ②단계 계절 턴: 마을 일 카드 (장작 쌓기 · 아무것도 하지 않음), 연구 한 줄, 나무에서 보기', () => {
    const s = toFirstSeason();
    s.research = { carry: 0, target: 'stone_spear' };
    s.work.candidates = generateCandidates(ch1, s);
    const h = step2(s);
    expect(h).toContain('장작 쌓기');
    expect(h).toContain('모두 먹을 것 모으기');
    // 연구 칸 접힌 줄: 연구 한 줄 + 이끄는 사람 (화살표 없이, S3-B-c-2)
    expect(h).toMatch(/연구: 돌창 손질 \d+%에서 \d+%까지 · \d+명/);
    // 내부 단위 "일"은 화면에 없다 (S1-c)
    expect(h).not.toMatch(/일 \+\d|남은 일 \d/);
    // 열쇠 사람 예약 (S1-c)
    // 첫 식량 전략을 로칸이 이끌면 대신 모라가 (fallback)
    expect(h).toMatch(/(로칸|모라)은 이번 계절 연구를 이끈다/);
    expect(h).toContain('3명 · 장작 +300kg');
    // 계절 턴: 큰 버튼 아래 "봄 3월부터 5월까지 · 명령 셋 확정", 끝 예상 "계절 끝 예상 · 식량 약 n일치"
    expect(h).toContain('한 계절을 보낸다');
    expect(h).toContain('봄 3월부터 5월까지 · 명령 셋 확정');
    expect(h).toMatch(/계절 끝 예상 · 식량 약 \d+일치/);
    expect(panel(s, 'research')).toContain('발전 나무에서 보기');
    expect(h).not.toContain('⟨');
  });

  it('막을 길 (S2-d-3): 미리 알림이 남은 조언자를 돌보기 카드에만 한 줄로, 여럿이면 묶는다', () => {
    const s = toFirstSeason();
    s.bonds['elder']!.omens = [s.turn - 2, s.turn - 1];
    // 누운 케른 (4-B ②의 쇠약): 돌보기 카드는 아픈 사람이 있을 때 나온다
    s.people['kern']!.ailments = [{ kind: 'weak', severity: 2, healsAt: 9999 }];
    s.work.candidates = generateCandidates(ch1, s);
    const one = decisionModel(tr, ch1, s)!;
    const care = one.choices.find((c) => c.policyId === 'village_care')!;
    expect(care.meta).toContain('누워 있는 케른을 돌봄');
    // 같은 값을 카드마다 반복하지 않는다: 돌보기 카드에만
    for (const c of one.choices.filter((x) => x.policyId !== 'village_care')) expect(c.meta ?? '').not.toContain('돌봄');
    expect(step2(s)).toContain('누워 있는 케른을 돌봄');
    s.bonds['hunt_leader']!.omens = [s.turn - 1];
    const two = decisionModel(tr, ch1, s)!;
    expect(two.choices.find((c) => c.policyId === 'village_care')!.meta).toContain('누워 있는 케른 · 다리를 저는 로칸을 돌봄');
    // 알림이 없으면 줄도 없다
    s.bonds['elder']!.omens = [];
    s.bonds['hunt_leader']!.omens = [];
    expect(decisionModel(tr, ch1, s)!.choices.find((c) => c.policyId === 'village_care')!.meta).not.toContain('돌봄');
    // 개발용 프리셋 kern_warn2 (알림 하나 = 기침)
    const kern = createGame(ch1, { seed: 'ui-kern', presetId: 'kern_warn2' });
    expect(decisionModel(tr, ch1, kern)!.choices.find((c) => c.policyId === 'village_care')!.meta).toContain('기침하는 케른을 돌봄');
  });

  it('전략 팝업 ⓪단계 계절 턴 (S1-c): 지금 목표 + 갈래마다 다음에 채울 칸 + 쉰다, 진척 · 무리 · 여는 것', () => {
    const s = toFirstSeason();
    s.research = { carry: 0, target: 'sled' };
    s.work.candidates = generateCandidates(ch1, s);
    const h = panel(s, 'research');
    expect(h).toContain('data-section="research"');
    // 지금 목표(끌개)가 맨 앞, 잠겼으니 길
    expect(h).toMatch(/data-research-card="sled"[\s\S]*지금 목표[\s\S]*잠김 · 돌창 손질부터 채운다/);
    // 갈래마다 다음에 채울 칸 (점수가 아니라 앞 칸부터)
    for (const id of ['stone_spear', 'tent_repair', 'rest']) expect(h).toContain(`data-research-card="${id}"`);
    // 씨앗 갈래는 켜지지 않은 엔진 칸이 남았을 때만 (이 판은 1년차에 갈돌이 켜졌다)
    if (s.tech['grinding_stone']?.status !== 'done') expect(h).toContain('data-research-card="grinding_stone"');
    expect(h).toMatch(/연구 무리 3명/);
    expect(h).toContain('켜지면 ');
    expect(h).toContain('끌개 목표 · 먼저 돌창 손질');
    expect(h).toMatch(/진척 \d+% · 약 \d+계절/);
    expect(h).not.toMatch(/남은 일|일 \+|\d\.\d계절/);
    expect(h).not.toContain('⟨');
  });

  it('박차 손해 미리 보기 (S3-B-c-2, 계획 §8.1): 박차 없이도 이번 계절에 목표 칸이 켜지면 박차 줄에 한 줄', () => {
    const s = toFirstSeason();
    s.research = { carry: 0, target: 'stone_spear' };
    const cell = ch1.tech!.cells.find((c) => c.id === 'stone_spear')!;
    // 거의 다 찬 칸: 박차 없이도 이번 계절에 켜진다
    s.tech['stone_spear'] = { ...s.tech['stone_spear']!, status: 'active', progress: cell.work! - 0.5, costPaid: true };
    s.work.candidates = generateCandidates(ch1, s);
    const model = decisionModel(tr, ch1, s)!;
    const boost = model.choices.find((c) => c.policyId === 'village_boost');
    expect(boost, '박차 후보').toBeDefined();
    const food = model.choices.find((c) => c.group === 'food')!;
    const note = model.plan!.boostNote(food.id);
    expect(note).toBe('박차 없이도 이번 계절에 돌창 손질이 켜진다 · 남는 몫은 절반만 다음 칸으로');
    expect(panel(s, 'village', [food.id, ...model.plan!.initial])).toContain(note!);
    // 연구를 쉬면(켜질 칸이 없다) 줄이 없다
    const s2 = toFirstSeason();
    s2.research = { carry: 0, target: 'rest' };
    s2.work.candidates = generateCandidates(ch1, s2);
    const m2 = decisionModel(tr, ch1, s2)!;
    expect(m2.plan!.boostNote(m2.choices.find((c) => c.group === 'food')!.id)).toBeUndefined();
  });

  it('명령판 칸 목록은 후보에서 나온다 (칸 이름 · 개수를 박지 않는다, 계획 §9-3)', () => {
    const s = toFirstSeason();
    const m = decisionModel(tr, ch1, s)!;
    expect(m.plan!.sections.map((x) => x.id)).toEqual(['research', 'food', 'village']);
    expect(m.plan!.sections.find((x) => x.id === 'food')!.groups).toEqual(['food', 'major']);
    // 마을 일 후보가 없으면 마을 일 칸도 없다
    const only = structuredClone(s);
    only.work.candidates = only.work.candidates.filter((c) => ch1.content.policies.find((p) => p.id === c.policyId)!.slot !== 'village');
    const m2 = decisionModel(tr, ch1, only)!;
    expect(m2.plan!.sections.map((x) => x.id)).toEqual(['research', 'food']);
    const h = panel(only);
    expect(h).not.toContain('data-section="village"');
  });

  it('후보가 바뀌면 남은 마을 일은 그대로, 없어진 박차는 풀고 한 줄 알림 (S1-c)', () => {
    const def = ch1;
    let s = toFirstSeason();
    s.research = { carry: 0, target: 'stone_spear' };
    s.work.candidates = generateCandidates(def, s);
    const m1 = decisionModel(tr, def, s)!;
    const boost = m1.choices.find((c) => c.policyId === 'village_boost')!;
    const food = m1.choices.find((c) => c.group === 'food')!;
    // 박차를 고른 뒤 "쉰다"
    s = run(def, s, { type: 'setResearch', target: 'rest' });
    const m2 = decisionModel(tr, def, s)!;
    expect(m2.key).toBe(m1.key); // 같은 결정: 고른 것과 단계를 지우지 않는다
    const r = reconcilePicked([food.id, boost.id], m1.choices, m2.choices);
    expect(r.picked).toEqual([food.id]);
    expect(lostText(tr, r.lost)).toBe('목표가 없어 연구에 박차를 고를 수 없다');
    // 남은 마을 일을 골랐으면 그대로
    const idle = m1.choices.find((c) => c.idle)!;
    expect(reconcilePicked([food.id, idle.id], m1.choices, m2.choices)).toEqual({ picked: [food.id, idle.id], lost: [] });
    // 명령판 (S3-B-c-2): 풀린 줄 알림은 고르는 중 후보가 바뀔 때 상태로 생긴다(서버 렌더로는 못 봄). 연구 칸은 "연구를 쉰다"
    const h = panel(s, 'village', r.picked);
    expect(h).not.toContain('⊘');
    expect(h).toContain('연구를 쉰다');
  });

  it('목표 칸이 켜진 다음 턴: ⓪ 알림, 결과 줄 "다음 연구 목표는 다음 철 전략에서 정한다"', () => {
    let s = toFirstSeason();
    s.research = { carry: 0, target: 'stone_spear' };
    s.work.candidates = generateCandidates(ch1, s);
    keepAlive(ch1, s);
    s = finishMonth(ch1, pickFood(ch1, s));
    expect(s.tech['stone_spear']!.status).toBe('done');
    const q = board(s);
    expect(q).toMatch(/돌창 손질 켜짐 · \+\d+/);
    expect(q).toContain('다음 연구 목표는 다음 계절 전략에서 정한다');
    s = run(ch1, s, { type: 'nextMonth' });
    if (s.step === 'policy') {
      const p = sheet(s);
      expect(p).toContain('돌창 손질이 켜졌다 · 다음 연구 목표를 고른다');
      expect(p).toContain('연구 목표 없음 · 이번 계절 연구는 멈춘다');
      // 목표 칸이 켜진 다음 턴은 연구를 다시 고른다 (Q2): 큰 버튼 "연구를 고른다", 알림은 요약판 연구 줄 아래
      expect(goOf(p)).toMatchObject({ go: 'research', title: '연구를 고른다' });
      expect(p).toMatch(/data-unpicked="">돌창 손질이 켜졌다/);
    }
  });

  it('발전 나무 탭 "연구 목표로" 단추와 연구 목표 칸 (S1-c)', () => {
    const s = toFirstSeason();
    s.tech = {};
    s.research = { carry: 0, target: 'sled' };
    ensureTech(ch1, s);
    const h = html(withTree(<TechBoard def={ch1} state={s} focus="sled" barMode="live" onClose={noop} send={noop} />));
    expect(h).toContain('연구 목표');
    expect(h).toContain('길: 돌창 손질, 끌개 순서로');
    expect(h).toMatch(/연구 무리 3명으로 약 \d+계절/);
    // 소수 철 · 내부 단위 "일"을 쓰지 않는다 (칸 기록은 진척 %)
    expect(h).not.toMatch(/\d\.\d계절|일 \d|남은 일/);
    expect(h).toContain('data-set-target="rest"');
    const g = html(withTree(<TechBoard def={ch1} state={s} focus="grinding_stone" barMode="live" onClose={noop} send={noop} />));
    expect(g).toContain('data-set-target="grinding_stone"');
    expect(g).toContain('연구 목표로');
    // 목표가 아닌 잠긴 칸: 고르기 전에 길을 한 줄로
    const free = structuredClone(s);
    delete free.research.target;
    const l = html(withTree(<TechBoard def={ch1} state={free} focus="sled" barMode="live" onClose={noop} send={noop} />));
    expect(l).toContain('잠긴 칸이라 돌창 손질부터 채운다');
    expect(l).toContain('data-set-target="sled"');
    // 첫 달은 단추가 잠긴다
    const y1 = springGame('ui-tree-closed');
    const c = html(withTree(<TechBoard def={ch1} state={y1} focus="grinding_stone" barMode="live" onClose={noop} send={noop} />));
    expect(c).toContain('첫 달은 연구 목표를 정하지 않는다');
    // 보기만 하면 (결말 뒤) 단추가 없다
    expect(html(withTree(<TechBoard def={ch1} state={s} focus="grinding_stone" barMode="end" onClose={noop} />))).not.toContain('data-set-target');
  });

  it('시대 목표 위 남은 기한: 봄 시작은 5년차 겨울까지 20계절, 마지막 계절은 경고 (S2-c3)', () => {
    const s = springGame('ui-deadline');
    expect(seasonsLeft(ch1, s)).toBe(20);
    expect(html(<SituationScreen def={ch1} state={s} send={noop} />)).toContain('5년차 겨울까지 · 남은 계절 20');
    s.month = 4; // 1년차 6월: 봄이 지나 19
    expect(seasonsLeft(ch1, s)).toBe(19);
    s.month = 58; // 5년차 12월: 마지막 겨울
    expect(seasonsLeft(ch1, s)).toBe(1);
    const last = html(<SituationScreen def={ch1} state={s} send={noop} />);
    expect(last).toContain('5년차 겨울까지 · 마지막 계절');
    expect(last).toMatch(/data-seasons-left="1"/);
  });

  it('플레이 방법: 시작 화면 단추와 6줄 팝업 (S2-c3)', () => {
    const title = html(<TitleScreen def={ch1} preview={newGame('ui')} saved={null} onContinue={noop} onStart={noop} onLoad={noop} />);
    expect(title).toContain('플레이 방법');
    const dlg = html(<HowToPlayDialog onClose={noop} />);
    expect((dlg.match(/<li>/g) ?? []).length).toBe(HOWTO_LINES);
    expect(dlg).toContain('2년차부터는 한 계절씩');
    expect(dlg).toContain('닫기');
    expect(dlg).not.toContain('⟨');
  });

  it('결속은 어디서나 정수로 보인다 (S2-c3: 의례 카드 "결속 +3.5555")', () => {
    const s = structuredClone(toFirstSeason());
    // 결속이 소수인 상태: 의례 카드의 "평소값까지 남은 몫", 상단 수치, 증감
    s.cohesion = 51.4445;
    s.work.start.cohesion = 49.6;
    s.work.candidates = generateCandidates(ch1, s);
    expect(s.work.candidates.some((c) => c.policyId === 'village_rite')).toBe(true);
    const decimal = /결속[^<]{0,4}?[+−-]?\d+\.\d/;
    const plan = step2(s);
    expect(plan).toContain('결속 +4');
    expect(plan).not.toMatch(decimal);
    const page = html(<SituationScreen def={ch1} state={s} send={noop} />);
    // 상단 띠의 결속은 정수 대신 말 (S3-B-a): 51 → 보통
    expect(page).toMatch(/결속<\/span><span[^>]*>보통</);
    expect(page).not.toMatch(decimal);
  });

  it('전략 팝업 ②단계 1년차: 겨울 준비 이름표가 붙은 마을 일', () => {
    let s = newGame('ui-prep');
    keepAlive(ch1, s);
    s = finishMonth(ch1, pickFood(ch1, s));
    s = run(ch1, s, { type: 'nextMonth' });
    keepAlive(ch1, s);
    const h = step2(s);
    expect(h).toContain('겨울 준비');
    expect(h).not.toContain('⟨');
  });

  it('모든 사건을 사건 화면으로 그려도 누락 문자열 · 채우지 못한 변수가 없고, 위험 단서는 전체 문장 · 대가 문구 · 잠긴 까닭 · 버튼 순서는 데이터 순서', () => {
    const base = newGame('ui');
    // 애도 사건은 지난달 죽은 사람이 있어야 묶인다
    const mourning = structuredClone(base);
    const gone = Object.values(mourning.people).find((x) => x.alive && !x.advisor && !x.isChief)!;
    gone.alive = false;
    gone.diedMonth = mourning.month - 1;
    const weights: Record<string, (string | undefined)[]> = {};
    for (const ev of ch1.content.events) {
      const from = Object.values(ev.actors ?? {}).some((q) => q.alive === false) ? mourning : base;
      const r = reduce(ch1, from, { type: 'debug', debug: { op: 'forceEvent', eventId: ev.id } });
      expect(r.error, ev.id).toBeUndefined();
      // 줄기 사건은 엔진이 주인공(hero = 줄기 자리에 앉은 사람)을 묶어 연다 — 강제로 열면 묶이지 않으므로 같은 규칙으로 묶는다
      const arc = (ch1.arcs ?? []).find((a) => a.stages.some((st) => st.event === ev.id));
      const d = r.state.work.decision;
      if (arc?.seat && d?.kind === 'event' && !d.actors['hero']) d.actors['hero'] = Object.values(r.state.people).find((p) => p.alive && !p.departed && p.advisor?.seat === arc.seat)!.id;
      const h = sheet(r.state);
      expect(h, ev.id).not.toContain('⟨');
      expect(h, ev.id).not.toMatch(/\{\w+(:[\w가-힣]+)?\}/);
      const m = decisionModel(tr, ch1, r.state)!;
      // 버튼 순서 = 데이터 순서 (보이는 선택지만), 같은 무게: 모든 버튼이 같은 class, 고른 것이 없으면 황토 없음
      const shown = [...h.matchAll(/data-option="([^"]+)"/g)].map((x) => x[1]);
      expect(shown, ev.id).toEqual(m.choices.map((c) => c.id));
      // (계승 사건은 족장 자리가 비어야 후보 선택지가 있다 — 아래 "족장" 시험이 실제 계승 흐름으로 본다)
      if (ev.id !== ch1.succession?.event) expect(shown.length, ev.id).toBeGreaterThan(0);
      expect(ev.options.map((o) => o.id).filter((id) => shown.includes(id)), ev.id).toEqual(shown);
      if (shown.length > 0) expect(new Set([...h.matchAll(/<button type="button" class="([^"]*)" aria-pressed="false"[^>]*data-option=/g)].map((x) => (x[1] ?? '').replace(/\S*optLocked\S*/, '').replace(/\s+/g, ' ').trim())).size, ev.id).toBe(1);
      for (const c of m.choices) {
        if (c.hint) expect(h, `${ev.id}.${c.id} 단서`).toContain(tr.t(`hint.${c.hint}`));
        if (c.disabled) expect(h, `${ev.id}.${c.id} 잠김`).toContain(c.lockText!);
        else if (c.cost) expect(h, `${ev.id}.${c.id} 대가`).toContain(c.cost.replace(/&/g, '&amp;'));
      }
      expect(html(<SituationScreen def={ch1} state={r.state} send={noop} />), ev.id).not.toContain('⟨');
      // 사건 무게 (S3-C-3): 화면 속성 = 표, 작은 일은 아치 하나 이하 · "쪽에 선다" 줄 없음 · 머리 라벨 "일", 큰 위기는 "위기"
      const w = EVENT_WEIGHT[ev.id]!;
      expect(h, ev.id).toContain(`data-weight="${w}"`);
      const arches = [...h.matchAll(/data-arch="([^"]+)"/g)].map((x) => x[1]);
      weights[ev.id] = arches;
      if (w === 'small') {
        expect(arches.length, ev.id).toBeLessThanOrEqual(1);
        expect(h, ev.id).not.toContain('쪽에 선다');
        expect(h, ev.id).toMatch(/<\/span>일<span/);
        // 가운데 사람은 대사가 있는 첫 말하는 사람 — 미는 사람이 아니다
        const center = m.people?.find((p) => p.line);
        expect(arches, ev.id).toEqual([center?.personId ?? 'scene']);
      } else expect(arches.length, ev.id).toBeLessThanOrEqual(2);
      if (w === 'crisis') expect(h, ev.id).toMatch(/<\/span>위기<span/);
    }
    // 사용자 검토의 보기 (2026-12-10): 기침하는 노인 = 아샤, 갈림길 × 아치 하나.
    // 대사 없던 셋(장면 그림)은 S2-e-2에서 대사가 생겨 첫 말하는 사람이 가운데 (s2-e.md §3.2): 얼음이 녹으면 = 모라, 눈길의 이웃 = 케른, 늑대 = 로칸
    expect(weights['elder_cough']).toEqual(['asha']);
    expect(['reed_lake_return', 'reed_lake_winter_visit', 'wolves_circle_camp'].map((id) => weights[id])).toEqual([['mora'], ['kern'], ['rokan']]);
    expect(weights['reed_lake_reunion']).toEqual(['asha']);
    for (const id of ['herd_vs_wolves', 'blizzard_deer']) expect(weights[id], id).toHaveLength(1);
  }, 30_000); // 전체를 함께 돌리면 5초를 넘김 (2026-12-03, 시험별 한도)

  it('갈대호수 거절 쪽(태그 aloof, 2026-12-11 사용자): 로칸이 거절 선택지 쪽 아치에 선다 — 교역 쪽 미는 사람이 둘이면 거절 버튼 메달만', () => {
    const view = (id: string) => {
      const r = reduce(ch1, newGame('ui'), { type: 'debug', debug: { op: 'forceEvent', eventId: id } });
      const m = decisionModel(tr, ch1, r.state)!;
      return { m, arches: pickArches(m.people ?? [], m.choices).map((a) => [a.person.personId, a.backs?.id]) };
    };
    expect(view('reed_lake_reckoning').arches).toEqual([['rokan', 'hold'], ['kern', undefined]]);
    expect(view('reed_lake_marriage').arches).toEqual([['kern', 'accept'], ['rokan', 'postpone']]);
    expect(view('mora_fetch').arches).toEqual([['rokan', 'leave'], ['mora', undefined]]);
    // 여름 손님 · 가을 사절: 교역 쪽(아샤 · 모라)이 아치 둘을 먼저 채운다 — 로칸은 거절 버튼의 메달 (아샤는 거절을 싫어함이라 메달 없음)
    for (const [id, refuse] of [['reed_lake_summer_visit', 'send_away'], ['reed_lake_autumn', 'decline']] as const) {
      const { m, arches } = view(id);
      expect(arches.map((x) => x[0]), id).toEqual(['asha', 'mora']);
      expect(m.choices.find((c) => c.id === refuse)!.backers!.map((b) => b.personId), id).toEqual(['rokan']);
    }
  });

  it('진행 화면: 대사냥 한 달의 모든 단계와 결정 팝업, 정산', () => {
    const states = huntMonth();
    const end = states[states.length - 1]!;
    expect(end.step).toBe('settlement');
    for (const s of states) {
      if (s.step === 'decision') expect(sheet(s)).not.toContain('⟨');
    }
    const last = end.work.reports.length - 1;
    end.work.reports.forEach((_, i) => {
      if (i === 0 || i === last) return;
      const h = html(<ProgressView def={ch1} state={end} index={i} onNext={noop} send={noop} />);
      expect(h, `report ${i}`).not.toContain('⟨');
      // 진행 중에는 장부가 없고 지표는 월초 기준이다
      expect(h, `report ${i}`).not.toContain('식량 장부');
      expect(h, `report ${i}`).toContain('월초 기준');
    });
    const early = html(<ProgressView def={ch1} state={end} index={1} onNext={noop} send={noop} />);
    expect(early).toContain('상순 · 1~10일');
    expect(early).toContain('순록 떼 대사냥');
    expect(early).toContain('글 바로 보기');
    // 5차 피드백: 머리의 단계 표시, 속도 고르기, "계속" 버튼이 없다
    expect(early).not.toContain('이달의 결과');
    expect(early).not.toContain('느림');
    expect(early).not.toMatch(/>계속</);
    // 세 순은 한 칸에 쌓인다: 하순 화면에도 상순·중순 소제목이 그대로 있다 (4차 피드백)
    const late = html(<ProgressView def={ch1} state={end} index={last - 1} onNext={noop} send={noop} />);
    expect(late).toContain('상순 · 1~10일');
    expect(late).toContain('중순 · 11~20일');
    expect(late).toContain('하순 · 21~30일');
    // 오른쪽 기둥 (S3-B-d-2): 단계 띠는 말로(지난 것은 화면 읽기에 "완료"), 명령 요약은 이번 달 명령 셋 + 달 초부터 지금까지
    expect(early).toContain('이번 달 진행 단계');
    expect(early).toMatch(/aria-current="step" data-mark="now"><span[^>]*><\/span><span[^>]*>상순<\/span><span[^>]*>1~10일<\/span>/);
    expect(early).not.toContain('완료');
    expect(late).toMatch(/data-mark="past"><span[^>]*><\/span><span[^>]*>상순<\/span><span[^>]*>1~10일<\/span><span class="visually-hidden">완료<\/span>/);
    expect(early).toContain('이번 달의 명령');
    expect(early).toContain('달 초부터 지금까지');
    expect(early).toMatch(/data-order="food"><span[^>]*>식량<\/span><span[^>]*>순록 떼 대사냥<\/span>/);
    expect(early).toMatch(/data-order="village"><span[^>]*>마을 일<\/span><span[^>]*>큰 일이 두 칸을 쓴다<\/span>/);
    // 지금 단계 글이 나오는 중(서버 렌더)이면 지난 단계의 끝 값까지만: 첫 단계는 달 초 값, 하순은 중순 끝 값
    const totalFood = (h: string) => /data-total="food"><span[^>]*>식량<\/span><span[^>]*>([\d,]+kg)<\/span>/.exec(h)?.[1];
    expect(early).toContain('data-order-totals="0"');
    expect(totalFood(early)).toBe(`${Math.round(end.work.start.food).toLocaleString('ko-KR')}kg`);
    expect(late).toContain(`data-order-totals="${end.work.reports.slice(1, last - 1).filter((r) => r.slot !== 'settlement').length}"`);
    expect(totalFood(late)).toBe(`${Math.round(end.work.reports[last - 2]!.to!.food).toLocaleString('ko-KR')}kg`);
    // 접힌 지난 단계: 화면 읽기에는 소제목 · 온전한 회고 문장 · 펼치기
    expect(late).toMatch(/aria-label="상순 · 1~10일\. [^"]+\. 펼치기"/);
    // 정산판 (S3-B-f): 제목 "…월이 끝났다", 장부는 줄마다 남은 값(며칠 크게 · kg 작게) + 변화량, 식량 · 장작 줄은 하나씩
    const result = board(end);
    expect(result).toMatch(/<h1[^>]*>1년차 · [^<]+ · \d+월이 끝났다<\/h1>/);
    expect(result).toContain('이달의 장부');
    expect(result.match(/data-row="food"/g)).toHaveLength(1);
    expect(result.match(/data-row="firewood"/g)).toHaveLength(1);
    expect(result).toMatch(/<span class="[^"]+" data-cell="name">식량<\/span><span class="[^"]+" data-cell="value">\d+일치<span class="[^"]+">[\d,]+kg<\/span><\/span><span class="[^"]+" data-delta="" data-cell="delta">(?:[+−][\d,]+|0)kg<\/span>/);
    expect(result).toMatch(/<span class="[^"]+" data-cell="name">장작<\/span><span class="[^"]+" data-cell="value">\d+일치<span class="[^"]+">[\d,]+kg<\/span><\/span><span class="[^"]+" data-delta="" data-cell="delta">(?:[+−][\d,]+|0)kg<\/span>/);
    // 상단 띠 (S3-B-f-2): 정산판은 지금 값(턴 끝 값)을 증감 없이 — 기준 문구 없음, 장작은 며칠치를 먼저, kg은 작게
    const band = bandOf(result);
    expect(band).toContain('data-band="end"');
    expect(band).not.toContain('월초 기준');
    expect(band).toMatch(/장작<\/span><span[^>]*>\d+일치<span[^>]*>[\d,]+kg<\/span><\/span><\/div>/);
    expect(band).not.toMatch(/>[+−][\d,]+</);
    // 띠의 식량 며칠 = 장부의 남은 며칠
    const bandFood = /식량<\/span><span[^>]*>(\d+일치)</.exec(band)?.[1];
    const ledgerFood = /data-row="food"[\s\S]*?<span class="[^"]+" data-cell="name">식량<\/span><span class="[^"]+" data-cell="value">(\d+일치)</.exec(result)?.[1];
    expect(bandFood).toBeDefined();
    expect(bandFood).toBe(ledgerFood);
    expect(result).toMatch(/다음 달로|첫해를 돌아본다/);
    expect(result).not.toMatch(/[{⟨]/);
    // 자동 진행(기본): 다음 순이 있는 화면에만 일시정지가 있다
    expect(html(<ProgressView def={ch1} state={end} index={1} onNext={noop} send={noop} setPaused={noop} />)).toContain('일시정지');
    expect(html(<ProgressView def={ch1} state={end} index={1} onNext={noop} send={noop} paused setPaused={noop} />)).toContain('다시 진행');
    // S3-C-4: 마지막 단계 끝 — 저절로 정산판으로 넘어가므로 일시정지가 있고, "결과 보기" 버튼 속에 남은 시간(움직임 줄이기면 짧은 글).
    // 서버 렌더에서 글이 끝난 상태를 보려고 설정(움직임 줄이기 = 글이 처음부터 다 보임)을 잠시 넣는다
    const store: Record<string, string> = {};
    const g = globalThis as { localStorage?: unknown };
    g.localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v), removeItem: (k: string) => void delete store[k] };
    try {
      const lastPhase = last - 1;
      store['sac.settings'] = JSON.stringify({ reduceMotion: true });
      const atEnd = html(<ProgressView def={ch1} state={end} index={lastPhase} onNext={noop} send={noop} setPaused={noop} />);
      expect(atEnd).toContain('data-progress-result');
      expect(atEnd).toContain('일시정지');
      expect(atEnd).toContain('곧 결과로 넘어간다');
      expect(atEnd).not.toContain('data-meter');
      // 일시정지면 "곧 넘어간다" 글이 없고 "다시 진행"
      const pausedEnd = html(<ProgressView def={ch1} state={end} index={lastPhase} onNext={noop} send={noop} paused setPaused={noop} />);
      expect(pausedEnd).toContain('다시 진행');
      expect(pausedEnd).not.toContain('곧 결과로 넘어간다');
      // 한 순씩 넘기기면 저절로 넘어가지 않는다: 일시정지 · 남은 시간 없음, "결과 보기"는 그대로
      store['sac.settings'] = JSON.stringify({ reduceMotion: true, stepByStep: true });
      const manual = html(<ProgressView def={ch1} state={end} index={lastPhase} onNext={noop} send={noop} setPaused={noop} />);
      expect(manual).toContain('data-progress-result');
      expect(manual).not.toContain('일시정지');
      expect(manual).not.toContain('곧 결과로 넘어간다');
    } finally {
      delete g.localStorage;
    }
    // 막대 (움직임을 켠 때): 차오른 만큼 scaleX, 일시정지면 멈춤 표시
    const bar = html(<BigButton title="결과 보기" meter={0.5} />);
    expect(bar).toMatch(/data-meter="run"[^>]*><span[^>]*style="transform:scaleX\(0\.5\)"/);
    expect(html(<BigButton title="결과 보기" meter={0.5} meterPaused />)).toContain('data-meter="paused"');
    expect(html(<BigButton title="결과 보기" />)).not.toContain('data-meter');
  });

  it('사건 화면 머리 한 줄 요약 (팝업 칩 대신): 식량 며칠 · 장작 · 사람, 계절 턴 한가운데는 단계 시작 값', () => {
    for (const s of huntMonth().filter((x) => x.step === 'decision')) {
      const m = decisionModel(tr, ch1, s)!;
      expect(m.summary?.map((x) => x.text)).toEqual([expect.stringMatching(/^식량 /), expect.stringMatching(/^장작 [\d,]+kg$/), expect.stringMatching(/^사람 \d+명$/)]);
      const h = sheet(s);
      for (const x of m.summary!) expect(h).toContain(x.text);
    }
  });

  it('중순 사건: 진행 화면에 사건 직전 문장이 먼저 나오고, 이달의 결과에 고른 것이 남는다', () => {
    const states = huntMonth();
    const waiting = states.find((s) => s.step === 'decision' && s.work.decision?.kind === 'event');
    expect(waiting).toBeDefined();
    const w = waiting!;
    const h = html(<ProgressView def={ch1} state={w} index={w.work.reports.length - 1} onNext={noop} send={noop} />);
    const d = w.work.decision!;
    expect(d.kind === 'event' && h.includes(eventLead(tr, d.eventId))).toBe(true);
    const end = states[states.length - 1]!;
    expect(board(end)).toContain('고른 것:');
  });

  it('봄 시작: 인트로, 1년차 · 봄 · 3월, 첫 달 소식, 명령판', () => {
    const s = springGame('ui-spring');
    const i = html(<IntroScreen def={ch1} state={s} onStart={noop} />);
    expect(i).toContain('긴 겨울이 끝났다');
    expect(i).toContain('낡은 천막 다섯 채, 34명이 살아남았다.');
    expect(i).toContain('남은 식량은 7일치.');
    expect(i).toContain('겨울은 다시 온다. 당신은 잿빛강 사람들의 족장이다.');
    expect(i).not.toContain('⟨');
    const h = html(<SituationScreen def={ch1} state={s} send={noop} />);
    expect(h).toContain('얼음이 갈라진다, 물고기가 돌아온다');
    expect(h).toContain('긴 겨울을 넘겼다');
    expect(h).not.toContain('⟨');
    const p = sheet(s) + step1(s) + panel(s, 'research');
    expect(p).toMatch(/첫 달은 살아남기[\s\S]*다음 달부터 연구 목표를 정한다/);
    expect(p).toContain('봄 물고기 떼 잡기');
    expect(p).toContain('거의 확실하다');
    // 1년차 달 턴 (S3-B-c-2): 상단 띠 날짜, 명령판 "이번 달의 명령" · "한 달을 보낸다"
    expect(h).toContain('1년차 · 봄 · 3월');
    expect(p).toContain('이번 달의 명령');
    expect(p).toContain('식량을 고른다');
    const model = decisionModel(tr, ch1, s)!;
    const fish = model.choices.find((c) => c.group === 'food')!;
    const ready = panel(s, 'food', [fish.id, ...model.plan!.initial]);
    expect(ready).toContain('한 달을 보낸다');
    expect(ready).toContain('3월 · 명령 셋 확정');
    expect(ready).toMatch(/달 끝 예상 · 식량 약 \d+일치/);
    expect(p).not.toContain('⟨');
  });

  it('정산판 1년차 3월: 순마다 한 줄 회고, 장부, 제목 "1년차 · 봄 · 3월이 끝났다" · 버튼 "다음 달로 · 4월"', () => {
    const s0 = springGame('ui-result');
    const s = finishMonth(ch1, pick(ch1, s0, s0.work.candidates.find((c) => c.policyId === 'river_gather' || c.policyId === 'fish_run_weirs')!.policyId));
    const q = board(s);
    expect(q).toContain('이달에 있었던 일');
    expect(q).toContain('상순');
    expect(q).toContain('중순');
    expect(q).toContain('하순');
    expect(q).toContain('이달의 장부');
    expect(q).toContain('1년차 · 봄 · 3월이 끝났다');
    expect(q).toContain('다음 달로');
    expect(q).toMatch(/다음 달로[\s\S]*>4월</);
    expect(q).not.toMatch(/[{⟨]/);
  });

  it('정산판 장부: 가장 긴 물자 이름(버드나무 껍질) · 큰 식량 줄 — 이름 칸은 가장 긴 이름만큼(7자에서 멈춤), 칸마다 표식 (2026-12-08 후기 5)', () => {
    // 물자 이름은 모두 이름 칸 한도 안 (넘으면 둘째 줄로 가지만, 지금 콘텐츠는 한 줄)
    const ko = { ...commonStrings.ko, ...chapters['ch1']!.strings.ko } as Record<string, string>;
    const goodsNames = Object.entries(ko).filter(([k]) => /^res\.[a-z_]+$/.test(k)).map(([, v]) => Array.from(v).length);
    const longest = Math.max(...goodsNames);
    expect(longest).toBe(Array.from('버드나무 껍질').length);
    expect(longest).toBeLessThanOrEqual(LEDGER_NAME.max);
    // 가장 긴 줄 조합: 식량 네 자리 kg 변화 + 장작 + 버드나무 껍질 한 줄 (물자가 하나만 바뀌면 이름이 줄 이름이 된다)
    const s0 = springGame('ui-ledger-long');
    const s = structuredClone(finishMonth(ch1, pick(ch1, s0, s0.work.candidates[0]!.policyId)));
    const settle = s.work.reports.find((x) => x.slot === 'settlement')!;
    settle.rows = [...(settle.rows ?? []).filter((x) => x.res === 'food' || x.res === 'firewood'), { res: 'food', source: 'catch.reindeer', delta: 1234 }, { res: 'willow_bark', source: 'row.other', delta: 1 }];
    s.stores.goods['willow_bark'] = 1;
    const rows = ledgerRows(tr, ch1, s);
    expect(rows.map((r) => r.name)).toContain('버드나무 껍질');
    expect(ledgerNameWidth(rows)).toBe('calc(var(--fs-sm) * 7)');
    expect(ledgerNameWidth([{ name: '식량' }, { name: '장작' }])).toBe('calc(var(--fs-sm) * 3)');
    expect(ledgerNameWidth([{ name: '아주 아주 긴 물자 이름' }])).toBe('calc(var(--fs-sm) * 7)');
    const q = board(s);
    expect(q).toContain('버드나무 껍질');
    expect(q).toContain('--ledger-name:calc(var(--fs-sm) * 7)');
    for (const cell of ['name', 'value', 'delta', 'fold']) expect(q).toContain(`data-cell="${cell}"`);
    expect(q).not.toMatch(/[{⟨]/);
  });

  it('큰 버튼 글 (S3-C §7): 다음 달로 / 다음 계절로 / 해가 바뀌면 년차 · 첫해를 돌아본다 · 넘어가기 화면', () => {
    const march = finishMonth(ch1, pickFood(ch1, springGame('ui-next')));
    expect(nextTurnText(tr, ch1, march)).toEqual({ title: '다음 달로', sub: '4월' });
    const feb = finishMonth(ch1, pickFood(ch1, createGame(ch1, { seed: 'ui-next-feb', presetId: 'year1_feb' })));
    expect(nextTurnText(tr, ch1, feb)).toEqual({ title: '첫해를 돌아본다' });
    expect(nextTurnText(tr, ch1, feb, { afterYearTurn: true })).toEqual({ title: '다음 계절로', sub: '2년차 · 봄' });
    const s0 = toFirstSeason();
    keepAlive(ch1, s0);
    const sea = finishMonth(ch1, pick(ch1, s0, 'season_camp_work'));
    expect(nextTurnText(tr, ch1, sea)).toEqual({ title: '다음 계절로', sub: '여름' });
    // 겨울 계절 턴의 끝(2월) 다음은 3년차 봄: 같은 상태에서 달만 아홉 달 뒤로
    expect(nextTurnText(tr, ch1, { ...sea, month: sea.month + 9 })).toEqual({ title: '다음 계절로', sub: '3년차 · 봄' });
  });

  it('정산판 1년차 2월 · 계절 턴: 제목과 버튼은 다음 턴의 이름 (2년차 봄 · 여름)', () => {
    const feb = finishMonth(ch1, pickFood(ch1, createGame(ch1, { seed: 'ui-feb', presetId: 'year1_feb' })));
    expect(feb.step).toBe('settlement');
    const f = board(feb);
    expect(f).toContain('1년차 · 겨울 · 2월이 끝났다');
    expect(f).toContain('첫해를 돌아본다');
    expect(f).not.toContain('다음 계절로');
    expect(f).not.toMatch(/[{⟨]/);
    const s0 = toFirstSeason();
    keepAlive(ch1, s0);
    const sea = board(finishMonth(ch1, pick(ch1, s0, 'season_camp_work')));
    expect(sea).toContain('2년차 · 봄이 끝났다');
    expect(sea).toContain('이 계절에 있었던 일');
    expect(sea).toContain('이 계절의 장부');
    expect(sea).toContain('다음 계절로');
    expect(sea).toMatch(/다음 계절로[\s\S]*>여름</);
    // "계절 초 기준"은 진행 화면에만 (정산판 띠는 턴 끝 값)
    expect(sea).not.toContain('계절 초 기준');
    expect(sea).not.toMatch(/[{⟨]/);
  });

  it('정산판 장부: 경고 줄(식량 며칠 · 가을 · 겨울 장작)은 처음부터 펼침 · 경고 아닌 줄은 접힘, 펼침 글자 "펼치기" · "접기"', () => {
    const s = finishMonth(ch1, pickFood(ch1, createGame(ch1, { seed: 'ui-feb', presetId: 'year1_feb' })));
    const rows = ledgerRows(tr, ch1, s);
    const warn = rows.filter((r) => r.warn);
    expect(warn.length).toBeGreaterThan(0);
    const h = board(s);
    for (const r of rows) {
      const head = new RegExp(`data-row="${r.id}" data-open="(\\d)"`).exec(h);
      expect(head?.[1], r.id).toBe(r.warn ? '1' : '0');
    }
    // 경고 줄이 둘 이상이면 장부 칸을 넓힌다 (f-2)
    expect(h.includes('data-wide=""')).toBe(warn.length >= 2);
    // 펼친 줄: 열 제목 처음 · 얻음 · 씀 · 남음, 글자 "접기" · 화면 읽기 "식량 · … · 접기"
    expect(h).toMatch(/<th scope="col">처음<\/th><th scope="col">얻음<\/th><th scope="col">씀<\/th><th scope="col">남음<\/th>/);
    expect(h).toContain('>접기<');
    expect(h).toMatch(new RegExp(`aria-label="${warn[0]!.name} · [^"]+ · 접기"`));
    if (rows.some((r) => !r.warn)) expect(h).toContain('>펼치기<');
  });

  it('장부 물자 줄: 물자가 하나만 바뀌면 그 이름으로, 둘 이상이면 "물자" 한 줄로 합친다 (증감마다 색)', () => {
    const s0 = springGame('ui-goods');
    const s = finishMonth(ch1, pick(ch1, s0, s0.work.candidates[0]!.policyId));
    const settle = s.work.reports.find((x) => x.slot === 'settlement')!;
    const base = settle.rows.filter((x) => x.res === 'food' || x.res === 'firewood');
    const withRows = (extra: typeof settle.rows) => {
      const t = structuredClone(s);
      t.work.reports.find((x) => x.slot === 'settlement')!.rows = [...base, ...extra];
      return board(t);
    };
    const one = withRows([{ res: 'hide', source: 'policy.tan_hides', delta: -3 }]);
    expect(one).toContain('data-row="hide"');
    expect(one).not.toContain('data-row="goods"');

    const two = withRows([
      { res: 'hide', source: 'policy.tan_hides', delta: -3 },
      { res: 'net', source: 'policy.tan_hides', delta: 1 },
    ]);
    expect(two).toContain('data-row="goods"');
    expect(two).not.toContain('data-row="hide"');
    expect(two).not.toContain('data-row="net"');
    const line = two.match(/data-row="goods"[\s\S]*?<\/button>/)![0];
    expect(line).toContain('물자');
    // (서버 렌더는 붙은 글 사이에 <!-- -->를 넣는다)
    const up = line.match(/가죽(?:<!-- -->)? <span class="([^"]+)">−3장<\/span>/)![1];
    const down = line.match(/그물(?:<!-- -->)? <span class="([^"]+)">\+1[^<]*<\/span>/)![1];
    expect(up).not.toBe(down);
    // 식량·장작 + 물자 한 줄 (+ 사람) = 많아야 4줄
    expect((two.match(/data-row="/g) ?? []).length).toBeLessThanOrEqual(4);
  });

  it('장부 순서: 얻은 것(큰 것부터) → 쓴 것(큰 것부터), 0.5kg 미만은 뺀다', () => {
    const rows = [
      { res: 'food', source: 'upkeep.food', delta: -285 },
      { res: 'food', source: 'village.gather', delta: 28 },
      { res: 'food', source: 'spoil', delta: -3 },
      { res: 'food', source: 'catch.reindeer', delta: 150 },
      { res: 'food', source: 'spoil', delta: 0.2 },
    ];
    expect(orderRows(rows).map((r) => r.delta)).toEqual([150, 28, -285, -3]);
  });

  it('떠남 (S2-d-3): 진행 화면에 줄기 장면, 이 계절의 결과 사람 칸에 "떠남"', () => {
    const s0 = toFirstSeason();
    s0.bonds['hunt_leader']!.level = 'turned';
    s0.arcs['rokan_north'] = { stage: 'leave', since: s0.turn - 1, opened: s0.turn - 1, pushed: 0, history: [] };
    const s = finishMonth(ch1, pick(ch1, s0, 'season_camp_work'));
    const early = html(<ProgressView def={ch1} state={s} index={1} onNext={noop} send={noop} />);
    expect(early).toContain('새벽에 창을 챙겨 북쪽 길로 나섰다');
    // 알림 칩은 그 단계의 글이 다 나온 뒤에 보인다 (서버 렌더링에서는 아직): 엔진 보고에 있는지만 본다
    expect(s.work.reports[1]!.alerts.filter((a) => a.kind === 'departed').map((a) => a.personId)).toContain('rokan');
    const result = board(s);
    expect(result).toContain('로칸 · 떠남 · 북쪽으로');
    expect(result).not.toContain('⟨');
  });

  it('족장 (S2-d-4): 돌보기 카드에 족장, 죽은 턴의 결과 사람 칸에 빈 자리 · 언제 정하는지, 다음 턴 계승 팝업', () => {
    const s0 = toFirstSeason();
    // 막을 길: 족장의 알림도 돌보기 카드에
    s0.chiefSeat.omens = [s0.turn - 1];
    s0.people['naru']!.ailments = [{ kind: 'weak', severity: 2, healsAt: 9999 }];
    s0.work.candidates = generateCandidates(ch1, s0);
    expect(decisionModel(tr, ch1, s0)!.choices.find((c) => c.policyId === 'village_care')!.meta).toContain('비틀거리는 족장을 돌봄');
    // 족장이 죽은 턴
    s0.chiefSeat.omens = [s0.turn - 2, s0.turn - 1];
    expect(applyCommand(ch1, s0, { type: 'debug', debug: { op: 'kill', personId: 'naru' } })).toBeUndefined();
    keepAlive(ch1, s0);
    const s = finishMonth(ch1, pick(ch1, s0, 'season_camp_work'));
    const result = board(s);
    expect(result).toContain('족장 · 자리가 빔 · 다음 전략을 정하기 전에 이을 사람을 고름');
    expect(result).toContain('data-person-kind="chief"');
    expect(result).not.toMatch(/[{⟨]/);
    // 다음 턴: 계승 팝업 — 후보 이름이 선택지에, 자리에 앉은 사람이 대가 문구에
    const next = run(ch1, s, { type: 'nextMonth' });
    const pop = sheet(next);
    expect(pop).toContain('누가 불가를 이을까');
    expect(pop).toContain('티르를 세운다');
    expect(pop).toContain('바르를 세운다');
    expect(pop).toContain('로칸이 반김 · 아샤가 꺼림 · 사냥 자리를 이을 사람이 없어짐');
    expect(pop).not.toContain('{');
    expect(pop).not.toContain('⟨');
    // 사건 화면 (S3-B-e-2): 후보 셋이 선택지, 선택지마다 그 후보의 초상 메달 (이름 없는 후보는 나이대 공통 실루엣)
    const m = decisionModel(tr, ch1, next)!;
    expect(m.choices.length).toBe(3);
    for (const c of m.choices) {
      expect(c.candidate, c.id).toBeDefined();
      expect(pop).toContain(`data-opt-candidate="${c.candidate!.personId}"`);
      expect(pop).toContain(`aria-label="${c.candidate!.title}"`);
      const p = next.people[c.candidate!.personId]!;
      if (p.named === undefined && !p.advisor) expect(c.candidate!.portrait, c.id).toMatch(/^portrait\.generic\./);
    }
    // 고른 뒤: 진행 · 결과 글의 "결정: ○○을 세운다"가 후보 이름으로 채워진다 (변수가 남지 않음)
    const crowned = choose(ch1, next, m.choices[0]!.id);
    const lines = crowned.work.reports.flatMap((r) => r.lines).filter((l) => l.group === 'event');
    const text = paragraphs(tr, ch1, crowned, lines).map((x) => x.text).join(' ');
    expect(text).toContain(`결정: ${m.choices[0]!.title}`);
    expect(text).not.toMatch(/[{⟨]/);
    // 계승 턴의 정산판: 계절 초 사건(계승)과 고른 것이 "있었던 일"에 들어간다
    keepAlive(ch1, crowned);
    const done = finishMonth(ch1, crowned.step === 'policy' ? pick(ch1, crowned, 'season_camp_work') : crowned);
    const b = board(done);
    expect(b).toMatch(new RegExp(`data-recap="opening"><span[^>]*>계절 초</span><p[^>]*>[^<]+<span[^>]*> (?:<!-- -->)?고른 것: ${m.choices[0]!.title}</span>`));
    expect(b).not.toMatch(/[{⟨]/);
  });

  it('첫 갈래 선물 출처 (S3-B-e-2, 계획 §8.1 e): 선택지마다 "누가 이미 알던 것 · 칸 1/3", 고른 뒤 명령판 연구 칸에도 같은 줄', () => {
    // 시드 ui-branch-1: 3월에 죽음이 없어 4월 첫 달에 첫 갈래가 온다 (죽음이 있으면 애도가 먼저)
    let s = springGame('ui-branch-1');
    s = pickFood(ch1, s);
    s = finishMonth(ch1, s);
    s = run(ch1, s, { type: 'nextMonth' });
    expect(s.work.decision?.kind === 'event' && s.work.decision.eventId).toBe('first_branch');
    const h = sheet(s);
    expect(h).toContain('아샤가 이미 알던 것 · 갈돌 1/3');
    expect(h).toContain('케른이 이미 알던 것 · 천막 보수 1/3');
    expect(h).toContain('로칸이 이미 알던 것 · 돌창 손질 1/3');
    expect(h.match(/data-opt-gift=""/g)).toHaveLength(3);
    // 고른 뒤: 명령판 연구 칸의 지금 목표에 시작 몫의 출처
    const after = choose(ch1, s, 'seed');
    expect(after.step).toBe('policy');
    const p = panel(after, 'research');
    expect(p).toMatch(/data-research-card="grinding_stone"[\s\S]*data-research-gift="">아샤가 이미 알던 것 · 갈돌 1\/3/);
    // 다른 칸에는 없다
    expect(p.match(/data-research-gift=""/g)).toHaveLength(1);
    // 그 달의 정산판: 첫 갈래(달 초 사건)와 고른 것이 "있었던 일"에, 아래 띠 연구 칸에 선물 출처 줄
    const b = board(finishMonth(ch1, pickFood(ch1, after)));
    expect(b).toMatch(/data-recap="opening"><span[^>]*>달 초<\/span><p[^>]*>[^<]+<span[^>]*> (?:<!-- -->)?고른 것: [^<]+<\/span>/);
    expect(b).toMatch(/data-gift="">아샤가 이미 알던 것 · 갈돌 1\/3</);
    expect(b).not.toMatch(/[{⟨]/);
  });

  it('계절 턴 최소 표시 (R1-a): 소제목 "초입 · 3월", 한가운데 결정 팝업, 이 철의 결과', () => {
    const s0 = toFirstSeason();
    expect(html(<SituationScreen def={ch1} state={s0} send={noop} />)).toContain('2년차 · 봄');
    const mid = pick(ch1, s0, 'season_camp_work');
    expect(mid.step).toBe('decision');
    expect(sheet(mid)).toContain('불가의 긴 밤');
    const midHtml = html(<ProgressView def={ch1} state={mid} index={2} onNext={noop} send={noop} />);
    expect(midHtml).toContain('초입 · 3월');
    expect(midHtml).toContain('한가운데 · 4월');
    expect(midHtml).toContain('계절 초 기준');
    // 오른쪽 기둥 (S3-B-d-2): 초입 · 한가운데 · 끝자락 · 결과, 이번 계절의 명령, 계절 초부터 지금까지
    expect(midHtml).toContain('이번 계절 진행 단계');
    expect(midHtml).toMatch(/data-mark="past"><span[^>]*><\/span><span[^>]*>초입<\/span><span[^>]*>3월<\/span>/);
    expect(midHtml).toMatch(/aria-current="step" data-mark="now"><span[^>]*><\/span><span[^>]*>한가운데<\/span><span[^>]*>4월<\/span>/);
    expect(midHtml).toMatch(/data-mark="next"><span[^>]*><\/span><span[^>]*>결과<\/span>/);
    expect(midHtml).toContain('이번 계절의 명령');
    expect(midHtml).toContain('계절 초부터 지금까지');
    expect(midHtml).not.toContain('상순');
    const end = choose(ch1, mid, 'big_fire');
    const late = html(<ProgressView def={ch1} state={end} index={3} onNext={noop} send={noop} />);
    expect(late).toContain('끝자락 · 5월');
    expect(late).not.toContain('상순');
    const result = board(end);
    expect(result).toContain('2년차 · 봄이 끝났다');
    expect(result).toContain('이 계절의 장부');
    expect(result).toContain('다음 계절로');
    expect(result).toMatch(/다음 계절로[\s\S]*>여름</);
    // 계절 턴의 회고 이름은 달 (3월 · 4월 · 5월)
    expect(result).toMatch(/>3월<\/span>[\s\S]*>4월<\/span>[\s\S]*>5월<\/span>/);
    expect(result).not.toMatch(/[{⟨]/);
  });

  it('결말 화면', () => {
    let s = newGame('ui-end');
    s.cohesion = 1;
    s.counters['low_cohesion_months'] = 2;
    s = pickFood(ch1, s);
    expect(s.step).toBe('ended');
    const h = html(<EndingScreen def={ch1} state={s} onQuit={noop} />);
    expect(h).toContain('흩어진 사람들');
    expect(h).not.toContain('⟨');
  });

  it('결말 다섯: 이름 · 문장 · 세 과제 · 부족의 기록 · 처음으로 (S3-B-g-2)', () => {
    const base = newGame('ui-end5');
    const ids = ch1.content.endings.map((e) => e.id);
    expect(ids.sort()).toEqual(['neolithic', 'ruin_extinct', 'ruin_leaderless', 'ruin_split', 'wanderers']);
    for (const e of ch1.content.endings) {
      const s = structuredClone(base);
      s.step = 'ended';
      s.ending = { id: e.id, kind: e.kind, month: s.month };
      const h = html(<EndingScreen def={ch1} state={s} onQuit={noop} />);
      expect(h).toContain(`data-ending="${e.id}"`);
      expect(h).toContain(tr.t(`ending.${e.id}.title`));
      expect(h).toContain(tr.t(`ending.${e.id}.chron`));
      for (const w of ['이야기의 끝', '세 과제', '굶지 않는 땅', '부족의 기록', '처음으로', '저장 파일 내보내기']) expect(h).toContain(w);
      expect(h).not.toMatch(/[{⟨]/);
    }
  });

  it('넘어가기 화면: 1년차 2월 정산 뒤 한 번 (S3-B-g-2)', () => {
    let s = createGame(ch1, { seed: 'ui-year', presetId: 'year1_feb' });
    s = run(ch1, s, { type: 'debug', debug: { op: 'kill', personId: 'tir' } });
    s = finishMonth(ch1, pickFood(ch1, passBriefing(ch1, s)));
    expect(s.step).toBe('settlement');
    expect(isYearTurn(ch1, s)).toBe(true);
    const h = html(withTree(<YearTurnScreen def={ch1} state={s} onNext={noop} />));
    for (const w of ['첫해의 끝', '이제부터 한 계절씩', '2년차부터는 명령 한 번에 한 계절(3달)이 지나간다.', '첫해의 기록', '첫해 정리', '잃은 사람', '티르', '켜진 칸', '남은 식량', '세 과제', '다음 계절로', '2년차 · 봄'])
      expect(h).toContain(w);
    expect(h).not.toMatch(/[{⟨]/);
    // 정산판의 큰 버튼은 "첫해를 돌아본다" (작은 줄 없음, S3-C §7)
    expect(board(s)).toContain('첫해를 돌아본다');
    expect(h).not.toContain('첫해를 돌아본다');
    // 1년차 다른 달 · 계절 턴의 정산에는 넘어가기가 없다
    const march = finishMonth(ch1, pickFood(ch1, springGame('ui-year-3')));
    expect(march.step).toBe('settlement');
    expect(isYearTurn(ch1, march)).toBe(false);
    const season = finishMonth(ch1, pickFood(ch1, toFirstSeason()));
    expect(isYearTurn(ch1, season)).toBe(false);
  });

  it('렌더 중 누락 키 경고가 없다', () => {
    expect(warn).not.toHaveBeenCalled();
  });
});
