import {
  buildBracketPoster,
  buildRoundRobinPoster,
  buildTournamentPosters,
  buildStatsPoster,
  escapeHtml,
  POSTER_HEIGHT,
  POSTER_WIDTH,
  PosterInfo,
} from '@/functions/tournamentPoster'
import {
  getEliminationState,
  getGroupedRoundRobinState,
  TournamentGame,
} from '@/functions/tournament'
import type { PlayerStats } from '@/functions/tournamentStats'
import { expect, test } from 'vitest'

let clock = 0
const game = (winner: string, loser: string): TournamentGame => ({
  result: [winner, loser],
  players: [winner, loser],
  createdAt: new Date(Date.UTC(2026, 0, 1, 12, clock++)).toISOString(),
})

const info: PosterInfo = {
  title: 'Cup <script>alert(1)</script> & "friends"',
  subtitle: 'Round robin · 4 players',
  name: (id) => (id == 'a' ? '<img src=x onerror=1>' : id.toUpperCase()),
}

const stat = (id: string, extra: Partial<PlayerStats> = {}): PlayerStats => ({
  id,
  legs: 3,
  average: 50,
  fastLegs: [],
  highCheckouts: [],
  highestVisit: 100,
  highVisits: 1,
  higherVisits: 0,
  ...extra,
})

const count = (text: string, part: string) => text.split(part).length - 1

test('escapeHtml', () => {
  expect(escapeHtml(`<a href="x">&'`)).toBe(
    '&lt;a href=&quot;x&quot;&gt;&amp;&#39;'
  )
})

test('the size is the 4:5 Instagram portrait format', () => {
  expect(POSTER_WIDTH).toBe(1080)
  expect(POSTER_HEIGHT).toBe(1350)
  const html = buildStatsPoster(info, [stat('a')], '2 / 2')
  expect(html.includes('width:1080px;')).toBe(true)
  expect(html.includes('height:1350px;')).toBe(true)
})

test('text from the data is escaped in every picture', () => {
  const groups = getGroupedRoundRobinState(['a', 'b', 'c'], 1, [], [1], [1])
  const elimination = getEliminationState(
    ['a', 'b'],
    'elimination',
    [],
    [1],
    [1]
  )
  const pictures = [
    buildRoundRobinPoster(info, groups.groups, '1 / 2'),
    buildBracketPoster(info, elimination.grid, [1], '1 / 2'),
    buildStatsPoster(info, [stat('a')], '2 / 2'),
  ]
  for (const html of pictures) {
    expect(html.includes('<script>')).toBe(false)
    expect(html.includes('<img')).toBe(false)
    expect(html.includes('&lt;script&gt;')).toBe(true)
  }
})

test('one round robin group is a single card, several are labelled', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f']
  const one = getGroupedRoundRobinState(ids, 1, [], [1], [1])
  const html1 = buildRoundRobinPoster(info, one.groups, '1 / 2')
  expect(html1.includes('Standings')).toBe(true)
  expect(html1.includes('Group A')).toBe(false)
  expect(html1.includes('repeat(1,')).toBe(true)

  const two = getGroupedRoundRobinState(ids, 2, [], [1], [1])
  const html2 = buildRoundRobinPoster(info, two.groups, '1 / 2')
  expect(html2.includes('Group A')).toBe(true)
  expect(html2.includes('Group B')).toBe(true)
  expect(html2.includes('Group C')).toBe(false)
  // Side by side.
  expect(html2.includes('repeat(2,')).toBe(true)
  expect(count(html2, '<tbody>')).toBe(2)
})

test('the round robin winner is highlighted only when it is decided', () => {
  const ids = ['b', 'c', 'd']
  const open = getGroupedRoundRobinState(ids, 1, [], [1], [1])
  expect(
    buildRoundRobinPoster(info, open.groups, '1').includes(
      'font-weight:700;border-top'
    )
  ).toBe(false)

  const games = [game('b', 'c'), game('b', 'd'), game('c', 'd')]
  const done = getGroupedRoundRobinState(ids, 1, games, [1], [1])
  expect(done.finished).toBe(true)
  expect(
    buildRoundRobinPoster(info, done.groups, '1').includes(
      'font-weight:700;border-top'
    )
  ).toBe(true)
})

test('bracket round names', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']
  const state = getEliminationState(
    ids,
    'elimination',
    [],
    [1, 1, 1, 1],
    [1, 1, 1, 1]
  )
  const html = buildBracketPoster(info, state.grid, [1, 1, 1, 1], '1 / 2')
  for (const label of [
    'Round 1',
    'Quarter-finals',
    'Semi-finals',
    'Final',
    'Winner',
  ]) {
    expect(html.includes(`>${label}</div>`)).toBe(true)
  }
  expect(html.includes('bye')).toBe(true)
})

test('bracket shows legs for single set matches and sets otherwise', () => {
  const games = [game('b', 'c'), game('b', 'c')]
  const state = getEliminationState(['b', 'c'], 'elimination', games, [3], [3])
  // Best of 3 sets is not played out, so check the two score modes differ
  // only in which number is read.
  const asLegs = buildBracketPoster(info, state.grid, [1], '1')
  const asSets = buildBracketPoster(info, state.grid, [3], '1')
  expect(asLegs.includes('>2</span>')).toBe(true)
  expect(asSets.includes('>0</span>')).toBe(true)
})

test('statistics: best values are highlighted and long lists are cut', () => {
  const html = buildStatsPoster(
    info,
    [
      stat('b', {
        average: 80,
        fastLegs: [15, 16, 17, 18, 19, 20, 21],
        highCheckouts: [170, 160, 150, 140, 130],
      }),
      stat('c', { average: 70, highestVisit: 140 }),
    ],
    '2 / 2'
  )
  expect(html.includes('15, 16, 17, 18, 19 +2')).toBe(true)
  expect(html.includes('170, 160, 150 +2')).toBe(true)
  expect(html.includes('>80.0</td>')).toBe(true)
  // Highest average and highest visit are marked once each.
  expect(
    count(html, 'color:rgb(108, 255, 164);font-weight:700;')
  ).toBeGreaterThanOrEqual(2)
  expect(html.includes('24 darts or less')).toBe(true)
})

test('statistics: a player without fast legs gets a dash, and the list is capped', () => {
  const many = Array.from({ length: 20 }, (_, i) => stat(`p${i}`))
  const html = buildStatsPoster(info, many, '2 / 2')
  expect(count(html, '<tr style="height')).toBe(16)
  expect(html.includes('Top 16 of 20 players shown.')).toBe(true)
  expect(html.includes('>–</td>')).toBe(true)
})

const rrGroups = (n: number, groups: number) =>
  getGroupedRoundRobinState(
    Array.from({ length: n }, (_, i) => `p${i}`),
    groups,
    [],
    [1],
    [1]
  ).groups

test('carousel: stats sit beside the last group when there is room', () => {
  // 4 + 4 + 3 players: A and B on one picture, C and the statistics on the next.
  const pictures = buildTournamentPosters(
    info,
    { kind: 'round-robin', groups: rrGroups(11, 3) },
    [stat('p0'), stat('p1')]
  )
  expect(pictures.length).toBe(2)
  expect(pictures[0].includes('Group A')).toBe(true)
  expect(pictures[0].includes('Group B')).toBe(true)
  expect(pictures[0].includes('Fixtures')).toBe(true)
  expect(pictures[1].includes('Group C')).toBe(true)
  expect(pictures[1].includes('>Statistics<')).toBe(true)
  expect(pictures[0].includes('1 / 2')).toBe(true)
  expect(pictures[1].includes('2 / 2')).toBe(true)
})

test('carousel: statistics get their own picture when there is no room', () => {
  const pictures = buildTournamentPosters(
    info,
    { kind: 'round-robin', groups: rrGroups(8, 2) },
    [stat('p0')]
  )
  expect(pictures.length).toBe(2)
  expect(pictures[1].includes('Fast legs')).toBe(true)
  expect(pictures[1].includes('2 / 2')).toBe(true)
})

test('carousel: without statistics there is only the results', () => {
  const pictures = buildTournamentPosters(
    info,
    { kind: 'round-robin', groups: rrGroups(4, 1) },
    []
  )
  expect(pictures.length).toBe(1)
  expect(pictures[0].includes('1 / 1')).toBe(true)
  expect(pictures[0].includes('%%PAGE%%')).toBe(false)
})

test('carousel: many or large groups only show the standings', () => {
  const many = buildTournamentPosters(
    info,
    { kind: 'round-robin', groups: rrGroups(10, 5) },
    []
  )
  expect(many.length).toBe(1)
  expect(many[0].includes('Fixtures')).toBe(false)
  expect(many[0].includes('Group E')).toBe(true)
})

test('carousel: an elimination bracket and its statistics', () => {
  const grid = getEliminationState(['a', 'b'], 'elimination', [], [1], [1]).grid
  const pictures = buildTournamentPosters(
    info,
    { kind: 'elimination', grid, setsPerMatchArray: [1] },
    [stat('a')]
  )
  expect(pictures.length).toBe(2)
  expect(pictures[0].includes('>Final</div>')).toBe(true)
})

test('tables set their own text color', () => {
  const pictures = buildTournamentPosters(
    info,
    { kind: 'round-robin', groups: rrGroups(4, 1) },
    [stat('p0')]
  )
  for (const html of pictures) {
    expect(count(html, '<table style="color:inherit;')).toBe(
      count(html, '<table')
    )
  }
})
