import {
  countDoubleDarts,
  getEntriesSince,
  getTournamentHistory,
  getTrendLine,
  TournamentHistoryEntry,
  getTournamentPerformance,
  HistoryLeg,
  isOnDouble,
} from '@/functions/tournamentHistory'
import { StatsLeg } from '@/functions/tournamentStats'
import { Multiplier, Segment, Visit } from '@/types/game'
import { expect, test, vi } from 'vitest'

// The scoring code imports the stores, and the auth store needs Pinia as soon
// as it is imported. See tournamentStats.test.ts.
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({}) }))

const S = Multiplier.Single
const D = Multiplier.Double
const T = Multiplier.Triple

const dart = (multiplier: Multiplier, sector: number): Segment => ({
  multiplier,
  sector,
})
const visit = (...darts: Segment[]): Visit => [
  darts[0] ?? null,
  darts[1] ?? null,
  darts[2] ?? null,
]

const START_301 = ['startScore:301']
const leg = (
  visits: Visit[],
  typeAttributes: string[] = START_301,
  finish = true
): StatsLeg => ({ userId: 'u', finish, type: 'x01', typeAttributes, visits })

const t20x3 = visit(dart(T, 20), dart(T, 20), dart(T, 20)) // 180
const sixty = visit(dart(S, 20), dart(S, 20), dart(S, 20))

// 301: 180, 61, 20 (40 left), 20 (20 left), double 10. Two darts on a double.
const leg1 = [
  t20x3,
  visit(dart(T, 20), dart(S, 1)),
  visit(dart(S, 20)),
  visit(dart(S, 20)),
  visit(dart(D, 10)),
]
// 301: the same until 40 is left. Then a bust (three darts too many), 20, and
// double 10 after that. Three darts on a double.
const leg2 = [
  t20x3,
  visit(dart(T, 20), dart(S, 1)),
  visit(dart(S, 20)),
  visit(dart(T, 20)),
  visit(dart(S, 20)),
  visit(dart(D, 10)),
]
// Never down to a double.
const leg3 = [sixty, sixty]

test('which scores can be finished on a double', () => {
  for (const n of [2, 20, 40, 50]) expect(isOnDouble(n)).toBe(true)
  for (const n of [0, 1, 3, 41, 42, 48, 60, 170, -2]) {
    expect(isOnDouble(n)).toBe(false)
  }
})

test('darts on a double are counted from where the leg is at', () => {
  expect(countDoubleDarts(leg(leg1))).toBe(2)
  // The bust still happens on a double.
  expect(countDoubleDarts(leg(leg2))).toBe(3)
  expect(countDoubleDarts(leg(leg3))).toBe(0)
  expect(countDoubleDarts(leg([]))).toBe(0)
})

test('every dart of a visit counts, but not the ones after a bust', () => {
  const to40 = [t20x3, visit(dart(T, 20), dart(S, 1)), visit(dart(S, 20))]
  // From 40: 10 (30 left, still a double) and then double 15 to finish.
  expect(
    countDoubleDarts(leg([...to40, visit(dart(S, 10), dart(D, 15))]))
  ).toBe(2)
  // From 40: a bust with the first dart. The dart after it is not played.
  // Then double 20 from 40.
  expect(
    countDoubleDarts(
      leg([...to40, visit(dart(T, 20), dart(D, 20)), visit(dart(D, 20))])
    )
  ).toBe(2)
  // From 40: 5 leaves 35, and the next two darts are not on a double.
  // 35 - 15 = 20 is: the third dart has 20 left to throw at.
  expect(
    countDoubleDarts(
      leg([...to40, visit(dart(S, 5), dart(S, 15), dart(D, 10))])
    )
  ).toBe(2)
})

test('with straight out there are no doubles to count', () => {
  expect(countDoubleDarts(leg(leg1, [...START_301, 'finish:1']))).toBe(0)
})

test('averages and doubles for a tournament', () => {
  const perf = getTournamentPerformance([
    leg(leg1),
    leg(leg2),
    leg(leg3, START_301, false),
  ])
  expect(perf.legs).toBe(3)
  // 301 + 301 + 120 points in 8 + 9 + 6 darts.
  expect(Math.round(perf.average * 100) / 100).toBe(94.17)
  // First three visits: 261 in 6 darts, 261 in 6 darts and 120 in 6 darts.
  expect(perf.first9Average).toBe(107)
  expect(perf.doubleDarts).toBe(5)
  // The two finished legs ended on a double. 2 hits from 5 darts.
  expect(perf.doubleHits).toBe(2)
  expect(perf.checkoutPercent).toBe(40)
})

test('a tournament without legs or doubles gives zeros and null', () => {
  expect(getTournamentPerformance([])).toEqual({
    legs: 0,
    average: 0,
    first9Average: 0,
    doubleDarts: 0,
    doubleHits: 0,
    checkoutPercent: null,
  })
  const perf = getTournamentPerformance([leg(leg3, START_301, false)])
  expect(perf.average).toBe(60)
  expect(perf.first9Average).toBe(60)
  expect(perf.checkoutPercent).toBeNull()
})

test('legs of other games than x01 are ignored', () => {
  const other: StatsLeg = { ...leg(leg1), type: 'cricket' }
  expect(getTournamentPerformance([other]).legs).toBe(0)
})

const histLeg = (gameId: string, visits: Visit[]): HistoryLeg => ({
  ...leg(visits),
  gameId,
})

test('legs are sorted into the tournaments they were played in', () => {
  const history = getTournamentHistory(
    [
      histLeg('g1', leg1),
      histLeg('g2', leg2),
      histLeg('g3', leg3),
      histLeg('g4', leg1),
      histLeg('g5', leg1),
    ],
    [
      { id: 'g1', tournamentId: 'new' },
      { id: 'g2', tournamentId: 'old' },
      { id: 'g3', tournamentId: null }, // not in a tournament
      { id: 'g4', tournamentId: 'cricket' },
      { id: 'g5', tournamentId: 'new' },
    ],
    [
      {
        id: 'new',
        name: null,
        createdAt: '2026-02-01T10:00:00Z',
        gameType: 'x01',
      },
      {
        id: 'old',
        name: 'Old cup',
        createdAt: '2026-01-01T10:00:00Z',
        gameType: 'x01',
      },
      {
        id: 'cricket',
        name: 'C',
        createdAt: '2026-03-01T10:00:00Z',
        gameType: 'cricket',
      },
      {
        id: 'empty',
        name: 'E',
        createdAt: '2026-04-01T10:00:00Z',
        gameType: 'x01',
      },
    ]
  )

  // Oldest first, and no cricket or empty tournament.
  expect(history.map((h) => h.tournamentId)).toEqual(['old', 'new'])
  expect(history[0].name).toBe('Old cup')
  expect(history[1].name).toBe('Tournament')
  expect(history[0].legs).toBe(1)
  expect(history[0].doubleDarts).toBe(3)
  expect(history[1].legs).toBe(2)
  expect(history[1].doubleDarts).toBe(4)
  expect(history[1].date.toISOString()).toBe('2026-02-01T10:00:00.000Z')
})

const entry = (date: string): TournamentHistoryEntry => ({
  ...getTournamentPerformance([]),
  tournamentId: date,
  name: date,
  date: new Date(date),
})

test('the entries of the last months', () => {
  const history = [
    entry('2025-12-01T00:00:00Z'),
    entry('2026-03-01T00:00:00Z'),
    entry('2026-06-01T00:00:00Z'),
    entry('2026-08-20T00:00:00Z'),
  ]
  const now = new Date('2026-09-01T00:00:00Z')
  const ids = (months: number | null) =>
    getEntriesSince(history, months, now).map((e) => e.tournamentId.slice(0, 7))
  expect(ids(null)).toEqual(['2025-12', '2026-03', '2026-06', '2026-08'])
  expect(ids(12)).toEqual(['2025-12', '2026-03', '2026-06', '2026-08'])
  expect(ids(6)).toEqual(['2026-03', '2026-06', '2026-08'])
  expect(ids(3)).toEqual(['2026-06', '2026-08'])
  expect(ids(1)).toEqual(['2026-08'])
})

const DAY = 24 * 60 * 60 * 1000
const point = (day: number, y: number) => ({ x: new Date(day * DAY), y })

test('the trend line follows a straight line exactly', () => {
  // 50 + 0.5 per day, at uneven times.
  const trend = getTrendLine([
    point(0, 50),
    point(10, 55),
    point(14, 57),
    point(60, 80),
  ])
  expect(trend).not.toBeNull()
  expect(trend!.start.x.getTime()).toBe(0)
  expect(trend!.end.x.getTime()).toBe(60 * DAY)
  expect(trend!.start.y).toBeCloseTo(50, 9)
  expect(trend!.end.y).toBeCloseTo(80, 9)
  expect(trend!.perMonth).toBeCloseTo(15, 9)
})

test('the trend line goes through the middle of noisy points', () => {
  // Least squares of (0, 1), (1, 3), (2, 2) is y = 1.5 + 0.5 x.
  const trend = getTrendLine([point(0, 1), point(1, 3), point(2, 2)])
  expect(trend!.start.y).toBeCloseTo(1.5, 9)
  expect(trend!.end.y).toBeCloseTo(2.5, 9)
  expect(trend!.perMonth).toBeCloseTo(15, 9)
})

test('a falling trend is negative, a flat one is zero', () => {
  expect(
    getTrendLine([point(0, 80), point(30, 70), point(60, 60)])!.perMonth
  ).toBeCloseTo(-10, 9)
  expect(
    getTrendLine([point(0, 70), point(30, 70), point(60, 70)])!.perMonth
  ).toBeCloseTo(0, 9)
})

test('no trend from fewer than three points or from one moment', () => {
  expect(getTrendLine([])).toBeNull()
  expect(getTrendLine([point(0, 1), point(5, 2)])).toBeNull()
  expect(getTrendLine([point(3, 1), point(3, 2), point(3, 3)])).toBeNull()
})
