import { expect, test } from 'claude-code/testing'

import { anotherDua, DUAS, duaNow, duaOfDay, duasFor } from '../hooks/duas'
import { addSigns, FEELINGS } from '../hooks/mood'

const guess = (...texts: string[]) => {
  let tally = { at: 0, points: {} }
  let feeling: string | null = null
  texts.forEach((text, i) => {
    const heard = addSigns(tally, text, i * 60_000)
    tally = heard.tally as typeof tally
    feeling = heard.feeling ?? feeling
  })
  return feeling
}

test('reads the feeling in ordinary messages', () => {
  const cases: [string | null, ...string[]][] = [
    ['angry', 'This is still broken. Why did you change the button again?'],
    ['angry', 'you are doing a bad job'],
    ['angry', 'this looks ugly', 'still not what I asked for'],
    ['angry', "I'm very frustrated with you"],
    ['angry', 'WHY IS THIS STILL NOT WORKING, I told you already'],
    ['grateful', 'perfect, thank you!'],
    ['grateful', 'MashaAllah this is amazing'],
    ['grateful', 'love it'],
    ['sad', 'I feel really sad today'],
    ['worried', "I'm worried about the deadline"],
    ['stuck', "I'm stuck, no idea why"],
    ['wrong', 'I lost all my work'],
    // Ordinary work says nothing about a feeling.
    [null, 'Add a button to the settings page and run the tests'],
    [null, 'Fix the error in the login form, it is not working on mobile'],
    [null, 'What is the best way to publish this?'],
    [null, 'thanks'],
    [null, 'Change the text to "I am so angry"'],
    [null, 'Why does this fail?\n```\nterrible useless horrible\n```'],
    [null, 'x'.repeat(1600) + ' terrible'],
  ]
  for (const [want, ...texts] of cases) expect(guess(...texts), texts.join(' / ')).toBe(want)
})

test('turned around: not good is no thanks, not angry is not anger', () => {
  expect(guess('this is not good', 'this is not great')).toBe('angry')
  expect(guess("I'm not angry")).toBe(null)
})

test('good news clears a bad mood, and old messages fade', () => {
  expect(guess('this is terrible', 'oh perfect, thank you, it works')).toBe('grateful')
  let heard = addSigns({ at: 0, points: {} }, 'ugh', 0)
  heard = addSigns(heard.tally, 'annoying', 60 * 60_000)
  expect(heard.feeling).toBe(null)
})

test('every feeling has duas of its own, each with a source', () => {
  for (const { id } of FEELINGS) {
    expect(DUAS.some(d => d.feelings.includes(id)), id).toBe(true)
    expect(duasFor(id).every(d => d.feelings.includes(id))).toBe(true)
  }
  expect(new Set(DUAS.map(d => d.id)).size).toBe(DUAS.length)
  for (const d of DUAS) expect(d.source, d.id).toMatch(/^(Quran|Sahih|Sunan|Jami) .*\d/)
})

test('another dua: never the same one, always one that fits', () => {
  for (const feeling of [undefined, 'sad', 'worried', 'stuck'])
    for (let i = 0; i < 20; i++) {
      const now = duasFor(feeling)[0]!
      const next = anotherDua(feeling, now.id, i / 20)
      expect(next.id).not.toBe(now.id)
      expect(duasFor(feeling)).toContain(next)
    }
  // Only one fits anger: it stays.
  expect(anotherDua('angry', 'angry', 0.5).id).toBe('angry')
  expect(duaNow(undefined, '2026-12-23', '')).toBe(duaOfDay('2026-12-23'))
  expect(duaNow('sad', '2026-12-23', 'grateful').feelings).toContain('sad')
})
