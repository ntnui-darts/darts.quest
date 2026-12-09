import {
  computeMatch,
  getEliminationState,
  parseTournamentType,
  TournamentGame,
} from '@/functions/tournament'

// Elo in a tournament is decided by the result of a match, not by every leg. A
// match can be several legs, and a leg that is lost against a weaker player
// costs more than a leg won gives. Winning 3-1 could then end with less Elo.
// So nothing changes while a match is going on, and the match counts as one
// game when its last leg is played.

type TournamentSettings = {
  players: string[]
  type: string
  legsPerSetArray: number[] | null | undefined
  setsPerMatchArray: number[] | null | undefined
}

// What a game means for Elo.
//  - normal:  not part of a match in the tournament, use the game as it is.
//  - pending: a leg of a match that is not over, so no change.
//  - decided: the last leg of a match. The match winner is `winnerId`.
export type MatchOutcome =
  | { kind: 'normal' }
  | { kind: 'pending' }
  | { kind: 'decided'; winnerId: string; loserId: string }

// The winner of the match between a and b with these games. Undefined while it
// is not decided. Null when a and b are not a match in this tournament.
const matchWinner = (
  tournament: TournamentSettings,
  games: TournamentGame[],
  a: string,
  b: string
): string | undefined | null => {
  const type = parseTournamentType(tournament.type)
  if (type == 'round-robin') {
    if (!tournament.players.includes(a) || !tournament.players.includes(b)) {
      return null
    }
    return computeMatch(
      a,
      b,
      games,
      tournament.legsPerSetArray?.at(0) ?? 1,
      tournament.setsPerMatchArray?.at(0) ?? 1
    ).winnerId
  }

  const { grid } = getEliminationState(
    tournament.players,
    type,
    games,
    tournament.legsPerSetArray,
    tournament.setsPerMatchArray
  )
  // The match is where the two are paired, in the same column.
  for (const column of grid) {
    for (let i = 0; i < column.length; i += 2) {
      const first = column[i]
      const second = column[i + 1]
      if (!first || !second) continue
      const pair = [first.id, second.id]
      if (!pair.includes(a) || !pair.includes(b)) continue
      const winner = first.wonMatch ? first : second.wonMatch ? second : null
      return winner?.id
    }
  }
  return null
}

// `previous` are the games of the tournament played before `game`.
export const getMatchOutcome = (
  tournament: TournamentSettings,
  previous: TournamentGame[],
  game: TournamentGame
): MatchOutcome => {
  if (game.players.length != 2 || !game.result[0]) return { kind: 'normal' }
  const [a, b] = game.players

  const after = matchWinner(tournament, [...previous, game], a, b)
  if (after === null) return { kind: 'normal' }
  // The match was over already. The bracket ignores such a game.
  if (matchWinner(tournament, previous, a, b)) return { kind: 'pending' }
  if (after === undefined) return { kind: 'pending' }
  return {
    kind: 'decided',
    winnerId: after,
    loserId: after == a ? b : a,
  }
}

type EloGame = { id: string; players: string[]; result: string[] }

// The game to calculate Elo from, or null if Elo should not change. For a game
// that decides a match it is the game with the match winner as the winner,
// which is also the winner of the last leg. `tournamentGames` are the games of
// the tournament as saved, which may or may not include `game` itself. Games
// that came after `game` are left out, so that old games can be calculated
// again in order. `createdAt` is when `game` was played, if it was saved.
export const chooseEloGame = <G extends EloGame>(
  game: G,
  createdAt: string | undefined,
  tournament: TournamentSettings,
  tournamentGames: (TournamentGame & { id: string })[],
  now: number = Date.now()
): G | null => {
  if (game.players.length != 2 || !game.result[0]) return game

  const time = createdAt ? Date.parse(createdAt) : Infinity
  const previous = tournamentGames.filter(
    (g) => g.id != game.id && Date.parse(g.createdAt) < time
  )
  // A game that is not saved yet is the last one, whatever the clock says.
  const latest = Math.max(0, ...previous.map((g) => Date.parse(g.createdAt)))
  const playedAt = new Date(
    time == Infinity ? Math.max(now, latest + 1) : time
  ).toISOString()

  const outcome = getMatchOutcome(tournament, previous, {
    players: game.players,
    result: game.result,
    createdAt: playedAt,
  })
  switch (outcome.kind) {
    case 'normal':
      return game
    case 'pending':
      return null
    case 'decided':
      return { ...game, result: [outcome.winnerId, outcome.loserId] }
  }
}
