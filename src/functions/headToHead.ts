// Head to head record between two players. Pure logic, no Vue or Supabase.
// One game is one leg, so the record counts legs. Only games with exactly the
// two players count.

export type H2HGame = {
  id: string
  createdAt: string
  result: string[]
  players: string[]
  type: string
  tournamentId: string | null
}

export type TournamentMeeting = {
  tournamentId: string
  aWins: number
  bWins: number
  // Time of the first leg between them in this tournament.
  date: string
}

export type TypeRecord = { type: string; aWins: number; bWins: number }

export type HeadToHead = {
  games: H2HGame[] // the counted games, oldest first
  aWins: number
  bWins: number
  // Winner of each of the latest games, newest first.
  form: ('a' | 'b')[]
  // Who won the latest games in a row, and how many.
  streak: { winner: 'a' | 'b'; length: number } | undefined
  byType: TypeRecord[]
  tournaments: TournamentMeeting[] // newest first
}

export const FORM_LENGTH = 10

const time = (game: H2HGame) => new Date(game.createdAt).getTime()

// Games between exactly these two players that have a winner, oldest first.
export const gamesBetween = (
  games: H2HGame[],
  aId: string,
  bId: string
): H2HGame[] =>
  aId == bId
    ? []
    : games
        .filter(
          (game) =>
            game.players.length == 2 &&
            game.players.includes(aId) &&
            game.players.includes(bId) &&
            (game.result[0] == aId || game.result[0] == bId)
        )
        .toSorted((x, y) => time(x) - time(y))

export const getHeadToHead = (
  allGames: H2HGame[],
  aId: string,
  bId: string,
  type?: string,
  // Only games from this moment on. All games when left out.
  since?: Date
): HeadToHead => {
  const games = gamesBetween(allGames, aId, bId).filter(
    (game) =>
      (type === undefined || game.type == type) &&
      (since === undefined || new Date(game.createdAt) >= since)
  )
  const winnerOf = (game: H2HGame): 'a' | 'b' =>
    game.result[0] == aId ? 'a' : 'b'

  const form = games.toReversed().map(winnerOf)
  let streak: HeadToHead['streak']
  if (form.length) {
    const length = form.findIndex((w) => w != form[0])
    streak = { winner: form[0], length: length == -1 ? form.length : length }
  }

  const byType = new Map<string, TypeRecord>()
  const meetings = new Map<string, TournamentMeeting>()
  for (const game of games) {
    const winner = winnerOf(game)

    const record = byType.get(game.type) ?? {
      type: game.type,
      aWins: 0,
      bWins: 0,
    }
    if (winner == 'a') record.aWins += 1
    else record.bWins += 1
    byType.set(game.type, record)

    if (game.tournamentId) {
      const meeting = meetings.get(game.tournamentId) ?? {
        tournamentId: game.tournamentId,
        aWins: 0,
        bWins: 0,
        date: game.createdAt,
      }
      if (winner == 'a') meeting.aWins += 1
      else meeting.bWins += 1
      meetings.set(game.tournamentId, meeting)
    }
  }

  return {
    games,
    aWins: form.filter((w) => w == 'a').length,
    bWins: form.filter((w) => w == 'b').length,
    form: form.slice(0, FORM_LENGTH),
    streak,
    byType: [...byType.values()].toSorted(
      (x, y) => y.aWins + y.bWins - (x.aWins + x.bWins)
    ),
    tournaments: [...meetings.values()].toSorted(
      (x, y) => new Date(y.date).getTime() - new Date(x.date).getTime()
    ),
  }
}

// Game types that the two have played against each other.
export const typesBetween = (
  games: H2HGame[],
  aId: string,
  bId: string
): string[] => [...new Set(gamesBetween(games, aId, bId).map((g) => g.type))]

// The start of "the last N months", counted back from now.
export const monthsAgo = (months: number, now: Date = new Date()) => {
  const date = new Date(now)
  date.setMonth(date.getMonth() - months)
  return date
}
