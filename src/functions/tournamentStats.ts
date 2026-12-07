import { GameType } from '@/games/games'
import { getX01LegScore, getX01VisitScore } from '@/games/x01'
import { isSegment, Visit } from '@/types/game'

// A won leg with this many darts or fewer counts as a fast leg.
export const FAST_LEG_MAX_DARTS = 24
// A leg won with a final visit of at least this much counts as a high checkout.
export const HIGH_CHECKOUT_MIN = 100
// Visits that score at least this much are counted. A visit of 140 or more is
// counted in both groups.
export const HIGH_VISIT_MIN = 100
export const HIGHER_VISIT_MIN = 140

// The part of a row from the `legs` table that the statistics need.
export type StatsLeg = {
  userId: string
  finish: boolean
  type: GameType
  typeAttributes: string[]
  visits: Visit[]
}

export type PlayerStats = {
  id: string
  // Number of x01 legs the player has played in the tournament.
  legs: number
  // Three-dart average over all legs, weighted by the number of darts.
  average: number
  // Darts thrown in each won leg of FAST_LEG_MAX_DARTS darts or fewer, fewest
  // first. Two legs of 21 and one of 24 give [21, 21, 24].
  fastLegs: number[]
  // Checkouts of HIGH_CHECKOUT_MIN or more, highest first.
  highCheckouts: number[]
  // Highest score in a single visit. Busted visits do not score.
  highestVisit: number
  // Number of visits that scored HIGH_VISIT_MIN or more.
  highVisits: number
  // Number of visits that scored HIGHER_VISIT_MIN or more.
  higherVisits: number
}

export const countDarts = (visits: Visit[]) =>
  visits.flat().filter((segment) => isSegment(segment)).length

// What each visit of a leg actually scored. A bust scores 0, even though the
// darts add up to something. Uses the leg score rules of the game itself, so
// bust and finish rules (for example double out) are not repeated here.
export const getVisitScores = (
  leg: Pick<StatsLeg, 'visits' | 'type' | 'typeAttributes'>
) => {
  let previous = 0
  return leg.visits.map((_, i) => {
    const total = getX01LegScore(leg.visits.slice(0, i + 1), leg)
    const scored = total - previous
    previous = total
    return scored
  })
}

// Statistics for every player in `playerIds`, from the legs of one tournament.
// The result keeps the order of `playerIds`. Only x01 legs are counted.
export const getPlayerStats = (
  playerIds: string[],
  legs: StatsLeg[]
): PlayerStats[] => {
  return playerIds.map((id) => {
    const playerLegs = legs.filter(
      (leg) => leg.userId == id && leg.type == 'x01'
    )

    let points = 0
    let darts = 0
    let highestVisit = 0
    let highVisits = 0
    let higherVisits = 0
    const fastLegs: number[] = []
    const highCheckouts: number[] = []

    for (const leg of playerLegs) {
      const legDarts = countDarts(leg.visits)
      points += getX01LegScore(leg.visits, leg)
      darts += legDarts

      // Unfinished legs have visits too, so this comes before the finish check.
      const visitScores = getVisitScores(leg)
      highestVisit = Math.max(highestVisit, ...visitScores)
      highVisits += visitScores.filter(
        (score) => score >= HIGH_VISIT_MIN
      ).length
      higherVisits += visitScores.filter(
        (score) => score >= HIGHER_VISIT_MIN
      ).length

      const lastVisit = leg.visits.at(-1)
      if (!leg.finish || !lastVisit) continue

      if (legDarts > 0 && legDarts <= FAST_LEG_MAX_DARTS) {
        fastLegs.push(legDarts)
      }

      // The last visit of a won leg is the checkout.
      const checkout = getX01VisitScore(lastVisit)
      if (checkout >= HIGH_CHECKOUT_MIN) highCheckouts.push(checkout)
    }

    return {
      id,
      legs: playerLegs.length,
      average: darts > 0 ? (points * 3) / darts : 0,
      fastLegs: fastLegs.toSorted((a, b) => a - b),
      highCheckouts: highCheckouts.toSorted((a, b) => b - a),
      highestVisit,
      highVisits,
      higherVisits,
    }
  })
}
