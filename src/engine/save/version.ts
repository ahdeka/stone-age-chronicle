/** 세이브 포맷 버전. GameState 구조를 바꾸면 올리고 migrations에 변환을 추가한다.
 *  재설계(월/순 진행)부터 1로 다시 시작한다. 이전 설계의 세이브는 generation 검사에서 거부된다.
 *  1: 재설계 M1
 *  2: M2 화면 — 거처 채 수, 월초 보고·조언, 단계별 장부·알림·식량 시작/끝값
 *  3: M2 봄 시작 — 플레이어가 정한 부족 이름(tribeName)
 *  4: M2 전략 두 칸 — work.plan(전략마다 무리·원정지·짐), 시설(facilities)과 공사(projects), 아낀 양
 *  5: 3차 화면 — work.start에 며칠치·결속·일손·아픈 사람·다친 사람 (진행 화면의 "월초 기준", 이달의 결과의 증감)
 *  6: B 방향 R1 — 턴(state.turn, work.turn, 계절 턴), 발전 칸 상태(tech), 인물 줄기(arcs), 턴별 기록(history의 turn·kind·firstMonth)
 *  7: R1-b — 쿨다운을 턴 단위로 (달 단위였던 계절 턴 세이브의 값을 바꾼다), 발전 나무
 *  8: S1 — 연구(state.research), 칸 진척 단위 철 → 일, 칸 전략 → 연구 항목, 발전 칸 → 마을 일 칸
 *  9: S1 ⚑ 1차 — 명령 기록(state.commands), 턴 기록의 결속 · 굶은 날(history의 cohesion · hunger)
 *  10: S2-a — 이름 체계(이름은 핵심 인물 10명만: Person.named, Person.name 없앰, 사람 · 자리 · 사건 id 새 이름), 관계(bonds) · 이웃(neighbors) · 과제 점(goals) 자리
 *  11: S2-b — 이웃 상태(neighbors: 만남 · 사이 · 은혜 · 원한, 1년차 갈대호수 깃발을 옮김) · 세 과제의 점(goals: points · at · reached · path)
 *  12: S2-c — 조언자 관계(bonds: 단계 · 머문 판정 · 경고 · 자리에 앉은 달 · 판정 창 셈), 자리 잇기
 *  13: S2-c2 — 관계 셈을 턴 셈(turnTally)과 창 셈으로 나눔(1년차는 달마다 부호), 미는 카드가 받아들여진 횟수(pushTaken), 단계가 바뀐 턴(changedAt)
 *  14: S2-d-1 — 줄기 상태(arcs: 다음 단계 · 기다린 턴 · 열린 턴 · 밀린 철 수 · 지나간 단계 · 어떻게 끝났나), 사건 결정의 줄기(work.decision.arc)
 *  15: S2-d-2 — 미리 알림(bonds.omens: 알림을 받은 턴), 다 먹은 턴 이어짐(fedStreak), 애도로 회복할 자리(mourn)
 *  16: S2-d-3 — 떠난 사람(people.*.departed: 떠난 턴 · 달 · 순 · 줄기 · 까닭 · 따라간 사람 · 비운 자리)
 *  17: S2-d-4 — 족장의 자리(chiefSeat: 앉은 달 · 미리 알림 · 빈 자리), 옛 족장(people.*.chiefUntil)
 *  18: S2-e-0 — 사건 제목 줄 · 고른 것 줄의 사건 변수(Line.ev: 본문 키 · actor_* · seat_*). 선택 필드라 옛 줄은 그대로(화면은 기억으로)
 *  19: S2-e-1 — 이웃 방문(neighborVisit: 넘침 · 마지막 이웃 사건 턴), 이웃의 마지막으로 오간 턴(contact) · 숨은 힘(power, 선택), 깃발 opportunity.fireside_skipped 지움 */
export const SAVE_VERSION = 19;
