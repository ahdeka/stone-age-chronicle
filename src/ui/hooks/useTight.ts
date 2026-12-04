// 낮은 화면 (S3-B-c-2, 계획 §7): 높이가 LAYOUT.tightH 아래면 true. CSS의 @media (max-height: 760px)와 같은 잣대.
// 글자를 줄이지 않고 보이는 정보를 줄일 때(메달 크기 · 세 길 줄 · 링) 쓴다. 서버 렌더(시험)에서는 false.
// useMaxHeight: 같은 방식으로 다른 높이 잣대 (S3-B-d-2: 진행 화면 띠 그림은 LAYOUT.shortH 아래에서 한 단계 더 낮게).

import { useEffect, useState } from 'react';
import { LAYOUT } from '../b/layout';

export function useMaxHeight(px: number): boolean {
  const query = `(max-height: ${px - 0.02}px)`;
  const [hit, setHit] = useState(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(query);
    const on = () => setHit(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return hit;
}

export function useTight(): boolean {
  return useMaxHeight(LAYOUT.tightH);
}
