import {
  buildRecapPosters,
  placeNumbers,
  RecapRow,
} from '@/functions/recapPoster'
import { expect, test } from 'vitest'

const row = (
  id: string,
  points: number,
  wins = 0,
  finals = 0,
  semis = 0
): RecapRow => ({ id, points, wins, finals, semis, tournaments: 3 })

const info = {
  title: 'Autumn 2026',
  subtitle: 'A-turnering and B-turnering',
  name: (id: string) => (id == 'x' ? 'Lisa <b>Brandt</b> & "Co"' : id),
}

test('places are shared by players with the same results', () => {
  const rows = [
    row('a', 20, 5),
    row('b', 20, 5),
    row('c', 15, 3),
    row('d', 15, 2),
  ]
  expect(placeNumbers(rows)).toEqual([1, 1, 3, 4])
  expect(placeNumbers([])).toEqual([])
})

test('nobody in the table gives no pictures', () => {
  expect(buildRecapPosters(info, [])).toEqual([])
  expect(
    buildRecapPosters(info, [], [{ title: 't', winners: ['a'], value: '1' }])
  ).toEqual([])
})

test('one picture for the table, a second one when there are awards', () => {
  const rows = [row('a', 4.5, 1), row('b', 3)]
  const one = buildRecapPosters(info, rows)
  expect(one.length).toBe(1)
  expect(one[0].includes('1 / 1')).toBe(true)
  expect(one[0].includes('4.5')).toBe(true)

  const two = buildRecapPosters(info, rows, [
    { title: 'Best average', winners: ['a'], value: '58.3' },
  ])
  expect(two.length).toBe(2)
  expect(two[0].includes('1 / 2')).toBe(true)
  expect(two[1].includes('2 / 2')).toBe(true)
  expect(two[1].includes('Best average')).toBe(true)
  expect(two[1].includes('58.3')).toBe(true)
})

test('text from the data cannot break the picture', () => {
  const pages = buildRecapPosters(
    { ...info, title: '<script>x</script>' },
    [row('x', 3, 1)],
    [{ title: 'A <b>', winners: ['x'], value: '<i>' }]
  )
  for (const page of pages) {
    expect(page.includes('<script>')).toBe(false)
    expect(page.includes('<b>Brandt')).toBe(false)
    expect(page.includes('<i>')).toBe(false)
  }
  expect(
    pages[0].includes('Lisa &lt;b&gt;Brandt&lt;/b&gt; &amp; &quot;Co&quot;')
  ).toBe(true)
})

test('only the ten best are listed, with a note about the rest', () => {
  const rows = Array.from({ length: 13 }, (_, i) => row(`p${i}`, 30 - i, 1))
  const [page] = buildRecapPosters(info, rows)
  expect(page.includes('p9')).toBe(true)
  expect(page.includes('>p10<')).toBe(false)
  expect(page.includes('and 3 more')).toBe(true)
})

test('a shared first place shares the crown card', () => {
  const [page] = buildRecapPosters(info, [
    row('a', 20, 5),
    row('b', 20, 5),
    row('c', 1),
  ])
  expect(page.includes('a &amp; b')).toBe(true)
})

test('everyone who ties is named, never "and N more"', () => {
  const names = ['Simon', 'Anna', 'Per', 'Kari', 'Ola', 'Eva']
  const [, page] = buildRecapPosters(
    info,
    [row('a', 3, 1)],
    [{ title: 'Most tournaments', winners: names, value: '9' }]
  )
  for (const n of names) expect(page.includes(n)).toBe(true)
  expect(page.includes('+')).toBe(false)
  expect(page.includes('Simon, Anna, Per, Kari, Ola &amp; Eva')).toBe(true)

  const [lead] = buildRecapPosters(
    info,
    names.map((n) => row(n, 20, 5))
  )
  for (const n of names) expect(lead.includes(n)).toBe(true)
})
