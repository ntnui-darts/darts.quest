// Who a player has beaten most, and lost to most. Pure logic. One game is one
// leg, and only games with exactly two players count, like head to head.

export type RivalGame = {
  result: string[]
  players: string[]
  createdAt?: string
}

export type RivalRecord = {
  id: string
  wins: number
  losses: number
  games: number
  winPercent: number
}

// Fewer legs than this say little about a rivalry.
export const MIN_RIVAL_GAMES = 5

export const getRivalRecords = (
  games: RivalGame[],
  userId: string,
  // Only games from this moment on. All games when left out.
  since?: Date
): RivalRecord[] => {
  const records = new Map<string, RivalRecord>()
  for (const game of games) {
    if (game.players.length != 2 || !game.players.includes(userId)) continue
    if (since && (!game.createdAt || new Date(game.createdAt) < since)) continue
    const opponent = game.players.find((id) => id != userId)
    const winner = game.result[0]
    if (!opponent || (winner != userId && winner != opponent)) continue

    const record = records.get(opponent) ?? {
      id: opponent,
      wins: 0,
      losses: 0,
      games: 0,
      winPercent: 0,
    }
    if (winner == userId) record.wins += 1
    else record.losses += 1
    record.games += 1
    record.winPercent = (record.wins / record.games) * 100
    records.set(opponent, record)
  }
  return [...records.values()]
}

export type Rivals = {
  // The opponent the player has the worst record against, with a losing record.
  toughest: RivalRecord | undefined
  // The opponent the player has the best record against, with a winning record.
  favourite: RivalRecord | undefined
  mostPlayed: RivalRecord | undefined
}

export const getRivals = (
  records: RivalRecord[],
  minGames: number = MIN_RIVAL_GAMES
): Rivals => {
  const enough = records.filter((r) => r.games >= minGames)
  const byId = (a: RivalRecord, b: RivalRecord) => a.id.localeCompare(b.id)

  const toughest = enough
    .filter((r) => r.losses > r.wins)
    .toSorted(
      (a, b) => a.winPercent - b.winPercent || b.games - a.games || byId(a, b)
    )
    .at(0)
  const favourite = enough
    .filter((r) => r.wins > r.losses)
    .toSorted(
      (a, b) => b.winPercent - a.winPercent || b.games - a.games || byId(a, b)
    )
    .at(0)
  const mostPlayed = records
    .toSorted((a, b) => b.games - a.games || byId(a, b))
    .at(0)

  return { toughest, favourite, mostPlayed }
}
