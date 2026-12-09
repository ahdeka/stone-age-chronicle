// 땅 그림 SVG 만들기 (S3-B-b). 실행: npx tsx tools/land/genLand.ts
// 결과는 src/assets/land/*.svg — 손으로 고치지 말고 이 스크립트를 고쳐 다시 만든다(같은 시드면 같은 파일).
// 좌표계는 1600×1000 (docs/plan/s3-ui-b.md §4 · §5). 장소 자리는 src/ui/b/landMarks.ts의 LAND_POINTS와 맞춘다.
// 색: 모든 면에 class(l-*)와 기본 fill을 함께 둔다. 게임에서는 CSS(class 규칙)가 계절 색 변수(--land-*)로 덮고,
// 파일만 열면 기본 색(가을 무렵의 어두운 땅)으로 보인다. 래스터로 바꿀 때는 매니페스트만 고친다.

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '../../src/assets/land');
const W = 1600;
const H = 1000;

/** 시드 난수 (mulberry32) — Math.random 금지 */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const r = rng(20261203);
const rand = (a: number, b: number) => a + (b - a) * r();
const n1 = (v: number) => Math.round(v * 10) / 10;

type P = [number, number];

function inPoly([x, y]: P, poly: P[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function distSeg([px, py]: P, [ax, ay]: P, [bx, by]: P): number {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
const distLine = (p: P, line: P[]) => Math.min(...line.slice(1).map((b, i) => distSeg(p, line[i]!, b)));

/** 점을 지나는 부드러운 곡선 (Catmull-Rom → 3차 베지에) */
function smooth(pts: P[]): string {
  let d = `M${pts[0]![0]} ${pts[0]![1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[i + 2] ?? p2;
    const c1: P = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: P = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${n1(c1[0])} ${n1(c1[1])} ${n1(c2[0])} ${n1(c2[1])} ${p2[0]} ${p2[1]}`;
  }
  return d;
}
/** 원 · 타원을 path 조각으로 (여럿을 한 path에 이어 붙여 파일을 줄인다) */
const ell = (x: number, y: number, rx: number, ry: number) => `M${n1(x - rx)} ${y}a${rx} ${ry} 0 1 0 ${n1(2 * rx)} 0a${rx} ${ry} 0 1 0 ${n1(-2 * rx)} 0`;
const circ = (x: number, y: number, rad: number) => ell(x, y, rad, rad);
const polyD = (pts: P[]) =>`M${pts.map(([x, y]) => `${x} ${y}`).join(' L')}Z`;

// ── 땅의 뼈대 (S3-B-c-1: 상황 화면의 패널 사이 안전 영역에 맞춤 — 1366×650에서 표식 가운데는 x 534~965 · y 226~779 안.
//    야영지 690,470 · 강 860,440 · 여울 940,330 · 숲 780,290 · 굴 560,290 · 초원 920,590 · 늪 600,740, src/ui/b/landMarks.ts LAND_POINTS) ──

/** 잿빛강: 북동쪽 산에서 내려와 여울(940,330)을 지나 야영지 남쪽으로 굽어 서쪽으로 */
const RIVER: P[] = [[1250, -20], [1170, 60], [1060, 170], [990, 250], [940, 330], [890, 400], [860, 440], [800, 510], [700, 560], [560, 595], [380, 620], [180, 640], [-20, 655]];
/** 북쪽 소나무 숲 */
const FOREST: P[] = [[-10, -10], [1060, -10], [1000, 110], [920, 210], [840, 300], [740, 350], [620, 370], [480, 390], [330, 420], [160, 450], [-10, 460]];
/** 바위굴 둘레의 빈터 (나무를 심지 않음) */
const CAVE: P = [560, 290];
/** 야영지 (강 굽이) */
const CAMP: P = [690, 470];
/** 동쪽 초원 */
const STEPPE: P[] = [[960, 400], [1060, 300], [1200, 240], [1400, 200], [1610, 180], [1610, 1010], [1010, 1010], [900, 860], [860, 700], [880, 560], [920, 470]];
/** 남쪽 늪지 */
const MARSH: P[] = [[-10, 720], [200, 705], [420, 700], [620, 705], [760, 750], [880, 820], [980, 900], [1000, 1010], [-10, 1010]];

const els: string[] = [];
const add = (s: string) => els.push(s);

add(`<defs>
<filter id="land-grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="9"/><feColorMatrix values="0 0 0 0 .95 0 0 0 0 .9 0 0 0 0 .8 0 0 0 .09 0"/></filter>
<radialGradient id="land-vig" cx="50%" cy="50%" r="72%"><stop offset="55%" stop-color="#0a0908" stop-opacity="0"/><stop offset="100%" stop-color="#0a0908" stop-opacity=".85"/></radialGradient>
</defs>`);

// 바탕 · 초원 · 늪 · 숲 바닥
add(`<rect class="l-ground" width="${W}" height="${H}" fill="#2c261d"/>`);
add(`<path class="l-steppe" d="${smooth([...STEPPE, STEPPE[0]!])}Z" fill="#3a3224"/>`);
add(`<path class="l-marsh" d="${polyD(MARSH)}" fill="#242a24"/>`);
add(`<path class="l-forest-floor" d="${polyD(FOREST)}" fill="#1c2018"/>`);

// 먼 산 (북동쪽 가장자리)
add(`<path class="l-mount" d="M1120 -10 H1610 V200 Q1480 225 1370 200 Q1270 180 1200 130 Q1140 70 1120 -10Z" fill="#3b352c"/>`);
add(`<path class="l-mount-hi" d="M1170 -10 L1240 60 L1300 25 L1380 85 L1450 40 L1530 95 L1610 60 V-10Z" fill="#4a443a"/>`);

// 돌멩이 (땅 · 초원, 강 · 숲 · 늪 · 산 밖) — 색마다 한 path
const stones: string[] = [];
const darkStones: string[] = [];
for (let i = 0; i < 150; i++) {
  const p: P = [rand(20, W - 20), rand(150, H - 20)];
  if (inPoly(p, FOREST) || inPoly(p, MARSH) || distLine(p, RIVER) < 70 || Math.hypot(p[0] - CAMP[0], p[1] - CAMP[1]) < 110) continue;
  const big = r() < 0.25;
  (big ? darkStones : stones).push(ell(Math.round(p[0]), Math.round(p[1]), n1(big ? rand(5, 9) : rand(3, 7)), 2));
}
add(`<path class="l-stone" d="${stones.join('')}" fill="#463c2b"/>`);
add(`<path class="l-stone-dark" d="${darkStones.join('')}" fill="#1a160f"/>`);

// 초원 풀 (가는 줄)
for (let i = 0; i < 70; i++) {
  const p: P = [rand(860, W - 10), rand(200, H - 10)];
  if (!inPoly(p, STEPPE) || distLine(p, RIVER) < 60) continue;
  add(`<rect class="l-grass" x="${Math.round(p[0])}" y="${Math.round(p[1])}" width="2" height="${Math.round(rand(5, 10))}" fill="#4a4236"/>`);
}

// 늪 웅덩이와 갈대
for (let i = 0; i < 26; i++) {
  const p: P = [rand(40, 1000), rand(720, 975)];
  if (!inPoly(p, MARSH)) continue;
  add(`<ellipse class="l-pool" cx="${Math.round(p[0])}" cy="${Math.round(p[1])}" rx="${Math.round(rand(16, 42))}" ry="${Math.round(rand(5, 12))}" fill="#2b3a3f" opacity=".9"/>`);
}
for (let i = 0; i < 90; i++) {
  const p: P = [rand(20, 1000), rand(700, 990)];
  if (!inPoly(p, MARSH)) continue;
  add(`<rect class="l-reed" x="${Math.round(p[0])}" y="${Math.round(p[1])}" width="2" height="${Math.round(rand(6, 12))}" fill="#3e4a37"/>`);
}

// 바위굴: 빈터 · 바위 · 어두운 입구
add(`<ellipse class="l-clearing" cx="${CAVE[0]}" cy="${CAVE[1] + 14}" rx="78" ry="46" fill="#2c261d"/>`);
add(`<g transform="translate(${CAVE[0] - 540} ${CAVE[1] - 110})">`);
add(`<path class="l-cliff" d="M478 128 L492 84 L522 66 L566 70 L598 92 L606 126 Q560 138 520 136Z" fill="#4a443a"/>`);
add(`<path class="l-cliff-sh" d="M498 128 L506 100 L530 88 L560 92 L582 110 L586 128 Q556 134 526 133Z" fill="#3b352c"/>`);
add(`<path class="l-cave-mouth" d="M526 130 Q528 108 542 104 Q558 106 560 130Z" fill="#0d0b09"/>`);
add(`</g>`);

// 숲: 나무 한 그루 = 그림자 + 잎 덩이. 파일 크기 때문에 같은 색의 원을 한 path로 묶고,
// 가까운 나무가 먼 나무를 덮도록 위에서 아래로 띠(BANDS)마다 그림자 → 잎 순서로 그린다
const leaf = ['l-tree-a', 'l-tree-b', 'l-tree-c'];
const leafFill = ['#1f261b', '#232a1e', '#273020'];
const BANDS = 8;
const trees: { x: number; y: number; rad: number; k: number }[] = [];
for (let i = 0; i < 900; i++) {
  const p: P = [rand(-10, 1060), rand(-10, 470)];
  if (!inPoly(p, FOREST)) continue;
  if (Math.hypot(p[0] - CAVE[0], (p[1] - CAVE[1] - 14) * 1.6) < 92) continue;
  trees.push({ x: Math.round(p[0]), y: Math.round(p[1]), rad: Math.round(rand(9, 14)), k: Math.floor(r() * 3) });
}
for (let b = 0; b < BANDS; b++) {
  const band = trees.filter((t) => Math.min(BANDS - 1, Math.floor(((t.y + 10) / 480) * BANDS)) === b);
  if (band.length === 0) continue;
  // 잎 덩이 모양은 한 번만 적고(defs, 색 없음), 그림자는 같은 모양을 옮겨 쓴다(<use>, 색은 use에서 물려받음)
  const ids: { id: string; k: number }[] = [];
  for (let k = 0; k < 3; k++) {
    const d = band.filter((t) => t.k === k).map((t) => circ(t.x, t.y, t.rad)).join('');
    if (!d) continue;
    const id = `land-t${b}${k}`;
    add(`<defs><path id="${id}" d="${d}"/></defs>`);
    ids.push({ id, k });
  }
  for (const { id } of ids) add(`<use href="#${id}" class="l-tree-sh" fill="#11140f" transform="translate(3 4)"/>`);
  for (const { id, k } of ids) add(`<use href="#${id}" class="${leaf[k]}" fill="${leafFill[k]}"/>`);
}

// 강: 둑 · 물 · 물빛
const riverD = smooth(RIVER);
add(`<path class="l-bank" d="${riverD}" fill="none" stroke="#3a3a30" stroke-width="104" stroke-linecap="round"/>`);
add(`<path class="l-water" d="${riverD}" fill="none" stroke="#2b3a3f" stroke-width="78" stroke-linecap="round"/>`);
add(`<path class="l-water-hi" d="${riverD}" fill="none" stroke="#334650" stroke-width="40" stroke-linecap="round"/>`);

// 여울: 강을 가로지르는 디딤돌
for (const [dx, dy] of [[-30, -40], [-15, -20], [0, 0], [14, 20], [28, 40]] as P[]) {
  add(`<ellipse class="l-ford" cx="${940 + dx}" cy="${330 + dy}" rx="11" ry="6" fill="#4a443a"/>`);
}

// 얼음 조각 (봄에만 보임 — 다른 계절은 CSS가 불투명도를 0으로)
for (const [x, y, k] of [[1180, 50, 0.8], [1110, 125, 0.9], [1040, 195, 0.7], [985, 265, 0.8], [1215, 10, 0.7], [895, 405, 0.7]] as [number, number, number][]) {
  add(`<polygon class="l-floe" transform="translate(${x} ${y}) scale(${k})" points="-22,-6 14,-12 24,4 -6,12" fill="#d8d2c4" opacity=".55"/>`);
}

// 가장자리 어둠과 결
add(`<rect class="l-vig" width="${W}" height="${H}" fill="url(#land-vig)"/>`);
add(`<rect class="l-grain" width="${W}" height="${H}" filter="url(#land-grain)"/>`);

const svg = (viewBox: string, body: string[]) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" aria-hidden="true">\n${body.join('\n')}\n</svg>\n`;

writeFileSync(join(OUT, 'land.base.svg'), svg(`0 0 ${W} ${H}`, els));

// ── 천막 야영지 (자기 좌표계, 가운데 0,0 — LandMap이 야영지 자리로 옮긴다) ──
const camp: string[] = [];
camp.push(`<defs><radialGradient id="land-camp-glow"><stop offset="0%" stop-color="#e0a15a" stop-opacity=".34"/><stop offset="60%" stop-color="#e0a15a" stop-opacity=".10"/><stop offset="100%" stop-color="#e0a15a" stop-opacity="0"/></radialGradient></defs>`);
camp.push(`<circle class="l-glow" r="240" fill="url(#land-camp-glow)"/>`);
camp.push(`<path class="l-camp-ground" d="M-150 20 Q-176 -48 -100 -72 Q-6 -98 92 -80 Q170 -60 160 6 Q138 -18 84 -22 Q-6 -30 -82 -16 Q-122 -6 -132 26Z" fill="#3e372d"/>`);
for (const [x, y] of [[-104, 6], [-54, -14], [0, -18], [54, -12], [104, 4]] as P[]) {
  camp.push(`<polygon class="l-tent" points="${x - 22},${y} ${x},${y - 42} ${x + 22},${y}" fill="#5a4129"/>`);
  camp.push(`<polygon class="l-tent-door" points="${x - 6},${y} ${x},${y - 15} ${x + 6},${y}" fill="#e0a15a"/>`);
}
camp.push(`<path class="l-fire" d="M-9 42 Q-11 22 0 6 Q5 18 12 22 Q15 32 10 42Z" fill="#f0b36a"/>`);
camp.push(`<path class="l-fire-core" d="M-3 42 Q-3 32 2 24 Q6 32 6 42Z" fill="#fbe2b8"/>`);
writeFileSync(join(OUT, 'land.camp.tent.svg'), svg('-240 -240 480 480', camp));

// ── 바위굴 야영지 (S3-B-c-1): 천막 없이 굴 입구의 불빛만. 가운데 0,0 = 굴 자리(CAVE), 입구는 바탕 그림의 굴 입구(+3, +10 둘레) ──
const cave: string[] = [];
cave.push(`<defs><radialGradient id="land-cave-glow"><stop offset="0%" stop-color="#e0a15a" stop-opacity=".38"/><stop offset="55%" stop-color="#e0a15a" stop-opacity=".10"/><stop offset="100%" stop-color="#e0a15a" stop-opacity="0"/></radialGradient></defs>`);
cave.push(`<circle class="l-glow" cx="3" cy="16" r="150" fill="url(#land-cave-glow)"/>`);
cave.push(`<path class="l-cave-light" d="M-14 20 Q-12 -2 3 -6 Q18 -2 20 20Z" fill="#7a4a22" opacity=".85"/>`);
cave.push(`<path class="l-fire" d="M-5 22 Q-6 10 1 1 Q4 8 8 10 Q10 16 7 22Z" fill="#f0b36a"/>`);
cave.push(`<path class="l-fire-core" d="M-1 22 Q-1 16 2 12 Q5 16 4 22Z" fill="#fbe2b8"/>`);
writeFileSync(join(OUT, 'land.camp.cave.svg'), svg('-240 -240 480 480', cave));

// ── 겨울 덧층: 눈 점 ──
// 불투명도 셋으로 묶어 path 셋
const dots: string[][] = [[], [], []];
for (let i = 0; i < 220; i++) dots[Math.floor(r() * 3)]!.push(circ(Math.round(rand(0, W)), Math.round(rand(0, H)), n1(rand(0.8, 2.2))));
const snow = dots.map((d, i) => `<path class="l-snowdot" d="${d.join('')}" fill="#e8e4dc" opacity="${[0.28, 0.42, 0.6][i]}"/>`);
writeFileSync(join(OUT, 'land.snow.svg'), svg(`0 0 ${W} ${H}`, snow));

// ── 봄 · 가을 덧층 (S3-C-2-1, docs/plan/s3-c.md §3 · Q4): 꽃 · 낙엽 점. 눈처럼 움직이지 않는 점 무늬, 파일 상한은 눈 덧층과 같게.
// 눈 덧층 다음에 난수를 이어 쓰므로 위 파일들은 바뀌지 않는다. 표식 · 이름 글 자리는 비운다(KEEP_OUT, 땅 단위 사각형).
/** 표식 · 글 자리: 장소 표식(원 + 오른쪽 꼬리표) · 야영지 둘(그림 + 이름) · 야영지 가까이 표식 · 넓은 땅 이름 · 무리 글 — src/ui/b/landMarks.ts와 맞춤 */
const MARK_AT: P[] = [[690, 470], [815, 290], [560, 290], [920, 590], [940, 330], [600, 740], [860, 440], [580, 370], [540, 430], [700, 420]];
const CAMPS: P[] = [CAMP, CAVE];
const REGIONS: P[] = [[740, 225], [920, 700], [600, 690], [480, 610]];
const KEEP_OUT: [number, number, number, number][] = [
  ...MARK_AT.map(([x, y]): [number, number, number, number] => [x - 40, y - 32, x + 250, y + 32]),
  ...MARK_AT.map(([x, y]): [number, number, number, number] => [x - 120, y - 82, x + 120, y - 30]), // 무리 글 (도착점 위)
  ...CAMPS.map(([x, y]): [number, number, number, number] => [x - 170, y - 120, x + 170, y + 100]),
  ...REGIONS.map(([x, y]): [number, number, number, number] => [x - 170, y - 26, x + 170, y + 26]),
  [900, 740, 1110, 800], // 갈대호수 쪽 가장자리 표식
];
const keepOut = ([x, y]: P) => KEEP_OUT.some(([l, t, rr, b]) => x >= l && x <= rr && y >= t && y <= b);
const FOREST_EDGE: P[] = [...FOREST.slice(1, -1)];
/** 점 무늬 하나: 자리 고르기 → 색 · 불투명도 묶음마다 path 하나. 덧층마다 제 시드를 써서 한 덧층을 고쳐도 다른 덧층 · 바탕 그림은 그대로다 */
function dotLayer(cls: string, seed: number, n: number, pick: (p: P, q: () => number) => boolean, colors: string[], ops: number[], size: [number, number]): string[] {
  const q = rng(seed);
  const qr = (a: number, b: number) => a + (b - a) * q();
  const groups: string[][] = colors.flatMap(() => ops.map(() => [] as string[]));
  for (let i = 0; i < n; i++) {
    const p: P = [Math.round(qr(10, W - 10)), Math.round(qr(10, H - 10))];
    const c = Math.floor(q() * colors.length);
    const o = Math.floor(q() * ops.length);
    const rad = n1(qr(size[0], size[1]));
    if (!pick(p, q) || keepOut(p)) continue;
    groups[c * ops.length + o]!.push(circ(p[0], p[1], rad));
  }
  return groups.flatMap((d, i) => (d.length ? [`<path class="${cls}" d="${d.join('')}" fill="${colors[Math.floor(i / ops.length)]}" opacity="${ops[i % ops.length]}"/>`] : []));
}
// 봄: 꽃분홍 · 흰 꽃 · 노란 꽃, 풀밭(초원) · 숲 가장자리 · 맨땅에 (숲 안 · 늪 · 강 둘레 빼고)
// C-2-1 조정: 연두 바탕에서도 보이게 더 크고 밝게(불투명도 0.65~0.85), 수는 11KB 안에서
const bloom = dotLayer(
  'l-bloom',
  20261209,
  780,
  (p, q) => !inPoly(p, MARSH) && distLine(p, RIVER) > 62 && (inPoly(p, STEPPE) ? q() < 0.7 : !inPoly(p, FOREST) ? q() < 0.45 : distLine(p, FOREST_EDGE) < 40),
  ['#f0a3c0', '#f6eedb', '#eccf62'],
  [0.65, 0.85],
  [2, 3.4],
);
writeFileSync(join(OUT, 'land.bloom.svg'), svg(`0 0 ${W} ${H}`, bloom));
// 가을: 낙엽 두 빛, 숲 둘레(안팎 70)에 몰리고 맨땅에 드문드문
const leaves = dotLayer(
  'l-leaf',
  20261208,
  1300,
  (p, q) => !inPoly(p, MARSH) && distLine(p, RIVER) > 56 && (distLine(p, FOREST_EDGE) < 70 ? true : !inPoly(p, FOREST) && q() < 0.18),
  ['#b5652a', '#c98a3a'],
  [0.45, 0.62],
  [1.4, 2.8],
);
writeFileSync(join(OUT, 'land.leaves.svg'), svg(`0 0 ${W} ${H}`, leaves));

console.log('땅 그림 6개를 만들었다:', OUT);
