// Tournaments are named after their stage and the date, for example
// "Gruppespill 7. september 2026", "A-turnering 23. november 2026" and
// "B-turnering 23. november 2026". The stage is read back from the name, so no
// extra column is needed.

export type TournamentStage = 'group' | 'a' | 'b'

export const STAGE_PREFIX: Record<TournamentStage, string> = {
  group: 'Gruppespill',
  a: 'A-turnering',
  b: 'B-turnering',
}

const MONTHS = [
  'januar',
  'februar',
  'mars',
  'april',
  'mai',
  'juni',
  'juli',
  'august',
  'september',
  'oktober',
  'november',
  'desember',
]

// "7. september 2026"
export const formatNorwegianDate = (date: Date) =>
  `${date.getDate()}. ${MONTHS[date.getMonth()]} ${date.getFullYear()}`

export const suggestTournamentName = (stage: TournamentStage, date: Date) =>
  `${STAGE_PREFIX[stage]} ${formatNorwegianDate(date)}`

// Looks at the start of the name only, so "B-turnering 7.sep. 2026" and
// "a turnering" are found too. Other names have no stage.
export const parseStage = (
  name: string | null | undefined
): TournamentStage | undefined => {
  const match = /^\s*(gruppespill|([ab])[\s-]?turnering)/i.exec(name ?? '')
  if (!match) return undefined
  if (match[2]) return match[2].toLowerCase() == 'a' ? 'a' : 'b'
  return 'group'
}

// The name without its stage prefix and the separator after it.
export const stripStage = (name: string | null | undefined) =>
  (name ?? '')
    .replace(/^\s*(gruppespill|[ab][\s-]?turnering)[\s:,-]*/i, '')
    .trim()

// Gives a tournament another stage by changing the start of its name. The rest
// of the name is kept, so "A-turnering Treningsturnering" is possible. A name
// with nothing left gets the date of the tournament instead. No stage removes
// the prefix.
export const withStage = (
  name: string | null | undefined,
  stage: TournamentStage | undefined,
  date: Date
) => {
  const rest = stripStage(name)
  if (!stage) return rest || 'Tournament'
  return rest
    ? `${STAGE_PREFIX[stage]} ${rest}`
    : suggestTournamentName(stage, date)
}
