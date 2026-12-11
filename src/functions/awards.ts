// Awards for a period, for example a semester. Pure logic. They are made from
// the x01 legs of tournaments, with the same numbers as the tournament
// statistics.

import { getTypeAttributeOrDefault } from '@/types/typeAttributes'
import {
  getPlayerStats,
  PlayerStats,
  StatsLeg,
} from '@/functions/tournamentStats'

export type AwardKey =
  | 'average'
  | 'visit'
  | 'checkout'
  | 'hundreds'
  | 'oneForties'
  | 'fastest'
  | 'tournaments'

export type Award = {
  key: AwardKey
  title: string
  // More than one when several players share the best value.
  winners: string[]
  value: number
}

// Too few legs make an average mean little.
export const MIN_AVERAGE_LEGS = 10

export type AwardLeg = StatsLeg & { tournamentId: string | null }

// How many different tournaments each player has legs in.
export const countTournaments = (legs: AwardLeg[]) => {
  const sets = new Map<string, Set<string>>()
  for (const leg of legs) {
    if (!leg.tournamentId) continue
    const set = sets.get(leg.userId) ?? new Set<string>()
    set.add(leg.tournamentId)
    sets.set(leg.userId, set)
  }
  return new Map([...sets].map(([id, set]) => [id, set.size]))
}

// The players with the best value. `better` is positive when a is better.
const best = (
  entries: { id: string; value: number }[],
  higherIsBetter = true
): { winners: string[]; value: number } | undefined => {
  if (!entries.length) return undefined
  const sorted = entries.toSorted((a, b) =>
    higherIsBetter ? b.value - a.value : a.value - b.value
  )
  const value = sorted[0].value
  return {
    value,
    winners: sorted
      .filter((e) => e.value == value)
      .map((e) => e.id)
      .toSorted(),
  }
}

export const getAwards = (
  stats: PlayerStats[],
  tournaments: Map<string, number>
): Award[] => {
  const award = (
    key: AwardKey,
    title: string,
    entries: { id: string; value: number }[],
    higherIsBetter = true
  ): Award[] => {
    const result = best(
      entries.filter((e) => e.value > 0),
      higherIsBetter
    )
    return result ? [{ key, title, ...result }] : []
  }

  return [
    ...award(
      'average',
      'Best average',
      stats
        .filter((s) => s.legs >= MIN_AVERAGE_LEGS)
        .map((s) => ({ id: s.id, value: s.average }))
    ),
    ...award(
      'visit',
      'Highest visit',
      stats.map((s) => ({ id: s.id, value: s.highestVisit }))
    ),
    ...award(
      'checkout',
      'Highest checkout',
      stats.map((s) => ({ id: s.id, value: s.highCheckouts.at(0) ?? 0 }))
    ),
    ...award(
      'hundreds',
      'Most 100+ visits',
      stats.map((s) => ({ id: s.id, value: s.highVisits }))
    ),
    ...award(
      'oneForties',
      'Most 140+ visits',
      stats.map((s) => ({ id: s.id, value: s.higherVisits }))
    ),
    ...award(
      'fastest',
      'Fastest leg',
      stats.map((s) => ({ id: s.id, value: s.fastLegs.at(0) ?? 0 })),
      false
    ),
    ...award(
      'tournaments',
      'Most tournaments',
      [...tournaments].map(([id, value]) => ({ id, value }))
    ),
  ]
}

// Only 501 counts. A fast leg or a high average in 301 is not as hard, so it
// should not win an award. A leg without a start score is a 501 leg, as in the
// rest of the app.
export const AWARD_START_SCORE = 501

export const isAwardLeg = (leg: StatsLeg) =>
  getTypeAttributeOrDefault(leg, 'startScore') == AWARD_START_SCORE

// Everything from the legs: one call for the view. The numbers come from the
// 501 legs, but playing a tournament counts whatever the start score was.
export const getAwardsFromLegs = (legs: AwardLeg[]): Award[] => {
  const legs501 = legs.filter(isAwardLeg)
  const ids = [...new Set(legs501.map((leg) => leg.userId))]
  return getAwards(getPlayerStats(ids, legs501), countTournaments(legs))
}

// The legs of A-turnering and B-turnering, or only one of them. The Gruppespill
// and other tournaments do not give awards. `stageOf` tells the stage of a
// tournament from its id.
export const legsOfStages = (
  legs: AwardLeg[],
  stageOf: (tournamentId: string) => string | undefined,
  stage?: 'a' | 'b'
) =>
  legs.filter((leg) => {
    const legStage = leg.tournamentId ? stageOf(leg.tournamentId) : undefined
    return stage ? legStage == stage : legStage == 'a' || legStage == 'b'
  })

export const formatAward = (award: Award) => {
  if (award.key == 'average') return award.value.toFixed(1)
  if (award.key == 'fastest') return `${award.value} darts`
  return String(award.value)
}
