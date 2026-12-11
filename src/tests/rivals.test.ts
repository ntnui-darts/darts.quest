import {
  getRivalRecords,
  getRivals,
  RivalGame,
  RivalRecord,
} from '@/functions/rivals'
import { expect, test } from 'vitest'

const game = (winner: string, loser: string): RivalGame => ({
  result: [winner, loser],
  players: [loser, winner],
})
const times = (n: number, make: () => RivalGame) =>
  Array.from({ length: n }, make)

test('records per opponent, only two player games with a winner', () => {
  const games = [
    game('me', 'ann'),
    game('me', 'ann'),
    game('ann', 'me'),
    game('bob', 'me'),
    { result: ['me'], players: ['me', 'ann', 'bob'] },
    { result: [], players: ['me', 'ann'] },
    game('ann', 'bob'),
  ]
  const records = getRivalRecords(games, 'me')
  expect(records.find((r) => r.id == 'ann')).toEqual({
    id: 'ann',
    wins: 2,
    losses: 1,
    games: 3,
    winPercent: (2 / 3) * 100,
  })
  expect(records.find((r) => r.id == 'bob')!.losses).toBe(1)
  expect(records.length).toBe(2)
})

const record = (id: string, wins: number, losses: number): RivalRecord => ({
  id,
  wins,
  losses,
  games: wins + losses,
  winPercent: (wins / (wins + losses)) * 100,
})

test('toughest opponent and favourite victim', () => {
  const rivals = getRivals([
    record('hard', 1, 11),
    record('harder', 0, 4), // too few games
    record('even', 5, 5),
    record('easy', 8, 2),
    record('easier', 9, 1),
  ])
  expect(rivals.toughest?.id).toBe('hard')
  expect(rivals.favourite?.id).toBe('easier')
  expect(rivals.mostPlayed?.id).toBe('hard')
})

test('nobody is a toughest opponent without a losing record', () => {
  const rivals = getRivals([record('a', 6, 4), record('b', 5, 5)])
  expect(rivals.toughest).toBeUndefined()
  expect(rivals.favourite?.id).toBe('a')
  const losing = getRivals([record('a', 4, 6), record('b', 5, 5)])
  expect(losing.favourite).toBeUndefined()
  expect(losing.toughest?.id).toBe('a')
})

test('ties go to the opponent played most, then by id', () => {
  const rivals = getRivals([
    record('a', 1, 4),
    record('b', 2, 8),
    record('c', 1, 4),
  ])
  expect(rivals.toughest?.id).toBe('b')
  const same = getRivals([record('z', 1, 4), record('a', 1, 4)])
  expect(same.toughest?.id).toBe('a')
})

test('nothing without games', () => {
  expect(getRivals([])).toEqual({
    toughest: undefined,
    favourite: undefined,
    mostPlayed: undefined,
  })
  expect(
    getRivalRecords(
      times(0, () => game('a', 'b')),
      'a'
    )
  ).toEqual([])
})

test('only the games from a time frame', () => {
  const at = (iso: string, winner: string, loser: string): RivalGame => ({
    ...game(winner, loser),
    createdAt: iso,
  })
  const games = [
    at('2026-01-10T12:00:00Z', 'me', 'ann'),
    at('2026-11-10T12:00:00Z', 'ann', 'me'),
    // Without a time it cannot be placed, so it is left out of a time frame.
    game('me', 'ann'),
  ]
  expect(getRivalRecords(games, 'me')[0].games).toBe(3)
  const recent = getRivalRecords(games, 'me', new Date('2026-06-01T00:00:00Z'))
  expect([recent[0].wins, recent[0].losses]).toEqual([0, 1])
  expect(
    getRivalRecords(games, 'me', new Date('2026-12-01T00:00:00Z'))
  ).toEqual([])
})
