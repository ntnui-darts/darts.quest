// Matches names written in a file to the users of the app. Pure logic.

export type NamedUser = { id: string; name: string }

// "Mikkel "Flexnes" Nes" and "Mikkel Nes" are the same name. Nicknames in
// quotes and notes in brackets are dropped, so are accents and punctuation.
export const normalizeName = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/"[^"]*"/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^\p{L}\s]/gu, ' ')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .join(' ')

const only = <T>(items: T[]): T | undefined =>
  items.length == 1 ? items[0] : undefined

// Finds the user for a name, or undefined if there is none or it is unclear.
// In order: the alias list, the same full name, the same first and last name,
// and for a single name the one user with that first name. `aliases` maps a
// name in the file to the name of the user, for the ones that do not match.
export const matchUserId = (
  name: string,
  users: NamedUser[],
  aliases: Record<string, string> = {}
): string | undefined => {
  const wanted = normalizeName(aliases[name] ?? name)
  if (!wanted) return undefined
  const tokens = wanted.split(' ')
  const known = users.map((user) => ({
    id: user.id,
    full: normalizeName(user.name),
    tokens: normalizeName(user.name).split(' '),
  }))

  const exact = only(known.filter((u) => u.full == wanted))
  if (exact) return exact.id
  if (known.some((u) => u.full == wanted)) return undefined

  if (tokens.length >= 2) {
    const first = tokens[0]
    const last = tokens.at(-1)
    const sameFirstAndLast = only(
      known.filter(
        (u) =>
          u.tokens.length >= 2 &&
          u.tokens[0] == first &&
          u.tokens.at(-1) == last
      )
    )
    if (sameFirstAndLast) return sameFirstAndLast.id
    // A user who only has a first name in the app.
    return only(
      known.filter((u) => u.tokens.length == 1 && u.tokens[0] == first)
    )?.id
  }
  return only(known.filter((u) => u.tokens[0] == tokens[0]))?.id
}
