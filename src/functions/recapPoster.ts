// A picture of the hall of fame for a semester, for sharing. Same size, colors
// and rules as tournamentPoster.ts: plain functions from data to an HTML
// string with inline styles, and all text from the data goes through
// escapeHtml. One picture with the table and, when there are awards, a second
// one with those, so that they can be posted together as a carousel.

import {
  COLOR,
  ellipsis,
  escapeHtml,
  frame,
  type PosterInfo,
} from '@/functions/tournamentPoster'
import { stringMaxLength } from '@/functions/string'

export type RecapRow = {
  id: string
  points: number
  wins: number
  finals: number
  semis: number
  tournaments: number
}

export type RecapAward = {
  title: string
  winners: string[]
  // The value, already formatted.
  value: string
}

const MAX_ROWS = 10
const MAX_AWARDS = 8

// Players with the same results share a place, and the next place is skipped,
// like in the table in the app: 1, 2, 2, 4.
export const placeNumbers = (rows: RecapRow[]) =>
  rows.map((row, i) => {
    const first = rows.findIndex(
      (other) =>
        other.points == row.points &&
        other.wins == row.wins &&
        other.finals == row.finals &&
        other.semis == row.semis
    )
    return (first == -1 ? i : first) + 1
  })

const name = (info: PosterInfo, id: string, maxChars: number) =>
  escapeHtml(stringMaxLength(info.name(id), maxChars) ?? '')

// Every name, so that nobody who shares a place is left out: "A", "A & B" or
// "A, B & C".
const nameList = (info: PosterInfo, ids: string[]) => {
  const names = ids.map((id) => name(info, id, 40))
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} &amp; ${names.at(-1)}`
}

const points = (value: number) =>
  Number.isInteger(value) ? `${value}` : value.toFixed(1)

const leaderCard = (info: PosterInfo, leaders: RecapRow[]) => {
  const first = leaders[0]
  const names = nameList(
    info,
    leaders.map((l) => l.id)
  )
  // More names get a smaller font and use more lines.
  const size =
    leaders.length == 1
      ? 56
      : leaders.length == 2
        ? 44
        : leaders.length <= 4
          ? 34
          : 28
  const details = [
    `${points(first.points)} points`,
    `${first.wins} ${first.wins == 1 ? 'win' : 'wins'}`,
    `${first.finals} ${first.finals == 1 ? 'final' : 'finals'}`,
    `${first.semis} ${first.semis == 1 ? 'semi-final' : 'semi-finals'}`,
  ].join(' · ')
  return (
    `<div style="display:flex;align-items:center;gap:28px;padding:26px 32px;` +
    `background:${COLOR.panel};border-radius:20px;` +
    `border:2px solid ${COLOR.green}">` +
    `<div style="font-size:84px;line-height:1">👑</div>` +
    `<div style="min-width:0;flex:1">` +
    `<div style="font-size:${size}px;font-weight:700;color:${COLOR.greenLight};` +
    `${leaders.length == 1 ? ellipsis : 'overflow-wrap:anywhere;'}">${names}</div>` +
    `<div style="font-size:26px;color:${COLOR.muted};margin-top:8px">` +
    `${details}</div></div></div>`
  )
}

const tablePage = (info: PosterInfo, rows: RecapRow[]) => {
  const places = placeNumbers(rows)
  // Everyone who shares first place gets the crown.
  const leaders = rows.filter((_, i) => places[i] == 1)
  const shown = rows.slice(0, MAX_ROWS)

  const font = 30
  const cell = (width: number, content: string, extra = '') =>
    `<td style="width:${width}px;text-align:center;${extra}">${content}</td>`
  const head = (width: number, content: string) =>
    `<th style="width:${width}px;font-weight:500;color:${COLOR.muted};` +
    `font-size:24px;text-align:center;padding-bottom:10px">${content}</th>`

  const body = shown
    .map((row, i) => {
      const leader = places[i] == 1
      const color = leader ? COLOR.greenLight : COLOR.text
      return (
        `<tr style="height:62px;color:${color};` +
        `font-weight:${leader ? 700 : 500};border-top:1px solid ${COLOR.line}">` +
        cell(70, i > 0 && places[i] == places[i - 1] ? '' : `${places[i]}`) +
        `<td style="${ellipsis}max-width:0;text-align:left;padding-right:12px">` +
        `${name(info, row.id, 26)}</td>` +
        cell(120, points(row.points), 'font-weight:700') +
        cell(90, `${row.wins}`) +
        cell(90, `${row.finals}`) +
        cell(90, `${row.semis}`) +
        `</tr>`
      )
    })
    .join('')

  const more =
    rows.length > shown.length
      ? `<div style="font-size:24px;color:${COLOR.muted};margin-top:16px;` +
        `text-align:center">and ${rows.length - shown.length} more</div>`
      : ''

  return (
    leaderCard(info, leaders) +
    `<table style="width:100%;margin-top:30px;border-collapse:collapse;` +
    `table-layout:fixed;font-size:${font}px;color:inherit">` +
    `<thead><tr>${head(70, '#')}<th style="text-align:left;font-weight:500;` +
    `color:${COLOR.muted};font-size:24px;padding-bottom:10px">Player</th>` +
    `${head(120, 'Pts')}${head(90, 'W')}${head(90, 'F')}${head(90, 'SF')}` +
    `</tr></thead><tbody>${body}</tbody></table>${more}` +
    `<div style="font-size:22px;color:${COLOR.muted};margin-top:auto;` +
    `padding-top:16px">Points: win 3, final 2, semi-final 1. ` +
    `B-turnering counts half.</div>`
  )
}

const awardsPage = (info: PosterInfo, awards: RecapAward[]) => {
  const shown = awards.slice(0, MAX_AWARDS)
  // The more names there are in all, the smaller the font, so that everyone
  // fits on the page.
  const total = shown.reduce((sum, award) => sum + award.winners.length, 0)
  const size =
    total <= 12
      ? 34
      : total <= 24
        ? 28
        : total <= 40
          ? 24
          : total <= 60
            ? 20
            : 17
  const pad = total <= 40 ? 16 : 10
  return shown
    .map(
      (award) =>
        `<div style="padding:${pad}px 4px;border-top:1px solid ${COLOR.line}">` +
        `<div style="display:flex;justify-content:space-between;` +
        `align-items:baseline;gap:20px"><div style="font-size:24px;` +
        `color:${COLOR.muted}">${escapeHtml(award.title)}</div>` +
        `<div style="font-size:30px;font-weight:700;white-space:nowrap;` +
        `color:${COLOR.greenLight}">${escapeHtml(award.value)}</div></div>` +
        `<div style="font-size:${size}px;font-weight:600;margin-top:4px;` +
        `overflow-wrap:anywhere">${nameList(info, award.winners)}</div></div>`
    )
    .join('')
}

// The pictures for a semester. Nothing when there is nobody in the table.
export const buildRecapPosters = (
  info: PosterInfo,
  rows: RecapRow[],
  awards: RecapAward[] = []
): string[] => {
  if (rows.length == 0) return []
  const total = awards.length ? 2 : 1
  const pages = [
    frame(info, 'Hall of fame', `1 / ${total}`, tablePage(info, rows)),
  ]
  if (awards.length) {
    pages.push(
      frame(
        { ...info, title: `${info.title} awards` },
        'Hall of fame',
        `2 / ${total}`,
        awardsPage(info, awards)
      )
    )
  }
  return pages
}
