// 1장 정의 조립: 구석기 → 신석기 (잿빛강 사람들)

import type { ChapterDefinition } from '../../../engine';
import { ch1AdvisorLines, ch1BondTags, ch1Neighbors, ch1Seats, ch1Stances } from './advisors';
import { ch1AgeBands, ch1Balance } from './balance';
import { ch1Briefing } from './briefing';
import { ch1Goals } from './goals';
import { ch1ArcEvents, ch1Arcs, ch1TurnCounters } from './arcs';
import { ch1SuccessionEvent } from './chief';
import { ch1Months } from './calendar';
import { ch1Events } from './events';
import { ch1Narratives } from './narratives';
import { ch1NeighborArcs, ch1NeighborEvents, ch1NeighborNarratives, ch1NeighborPolicies } from './neighbors';
import { ch1Policies } from './policies';
import { ch1AutumnPreset, ch1ChiefSuccessionPreset, ch1Year2CavePreset, ch1KernWarn2Preset, ch1MoraTurnedPreset, ch1RokanDemandPreset, ch1SpringPreset, ch1Year1FebPreset, ch1Year2SpringPreset } from './preset';
import { ch1Theme } from './theme';
import { ch1SeasonEvents, ch1SeasonNarratives, ch1SeasonPolicies } from './season';
import { ch1Tech, ch1TechNarratives, ch1TechPolicies } from './tech';
import { ch1VillageEvents, ch1VillageNarratives, ch1VillagePolicies } from './village';
import { ch1TrialEvents, ch1TrialNarratives, ch1TrialPolicies } from './trial';
import { researchPolicies } from '../../../engine';
import {
  ch1Ailments,
  ch1Animals,
  ch1Clues,
  ch1Facilities,
  ch1FoodKinds,
  ch1GlobalMods,
  ch1Goods,
  ch1Knowledge,
  ch1Places,
  ch1Shelters,
  ch1Traits,
  ch1Weather,
  ch1Yields,
} from './world';

export const ch1: ChapterDefinition = {
  id: 'ch1',
  calendar: { months: ch1Months, yearStartsAt: 'thaw' },
  seasons: ['spring', 'summer', 'autumn', 'winter'],
  ageBands: ch1AgeBands,
  foodKinds: ch1FoodKinds,
  goods: ch1Goods,
  shelters: ch1Shelters,
  yields: ch1Yields,
  places: ch1Places,
  animals: ch1Animals,
  weather: ch1Weather,
  ailments: ch1Ailments,
  traits: ch1Traits,
  knowledge: ch1Knowledge,
  facilities: ch1Facilities,
  tech: ch1Tech,
  clues: ch1Clues,
  content: {
    policies: [...ch1Policies, ...ch1SeasonPolicies, ...ch1TechPolicies, ...ch1VillagePolicies, ...ch1TrialPolicies, ...ch1NeighborPolicies, ...researchPolicies({ tech: ch1Tech, balance: ch1Balance })],
    events: [...ch1Events, ...ch1SeasonEvents, ...ch1VillageEvents, ...ch1TrialEvents, ...ch1ArcEvents, ...ch1NeighborEvents, ch1SuccessionEvent],
    narratives: [...ch1Narratives, ...ch1SeasonNarratives, ...ch1TechNarratives, ...ch1VillageNarratives, ...ch1TrialNarratives, ...ch1NeighborNarratives],
    endings: [
      { id: 'ruin_extinct', kind: 'defeat', priority: 100, check: [{ type: 'population', max: 0 }] },
      // 족장이 죽었는데 불가를 이을 사람이 없다 (S2-d-4, 정산에서 깃발 chief_none)
      { id: 'ruin_leaderless', kind: 'defeat', priority: 95, check: [{ type: 'flag', id: 'chief_none' }] },
      { id: 'ruin_split', kind: 'defeat', priority: 90, check: [{ type: 'counter', id: 'low_cohesion_months', min: 3 }] },
      // 신석기 (§C5.3): 세 과제가 모두 풀린 턴의 끝 (settleGoals가 깃발 neolithic을 세운다). 전환 장면 · 결말 변형은 S4b
      { id: 'neolithic', kind: 'victory', priority: 80, check: [{ type: 'flag', id: 'neolithic' }] },
      // 떠도는 사람들로 남다 (§C5.3): 5년차 겨울 끝(60달)까지 세 과제를 못 풂. 같은 턴에 신석기가 되면 신석기가 앞선다
      { id: 'wanderers', kind: 'survival', priority: 10, check: [{ type: 'month', min: ch1Balance.monthLimit }] },
    ],
  },
  scenes: {
    briefing: { bg: 'bg.camp_tents', subjects: ['sub.fire_circle', 'sub.reeds'], overlay: '{weather}' },
    settlement: { bg: 'bg.camp_tents', subjects: ['sub.fire_circle'], overlay: 'ov.night' },
    intro: { bg: 'bg.camp_tents', subjects: ['sub.fire_circle', 'sub.reeds'], overlay: 'ov.night' },
    groundBySeason: { spring: 'ground.spring', summer: 'ground.summer', autumn: 'ground.autumn', winter: 'ground.snow' },
  },
  briefing: ch1Briefing,
  // 이름 체계 (2026-12-02, DESIGN.md §C6.1): 이름은 핵심 인물 10명만. 옛 이름은 글에 사람으로 나오면 안 된다 (검증기)
  naming: {
    maxNamed: 10,
    retired: ['마루', '느티', '돌쩌귀', '너럭', '가람', '산들', '등걸', '다람', '진달', '우르', '카샤', '타헨'],
    retiredWords: ['바위', '노을', '이끼', '서리', '여울', '버들', '싸리', '이슬', '나리', '머루', '달래', '다래', '보라', '억새', '도토리', '콩', '새벽', '별', '방울', '개암', '노루', '아침', '구름', '솔'],
    // 보통 낱말로 쓰인 것 (사람이 아님): 날씨 · 땅 · 먹을 것
    wordPhrases: ['서리가 내', '서리는 내', '노을이 지', '노을이 진', '이끼가 낀', '아침이 되', '아침이 오', '아침에', '새벽에', '별이 ', '구름이 ', '도토리가', '도토리를', '도토리는', '도토리와'],
  },
  advisors: { stances: ch1Stances, lines: ch1AdvisorLines },
  seats: ch1Seats,
  bondTags: ch1BondTags,
  neighbors: ch1Neighbors,
  arcs: [...ch1Arcs, ...ch1NeighborArcs],
  turnCounters: ch1TurnCounters,
  // 족장 계승 (S2-d-4): 이름 있는 후보 차례 (자리에 앉지 않은 어른만)
  succession: { event: ch1SuccessionEvent.id, named: ['tir', 'bar', 'eru', 'ruma'] },
  goals: ch1Goals,
  hooks: { villageNarrative: 'village_work' },
  globalMods: ch1GlobalMods,
  balance: ch1Balance,
  presets: [ch1SpringPreset, ch1AutumnPreset, ch1Year2SpringPreset, ch1Year1FebPreset, ch1MoraTurnedPreset, ch1KernWarn2Preset, ch1RokanDemandPreset, ch1ChiefSuccessionPreset, ch1Year2CavePreset],
  theme: ch1Theme,
};
