// 조언자 초상 (S3-B-b, docs/plan/s3-ui-b.md §4): 실루엣 + 테두리빛. 얼굴은 그리지 않는다(동굴벽화풍의 그림자 사람).
// 좌표계 100×130 (아치 액자 비율). 메달은 같은 그림을 PORTRAIT_MEDAL_VIEWBOX로 잘라 원 안에 쓴다.
// 자리마다 테두리빛 색 + 든 것 · 머리 모양으로 구별한다: 케른 흰 수염 · 지팡이, 로칸 창, 아샤 이삭 · 머리띠, 모라 돌날 · 묶은 머리.
// 상태 둘: 평소 · 다침(머리 붕대, 고개가 기울고 테두리빛이 흐려짐).

import type { ReactNode } from 'react';

/** 아치 액자 전체 */
export const PORTRAIT_VIEWBOX = '0 0 100 130';
/** 메달(원) — 머리와 어깨 */
export const PORTRAIT_MEDAL_VIEWBOX = '18 22 64 64';

export type PortraitKind = 'hunt_leader' | 'elder' | 'seed' | 'artisan' | 'chief' | 'young' | 'adult' | 'old';

/** 테두리빛 색 (global.css --seat-*와 같은 값) */
export const PORTRAIT_RIM: Record<PortraitKind, string> = {
  elder: '#9a958b',
  hunt_leader: '#c07a3e',
  seed: '#a5925a',
  artisan: '#7f8f6a',
  chief: '#e0a15a',
  young: '#b8935a',
  adult: '#b8935a',
  old: '#b8935a',
};

const SHADOW = '#1d1713';
const BODY = '#2b241c';
const BONE = '#d8d2c4';
const WHITE_HAIR = '#cfcac0';

interface Shape {
  /** 어깨 높이 (늙으면 낮고 굽음) */
  shoulder: number;
  /** 머리 크기 배율 */
  head: number;
  hair: ReactNode;
  /** 몸 위 (끈 · 망토 · 수염) */
  front?: ReactNode;
  /** 몸 뒤 (창 · 지팡이 · 이삭) */
  back?: ReactNode;
}

function shapeOf(kind: PortraitKind, rim: string): Shape {
  switch (kind) {
    case 'elder':
      return {
        shoulder: 90,
        head: 1,
        hair: <path d="M35 50 Q34 32 50 31 Q66 32 65 50 Q59 41 50 41 Q41 41 35 50Z" fill={WHITE_HAIR} />,
        front: <path d="M38 58 Q39 77 50 84 Q61 77 62 58 Q56 66 50 66 Q44 66 38 58Z" fill={WHITE_HAIR} />,
        back: (
          <g>
            <rect x="79" y="36" width="3.4" height="96" rx="1.5" fill="#4a3a2a" />
            <path d="M82.4 40 V130" stroke={rim} strokeWidth="1.4" opacity=".8" />
            <circle cx="80.7" cy="36" r="3.6" fill="#4a3a2a" />
          </g>
        ),
      };
    case 'hunt_leader':
      return {
        shoulder: 86,
        head: 1,
        hair: (
          <g fill="#4a3322">
            <path d="M35 49 Q35 31 50 30 Q65 31 65 49 Q59 38 50 38 Q41 38 35 49Z" />
            <circle cx="50" cy="27" r="5.5" />
          </g>
        ),
        front: <path d="M22 106 Q50 94 82 122" stroke={rim} strokeWidth="5" fill="none" opacity=".75" />,
        back: (
          <g>
            <rect x="15" y="22" width="3" height="110" fill="#5a4630" />
            <path d="M18 28 V130" stroke={rim} strokeWidth="1.2" opacity=".7" />
            <path d="M16.5 4 L11.5 24 H21.5Z" fill={BONE} />
          </g>
        ),
      };
    case 'seed':
      return {
        shoulder: 88,
        head: 0.96,
        hair: (
          <g fill="#5a4a2a">
            <path d="M35 51 Q34 32 50 32 Q66 32 65 51 Q60 41 50 41 Q40 41 35 51Z" />
            <path d="M35 50 Q31 70 35 86 L40 86 Q37 68 40 52Z" />
            <path d="M65 50 Q69 70 65 86 L60 86 Q63 68 60 52Z" />
          </g>
        ),
        front: <path d="M35 44 Q50 37 65 44" stroke={rim} strokeWidth="3.2" fill="none" />,
        back: (
          <g>
            <path d="M84 132 Q83 96 85 62" stroke="#8a7a48" strokeWidth="2.2" fill="none" />
            {[[85, 56], [82, 62], [88, 62], [81, 69], [89, 69], [83, 76], [87, 76]].map(([x, y]) => (
              <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="2.3" ry="4.2" fill="#c9b071" transform={`rotate(${x! < 85 ? -18 : x! > 85 ? 18 : 0} ${x} ${y})`} />
            ))}
          </g>
        ),
      };
    case 'artisan':
      return {
        shoulder: 88,
        head: 0.97,
        hair: (
          <g fill="#3a3226">
            <path d="M35 50 Q34 32 50 32 Q66 32 65 50 Q59 40 50 40 Q41 40 35 50Z" />
            <circle cx="64" cy="31" r="7" />
            <path d="M60 33 Q63 38 58 40" stroke={rim} strokeWidth="1.4" fill="none" />
          </g>
        ),
        front: (
          <g>
            <rect x="24" y="96" width="4" height="20" rx="1.5" fill="#4a3a2a" transform="rotate(-20 26 106)" />
            <path d="M20 98 L27 74 L33 96Z" fill="#8a8478" />
            <path d="M27 74 L33 96" stroke={rim} strokeWidth="1.2" />
          </g>
        ),
      };
    case 'chief':
      return {
        shoulder: 86,
        head: 1,
        hair: (
          <g>
            <path d="M35 49 Q35 31 50 30 Q65 31 65 49 Q59 38 50 38 Q41 38 35 49Z" fill="#3a2a1c" />
            <path d="M35 43 Q50 36 65 43" stroke="#b5562c" strokeWidth="3" fill="none" />
          </g>
        ),
        front: <path d="M22 98 Q50 82 78 98 Q70 108 50 105 Q30 108 22 98Z" fill={rim} opacity=".55" />,
      };
    case 'old':
      return { shoulder: 92, head: 0.98, hair: <path d="M35 50 Q34 33 50 32 Q66 33 65 50 Q59 42 50 42 Q41 42 35 50Z" fill={WHITE_HAIR} /> };
    case 'young':
      return { shoulder: 90, head: 0.9, hair: <path d="M36 49 Q35 33 50 33 Q65 33 64 49 Q58 40 50 40 Q42 40 36 49Z" fill="#3a2a1c" /> };
    case 'adult':
    default:
      return { shoulder: 88, head: 1, hair: <path d="M35 49 Q35 32 50 31 Q65 32 65 49 Q59 39 50 39 Q41 39 35 49Z" fill="#3a2a1c" /> };
  }
}

/** 초상 그림 (100×130 좌표계 안의 <g>). 부르는 쪽이 viewBox를 정한다 */
export function PortraitArt({ kind, hurt = false, uid }: { kind: PortraitKind; hurt?: boolean; uid?: string }) {
  const rim = PORTRAIT_RIM[kind];
  const s = shapeOf(kind, rim);
  const y = s.shoulder;
  const rimOp = hurt ? 0.45 : 1;
  const hk = s.head;
  return (
    <g>
      <rect width="100" height="130" fill="#241f1a" />
      {/* 뒤쪽 빛 번짐 (S3-B-f): 머리 뒤가 가장 밝다(약 40%) — 메달(34px)에서도 어두운 머리 모양이 바탕에 묻히지 않게.
          그라디언트 id는 그림마다 다른 uid로 (Layer가 넘김). uid가 없으면(개발용 보기) 옅은 원 하나 */}
      {uid ? (
        <>
          <defs>
            <radialGradient id={`pglow-${uid}`} cx="50" cy="52" r="42" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor={rim} stopOpacity=".42" />
              <stop offset=".5" stopColor={rim} stopOpacity=".26" />
              <stop offset=".8" stopColor={rim} stopOpacity=".08" />
              <stop offset="1" stopColor={rim} stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="50" cy="52" r="42" fill={`url(#pglow-${uid})`} />
        </>
      ) : (
        <circle cx="50" cy="50" r="38" fill={rim} opacity=".18" />
      )}
      {s.back && <g opacity={hurt ? 0.7 : 1}>{s.back}</g>}
      {/* 몸 · 테두리빛 (어깨 둘레 가는 선 + 오른쪽 밝은 선) */}
      <path d={`M6 132 Q8 ${y + 6} 50 ${y} Q92 ${y + 6} 94 132Z`} fill={BODY} stroke={rim} strokeWidth="1.4" strokeOpacity={hurt ? 0.25 : 0.45} />
      <path d={`M62 ${y + 1} Q88 ${y + 8} 92 132`} stroke={rim} strokeWidth="2.6" fill="none" opacity={rimOp} />
      <rect x="44" y={y - 16} width="12" height="18" fill={SHADOW} />
      {/* 머리 (다치면 기움) — 둘레에 가는 테두리빛 */}
      <g transform={`${hurt ? 'rotate(-7 50 80) ' : ''}translate(50 52) scale(${hk}) translate(-50 -52)`}>
        <ellipse cx="50" cy="52" rx="15" ry="18" fill={SHADOW} stroke={rim} strokeWidth="1.8" strokeOpacity={hurt ? 0.3 : 0.6} />
        <path d="M58 36 Q68 46 64 66" stroke={rim} strokeWidth="2.6" fill="none" strokeLinecap="round" opacity={rimOp} />
        {s.hair}
        {hurt && <path d="M35 45 Q50 37 65 45 L65 51 Q50 43 35 51Z" fill={BONE} opacity=".9" />}
      </g>
      {s.front}
    </g>
  );
}

/** 매니페스트용: id 하나 = 그림 하나 */
export function makeSilhouette(kind: PortraitKind, hurt = false) {
  return function Silhouette({ uid }: { uid?: string }) {
    return <PortraitArt kind={kind} hurt={hurt} {...(uid ? { uid } : {})} />;
  };
}
