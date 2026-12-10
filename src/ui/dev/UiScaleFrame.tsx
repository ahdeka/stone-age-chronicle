// ?ui=<배율> 개발용 틀 (S3-C-2-3, docs/plan/s3-c.md §8.1 시험). 창 크기 ÷ 배율의 iframe에 같은 주소(+ uiframe=1)를 열고
// transform으로 줄여, 안쪽이 브라우저 확대(예: 1536×695에서 75% = 뷰포트 2048×927)와 같게 그려지게 한다. 개발 모드에서만 쓰인다.

import { useEffect, useState } from 'react';

export function UiScaleFrame({ scale }: { scale: number }) {
  const size = () => ({ w: Math.round(window.innerWidth / scale), h: Math.round(window.innerHeight / scale) });
  const [box, setBox] = useState(size);
  useEffect(() => {
    const on = () => setBox(size());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scale]);
  const url = new URL(window.location.href);
  url.searchParams.set('uiframe', '1');
  return (
    <iframe
      title="ui"
      src={url.toString()}
      style={{ position: 'fixed', left: 0, top: 0, width: box.w, height: box.h, border: 0, transform: `scale(${scale})`, transformOrigin: '0 0' }}
    />
  );
}
