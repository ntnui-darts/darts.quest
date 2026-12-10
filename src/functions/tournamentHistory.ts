import { countDarts, StatsLeg } from '@/functions/tournamentStats'
import { getGamePoints, GameType } from '@/games/games'
import { getSegmentScore, getX01LegScore } from '@/games/x01'
import { isSegment, Multiplier } from '@/types/game'
import { getTypeAttributeOrDefault } from '@/types/typeAttributes'
import { subMonths } from 'date-fns'

// How one player has done in one tournament, from the x01 legs they played.
export type TournamentPerformance = {
  legs: number
  // Three-dart average over all legs, weighted by the number of darts.
  average: number
  // Three-dart average of the first 9 darts (three visits) of every leg.
  first9Average: number
  // Darts thrown at a score that could be finished on a double, in total.
  doubleDarts: number
  // Legs finished on a double. Each one is a hit among the darts above.
  doubleHits: number
  // Doubles hit out of the darts on a double, in percent. Null without darts
  // on a double.
  checkoutPercent: number | null
}

// A remaining score that can be finished with one dart: a double (2 to 40) or
// the bull (50).
export const isOnDouble = (remaining: number) =>
  remaining == 50 || (remaining >= 2 && remaining <= 40 && remaining % 2 == 0)

// The number of darts of a leg that were thrown with a score left that could
// be finished on a double, whether they hit or not. A dart that leaves another
// double, such as the first of two darts on 40, counts as well as the next one.
// Only legs played with double out count, since a double means nothing when
// any dart may finish. After a bust the rest of the visit is not played, and
// the score goes back to what it was before the visit.
export const countDoubleDarts = (
  leg: Pick<StatsLeg, 'visits' | 'type' | 'typeAttributes'>
) => {
  if (getTypeAttributeOrDefault(leg, 'finish') != 2) return 0
  let remaining = getGamePoints(leg)
  let count = 0
  for (const visit of leg.visits) {
    let left = remaining
    let bust = false
    for (const segment of visit) {
      if (!isSegment(segment)) continue
      if (isOnDouble(left)) count++
      left -= getSegmentScore(segment)
      const finished = left == 0 && segment.multiplier == Multiplier.Double
      if (finished) break
      if (left < 2) {
        bust = true
        break
      }
    }
    if (!bust) remaining = left
  }
  return count
}

export const getTournamentPerformance = (
  legs: StatsLeg[]
): TournamentPerformance => {
  const x01Legs = legs.filter((leg) => leg.type == 'x01')

  let points = 0
  let darts = 0
  let first9Points = 0
  let first9Darts = 0
  let doubleDarts = 0
  let doubleHits = 0

  for (const leg of x01Legs) {
    points += getX01LegScore(leg.visits, leg)
    darts += countDarts(leg.visits)

    const first9 = leg.visits.slice(0, 3)
    first9Points += getX01LegScore(first9, leg)
    first9Darts += countDarts(first9)

    const onDouble = countDoubleDarts(leg)
    doubleDarts += onDouble
    // The leg was won with a dart on a double, as it is played with double out.
    if (leg.finish && onDouble > 0) doubleHits++
  }

  return {
    legs: x01Legs.length,
    average: darts > 0 ? (points * 3) / darts : 0,
    first9Average: first9Darts > 0 ? (first9Points * 3) / first9Darts : 0,
    doubleDarts,
    doubleHits,
    checkoutPercent: doubleDarts > 0 ? (doubleHits / doubleDarts) * 100 : null,
  }
}

export type HistoryLeg = StatsLeg & { gameId: string }

export type TournamentHistoryEntry = TournamentPerformance & {
  tournamentId: string
  name: string
  date: Date
}

// One entry for every x01 tournament in which the player played at least one
// leg, oldest first. `legs` must be the legs of that player, and `games` the
// games they played, which tell what tournament a leg belongs to.
export const getTournamentHistory = (
  legs: HistoryLeg[],
  games: { id: string; tournamentId?: string | null }[],
  tournaments: {
    id: string
    name: string | null
    createdAt: string
    gameType: GameType
  }[]
): TournamentHistoryEntry[] => {
  const tournamentOfGame = new Map(
    games.flatMap((game) =>
      game.tournamentId ? [[game.id, game.tournamentId] as const] : []
    )
  )

  const entries: TournamentHistoryEntry[] = []
  for (const tournament of tournaments) {
    if (tournament.gameType != 'x01') continue
    const tournamentLegs = legs.filter(
      (leg) => tournamentOfGame.get(leg.gameId) == tournament.id
    )
    const performance = getTournamentPerformance(tournamentLegs)
    if (performance.legs == 0) continue
    entries.push({
      ...performance,
      tournamentId: tournament.id,
      name: tournament.name || 'Tournament',
      date: new Date(tournament.createdAt),
    })
  }
  return entries.toSorted((a, b) => a.date.getTime() - b.date.getTime())
}
// The entries from the last `months` months, or all of them for null.
export const getEntriesSince = (
  history: TournamentHistoryEntry[],
  months: number | null,
  now: Date = new Date()
) => {
  if (months == null) return history
  const since = subMonths(now, months).getTime()
  return history.filter((entry) => entry.date.getTime() >= since)
}

export type TrendLine = {
  start: { x: Date; y: number }
  end: { x: Date; y: number }
  // How much the value changes in a month (30 days) along the line.
  perMonth: number
}

export const MIN_TREND_POINTS = 3
const DAY = 24 * 60 * 60 * 1000

// The straight line that fits the points best (least squares), with time on
// the x axis. Null when there are too few points for a trend to mean anything,
// or when all of them are at the same time.
export const getTrendLine = (
  points: { x: Date; y: number }[]
): TrendLine | null => {
  if (points.length < MIN_TREND_POINTS) return null
  const n = points.length
  // Days since the first point keep the numbers small.
  const x0 = Math.min(...points.map((p) => p.x.getTime()))
  const xs = points.map((p) => (p.x.getTime() - x0) / DAY)
  const ys = points.map((p) => p.y)
  const meanX = xs.reduce((a, b) => a + b, 0) / n
  const meanY = ys.reduce((a, b) => a + b, 0) / n
  const sxx = xs.reduce((sum, x) => sum + (x - meanX) ** 2, 0)
  if (sxx == 0) return null
  const sxy = xs.reduce((sum, x, i) => sum + (x - meanX) * (ys[i] - meanY), 0)
  const slope = sxy / sxx
  const at = (day: number) => meanY + slope * (day - meanX)
  const first = Math.min(...xs)
  const last = Math.max(...xs)
  return {
    start: { x: new Date(x0 + first * DAY), y: at(first) },
    end: { x: new Date(x0 + last * DAY), y: at(last) },
    perMonth: slope * 30,
  }
}
