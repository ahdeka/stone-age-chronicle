# 개발용 주소 · 측정 도구
> 2026-12-09 CLAUDE.md 정리 때 옮김 (원문 그대로).

## 측정 도구
- 화면 캡처 · 측정: `npx tsx tools/probe/capture.ts --cdp [--measure] [--motion] [--font 1|2|3] <이름>=<주소인자> … --out docs/design/ui-b/review` (세 기준 크기 1366×650 · 1536×695 · 1920×950, 도구 안에서 개발 서버를 열고 닫음). 사용법은 파일 머리 주석.
- 키보드 · 진행 측정: `npx tsx tools/probe/progress-probe.ts` (기본 43경우), `--flow` (카드 판 흐름), `--tour` (서막부터 키보드만으로 몇 턴), `--tree` (발전 나무), `--shots <폴더>`. 사용법은 파일 머리 주석.
- 함정은 메모리 "측정 도구 함정"과 `docs/archive/claude-md-2026-12-09.md`의 단계별 기록에 있다.

## 개발용 주소 인자 (원문)
  - **개발용 주소 인자**: 개발 모드(`npm run dev`)에서만 `?preset=<프리셋 id>`로 숨은 프리셋을 고른다. `?preset=year1_feb` = 1년차 2월 월초 시작(S1-c, 짧은 플레이 확인용), `?preset=year2_spring` = 2년차 봄 시작(R2-c-1, 갈돌 켜짐·끌개 절반 선물, 34명·15일치). 예: `http://localhost:5173/?preset=grey_river_autumn` → "새로 시작" (숨은 늦가을 시작, 1년차 11~2월 넉 달 뒤 2년차 봄). `?go=1`을 더하면 시작 화면 · 서막을 건너뛰고 바로 게임(캡처용), `?measure=1`은 화면 측정, `?dev=land` · `?dev=portraits`는 그림 보기, `?preset=year2_cave` = 바위굴에 사는 2년차 봄(S3-B-c-1), `?pick=<전략 id>` = 그 전략을 고르고 그 칸을 펼친 명령판, `?bound=1` = 명령판 "묶인 일" 보기 줄(S3-B-c-2), `?debug=1` = 디버그 패널을 처음부터 보임(기본은 숨김, 게임 중 ` 키로 켜고 끔), `?stage=early|mid|late` = 첫 턴을 그 단계에 세움(S3-B-d-1), `?turns=N` = 먼저 N턴을 보냄 · `?fill=N` = 진행 단계마다 N자 시험 글 · `?probe=1` = 측정 함수를 창에 걺(S3-B-d-2), `?stage=result` = 첫 턴을 정산판까지 · `?kill=<사람 id>[:<까닭 id>]` = 첫 턴 명령 전에 그 사람을 죽임(까닭을 주면 "디버그" 대신 그 까닭, S3-B-f), `?kill=a:x,b:y` 여러 사람 · `?tree=<칸>|1` · `?save=<docs/playtest 파일>` · `?research=<칸>`(S3-B-g-1), `?year=1` = `?stage=result`로 1년차 2월 정산에 세웠을 때 넘어가기 화면 · `?title=1&save=<파일>` = 그 세이브를 이어 할 판으로 둔 시작 화면 · `?intro=1` = 서막부터 · `?ending=<결말 id>` = 그 결말로 끝난 판 · `?tab=people|record` = 상황 화면 그 탭(S3-B-g-2), `?save=<파일>&at=<턴>[:plan]` = 세이브 명령 기록을 다시 넣어 그 턴의 정산판(:plan이면 명령 화면) · `&goods=<물자>:<수>` = 그 정산에 물자 줄 · `&wide=1` = 넓은 장부 강제(2026-12-08), `?force=<사건 id>` = 첫 턴 명령 화면에 그 사건을 월초 사건으로 띄움(`&event=1`이면 사건 화면을 바로, 사건 무게 캡처 · `progress-probe` `ev-small`, S3-C-3). 빌드에서는 무시된다.
