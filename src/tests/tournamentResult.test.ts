import { TournamentGame } from '@/functions/tournament'
import {
  countStages,
  getTournamentResult,
  ordinal,
  stageName,
  TournamentResult,
} from '@/functions/tournamentResult'
import { expect, test } from 'vitest'

let clock = 0
const game = (winner: string, loser: string): TournamentGame => ({
  result: [winner, loser],
  players: [winner, loser],
  createdAt: new Date(Date.UTC(2026, 0, 1, 12, clock++)).toISOString(),
})

const bracket = (players: string[], type = 'elimination') => ({
  players,
  type,
  legsPerSetArray: [1],
  setsPerMatchArray: [1],
})

const resultOf = (
  tournament: ReturnType<typeof bracket>,
  games: TournamentGame[],
  id: string
) => getTournamentResult(tournament, games, id)!

test('stage names', () => {
  expect(stageName(0)).toBe('Winner')
  expect(stageName(1)).toBe('Final')
  expect(stageName(2)).toBe('Semi-final')
  expect(stageName(3)).toBe('Quarter-final')
  expect(stageName(4)).toBe('Round of 16')
  expect(stageName(5)).toBe('Round of 32')
})

test('ordinals', () => {
  expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111].map(ordinal)).toEqual([
    '1st',
    '2nd',
    '3rd',
    '4th',
    '11th',
    '12th',
    '13th',
    '21st',
    '22nd',
    '101st',
    '111th',
  ])
})

test('bracket of four, played out', () => {
  // a-b and c-d in the first round.
  const t = bracket(['a', 'b', 'c', 'd'])
  const games = [game('a', 'b'), game('c', 'd'), game('a', 'c')]

  const a = resultOf(t, games, 'a')
  expect(a.text).toBe('Winner')
  expect(a.winner).toBe(true)
  expect(a.inProgress).toBe(false)
  expect(a.stageFromEnd).toBe(0)

  const c = resultOf(t, games, 'c')
  expect(c.text).toBe('Final')
  expect(c.winner).toBe(false)
  expect(c.inProgress).toBe(false)

  for (const id of ['b', 'd']) {
    const r = resultOf(t, games, id)
    expect(r.text).toBe('Semi-final')
    expect(r.inProgress).toBe(false)
  }
})

test('bracket of four, not played out', () => {
  const t = bracket(['a', 'b', 'c', 'd'])
  const games = [game('a', 'b')]

  // a is in the final but has not played it.
  const a = resultOf(t, games, 'a')
  expect(a.text).toBe('Final')
  expect(a.inProgress).toBe(true)
  expect(a.winner).toBe(false)
  // b is out. c and d have not played yet.
  expect(resultOf(t, games, 'b').inProgress).toBe(false)
  expect(resultOf(t, games, 'c').text).toBe('Semi-final')
  expect(resultOf(t, games, 'c').inProgress).toBe(true)
})

test('a bye takes the player to the next round', () => {
  // Three players: a-b play, c has a bye to the final.
  const t = bracket(['a', 'b', 'c'])
  const c = resultOf(t, [], 'c')
  expect(c.text).toBe('Final')
  expect(c.inProgress).toBe(true)
  expect(c.rounds).toBe(2)

  // The first round is a-b, so a beats b and meets c. c wins the title.
  const games = [game('a', 'b'), game('c', 'a')]
  expect(resultOf(t, games, 'c').text).toBe('Winner')
  expect(resultOf(t, games, 'a').text).toBe('Final')
  expect(resultOf(t, games, 'b').text).toBe('Semi-final')
})

test('a bigger bracket names the early rounds', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
  const t = bracket(ids)
  const games = [game('a', 'b')]
  expect(resultOf(t, games, 'b').text).toBe('Quarter-final')
  expect(resultOf(t, games, 'b').inProgress).toBe(false)
  expect(resultOf(t, games, 'a').text).toBe('Semi-final')
  expect(resultOf(t, games, 'a').inProgress).toBe(true)

  const sixteen = bracket(Array.from({ length: 16 }, (_, i) => `p${i}`))
  const lost = resultOf(sixteen, [game('p0', 'p1')], 'p1')
  expect(lost.text).toBe('Round of 16')
})

test('a player who is not in the tournament has no result', () => {
  expect(getTournamentResult(bracket(['a', 'b']), [], 'z')).toBeNull()
  expect(
    getTournamentResult(bracket(['a', 'b'], 'round-robin'), [], 'z')
  ).toBeNull()
})

test('round robin without groups', () => {
  const t = bracket(['a', 'b', 'c'], 'round-robin')
  const games = [game('a', 'b'), game('a', 'c'), game('b', 'c')]
  const a = resultOf(t, games, 'a')
  expect(a.text).toBe('1st')
  expect(a.winner).toBe(true)
  expect(a.inProgress).toBe(false)
  expect(a.stageFromEnd).toBeNull()
  expect(resultOf(t, games, 'b').text).toBe('2nd')
  expect(resultOf(t, games, 'c').text).toBe('3rd')
  expect(resultOf(t, games, 'c').winner).toBe(false)

  // Halfway: not decided yet, so nobody has won.
  const half = resultOf(t, [game('a', 'b')], 'a')
  expect(half.inProgress).toBe(true)
  expect(half.winner).toBe(false)
})

test('round robin with groups', () => {
  const t = bracket(['a', 'b', 'c', 'd', 'e', 'f'], 'round-robin:2')
  const games = [
    game('a', 'b'),
    game('a', 'c'),
    game('b', 'c'),
    game('d', 'e'),
    game('d', 'f'),
    game('e', 'f'),
  ]
  expect(resultOf(t, games, 'a').text).toBe('1st in Group A')
  expect(resultOf(t, games, 'c').text).toBe('3rd in Group A')
  expect(resultOf(t, games, 'e').text).toBe('2nd in Group B')
  // Groups are separate, so there is no overall winner.
  expect(resultOf(t, games, 'a').winner).toBe(false)
  expect(resultOf(t, games, 'a').inProgress).toBe(false)
})

const result = (
  stageFromEnd: number | null,
  rounds: number,
  winner = false
): TournamentResult => ({
  text: '',
  inProgress: false,
  winner,
  stageFromEnd,
  rounds,
})

test('stages are counted cumulatively', () => {
  const counts = countStages([
    result(0, 3, true), // won a bracket of eight
    result(1, 3), // lost the final of a bracket of eight
    result(2, 3), // semi-final of a bracket of eight
    result(3, 3), // quarter-final
    result(2, 2), // semi-final of a bracket of four: no quarter-final exists
    result(null, 0, true), // won a round robin
    result(null, 0), // round robin, not a win
  ])
  expect(counts).toEqual({
    tournaments: 7,
    winner: 2,
    final: 2,
    semiFinal: 4,
    quarterFinal: 4,
  })
})

test('no tournaments, no counts', () => {
  expect(countStages([])).toEqual({
    tournaments: 0,
    winner: 0,
    final: 0,
    semiFinal: 0,
    quarterFinal: 0,
  })
})
