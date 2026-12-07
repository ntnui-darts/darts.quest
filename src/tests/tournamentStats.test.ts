import {
  getPlayerStats,
  HIGH_CHECKOUT_MIN,
  HIGH_VISIT_MIN,
  FAST_LEG_MAX_DARTS,
  HIGHER_VISIT_MIN,
  StatsLeg,
} from '@/functions/tournamentStats'
import { GameType } from '@/games/games'
import { Multiplier, Segment, Visit } from '@/types/game'
import { expect, test, vi } from 'vitest'

// The scoring code comes from the game, which imports the stores. The auth
// store signs up for Supabase auth events as soon as it is imported, and the
// handler needs Pinia, which does not exist in a plain test. Nothing here
// needs real authentication, so the store is replaced.
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({}) }))

const S = Multiplier.Single
const D = Multiplier.Double
const T = Multiplier.Triple

const dart = (multiplier: Multiplier, sector: number): Segment => ({
  multiplier,
  sector,
})

// A visit with up to three darts. Darts that were not thrown are null.
const visit = (...darts: Segment[]): Visit => [
  darts[0] ?? null,
  darts[1] ?? null,
  darts[2] ?? null,
]

const leg = (
  userId: string,
  visits: Visit[],
  finish: boolean,
  typeAttributes: string[] = [],
  type: GameType = 'x01'
): StatsLeg => ({ userId, finish, type, typeAttributes, visits })

const t20x3 = visit(dart(T, 20), dart(T, 20), dart(T, 20)) // 180
const sixty = visit(dart(S, 20), dart(S, 20), dart(S, 20)) // 60

// 501 in 9 darts, checkout 141.
const nineDarter = [t20x3, t20x3, visit(dart(T, 20), dart(T, 19), dart(D, 12))]
const START_301 = ['startScore:301']

// 301 finished with a checkout of exactly 100, in 7 darts.
const checkout100 = [
  t20x3,
  visit(dart(S, 20), dart(S, 1)),
  visit(dart(T, 20), dart(D, 20)),
]
// 301 finished with a checkout of 99, in 8 darts.
const checkout99 = [
  t20x3,
  visit(dart(S, 20), dart(S, 2)),
  visit(dart(T, 20), dart(S, 19), dart(D, 10)),
]
// 301 finished with a checkout of 120, in 7 darts.
const checkout120 = [
  t20x3,
  visit(dart(S, 1)),
  visit(dart(T, 20), dart(S, 20), dart(D, 20)),
]

const round2 = (n: number) => Math.round(n * 100) / 100

test('thresholds', () => {
  expect(FAST_LEG_MAX_DARTS).toBe(24)
  expect(HIGH_CHECKOUT_MIN).toBe(100)
  expect(HIGH_VISIT_MIN).toBe(100)
})

test('average, short leg and checkout for a won and a lost leg', () => {
  const legs = [
    leg('a', nineDarter, true),
    leg('b', [sixty, sixty], false),
    leg('a', [sixty, sixty], false),
  ]
  const [a, b] = getPlayerStats(['a', 'b'], legs)

  // a: 501 + 120 points in 9 + 6 darts.
  expect(a.id).toBe('a')
  expect(a.legs).toBe(2)
  expect(round2(a.average)).toBe(124.2)
  expect(a.fastLegs).toEqual([9])
  expect(a.highCheckouts).toEqual([141])
  expect(a.highestVisit).toBe(180)
  expect(a.highVisits).toBe(3) // 180, 180 and the checkout of 141
  expect(a.higherVisits).toBe(3)

  // b: 120 points in 6 darts, never finished.
  expect(b.legs).toBe(1)
  expect(b.average).toBe(60)
  expect(b.fastLegs).toEqual([])
  expect(b.highCheckouts).toEqual([])
  expect(b.highestVisit).toBe(60)
  expect(b.highVisits).toBe(0)
  expect(b.higherVisits).toBe(0)
})

test('a leg is short at 24 darts but not at 26', () => {
  // 7 visits of 60, then 81 in three darts.
  const darts24 = [
    ...Array.from({ length: 7 }, () => sixty),
    visit(dart(T, 17), dart(S, 10), dart(D, 10)),
  ]
  // 8 visits of 60, then 21 in two darts.
  const darts26 = [
    ...Array.from({ length: 8 }, () => sixty),
    visit(dart(S, 1), dart(D, 10)),
  ]

  const [c24] = getPlayerStats(['c'], [leg('c', darts24, true)])
  expect(c24.fastLegs).toEqual([24])
  expect(round2(c24.average)).toBe(62.63) // 501 * 3 / 24

  const [c26] = getPlayerStats(['c'], [leg('c', darts26, true)])
  expect(c26.fastLegs).toEqual([])
  expect(c26.highCheckouts).toEqual([])
})

test('a checkout counts from 100, not from 99', () => {
  const stats = getPlayerStats(
    ['a'],
    [
      leg('a', checkout100, true, START_301),
      leg('a', checkout99, true, START_301),
    ]
  )
  expect(stats[0].highCheckouts).toEqual([100])
  expect(stats[0].fastLegs).toEqual([7, 8])
})

test('checkouts are sorted from high to low', () => {
  const stats = getPlayerStats(
    ['a'],
    [
      leg('a', checkout100, true, START_301),
      leg('a', nineDarter, true),
      leg('a', checkout120, true, START_301),
    ]
  )
  expect(stats[0].highCheckouts).toEqual([141, 120, 100])
  expect(stats[0].legs).toBe(3)
})

test('an unfinished leg is neither short nor a checkout', () => {
  // Same darts as a checkout, but the leg was not finished.
  const [a] = getPlayerStats(['a'], [leg('a', checkout100, false, START_301)])
  expect(a.fastLegs).toEqual([])
  expect(a.highCheckouts).toEqual([])
  // The darts still count towards the average: 301 points in 7 darts.
  expect(round2(a.average)).toBe(129)
})

test('a bust does not score, but the darts are counted', () => {
  // 180 + 180, then three more triple 20 which is a bust from 141.
  const [a] = getPlayerStats(['a'], [leg('a', [t20x3, t20x3, t20x3], false)])
  expect(a.average).toBe(120) // 360 points in 9 darts
})

test('the average is weighted by darts, not a mean of leg averages', () => {
  // Leg 1: 180 in 3 darts (average 180). Leg 2: 240 in 12 darts (average 60).
  const [a] = getPlayerStats(
    ['a'],
    [leg('a', [t20x3], false), leg('a', [sixty, sixty, sixty, sixty], false)]
  )
  expect(a.average).toBe(84) // 420 * 3 / 15, not (180 + 60) / 2
})

test('only x01 legs of the given players are counted', () => {
  const legs = [
    leg('a', nineDarter, true),
    leg('a', [], true, [], 'rtc'),
    leg('a', nineDarter, true, [], 'cricket'),
    leg('stranger', nineDarter, true),
  ]
  const stats = getPlayerStats(['a', 'nobody'], legs)

  // The order of the players is kept.
  expect(stats.map((s) => s.id)).toEqual(['a', 'nobody'])
  expect(stats[0].legs).toBe(1)

  // A player without legs gets zeros.
  expect(stats[1]).toEqual({
    id: 'nobody',
    legs: 0,
    average: 0,
    fastLegs: [],
    highCheckouts: [],
    highestVisit: 0,
    highVisits: 0,
    higherVisits: 0,
  })
})

test('an empty leg does not break anything', () => {
  const [a] = getPlayerStats(['a'], [leg('a', [], true)])
  expect(a.legs).toBe(1)
  expect(a.average).toBe(0)
  expect(a.fastLegs).toEqual([])
  expect(a.highCheckouts).toEqual([])
})

test('highest visit and the number of visits of 100 or more', () => {
  // 180, 100, 60 and 99. Nothing is finished.
  const visits = [
    t20x3,
    visit(dart(T, 20), dart(S, 20), dart(D, 10)),
    sixty,
    visit(dart(T, 20), dart(S, 19), dart(S, 20)),
  ]
  const [a] = getPlayerStats(['a'], [leg('a', visits, false)])
  expect(a.highestVisit).toBe(180)
  expect(a.highVisits).toBe(2) // 180 and exactly 100, but not 99
  expect(a.higherVisits).toBe(1) // only the 180
})

test('a busted visit is not a high visit', () => {
  // 180 + 180 leaves 141, so three more treble 20 is a bust.
  const [a] = getPlayerStats(['a'], [leg('a', [t20x3, t20x3, t20x3], false)])
  expect(a.highestVisit).toBe(180)
  expect(a.highVisits).toBe(2)
  expect(a.higherVisits).toBe(2)

  // In 301, four visits of 60 leave 61. Three treble 20 is a bust, and the
  // best visit is still 60 and not 180.
  const [b] = getPlayerStats(
    ['b'],
    [leg('b', [sixty, sixty, sixty, sixty, t20x3], false, START_301)]
  )
  expect(b.highestVisit).toBe(60)
  expect(b.highVisits).toBe(0)
  expect(b.higherVisits).toBe(0)
})

test('the checkout visit counts as a high visit', () => {
  const [a] = getPlayerStats(['a'], [leg('a', checkout120, true, START_301)])
  expect(a.highestVisit).toBe(180)
  expect(a.highVisits).toBe(2) // 180 and the checkout of 120
  expect(a.higherVisits).toBe(1) // 180, but not the checkout of 120
})

test('highest visit is taken over all legs', () => {
  const legs = [
    leg('a', [sixty], false),
    leg('a', [visit(dart(T, 20), dart(T, 19), dart(S, 20))], false), // 137
  ]
  const [a] = getPlayerStats(['a'], legs)
  expect(a.highestVisit).toBe(137)
  expect(a.highVisits).toBe(1)
  expect(a.higherVisits).toBe(0)
})

test('fast legs are listed with the darts used, fewest first', () => {
  const darts24 = [
    ...Array.from({ length: 7 }, () => sixty),
    visit(dart(T, 17), dart(S, 10), dart(D, 10)),
  ]
  // Entered in a mixed order on purpose: 24, 9, 7 and 8 darts.
  const legs = [
    leg('a', darts24, true),
    leg('a', nineDarter, true),
    leg('a', checkout120, true, START_301),
    leg('a', checkout99, true, START_301),
    // Not won, so not a fast leg however few darts it took.
    leg('a', checkout100, false, START_301),
  ]
  const [a] = getPlayerStats(['a'], legs)
  expect(a.fastLegs).toEqual([7, 8, 9, 24])
})

test('the same number of darts can appear more than once', () => {
  const legs = [
    leg('a', checkout100, true, START_301),
    leg('a', checkout120, true, START_301),
  ]
  const [a] = getPlayerStats(['a'], legs)
  expect(a.fastLegs).toEqual([7, 7])
})

test('visits of 100 and 140 are counted at the right limits', () => {
  expect(HIGHER_VISIT_MIN).toBe(140)
  // 180 and 140 in one leg, 139 and 99 in another, and exactly 100 in a third.
  // All are unfinished and stay below 501 points.
  const legs = [
    leg('a', [t20x3, visit(dart(T, 20), dart(T, 20), dart(S, 20))], false),
    leg(
      'a',
      [
        visit(dart(T, 19), dart(T, 19), dart(S, 25)),
        visit(dart(T, 20), dart(S, 19), dart(S, 20)),
      ],
      false
    ),
    leg('a', [visit(dart(T, 20), dart(S, 20), dart(D, 10))], false),
  ]
  const [a] = getPlayerStats(['a'], legs)
  expect(a.highestVisit).toBe(180)
  // 180, 140, 139 and 100 are 100 or more, 99 is not.
  expect(a.highVisits).toBe(4)
  // Only 180 and 140 are 140 or more, 139 is not.
  expect(a.higherVisits).toBe(2)
})
