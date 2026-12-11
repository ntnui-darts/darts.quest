// Pictures of a tournament for sharing, as HTML strings. They have a fixed size
// of 1080 x 1350 pixels, which is the 4:5 portrait format of an Instagram post.
// A tournament gives one picture with the results and, for x01, one with the
// statistics, so that they can be posted together as a carousel.
//
// This is plain functions from data to a string, with no Vue and no stores, so
// that the output can be tested and looked at without running the app. All
// styles are inline, because the picture must not depend on the page it is
// rendered in. Every piece of text from the data goes through escapeHtml.

import {
  FAST_LEG_MAX_DARTS,
  HIGH_CHECKOUT_MIN,
  HIGH_VISIT_MIN,
  HIGHER_VISIT_MIN,
} from '@/functions/statsConstants'
import { stringMaxLength } from '@/functions/string'
import type {
  EliminationState,
  Fixture,
  RoundRobinState,
} from '@/functions/tournament'
import type { PlayerStats } from '@/functions/tournamentStats'

export const POSTER_WIDTH = 1080
export const POSTER_HEIGHT = 1350

// Same colors and font as the app.
export const COLOR = {
  background: '#242424',
  panel: '#1a1a1a',
  text: 'rgba(255, 255, 255, 0.87)',
  muted: 'rgba(255, 255, 255, 0.55)',
  line: 'rgba(255, 255, 255, 0.14)',
  green: 'rgb(19, 221, 97)',
  greenLight: 'rgb(108, 255, 164)',
  red: 'rgb(198, 34, 67)',
}
export const FONT = 'Inter, system-ui, Avenir, Helvetica, Arial, sans-serif'

const SIDE_PADDING = 56
const CONTENT_WIDTH = POSTER_WIDTH - 2 * SIDE_PADDING
// Height that is left for the body of a picture, with some room to spare.
const BODY_HEIGHT = 960

const MAX_STATS_PLAYERS = 16

export type PosterInfo = {
  title: string
  subtitle: string
  // Display name of a player.
  name: (id: string) => string
}

export const escapeHtml = (text: string) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

const shortName = (info: PosterInfo, id: string, maxChars: number) =>
  escapeHtml(stringMaxLength(info.name(id), maxChars) ?? '')

// Text that is cut off with ... when it does not fit, instead of wrapping.
export const ellipsis =
  'min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;'

export const frame = (
  info: PosterInfo,
  label: string,
  page: string,
  body: string
) => {
  const titleSize =
    info.title.length > 28 ? 48 : info.title.length > 18 ? 58 : 68
  return (
    `<div data-poster style="box-sizing:border-box;width:${POSTER_WIDTH}px;` +
    `height:${POSTER_HEIGHT}px;padding:56px ${SIDE_PADDING}px 40px;display:flex;` +
    `flex-direction:column;background:${COLOR.background};color:${COLOR.text};` +
    `font-family:${FONT};line-height:1.25;overflow:hidden">` +
    `<div style="font-size:22px;font-weight:600;letter-spacing:0.16em;` +
    `text-transform:uppercase;color:${COLOR.green}">${escapeHtml(label)}</div>` +
    `<div style="font-size:${titleSize}px;font-weight:700;line-height:1.1;` +
    `margin-top:10px;overflow-wrap:anywhere">${escapeHtml(info.title)}</div>` +
    `<div style="font-size:28px;color:${COLOR.muted};margin-top:10px">` +
    `${escapeHtml(info.subtitle)}</div>` +
    `<div style="height:3px;width:96px;background:${COLOR.green};` +
    `margin-top:24px;border-radius:2px"></div>` +
    `<div data-poster-body style="flex:1;min-height:0;margin-top:28px;` +
    `display:flex;flex-direction:column;overflow:hidden">${body}</div>` +
    `<div style="display:flex;justify-content:space-between;margin-top:20px;` +
    `font-size:22px;color:${COLOR.muted}"><span>darts.quest</span>` +
    `<span>${escapeHtml(page)}</span></div></div>`
  )
}

// ---------------------------------------------------------------------------
// Round robin, one or more groups
// ---------------------------------------------------------------------------

const groupName = (index: number) => `Group ${String.fromCharCode(65 + index)}`

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`)

const standingsCard = (
  info: PosterInfo,
  heading: string,
  state: RoundRobinState,
  cardWidth: number,
  rowPx: number
) => {
  // Narrow cards get a smaller font, so that the names still fit.
  const font = Math.floor(Math.min(rowPx * 0.5, cardWidth / 17))
  const num = (width: number, content: string, extra = '') =>
    `<td style="width:${Math.round(font * width)}px;text-align:center;${extra}">` +
    `${content}</td>`
  const head = (width: number, content: string) =>
    `<th style="width:${Math.round(font * width)}px;font-weight:500;` +
    `color:${COLOR.muted};font-size:${Math.round(font * 0.8)}px">${content}</th>`

  const rows = state.standings
    .map((row, i) => {
      const winner = state.finished && i == 0
      const color = winner ? COLOR.greenLight : COLOR.text
      const weight = winner ? 700 : 500
      return (
        `<tr style="height:${rowPx}px;color:${color};font-weight:${weight};` +
        `border-top:1px solid ${COLOR.line}">` +
        num(1.4, `${i + 1}`) +
        `<td style="${ellipsis}max-width:0;text-align:left;padding-right:6px">` +
        `${shortName(info, row.id, 24)}</td>` +
        num(1.5, `${row.played}`) +
        num(1.5, `${row.won}`) +
        num(1.5, `${row.lost}`) +
        num(2.2, signed(row.legsFor - row.legsAgainst)) +
        num(2.2, `${row.points}`, 'font-weight:700;') +
        `</tr>`
      )
    })
    .join('')

  return (
    `<div style="background:${COLOR.panel};border-radius:14px;padding:16px 18px;` +
    `min-width:0">` +
    `<div style="font-size:${font + 4}px;font-weight:700;margin-bottom:6px">` +
    `${escapeHtml(heading)}</div>` +
    `<table style="color:inherit;width:100%;border-collapse:collapse;table-layout:fixed;` +
    `font-size:${font}px"><thead><tr>` +
    head(1.4, '#') +
    `<th style="text-align:left;font-weight:500;color:${COLOR.muted};` +
    `font-size:${Math.round(font * 0.8)}px">Player</th>` +
    head(1.5, 'P') +
    head(1.5, 'W') +
    head(1.5, 'L') +
    head(2.2, '+/-') +
    head(2.2, 'Pts') +
    `</tr></thead><tbody>${rows}</tbody></table></div>`
  )
}

// Standings of every group. One group fills the picture, several groups are
// placed side by side, two per row.
export const buildRoundRobinPoster = (
  info: PosterInfo,
  groups: RoundRobinState[],
  page: string
) => {
  const columns = groups.length > 1 ? 2 : 1
  const rows = Math.ceil(groups.length / columns)
  const gap = 24
  const cardWidth = (CONTENT_WIDTH - gap * (columns - 1)) / columns
  const mostPlayers = Math.max(1, ...groups.map((g) => g.standings.length))
  // A card has a heading and a header row, about two and a bit rows high.
  const perCard = (BODY_HEIGHT - gap * (rows - 1)) / rows
  const rowPx = Math.floor(clamp(perCard / (mostPlayers + 2.6), 28, 84))

  const cards = groups
    .map((group, i) =>
      standingsCard(
        info,
        groups.length > 1 ? groupName(i) : 'Standings',
        group,
        cardWidth,
        rowPx
      )
    )
    .join('')

  return frame(
    info,
    'Results',
    page,
    `<div style="display:grid;grid-template-columns:repeat(${columns},minmax(0,1fr));` +
      `gap:${gap}px;align-content:start">${cards}</div>`
  )
}

// ---------------------------------------------------------------------------
// Elimination bracket
// ---------------------------------------------------------------------------

type BracketEntry = EliminationState['grid'][number][number]

const roundLabel = (round: number, rounds: number) => {
  if (round == rounds - 1) return 'Final'
  if (round == rounds - 2) return 'Semi-finals'
  if (round == rounds - 3) return 'Quarter-finals'
  return `Round ${round + 1}`
}

export const buildBracketPoster = (
  info: PosterInfo,
  grid: EliminationState['grid'],
  setsPerMatchArray: number[] | null | undefined,
  page: string
) => {
  const columns = grid.length
  const rounds = columns - 1
  const gap = 18
  const columnWidth = (CONTENT_WIDTH - gap * (columns - 1)) / columns
  const matchesInFirstRound = Math.max(1, (grid[0]?.length ?? 2) / 2)
  // Each match card also takes a border and a gap, and the headings some room.
  const rowPx = Math.floor(
    clamp(
      (BODY_HEIGHT - 40 - matchesInFirstRound * 10) / (matchesInFirstRound * 2),
      18,
      52
    )
  )
  const font = Math.floor(
    Math.min(24, rowPx * 0.5, (columnWidth - 46) / (0.56 * 11))
  )
  const maxChars = Math.max(6, Math.floor((columnWidth - 46) / (font * 0.56)))

  const row = (
    entry: BracketEntry,
    fallback: string,
    score: string,
    state: 'won' | 'lost' | 'open'
  ) => {
    const border =
      state == 'won' ? COLOR.green : state == 'lost' ? COLOR.red : 'transparent'
    const color =
      state == 'lost' ? COLOR.muted : entry ? COLOR.text : COLOR.muted
    const weight = state == 'won' ? 700 : 500
    const label = entry ? shortName(info, entry.id, maxChars) : fallback
    return (
      `<div style="display:flex;align-items:center;justify-content:space-between;` +
      `gap:8px;height:${rowPx}px;padding:0 10px;box-sizing:border-box;` +
      `border-left:5px solid ${border};font-size:${font}px;color:${color};` +
      `font-weight:${weight}"><span style="${ellipsis}">${label}</span>` +
      `<span>${score}</span></div>`
    )
  }

  const card = (inner: string) =>
    `<div style="background:${COLOR.panel};border:1px solid ${COLOR.line};` +
    `border-radius:10px;overflow:hidden">${inner}</div>`

  const stateOf = (entry: BracketEntry) =>
    entry?.wonMatch === true
      ? 'won'
      : entry?.wonMatch === false
        ? 'lost'
        : 'open'

  const columnsHtml = grid
    .map((column, x) => {
      const isWinnerColumn = x == columns - 1
      const label = isWinnerColumn ? 'Winner' : roundLabel(x, rounds)

      let cards = ''
      if (isWinnerColumn) {
        const winner = column[0]
        cards = card(
          `<div style="padding:14px 10px;text-align:center;font-size:${font + 2}px;` +
            `font-weight:700;color:${winner ? COLOR.greenLight : COLOR.muted}">` +
            `${winner ? shortName(info, winner.id, maxChars) : '?'}</div>`
        )
      } else {
        for (let y = 0; y < column.length; y += 2) {
          const a = column[y]
          const b = column[y + 1]
          // Scores are only shown when both players are known. The same rule as
          // in the app: legs when a match is a single set, otherwise sets.
          const showScore = Boolean(a && b)
          const scoreOf = (entry: BracketEntry) =>
            entry && showScore
              ? `${setsPerMatchArray?.at(x) == 1 ? entry.legWins.at(-1) : entry.setWins}`
              : ''
          const empty = x == 0 ? 'bye' : '–'
          cards += card(
            row(a, empty, scoreOf(a), stateOf(a)) +
              `<div style="height:1px;background:${COLOR.line}"></div>` +
              row(b, empty, scoreOf(b), stateOf(b))
          )
        }
      }

      return (
        `<div style="flex:1;min-width:0;display:flex;flex-direction:column">` +
        `<div style="height:34px;font-size:18px;letter-spacing:0.08em;` +
        `text-transform:uppercase;color:${COLOR.muted};white-space:nowrap">` +
        `${escapeHtml(label)}</div>` +
        `<div style="flex:1;display:flex;flex-direction:column;` +
        `justify-content:space-around;gap:6px">${cards}</div></div>`
      )
    })
    .join('')

  return frame(
    info,
    'Results',
    page,
    `<div style="display:flex;gap:${gap}px;height:${BODY_HEIGHT}px">${columnsHtml}</div>`
  )
}

// ---------------------------------------------------------------------------
// Statistics
// ---------------------------------------------------------------------------

// A list of numbers for a table cell. Long lists are cut off, so that they do
// not push the rest of the picture out of view.
const numberList = (values: number[], max: number) => {
  if (values.length == 0) return '–'
  if (values.length <= max) return values.join(', ')
  return `${values.slice(0, max).join(', ')} +${values.length - max}`
}

// Players should already be filtered and sorted the way they are shown.
export const buildStatsPoster = (
  info: PosterInfo,
  allStats: PlayerStats[],
  page: string
) => {
  // More players than this do not fit legibly. The list is sorted by average,
  // so the ones that are left out are the lowest.
  const stats = allStats.slice(0, MAX_STATS_PLAYERS)
  const players = Math.max(1, stats.length)
  // One table, one row per player. Room is kept for the header and the legend.
  const rowPx = Math.floor(clamp((BODY_HEIGHT - 170) / (players + 1), 34, 72))
  const font = Math.min(30, Math.floor(rowPx * 0.42))
  const listFont = Math.floor(font * 0.85)

  // The best value of each column is highlighted.
  const best = (pick: (s: PlayerStats) => number) =>
    Math.max(0, ...stats.map(pick))
  const mark = (value: number, top: number) =>
    top > 0 && value == top ? `color:${COLOR.greenLight};font-weight:700;` : ''
  const topAverage = best((s) => Math.round(s.average * 10))
  const topBest = best((s) => s.highestVisit)
  const topHigh = best((s) => s.highVisits)
  const topHigher = best((s) => s.higherVisits)

  const headCell = (label: string, sub = '', left = false) =>
    `<th style="text-align:${left ? 'left' : 'center'};font-weight:500;` +
    `color:${COLOR.muted};font-size:${Math.round(font * 0.72)}px;` +
    `padding-bottom:6px;vertical-align:bottom">${escapeHtml(label)}` +
    (sub
      ? `<div style="font-size:${Math.round(font * 0.55)}px">${escapeHtml(sub)}</div>`
      : '') +
    `</th>`

  const num = (value: string, extra: string) =>
    `<td style="text-align:center;${extra}">${value}</td>`
  const list = (values: number[], max: number) =>
    `<td style="text-align:center;font-size:${listFont}px;line-height:1.15;` +
    `padding:2px 4px">${numberList(values, max)}</td>`

  const rows = stats
    .map(
      (s) =>
        `<tr style="height:${rowPx}px;border-top:1px solid ${COLOR.line}">` +
        `<td style="${ellipsis}max-width:0;text-align:left">` +
        `${shortName(info, s.id, 16)}</td>` +
        num(
          s.average.toFixed(1),
          mark(Math.round(s.average * 10), topAverage)
        ) +
        num(`${s.highestVisit}`, mark(s.highestVisit, topBest)) +
        num(`${s.highVisits}`, mark(s.highVisits, topHigh)) +
        num(`${s.higherVisits}`, mark(s.higherVisits, topHigher)) +
        list(s.fastLegs, 5) +
        list(s.highCheckouts, 3) +
        `</tr>`
    )
    .join('')

  const widths = [22, 10, 9, 8, 8, 24, 19]
  const colgroup = `<colgroup>${widths
    .map((w) => `<col style="width:${w}%">`)
    .join('')}</colgroup>`

  const legend =
    `Avg: three-dart average. Best: highest score in one visit. ` +
    `${HIGH_VISIT_MIN}+ and ${HIGHER_VISIT_MIN}+: visits that scored that much or ` +
    `more. Fast legs: darts used in each leg won in ${FAST_LEG_MAX_DARTS} darts ` +
    `or less. Checkouts: finishes of ${HIGH_CHECKOUT_MIN} or more. Busts do not count.` +
    (allStats.length > stats.length
      ? ` Top ${stats.length} of ${allStats.length} players shown.`
      : '')

  const body =
    `<table style="color:inherit;width:100%;border-collapse:collapse;table-layout:fixed;` +
    `font-size:${font}px">${colgroup}<thead><tr>` +
    headCell('Player', '', true) +
    headCell('Avg') +
    headCell('Best') +
    headCell(`${HIGH_VISIT_MIN}+`) +
    headCell(`${HIGHER_VISIT_MIN}+`) +
    headCell('Fast legs', `${FAST_LEG_MAX_DARTS} darts or less`) +
    headCell('Checkouts', `${HIGH_CHECKOUT_MIN}+`) +
    `</tr></thead><tbody>${rows}</tbody></table>` +
    `<div style="margin-top:auto;padding-top:16px;font-size:18px;line-height:1.3;` +
    `color:${COLOR.muted}">${escapeHtml(legend)}</div>`

  return frame(info, 'Statistics', page, body)
}

// ---------------------------------------------------------------------------
// Detailed groups: standings and fixtures of a group, side by side
// ---------------------------------------------------------------------------

type RoundRobinGroup = RoundRobinState

const MAX_DETAILED_GROUPS = 4
const MAX_DETAILED_PLAYERS = 6
const MAX_COMPACT_STATS_PLAYERS = 10
const CARD_GAP = 28
const HALF_WIDTH = (CONTENT_WIDTH - CARD_GAP) / 2

// Font size at which a group with its standings and all fixtures just fits.
const detailFont = (players: number, rounds: number, perRound: number) =>
  Math.floor(
    Math.min(
      27,
      (BODY_HEIGHT - rounds * (6 * perRound + 4)) /
        (7 + 1.6 * players + rounds * (1.4 + 2 * perRound))
    )
  )

const groupDetailCard = (
  info: PosterInfo,
  heading: string,
  group: RoundRobinGroup,
  firstSets: number,
  f: number
) => {
  const num = (content: string, extra = '') =>
    `<td style="text-align:center;${extra}">${content}</td>`
  const th = (content: string, left = false) =>
    `<th style="text-align:${left ? 'left' : 'center'};font-weight:500;` +
    `color:${COLOR.muted};font-size:${Math.round(f * 0.8)}px">${content}</th>`

  const standingRows = group.standings
    .map((row, i) => {
      const winner = group.finished && i == 0
      return (
        `<tr style="height:${Math.round(f * 1.6)}px;` +
        `border-top:1px solid ${COLOR.line};` +
        `color:${winner ? COLOR.greenLight : COLOR.text};` +
        `font-weight:${winner ? 700 : 400}">` +
        num(`${i + 1}`) +
        `<td style="${ellipsis}max-width:0;text-align:left">` +
        `${shortName(info, row.id, 18)}</td>` +
        num(`${row.played}`) +
        num(`${row.won}`) +
        num(`${row.lost}`) +
        num(signed(row.legsFor - row.legsAgainst)) +
        num(`${row.points}`, 'font-weight:700;') +
        `</tr>`
      )
    })
    .join('')

  const widths = [8, 38, 9, 9, 9, 13, 14]
  const colgroup = `<colgroup>${widths
    .map((w) => `<col style="width:${w}%">`)
    .join('')}</colgroup>`

  // Names in the match boxes get a smaller font, so that more of them fits.
  const cf = Math.min(f, 21)
  const chipWidth = (HALF_WIDTH - cf * 2.4) / 2
  const maxChars = Math.max(5, Math.floor((chipWidth - 16) / (cf * 0.6)) - 3)
  const score = (side: Fixture['result']['a'], decided: boolean) => {
    const value = firstSets == 1 ? (side.legWins.at(-1) ?? 0) : side.setWins
    return decided || value > 0 ? ` ${value}` : ''
  }
  const chip = (id: string, side: Fixture['result']['a'], fixture: Fixture) => {
    const winner = fixture.result.winnerId
    const border = !winner ? COLOR.line : winner == id ? COLOR.green : COLOR.red
    return (
      `<div style="flex:1;min-width:0;box-sizing:border-box;height:${Math.round(cf * 2)}px;` +
      `display:flex;align-items:center;justify-content:center;padding:0 8px;` +
      `background:${COLOR.panel};border:3px solid ${border};border-radius:10px;` +
      `font-weight:700;font-size:${cf}px"><span style="${ellipsis}">` +
      `${shortName(info, id, maxChars)}${score(side, Boolean(winner))}</span></div>`
    )
  }

  const rounds = group.rounds
    .map(
      (fixtures, r) =>
        `<div style="font-size:${f}px;font-weight:700;margin:${Math.round(f * 0.35)}px 0 4px">` +
        `Round ${r + 1}</div>` +
        fixtures
          .map(
            (fx) =>
              `<div style="display:flex;align-items:center;gap:${Math.round(cf * 0.4)}px;` +
              `margin-bottom:6px">${chip(fx.aId, fx.result.a, fx)}` +
              `<span style="color:${COLOR.muted};font-size:${Math.round(cf * 0.9)}px">VS</span>` +
              `${chip(fx.bId, fx.result.b, fx)}</div>`
          )
          .join('')
    )
    .join('')

  return (
    `<div style="width:${HALF_WIDTH}px;min-width:0">` +
    `<div style="font-size:${Math.round(f * 1.6)}px;font-weight:700;line-height:1.2">` +
    `${escapeHtml(heading)}</div>` +
    `<div style="font-size:${Math.round(f * 1.2)}px;font-weight:700;margin:${Math.round(f * 0.4)}px 0 2px">Standings</div>` +
    `<table style="color:inherit;width:100%;border-collapse:collapse;table-layout:fixed;font-size:${f}px">` +
    `${colgroup}<thead><tr>${th('#')}${th('Player', true)}${th('P')}${th('W')}` +
    `${th('L')}${th('+/-')}${th('Pts')}</tr></thead><tbody>${standingRows}</tbody></table>` +
    `<div style="font-size:${Math.round(f * 1.2)}px;font-weight:700;margin:${Math.round(f * 0.7)}px 0 0">Fixtures</div>` +
    `${rounds}</div>`
  )
}

// Statistics that fit beside a group: the numbers in a table, and the fast legs
// and checkouts as a small line under the player.
const compactStatsCard = (info: PosterInfo, stats: PlayerStats[]) => {
  const f = Math.floor(
    Math.min(25, (BODY_HEIGHT - 150) / (stats.length * 2.9 + 3))
  )
  const best = (pick: (s: PlayerStats) => number) =>
    Math.max(0, ...stats.map(pick))
  const mark = (value: number, top: number) =>
    top > 0 && value == top ? `color:${COLOR.greenLight};font-weight:700;` : ''
  const topAvg = best((s) => Math.round(s.average * 10))
  const topBest = best((s) => s.highestVisit)
  const topHigh = best((s) => s.highVisits)
  const topHigher = best((s) => s.higherVisits)
  const th = (content: string, left = false) =>
    `<th style="text-align:${left ? 'left' : 'center'};font-weight:500;` +
    `color:${COLOR.muted};font-size:${Math.round(f * 0.8)}px">${content}</th>`
  const num = (content: string, extra: string) =>
    `<td style="text-align:center;${extra}">${content}</td>`

  const rows = stats
    .map((s) => {
      const extras = [
        s.fastLegs.length ? `Fast legs: ${numberList(s.fastLegs, 4)}` : '',
        s.highCheckouts.length
          ? `Checkouts: ${numberList(s.highCheckouts, 3)}`
          : '',
      ].filter(Boolean)
      return (
        `<tr style="height:${Math.round(f * 1.7)}px;border-top:1px solid ${COLOR.line}">` +
        `<td style="${ellipsis}max-width:0;text-align:left">` +
        `${shortName(info, s.id, 14)}</td>` +
        num(s.average.toFixed(1), mark(Math.round(s.average * 10), topAvg)) +
        num(`${s.highestVisit}`, mark(s.highestVisit, topBest)) +
        num(`${s.highVisits}`, mark(s.highVisits, topHigh)) +
        num(`${s.higherVisits}`, mark(s.higherVisits, topHigher)) +
        `</tr>` +
        (extras.length
          ? `<tr><td colspan="5" style="font-size:${Math.round(f * 0.72)}px;` +
            `color:${COLOR.muted};padding-bottom:4px">${escapeHtml(extras.join(' · '))}</td></tr>`
          : '')
      )
    })
    .join('')

  const widths = [36, 16, 16, 16, 16]
  const colgroup = `<colgroup>${widths
    .map((w) => `<col style="width:${w}%">`)
    .join('')}</colgroup>`
  const legend =
    `Avg: three-dart average. Best: highest visit. ${HIGH_VISIT_MIN}+ and ` +
    `${HIGHER_VISIT_MIN}+: visits of that score or more. Fast legs: darts used in ` +
    `legs won in ${FAST_LEG_MAX_DARTS} or fewer. Checkouts: ${HIGH_CHECKOUT_MIN}+. ` +
    `Busts do not count.`

  return (
    `<div style="width:${HALF_WIDTH}px;min-width:0;display:flex;flex-direction:column;height:${BODY_HEIGHT}px">` +
    `<div style="font-size:${Math.round(f * 1.6)}px;font-weight:700;line-height:1.2">Statistics</div>` +
    `<table style="color:inherit;width:100%;border-collapse:collapse;table-layout:fixed;` +
    `font-size:${f}px;margin-top:${Math.round(f * 0.5)}px">${colgroup}<thead><tr>` +
    `${th('Player', true)}${th('Avg')}${th('Best')}${th(`${HIGH_VISIT_MIN}+`)}` +
    `${th(`${HIGHER_VISIT_MIN}+`)}</tr></thead><tbody>${rows}</tbody></table>` +
    `<div style="margin-top:auto;padding-top:12px;font-size:15px;line-height:1.3;` +
    `color:${COLOR.muted}">${escapeHtml(legend)}</div></div>`
  )
}

// ---------------------------------------------------------------------------
// All pictures of a tournament
// ---------------------------------------------------------------------------

export type PosterSource =
  | {
      kind: 'round-robin'
      groups: RoundRobinState[]
      // Sets per match in the first round, to know what a fixture score is.
      firstSets?: number | null
    }
  | {
      kind: 'elimination'
      grid: EliminationState['grid']
      setsPerMatchArray: number[] | null | undefined
    }

const PAGE_MARK = '%%PAGE%%'

// The pictures for a carousel, in order, with page numbers filled in. `stats`
// must already be filtered and sorted the way it should be shown; leave it
// empty for no statistics. Groups of a round robin get their standings and
// fixtures when they are few and small. The statistics take the free place
// beside the last group when there is one, and a picture of their own if not.
export const buildTournamentPosters = (
  info: PosterInfo,
  source: PosterSource,
  stats: PlayerStats[]
): string[] => {
  const pages: string[] = []
  let statsDone = stats.length == 0

  if (source.kind == 'elimination') {
    pages.push(
      buildBracketPoster(info, source.grid, source.setsPerMatchArray, PAGE_MARK)
    )
  } else {
    const groups = source.groups
    const detailed =
      groups.length <= MAX_DETAILED_GROUPS &&
      groups.every((g) => g.standings.length <= MAX_DETAILED_PLAYERS)
    if (!detailed) {
      pages.push(buildRoundRobinPoster(info, groups, PAGE_MARK))
    } else {
      const firstSets = source.firstSets ?? 1
      const cards = groups.map((group, i) => {
        const players = group.standings.length
        const perRound = Math.max(1, Math.floor(players / 2))
        const f = detailFont(players, group.rounds.length, perRound)
        return groupDetailCard(
          info,
          groups.length > 1 ? groupName(i) : 'Round robin',
          group,
          firstSets,
          f
        )
      })
      for (let i = 0; i < cards.length; i += 2) {
        const pair = cards.slice(i, i + 2)
        const alone = pair.length == 1
        if (alone && !statsDone && stats.length <= MAX_COMPACT_STATS_PLAYERS) {
          pair.push(compactStatsCard(info, stats))
          statsDone = true
        }
        pages.push(
          frame(
            info,
            'Results',
            PAGE_MARK,
            `<div style="display:flex;gap:${CARD_GAP}px;align-items:flex-start;` +
              `justify-content:${pair.length == 1 ? 'center' : 'flex-start'}">` +
              `${pair.join('')}</div>`
          )
        )
      }
    }
  }

  if (!statsDone) pages.push(buildStatsPoster(info, stats, PAGE_MARK))
  return pages.map((html, i) =>
    html.replace(PAGE_MARK, `${i + 1} / ${pages.length}`)
  )
}
