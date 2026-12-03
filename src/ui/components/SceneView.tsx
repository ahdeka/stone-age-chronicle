// 장면 합성: 배경 → 대상 → 날씨 덮개를 한 SVG 안에 겹친다 (DESIGN.md §11)
// 매니페스트 항목이 SVG 컴포넌트면 그대로, 이미지 파일이면 <image>로 같은 자리에 그린다.

import { useId } from 'react';
import type { SceneSpec } from '../../engine';
import { manifest } from '../../assets/manifest';
import s from '../../assets/scenes/scene.module.css';
import { PORTRAIT_MEDAL_VIEWBOX } from '../../assets/portraits/portraits';

interface Props {
  scene: SceneSpec;
  className?: string;
  /** 화면을 채울 때 어느 쪽을 남길지 (인트로는 오른쪽 아래의 마을을 남긴다) */
  align?: 'xMidYMid' | 'xMaxYMax' | 'xMidYMax';
}

export function Layer({ id, uid }: { id: string; uid: string }) {
  const a = manifest[id];
  if (!a) return null;
  if ('svg' in a) {
    const C = a.svg;
    return <C uid={uid} />;
  }
  // 초상은 100×130 좌표계 (assets/portraits), 장면은 1200×440
  const [w, h] = a.kind === 'portrait' ? [100, 130] : [1200, 440];
  return <image href={a.image} x="0" y="0" width={w} height={h} preserveAspectRatio="xMidYMid slice" />;
}

export function SceneView({ scene, className, align = 'xMidYMid' }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const layers = [scene.bg, ...(scene.ground ? [scene.ground] : []), ...(scene.subjects ?? []), ...(scene.overlay ? [scene.overlay] : [])];
  return (
    <svg className={`${s.svg} ${className ?? ''}`} viewBox="0 0 1200 440" preserveAspectRatio={`${align} slice`} aria-hidden="true" focusable="false">
      {layers.map((id, i) => (
        <Layer key={`${id}-${i}`} id={id} uid={`${uid}-${i}`} />
      ))}
    </svg>
  );
}

/** 초상 그림 id: 자리 + 다침 (그림이 없으면 족장 그림) */
export function portraitId(seat: string | undefined, hurt = false): string {
  const base = manifest[`portrait.${seat}`] ? `portrait.${seat}` : seat && manifest[`portrait.generic.${seat}`] ? `portrait.generic.${seat}` : 'portrait.chief';
  return hurt && manifest[`${base}.hurt`] ? `${base}.hurt` : base;
}

/** 조언자 초상 (S3-B-b 실루엣, 원 안 머리와 어깨). 다치거나 아프면 다친 모습 + 작은 표시 */
export function Portrait({ seat, size = 44, ailing = false, label }: { seat?: string; size?: number; ailing?: boolean; label: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [x, y, w] = PORTRAIT_MEDAL_VIEWBOX.split(' ').map(Number) as [number, number, number, number];
  const r = w / 2;
  return (
    <svg width={size} height={size} viewBox={PORTRAIT_MEDAL_VIEWBOX} role="img" aria-label={label} style={{ flex: 'none' }}>
      <clipPath id={`pc-${uid}`}>
        <circle cx={x + r} cy={y + r} r={r - 1} />
      </clipPath>
      <g clipPath={`url(#pc-${uid})`}>
        <Layer id={portraitId(seat, ailing)} uid={uid} />
      </g>
      <circle cx={x + r} cy={y + r} r={r - 1} fill="none" stroke="#b8935a" strokeWidth="1.5" />
      {ailing && <path d={`M${x + w - 16} ${y + w - 10} h12 M${x + w - 10} ${y + w - 16} v12`} stroke="#f2a283" strokeWidth="3" strokeLinecap="round" />}
    </svg>
  );
}
