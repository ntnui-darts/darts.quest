import { TournamentGame } from '@/functions/tournament'
import { chooseEloGame, getMatchOutcome } from '@/functions/tournamentElo'
import { expect, test } from 'vitest'

let clock = 0
const at = () => new Date(Date.UTC(2026, 0, 1, 12, 0, clock++)).toISOString()
const game = (winner: string, loser: string): TournamentGame => ({
  result: [winner, loser],
  players: [winner, loser],
  createdAt: at(),
})

const settings = (
  players: string[],
  type: string,
  legs: number[],
  sets: number[] = [1, 1, 1]
) => ({
  players,
  type,
  legsPerSetArray: legs,
  setsPerMatchArray: sets,
})

// Four players, first to 2 legs in the first round and in the final.
const bracket = settings(['a', 'b', 'c', 'd'], 'elimination', [2, 2])

test('a leg of a match that goes on does not change Elo', () => {
  expect(getMatchOutcome(bracket, [], game('a', 'b'))).toEqual({
    kind: 'pending',
  })
  // 1-1 after two legs.
  expect(getMatchOutcome(bracket, [game('a', 'b')], game('b', 'a'))).toEqual({
    kind: 'pending',
  })
})

test('the last leg of a match decides it, 2-1 as well as 2-0', () => {
  expect(getMatchOutcome(bracket, [game('a', 'b')], game('a', 'b'))).toEqual({
    kind: 'decided',
    winnerId: 'a',
    loserId: 'b',
  })
  const previous = [game('a', 'b'), game('b', 'a')]
  expect(getMatchOutcome(bracket, previous, game('b', 'a'))).toEqual({
    kind: 'decided',
    winnerId: 'b',
    loserId: 'a',
  })
})

test('the other match of the round does not get in the way', () => {
  const previous = [game('a', 'b'), game('c', 'd')]
  expect(getMatchOutcome(bracket, previous, game('c', 'd'))).toEqual({
    kind: 'decided',
    winnerId: 'c',
    loserId: 'd',
  })
})

test('every round has its own number of legs', () => {
  // First round: one leg. The final: two legs.
  const t = settings(['a', 'b', 'c', 'd'], 'elimination', [1, 2])
  expect(getMatchOutcome(t, [], game('a', 'b')).kind).toBe('decided')
  const previous = [game('a', 'b'), game('c', 'd')]
  expect(getMatchOutcome(t, previous, game('a', 'c')).kind).toBe('pending')
  expect(
    getMatchOutcome(t, [...previous, game('a', 'c')], game('a', 'c'))
  ).toEqual({ kind: 'decided', winnerId: 'a', loserId: 'c' })
})

test('sets count too', () => {
  // Best of three sets, each set one leg.
  const t = settings(['a', 'b'], 'elimination', [1], [2])
  expect(getMatchOutcome(t, [], game('a', 'b')).kind).toBe('pending')
  expect(getMatchOutcome(t, [game('a', 'b')], game('b', 'a')).kind).toBe(
    'pending'
  )
  expect(
    getMatchOutcome(t, [game('a', 'b'), game('b', 'a')], game('a', 'b'))
  ).toEqual({ kind: 'decided', winnerId: 'a', loserId: 'b' })
})

test('round robin matches work the same way', () => {
  const t = settings(['a', 'b', 'c'], 'round-robin', [3])
  const legs = [game('a', 'b'), game('a', 'b')]
  expect(getMatchOutcome(t, [game('a', 'b')], game('a', 'b')).kind).toBe(
    'pending'
  )
  expect(getMatchOutcome(t, legs, game('a', 'b'))).toEqual({
    kind: 'decided',
    winnerId: 'a',
    loserId: 'b',
  })
  // The match of someone else is separate.
  expect(getMatchOutcome(t, legs, game('c', 'a')).kind).toBe('pending')

  const groups = settings(['a', 'b', 'c', 'd'], 'round-robin:2', [1])
  expect(getMatchOutcome(groups, [], game('a', 'b')).kind).toBe('decided')
})

test('a game that is not a match of the tournament counts as before', () => {
  // a and c are not paired in round 1 of the bracket.
  expect(getMatchOutcome(bracket, [], game('a', 'c'))).toEqual({
    kind: 'normal',
  })
  // Players who are not in a round robin.
  const rr = settings(['a', 'b'], 'round-robin', [1])
  expect(getMatchOutcome(rr, [], game('a', 'z'))).toEqual({ kind: 'normal' })
  // Three or more players, or no winner yet.
  const three: TournamentGame = {
    players: ['a', 'b', 'c'],
    result: ['a'],
    createdAt: at(),
  }
  expect(getMatchOutcome(bracket, [], three)).toEqual({ kind: 'normal' })
  const none: TournamentGame = {
    players: ['a', 'b'],
    result: [],
    createdAt: at(),
  }
  expect(getMatchOutcome(bracket, [], none)).toEqual({ kind: 'normal' })
})

test('a game after the match was decided changes nothing', () => {
  const previous = [game('a', 'b'), game('a', 'b')]
  expect(getMatchOutcome(bracket, previous, game('b', 'a'))).toEqual({
    kind: 'pending',
  })
})

const saved = (winner: string, loser: string) => ({
  ...game(winner, loser),
  id: `g${clock}`,
})

test('Elo is calculated from the match, with the match winner first', () => {
  const first = saved('a', 'b')
  const last = { id: 'last', players: ['b', 'a'], result: ['a', 'b'] }
  const chosen = chooseEloGame(last, undefined, bracket, [first])
  expect(chosen).toEqual({
    id: 'last',
    players: ['b', 'a'],
    result: ['a', 'b'],
  })

  // The other way: b wins the last leg of a 1-1 match.
  const one = saved('a', 'b')
  const lastLeg = { id: 'x', players: ['a', 'b'], result: ['b', 'a'] }
  const two = saved('b', 'a')
  expect(chooseEloGame(lastLeg, undefined, bracket, [one, two])).toEqual({
    id: 'x',
    players: ['a', 'b'],
    result: ['b', 'a'],
  })
})

test('no Elo for a leg in the middle of a match', () => {
  const leg = { id: 'new', players: ['a', 'b'], result: ['a', 'b'] }
  expect(chooseEloGame(leg, undefined, bracket, [])).toBeNull()
})

test('a game that is already saved does not count twice', () => {
  const first = saved('a', 'b')
  const last = saved('a', 'b')
  // `last` is in the list of saved games, and is the game itself.
  const chosen = chooseEloGame(last, last.createdAt, bracket, [first, last])
  expect(chosen).not.toBeNull()
  expect(chosen!.result).toEqual(['a', 'b'])
  // The first leg again, in the same list: nothing came before it.
  expect(
    chooseEloGame(first, first.createdAt, bracket, [first, last])
  ).toBeNull()
})

test('a new game is the last one, even if the clock of the phone is behind', () => {
  const first = saved('a', 'b')
  const future = Date.parse(first.createdAt) + 60 * 60 * 1000
  // now is before the saved game, but the new game still comes after it.
  const behind = Date.parse(first.createdAt) - 60 * 60 * 1000
  const leg = { id: 'new', players: ['a', 'b'], result: ['a', 'b'] }
  expect(chooseEloGame(leg, undefined, bracket, [first], behind)).not.toBeNull()
  expect(chooseEloGame(leg, undefined, bracket, [first], future)).not.toBeNull()
})

test('games without a tournament are left alone', () => {
  const solo = { id: 's', players: ['a', 'b', 'c'], result: ['a'] }
  expect(chooseEloGame(solo, undefined, bracket, [])).toBe(solo)
})
