// 엔진 공개 API. UI, 도구, 데이터는 여기서만 가져온다.

export * from './types';
export { createGame, cleanTribeName, TRIBE_NAME_MAX, type NewGameOptions } from './core/createGame';
export { reduce, applyCommand } from './core/reduce';
export { monthDef, monthIndex, season, findEvent, findPolicy, findPlace, phaseNo, calendarDate } from './core/lookup';
export type { CalendarDate } from './core/lookup';
export { seasonsAllowed, scheduleEnd } from './core/calendar';
export { evaluate, allTrue, failedConditions, foodDays, firewoodDays, workers, matchPerson } from './conditions/evaluate';
export { getStat, stat, firewoodPerDay, type StatValue } from './stats/stats';
export { ageYears, band, living, present, isPresent, departedPeople, population, countBand, dailyFoodTotal, laborUnits } from './people/people';
export { describePerson, groupLabel, isDescription, personLabel, personRole, personTitled, seatRank } from './people/names';
export { totalKg } from './stores/food';
export { eventText, optionCostKey, optionStatuses, policyCostKey } from './events/events';
export { optionBackers, type OptionBacker } from './events/backers';
export { tierProbabilities, successChance, triCdf, tierOf } from './outcome/tier';
export { LEFTOVER_OPTIONS, leftoverAvailable } from './month/month';
export { serialize, deserialize, SAVE_FORMAT } from './save/save';
export { SAVE_VERSION } from './save/version';
export { replayCommands, type ReplayResult } from './save/replay';
export { seedToState, nextFloat, nextInt, chance, weightedIndex, shuffled, cloneRng } from './rng/rng';
export { playMonth, playMonths, playTurn, playTurns, availableOptions, firstChoice, candidatesBySlot, idleCandidate, planWith, type Strategy } from './headless';
export { coldestMonthFirewood, cohesionBand, crewSplit, ailingCount, monthStartOf, seasonsLeft } from './display';
export { GOAL_TESTS, goalView, goalTests, refreshGoals, allGoalsDone, winterMonths, type GoalView, type GoalTest } from './goals/progress';
export { chapterResult } from './goals/result';
export { metNeighbors, neighborsWith } from './world/neighbors';
export { resolveSceneSpec } from './month/briefing';
export { sumLedger } from './month/month';
export { turnAt, turnKindAt, isSeasonTurn } from './month/turn';
export {
  researchPolicies,
  researchPolicyId,
  RESEARCH_POLICY_PREFIX,
  canStartCell,
  startBlock,
  ensureTech,
  giftCap,
  requiresMet,
  researchBoostOf,
  researchRate,
  setResearchTarget,
  researchClosed,
} from './tech/tech';
export { refreshVillageCandidates } from './policy/candidates';
export { villageEffects, type VillageEffect } from './policy/village';
export { branchesDone, cellShare, cellWork, findCell, isBranchEnd, nextCell, peekCell } from './tech/query';
export { branchNext, cellAvailable, researchCell, researchPath, targetUnavailable } from './tech/path';
export { techView, type CellView, type LockReason, type OpenKind, type OpenView, type TechView } from './tech/view';
export { previewPlan, expectedVillageFood, slotOf, workingAdults, type PlanLabor, type PlanPreview, type ResearchPreview, type ResearchStop } from './policy/plan';
export { villageHelpers } from './people/people';
export { omenHolders, type OmenRecord } from './people/bonds';
export { chiefCandidates } from './people/chief';
export { currentEntry, currentPlace, planCrew } from './policy/current';
export { BONUS_PREFIXES } from './month/upkeep';
export { winterPrep, winterPrepShown, probeTurn, turnEat, turnFirewood, durableKinds, policyDurable, type WinterPrep, type ProbeResult } from './month/forecast';
