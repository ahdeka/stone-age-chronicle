// 개발용 화면 측정 (S3-B-c-1): 개발 모드 `?measure=1`이면 그린 뒤 잠시 기다려 결과를 <pre id="dev-measure">에 JSON으로 남긴다.
// tools/probe/capture.ts --measure가 헤드리스 Chrome의 --dump-dom으로 읽는다.
// - scroll: 페이지 스크롤 (문서 높이 − 화면 높이, 문서 폭 − 화면 폭)
// - clipped: 안쪽 글이 잘린 요소 (overflow hidden · clip인데 scroll 크기가 보이는 크기보다 큼). 땅 그림 · SVG 안쪽은 뺀다
// - ellipsis: 한 줄 말줄임(text-overflow: ellipsis)으로 일부러 줄인 글 (S3-B-d-1 진행 화면의 접힌 단계 회고), 펼치기 단추가 붙은 접힌 글(data-folded, S3-C-1-2) — 잘림과 따로 센다
// - outside: 화면 밖으로 나간 요소 (땅 그림 상자처럼 data-measure-skip이 붙은 것과 그 안은 뺀다)
// - scrollers: 안쪽 스크롤이 생긴 곳 (overflow auto · scroll이고 실제로 넘침)
// - briefLines: 상황 글([data-brief]) 칸에 스크롤 없이 보이는 소식 본문 줄 수 (S3-B-c-2: 1366×650에서 4줄 이상)
// - fit: 명령판 줄임 단계 (data-fit, 0 = 다 보임)
// - minFont: 보이는 글자 중 가장 작은 크기(px)와, 13px 아래 글자가 있는 요소 (S3-B-c-2 가시성 원칙)
// - progress (S3-B-d-2, 진행 화면에서만): 지금 단계 본문의 한 줄 폭(em = 한글 글자 수 어림, 계획 §7.2의 "약 32자" 잣대)과
//   실제 글자 수(다 찬 줄의 가장 큰 값 · 가장 작은 값 · 가운데 값, 띄어쓰기 · 문장부호 포함),
//   계절 턴 서술 문단 속 숫자(있으면 그 문단 앞부분), 띠 그림 겹 수, 이야기 칸 넘침(px, 0이면 안쪽 스크롤 없이 다 보임)
// - event (S3-B-e, 사건 화면이 열렸을 때): 아치 수(two · one · none), 줄임 단계, 본문 칸 높이 · 넘침(안쪽 스크롤 px),
//   선택지 버튼 수와 화면 안에 다 보이는 수, 확정 버튼이 보이는가, 본문 한 줄 폭(em)
// - tree (S3-B-g-1, 발전 나무 탭): 줄임 단계(판 · 칸 자세히), 칸 수와 화면 · 판 안에 다 보이는 칸 수, 칸 자세히 넘침(px),
//   연구 목표로 단추 · 연구 목표 칸이 보이는가
// - cards (S3-C-1-1, 카드 판이 열렸을 때): 칸 · 카드 수 · 판 안에 다 보이는 카드 · 카드 안 넘침(px 합) · 카드 줄 넘침 · 줄임 단계 · 조언 줄 보임,
//   요약판 큰 버튼이 화면 안에 보이는가, 그림 높이(px)
// - board (S3-B-f, 정산판): 줄임 단계, 있었던 일 · 장부 · 사람 칸 넘침(px, 안쪽 스크롤), 펼친 장부 줄, 큰 버튼이 화면 안에 보이는가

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
  event?: { cast: string; weight?: string; fit: string; bodyH: number; bodyOver: number; options: number; optionsShown: number; confirmShown: boolean; lineEm?: number };
  tree?: { fit: string; cells: number; cellsShown: number; detailOver: number; boardOver: number; setShown: boolean; researchShown: boolean };
  /** overlap: 장부 줄 머리에서 글자(실제 글자 상자, Range)가 옆 칸 글자와 겹친 줄 — "줄 id: 칸-칸" (2026-12-08 후기 5) */
  board?: { fit: string; ledgerFit: number; wide: boolean; happenedOver: number; ledgerOver: number; peopleOver: number; open: string[]; nextShown: boolean; overlap: string[] };
  /** 사람들 탭 조언자 말 칸 (S3-B-g-2 뒤): 칸마다 폭(em = 한 줄에 들어가는 한글 수) · 꽉 찬 줄의 실제 글자 수 */
  quotes?: { em: number[]; lineChars?: { max: number; min: number; median: number; lines: number } };
  cards?: { step: string; n: number; shown: number; cardOver: number; rowOver: number; fit: string; advice: boolean; go: boolean; pic: number };
  progress?: { lineEm?: number; lineW?: string; lineChars?: { max: number; min: number; median: number; lines: number }; digits: string[]; strips: number; storyOver: number; storyParts?: string[] };
}

/** 장부 줄 머리의 칸(data-cell)마다 글자가 실제로 차지한 상자끼리 겹치는지 (요소 상자가 아니라 넘친 글자까지) */
function ledgerOverlap(board: Element): string[] {
  const out: string[] = [];
  const range = document.createRange();
  for (const row of board.querySelectorAll<HTMLElement>('[data-row]')) {
    const cells = [...row.querySelectorAll<HTMLElement>('button [data-cell]')].filter((c) => c.offsetParent !== null);
    const boxes = cells.map((c) => {
      range.selectNodeContents(c);
      return { cell: c.dataset.cell ?? '', r: range.getBoundingClientRect() };
    });
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]!.r;
        const b = boxes[j]!.r;
        if (a.width && b.width && a.right > b.left + 0.5 && b.right > a.left + 0.5 && a.bottom > b.top + 0.5 && b.bottom > a.top + 0.5) out.push(`${row.dataset.row}: ${boxes[i]!.cell}-${boxes[j]!.cell}`);
      }
  }
  return out;
}

/** 문단들의 줄마다 글자 수 (Range로 글자마다 줄 위치를 읽음). 문단마다 마지막 줄은 덜 찬 줄이라 뺀다 */
function lineChars(paras: readonly Element[]): { max: number; min: number; median: number; lines: number } | undefined {
  const full: number[] = [];
  const range = document.createRange();
  for (const p of paras) {
    const tops = new Map<number, number>();
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const t = n.textContent ?? '';
      for (let i = 0; i < t.length; i++) {
        range.setStart(n, i);
        range.setEnd(n, i + 1);
        const r = range.getClientRects()[0];
        if (!r) continue;
        const k = Math.round(r.top / 4);
        tops.set(k, (tops.get(k) ?? 0) + 1);
      }
    }
    const counts = [...tops.entries()].sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    full.push(...counts.slice(0, -1));
  }
  if (full.length === 0) return undefined;
  const sorted = [...full].sort((a, b) => a - b);
  return { max: sorted[sorted.length - 1]!, min: sorted[0]!, median: sorted[Math.floor(sorted.length / 2)]!, lines: full.length };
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
    // 펼치기 단추가 있는 접힌 글 (S3-C-1-2 정산판 관계 줄): 단추로 전문을 읽을 수 있으면 일부러 줄인 글로 센다
    else if (over && /hidden|clip/.test(ov) && el.hasAttribute('data-folded') && el.parentElement?.querySelector('[aria-expanded]')) out.ellipsis.push(`${name(el)} ${by} (펼치기)`);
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
  const qs = [...document.querySelectorAll<HTMLElement>('[data-quote]')].filter((q) => q.offsetParent !== null);
  if (qs.length) {
    const lc = lineChars(qs);
    out.quotes = { em: qs.map((q) => Math.round((q.clientWidth / parseFloat(getComputedStyle(q).fontSize)) * 10) / 10), ...(lc ? { lineChars: lc } : {}) };
  }
  const pv = document.querySelector<HTMLElement>('[data-screen=progress]');
  if (pv) {
    const live = pv.querySelector('article[data-live]') ?? [...pv.querySelectorAll('article[data-phase]')].pop();
    const story = pv.querySelector<HTMLElement>('[data-fit=story]');
    const fill = new URLSearchParams(window.location.search).has('fill');
    const paras = live ? [...live.querySelectorAll('p')] : [];
    const lc = lineChars(paras);
    const p0 = paras[0] as HTMLElement | undefined;
    const lineEm = p0 ? Math.round((p0.clientWidth / parseFloat(getComputedStyle(p0).fontSize)) * 10) / 10 : undefined;
    out.progress = {
      ...(lineEm !== undefined ? { lineEm, lineW: `${p0!.clientWidth}px / ${getComputedStyle(p0!).fontSize}` } : {}),
      ...(lc ? { lineChars: lc } : {}),
      digits:
        pv.dataset.turn === 'season' && !fill
          ? [...pv.querySelectorAll('article[data-phase] p')].map((p) => p.textContent ?? '').filter((t) => /[0-9]/.test(t)).map((t) => t.slice(0, 40))
          : [],
      strips: pv.querySelectorAll('[data-strip-layer]').length,
      storyOver: story ? Math.max(0, story.scrollHeight - story.clientHeight) : 0,
      // 넘치면 원인 찾기: 이야기 칸 안 덩이마다 높이
      ...(story && story.scrollHeight > story.clientHeight + 1
        ? { storyParts: [`칸 ${story.clientHeight}`, ...[...story.children].map((c) => `${name(c)} ${Math.round(c.getBoundingClientRect().height)}`), ...[...(live?.querySelectorAll('p, ul, h2') ?? [])].map((c) => `  ${name(c)} ${Math.round(c.getBoundingClientRect().height)}`)] }
        : {}),
    };
  }
  const ev = document.querySelector<HTMLElement>('[data-screen=event]');
  if (ev) {
    const col = ev.querySelector<HTMLElement>('[data-event-col]');
    const body = ev.querySelector<HTMLElement>('[data-event-body]');
    const inView = (el: Element) => {
      const r = el.getBoundingClientRect();
      const c = col?.getBoundingClientRect();
      return r.top >= -1 && r.bottom <= h + 1 && r.left >= -1 && r.right <= w + 1 && (!c || (r.top >= c.top - 1 && r.bottom <= c.bottom + 1));
    };
    const opts = [...ev.querySelectorAll('[data-option]')];
    const confirm = ev.querySelector('[data-event-confirm]');
    const p0 = body?.querySelector('p') as HTMLElement | null | undefined;
    out.event = {
      cast: ev.dataset.cast ?? '',
      weight: ev.dataset.weight ?? '',
      fit: col?.dataset.fit ?? '',
      bodyH: body ? body.clientHeight : 0,
      // 숨긴 1px 이하 넘침(data-snug, S3-C-3)은 안쪽 스크롤이 아니다
      bodyOver: body && getComputedStyle(body).overflowY !== 'hidden' ? Math.max(0, body.scrollHeight - body.clientHeight) : 0,
      options: opts.length,
      optionsShown: opts.filter(inView).length,
      confirmShown: !!confirm && inView(confirm),
      ...(p0 ? { lineEm: Math.round((p0.clientWidth / parseFloat(getComputedStyle(p0).fontSize)) * 10) / 10 } : {}),
    };
  }
  const board = document.querySelector<HTMLElement>('[data-board]');
  if (board) {
    const over = (el: Element | null) => (el ? Math.max(0, el.scrollHeight - el.clientHeight) : 0);
    const next = board.querySelector('[data-board-next] button');
    const r = next?.getBoundingClientRect();
    out.board = {
      fit: `장부 ${board.dataset.ledgerFit ?? '-'} · 사람 ${board.dataset.peopleFit ?? '-'}${board.hasAttribute('data-wide') ? ' · 넓은 장부' : ''}`,
      ledgerFit: Number(board.dataset.ledgerFit ?? 0),
      wide: board.hasAttribute('data-wide'),
      happenedOver: over(board.querySelector('[data-happened]')),
      ledgerOver: over(board.querySelector('[data-board-fit=ledger]')),
      peopleOver: over(board.querySelector('[data-board-fit=people]')),
      open: [...board.querySelectorAll<HTMLElement>('[data-row][data-open="1"]')].map((x) => x.dataset.row ?? ''),
      nextShown: !!r && r.top >= 0 && r.bottom <= h + 1 && r.left >= 0 && r.right <= w + 1,
      overlap: ledgerOverlap(board),
    };
  }
  const tree = document.querySelector<HTMLElement>('[data-screen=tree]');
  if (tree) {
    const over = (el: Element | null) => (el ? Math.max(0, el.scrollHeight - el.clientHeight) : 0);
    const boardEl = tree.querySelector('[data-tree-part=tree]');
    const box = boardEl?.getBoundingClientRect();
    const shown = (el: Element | null, within?: DOMRect) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.top >= -1 && r.bottom <= h + 1 && r.left >= -1 && r.right <= w + 1 && (!within || (r.top >= within.top - 1 && r.bottom <= within.bottom + 1));
    };
    const cells = [...tree.querySelectorAll('[data-cell]')];
    out.tree = {
      fit: `판 ${tree.dataset.treeFit ?? '-'} · 자세히 ${tree.dataset.detailFit ?? '-'}`,
      cells: cells.length,
      cellsShown: cells.filter((c) => shown(c, box)).length,
      detailOver: over(tree.querySelector('[data-tree-part=detail]')),
      boardOver: over(boardEl ?? null),
      setShown: !tree.querySelector('[data-set-target]:not([data-set-target=rest])') || shown(tree.querySelector('[data-set-target]:not([data-set-target=rest])')),
      researchShown: shown(tree.querySelector('[data-tree-research]')),
    };
    return out;
  }
  const st = document.querySelector<HTMLElement>('[data-cards]');
  if (st) {
    const panel = st.getBoundingClientRect();
    const cards = [...st.querySelectorAll<HTMLElement>('[data-card]')];
    const row = st.querySelector<HTMLElement>('[data-card-fit] > div:nth-child(2)');
    const go = document.querySelector<HTMLElement>('[data-go]');
    const gr = go?.getBoundingClientRect();
    const adv = st.querySelector<HTMLElement>('[data-advice]');
    out.cards = {
      step: st.dataset.cards ?? '',
      n: cards.length,
      shown: cards.filter((c) => {
        const r = c.getBoundingClientRect();
        return r.top >= panel.top - 1 && r.bottom <= panel.bottom + 1 && r.left >= panel.left - 1 && r.right <= panel.right + 1;
      }).length,
      cardOver: cards.reduce((a, c) => a + Math.max(0, c.scrollHeight - c.clientHeight), 0),
      rowOver: row ? Math.max(0, row.scrollHeight - row.clientHeight) : 0,
      fit: st.querySelector<HTMLElement>('[data-card-fit]')?.dataset.fit ?? '',
      advice: !!adv && adv.textContent!.trim().length > 0 && adv.getBoundingClientRect().bottom <= panel.bottom + 1,
      go: !!gr && gr.top >= 0 && gr.bottom <= h + 1 && gr.right <= w + 1,
      pic: Math.round(cards[0]?.querySelector('span')?.getBoundingClientRect().height ?? 0),
    };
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
