import {
  AwardLeg,
  countTournaments,
  formatAward,
  getAwards,
} from '@/functions/awards'
import { PlayerStats } from '@/functions/tournamentStats'
import { expect, test } from 'vitest'

const stats = (id: string, extra: Partial<PlayerStats> = {}): PlayerStats => ({
  id,
  legs: 12,
  average: 40,
  fastLegs: [],
  highCheckouts: [],
  highestVisit: 100,
  highVisits: 0,
  higherVisits: 0,
  ...extra,
})

const find = (awards: ReturnType<typeof getAwards>, key: string) =>
  awards.find((a) => a.key == key)

test('best value wins, a shared best value is shared', () => {
  const awards = getAwards(
    [
      stats('a', { average: 52.4, highestVisit: 180, highVisits: 4 }),
      stats('b', { average: 48, highestVisit: 180, highVisits: 9 }),
      stats('c', { average: 60, legs: 4, highestVisit: 140 }),
    ],
    new Map()
  )
  // c has too few legs for the average.
  expect(find(awards, 'average')?.winners).toEqual(['a'])
  expect(formatAward(find(awards, 'average')!)).toBe('52.4')
  expect(find(awards, 'visit')?.winners).toEqual(['a', 'b'])
  expect(find(awards, 'hundreds')?.winners).toEqual(['b'])
})

test('fewest darts wins the fastest leg, checkouts need to be high', () => {
  const awards = getAwards(
    [
      stats('a', { fastLegs: [21, 24], highCheckouts: [120, 100] }),
      stats('b', { fastLegs: [18], highCheckouts: [] }),
      stats('c', { highCheckouts: [141] }),
    ],
    new Map()
  )
  expect(find(awards, 'fastest')?.winners).toEqual(['b'])
  expect(find(awards, 'fastest')?.value).toBe(18)
  expect(find(awards, 'checkout')?.winners).toEqual(['c'])
  expect(formatAward(find(awards, 'fastest')!)).toBe('18 darts')
})

test('no award when nobody has anything', () => {
  const awards = getAwards(
    [stats('a', { highestVisit: 0, average: 0 })],
    new Map()
  )
  expect(awards.map((a) => a.key)).toEqual([])
  expect(getAwards([], new Map())).toEqual([])
})

test('tournaments are counted once per tournament', () => {
  const leg = (userId: string, tournamentId: string | null): AwardLeg => ({
    userId,
    finish: false,
    type: 'x01',
    typeAttributes: [],
    visits: [],
    tournamentId,
  })
  const counts = countTournaments([
    leg('a', 't1'),
    leg('a', 't1'),
    leg('a', 't2'),
    leg('b', 't1'),
    leg('b', null),
  ])
  expect(counts.get('a')).toBe(2)
  expect(counts.get('b')).toBe(1)
  const awards = getAwards([], counts)
  expect(find(awards, 'tournaments')?.winners).toEqual(['a'])
})
