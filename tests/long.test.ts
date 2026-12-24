import { expect, test } from 'claude-code/testing'

import { CONFIG, MAGHRIB } from './world'

// In real time: a hook is cut off after 40 seconds of its own time, so this
// one shows that a break outlasts that and still ends the moment it is answered.
test('a break lasts longer than the time limit of a hook', { timeoutMs: 58_000 }, async ($, on) => {
  const any = on as unknown as (event: string, ...rest: unknown[]) => void
  const later = (globalThis as any).setTimeout as (fn: () => void, ms: number) => void
  const from = Date.now()
  let answer: string | undefined
  let ranAt = 0
  any('clock.now', () => ({ value: MAGHRIB + Date.now() - from }))
  any('clock.sleep', (_: any, e: any) => new Promise(r => later(() => r({ value: undefined }), e.ms ?? 2000)))
  any('store.get', (_: any, e: any) => ({ value: e.key === 'config' ? CONFIG : e.key.startsWith('answer') ? answer : undefined }))
  any('store.set', () => ({ value: { isSet: true, version: 1 } }))
  any('session.surfaces', () => ({ value: ['desktop'] }))
  any('session.info', () => ({ value: { transcriptPath: '' } }))
  any('agent.list', () => ({ value: [] }))
  any('ui.log', () => ({ value: undefined }))
  any('tool.call', () => ((ranAt = Date.now() - from), { result: {} }))

  const held = $.tool.call({ tool: 'Bash', command: 'step' })
  await new Promise<void>(r => later(r, 46_000))
  expect(ranAt).toBe(0)
  answer = 'prayed'
  await held
  expect(ranAt).toBeGreaterThan(46_000)
  expect(ranAt).toBeLessThan(49_500)
})
