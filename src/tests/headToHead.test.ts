import {
  getHeadToHead,
  gamesBetween,
  monthsAgo,
  H2HGame,
  typesBetween,
} from '@/functions/headToHead'
import { expect, test } from 'vitest'

let n = 0
const game = (
  winner: string,
  loser: string,
  type = 'x01',
  tournamentId: string | null = null
): H2HGame => ({
  id: `g${n}`,
  createdAt: new Date(Date.UTC(2026, 0, 1, 12, 0, n++)).toISOString(),
  result: [winner, loser],
  players: [loser, winner],
  type,
  tournamentId,
})

test('only two player games with both players count', () => {
  const three: H2HGame = { ...game('a', 'b'), players: ['a', 'b', 'c'] }
  const other = game('a', 'c')
  const unfinished: H2HGame = { ...game('a', 'b'), result: [] }
  const loserFirst = game('c', 'a')
  const list = [game('a', 'b'), three, other, unfinished, loserFirst]
  expect(gamesBetween(list, 'a', 'b').length).toBe(1)
  expect(gamesBetween(list, 'a', 'a')).toEqual([])
})

test('record, form and streak', () => {
  const list = [
    game('a', 'b'),
    game('b', 'a'),
    game('b', 'a'),
    game('a', 'b'),
    game('a', 'b'),
    game('a', 'b'),
  ]
  const h = getHeadToHead(list, 'a', 'b')
  expect([h.aWins, h.bWins]).toEqual([4, 2])
  expect(h.form).toEqual(['a', 'a', 'a', 'b', 'b', 'a'])
  expect(h.streak).toEqual({ winner: 'a', length: 3 })
  // The other way round.
  const r = getHeadToHead(list, 'b', 'a')
  expect([r.aWins, r.bWins]).toEqual([2, 4])
  expect(r.streak).toEqual({ winner: 'b', length: 3 })
})

test('streak over all games, form capped at ten', () => {
  const list = Array.from({ length: 12 }, () => game('a', 'b'))
  const h = getHeadToHead(list, 'a', 'b')
  expect(h.form.length).toBe(10)
  expect(h.streak).toEqual({ winner: 'a', length: 12 })
})

test('no games', () => {
  const h = getHeadToHead([], 'a', 'b')
  expect(h.streak).toBeUndefined()
  expect([h.aWins, h.bWins, h.form.length, h.tournaments.length]).toEqual([
    0, 0, 0, 0,
  ])
})

test('per game type, with a type filter', () => {
  const list = [
    game('a', 'b', 'x01'),
    game('a', 'b', 'x01'),
    game('b', 'a', 'cricket'),
  ]
  const h = getHeadToHead(list, 'a', 'b')
  expect(h.byType).toEqual([
    { type: 'x01', aWins: 2, bWins: 0 },
    { type: 'cricket', aWins: 0, bWins: 1 },
  ])
  expect(typesBetween(list, 'a', 'b')).toEqual(['x01', 'cricket'])
  const only = getHeadToHead(list, 'a', 'b', 'cricket')
  expect([only.aWins, only.bWins]).toEqual([0, 1])
})

test('tournament meetings, newest first', () => {
  const list = [
    game('a', 'b', 'x01', 't1'),
    game('b', 'a', 'x01', 't1'),
    game('b', 'a', 'x01', 't1'),
    game('a', 'b', 'x01', null),
    game('a', 'b', 'x01', 't2'),
  ]
  const h = getHeadToHead(list, 'a', 'b')
  expect(h.tournaments.map((t) => [t.tournamentId, t.aWins, t.bWins])).toEqual([
    ['t2', 1, 0],
    ['t1', 1, 2],
  ])
})

test('only the games from a time frame', () => {
  const day = (iso: string, winner: string, loser: string): H2HGame => ({
    ...game(winner, loser),
    createdAt: new Date(iso).toISOString(),
  })
  const list = [
    day('2026-01-10T12:00:00Z', 'a', 'b'),
    day('2026-09-10T12:00:00Z', 'b', 'a'),
    day('2026-11-05T12:00:00Z', 'b', 'a'),
  ]
  const now = new Date('2026-12-10T12:00:00Z')
  const all = getHeadToHead(list, 'a', 'b')
  expect([all.aWins, all.bWins]).toEqual([1, 2])
  const half = getHeadToHead(list, 'a', 'b', undefined, monthsAgo(6, now))
  expect([half.aWins, half.bWins]).toEqual([0, 2])
  const year = getHeadToHead(list, 'a', 'b', undefined, monthsAgo(12, now))
  expect(year.games.length).toBe(3)
  const none = getHeadToHead(list, 'a', 'b', undefined, monthsAgo(1, now))
  expect(none.games).toEqual([])
  expect(none.streak).toBeUndefined()
})
