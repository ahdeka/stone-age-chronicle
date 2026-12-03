# S3-B 화면 개편 B안 「부족의 땅」 — 계획 (S3-B-0, 2026-12-03)

> 기준 시안: `docs/design/ui-b/`(png = 보이는 모습, html = 색 · 크기 · 간격 · 땅 그림 SVG 값). 결정: 2026-12-03 B안 확정, **S2-e는 S3-B 뒤**.
> 범위: `src/ui`, `src/assets`(그림 · 글꼴), 화면 문자열(`src/data/common/ko.ts`의 `ui.*` 키 — 화면 정보 키만 더하고 바꿈).
> 엔진 · 세이브 형식 · 콘텐츠 데이터(전략 · 사건 · 서술 문장)는 바꾸지 않는다. 필요해 보이는 곳은 §9 목록.
> 단계마다 멈추고 보고(캡처 `docs/design/ui-b/review/`, "사람이 직접 볼 것"), 승인 뒤 커밋 · push.

---

## 0. 결정 (2026-12-03)

| # | 결정 | 어디에 반영 |
|---|---|---|
| 1 | **진행 화면 장면 그림: 남긴다.** 새 그림은 만들지 않고, **바탕 땅 그림에서 그 장소를 잘라 계절 색만 입힌 작은 띠**로(같은 SVG를 viewBox만 장소 둘레로 좁혀 다시 씀). 장소가 없으면 야영지 둘레 | d 단계 · §4 |
| 2 | **정산판 장부: 남은 값을 크게 + 옆에 변화량(부호 · 색 — 증가 #9fd0a8, 경고 #f2a283)을 먼저, 줄을 펼치면 열 제목 처음 · 얻음 · 씀 · 남음.** 화살표는 쓰지 않는다(결정 7). 경고가 걸린 줄(굶주림 위험 · 장작 부족 등 — 상단 띠의 경고와 같은 잣대)은 **처음부터 펼친 상태** (2026-12-03 고침, 처음 결정은 "a → b"를 먼저) | f 단계 |
| 3 | **"아직 남은 일": 땅 위 표식 + 기록 탭.** 단 **기한이 이번 계절인 것(미리 알림 · 막을 길)은 상황 글(SeasonBrief)에 한 줄로도** 보인다 | b · c 단계 · §2.1 |
| 4 | **사건 선택지의 조언자: 엔진 읽기 함수 `optionBackers`**(동작 변화 없음, 단위 시험 하나). **엔진 변경은 이것뿐** — a 단계에서 넣음(`src/engine/events/backers.ts`) | e 단계 |
| 5 | **글꼴 서브셋은 하지 않는다**(`subset-font` 승인 안 함, CLAUDE.md "나중에 할 일"). a 단계에서 용량 실측 | §6 |
| 시험 한도 | `replay.test` 14턴 · `sim.test` 20턴 · `render.test` 모든 사건 팝업은 시험별 30초(전체 기본 한도 그대로), test:sweep 600초. **단계 보고마다 sweep 시간** | a 단계 |
| 장소 | **야영지 표식은 고정 id가 아니라 지금 거처에서 읽는다**(`state.campPlace` — 시작 `river_bend`, 굴로 옮기면 `north_cave`). §5 최종 연결표 | §5 |
| 1366×650 | **명령판 세 칸과 "한 계절을 보낸다" 버튼은 스크롤 없이 늘 보인다.** 안쪽 스크롤은 **상황 글과 기록 탭에만** | §7 · c 단계 |
| 1년차 | 달 턴 변형(달 단위 표기, 같은 세 칸 구조)을 단계마다 명시 | §8 |
| 7 | **화면 문자열에 화살표 · 기호 문자를 쓰지 않는다** (사용자 결정 2026-12-03). 금지: ← → ↑ ↓ ⇒ ➜ ↔ 등 화살표, ⓪①②③ 같은 원 숫자. 방향 · 변화 · 순서는 말, 숫자 부호(+3 / −2), 색(증가 #9fd0a8 · 경고 #f2a283), 배치, 표의 열 제목으로. 검사: `validate:content`의 `symbolIssues`(ko 문자열 전체 — 화면 키 · 콘텐츠 · 이야기 문장), **f 단계 전까지 경고, f에서 오류**(`SYMBOL_LEVEL`) | 모든 단계 · §11 · f 단계 |

### 0.1 처음 물은 것 (기록)

| # | 질문 | 제안 |
|---|---|---|
| Q1 | 진행 화면에 단계별 장면 그림(지금의 `report.scene` 레이어 그림)을 남길까 | **남긴다, 작게.** 땅 그림이 바탕이고, 이야기 패널의 지금 단계 덩이 머리에 가로 띠 그림(높이 96~120)을 둔다. CLAUDE.md "진행 단계마다 장면 그림"을 지키고, 레이어 그림을 래스터로 바꿀 자리를 남긴다. 1366×650에서 넘치면 띠를 72로 |
| Q2 | 정산판 장부를 "a → b"만 보일까 | **a → b + 며칠을 먼저, 줄을 누르면(Enter) 그 줄 아래에 시작 → 얻은 것 → 쓴 것 → 최종이 펼쳐진다.** CLAUDE.md 장부 순서 원칙을 지키면서 시안의 한눈 정산을 살린다 |
| Q3 | "아직 남은 일"(묻어 둔 고기 · 기다리는 손님 · 단서)을 어디에 | **땅 위 표식 + 기록 탭.** 묻어 둔 고기는 그 장소의 표식(뼈 아이콘), 기다리는 손님은 가장자리 방향 표식, 단서는 기록 탭. CLAUDE.md "월초 보고에 아직 남은 일을 보여 준다"는 표식으로 지킨다 |
| Q4 | 사건의 "누구의 말"을 정하는 좋아함 대조를 UI가 직접 할까, 엔진의 읽기 함수를 하나 내보낼까 | **엔진에서 읽기 함수 하나를 내보낸다**(§9-1, 동작 변화 없음). UI가 좋아함 규칙을 따로 베끼면 S5에서 규칙이 바뀔 때 갈라진다 |
| Q5 | 글꼴: Hahmlet · IBM Plex Sans KR을 더하고 Noto Sans KR을 뺀다. 늘어나는 양(§6 추정 +1~2.5MB)을 받아들일까, 쓰는 글자만 남기는 서브셋(npm 도구 `subset-font` 하나를 개발 의존성으로)을 할까 | **a 단계는 fontsource 묶음 그대로 넣고 실측**, 서브셋은 따로 승인받아 g 단계 끝에 |

---

## 1. 지금 `src/ui` 구조 (읽은 것)

| 파일 | 줄 | 하는 일 | B안에서 |
|---|---|---|---|
| `App.tsx` | 80 | 타이틀 → 인트로 → 게임, 번역기 · 테마 · `?preset=` | 그대로 |
| `screens/GameView.tsx` | 134 | 화면 고르기(상황 / 진행 / 결과 / 결말), 나무 판, T 키, 디버그 | **고침**: 탭 상태(상황 · 발전 나무 · 사람들 · 기록), 사건 화면을 따로 고름 |
| `screens/SituationScreen.tsx` | 330 | 긴 페이지(그림 · 소식 · 사람들 · 목표 · 남은 일 · 연대기 · 땅) + 전략 팝업 | **다시 짬** → 명령 화면 |
| `screens/ProgressScreen.tsx` | 349 | 왼쪽 그림 · 오른쪽 이야기 칸, 자동 진행, 결정 띠 · 팝업 | **다시 짬**(흐름 로직은 살림) |
| `screens/ResultScreen.tsx` | 304 | 순 회고 · 장부 · 이달 말 상자 · 사람 칸 | **다시 짬** → 정산판(계산 함수는 살림) |
| `screens/TitleScreen.tsx` · `IntroScreen.tsx` · `EndingScreen.tsx` | 66 · 115 · 48 | 타이틀 · 서막 10초 · 결말 | 타이틀 다시 짬, 서막 시간표 그대로 · 모양만, 결말 모양만 |
| `components/Decision.tsx` | 883 | **`decisionModel`(화면과 무관한 결정 모델)** + `DecisionPopup` | 모델 **살림**, 팝업은 사건 · 남은 고기 처리용으로만 남겼다가 e에서 지움 |
| `components/DecisionSheet.tsx` | 603 | 팝업 틀 · 칩 · 카드 · ⓪①② 단계 몸 | 카드 · 단계 몸은 명령판으로 옮기고 지움, `Chip` 모양은 지움 |
| `components/StatusBar.tsx` | 140 | 지표 바 · 단계 표시 · 나무 단추 · 설정 | **다시 짬** → 상단 띠 |
| `components/TechTree.tsx` | 408 | 겹쳐 뜨는 나무 판 + 칸 자세히 | **다시 짬**(마름모), 열쇠 · 판 로직 살림 |
| `components/SceneView.tsx` · `assets/scenes/layers.tsx` | 48 · 753 | 레이어 그림, 초상 | 레이어 그림은 사건 · 진행 띠용으로 남김, **초상은 실루엣 + 테두리빛으로 다시 그림** |
| `components/bits.tsx` | 74 | 위험 배지 · 숫자 굴림 · 커서 · 선 아이콘 | 배지는 전체 문장 그대로 · 모양만, 아이콘은 면 아이콘으로 늘림 |
| `components/HowToPlay.tsx` · `SettingsMenu.tsx` · `SaveControls.tsx` · `DebugPanel.tsx` | | 플레이 방법 · 설정 · 저장 · 디버그 | 그대로(모양만 패널로) |
| `flow.ts` · `story.ts` · `format.ts` · `techText.ts` · `villageText.ts` · `timing.ts` · `hooks/*` · `motion.tsx` | | 순수 함수 · 시간표 · 글 조립 | **그대로 살림** |
| `*.module.css`, `ui.module.css`, `theme/global.css` | 약 3,900 | 상자 · 칩 위주 스타일 | 새 토큰 · 패널 · 면 아이콘으로 다시 씀 |

---

## 2. 화면 → 컴포넌트 지도

```
App
└ GameView  (탭: situation | tree | people | record — 상황 탭이 기본, T = 발전 나무)
  ├ TopBand                      ← StatusBar 대신 (모든 화면 공통, 높이 54)
  │   Crest(문장) · TribeName · "구석기 · 무리" | Res×5(사람 · 식량 · 장작 · 가죽 · 결속) | Tabs | Date · SeasonsLeft · SeasonWheel · Settings
  ├ LandMap (바탕, 모든 게임 화면)  ← 새 파일 assets/land/*
  │   MapArt(season, camp) + Markers(소식 · 남은 일 · 사건 장소) + Route(고른 식량 전략) + Party(진행 중 무리)
  ├ [상황] CommandScreen          ← SituationScreen 대신
  │   ├ ResearchGoals   (왼쪽 위)  연구 다이얼 · 세 길(n/3 · 점 이름 · 다음 점) · 남은 기한
  │   ├ CouncilMedals   (왼쪽 가운데) 조언자 메달 넷 + 상태(알림 · 등 돌림 행동 줄 · 떠남 → 잇는 사람)
  │   ├ SeasonBrief     (왼쪽 아래) 제목 + 소식 2~3줄(타자)
  │   ├ CommandPanel    (오른쪽)   Section(연구) · Section(식량) · Section(마을 일 ×n) · Forecast
  │   │    └ ChoiceRow   이름 · 위험 단서(전체 문장) · 핵심 수치 · 권하는 메달 · (고르면) 조언자의 말
  │   └ GoButton        (오른쪽 아래) "한 계절을 보낸다" / "한 달을 보낸다"
  ├ ProgressView                  ← ProgressScreen 대신 (흐름은 flow.ts 그대로)
  │   StageTrail(오른쪽 위) · StoryPanel(왼쪽, 단계 덩이 + 결과 줄 + 알림 + 결정 띠) · OrderSummary(오른쪽, 명령 + 계절 초부터 증감) · Pause/Skip
  ├ EventView                     ← DecisionPopup(사건 · 계승 · 애도 · 남은 고기) 대신
  │   EventHead(이름 · 이야기) · Speakers(아치 둘 / 하나 / 없음 → 장면 그림) · OptionList(같은 무게 버튼)
  ├ SettlementBoard               ← ResultScreen 대신
  │   Title(“2년차 · 봄이 끝났다” + 한 줄) · Happened | Ledger(펼침) | PeopleNotes · Footer(연구 링 · 세 길 점 · "여름을 맞는다")
  ├ [발전 나무] TechBoard          ← TechTree 판 대신 (탭으로, 겹쳐 뜨지 않음)
  ├ [사람들] PeopleTab             인구 막대 · 일할/아픈/다친 · 거처 · 가죽, 조언자 메달 큰 것 + 맡은 일
  ├ [기록] RecordTab               연대기 · 아직 남은 일 · 땅 설명(사실 아이콘)
  └ EndingScreen (모양만)
TitleScreen(왼쪽 판 + 오른쪽 땅 그림) → IntroScreen(서막 10초, 땅 그림 바탕)
```

공통 부품 `src/ui/b/`(새 폴더): `Panel`(청동 이중 테두리), `Medal`(청동 테두리 원 + 초상), `ResIcon`(면 아이콘 + 값), `Diamond`(칸 · 명령 칸 아이콘), `HintText`(위험 단서 전체 문장), `BigButton`(황토 큰 버튼, 안쪽 테두리 둘), `Tabs`, `Ring`(연구 다이얼 · 링).

### 2.1 상황 화면의 살리는 것 → 갈 곳

| 지금 있는 것 | 어디로 |
|---|---|
| 머리글 + 소식(타자, 보일 때 시작) | SeasonBrief. 소식 하나하나는 장소가 있으면 땅 위 표식도 됨(§5) |
| 소식 아래 칩: 이번 턴 쓰는 양 · 저장분(S1-e) | 상단 띠 식량 · 장작 칸의 펼침(누르거나 포커스, 계산 줄) |
| 겨울 준비 칩(S1-d B1) | CommandPanel 식량 칸 머리 한 줄(가을 · 1년차 9~11월) |
| 굶은 날 칩(B7) | CommandPanel 식량 칸 경고 줄(#f2a283) + 상단 띠 식량 경고색 |
| 사람들 카드: 조언자 넷(이름 크게 · 맡은 일 작게 · 건강 · 조언) | CouncilMedals(이름 · 맡은 일 · 황토 점). 조언 대사는 메달을 누르거나 그 조언자가 권한 선택지를 고를 때 |
| 인구 비율 막대 · 일할/아픈/다친 · 거처 · 가죽 | 사람들 탭. 상단 띠에는 사람(일손)만 |
| 시대 목표 세 칸(n/3, 점 짧은 이름, 다음 점 강조) + 남은 기한(마지막 경고) | ResearchGoals |
| 아직 남은 일 | 땅 위 표식 + 기록 탭 (Q3) |
| 부족의 기록(연대기 4줄) | 기록 탭 |
| 땅 카드(사실 아이콘) | 기록 탭 |
| 전략 팝업 ⓪ 연구 카드(지금 목표 · 갈래별 다음 칸 · 쉰다, 3월 잠금, 켜진 목표 알림) | CommandPanel 연구 칸 (`PlanModel.research`) |
| ① 식량 카드(예상 수확 · 남음/모자람 · 잘 안 상함 · 이끄는 사람 · 사람 수 · 곳), 큰 일 | 식량 칸 ChoiceRow. 큰 일은 식량 칸에 "두 칸을 씀" 표시로 나오고 고르면 마을 일 칸이 잠김(지금 `togglePick` 규칙) |
| ② 마을 일 카드(실제 효과 두 줄 · 겨울 준비 이름표 · 모두 먹을 것 모으기 · 막을 길 한 줄 · 풀림 알림) | 마을 일 칸. 칸 아래 "남는 n명 · 채집 · 장작"(`PlanLabor`) |
| 연구 한 줄 · 이끄는 사람 줄(멈추면 경고) | 연구 칸 접힌 줄 |
| 고를 수 없는 조합 이유(`planError`) | GoButton 위 경고 줄, 버튼 흐림 |
| 조언자 카드 조언(`Advice.policyUid`) | ChoiceRow 오른쪽 메달 + 고른 줄 아래 말. 관계 대사는 지금처럼 단계가 바뀐 다음 턴에만(엔진이 이미 고름) |
| 미리 알림 = 초상 'hurt' + 알림 줄 | 메달에 다침 표시(테두리 깨짐 + #f2a283 점) + 메달 아래 알림 한 줄 |
| 오래 등 돌림 = 행동 줄 | 메달 아래 말 대신 행동 줄(기울임 없이 흐린 색) |
| 떠남 | 메달 자리에 잇는 사람 + 작은 "떠남 · 로칸" 줄 |
| 족장 자리 빔 | 계승 사건이 먼저 와서 상황 화면에서는 보이지 않음. 결과판 사람 칸에 그대로 |
| 나무에서 보기 · T · 숫자 키 · Enter · Backspace | 연구 칸 "발전 나무에서 보기", 숫자 키 = 펼친 칸의 선택지, Enter = 다음 칸 / 마지막이면 보내기, Backspace = 앞 칸 |
| 설정(속도 · 움직임 · 글자 크기 · 한 순씩 · 세이브 내보내기) · 플레이 방법 | 상단 띠 오른쪽 톱니 · 물음표 |
| 설정 "월초 전략 팝업 자동 열기"(`autoOpenPlan`) | **지움**(팝업이 없다). 저장된 설정 값은 읽고 무시 |

### 2.2 진행 · 사건 · 정산 · 나무의 살리는 것

- 진행: 자동 진행 · 일시정지(`flow.ts`), 단계 소제목 타자, 지난 단계 그대로 두기(다시 그리지 않음), 이야기 칸 안쪽 스크롤 + "새 글 아래에 있음", 줄기 장면 · 미리 알림 줄(`storyPeopleLine`), 알림(떠남 · 돌아옴 · 나음 · 다침), 등급 표시, 결정 띠 → **"결정하기"는 사건 화면으로 넘어감**(팝업 아님), "글 바로 보기" → "결과 보기", 계절 턴 수치 없는 서술(`seasonProgressLines`). 지표는 계절 초 기준 고정 → 오른쪽 OrderSummary의 "계절 초부터 지금까지"는 **이미 지난 단계 보고의 끝 값까지만**(지금 단계 글보다 앞서 숫자를 보이지 않게).
- 사건: 칩(`keyChips`)은 상단 띠 한 줄 요약(식량 며칠 · 장작 · 사람)으로, 선택지 대가 문구 그대로, 잠긴 선택지와 까닭, 위험 단서 전체 문장, 계승 사건 후보(`actor_*`), 애도, 남은 고기 처리(말할 사람 없음 → 장면 그림 + 목록).
- 정산: 순/단계 회고(`recapOf`), 장부 줄 계산(`orderRows` · `foldRows` · `pinnedRow`), 이달 말 물자 · 인구 한 줄, 사람 변화(`peopleChanges`), 나무 한 줄(`techSummary`), 새 과제 점 줄, 관계 판정 한 줄, 족장 자리 빔(언제 정하는지), "이 계절의 결과" 표기.
- 나무: 상태 넷 · 갈래 끝 · 부족 몫/선물 막대 · 숨음 · 잠김 까닭 · 쌍둥이 칸 하나만 · 연구 목표로 단추 · 연구 목표와 길 · 1년차 달 눈금 / 계절 턴 계절 눈금 · 방향키 · Esc · 칸 조언 한마디 자리.

---

## 3. 지울 것

- `DecisionSheet.tsx`의 팝업 틀(`DecisionSheet`, `PlanSteps`, `ChipRow`, `ChipView`, 칩 접기 "외 n개" 팝오버), `ChoiceCard`(그림 100px 카드). **e 단계 끝에 `DecisionPopup` 전체.**
- `SituationScreen.tsx`의 `LandCard`, `PeopleCard`, `MemoryCard`, `ChronicleCard`, `SituationNotes` 칩 줄(내용은 §2.1의 곳으로), "전략 정하기" 맥박 버튼.
- `StatusBar.tsx`의 `StepTrail`(진행 단계는 오른쪽 위 StageTrail로), 지표 증감 모드 `result`(정산판이 직접 보임).
- 나무 판의 겹쳐 뜨는 판 틀(탭이 됨), 돌아가기 버튼(2026-12-03 문구를 글자 버튼 "상황으로"로 바꿈 — 탭이 되면 탭 "상황"이 대신함).
- 설정 `autoOpenPlan`.
- CSS: `sheet.module.css`, `chrome.module.css`, `status.module.css`, `situation.module.css`, `progress.module.css`, `result.module.css`, `tree.module.css`의 상자 · 알약 규칙(단계마다 그 화면 것만, 남은 것은 g 끝에 정리).

---

## 4. 땅 그림 파일 (미리 만든 SVG, 지도 기능 아님)

`src/assets/land/` (새 폴더, React 컴포넌트가 아니라 **SVG 파일** — 래스터로 바꿀 때 파일만 바꾸게):

| 파일 | 내용 | 크기 목표 |
|---|---|---|
| `land.base.svg` | 층 넷(하늘 없음 — 내려다본 땅이라 "하늘" 층은 가장 어두운 바탕 #1c1815 면) · 먼 산(가장자리 #29211b) · 중경(숲 덩이 · 초원 · 늪 웅덩이 #201a15) · 물(강 굽이 #2b3a3f) · 전경(가장자리 어둠 #110e0b), 결 필터 하나(feTurbulence fractalNoise, 불투명도 0.08~0.10), 장소 이름 글자 없음(글자는 표식 층이 HTML로) | 60KB 안팎 |
| `land.camp.tent.svg` | 야영지 덩이(천막 실루엣 다섯 + 불 + 빛 번짐) — 바탕 위 같은 좌표계에 겹침 | 8KB |
| `land.camp.pit_house.svg` · `land.camp.village.svg` · `land.camp.cave.svg` | **자리만**(이번엔 천막 그림을 가리킴) | — |
| 계절 넷 | **파일을 늘리지 않고 CSS 변수로 색만 바꿈**: SVG의 `fill="var(--land-mid, #201a15)"` 같은 이름 붙은 면, 계절마다 `--land-*` 4~6개(봄 녹색 기운 · 여름 짙음 · 가을 황토 · 겨울 흰 회색 + 눈 결). 필요하면 겨울만 `land.snow.svg` 덧층(눈 점) | 겨울 덧층 10KB |

- 좌표계: viewBox `0 0 1600 1000`, 화면은 `preserveAspectRatio="xMidYMid slice"`. 표식 자리는 이 좌표계의 고정 점(아래 §5 표)을 화면 크기에 맞춰 % 위치로 바꿔 HTML로 겹친다(글자 · 포커스 · 화면 읽기 때문에 HTML).
- 매니페스트: `assets/manifest.ts`에 `map.base`, `map.camp.<거처>`, `map.season.<계절>`(색 묶음 id)을 더한다. 시안의 인라인 SVG는 값만 읽고 다시 그린다.
- 표식 아이콘(면, 24×24): 곰 · 늑대 · 순록 · 사슴 · 들소 · 물고기 · 새 · 낯선 사람 · 뼈(묻은 고기) · 불 · 사람 · 눈송이 · 물방울 — `src/ui/b/icons.ts` 한 곳(이모지 금지).
- 초상(메달 · 아치 액자 안): 지금 `portrait.<자리>` id를 **실루엣 + 테두리빛**으로 다시 그림. 조언자 색 케른 #9a958b · 로칸 #c07a3e · 아샤 #a5925a · 모라 #7f8f6a, 머리 모양 · 든 것으로 구별(케른 흰 수염 · 지팡이, 로칸 창, 아샤 이삭 · 머리띠, 모라 돌날 · 묶은 머리). 상태 둘(평소 · 다침). 이름 없는 후보(계승의 "가장 나이 많은 어른") · 잇는 사람(티르 · 바르 · 에루 · 루마)은 `portrait.generic.<나이대>` 자리 하나씩(다음 단계에서 그림을 정할 때까지 공통 실루엣).

---

## 5. 장소 id 연결표 (초안, UI 쪽 데이터 `src/ui/b/landMarks.ts`)

장소 id는 **엔진의 장소 id 그대로** 쓴다(`world.ts`).

**다시 확인 (2026-12-03, a 단계)**: 처음 문서의 읽기는 `camp` → `river_bend`, `river` → (물 자체)였다. "`camp` → `reindeer_ford`"는 아니다.
- **야영지(`camp`)는 고정 id가 아니다.** 표식과 경로의 출발점은 `state.campPlace`에서 읽는다. 시작은 `river_bend`(엔진의 `kind: 'river'`, 그림 `bg.camp_tents`, 마을 일 수확표가 있는 곳 — 시안의 "강 굽이 야영지"와 같은 곳)이고, 바위굴로 옮기면(`move_to_cave`) `north_cave`가 된다.
- **강(`river`)은 엔진의 장소가 아니라 땅 그림의 물줄기**다. 물고기 · 얼음 소식은 UI 쪽 닻 `@river`(야영지 옆 물줄기 위 한 점)에 단다. 닻은 장소 id와 섞이지 않게 `@`로 시작한다.
- **`reindeer_ford`(여울)는 위쪽 물줄기의 다른 곳**이다(순록 대사냥 · 사슴 건넘).

**c-1 확정 (2026-12-04)**: 자리는 상황 화면의 **안전 영역**(상단 띠 54 · 왼쪽 기둥 320 · 오른쪽 기둥 400 · 여백 16 · 간격 14를 뺀 가운데, `src/ui/b/layout.ts`) 안에 든다. 1366×650에서 안전 영역은 x 350~936 · y 68~634(px)이고, 표식 가운데는 땅 x 약 534~965 · y 226~779. 그래서 땅 그림 전체를 가운데로 모아 다시 그렸다(강 · 숲 · 초원 · 늪 경계, `tools/land/genLand.ts`). 시험 `src/ui/b/layout.test.ts`가 1366×650 · 1920×950 × 야영지 둘(강 굽이 · 바위굴)에서 모든 소식 표식 · 같은 자리 둘 쌓임 · 땅 이름 · 야영지 이름 · 경로 끝점 · 무리 글이 안전 영역 안인지 본다(글자 폭은 어림). 같은 자리 표식은 95씩 쌓이고, 땅 y 500보다 아래 자리는 위로 쌓인다. (b 단계 자리는 git 기록)

| 장소 id / 닻 | 땅 위 자리(1600×1000) | 표식 이름 |
|---|---|---|
| `state.campPlace` (야영지) | 장소 자리를 따름 · 이름은 아래 74 | `ui.land.camp.<거처>`: "잿빛강 굽이 야영지" · 굴이면 장소 이름 |
| `river_bend` | 690, 470 | 잿빛강 굽이 |
| `@river` (닻) | 860, 440 | 잿빛강 (`ui.land.river`) |
| `@snare` (닻, 올가미 자리) | 580, 370 | 야영지 이름 |
| `$near` (야영지 가까이, 늑대) | 강 굽이면 540, 430 · 굴이면 700, 420 (`CAMP_NEAR`) | 야영지 이름 |
| `north_forest` | 780, 290 | 북쪽 소나무 숲 |
| `north_cave` | 560, 290 | 북쪽 숲의 바위굴 |
| `east_steppe` | 920, 590 | 동쪽 초원 |
| `reindeer_ford` | 940, 330 | 초원의 여울 |
| `south_marsh` | 600, 740 | 남쪽 늪지 |
| `reed_lake` | 가장자리 쪽 1085, 770 (자리 = 표식의 오른쪽 끝, 무리 글은 왼쪽 150) | "갈대호수 쪽" (`ui.land.edge`) |
| 땅 이름 | 숲 740, 225 · 초원 920, 700 · 늪 600, 690 · 강 480, 610 | 흐린 글자 |

연결:
- **식량 전략 → 경로**: 출발은 `state.campPlace`, 도착은 전략 데이터의 `place`(`forest_hunt` → `north_forest`, `reindeer_big_hunt` → `reindeer_ford`, `season_forest_hunt` → `north_forest` …). `place`가 없는 전략(채집 · 어로 · 버티기)은 범주 → 닻 표(UI 데이터: `gather` → 야영지 둘레 짧은 고리, `fish` · `winter_fish` → `@river`, `snare` → 야영지 가까운 숲 가장자리). 없으면 경로 없이. 도착이 야영지 자신이면(굴에 살며 굴 근처 일) 경로 없이 야영지 표식만 강조.
- **소식 → 표식**: 소식 키 → 장소 · 아이콘 · 위험 여부(UI 데이터). 예: `news.bear.awake` → `north_forest` 곰 · 위험, `news.wolves.near` → 야영지(`state.campPlace`) 가까이 늑대 · 위험, `news.reindeer.migrating` → `east_steppe` 순록, `news.thaw` · `news.river_ice` → `@river` 물고기, `news.reed_lake.known` → `reed_lake` 낯선 사람, `news.deer.crossing` → `reindeer_ford` 사슴, `news.birds` → `south_marsh` 새, `news.nuts` → `north_forest` 열매. 장소가 없는 소식(굶주림 · 식량 낮음 · 장작 낮음 · 앓는 사람 · 날씨)은 표식 없이 SeasonBrief에만.
- **남은 일 → 표식**: 묻어 둔 고기 `cache.place` → 뼈 아이콘, 예약 손님(`scheduled`) → 사건 장소가 있으면 그곳, 없으면 `reed_lake` 가장자리.
- **진행 중 무리**: 고른 식량 전략의 장소 위 "사냥대 n명 · 이끄는 사람"(이끄는 사람이 없으면 "n명").
- 연결표 시험: 표에 있는 장소 id가 모두 `def.places`에 있음, 소식 키가 모두 ko에 있음(검증기는 콘텐츠용이라 UI 시험으로).

**b 단계 구현 (2026-12-04)** — `src/ui/b/landMarks.ts` · 시험 `landMarks.test.tsx`:
- 소식: 표식 표 `NEWS_MARKS` 11개 + 표식 없음 `NEWS_NO_MARK` 13개. **장 정의의 모든 소식 키가 둘 중 하나에만** 있어야 시험이 통과한다(새 소식을 넣으면 어느 쪽인지 정해야 함). 위 예에 더한 것: `news.bear.denning` → 굴 · 곰, `news.reindeer.north` → 여울 · 순록, `news.river_ice` → 강 · 눈송이(물고기 아님).
- 예약 사건: 손님 표식 `SCHEDULED_MARKS`(갈대호수 셋 → 가장자리 "손님이 온다") + 숨김 `SCHEDULED_HIDDEN`(`bear_wakes` · `bear_returns` — 플레이어가 모르는 일). 콘텐츠의 모든 예약 사건이 둘 중 하나에만(시험).
- 경로: 전략 `place` → id 표(`move_to_cave` → 굴, `recover_cache` → 묶인 은닉물 자리, `ice_hole_fishing` → 강) → 범주 표(`fish` → 강, `trap` → 올가미 자리, `gather` · `hold` · `store` → `$camp` 야영지 강조, `hunt` → 숲). 모든 식량 · 큰 일 전략에 경로가 정해짐(시험).
- 그림: `tools/land/genLand.ts`(시드 고정, 다시 돌리면 같은 파일)가 `src/assets/land/`에 `land.base.svg` 51KB · `land.camp.tent.svg` 1.5KB · `land.snow.svg` 11KB를 만든다. 계절 색은 `src/assets/land/palette.ts`(변수 26개 × 계절 넷), 매니페스트 `landManifest`(id 10개, `LAND_ID_LIST`). 굴 · 움집 · 마을 야영지 그림은 아직 천막을 가리킨다.
- 개발용 보기: `?dev=land`(`season=` · `camp=cave`), `?dev=portraits`. 캡처 도구 `tools/probe/capture.ts`(Vite를 스크립트 안에서 열고 닫음).

---

## 6. 글꼴과 용량

| 글꼴 | 쓰는 곳 | 굵기(제안) | 묶음 |
|---|---|---|---|
| Hahmlet | 제목(타이틀 · 사건 이름 · 정산 제목 · 패널 제목 · 이름) | 600 · 700 | korean + latin |
| Noto Serif KR | 이야기(소식 · 서술 · 사건 본문 · 대사 · 연대기) | 400 · 600 (있는 파일) | 그대로 |
| IBM Plex Sans KR | 정보 · 숫자(띠 · 라벨 · 선택지 줄 · 장부) | 400 · 600 (시안의 500은 600 또는 400으로) | korean + latin |
| ~~Noto Sans KR~~ | — | **뺀다**(400 · 500 · 700, 약 1.70MB) | |
| ~~Noto Serif KR 700~~ | — | **뺀다**(약 1.05MB, 굵은 이야기는 600) | |

- 지금 저장소의 글꼴: 12개 약 4.65MB(Noto Serif KR 약 3.04MB, Noto Sans KR 약 1.70MB).
- 더할 것(fontsource 5.x 묶음, **추정** — a 단계에서 받아 실측해 보고): Hahmlet korean 한 굵기 약 0.7~1.1MB × 2, IBM Plex Sans KR korean 한 굵기 약 0.6~0.9MB × 2, latin 각 15~30KB → **+2.6~4.0MB**. 뺄 것 −2.75MB. **합 약 4.5~5.9MB(지금 대비 −0.1 ~ +1.3MB).**
- **실측 (S3-B-a)**: woff2 12개 합 3.55MB(Hahmlet 600·700 약 0.48MB, IBM Plex Sans KR 400·600 약 1.11MB, Noto Serif KR 400·600 약 1.97MB).
- **Hahmlet 글자 대조 (2026-12-03, 일회성 스크립트 — Node 내장 Brotli로 woff2를 풀어 cmap을 읽음, 새 의존성 없음)**: ko 문자열 전체(공통 + 1장, 콘텐츠 포함)에 쓰인 글자 731개 중 Hahmlet 600·700에 없는 것은 `←`(U+2190, `ui.tree.back` · `ui.tree.backPlan`), `→`(U+2192, `settle.food` · `settle.firewood` · `ui.result.tree.*` 등 19곳), `①`(U+2460, 개발용 프리셋 한 줄 2곳) 셋뿐. 한글은 모두 있음. → **화살표 · 기호 금지 원칙(§0 결정 7)으로 해소**: ← 2곳은 "상황으로", ① 2곳은 문장("첫 장면")으로 바꿨고(2026-12-03), → 19곳은 f 단계에서 없앤다.
- 파일은 `src/assets/fonts/`에, 라이선스 `OFL.txt`에 Hahmlet(SIL OFL 1.1) · IBM Plex Sans KR(SIL OFL 1.1) 저작권 줄을 더함. `fonts.css`의 @font-face만 고침, 실행 중 외부 요청 없음(시안 html의 Google Fonts 연결은 옮기지 않음).
- 서브셋(Q5): 쓰는 글자는 ko 문자열 전체에서 나온다(문자열이 모두 데이터라 모을 수 있음). Hahmlet은 제목에만 쓰므로 서브셋하면 수십 KB. 도구가 필요하다(python 없음 → npm `subset-font` 개발 의존성, 승인 필요). 하면 g 단계 끝.

---

## 7. 1366×650에 들어가는 방법

공통: 상단 띠 54 → 남는 높이 596. 화면 전체 `height: 100dvh; overflow: hidden`(정산판 · 나무 · 사건 · 명령 화면 모두 페이지 스크롤 0). 높이 760 아래에서 "낮은 화면" 규칙(간격 · 메달 · 버튼 높이를 줄임)을 한 곳(`--h-tight`)에서.

| 화면 | 1366×650에서 | 안쪽 스크롤이 생길 수 있는 곳 |
|---|---|---|
| 명령(상황) | 왼쪽 기둥 폭 320: ResearchGoals 170(세 길은 한 줄에 이름 + 점 셋) · Council 4×52 = 208 + 머리 20 · SeasonBrief 140(제목 1줄 + 2~3줄 + 이번 계절 기한 한 줄). 오른쪽 폭 400: CommandPanel = 접힌 칸 2 × 52 + 펼친 칸(머리 40 + 선택지 줄 n × 50 + 고른 줄의 말 40 + 남는 사람 줄 22) + 계절 끝 예상 22 + GoButton 72. **결정(2026-12-03): 명령판 세 칸과 GoButton은 스크롤 없이 늘 보인다.** 선택지가 많으면 펼친 칸의 줄을 한 줄(이름 + 위험 단서 + 수치, 50 → 40)로 줄이고, 그래도 넘치면 고른 줄의 말을 접는다(메달만). 마을 일 칸이 둘이 되면 펼친 칸은 늘 하나만 | **상황 글(SeasonBrief)만** |
| 진행 | 왼쪽 이야기 패널 폭 560 · 높이 꽉, 오른쪽 위 StageTrail 90, 그 아래 OrderSummary(명령 셋 3 × 40 + 증감 셋) | **이야기 패널**(지금과 같음, 새 글 따라가기 — 이야기 글이라 "상황 글"과 같은 갈래로 봄) |
| 기록 탭 | 연대기 · 아직 남은 일 · 땅 설명 | **기록 탭 몸** |
| 사건 | 아치 액자 높이 = min(380, 남는 높이 × 0.55) → 1366×650에서 약 300. 가운데 기둥 폭 420: 제목 · 이야기 4줄 · 선택지 2~4 × 64. 선택지 4개 + 이야기 6줄이면 아치를 240으로 | 사건 이야기(6줄 넘으면, 드묾) |
| 정산 | 판 여백 24, 제목 70, 세 칸 각 5줄(있었던 일은 계절 턴 3 · 달 턴 3), 아래 띠 72. 장부 줄 펼침은 한 번에 하나 | **있었던 일 칸**(알림이 많은 턴), 펼친 장부 줄 |
| 발전 나무 | 갈래 셋 × 줄 높이 170, 칸 마름모 64, 칸 이름 + 상태 2줄(켜지면 줄 1줄은 숨김 → 칸 자세히에서) · 오른쪽 자세히 폭 320 | 칸 자세히의 기록 줄 |
| 타이틀 | 왼쪽 판 폭 560, 제목 크기 clamp(64px, 11vh, 120px) | 없음 |

글 기둥: 이야기 글은 `max-width: 36em`(한글 34~38자 실측, 17px · 줄 높이 1.7). 모바일 세로(640 미만)는 상단 띠 두 줄 · 땅 그림 위쪽 40% · 명령판은 아래에서 올라오는 판(지금 시트 규칙을 옮김) — 이번 단계 측정 범위는 데스크톱 둘, 모바일은 깨지지 않음만.

---

## 8. 단계 나누기

| 단계 | 내용 | 완료 확인 |
|---|---|---|
| **a 토대** | 토큰(theme 한 곳, §토큰 표의 CSS 변수 전부), 글꼴 셋(§6, 실측 보고), `Panel` · `Medal` · `ResIcon` · `Diamond` · `HintText` · `BigButton` · `Tabs` · `Ring`, 면 아이콘 묶음, **TopBand**(지금 화면들 위에 꽂아 StatusBar를 대신). 결속은 말(`cohesionBand`), 식량은 며칠 먼저 · kg 작게, 날씨는 날짜 옆 작은 아이콘 | 지금 화면이 깨지지 않음, 명암비 시험(토큰), 렌더 시험의 지표 바 기대 갱신 |
| **b 땅 그림** | `land.base` · `land.camp.tent` · 계절 색 넷 · 겨울 덧층, `LandMap`(바탕 + 표식 + 경로 + 무리) 부품, 연결표(§5) + 시험, 초상 다시 그림(메달 · 아치용) | 계절 넷 × 표식 캡처, 파일 크기 |
| **c 상황(명령)** | CommandScreen 전체, 탭 셋(사람들 · 기록 · 발전 나무는 아직 지금 판), 키보드, 계절 끝 예상 | 1366×650 · 1920×950 × (봄 시작 3월 · year1_feb · year2_spring · kern_warn2 · mora_turned) 페이지 스크롤 0, 펼친 칸 안쪽 스크롤 위치 기록. **popupSweep을 CommandPanel 훑기로 옮김** |
| **d 진행** | ProgressView(땅 어둡게 · 무리 표식 · 단계 띠 그림(Q1) · 결정 띠 → 사건 화면) | 자동 진행 · 일시정지 · 빨리 보기 · 다시 그림 없음(§21.4 측정 다시 만듦) |
| **e 사건** | EventView(아치 둘 / 하나 / 없음), 계승 · 애도 · 남은 고기 처리, `DecisionPopup` · `DecisionSheet` 지움, 사건 대가의 → 12곳을 문장으로(§8.2) | chief_succession · rokan_demand · 모든 사건 렌더 시험(누락 문자열 없음) |
| **f 정산** | SettlementBoard(세 칸 · 장부 펼침(결정 2) · 아래 띠), 정산 · 결과 · 명령 줄의 → 7곳 없앰(§8.2) | 이달 말 상자 시험 · 장부 순서 시험 옮김, `validate:content` 기호 검사를 오류로(경고 0 → 오류 0) |
| **g 나무 · 타이틀** | TechBoard(마름모, 탭), Title, 서막 모양, 결말 모양, 남은 CSS 정리, (승인되면) 글꼴 서브셋 | **test:sweep**, 키보드만으로 서막 → 1년차 → 넘어가기 → 계절 턴 한 바퀴 |

**1년차 달 턴 변형 (단계마다 함께 만든다)**: 같은 세 칸 구조(연구 · 식량 · 마을 일)에 달 단위 표기.
- a: 상단 띠 날짜 "1년차 · 봄 · 3월"(계절 턴은 "2년차 · 봄"), 남은 계절은 같은 잣대, 진행 중 기준 "월초 기준"(계절 턴 "계절 초 기준").
- c: 명령판 제목 "이번 달의 명령", 버튼 "한 달을 보낸다" · 아래 줄 "3월 · 명령 셋 확정", 계절 끝 예상 대신 "달 끝 예상", 연구 칸 3월은 잠금 줄(`research.closed`), 1년차 마을 일의 "겨울 준비" 이름표, 큰 일(두 칸을 씀). 시험 프리셋: 봄 시작 3월 · 4월(첫 갈래) · `year1_feb`.
- d: 단계 이름 상순 · 중순 · 하순, 소제목 "상순 · 1~10일", OrderSummary "달 초부터 지금까지".
- f: 정산판 제목 "1년차 · 봄 · 3월이 끝났다", 아래 버튼 "4월을 맞는다", 2월 정산은 "2년차 봄을 맞는다"(넘어가기 자리).
- g: 발전 나무 달 눈금(1년차) / 계절 눈금.

### 8.0 c 단계 나눔 (2026-12-04 사용자)

- **c-1 땅 · 배치 · 패널 틀 (2026-12-04 끝, 승인 대기)**: `SituationScreen`을 명령 화면 배치로 다시 짬 — 바탕 `LandMap`(화면 전체, 소식 표식), 상단 띠 + 탭 넷(상황 · 사람들 · 기록 · 발전 나무), 왼쪽 기둥(연구 다이얼 · 세 길 한 줄씩 · 남은 기한 / 불가의 회의 메달 넷 한 줄, 누르면 그 조언자의 말 / 이번 계절의 상황 — 안쪽 스크롤), 오른쪽 기둥(명령판 틀: 연구 · 식량 · 마을 일 머리와 지금 값, 이번 턴 쓰는 양 칩 / 큰 버튼 "전략 정하기" — c-1에서는 예전 전략 팝업을 연다, 팝업 아래 띠는 끔). 사람들 · 기록 탭 판은 가운데 안전 영역에 겹쳐 뜨고(땅을 어둡게), 고르지 않은 탭도 DOM에 숨겨 둔다. 바위굴 야영지는 천막 없이 입구 불빛만(`land.camp.cave.svg`), 개발용 프리셋 `year2_cave`. 개발용 주소 `?go=1`(시작 · 서막 건너뜀) · `?measure=1`(화면 측정, `src/ui/dev/measure.ts`), 캡처 도구 `--measure`.
  - 측정(헤드리스 Chrome, prefers-reduced-motion): year1_feb · year2_spring · grey_river_autumn · year2_cave · 봄 시작 3월 × 1366×650 · 1920×950 — 페이지 스크롤 0, 잘림 0, 화면 밖 0. 안쪽 스크롤은 1366×650의 상황 글만(+228~274px, 머리글과 소식 한두 줄이 보임).
- **c-2 명령판 내용**: 칸 셋의 선택지 · 권하는 조언자(`optionBackers`) · §8.1의 박차 손해 미리 보기와 "묶인 일" 자리 · 1년차 달 턴 변형. 전략 팝업을 명령판으로 바꾸고, 소식 아래 칩(쓰는 양 · 저장분 · 겨울 준비 · 굶은 날)은 상단 띠 펼침 · 식량 칸 머리로(§2.1). 끝에 test:sweep.
  - 1366×650에서 상황 글이 머리글 + 약 1.5줄만 보임 → c-2에서 명령판을 채우면서 왼쪽 기둥의 높이 배분을 다시 보고, 상황 글이 최소 4줄은 보이게 할 것(메달 줄 · 세 길을 줄이는 쪽 검토).
  - 표식끼리 겹침 시험 추가(같은 자리에 쌓인 표식, 강 · 여울 표식과 이름 글 포함, 1366 · 1920).

### 8.1 플레이 후기 반영 (2026-12-03 S3-B-a 플레이, 기록만 — 그 단계에서 구현)

세이브 `docs/playtest/s3b-a-play-y5winter.json`, 요약은 `docs/playtest-log.md` "S3-B-a 사람 플레이".

| 단계 | 할 일 |
|---|---|
| **c 명령판** | **"연구에 박차" 칸에 손해 미리 보기.** 박차 없이도 이번 턴에 목표 칸이 켜지면 한 줄: "박차 없이도 이번 계절에 {칸}이 켜진다 · 남는 몫은 절반만 다음 칸으로"(1년차는 "이번 달"). 계산은 엔진 `previewPlan`의 연구 미리 보기 값(`PlanPreview.research`)으로 — 박차 없는 미리 보기와 비교. 자동으로 사람을 돌리지는 않는다. 새 문자열은 `ui.*` 키 |
| **c 명령판** | **"묶인 일" 줄 자리.** 식량 · 마을 일 칸 위에 여러 턴 사람이 빠져 있는 일 한 줄이 들어갈 자리를 비워 둔다(지금 표시할 것은 없음 — S4a 밭 구조, CLAUDE.md "나중에 정할 것"). 1366×650 높이 계산(§7)에 이 줄 22를 넣어 둔다 |
| **e 사건** | **첫 갈래 선물이 보이게.** 4월 첫 갈래 사건의 선택지와 결과 줄에 누가 준 몫인지 적는다(예: "아샤가 이미 알던 것 · 갈돌 1/3"). 플레이어가 연구 33% 시작을 버그로 오해했다. 결과판 · 연구 칸의 시작 몫에도 같은 출처 한 줄 |

### 8.2 화살표 · 기호 없애기 (§0 결정 7)

- **지금 바꾼 것 (2026-12-03)**: `ui.tree.back` · `ui.tree.backPlan` → "상황으로", `preset.mora_turned.tagline` · `preset.rokan_demand.tagline`의 ① → "첫 장면".
- **ko 문자열의 → 19곳** (`validate:content` 경고 19) — 2026-12-03 나눔:
  - **e 단계(사건)에서 — 사건 선택지 대가 12곳**(교역 · 맞바꿈, 콘텐츠 문자열): `event.reed_lake_first_meeting.opt.trade_hides` · `event.reed_lake_trade.opt.hides_for_fish` · `.ask_bark` · `event.reed_lake_return.opt.trade` · `event.reed_lake_autumn.opt.trade_big` · `.trade_small` · `.meat_for_fish` · `event.strangers_smoke.opt.trade_hides` · `.bear_hide` · `event.reed_lake_winter_visit.opt.trade` · `.ask_bark` · `event.firewood_night.opt.burn_hides`의 `.cost` → 문장으로("가죽 3장을 주고 말린 물고기 약 70kg을 받는다"). 데이터 문자열만 고치고 효과는 그대로.
  - **f 단계(정산)에서 — 정산 · 결과 · 명령 줄 7곳**: `settle.food` · `settle.firewood` · `settle.population` · `ui.result.tree.doneFrom` · `ui.result.tree.work` · `ui.plan.research.run` · `ui.village.boost` → "남은 값을 크게 + 변화량(부호 · 색)", 펼치면 열 처음 · 얻음 · 씀 · 남음(결정 2). 연구는 "{칸} 67% · +33"처럼.
  - **f 끝**에 `tools/lib/validate.ts`의 `SYMBOL_LEVEL`을 `'error'`로(e · f가 끝나면 ko 문자열의 금지 문자 0).
- **ko 밖, UI 코드에 박힌 기호 2곳**: 시험 `src/ui/symbols.test.ts`(src/ui의 .ts/.tsx 문자열 리터럴 · JSX 글자, 주석 제외)의 **예외 목록**에 있다. 고치는 단계에서 예외에서 뺀다: `TechTree.tsx`의 연구 길 `join(' → ')`(g 단계, "길: 갈돌, 끌개 순서로"처럼 말로), `ProgressScreen.tsx`의 "새 글 아래에 있음 ↓"(d 단계, 글만).

각 단계 끝: typecheck · npm test · validate:content · build, 캡처(헤드리스 Chrome + CDP, prefers-reduced-motion, 스크립트 끝에서 Chrome 닫음) → `docs/design/ui-b/review/<단계>-<화면>-<폭>.png`, 보고 끝 "사람이 직접 볼 것".

---

## 9. 엔진 변경이 필요해 보이는 곳 (하지 않음, 승인 필요)

1. **사건 선택지를 미는 조언자(Q4)**: 좋아함 대조 `itemScore`는 `engine/people/bonds.ts` 안에만 있고 `engine/index.ts`로 나오지 않는다. 제안: 읽기 함수 `optionBackers(def, state, eventId, optionId): seatId[]`(좋아함 +, 싫어함 −, 동작 변화 없음, 시험 하나)를 내보낸다. 안 되면 UI가 `SeatDef.likes`와 선택지 `tags`를 직접 맞춘다(규칙 베끼기).
2. 그 밖은 엔진에 이미 있다: 전략 `place`, `currentPlace`, `cohesionBand`, `Advice.policyUid` · `portrait`, `BondState.changedAt`, `departedPeople`, `omenHolders`, `previewPlan` · `probeTurn`(계절 끝 예상), `PlanLabor`(남는 사람 · 채집 · 장작), `seasonsLeft`, `goalView`, `techView`.
3. **마을 일 칸 둘**: 엔진의 plan은 칸(`slot`)마다 하나다. 명령판은 `PlanModel`의 칸 목록을 돌며 Section을 만들게 짜서(칸 이름 · 개수를 하드코딩하지 않음) 엔진이 칸을 늘리면 화면은 그대로 따라오게 한다. 엔진 쪽은 S4a.
4. 콘텐츠: 시안의 문구 중 데이터에 없는 것(예: 발전 나무 칸의 "켜지면 · …" 한 줄)은 이미 `techView.opens`에 있다. 새 화면 문자열은 `ui.*` 키로만 더한다(화면 정보 표기 원칙 · "철" 금지 검증기 적용).

---

## 10. 시험 영향

| 시험 | 영향 |
|---|---|
| `src/ui/render.test.tsx`(30개) | 화면마다 다시 씀(단계별). 지금 시험의 **내용 기대**(누락 키 없음, 위험 단서 전체 문장, 막을 길 한 줄, 떠남 · 족장 빈 자리, 결속 정수 아님 → 이제 말, 남은 기한, 장부 순서, 이달 말 상자, 계절 턴 표기)는 그대로 옮기고, 클래스 · 팝업 단계 기대만 바꾼다 |
| `src/ui/popupSweep.test.tsx` · `npm run test:sweep` | c 단계에서 `DecisionPopup` ⓪①② 대신 `CommandPanel`(칸마다 펼침)을 같은 조합(시드 셋 × 12달 + 계절 턴)으로 그림. 오류 재발 막기(큰 일 + 연구 상태) 목적은 같음 |
| `flow.test.ts` · `story.test.ts` | 그대로 |
| `assets/manifest.test.ts` | 새 id(`map.*` · `portrait.generic.*`) 연결 검사 |
| 새 시험 | 장소 연결표(§5), 탭 키보드, CommandPanel 칸 목록이 `PlanModel`에서 나옴(칸 하드코딩 없음), 토큰 명암비(본문 AAA, 패널 위 보조 글자 4.5:1 이상) |
| `architecture.test.ts` | 그대로(엔진 → UI import 없음) |

---

## 11. 원칙 점검 (구현할 때 지킬 것)

- 화면 정보에 "철" 없음(시안 문구 바꿔 읽기: 이번 계절의 명령 · 한 계절을 보낸다 · 남은 계절 n · 계절 끝 예상 · n계절 남음, 1년차는 이번 달의 명령 · 한 달을 보낸다 · 상순 · 중순 · 하순).
- 위험 단서는 전체 문장(시안의 "거의 확실" 금지). 선택지 문구 · 대가는 데이터 그대로("대가 없음" 금지).
- 관계 수치 · 단계 이름(믿음 · 보통 …)은 화면에 없음. 결속은 말(단단함 · 보통 · 흔들림 · 무너짐 — 지금 `cohesion.*` 키).
- 빛은 하나: 황토(불 · 해 · 고른 것 · 큰 버튼)만 색, 나머지는 명도. 상자는 화면당 몇 개, 고른 것만 강조, 알약 칩 없음.
- 숫자는 아라비아 숫자, 식량은 "15일" 먼저 · "430kg" 작게.
- 화살표 · 원 숫자 없음(§0 결정 7). 변화는 숫자 부호와 색, 순서는 배치와 열 제목. 시안의 "⓪①②" 단계 표시 · "a → b"도 바꿔 읽는다.
- 다시 그림 · 깜빡임 없음, 빨리 보기, prefers-reduced-motion, 키보드만으로 한 바퀴.
