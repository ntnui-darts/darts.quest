import {
  getGroupedRoundRobinState,
  TournamentGame,
} from '@/functions/tournament'
import {
  avoidFirstRoundRematches,
  countRematches,
  lateEntry,
  rankRoundRobin,
  seedBracket,
  SeededPlayer,
  splitQualified,
} from '@/functions/tournamentBracket'
import {
  formatNorwegianDate,
  parseStage,
  suggestTournamentName,
  withStage,
} from '@/functions/tournamentName'
import { expect, test } from 'vitest'

let clock = 0
const win = (winner: string, loser: string): TournamentGame => ({
  result: [winner, loser],
  players: [winner, loser],
  createdAt: new Date(Date.UTC(2026, 0, 1, 12, 0, clock++)).toISOString(),
})

// Group A: a1 beats a2 beats a3 (a1 beats a3). Group B: b1 > b2 > b3 > b4,
// all matches first to one leg, so every match is decided by one game.
const groupA = ['a1', 'a2', 'a3']
const groupB = ['b1', 'b2', 'b3', 'b4']
const everyone = (ids: string[]) =>
  ids.flatMap((x, i) => ids.slice(i + 1).map((y) => win(x, y)))

const state = () =>
  getGroupedRoundRobinState(
    [...groupA, ...groupB],
    2,
    [...everyone(groupA), ...everyone(groupB)],
    [1],
    [1]
  )

test('groups: bigger group first, as stored', () => {
  // 7 players in 2 groups -> sizes [4, 3]. So the first block is the 4 group.
  const s = getGroupedRoundRobinState(
    [...groupB, ...groupA],
    2,
    [...everyone(groupA), ...everyone(groupB)],
    [1],
    [1]
  )
  expect(s.groups.map((g) => g.standings.length)).toEqual([4, 3])
  expect(s.finished).toBe(true)
})

test('winners first, then second places, then the rest', () => {
  const ranked = rankRoundRobin(state())
  // Sizes are [4, 3]: group 0 = a1 a2 a3 b1, group 1 = b2 b3 b4. Use ids only
  // to check the ranks instead.
  expect(ranked.map((p) => p.rank)).toEqual([0, 0, 1, 1, 2, 2, 3])
  expect(ranked.length).toBe(7)
})

const player = (
  id: string,
  group: number | undefined,
  rank: number,
  winPercent: number,
  legDiffPerMatch = 0,
  points = 0
): SeededPlayer => ({
  id,
  group,
  rank,
  played: 1,
  winPercent,
  legDiffPerMatch,
  points,
})

test('inside a rank: win percentage, then leg difference per match, then points', () => {
  const bigGroup = {
    id: 'big',
    played: 4,
    won: 4,
    lost: 0,
    legsFor: 8,
    legsAgainst: 0,
    points: 8,
  }
  const smallGroup = {
    id: 'small',
    played: 2,
    won: 2,
    lost: 0,
    legsFor: 4,
    legsAgainst: 2,
    points: 4,
  }
  const tied = { ...smallGroup, id: 'tied', legsAgainst: 2 }
  const fewer = { ...smallGroup, id: 'fewer', legsFor: 3, legsAgainst: 1 }
  const ranked = rankRoundRobin({
    finished: true,
    groups: [
      { rounds: [], finished: true, standings: [smallGroup] },
      { rounds: [], finished: true, standings: [bigGroup] },
      { rounds: [], finished: true, standings: [tied] },
      { rounds: [], finished: true, standings: [fewer] },
    ],
  })
  // 100% for all four. big: +2/match, small: +1, tied: +1, fewer: +1. Points
  // decide only the last tie, and then the group number.
  expect(ranked.map((p) => p.id)).toEqual(['big', 'small', 'tied', 'fewer'])
})

test('win percentage beats a big leg difference', () => {
  const lucky = {
    id: 'lucky',
    played: 2,
    won: 1,
    lost: 1,
    legsFor: 10,
    legsAgainst: 0,
    points: 2,
  }
  const steady = {
    id: 'steady',
    played: 2,
    won: 2,
    lost: 0,
    legsFor: 4,
    legsAgainst: 3,
    points: 4,
  }
  const ranked = rankRoundRobin({
    finished: true,
    groups: [
      { rounds: [], finished: true, standings: [lucky] },
      { rounds: [], finished: true, standings: [steady] },
    ],
  })
  expect(ranked.map((p) => p.id)).toEqual(['steady', 'lucky'])
})

test('top N per group, or top N overall', () => {
  const ranked = rankRoundRobin(state())
  const perGroup = splitQualified(ranked, { mode: 'perGroup', count: 2 })
  expect(perGroup.qualified.length).toBe(4)
  expect(perGroup.rest.length).toBe(3)
  expect(perGroup.qualified.every((p) => p.rank < 2)).toBe(true)

  const overall = splitQualified(ranked, { mode: 'overall', count: 3 })
  expect(overall.qualified.map((p) => p.id)).toEqual(
    ranked.slice(0, 3).map((p) => p.id)
  )
  expect(overall.rest.length).toBe(4)
  expect(
    splitQualified(ranked, { mode: 'overall', count: 0 }).qualified
  ).toEqual([])
})

test('same group players do not meet in round 1 when it can be avoided', () => {
  // Seeds 1 and 8 meet, 4 and 5, 2 and 7, 3 and 6. Put group 0 on 1 and 8.
  const seeds = [
    player('s1', 0, 0, 1),
    player('s2', 1, 0, 1),
    player('s3', 2, 0, 1),
    player('s4', 3, 0, 1),
    player('s5', 3, 1, 1),
    player('s6', 2, 1, 1),
    player('s7', 1, 1, 1),
    player('s8', 0, 1, 1),
  ]
  expect(countRematches(seeds)).toBe(4)
  const fixed = avoidFirstRoundRematches(seeds)
  expect(countRematches(fixed)).toBe(0)
  expect(fixed.map((p) => p.id).toSorted()).toEqual(
    seeds.map((p) => p.id).toSorted()
  )
  // The top seed stays where it is.
  expect(fixed[0].id).toBe('s1')
})

test('nothing moves when there is nothing to fix', () => {
  const seeds = [
    player('s1', 0, 0, 1),
    player('s2', 1, 0, 1),
    player('s3', 2, 0, 1),
    player('s4', 1, 1, 1),
  ]
  expect(avoidFirstRoundRematches(seeds)).toEqual(seeds)
})

test('players with a bye stay put, and a clash that cannot be solved stays', () => {
  // 6 players: seeds 1 and 2 have byes. Only one group, so every pair clashes.
  const one = Array.from({ length: 6 }, (_, i) => player(`p${i}`, 0, i, 1))
  expect(avoidFirstRoundRematches(one)).toEqual(one)

  // Two groups of three. Seeds 3-6 play in round 1: 3 vs 6 and 4 vs 5.
  const seeds = [
    player('s1', 0, 0, 1),
    player('s2', 1, 0, 1),
    player('s3', 0, 1, 1),
    player('s4', 1, 1, 1),
    player('s5', 1, 2, 1),
    player('s6', 0, 2, 1),
  ]
  expect(countRematches(seeds)).toBe(2)
  const fixed = avoidFirstRoundRematches(seeds)
  expect(countRematches(fixed)).toBe(0)
  expect(fixed[0].id).toBe('s1')
  expect(fixed[1].id).toBe('s2')
})

test('late players come after the group players and are never in a group', () => {
  const ranked = rankRoundRobin(state())
  const rest = splitQualified(ranked, { mode: 'perGroup', count: 1 }).rest
  const seeds = seedBracket(rest, ['late1', 'late2', rest[0].id, 'late1'])
  expect(seeds.length).toBe(rest.length + 2)
  expect(seeds.filter((s) => s.group === undefined).map((s) => s.id)).toEqual([
    'late1',
    'late2',
  ])
  // Without any rematch to fix, the late players keep the last two seeds.
  expect(seeds.slice(-2).map((s) => s.id)).toEqual(['late1', 'late2'])
  expect(lateEntry('x').group).toBeUndefined()
})

test('stage names', () => {
  expect(parseStage('Gruppespill 7. september 2026')).toBe('group')
  expect(parseStage('A-turnering 23. november 2026')).toBe('a')
  expect(parseStage('B-turnering 7.sep. 2026')).toBe('b')
  expect(parseStage('  b turnering')).toBe('b')
  expect(parseStage('Casual Tournament')).toBeUndefined()
  expect(parseStage('Beer turnering')).toBeUndefined()
  expect(parseStage(null)).toBeUndefined()
})

test('suggested names', () => {
  const date = new Date(2026, 8, 7)
  expect(formatNorwegianDate(date)).toBe('7. september 2026')
  expect(suggestTournamentName('b', date)).toBe('B-turnering 7. september 2026')
  expect(suggestTournamentName('group', new Date(2026, 10, 23))).toBe(
    'Gruppespill 23. november 2026'
  )
})

test('changing the stage of a tournament name', () => {
  const date = new Date(2026, 2, 5)
  expect(withStage('Treningsturnering', 'a', date)).toBe(
    'A-turnering Treningsturnering'
  )
  expect(withStage('A-turnering 23. november 2026', 'b', date)).toBe(
    'B-turnering 23. november 2026'
  )
  expect(withStage('B-turnering 7.sep. 2026', undefined, date)).toBe(
    '7.sep. 2026'
  )
  expect(withStage('Gruppespill', 'a', date)).toBe('A-turnering 5. mars 2026')
  expect(withStage('a turnering: finale', 'group', date)).toBe(
    'Gruppespill finale'
  )
  expect(withStage('A-turnering', undefined, date)).toBe('Tournament')
  expect(withStage(null, 'b', date)).toBe('B-turnering 5. mars 2026')
  expect(parseStage(withStage('Treningsturnering', 'b', date))).toBe('b')
  expect(
    parseStage(withStage('A-turnering x', undefined, date))
  ).toBeUndefined()
})
