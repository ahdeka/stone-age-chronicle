// 그림 매니페스트 (DESIGN.md §11.2). 콘텐츠는 그림을 id로만 참조한다.
// 각 id는 인라인 SVG 컴포넌트(svg) 또는 이미지 파일(image) 중 하나로 연결된다.
// 나중에 일러스트로 바꿀 때는 여기서 svg를 image로 바꾸면 된다. 콘텐츠 데이터는 그대로다.

import type { ComponentType } from 'react';
import * as L from './scenes/layers';
import { makeSilhouette } from './portraits/portraits';
import { LAND_PALETTES, type LandPalette } from './land/palette';
import landBase from './land/land.base.svg?raw';
import landSnow from './land/land.snow.svg?raw';
import landBloom from './land/land.bloom.svg?raw';
import landLeaves from './land/land.leaves.svg?raw';
import landCampTent from './land/land.camp.tent.svg?raw';
import landCampCave from './land/land.camp.cave.svg?raw';
import type { LandId, SceneId } from './sceneIds';

export type LayerKind = 'bg' | 'ground' | 'subject' | 'overlay' | 'portrait';

export type SceneAsset =
  | { kind: LayerKind; svg: ComponentType<L.LayerProps> }
  | { kind: LayerKind; image: string };

/** 모든 id를 빠짐없이, 더도 덜도 없이 연결한다 (sceneIds.ts와 타입으로 묶음) */
export const manifest: Record<SceneId, SceneAsset> & Record<string, SceneAsset | undefined> = {
  // 배경
  'bg.steppe': { kind: 'bg', svg: L.BgSteppe },
  'bg.river_ford': { kind: 'bg', svg: L.BgRiverFord },
  'bg.camp_tents': { kind: 'bg', svg: L.BgCampTents },
  'bg.north_forest': { kind: 'bg', svg: L.BgNorthForest },
  'bg.cave_mouth': { kind: 'bg', svg: L.BgCaveMouth },
  'bg.cave_inside': { kind: 'bg', svg: L.BgCaveInside },
  'bg.marsh': { kind: 'bg', svg: L.BgMarsh },
  'bg.reed_lake': { kind: 'bg', svg: L.BgReedLake },
  // 대상
  'sub.reindeer_herd': { kind: 'subject', svg: L.SubReindeerHerd },
  'sub.reindeer_run': { kind: 'subject', svg: L.SubReindeerRun },
  'sub.hunters': { kind: 'subject', svg: L.SubHunters },
  'sub.gatherers': { kind: 'subject', svg: L.SubGatherers },
  'sub.fire_circle': { kind: 'subject', svg: L.SubFireCircle },
  'sub.camp_far': { kind: 'subject', svg: L.SubCampFar },
  'sub.firewood': { kind: 'subject', svg: L.SubFirewood },
  'sub.wolves': { kind: 'subject', svg: L.SubWolves },
  'sub.wolf_eyes': { kind: 'subject', svg: L.SubWolfEyes },
  'sub.strangers': { kind: 'subject', svg: L.SubStrangers },
  'sub.messenger': { kind: 'subject', svg: L.SubMessenger },
  'sub.reeds': { kind: 'subject', svg: L.SubReeds },
  'sub.fish_run': { kind: 'subject', svg: L.SubFishRun },
  'sub.birds': { kind: 'subject', svg: L.SubBirds },
  'sub.berries': { kind: 'subject', svg: L.SubBerries },
  'sub.flood': { kind: 'subject', svg: L.SubFlood },
  'sub.bear': { kind: 'subject', svg: L.SubBear },
  'sub.bear_sleeping': { kind: 'subject', svg: L.SubBearSleeping },
  'sub.claw_marks': { kind: 'subject', svg: L.SubClawMarks },
  'sub.meat_rack': { kind: 'subject', svg: L.SubMeatRack },
  'sub.ice_hole': { kind: 'subject', svg: L.SubIceHole },
  'sub.deer': { kind: 'subject', svg: L.SubDeer },
  'sub.bison': { kind: 'subject', svg: L.SubBison },
  'sub.elder_telling': { kind: 'subject', svg: L.SubElderTelling },
  'sub.hides': { kind: 'subject', svg: L.SubHides },
  // 계절 지면
  'ground.spring': { kind: 'ground', svg: L.GroundSpring },
  'ground.summer': { kind: 'ground', svg: L.GroundSummer },
  'ground.autumn': { kind: 'ground', svg: L.GroundAutumn },
  'ground.snow': { kind: 'ground', svg: L.GroundSnow },
  // 날씨와 때
  'ov.dusk': { kind: 'overlay', svg: L.OvDusk },
  'ov.night': { kind: 'overlay', svg: L.OvNight },
  'ov.snow': { kind: 'overlay', svg: L.OvSnow },
  'ov.blizzard': { kind: 'overlay', svg: L.OvBlizzard },
  'ov.fog': { kind: 'overlay', svg: L.OvFog },
  'ov.rain': { kind: 'overlay', svg: L.OvRain },
  // 초상 (S3-B-b: 실루엣 + 테두리빛, 그림은 100×130 — portraits/portraits.tsx)
  'portrait.hunt_leader': { kind: 'portrait', svg: makeSilhouette('hunt_leader') },
  'portrait.elder': { kind: 'portrait', svg: makeSilhouette('elder') },
  'portrait.seed': { kind: 'portrait', svg: makeSilhouette('seed') },
  'portrait.artisan': { kind: 'portrait', svg: makeSilhouette('artisan') },
  'portrait.chief': { kind: 'portrait', svg: makeSilhouette('chief') },
  'portrait.hunt_leader.hurt': { kind: 'portrait', svg: makeSilhouette('hunt_leader', true) },
  'portrait.elder.hurt': { kind: 'portrait', svg: makeSilhouette('elder', true) },
  'portrait.seed.hurt': { kind: 'portrait', svg: makeSilhouette('seed', true) },
  'portrait.artisan.hurt': { kind: 'portrait', svg: makeSilhouette('artisan', true) },
  'portrait.chief.hurt': { kind: 'portrait', svg: makeSilhouette('chief', true) },
  'portrait.generic.young': { kind: 'portrait', svg: makeSilhouette('young') },
  'portrait.generic.adult': { kind: 'portrait', svg: makeSilhouette('adult') },
  'portrait.generic.elder': { kind: 'portrait', svg: makeSilhouette('old') },
};

/**
 * 땅 그림 (S3-B-b, docs/plan/s3-ui-b.md §4). SVG 파일은 글자 그대로(raw) 읽어 화면 SVG 안에 넣는다 —
 * 계절 색(CSS 변수)이 그림 속 면까지 닿게 하려고. 래스터로 바꿀 때는 { kind: 'map', image: '<파일>' }로.
 * 야영지 그림은 자기 좌표계(가운데 0,0)라 LandMap이 야영지 자리로 옮긴다. 바위굴은 천막 없이 입구 불빛만(S3-B-c-1), 움집 · 마을은 아직 천막을 가리킨다(S4a).
 */
export type LandAsset = { kind: 'map'; svg: string } | { kind: 'map'; image: string } | { kind: 'palette'; vars: LandPalette };

export const landManifest: Record<LandId, LandAsset> = {
  'map.base': { kind: 'map', svg: landBase },
  'map.snow': { kind: 'map', svg: landSnow },
  'map.bloom': { kind: 'map', svg: landBloom },
  'map.leaves': { kind: 'map', svg: landLeaves },
  'map.camp.tent': { kind: 'map', svg: landCampTent },
  'map.camp.rock_cave': { kind: 'map', svg: landCampCave },
  'map.camp.pit_house': { kind: 'map', svg: landCampTent },
  'map.camp.village': { kind: 'map', svg: landCampTent },
  'map.season.spring': { kind: 'palette', vars: LAND_PALETTES.spring },
  'map.season.summer': { kind: 'palette', vars: LAND_PALETTES.summer },
  'map.season.autumn': { kind: 'palette', vars: LAND_PALETTES.autumn },
  'map.season.winter': { kind: 'palette', vars: LAND_PALETTES.winter },
};

export { LAND_ID_LIST, SCENE_IDS } from './sceneIds';
