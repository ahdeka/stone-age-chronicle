// B안 면 아이콘 (S3-B-a): 선 대신 채운 모양, 20×20 상자. 색은 currentColor (부르는 쪽이 정한다).
// 이모지 금지 (CLAUDE.md 그림 규칙). 땅 위 표식 아이콘(곰 · 늑대 · 순록 …)은 b 단계에서 이 표에 더한다.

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
