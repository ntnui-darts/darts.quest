// Turns a finished round robin into the seeding of a knockout bracket. Pure
// logic only, like tournament.ts.

import {
  bracketSize,
  firstRoundPairings,
  GroupedRoundRobinState,
  standardSeedOrder,
  StandingRow,
} from '@/functions/tournament'

export type SeededPlayer = {
  id: string
  // Index of the round robin group. Undefined for a player who was not in the
  // round robin, such as someone who shows up late.
  group: number | undefined
  // 0 for a group winner, 1 for second place, and so on.
  rank: number
  played: number
  winPercent: number
  legDiffPerMatch: number
  points: number
}

const seededFrom = (
  row: StandingRow,
  group: number,
  rank: number
): SeededPlayer => ({
  id: row.id,
  group,
  rank,
  played: row.played,
  winPercent: row.played ? row.won / row.played : 0,
  legDiffPerMatch: row.played
    ? (row.legsFor - row.legsAgainst) / row.played
    : 0,
  points: row.points,
})

// Everyone from the round robin, best first: all group winners, then all
// second places, and so on. Inside one rank the players are sorted by win
// percentage, then leg difference per match, and last by points. Percentages
// and averages are used because groups can have different sizes.
export const rankRoundRobin = (state: GroupedRoundRobinState): SeededPlayer[] =>
  state.groups
    .flatMap((group, g) =>
      group.standings.map((row, rank) => seededFrom(row, g, rank))
    )
    .toSorted(
      (x, y) =>
        x.rank - y.rank ||
        y.winPercent - x.winPercent ||
        y.legDiffPerMatch - x.legDiffPerMatch ||
        y.points - x.points ||
        (x.group ?? 0) - (y.group ?? 0)
    )

// Either the best N of every group, or the best N overall.
export type Qualification =
  | { mode: 'perGroup'; count: number }
  | { mode: 'overall'; count: number }

export const splitQualified = (
  ranked: SeededPlayer[],
  qualification: Qualification
) => {
  const count = Math.max(0, qualification.count)
  const goesThrough = (player: SeededPlayer, index: number) =>
    qualification.mode == 'perGroup' ? player.rank < count : index < count
  return {
    qualified: ranked.filter(goesThrough),
    rest: ranked.filter((player, i) => !goesThrough(player, i)),
  }
}

// Players who were not in the round robin. They are placed after everyone else.
export const lateEntry = (id: string): SeededPlayer => ({
  id,
  group: undefined,
  rank: Number.MAX_SAFE_INTEGER,
  played: 0,
  winPercent: 0,
  legDiffPerMatch: 0,
  points: 0,
})

const sameGroup = (a: SeededPlayer | undefined, b: SeededPlayer | undefined) =>
  !!a && !!b && a.group !== undefined && a.group === b.group

// Round 1 pairs as pairs of positions in the seed list (0 based).
const firstRoundPairs = (n: number): [number, number][] =>
  firstRoundPairings(
    Array.from({ length: n }, (_, i) => String(i)),
    'elimination-seeded'
  ).flatMap(([a, b]) => (a !== undefined && b !== undefined ? [[+a, +b]] : []))

export const countRematches = (seeds: SeededPlayer[]) =>
  firstRoundPairs(seeds.length).filter(([a, b]) =>
    sameGroup(seeds[a], seeds[b])
  ).length

// Swaps players so that two players from the same group do not meet in round
// 1, as long as that is possible with single swaps. The swap that fixes the
// most clashes wins, then the one that moves the weakest seeds. Players with a
// bye stay where they are, so the top seeds keep their advantage. The result
// is in seed order again.
export const avoidFirstRoundRematches = (
  seeds: SeededPlayer[]
): SeededPlayer[] => {
  const result = [...seeds]
  const n = result.length
  if (n < 4) return result

  // Seeds that have a bye are left alone.
  const size = bracketSize(n)
  const order = standardSeedOrder(size)
  const hasBye = new Set<number>()
  for (let slot = 0; slot < size; slot += 2) {
    const a = order[slot]
    const b = order[slot + 1]
    if (a > n) hasBye.add(b - 1)
    if (b > n) hasBye.add(a - 1)
  }

  let current = countRematches(result)
  while (current > 0) {
    let best: { i: number; j: number; count: number } | undefined
    for (let i = 0; i < n; i++) {
      if (hasBye.has(i)) continue
      for (let j = i + 1; j < n; j++) {
        if (hasBye.has(j)) continue
        ;[result[i], result[j]] = [result[j], result[i]]
        const count = countRematches(result)
        ;[result[i], result[j]] = [result[j], result[i]]
        if (
          count < current &&
          (!best ||
            count < best.count ||
            (count == best.count &&
              (i > best.i || (i == best.i && j - i < best.j - best.i))))
        ) {
          best = { i, j, count }
        }
      }
    }
    if (!best) break
    ;[result[best.i], result[best.j]] = [result[best.j], result[best.i]]
    current = best.count
  }
  return result
}

// The seed list for a new bracket: the chosen players from the round robin
// in order, with late players after them, then rematches taken out of round 1.
export const seedBracket = (
  players: SeededPlayer[],
  lateIds: string[] = []
): SeededPlayer[] => {
  const known = new Set(players.map((p) => p.id))
  const late = lateIds
    .filter((id, i) => !known.has(id) && lateIds.indexOf(id) == i)
    .map(lateEntry)
  return avoidFirstRoundRematches([...players, ...late])
}
