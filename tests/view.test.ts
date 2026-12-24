import { describe, expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { isTestCommand } from '../hooks/logic'
import { layout, seats } from '../hooks/scene'
import { BAND, CONFIG, DAY, MAGHRIB, MINUTE, PANE, world } from './world'

const KEY = '2026-12-23:maghrib'
const START = { cwd: '/', surface: 'desktop', isInteractive: false } as const
const bash = ($: Engine, command: string) => $.tool.call({ tool: 'Bash', command })
const type = ($: Engine, text: string, extra: object = {}) =>
  $.prompt.submit({ text, wait: false, origin: { kind: 'composer' }, ...extra } as never)
const run = ($: Engine, command: string, args = '') =>
  $.command.run({ command, args, origin: { kind: 'composer' }, presentation: {} } as never)

describe('prayed, skipped and the demo', () => {
  test('only a prayed prayer is shown as done, and the times roll on', { timeoutMs: 20_000 }, async ($, on) => {
    const { clock } = world(on, { now: MAGHRIB })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' } as never) as any
    expect((await ui.find({ type: 'Svg' })).props.alt).not.toContain('Maghrib 4:47 pm, prayed')
    await ui.press({ key: 'skip' })
    await clock.settle()
    expect((await ui.find({ type: 'Svg' })).props.alt).not.toContain('prayed')
    expect(await ui.find({ type: 'Text', text: /Skipped\. Next is Isha/ })).toBeDefined()
    await clock.set(DAY[4]!.at + 1000)
    await clock.advance(6_000)
    expect(await ui.find({ type: 'Text', text: /It is time for Isha/ })).toBeDefined()
    await ui.press({ key: 'prayed' })
    await clock.settle()
    expect((await ui.find({ type: 'Svg' })).props.alt).toMatch(/Isha [\d:]+ pm, prayed/)
    expect(await ui.find({ type: 'Text', text: /Welcome back\. Next is Fajr/ })).toBeDefined()
    await ui.unmount()
  })

  test('the demo stops 15 stars, holds this session and saves no prayer', async ($, on) => {
    const { clock, log, disk } = world(on, { now: MAGHRIB - 90 * MINUTE, store: { config: CONFIG } })
    await $.session.start(START)
    const said = (await run($, 'salah-demo')) as { text?: string }
    expect(said.text).toContain('Demo')
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' } as never) as any
    expect(await ui.find({ type: 'Text', text: '15 agents working' })).toBeDefined()
    await clock.advance(5_000)
    expect(await ui.find({ type: 'Text', text: 'Your 15 agents have stopped' })).toBeDefined()
    expect(await ui.find({ text: /demo/i })).toBeUndefined()
    const held = bash($, 'step')
    await clock.advance(MINUTE)
    expect(log.ran).toEqual([])
    await ui.press({ key: 'prayed' })
    await clock.settle()
    await held
    expect(await ui.find({ type: 'Text', text: '15 agents working' })).toBeDefined()
    expect([...disk.keys()].filter(k => /^(answer|start):/.test(k))).toEqual([])
    await ui.unmount()
  })

  test('a real prayer comes before the demo', async ($, on) => {
    const { clock } = world(on, { now: MAGHRIB - 2 * MINUTE, agents: 3 })
    await $.session.start(START)
    await run($, 'salah-demo', 'asr')
    await clock.advance(3 * MINUTE)
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' } as never) as any
    expect(await ui.find({ type: 'Text', text: 'Your 3 agents have stopped' })).toBeDefined()
    await ui.unmount()
  })
})

describe('what is drawn', () => {
  for (const [agents, words] of [[0, '1 session open, all resting'], [1, '1 agent working'], [4, '4 agents working'], [23, '23 agents working']] as const)
    test(`${agents} agents`, async ($, on) => {
      world(on, { now: MAGHRIB - 60 * MINUTE, agents })
      await $.session.start(START)
      for (const surface of ['desktop', 'terminal', 'vscode', 'mobile'] as const) {
        const ui = await $.ui.mount({ ...PANE, surface } as never) as any
        expect(await ui.find({ type: 'Text', text: words })).toBeDefined()
        if (surface !== 'terminal') {
          const scene = (await ui.findAll({ type: 'Svg' }))[1].props.source as string
          expect(scene.split('class="agent').length - 1).toBe(Math.min(agents || 1, 15))
          expect(scene.length).toBeLessThan(131072)
        }
        await ui.unmount()
      }
    })

  test('the strip shows when the panel is closed, with its buttons at prayer time', async ($, on) => {
    const { clock } = world(on, { now: MAGHRIB - MINUTE, agents: 15 })
    await $.session.start(START)
    for (const surface of ['desktop', 'terminal'] as const) {
      const ui = await $.ui.mount({ ...BAND, surface } as never) as any
      if (surface === 'desktop') {
        expect(await ui.find({ text: /Maghrib in 1 minute/ })).toBeDefined()
        await clock.advance(MINUTE + 6_000)
      }
      expect(await ui.find({ text: /Maghrib\. Your turn/ })).toBeDefined()
      expect(await ui.find({ type: 'Button', key: 'prayed' })).toBeDefined()
      expect(await ui.find({ type: 'Button', key: 'skip' })).toBeDefined()
      await ui.unmount()
    }
  })

  const OTHERS = [
    { id: 's2', name: 'Games', status: 'busy', agents: [[5, false], [120, false], [30, true], [4000, false]] as [number, boolean][] },
    { id: 's3', name: 'Client work', status: 'busy' },
    { id: 's4', name: 'Crashed', status: 'busy', quiet: 90_000 },
    { id: 's5', name: 'Resting', status: 'idle' },
  ]
  test('back to the strip: it returns, from the small and from the big view', async ($, on) => {
    const opened: string[] = []
    const { clock } = world(on, { now: MAGHRIB - 60 * MINUTE })
    ;(on as any)('ui.close', () => (opened.push('close'), { value: undefined }))
    await $.session.start(START)
    for (const placement of ['dock', 'full']) {
      await run($, 'salah')
      const strip = await $.ui.mount({ ...BAND, surface: 'desktop' } as never) as any
      expect(await strip.find({ type: 'Button', key: 'open' })).toBeUndefined()
      const ui = await $.ui.mount({ ...PANE, surface: 'desktop', props: { ...PANE.props, placement } } as never) as any
      const pressed = ui.press({ key: placement === 'full' ? 'cross' : 'close' })
      await clock.advance(1_000)
      await pressed
      expect(await strip.find({ type: 'Button', key: 'open' }), placement).toBeDefined()
      await ui.unmount()
      await strip.unmount()
    }
    expect(opened).toEqual(['close', 'close'])
  })

  test('the strip returns by itself when the panel closed unheard', async ($, on) => {
    const { clock } = world(on, { now: MAGHRIB - 60 * MINUTE })
    await $.session.start(START)
    await run($, 'salah')
    const strip = await $.ui.mount({ ...BAND, surface: 'desktop' } as never) as any
    expect(await strip.find({ type: 'Button', key: 'open' })).toBeUndefined()
    await clock.advance(6_000)
    expect(await strip.find({ type: 'Button', key: 'open' })).toBeDefined()
    await strip.unmount()
  })

  test('a guess is offered, a tap wins over it, and the setting turns it off', async ($, on) => {
    const { disk } = world(on, { now: MAGHRIB - 60 * MINUTE })
    await $.session.start(START)
    const say = (text: string) => $.prompt.submit({ text, wait: false, origin: { kind: 'composer' } } as never)
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' } as never) as any
    await say('this is terrible, you did a bad job')
    expect(await ui.find({ type: 'Text', text: /You sound frustrated/ })).toBeDefined()
    await ui.press({ key: 'feel:sad' })
    expect(await ui.find({ type: 'Text', text: 'For how you feel now' })).toBeDefined()
    await say('perfect, thank you')
    expect(await ui.find({ type: 'Text', text: /Good news/ })).toBeUndefined()
    // The button offers another one that fits.
    const first = (await ui.findAll({ type: 'Svg' }))[2].props.alt
    await ui.press({ key: 'another' })
    expect((await ui.findAll({ type: 'Svg' }))[2].props.alt).not.toBe(first)
    await ui.press({ key: 'feel:sad' })
    disk.set('config', { ...CONFIG, guess: false })
    await say('this is terrible, you did a bad job')
    expect(await ui.find({ type: 'Text', text: 'Dua for today' })).toBeDefined()
    // Only the feeling is kept, never the words.
    expect(JSON.stringify([...disk])).not.toContain('terrible')
    await ui.unmount()
  })

  test('counts every session and its running agents, not finished, old or crashed ones', async ($, on) => {
    world(on, { now: MAGHRIB - 60 * MINUTE, others: OTHERS })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' } as never) as any
    expect(await ui.find({ type: 'Text', text: '2 sessions and 2 agents working' })).toBeDefined()
    // Names stay out of sight until asked for, so that filming is safe.
    expect(await ui.find({ type: 'Text', text: 'Games' })).toBeUndefined()
    await ui.press({ key: 'list' })
    expect(await ui.find({ type: 'Text', text: 'Games' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: 'Crashed' })).toBeUndefined()
    await ui.unmount()
  })

  test('with nothing working, the open sessions rest', async ($, on) => {
    world(on, { now: MAGHRIB - 60 * MINUTE, others: OTHERS.map(o => ({ ...o, status: 'idle' })) })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' } as never) as any
    expect(await ui.find({ type: 'Text', text: '5 sessions open, all resting' })).toBeDefined()
    await ui.unmount()
  })

  test('a break never says a session without the plugin has stopped', async ($, on) => {
    world(on, { now: MAGHRIB + MINUTE, others: OTHERS, store: { config: CONFIG, 'here:s3': MAGHRIB } })
    await $.session.start(START)
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' } as never) as any
    expect(await ui.find({ type: 'Text', text: 'Your session has stopped' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^3 more still working/ })).toBeDefined()
    await ui.unmount()
  })

  test('every number of agents: that many stars, inside the picture, none touching', () => {
    for (let n = 0; n <= 20; n++) {
      const { tile, home } = layout(Math.min(n, 15))
      expect(home).toHaveLength(Math.min(n, 15))
      home.forEach(([x, y], i) => {
        expect(x - tile / 2 >= -0.5 && x + tile / 2 <= 460.5 && y - tile / 2 >= 40 && y + tile / 2 <= 350, `${n} fits`).toBe(true)
        for (const [ox, oy] of home.slice(i + 1)) expect(Math.hypot(x - ox, y - oy)).toBeGreaterThan(tile * 0.99)
      })
      expect(new Set(seats(home)).size, `${n} seats`).toBe(home.length)
      if (n > 1 && n <= 9) expect(tile).toBeGreaterThan(layout(15).tile)
    }
  })

  test('the strip carries the dua and opens the panel; the demo takes a number', async ($, on) => {
    const { clock } = world(on, { now: MAGHRIB - 60 * MINUTE })
    await $.session.start(START)
    const strip = await $.ui.mount({ ...BAND, surface: 'desktop' } as never) as any
    expect((await strip.findAll({ type: 'Svg' }))).toHaveLength(2)
    expect(await strip.find({ type: 'Text', text: /Sahih|Sunan|Quran|Jami/ })).toBeDefined()
    expect(JSON.stringify(await strip.drawn())).not.toContain('backgroundColor')
    await strip.press({ key: 'open' })
    await strip.unmount()
    await run($, 'salah-demo', '3 asr')
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' } as never) as any
    expect(await ui.find({ type: 'Text', text: '3 agents working' })).toBeDefined()
    await clock.advance(5_000)
    expect(await ui.find({ type: 'Text', text: 'Your 3 agents have stopped' })).toBeDefined()
    expect(await ui.find({ type: 'Button', key: 'size' })).toBeDefined()
    await ui.unmount()
  })

  test('setup by command and in the panel', async ($, on) => {
    const { clock } = world(on, { now: MAGHRIB - 60 * MINUTE, store: {} })
    await $.session.start(START)
    expect(((await run($, 'salah-setup', 'nowhere at all')) as any).text).toContain('not in the city list')
    expect(((await run($, 'salah-setup', 'mississauga')) as any).text).toContain('Maghrib 4:4')
    await run($, 'salah-setup')
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' } as never) as any
    await ui.input({ key: 'city', text: 'karachi' })
    await ui.select({ key: 'asr', value: '2' })
    await ui.press({ key: 'more:fajr' })
    expect(await ui.find({ type: 'Text', text: /Fajr .*\(\+1\)/ })).toBeDefined()
    await ui.press({ key: 'save' })
    await clock.settle()
    expect(await ui.find({ type: 'Text', text: 'Dua for today' })).toBeDefined()
    await ui.unmount()
  })

  test('a failed test offers the "Stuck" dua', async ($, on) => {
    world(on, { now: MAGHRIB - 60 * MINUTE })
    await $.session.start(START)
    await bash($, 'npm test')
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' } as never) as any
    expect(await ui.find({ type: 'Text', text: /A test just failed/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: 'Sahih Ibn Hibban 974' })).toBeDefined()
    await ui.unmount()
  })

  test('which commands count as tests', () => {
    expect(['npm test', 'npx vitest run', 'pytest -q', 'cd a && pnpm run test'].map(isTestCommand)).toEqual([true, true, true, true])
    expect(['ls', 'cat latest.txt', 'git commit -m "test"'].map(isTestCommand)).toEqual([false, false, false])
  })
})
