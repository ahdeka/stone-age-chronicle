// 낮은 화면 (S3-B-c-2, 계획 §7): 높이가 LAYOUT.tightH 아래면 true. CSS의 @media (max-height: 760px)와 같은 잣대.
// 글자를 줄이지 않고 보이는 정보를 줄일 때(메달 크기 · 세 길 줄 · 링) 쓴다. 서버 렌더(시험)에서는 false.

import { useEffect, useState } from 'react';
import { LAYOUT } from '../b/layout';

const QUERY = `(max-height: ${LAYOUT.tightH - 0.02}px)`;

export function useTight(): boolean {
  const [tight, setTight] = useState(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(QUERY).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(QUERY);
    const on = () => setTight(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return tight;
}
