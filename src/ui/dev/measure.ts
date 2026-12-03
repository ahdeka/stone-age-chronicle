// 개발용 화면 측정 (S3-B-c-1): 개발 모드 `?measure=1`이면 그린 뒤 잠시 기다려 결과를 <pre id="dev-measure">에 JSON으로 남긴다.
// tools/probe/capture.ts --measure가 헤드리스 Chrome의 --dump-dom으로 읽는다.
// - scroll: 페이지 스크롤 (문서 높이 − 화면 높이, 문서 폭 − 화면 폭)
// - clipped: 안쪽 글이 잘린 요소 (overflow hidden · clip인데 scroll 크기가 보이는 크기보다 큼). 땅 그림 · SVG 안쪽은 뺀다
// - outside: 화면 밖으로 나간 요소 (땅 그림 상자처럼 data-measure-skip이 붙은 것과 그 안은 뺀다)
// - scrollers: 안쪽 스크롤이 생긴 곳 (overflow auto · scroll이고 실제로 넘침)

export interface Measure {
  w: number;
  h: number;
  scroll: { x: number; y: number };
  clipped: string[];
  outside: string[];
  scrollers: string[];
}

function name(el: Element): string {
  const cls = typeof el.className === 'string' ? el.className.split(' ')[0] : '';
  const data = [...el.attributes].find((a) => a.name.startsWith('data-') && a.name !== 'data-measure-skip');
  return `${el.tagName.toLowerCase()}${cls ? `.${cls}` : ''}${data ? `[${data.name}=${data.value}]` : ''}`;
}

export function measure(): Measure {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const doc = document.scrollingElement ?? document.documentElement;
  const out: Measure = { w, h, scroll: { x: Math.max(0, doc.scrollWidth - w), y: Math.max(0, doc.scrollHeight - h) }, clipped: [], outside: [], scrollers: [] };
  for (const el of document.body.querySelectorAll('*')) {
    if (el.closest('[data-measure-skip]') || el.closest('svg') || el.id === 'dev-measure') continue;
    if ((el as HTMLElement).hidden || el.closest('[hidden]')) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    if (el.classList.contains('visually-hidden') || el.closest('.visually-hidden')) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const over = el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1;
    const ov = `${cs.overflowX} ${cs.overflowY}`;
    const by = `+${el.scrollWidth - el.clientWidth}×${el.scrollHeight - el.clientHeight}px`;
    if (over && /auto|scroll/.test(ov)) out.scrollers.push(`${name(el)} ${by}`);
    else if (over && /hidden|clip/.test(ov) && el.clientHeight > 0) {
      // 넘친 쪽으로 가장 멀리 나간 자손 (원인 찾기)
      let far: Element | undefined;
      let farB = r.bottom;
      for (const d of el.querySelectorAll('*')) {
        if (d.closest('[data-measure-skip]')) continue;
        const b = d.getBoundingClientRect().bottom;
        if (b > farB + 1) [far, farB] = [d, b];
      }
      out.clipped.push(`${name(el)} ${by}${far ? ` · 가장 아래 ${name(far)}` : ''}`);
    }
    // 안쪽 스크롤 칸 안에 있는 것은 칸이 잘라 보이므로 화면 밖으로 세지 않는다
    const inScroller = (() => {
      for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) if (/auto|scroll/.test(getComputedStyle(a).overflowY)) return true;
      return false;
    })();
    if (!inScroller && (r.right > w + 1 || r.bottom > h + 1 || r.left < -1 || r.top < -1)) out.outside.push(`${name(el)} ${Math.round(r.left)},${Math.round(r.top)}~${Math.round(r.right)},${Math.round(r.bottom)}`);
  }
  return out;
}

/** 그린 뒤 ms 뒤에 재서 DOM에 남긴다 */
export function measureLater(ms = 3000) {
  window.setTimeout(() => {
    const pre = document.createElement('pre');
    pre.id = 'dev-measure';
    pre.hidden = true;
    pre.textContent = JSON.stringify(measure());
    document.body.appendChild(pre);
  }, ms);
}
