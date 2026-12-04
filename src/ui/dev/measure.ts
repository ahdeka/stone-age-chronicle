// 개발용 화면 측정 (S3-B-c-1): 개발 모드 `?measure=1`이면 그린 뒤 잠시 기다려 결과를 <pre id="dev-measure">에 JSON으로 남긴다.
// tools/probe/capture.ts --measure가 헤드리스 Chrome의 --dump-dom으로 읽는다.
// - scroll: 페이지 스크롤 (문서 높이 − 화면 높이, 문서 폭 − 화면 폭)
// - clipped: 안쪽 글이 잘린 요소 (overflow hidden · clip인데 scroll 크기가 보이는 크기보다 큼). 땅 그림 · SVG 안쪽은 뺀다
// - ellipsis: 한 줄 말줄임(text-overflow: ellipsis)으로 일부러 줄인 글 (S3-B-d-1 진행 화면의 접힌 단계 회고) — 잘림과 따로 센다
// - outside: 화면 밖으로 나간 요소 (땅 그림 상자처럼 data-measure-skip이 붙은 것과 그 안은 뺀다)
// - scrollers: 안쪽 스크롤이 생긴 곳 (overflow auto · scroll이고 실제로 넘침)
// - briefLines: 상황 글([data-brief]) 칸에 스크롤 없이 보이는 소식 본문 줄 수 (S3-B-c-2: 1366×650에서 4줄 이상)
// - fit: 명령판 줄임 단계 (data-fit, 0 = 다 보임)
// - minFont: 보이는 글자 중 가장 작은 크기(px)와, 13px 아래 글자가 있는 요소 (S3-B-c-2 가시성 원칙)

export interface Measure {
  w: number;
  h: number;
  scroll: { x: number; y: number };
  clipped: string[];
  ellipsis: string[];
  outside: string[];
  scrollers: string[];
  briefLines?: number;
  fit?: string;
  minFont: number;
  small: string[];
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
  const out: Measure = { w, h, scroll: { x: Math.max(0, doc.scrollWidth - w), y: Math.max(0, doc.scrollHeight - h) }, clipped: [], ellipsis: [], outside: [], scrollers: [], minFont: 99, small: [] };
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
    else if (over && /hidden|clip/.test(ov) && cs.textOverflow === 'ellipsis' && cs.whiteSpace === 'nowrap') out.ellipsis.push(`${name(el)} ${by}`);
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
    // 글자 크기: 자기 글자(빈칸 아닌 텍스트 노드)가 있는 요소만
    if (!el.closest('[aria-hidden="true"]') && [...el.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? '').trim())) {
      const fs = parseFloat(cs.fontSize);
      if (fs < out.minFont) out.minFont = fs;
      if (fs < 13 && out.small.length < 12) out.small.push(`${name(el)} ${fs}px`);
    }
    if (!inScroller && (r.right > w + 1 || r.bottom > h + 1 || r.left < -1 || r.top < -1)) out.outside.push(`${name(el)} ${Math.round(r.left)},${Math.round(r.top)}~${Math.round(r.right)},${Math.round(r.bottom)}`);
  }
  const brief = document.querySelector<HTMLElement>('[data-brief]');
  if (brief) {
    const box = brief.getBoundingClientRect();
    // 타자 중이어도 같은 값이 되게: 소식 칸 위에서 상황 글 칸 아래(안쪽 여백 뺌)까지를 줄 높이로 나눈다
    const news = brief.querySelector<HTMLElement>('[data-news]');
    if (news) {
      const lh = parseFloat(getComputedStyle(news).lineHeight);
      const pad = parseFloat(getComputedStyle(brief).paddingBottom);
      out.briefLines = Math.floor((box.bottom - pad - news.getBoundingClientRect().top + 1) / lh);
    }
  }
  const fit = document.querySelector<HTMLElement>('[data-cmd-fit]');
  if (fit) out.fit = fit.dataset.fit;
  return out;
}

/** 그린 뒤 ms 뒤에 재서 DOM에 남긴다 */
export function measureLater(ms = 1500) {
  // 글꼴이 들어온 뒤에 잰다 (글꼴 전 대체 글꼴은 줄 높이가 달라 명령판 줄임 단계가 흔들린다)
  const go = () => window.setTimeout(() => {
    const pre = document.createElement('pre');
    pre.id = 'dev-measure';
    pre.hidden = true;
    pre.textContent = JSON.stringify(measure());
    document.body.appendChild(pre);
  }, ms);
  // 글꼴은 글이 그려진 뒤에야 읽기 시작한다: 조금 기다렸다가 ready를 본다
  window.setTimeout(() => {
    if (document.fonts) document.fonts.ready.then(go, go);
    else go();
  }, 800);
}
