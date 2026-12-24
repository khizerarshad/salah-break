import { describe, expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { decide, isTestCommand } from '../hooks/logic'
import { BAND, CONFIG, REMINDER, DAY, MAGHRIB, MINUTE, PANE, world } from './world'

const KEY = '2026-12-23:maghrib'
const START = { cwd: '/', surface: 'desktop', isInteractive: false } as const
const bash = ($: Engine, command: string) => $.tool.call({ tool: 'Bash', command })
const type = ($: Engine, text: string, extra: object = {}) =>
  $.prompt.submit({ text, wait: false, origin: { kind: 'composer' }, ...extra } as never)
const run = ($: Engine, command: string, args = '') =>
  $.command.run({ command, args, origin: { kind: 'composer' }, presentation: {} } as never)

describe('the decision', () => {
  test('begins on time and soon after, asks when late, rests when answered', () => {
    expect(decide(CONFIG, MAGHRIB - 1000, undefined, undefined).last.prayer).toBe('asr')
    expect(decide(CONFIG, MAGHRIB, undefined, undefined)).toMatchObject({ phase: 'break', begins: true })
    // The computer slept through it: 25 minutes late still stops, 2 hours late does not.
    expect(decide(CONFIG, MAGHRIB + 25 * MINUTE, undefined, undefined).phase).toBe('break')
    expect(decide(CONFIG, MAGHRIB + 60 * MINUTE, undefined, undefined).phase).toBe('ask')
    for (const answer of ['prayed', 'skipped'] as const)
      expect(decide(CONFIG, MAGHRIB + MINUTE, answer, MAGHRIB).phase).toBe('work')
  })
  test('ends by itself, even if the clock is set back', () => {
    expect(decide(CONFIG, MAGHRIB + 29 * MINUTE, undefined, MAGHRIB).phase).toBe('break')
    expect(decide(CONFIG, MAGHRIB + 30 * MINUTE, undefined, MAGHRIB).phase).toBe('ask')
    expect(decide(CONFIG, MAGHRIB + MINUTE, undefined, MAGHRIB + 300 * MINUTE).phase).toBe('ask')
  })
  test('"wait until I answer" still ends at the next prayer', () => {
    const c = { ...CONFIG, wait: 0 }
    expect(decide(c, DAY[4]!.at - 1000, undefined, MAGHRIB).phase).toBe('break')
    expect(decide(c, DAY[4]!.at, undefined, undefined).last.prayer).toBe('isha')
  })
  test('nothing before the setup is asked about', () => {
    expect(decide({ ...CONFIG, since: MAGHRIB + 1 }, MAGHRIB + MINUTE, undefined, undefined).phase).toBe('work')
  })
})

describe('the usual way: a reminder, and work goes on', () => {
  test('steps and prompts never wait, through the whole break', async ($, on) => {
    const { clock, log, disk } = world(on, { now: MAGHRIB - MINUTE, store: { config: REMINDER }, agents: 6 })
    await $.session.start(START)
    for (const at of [0, 2, 10, 25]) {
      await clock.set(MAGHRIB + at * MINUTE + 6_000)
      await bash($, `step ${at}`)
      await type($, `prompt ${at}`)
    }
    expect(log.ran).toHaveLength(4)
    expect(log.prompts).toHaveLength(4)
    expect(disk.has('prompt:s1')).toBe(false)
    // The person is told once, and told the truth.
    expect(log.told).toEqual(['Time for Maghrib. Your agents will keep working.'])
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' } as never) as any
    expect(await ui.find({ type: 'Text', text: 'Time for Maghrib' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /6 agents can't pray for you\. They'll keep working/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /stopped|wait/ })).toBeUndefined()
    await ui.press({ key: 'prayed' })
    await clock.settle()
    expect(disk.get(`answer:${KEY}`)).toBe('prayed')
    await ui.unmount()
  })

  test('the demo does not hold work either', async ($, on) => {
    const { clock, log } = world(on, { now: MAGHRIB - 60 * MINUTE, store: { config: REMINDER } })
    await $.session.start(START)
    await run($, 'salah-demo')
    await clock.advance(6_000)
    await bash($, 'step')
    expect(log.ran).toEqual(['step'])
  })
})

describe('the real pause, when asked for', () => {
  test('a running step finishes, a new one waits, "I prayed" lets it go on', { timeoutMs: 20_000 }, async ($, on) => {
    const { clock, log } = world(on, { now: MAGHRIB - MINUTE })
    await $.session.start(START)
    await bash($, 'before')
    await clock.advance(2 * MINUTE)
    const held = bash($, 'after')
    await clock.advance(MINUTE)
    expect(log.ran).toEqual(['before'])
    await run($, 'salah-prayed')
    await clock.settle()
    await held
    expect(log.ran).toEqual(['before', 'after'])
    await bash($, 'later')
    expect(log.ran).toHaveLength(3)
  })

  test('a typed prompt is kept, never blocks the queue, and is sent by itself', { timeoutMs: 20_000 }, async ($, on) => {
    const { clock, log, disk } = world(on, { now: MAGHRIB + MINUTE })
    await $.session.start(START)
    // Answered at once, so that a command typed next is not stuck behind it.
    expect(((await type($, 'build the level pack')) as any).drop).toContain('saved')
    await type($, 'and test it')
    expect(disk.get('prompt:s1')).toEqual(['build the level pack', 'and test it'])
    await clock.advance(MINUTE)
    expect(log.prompts).toEqual([])
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' } as never) as any
    expect(await ui.find({ type: 'Text', text: /Your message is saved/ })).toBeDefined()
    await ui.press({ key: 'skip' })
    await clock.advance(1_000)
    expect(log.prompts).toEqual(['build the level pack\n\nand test it'])
    expect(disk.has('prompt:s1')).toBe(false)
    await clock.advance(MINUTE)
    expect([log.prompts.length, log.filled.length]).toEqual([1, 0])
    await ui.unmount()
  })

  test('a kept prompt is also sent when the break ends by itself', { timeoutMs: 20_000 }, async ($, on) => {
    const { clock, log } = world(on, { now: MAGHRIB + MINUTE, store: { config: { ...CONFIG, wait: 5 } } })
    await $.session.start(START)
    await type($, 'hello')
    await clock.advance(7 * MINUTE)
    expect(log.prompts).toEqual(['hello'])
  })

  test('a prompt with a picture goes in whole; only its steps wait', async ($, on) => {
    const { log } = world(on, { now: MAGHRIB + MINUTE })
    await $.session.start(START)
    await type($, 'look at this', { attachments: [{ type: 'image' }] })
    expect(log.prompts).toEqual(['look at this'])
  })

  test('commands and machine messages pass during a break', async ($, on) => {
    const { log } = world(on, { now: MAGHRIB + MINUTE })
    await $.session.start(START)
    await type($, '/review', { command: { name: 'review', args: '' } })
    await type($, 'agent done', { origin: { kind: 'task-notification' } })
    expect(log.prompts).toEqual(['/review', 'agent done'])
  })

  test('with no answer, work goes on by itself and the prayer is not marked', { timeoutMs: 40_000 }, async ($, on) => {
    const { clock, log } = world(on, { now: MAGHRIB })
    await $.session.start(START)
    const held = bash($, 'step')
    await clock.advance(29 * MINUTE)
    expect(log.ran).toEqual([])
    await clock.advance(2 * MINUTE)
    await held
    expect(log.ran).toEqual(['step'])
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' } as never) as any
    expect(await ui.find({ type: 'Text', text: /Did you pray Maghrib/ })).toBeDefined()
    await ui.unmount()
  })

  test('/salah-off frees everything at once', async ($, on) => {
    const { clock, log } = world(on, { now: MAGHRIB })
    await $.session.start(START)
    const held = bash($, 'step')
    await clock.settle()
    await run($, 'salah-off')
    await clock.settle()
    await held
    expect(log.ran).toEqual(['step'])
  })

  test('an answer given in another session frees this one', async ($, on) => {
    const { clock, log, disk } = world(on, { now: MAGHRIB })
    await $.session.start(START)
    const held = bash($, 'step')
    await clock.advance(MINUTE)
    expect(log.ran).toEqual([])
    disk.set(`answer:${KEY}`, 'prayed')
    await clock.advance(6_000)
    await held
    expect(log.ran).toEqual(['step'])
  })

  test('still held after the person switches to another session', async ($, on) => {
    const surfaces = ['desktop']
    const { clock, log } = world(on, { now: MAGHRIB - MINUTE, surfaces })
    await $.session.start(START)
    surfaces.length = 0
    await clock.advance(2 * MINUTE)
    const held = bash($, 'step')
    await clock.advance(MINUTE)
    expect(log.ran).toEqual([])
    await run($, 'salah-skip')
    await clock.settle()
    await held
    expect(log.ran).toEqual(['step'])
  })

  test('nobody at a screen: never held', async ($, on) => {
    const { log } = world(on, { now: MAGHRIB, surfaces: [] })
    await $.session.start({ cwd: '/', surface: null, isInteractive: false })
    await bash($, 'step')
    await type($, 'hello', { origin: { kind: 'sdk' } })
    expect([log.ran, log.prompts]).toEqual([['step'], ['hello']])
  })
})

describe('when things break', () => {
  for (const [name, options] of [
    ['the store cannot be read', { noStore: true }],
    ['the saved setup is damaged', { store: { config: { lat: 'x' } } }],
    ['the saved time zone is unknown', { store: { config: { ...CONFIG, tz: 'Mars/Base' } } }],
    ['there is no setup', { store: {} }],
  ] as const)
    test(`${name}: work goes on`, async ($, on) => {
      const { log } = world(on, { now: MAGHRIB, ...options })
      await $.session.start(START)
      await bash($, 'step')
      await type($, 'hello')
      expect([log.ran, log.prompts]).toEqual([['step'], ['hello']])
    })

  test('an answer that cannot be saved still frees the work', async ($, on) => {
    const { clock, log, broken } = world(on, { now: MAGHRIB })
    broken.add(`answer:${KEY}`)
    await $.session.start(START)
    const held = bash($, 'step')
    await clock.settle()
    await run($, 'salah-prayed')
    await clock.settle()
    await held
    expect(log.ran).toEqual(['step'])
  })

  test('a prompt left waiting when the app closed is put back in the box', async ($, on) => {
    const { clock, log } = world(on, {
      now: MAGHRIB + MINUTE,
      store: { config: CONFIG, 'prompt:s1': ['long message'], [`answer:${KEY}`]: 'prayed' },
    })
    await $.session.start(START)
    await clock.advance(6_000)
    expect(log.filled).toEqual(['long message'])
    await clock.advance(20_000)
    expect(log.filled).toHaveLength(1)
  })
})
