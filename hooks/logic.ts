// When to stop and when to go on, with no input or output of its own.
import { around } from './times'
import type { Around, Moment, Place } from './times'

export type Answer = 'prayed' | 'skipped'

export type Config = Place & {
  city: string
  /** Minutes a break waits for an answer; 0 waits until the next prayer. */
  wait: number
  /** When it was set up: nothing before this is asked about. */
  since: number
  /** Guess a feeling from what is typed. */
  guess?: boolean
  /** Really hold work at prayer time. Without it a break is a reminder only. */
  hold?: boolean
}

/** A break can still begin this long after its time (a computer waking up). */
export const LATE = 30 * 60_000

export type Decision = Around & {
  /** break: it is prayer time. ask: the time passed unanswered. */
  phase: 'work' | 'break' | 'ask'
  /** The break has not begun yet anywhere: write down that it does now. */
  begins: boolean
}

export function decide(
  config: Config,
  now: number,
  answer: Answer | undefined,
  startedAt: number | undefined,
  known?: Around,
): Decision {
  const where = known ?? around(config, now)
  const { last } = where
  const is = (phase: Decision['phase'], begins = false): Decision => ({ ...where, phase, begins })

  if (answer !== undefined || last.at < config.since) return is('work')
  if (startedAt === undefined) return now - last.at <= LATE ? is('break', true) : is('ask')

  // A clock set back must not stretch a break.
  const waited = now - startedAt
  const isOver = config.wait > 0 && Math.abs(waited) >= config.wait * 60_000
  return is(isOver ? 'ask' : 'break')
}

/** Checks what came out of the store: a damaged value counts as no setup. */
export function readConfig(value: unknown): Config | null {
  const c = value as Config | null | undefined
  if (typeof c !== 'object' || c === null) return null
  const isNumber = (n: unknown) => typeof n === 'number' && Number.isFinite(n)
  if (!isNumber(c.lat) || !isNumber(c.lon) || !isNumber(c.wait) || !isNumber(c.since)) return null
  if (typeof c.tz !== 'string' || typeof c.method !== 'string' || typeof c.city !== 'string') return null
  if (c.asr !== 1 && c.asr !== 2) return null
  if (typeof c.adjust !== 'object' || c.adjust === null || !Object.values(c.adjust).every(isNumber)) return null
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: c.tz })
  } catch {
    return null
  }
  return c
}

export function untilText(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000))
  if (minutes < 60) return `in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return `in ${hours} h${rest ? ` ${rest} min` : ''}`
}

export function marks(
  today: readonly Moment[],
  now: number,
  answers: Readonly<Record<string, Answer | undefined>>,
  current: string | null,
): ('' | 'done' | 'next')[] {
  const pointed = current ?? today.find(m => m.at > now)?.key
  // Only a prayer the person said they prayed is shown as done.
  return today.map(m => (m.key === pointed ? 'next' : answers[m.key] === 'prayed' ? 'done' : ''))
}

const many = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

const both = (sessions: number, agents: number) =>
  [sessions > 0 ? many(sessions, 'session') : '', agents > 0 ? many(agents, 'agent') : ''].filter(Boolean).join(' and ')

export function countText(sessions: number, agents: number, open: number): string {
  if (sessions + agents > 0) return `${both(sessions, agents)} working`
  return open > 0 ? `${many(open, 'session')} open, all resting` : 'Nothing is running'
}

export function stoppedText(sessions: number, agents: number, name: string): string {
  if (sessions + agents === 0) return `It is time for ${name}`
  if (sessions + agents === 1) return `Your ${sessions ? 'session' : 'agent'} has stopped`
  return `Your ${both(sessions, agents)} have stopped`
}

/** A reminder's second line. It says what is true: the work goes on. */
export function keepWorkingText(sessions: number, agents: number): string {
  if (sessions + agents === 0) return "Your agents can't pray for you. This one is yours."
  if (sessions + agents === 1) return `Your ${sessions ? 'session' : 'agent'} can't pray for you. It'll keep working.`
  return `Your ${both(sessions, agents)} can't pray for you. They'll keep working.`
}

/** Said in a break about what the plugin cannot stop. */
export function elsewhereText(elsewhere: number): string {
  return elsewhere === 0 ? '' : `${elsewhere} more still working, in sessions without Salah Break.`
}

/** A command that runs tests, for offering a dua when one fails. */
export function isTestCommand(command: string): boolean {
  return /(^|[\s;&|/])(jest|vitest|pytest|mocha|playwright|rspec|phpunit|ctest)\b|\b(npm|pnpm|yarn|bun|deno|cargo|go|dotnet|mvn|gradle|gradlew|make|flutter|plugin)\s+(run\s+)?test\b/.test(command)
}
