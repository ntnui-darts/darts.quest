import { TournamentGame } from '@/functions/tournament'
import {
  academicYear,
  availableYears,
  getChampions,
  getHallOfFame,
  getPlacements,
  HistoricResult,
  periodContains,
  periodLabel,
  TournamentLike,
} from '@/functions/hallOfFame'
import { expect, test } from 'vitest'

let clock = 0
const win = (winner: string, loser: string): TournamentGame => ({
  result: [winner, loser],
  players: [winner, loser],
  createdAt: new Date(Date.UTC(2026, 0, 1, 12, 0, clock++)).toISOString(),
})

const tournament = (
  id: string,
  name: string,
  players: string[],
  createdAt: string,
  type = 'elimination'
): TournamentLike => ({
  id,
  name,
  type,
  players,
  createdAt,
  legsPerSetArray: [1, 1],
  setsPerMatchArray: [1, 1],
})

// a beats b, c beats d, a beats c.
const finished = [win('a', 'b'), win('c', 'd'), win('a', 'c')]

test('placements of a finished bracket of four', () => {
  const t = tournament('t', 'A-turnering', ['a', 'b', 'c', 'd'], '2026-11-23')
  expect(getPlacements(t, finished)).toEqual({
    champion: 'a',
    finalist: 'c',
    semifinalists: ['b', 'd'],
  })
})

test('no placements before the final is played, or for a round robin', () => {
  const t = tournament('t', 'A-turnering', ['a', 'b', 'c', 'd'], '2026-11-23')
  expect(getPlacements(t, finished.slice(0, 2))).toBeUndefined()
  const rr = tournament(
    'r',
    'Gruppespill',
    ['a', 'b', 'c'],
    '2026-11-23',
    'round-robin'
  )
  expect(getPlacements(rr, finished)).toBeUndefined()
})

test('a bracket of two has a champion and a finalist only', () => {
  const t = tournament('t', 'A-turnering', ['a', 'b'], '2026-11-23')
  expect(getPlacements(t, [win('b', 'a')])).toEqual({
    champion: 'b',
    finalist: 'a',
    semifinalists: [],
  })
})

test('a bracket of three: the player with a bye does not get semi points', () => {
  // legacy layout: players 0 and 1 play, player 2 has a bye.
  const t = tournament('t', 'A-turnering', ['a', 'b', 'c'], '2026-11-23')
  const games = [win('a', 'b'), win('a', 'c')]
  expect(getPlacements(t, games)).toEqual({
    champion: 'a',
    finalist: 'c',
    semifinalists: ['b'],
  })
})

test('points: 3 / 2 / 1, half for the B-turnering, none for Gruppespill', () => {
  const games = new Map<string, TournamentGame[]>([
    ['a', finished],
    ['b', finished],
    ['g', finished],
  ])
  const list = [
    tournament(
      'a',
      'A-turnering 23. november 2026',
      ['a', 'b', 'c', 'd'],
      '2026-11-23T12:00:00'
    ),
    tournament(
      'b',
      'B-turnering 23. november 2026',
      ['a', 'b', 'c', 'd'],
      '2026-11-24T12:00:00'
    ),
    tournament(
      'g',
      'Gruppespill 23. november 2026',
      ['a', 'b', 'c', 'd'],
      '2026-11-22T12:00:00'
    ),
  ]
  const table = getHallOfFame(list, games, { part: 'autumn', year: 2026 })
  expect(table.map((r) => [r.id, r.points])).toEqual([
    ['a', 4.5],
    ['c', 3],
    ['b', 1.5],
    ['d', 1.5],
  ])
  expect([
    table[0].wins,
    table[0].finals,
    table[0].semis,
    table[0].tournaments,
  ]).toEqual([2, 0, 0, 2])
})

test('periods: autumn, spring, whole year', () => {
  const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12)
  const autumn = { part: 'autumn', year: 2026 } as const
  const spring = { part: 'spring', year: 2026 } as const
  const year = { part: 'year', year: 2026 } as const

  expect(periodContains(autumn, day(2026, 8, 1))).toBe(true)
  expect(periodContains(autumn, day(2026, 12, 31))).toBe(true)
  expect(periodContains(autumn, day(2027, 1, 1))).toBe(false)
  expect(periodContains(autumn, day(2026, 7, 31))).toBe(false)

  expect(periodContains(spring, day(2027, 1, 1))).toBe(true)
  expect(periodContains(spring, day(2027, 6, 30))).toBe(true)
  expect(periodContains(spring, day(2027, 7, 1))).toBe(false)
  expect(periodContains(spring, day(2026, 12, 31))).toBe(false)

  expect(periodContains(year, day(2026, 8, 1))).toBe(true)
  expect(periodContains(year, day(2027, 6, 30))).toBe(true)
  expect(periodContains(year, day(2027, 7, 15))).toBe(false)
  expect(periodContains({ part: 'all' }, day(1999, 1, 1))).toBe(true)

  expect(academicYear(day(2027, 3, 1))).toBe(2026)
  expect(academicYear(day(2026, 9, 1))).toBe(2026)
  expect(academicYear(day(2026, 7, 10))).toBeUndefined()
  expect(periodLabel(autumn)).toBe('Autumn 2026')
  expect(periodLabel(spring)).toBe('Spring 2027')
  expect(periodLabel(year)).toBe('2026/27')
})

test('a tournament only counts in its own semester', () => {
  const games = new Map([['a', finished]])
  const list = [
    tournament('a', 'A-turnering', ['a', 'b', 'c', 'd'], '2027-02-10T12:00:00'),
  ]
  expect(getHallOfFame(list, games, { part: 'autumn', year: 2026 })).toEqual([])
  expect(
    getHallOfFame(list, games, { part: 'spring', year: 2026 }).length
  ).toBe(4)
  expect(getHallOfFame(list, games, { part: 'year', year: 2026 }).length).toBe(
    4
  )
})

test('champions, newest first, and the years with data', () => {
  const games = new Map([
    ['a', finished],
    ['b', [win('d', 'c'), win('b', 'a'), win('b', 'd')]],
  ])
  const list = [
    tournament('a', 'A-turnering', ['a', 'b', 'c', 'd'], '2026-09-10T12:00:00'),
    tournament('b', 'B-turnering', ['c', 'd', 'a', 'b'], '2027-03-10T12:00:00'),
    tournament('x', 'Casual', ['a', 'b'], '2024-03-10T12:00:00'),
  ]
  const champions = getChampions(list, games)
  expect(champions.map((c) => [c.tournamentId, c.championId, c.stage])).toEqual(
    [
      ['b', 'b', 'b'],
      ['a', 'a', 'a'],
    ]
  )
  expect(availableYears(list)).toEqual([2026])
})

const history: HistoricResult[] = [
  {
    date: '2026-11-23',
    stage: 'a',
    winner: 'Ann',
    finalists: ['Bob'],
    semis: ['Cy', 'Di'],
  },
  { date: '2026-11-24', stage: 'b', winner: 'Bob' },
  // No winner known, the others still get their points.
  { date: '2026-11-16', stage: 'a', finalists: ['Bob'], semis: ['Cy'] },
]

test('older results count with the same points', () => {
  const table = getHallOfFame([], new Map(), { part: 'autumn', year: 2026 }, [
    ...history,
  ])
  // Bob: 2 + 2 as finalist and 1.5 for winning a B. Ann: 3 for winning an A.
  expect(table.map((r) => [r.id, r.points]).slice(0, 2)).toEqual([
    ['Bob', 5.5],
    ['Ann', 3],
  ])
  const bob = table.find((r) => r.id == 'Bob')!
  expect([bob.wins, bob.finals, bob.tournaments]).toEqual([1, 2, 3])
  const cy = table.find((r) => r.id == 'Cy')!
  expect([cy.points, cy.semis]).toEqual([2, 2])
})

test('names are changed to ids before they are counted', () => {
  const table = getHallOfFame(
    [],
    new Map(),
    { part: 'all' },
    [...history],
    (name) => (name == 'Ann' ? 'u1' : name)
  )
  expect(table.some((r) => r.id == 'u1' && r.wins == 1)).toBe(true)
  expect(table.some((r) => r.id == 'Ann')).toBe(false)
})

test('a tournament in the database wins over the same day in the file', () => {
  const games = new Map([['a', finished]])
  const list = [
    tournament(
      'a',
      'A-turnering 23. november 2026',
      ['a', 'b', 'c', 'd'],
      '2026-11-23T18:30:00'
    ),
  ]
  const table = getHallOfFame(list, games, { part: 'autumn', year: 2026 }, [
    ...history,
  ])
  // The A on 23 November comes from the database, not from the file.
  expect(table.some((r) => r.id == 'Ann')).toBe(false)
  expect(table.find((r) => r.id == 'a')!.wins).toBe(1)
  // The other days of the file still count.
  expect(table.some((r) => r.id == 'Bob')).toBe(true)
  const champions = getChampions(list, games, [...history])
  expect(champions.map((c) => c.championId)).toEqual(['Bob', 'a'])
})

test('older results add years and winners', () => {
  expect(availableYears([], [...history])).toEqual([2026])
  expect(
    getChampions([], new Map(), [...history]).map((c) => c.championId)
  ).toEqual(['Bob', 'Ann'])
})

test('A and B can be counted separately', () => {
  const period = { part: 'all' } as const
  const both = getHallOfFame([], new Map(), period, history)
  const bob = both.find((r) => r.id == 'Bob')!
  expect([bob.wins, bob.winsA, bob.winsB, bob.points]).toEqual([1, 0, 1, 5.5])

  const onlyA = getHallOfFame([], new Map(), period, history, (n) => n, 'a')
  expect(onlyA.find((r) => r.id == 'Bob')!.points).toBe(4)
  expect(onlyA.find((r) => r.id == 'Ann')!.winsA).toBe(1)

  const onlyB = getHallOfFame([], new Map(), period, history, (n) => n, 'b')
  expect(onlyB.map((r) => [r.id, r.points, r.winsB])).toEqual([['Bob', 1.5, 1]])
})
