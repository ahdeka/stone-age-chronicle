// B안 면 아이콘 (S3-B-a): 선 대신 채운 모양, 20×20 상자. 색은 currentColor (부르는 쪽이 정한다).
// 이모지 금지 (CLAUDE.md 그림 규칙). 땅 위 표식 아이콘(곰 · 늑대 · 순록 …)은 b 단계에서 더했다.

const PATHS: Record<string, { d?: string[]; circles?: [number, number, number][]; rects?: [number, number, number, number, number][] }> = {
  // 상단 띠 자원
  people: { circles: [[10, 6, 3.5]], d: ['M3 18 Q4 10 10 10 Q16 10 17 18Z'] },
  food: { d: ['M4 12 Q2 5 9 3 Q16 2 16 9 Q15 14 9 14 L6 17 Q4 18 3 16 Q2 14 4 12Z'] },
  firewood: { rects: [[2, 4, 16, 5, 2.5], [2, 11, 16, 5, 2.5]] },
  hide: { d: ['M5 3 L10 5 L15 3 L16 8 L18 12 L14 15 L10 18 L6 15 L2 12 L4 8Z'] },
  cohesion: { d: ['M10 2 Q15 7 15 12 Q15 18 10 18 Q5 18 5 12 Q5 9 8 7 Q8 11 11 11 Q12 7 10 2Z'] },
  // 문장 · 불
  flame: { d: ['M10 1 Q16 8 15 13 Q14 18 10 19 Q6 18 5 13 Q4 8 10 1Z'] },
  // 명령 세 칸
  research: { d: ['M9.2 18 V10.5 Q5 10.5 3.5 6 Q8 5.5 9.6 9 Q10 4 14.5 2.5 Q15.5 8 10.8 10.4 V18Z'] },
  village: { d: ['M10 3 L18 17 H2Z'] },
  // 날씨 (작게)
  sun: { circles: [[10, 10, 4.2]], d: ['M9.2 1h1.6v3h-1.6zM9.2 16h1.6v3h-1.6zM1 9.2h3v1.6H1zM16 9.2h3v1.6h-3z'] },
  snow: { d: ['M9.2 2h1.6v16h-1.6z', 'M3.1 5.6l.8-1.4 13 7.6-.8 1.4z', 'M3.1 14.4l13-7.6.8 1.4-13 7.6z'] },
  rain: { d: ['M5 10 Q5 5 10 4.5 Q15 5 15.5 9 Q18 9.5 18 12 Q18 14 15.5 14 H5.5 Q3 14 3 12 Q3 10 5 10Z', 'M6 16l1.4.6-1 2.4-1.4-.6zM10 16l1.4.6-1 2.4-1.4-.6zM14 16l1.4.6-1 2.4-1.4-.6z'] },
  // 작은 표시
  warn: { d: ['M10 2 L19 18 H1Z'] },
  // 땅 위 표식 (S3-B-b, docs/plan/s3-ui-b.md §4)
  bear: { circles: [[5, 5.5, 2.8], [15, 5.5, 2.8]], d: ['M3 11.5 Q3 5 10 5 Q17 5 17 11.5 Q17 17.5 10 18 Q3 17.5 3 11.5Z'] },
  wolf: { d: ['M3 2 L7.5 7 H12.5 L17 2 L16.2 11 Q15 16 10 19 Q5 16 3.8 11Z'] },
  reindeer: { d: ['M7.6 9 H12.4 L13.2 18 Q10 19.5 6.8 18Z', 'M8 9.5 L4.5 3.5 L5.6 2.8 L7.8 6.4 L7.2 1.8 L8.5 1.6 L9.6 7.6Z', 'M12 9.5 L15.5 3.5 L14.4 2.8 L12.2 6.4 L12.8 1.8 L11.5 1.6 L10.4 7.6Z'] },
  deer: { d: ['M4 3.5 L8.6 8 H11.4 L16 3.5 L15 9.2 L12.4 10.4 L11.4 18.5 H8.6 L7.6 10.4 L5 9.2Z'] },
  bison: { d: ['M2 14 Q1.5 6 8 5 Q12 4.2 15 7 Q18.5 8 18.5 11.5 L17.5 14 H15.4 V17.5 H13.2 V14 H7.2 V17.5 H5 V14Z', 'M15.5 6.8 Q17.5 5 17.8 3 L18.8 3.4 Q18.6 6 16.4 7.8Z'] },
  fish: { d: ['M1 10 Q7.5 4 14 10 Q7.5 16 1 10Z', 'M13.4 10 L19 5.5 V14.5Z'] },
  bird: { d: ['M1 7.5 Q6 4.5 10 9.5 Q14 4.5 19 7.5 Q14 8 10 13 Q6 8 1 7.5Z'] },
  stranger: { circles: [[6.5, 5.5, 2.6], [13.5, 5.5, 2.6]], d: ['M2 18 Q2.5 9.5 6.5 9.5 Q9 9.5 10 12 Q11 9.5 13.5 9.5 Q17.5 9.5 18 18Z'] },
  bone: { d: ['M4.2 2.6 A2.2 2.2 0 0 1 7.6 3.9 L16.1 12.4 A2.2 2.2 0 1 1 17.4 15.8 A2.2 2.2 0 1 1 14.0 17.1 L5.5 8.6 A2.2 2.2 0 1 1 2.6 4.2 A2.2 2.2 0 0 1 4.2 2.6Z'] },
  nut: { d: ['M3.5 8.5 Q10 2.5 16.5 8.5Z', 'M5 9.5 H15 Q15 16.5 10 18.5 Q5 16.5 5 9.5Z', 'M9.3 1.5 H10.7 V5 H9.3Z'] },
  drop: { d: ['M10 2 Q16 10 16 13 Q16 18 10 18 Q4 18 4 13 Q4 10 10 2Z'] },
  // 진행 중 무리 (S3-C-2-2, 계획 §4.2): 사냥 = 창, 덫 = 올가미, 채집 = 바구니 (물고기 · 사람은 위 그대로)
  spear: { d: ['M18.6 1.4 L17.4 8.2 L14.8 7.6 L12.4 5.2 L11.8 2.6Z', 'M13 5.6 L14.4 7 L3.4 18 L2 16.6Z'] },
  snare: { d: ['M10 2.6 A6 6 0 1 1 9.99 2.6Z M10 4.9 A3.7 3.7 0 1 0 10.01 4.9Z', 'M9.2 14.2 H10.8 V19 H9.2Z'] },
  basket: { d: ['M2 8 H18 L16 17 Q15.6 18 14.5 18 H5.5 Q4.4 18 4 17Z', 'M5 8 Q5 2.5 10 2.5 Q15 2.5 15 8 H13.4 Q13.4 4.1 10 4.1 Q6.6 4.1 6.6 8Z'] },
  // 부족 깃발 안 (S3-C-2-2, 계획 §4.1): 천막 = 불(flame), 바위굴 = 굴 입구, 움집 · 마을 = 지붕
  cave: { d: ['M1 18 Q2 5 10 4 Q18 5 19 18Z M6 18 Q6 10 10 10 Q14 10 14 18Z'] },
  roof: { d: ['M10 2 L19 10 H16.5 V18 H3.5 V10 H1Z M8.2 18 V13 H11.8 V18Z'] },
  // 톱니 (가운데 구멍은 evenodd)
  gear: { d: ['M8.8 1h2.4l.5 2.6 1.9.8 2.2-1.5 1.7 1.7-1.5 2.2.8 1.9 2.6.5v2.4l-2.6.5-.8 1.9 1.5 2.2-1.7 1.7-2.2-1.5-1.9.8-.5 2.6H8.8l-.5-2.6-1.9-.8-2.2 1.5-1.7-1.7 1.5-2.2-.8-1.9L.6 11.2V8.8l2.6-.5.8-1.9-1.5-2.2 1.7-1.7 2.2 1.5 1.9-.8zM10 7a3 3 0 1 0 0 6 3 3 0 1 0 0-6z'] },
};

export type FaceIconName = keyof typeof PATHS;

export function FaceIcon({ name, size = 18, className, title }: { name: FaceIconName | string; size?: number; className?: string; title?: string }) {
  const p = PATHS[name];
  if (!p) return null;
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="currentColor" className={className} {...(title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true })}>
      {p.circles?.map(([cx, cy, r]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} />)}
      {p.rects?.map(([x, y, w, h, r]) => <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} rx={r} />)}
      {p.d?.map((d) => <path key={d} d={d} fillRule="evenodd" />)}
    </svg>
  );
}

export const FACE_ICONS: readonly string[] = Object.keys(PATHS);
