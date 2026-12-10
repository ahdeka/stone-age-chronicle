// 화면 시간 설정 (엔진 balance가 아니라 화면 쪽 설정이다)
// 속도 이름(느림/보통/빠르게)과 기본값(보통)은 설정 화면 그대로이고, 화면마다 배율이 다르다.
//
// 2026-11-24 3차 피드백: 진행 화면만 한 단계씩 빨라졌다.
//   새 느림 = 예전 보통, 새 보통 = 예전 빠르게, 새 빠르게 = 예전 빠르게의 2배.
//   인트로, 월초 소식 타이핑, 화면 등장 움직임은 예전 배율 그대로다.

export type Speed = 'slow' | 'normal' | 'fast';
export type AutoDelay = 'short' | 'normal' | 'long';

/** 인트로, 월초 소식, 화면 등장 움직임(--motion-scale)의 시간 배율 */
export const STORY_SPEED_MUL: Record<Speed, number> = { slow: 1.5, normal: 1, fast: 0.6 };

/** 진행 화면(상순·중순·하순)의 시간 배율: 타이핑과 순 사이 쉬는 시간 모두 */
export const PROGRESS_SPEED_MUL: Record<Speed, number> = { slow: 1, normal: 0.6, fast: 0.3 };

/** 진행 화면의 기본 시간(ms, 배율을 곱하기 전) */
export const PROGRESS_TIMING = {
  /** 글자당 */
  perChar: 30,
  /** 화면이 열린 뒤 첫 글까지 */
  startAt: 1200,
  /** 문단 사이 */
  paraGap: 600,
  /** "결정이 필요하다" 띠가 뜬 뒤 결정 팝업이 저절로 열리기까지 */
  decideOpen: 1500,
} as const;

/**
 * 인트로 시간(ms, 이야기 배율 STORY_SPEED_MUL을 곱하기 전). 2026-11-25 4차 피드백: 시작부터 "첫 달을 시작한다"까지 약 8초(실측 7.1초)
 * → 2026-12-03 S2-c3: 약 10초 (글자당 35 → 48, 줄 사이 400 → 700, 끝 400 → 600. 봄 시작 4줄 103자 기준 계산 약 10.1초).
 * 풍경 등장 1.5초(intro.module.css의 sceneIn과 같다) → 4줄 타이핑 → 부족 이름 → 버튼(intro.module.css의 .later2 지연 1초).
 */
export const INTRO_TIMING = {
  /** 첫 글까지 (풍경이 다 나타난 뒤) */
  startAt: 1500,
  /** 글자당 */
  perChar: 48,
  /** 줄 사이 */
  lineGap: 700,
  /** 마지막 줄 뒤 부족 이름까지 */
  tail: 600,
} as const;

/** 마지막 단계 글이 끝난 뒤 정산판으로 저절로 넘어가기까지: 순 사이 쉬는 시간의 몇 배 (S3-C-4, 2026-12-10 사용자) */
export const RESULT_WAIT_MUL = 2;

/** 서술이 다 나온 뒤 다음 순으로 저절로 넘어가기까지 쉬는 시간(ms, 진행 화면 배율을 곱하기 전) */
export const AUTO_DELAY_MS: Record<AutoDelay, number> = { short: 800, normal: 1500, long: 3000 };
