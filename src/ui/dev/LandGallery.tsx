// 개발용 그림 보기 (S3-B-b): 개발 모드에서만 `?dev=land` · `?dev=portraits`. 빌드에서는 App이 부르지 않는다.
// 땅: 계절 넷 × 표식 · 경로 · 무리 · 야영지(천막 / 굴). 주소 인자: season=spring|summer|autumn|winter, camp=cave.
// 초상: 자리 다섯 + 나이대 셋 × 평소 · 다침, 메달(원)과 아치 액자.

import { useMemo, useState } from 'react';
import { createGame, type ChapterDefinition, type GameState } from '../../engine';
import { PORTRAIT_VIEWBOX, PortraitArt, type PortraitKind } from '../../assets/portraits/portraits';
import { Portrait } from '../components/SceneView';
import { useT } from '../i18n';
import { LandMap, type LandSeason } from '../b/LandMap';
import { crewIcon, landMarks, routeTarget } from '../b/landMarks';
import g from './gallery.module.css';

const SEASONS: LandSeason[] = ['spring', 'summer', 'autumn', 'winter'];

/** 계절마다 보여 줄 소식 · 전략 (모든 표식 종류가 어느 계절엔가 한 번은 나오게) */
const SAMPLE: Record<LandSeason, { news: string[]; policy: string; party?: [number, string?] }> = {
  spring: { news: ['news.thaw', 'news.bear.awake', 'news.reindeer.migrating', 'news.birds'], policy: 'forest_hunt', party: [6, '로칸'] },
  summer: { news: ['news.deer.crossing', 'news.reed_lake.known', 'news.wolves.near'], policy: 'fish_run_weirs', party: [8] },
  autumn: { news: ['news.nuts', 'news.reindeer.north'], policy: 'reindeer_big_hunt', party: [14, '로칸'] },
  winter: { news: ['news.river_ice', 'news.bear.denning', 'news.wolves.near'], policy: 'hold_and_ration' },
};

function sampleState(def: ChapterDefinition, season: LandSeason, cave: boolean): GameState {
  const base = createGame(def, { seed: 'gallery', presetId: 'year2_spring' });
  return {
    ...base,
    ...(cave ? { campPlace: 'north_cave', shelter: { ...base.shelter, kind: 'rock_cave', place: 'north_cave' } } : {}),
    caches: season === 'autumn' || season === 'winter' ? [{ id: 'g1', place: 'reindeer_ford', lots: [], month: 0, scent: 0, checkedMonth: 0 }] : [],
    scheduled: season === 'autumn' || season === 'winter' ? [{ uid: 'g2', event: 'reed_lake_winter_visit', from: 0, to: 0 }] : [],
  };
}

export function LandGallery({ def }: { def: ChapterDefinition }) {
  const tr = useT();
  const q = new URLSearchParams(window.location.search);
  const [season, setSeason] = useState<LandSeason>((SEASONS as string[]).includes(q.get('season') ?? '') ? (q.get('season') as LandSeason) : 'spring');
  const [cave, setCave] = useState(q.get('camp') === 'cave');
  const state = useMemo(() => sampleState(def, season, cave), [def, season, cave]);
  const s = SAMPLE[season];
  const marks = landMarks(state, s.news);
  const route = routeTarget(def, s.policy);
  const partyText = s.party ? (s.party[1] ? tr.t('ui.land.party.led', { n: s.party[0], leader: s.party[1] }) : tr.t('ui.land.party', { n: s.party[0] })) : undefined;
  const party = s.party && partyText ? { text: partyText, n: s.party[0], icon: crewIcon(def, s.policy) } : undefined;

  return (
    <div className={g.page}>
      <LandMap state={state} season={season} def={def} marks={marks} route={route} {...(party ? { party } : {})}>
        <div className={g.bar}>
          {SEASONS.map((x) => (
            <button key={x} type="button" className={x === season ? g.on : ''} onClick={() => setSeason(x)}>
              {tr.t(`season.${x}`)}
            </button>
          ))}
          <button type="button" className={cave ? g.on : ''} onClick={() => setCave(!cave)}>
            {cave ? '굴' : '천막'}
          </button>
          <span className={g.note}>
            {s.policy} · 표식 {marks.length}
          </span>
        </div>
      </LandMap>
    </div>
  );
}

const KINDS: { kind: PortraitKind; seat: string; name: string }[] = [
  { kind: 'elder', seat: 'elder', name: '케른' },
  { kind: 'hunt_leader', seat: 'hunt_leader', name: '로칸' },
  { kind: 'seed', seat: 'seed', name: '아샤' },
  { kind: 'artisan', seat: 'artisan', name: '모라' },
  { kind: 'chief', seat: 'chief', name: '족장' },
  { kind: 'young', seat: 'young', name: '젊은이' },
  { kind: 'adult', seat: 'adult', name: '어른' },
  { kind: 'old', seat: 'elder', name: '노인' },
];

export function PortraitGallery() {
  return (
    <div className={g.portraits}>
      {[false, true].map((hurt) => (
        <div key={String(hurt)} className={g.row}>
          {KINDS.map((k) => (
            <figure key={k.kind} className={g.fig}>
              <svg className={g.arch} viewBox={PORTRAIT_VIEWBOX} role="img" aria-label={k.name}>
                <PortraitArt kind={k.kind} hurt={hurt} />
              </svg>
              {k.kind !== 'old' && <Portrait seat={k.kind === 'young' || k.kind === 'adult' ? k.kind : k.seat} size={52} ailing={hurt} label={k.name} />}
              <figcaption>
                {k.name}
                {hurt ? ' · 다침' : ''}
              </figcaption>
            </figure>
          ))}
        </div>
      ))}
    </div>
  );
}
