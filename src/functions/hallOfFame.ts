// Season table ("Hall of fame"). Pure logic, like tournament.ts.
//
// Points go to the players of A-turnering and B-turnering, which are found by
// the name of the tournament. Winner 3, finalist 2, semi-finalist 1. The
// B-turnering gives half. Gruppespill and other tournaments give nothing.

import {
  getEliminationState,
  parseTournamentType,
  TournamentGame,
} from '@/functions/tournament'
import {
  parseStage,
  STAGE_PREFIX,
  TournamentStage,
} from '@/functions/tournamentName'

export const POINTS_WIN = 3
export const POINTS_FINAL = 2
export const POINTS_SEMI = 1

export const stageMultiplier = (stage: TournamentStage | undefined) =>
  stage == 'a' ? 1 : stage == 'b' ? 0.5 : 0

// ---------------------------------------------------------------------------
// Semesters
// ---------------------------------------------------------------------------

// A season ("semester") belongs to an academic year that starts in August.
//  - autumn: 1 Aug to 31 Dec of `year`
//  - spring: 1 Jan to 30 Jun of `year + 1`
//  - year:   1 Aug of `year` to 30 Jun of `year + 1`
//  - all:    everything
export type Period =
  | { part: 'autumn' | 'spring' | 'year'; year: number }
  | { part: 'all' }

// Start (included) and end (excluded) in local time.
export const periodRange = (period: Period): [Date, Date] => {
  if (period.part == 'all') {
    return [new Date(-8640000000000000), new Date(8640000000000000)]
  }
  const { year } = period
  if (period.part == 'autumn') {
    return [new Date(year, 7, 1), new Date(year + 1, 0, 1)]
  }
  if (period.part == 'spring') {
    return [new Date(year + 1, 0, 1), new Date(year + 1, 6, 1)]
  }
  return [new Date(year, 7, 1), new Date(year + 1, 6, 1)]
}

export const periodContains = (period: Period, date: Date) => {
  const [from, to] = periodRange(period)
  return date >= from && date < to
}

// The academic year a date is in, or undefined in July.
export const academicYear = (date: Date): number | undefined => {
  const month = date.getMonth()
  if (month == 6) return undefined
  return month >= 7 ? date.getFullYear() : date.getFullYear() - 1
}

export const periodLabel = (period: Period) => {
  if (period.part == 'all') return 'All time'
  const short = String((period.year + 1) % 100).padStart(2, '0')
  if (period.part == 'autumn') return `Autumn ${period.year}`
  if (period.part == 'spring') return `Spring ${period.year + 1}`
  return `${period.year}/${short}`
}

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------

export type Placements = {
  champion: string
  finalist: string | undefined
  semifinalists: string[]
}

export type TournamentLike = {
  id: string
  name: string | null
  type: string
  players: string[]
  createdAt: string
  legsPerSetArray: number[] | null
  setsPerMatchArray: number[] | null
}

// Only a finished elimination tournament has placements.
export const getPlacements = (
  tournament: TournamentLike,
  games: TournamentGame[]
): Placements | undefined => {
  const type = parseTournamentType(tournament.type)
  if (type == 'round-robin' || tournament.players.length < 2) return undefined

  const { grid } = getEliminationState(
    tournament.players,
    type,
    games,
    tournament.legsPerSetArray,
    tournament.setsPerMatchArray
  )
  const champion = grid.at(-1)?.at(0)
  if (!champion) return undefined

  const final = grid.at(-2) ?? []
  const semis = grid.length >= 3 ? (grid.at(-3) ?? []) : []
  return {
    champion: champion.id,
    finalist: final.find((p) => p && p.wonMatch === false)?.id,
    // The losers of the round before the final. With a bye in that round,
    // the player who got the bye is not a loser, so nobody is counted twice.
    semifinalists: semis.flatMap((p) =>
      p && p.wonMatch === false ? [p.id] : []
    ),
  }
}

export type HallRow = {
  id: string
  points: number
  wins: number
  // wins is winsA + winsB.
  winsA: number
  winsB: number
  finals: number
  semis: number
  tournaments: number
}

export type Champion = {
  tournamentId: string
  name: string
  date: string
  stage: TournamentStage
  championId: string
}

// Results from before the app was used for tournaments, written down in
// src/data/historicResults.ts. Players are written as names. Only A and B.
export type HistoricResult = {
  date: string // YYYY-MM-DD
  stage: 'a' | 'b'
  winner?: string
  finalists?: string[]
  semis?: string[]
}

// What the table is built from, for both kinds of tournaments.
type Result = {
  id: string
  stage: 'a' | 'b'
  date: Date
  champion: string | undefined
  finalists: string[]
  semis: string[]
  // Everyone who played. For a historic result: everyone who got a place.
  players: string[]
}

const dayKey = (date: Date) =>
  `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`

const parseDay = (value: string) => {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day, 12)
}

const databaseResults = (
  tournaments: TournamentLike[],
  gamesByTournament: Map<string, TournamentGame[]>
): Result[] =>
  tournaments.flatMap((tournament) => {
    const stage = parseStage(tournament.name)
    if (stage != 'a' && stage != 'b') return []
    const placements = getPlacements(
      tournament,
      gamesByTournament.get(tournament.id) ?? []
    )
    if (!placements) return []
    return [
      {
        id: tournament.id,
        stage,
        date: new Date(tournament.createdAt),
        champion: placements.champion,
        finalists: placements.finalist ? [placements.finalist] : [],
        semis: placements.semifinalists,
        players: tournament.players,
      },
    ]
  })

// `resolve` turns a name from the file into the id used in the table.
const historicResults = (
  history: HistoricResult[],
  resolve: (name: string) => string
): Result[] =>
  history.map((entry) => {
    const champion = entry.winner ? resolve(entry.winner) : undefined
    const finalists = (entry.finalists ?? []).map(resolve)
    const semis = (entry.semis ?? []).map(resolve)
    return {
      id: `history:${entry.date}:${entry.stage}`,
      stage: entry.stage,
      date: parseDay(entry.date),
      champion,
      finalists,
      semis,
      players: [...(champion ? [champion] : []), ...finalists, ...semis],
    }
  })

// A tournament that is in the database wins over the same day in the file, so
// nothing counts twice.
const allResults = (
  tournaments: TournamentLike[],
  gamesByTournament: Map<string, TournamentGame[]>,
  history: HistoricResult[],
  resolve: (name: string) => string
): Result[] => {
  const fromDatabase = databaseResults(tournaments, gamesByTournament)
  const taken = new Set(fromDatabase.map((r) => `${r.stage}:${dayKey(r.date)}`))
  const fromFile = historicResults(history, resolve).filter(
    (r) => !taken.has(`${r.stage}:${dayKey(r.date)}`)
  )
  return [...fromDatabase, ...fromFile]
}

const emptyRow = (id: string): HallRow => ({
  id,
  points: 0,
  wins: 0,
  winsA: 0,
  winsB: 0,
  finals: 0,
  semis: 0,
  tournaments: 0,
})

export const groupGamesByTournament = <
  T extends TournamentGame & { tournamentId: string | null },
>(
  games: T[]
) => {
  const map = new Map<string, T[]>()
  for (const game of games) {
    if (!game.tournamentId) continue
    const list = map.get(game.tournamentId) ?? []
    list.push(game)
    map.set(game.tournamentId, list)
  }
  return map
}

// The table for one period. `gamesByTournament` has the legs of every
// tournament. `history` is the list of older results, with `resolve` giving
// each name the id it should be counted under.
export const getHallOfFame = (
  tournaments: TournamentLike[],
  gamesByTournament: Map<string, TournamentGame[]>,
  period: Period,
  history: HistoricResult[] = [],
  resolve: (name: string) => string = (name) => name,
  // Only count A-turnering or only B-turnering. Both when left out.
  stage?: 'a' | 'b'
): HallRow[] => {
  const rows = new Map<string, HallRow>()
  const row = (id: string) => {
    const existing = rows.get(id)
    if (existing) return existing
    const created = emptyRow(id)
    rows.set(id, created)
    return created
  }

  for (const result of allResults(
    tournaments,
    gamesByTournament,
    history,
    resolve
  )) {
    if (!periodContains(period, result.date)) continue
    if (stage && result.stage != stage) continue
    const multiplier = stageMultiplier(result.stage)

    for (const id of new Set(result.players)) row(id).tournaments += 1

    if (result.champion) {
      const winner = row(result.champion)
      winner.wins += 1
      if (result.stage == 'a') winner.winsA += 1
      else winner.winsB += 1
      winner.points += POINTS_WIN * multiplier
    }
    for (const id of result.finalists) {
      const finalist = row(id)
      finalist.finals += 1
      finalist.points += POINTS_FINAL * multiplier
    }
    for (const id of result.semis) {
      const semi = row(id)
      semi.semis += 1
      semi.points += POINTS_SEMI * multiplier
    }
  }

  return [...rows.values()]
    .filter((r) => r.tournaments > 0)
    .toSorted(
      (a, b) =>
        b.points - a.points ||
        b.wins - a.wins ||
        b.finals - a.finals ||
        b.semis - a.semis ||
        a.tournaments - b.tournaments ||
        a.id.localeCompare(b.id)
    )
}

// Everyone who won an A-turnering or B-turnering, newest first.
export const getChampions = (
  tournaments: TournamentLike[],
  gamesByTournament: Map<string, TournamentGame[]>,
  history: HistoricResult[] = [],
  resolve: (name: string) => string = (name) => name
): Champion[] => {
  const nameOf = (result: Result) =>
    tournaments.find((t) => t.id == result.id)?.name ??
    `${STAGE_PREFIX[result.stage]} ${result.date.toLocaleDateString()}`
  return allResults(tournaments, gamesByTournament, history, resolve)
    .flatMap((result) =>
      result.champion
        ? [
            {
              tournamentId: result.id,
              name: nameOf(result),
              date: result.date.toISOString(),
              stage: result.stage,
              championId: result.champion,
            },
          ]
        : []
    )
    .toSorted((a, b) => b.date.localeCompare(a.date))
}

// Academic years that have at least one tournament, newest first.
export const availableYears = (
  tournaments: TournamentLike[],
  history: HistoricResult[] = []
): number[] => {
  const years = new Set<number>()
  const add = (date: Date) => {
    const year = academicYear(date)
    if (year !== undefined) years.add(year)
  }
  for (const tournament of tournaments) {
    if (stageMultiplier(parseStage(tournament.name)) == 0) continue
    add(new Date(tournament.createdAt))
  }
  for (const entry of history) add(parseDay(entry.date))
  return [...years].toSorted((a, b) => b - a)
}
