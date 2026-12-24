import { mock } from 'claude-code/testing'
import type { On } from 'claude-code'

import { dayTimes } from '../hooks/times'

export const CONFIG = {
  city: 'Mississauga',
  lat: 43.589,
  lon: -79.644,
  tz: 'America/Toronto',
  method: 'isna',
  asr: 1 as const,
  wait: 30,
  // Most tests are about the real pause; REMINDER is what people get.
  hold: true,
  adjust: { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
  since: 0,
}
export const REMINDER = { ...CONFIG, hold: undefined }
export const DAY = dayTimes(CONFIG, '2026-12-23')
export const MAGHRIB = DAY[3]!.at
export const MINUTE = 60_000

/** Another open session, with its agents as [seconds since it wrote, finished]. */
export type Other = { id: string; name: string; status: string; quiet?: number; agents?: [number, boolean][] }

type Options = { now: number; store?: Record<string, unknown>; surfaces?: string[]; agents?: number; noStore?: boolean; others?: Other[] }

/** Everything beneath the plugin, answered from memory. */
export function world(on: On, { now, store = { config: CONFIG }, surfaces = ['desktop'], agents = 0, noStore, others }: Options) {
  const any = on as unknown as (event: string, ...rest: unknown[]) => void
  const log = { told: [] as string[], ran: [] as string[], prompts: [] as string[], filled: [] as string[] }
  const clock = mock.clock(on, { now })
  const disk = new Map(Object.entries(store))
  const broken = new Set<string>()
  const guard = (key: string) => {
    if (noStore || broken.has(key)) throw new Error('disk')
  }
  any('store.get', (_: unknown, e: { key: string }) => (guard(''), { value: disk.get(e.key) }))
  any('store.set', (_: unknown, e: { key: string; value: unknown; ifVersion?: number }) => {
    guard(e.key)
    const isSet = !(e.ifVersion === 0 && disk.has(e.key))
    if (isSet) disk.set(e.key, e.value)
    return { value: { isSet, version: 1 } }
  })
  any('store.delete', (_: unknown, e: { key: string }) => (guard(e.key), disk.delete(e.key), { value: undefined }))
  any('store.keys', () => (guard(''), { value: [...disk.keys()] }))
  any('session.surfaces', () => ({ value: surfaces }))
  any('session.id', () => ({ value: 's1' }))
  const HOME = 'C:/u/.claude'
  any('session.info', () => ({ value: { transcriptPath: others ? 'C:\\u\\.claude\\projects\\D--p\\s1.jsonl' : '', state: { status: 'idle' } } }))
  if (others) {
    const all: Other[] = [{ id: 's1', name: 'Mine', status: 'idle' }, ...others]
    const file = (o: Other) => JSON.stringify({ sessionId: o.id, cwd: 'D:\\p', status: o.status, name: o.name, statusUpdatedAt: now - (o.quiet ?? 0) * 1000 })
    const slash = (path: string) => path.replace(/\\/g, '/')
    const log = (o: Other) => `${HOME}/projects/D--p/${o.id}/subagents`
    any('fs.exists', (_: unknown, e: { path: string }) => ({ value: all.some(o => o.agents && log(o) === slash(e.path)) }))
    any('fs.stat', () => ({ value: { kind: 'file', size: 1, mtimeMs: 0, isLink: false } }))
    any('fs.list', (_: unknown, e: { path: string }) => ({
      value: slash(e.path) === `${HOME}/sessions`
        ? all.map((_o, i) => ({ name: `${i + 1}.json`, kind: 'file', size: 9, mtimeMs: now, isLink: false }))
        : all.find(o => log(o) === slash(e.path))!.agents!.map(([age], i) => ({ name: `agent-${i}.jsonl`, kind: 'file', size: 9, mtimeMs: now - age * 1000, isLink: false })),
    }))
    any('fs.read', (_: unknown, e: { path: string }) => {
      const session = /sessions\/(\d+)\.json$/.exec(slash(e.path))
      if (session) return { value: file(all[Number(session[1]) - 1]!) }
      const o = all.find(x => slash(e.path).startsWith(log(x)))!
      const isDone = o.agents![Number(/agent-(\d+)/.exec(slash(e.path))![1])]![1]
      return { value: `{"a":1}\n{"message":{"stop_reason":"${isDone ? 'end_turn' : 'tool_use'}"}}\n` }
    })
  }
  any('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  any('agent.list', () => ({ value: Array.from({ length: agents }, (_, i) => ({ id: `a${i}`, status: 'running' })) }))
  any('command.register', () => ({ value: { command: 'x' } }))
  any('ui.open', () => ({ value: { isPlaced: true } }))
  any('ui.panes', () => ({ value: [] }))
  any('ui.log', () => ({ value: undefined }))
  any('ui.notify', (_: unknown, e: { text: string }) => {
    log.told.push(e.text)
    return { value: { isSent: true, channel: 'client' } }
  })
  any('ui.toast', () => ({ value: undefined }))
  any('turn.start', (_: unknown, e: { turnId: string }) => ({ turnId: e.turnId }))
  any('prompt.fill', (_: unknown, e: { text: string }) => {
    log.filled.push(e.text)
    return { isFilled: true, text: e.text, cursor: 0 }
  })
  any('tool.call', (_: unknown, e: { command: string }) => {
    log.ran.push(e.command)
    if (e.command === 'npm test') return { result: 'x', isError: true, text: 'x' }
    return { result: {} }
  })
  any('prompt.submit', (_: unknown, e: { text: string }) => {
    log.prompts.push(e.text)
    return { text: e.text }
  })
  return { clock, log, disk, broken }
}

export const PANE = {
  plugin: 'salah-break',
  component: 'Pane',
  requestId: 'salah-break',
  props: {
    title: 'Salah Break',
    isFocused: false,
    bodyColumns: 40,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

export const BAND = {
  plugin: 'salah-break',
  component: 'AbovePrompt',
  requestId: 'band',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 100,
    scroll: { offset: 0, bodyRows: 10 },
    view: {},
  },
} as const
