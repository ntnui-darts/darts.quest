import {
  getEliminationState,
  getGroupedRoundRobinState,
  groupLabel,
  parseGroupCount,
  parseTournamentType,
  TournamentGame,
} from '@/functions/tournament'

// How far one player got in a tournament.
export type TournamentResult = {
  // "Winner", "Final", "Semi-final", "Quarter-final" and "Round of 16" in a
  // bracket. "1st", or "2nd in Group B" in a round robin.
  text: string
  // The player may still get further, because the tournament is not over for
  // them. An eliminated player has a result that will not change.
  inProgress: boolean
  // The tournament was won: the champion of a bracket, or the first place of a
  // round robin without groups.
  winner: boolean
  // Elimination only: how far from the title the player got. 0 is the winner, 1
  // the final, 2 the semi-final and so on. Null in a round robin.
  stageFromEnd: number | null
  // Elimination only: number of rounds of the bracket, the final included.
  rounds: number
}

export const stageName = (stageFromEnd: number) => {
  switch (stageFromEnd) {
    case 0:
      return 'Winner'
    case 1:
      return 'Final'
    case 2:
      return 'Semi-final'
    case 3:
      return 'Quarter-final'
    default:
      return `Round of ${2 ** stageFromEnd}`
  }
}

export const ordinal = (n: number) => {
  const lastTwo = n % 100
  if (lastTwo >= 11 && lastTwo <= 13) return `${n}th`
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`
}

// The result of `playerId` in a tournament, from all the games of it. Null if
// the player is not in the tournament.
export const getTournamentResult = (
  tournament: {
    players: string[]
    type: string
    legsPerSetArray: number[] | null
    setsPerMatchArray: number[] | null
  },
  games: TournamentGame[],
  playerId: string
): TournamentResult | null => {
  if (!tournament.players.includes(playerId)) return null

  if (parseTournamentType(tournament.type) == 'round-robin') {
    const groupCount = parseGroupCount(tournament.type)
    const { groups } = getGroupedRoundRobinState(
      tournament.players,
      groupCount,
      games,
      tournament.legsPerSetArray,
      tournament.setsPerMatchArray
    )
    const groupIndex = groups.findIndex((group) =>
      group.standings.some((row) => row.id == playerId)
    )
    if (groupIndex < 0) return null
    const group = groups[groupIndex]
    const position = group.standings.findIndex((row) => row.id == playerId) + 1
    return {
      text:
        groupCount > 1
          ? `${ordinal(position)} in ${groupLabel(groupIndex)}`
          : ordinal(position),
      inProgress: !group.finished,
      winner: groupCount == 1 && group.finished && position == 1,
      stageFromEnd: null,
      rounds: 0,
    }
  }

  const { grid } = getEliminationState(
    tournament.players,
    parseTournamentType(tournament.type),
    games,
    tournament.legsPerSetArray,
    tournament.setsPerMatchArray
  )
  // One column per round, and the champion in the last one. The player stays
  // in every column up to the round they lost, or the one they are in now.
  const rounds = grid.length - 1
  let column = -1
  grid.forEach((entries, i) => {
    if (entries.some((entry) => entry?.id == playerId)) column = i
  })
  if (column < 0) return null

  const stageFromEnd = rounds - column
  const entry = grid[column].find((e) => e?.id == playerId)
  return {
    text: stageName(stageFromEnd),
    inProgress: stageFromEnd > 0 && entry?.wonMatch !== false,
    winner: stageFromEnd == 0,
    stageFromEnd,
    rounds,
  }
}

export type StageCounts = {
  tournaments: number
  winner: number
  final: number
  semiFinal: number
  quarterFinal: number
}

// How many times the player won a tournament and got to each stage or further.
// Someone who won, or lost the final, has also been to the semi-final. A stage
// only counts in brackets that had it: a bracket of four has no quarter-final.
export const countStages = (results: TournamentResult[]): StageCounts => {
  const reached = (stage: number) =>
    results.filter(
      (r) =>
        r.stageFromEnd !== null && r.rounds >= stage && r.stageFromEnd <= stage
    ).length
  return {
    tournaments: results.length,
    winner: results.filter((r) => r.winner).length,
    final: reached(1),
    semiFinal: reached(2),
    quarterFinal: reached(3),
  }
}
