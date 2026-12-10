import { matchUserId, normalizeName } from '@/functions/playerNames'
import { expect, test } from 'vitest'

const users = [
  { id: '1', name: 'Mikkel Nes' },
  { id: '2', name: 'Ottar Welde' },
  { id: '3', name: 'Ludvik' },
  { id: '4', name: 'Leon Tongfai' },
  { id: '5', name: 'Leon Locke' },
  { id: '6', name: 'Simon Görlinger' },
  { id: '7', name: 'Jarne Ibens' },
]

test('names are normalized', () => {
  expect(normalizeName('Mikkel "Flexnes" Nes')).toBe('mikkel nes')
  expect(normalizeName('Njål (Rabdo)')).toBe('njal')
  expect(normalizeName('Håkon ??')).toBe('hakon')
  expect(normalizeName('  Simon   Görlinger ')).toBe('simon gorlinger')
})

test('same name, ignoring nicknames and accents', () => {
  expect(matchUserId('Mikkel "Flexnes" Nes', users)).toBe('1')
  expect(matchUserId('Ottar Welde', users)).toBe('2')
  expect(matchUserId('Simon Gorlinger', users)).toBe('6')
})

test('a first name matches only when it is clear', () => {
  expect(matchUserId('Jarne', users)).toBe('7')
  // Two users called Leon.
  expect(matchUserId('Leon', users)).toBeUndefined()
  expect(matchUserId('Ludvik "GAME SHOT"', users)).toBe('3')
})

test('no match for someone who is not a user', () => {
  expect(matchUserId('Rolf', users)).toBeUndefined()
  expect(matchUserId('Erik Powell', users)).toBeUndefined()
  expect(matchUserId('', users)).toBeUndefined()
})

test('the alias list wins', () => {
  expect(matchUserId('Leon', users, { Leon: 'Leon Locke' })).toBe('5')
  expect(matchUserId('Rolf', users, { Rolf: 'Ottar Welde' })).toBe('2')
})

test('two users with the same name are not guessed', () => {
  const twins = [
    { id: 'a', name: 'Ola Nordmann' },
    { id: 'b', name: 'Ola Nordmann' },
  ]
  expect(matchUserId('Ola Nordmann', twins)).toBeUndefined()
})
