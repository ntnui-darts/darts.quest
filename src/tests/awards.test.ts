import {
  AwardLeg,
  countTournaments,
  formatAward,
  getAwardsFromLegs,
  legsOfStages,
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

test('only 501 legs count for the numbers, all legs for tournaments', () => {
  const leg = (
    userId: string,
    tournamentId: string,
    startScore?: number
  ): AwardLeg => ({
    userId,
    finish: false,
    type: 'x01',
    typeAttributes: startScore ? [`startScore:${startScore}`] : [],
    visits: [],
    tournamentId,
  })
  const legs = [
    // Without a start score is 501.
    leg('a', 't1'),
    leg('a', 't1', 501),
    // Legs in 301 do not count for the numbers.
    leg('b', 't1', 301),
    leg('b', 't2', 301),
  ]
  const awards = getAwardsFromLegs(legs)
  const tournaments = awards.find((a) => a.key == 'tournaments')
  expect(tournaments?.winners).toEqual(['b'])
  expect(tournaments?.value).toBe(2)
  // b has no 501 legs, so b cannot have any of the others.
  for (const award of awards.filter((a) => a.key != 'tournaments')) {
    expect(award.winners.includes('b')).toBe(false)
  }
})

test('only the legs of A and B tournaments, or of one of them', () => {
  const leg = (tournamentId: string | null): AwardLeg => ({
    userId: 'a',
    finish: false,
    type: 'x01',
    typeAttributes: [],
    visits: [],
    tournamentId,
  })
  const stages: Record<string, string | undefined> = {
    ta: 'a',
    tb: 'b',
    tg: 'group',
    tn: undefined,
  }
  const legs = [leg('ta'), leg('tb'), leg('tg'), leg('tn'), leg(null), leg('?')]
  const stageOf = (id: string) => stages[id]
  expect(legsOfStages(legs, stageOf).map((l) => l.tournamentId)).toEqual([
    'ta',
    'tb',
  ])
  expect(legsOfStages(legs, stageOf, 'a').map((l) => l.tournamentId)).toEqual([
    'ta',
  ])
  expect(legsOfStages(legs, stageOf, 'b').map((l) => l.tournamentId)).toEqual([
    'tb',
  ])
})
