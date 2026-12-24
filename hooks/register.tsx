import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderSurface } from 'claude-code'

import type { SalahDemo, SalahDraft, SalahFeeling, SalahView } from '../types'
import { CITIES, findCities, readCoordinates, usualMethod } from './cities'
import type { City } from './cities'
import { anotherDua, duaNow, duasFor } from './duas'
import type { Dua } from './duas'
import { countText, decide, elsewhereText, isTestCommand, keepWorkingText, marks, readConfig, stoppedText, untilText } from './logic'
import type { Answer, Config, Decision } from './logic'
import { addSigns, FEELINGS } from './mood'
import type { Tally } from './mood'
import { findRunning } from './running'
import type { Running } from './running'
import { duaSvg, INK, rowSvg, sceneSvg, timesSvg } from './scene'
import { around, clockLabel, dayTimes, civilDate, METHODS, PRAYER_ARABIC, PRAYER_NAMES, PRAYERS } from './times'
import type { Around, Prayer } from './times'

const PANE = 'salah-break'
const TICK = 5_000
/** How often the other sessions are looked at. */
const LOOK = 10_000
const DEMO_LEAD = 4_000
const DEMO_LENGTH = 30 * 60_000
const RETURNING = 60_000

const view = atom({ plugin: 'salah-break', key: 'view' } as const, null, { shape: 'view-2' })
const draft = atom({ plugin: 'salah-break', key: 'draft' } as const, null, { shape: 'draft-1' })
const isOpen = atom({ plugin: 'salah-break', key: 'isOpen' } as const, false)
const feeling = atom({ plugin: 'salah-break', key: 'feeling' } as const, null, { shape: 'feeling-1' })
/** The dua picked with "Another dua"; empty for the usual one. */
const chosen = atom({ plugin: 'salah-break', key: 'chosen' } as const, '')
const seenOnce = atom({ plugin: 'salah-break', key: 'seenOnce' } as const, false)
const isListed = atom({ plugin: 'salah-break', key: 'isListed' } as const, false)

type Now = {
  config: Config | null
  isOff: boolean
  decision: Decision | null
  now: number
}

// This session's own memory. All of it can be lost and nothing sticks.
const wakers = new Set<() => void>()
const answeredHere = new Map<string, Answer>()
let offHere: boolean | undefined
let cached: { id: string; where: Around } | undefined
let isMainBusy = false
// Not in $.state: a waiting hook would keep reading it as it was when it began.
let demo: SalahDemo | null = null
// Prompts typed during this break, sent when it ends.
let kept: string[] = []
let isSending = false
// Whether a copy on disk may be waiting from before this session was opened.
let hasLeftover = true
let returned: { at: number; note: string } | undefined
let frozen: { key: string; counts: Counts } | undefined
let lastLook: { at: number; running: Running | null } | undefined
let lastHello = 0
let wasSeen = false
let tally: Tally = { at: 0, points: {} }

const wakeAll = () => {
  for (const wake of [...wakers]) wake()
}

const look = async ($: EngineInterface): Promise<Now> => {
  const now = await $.clock.now()
  const [stored, off] = await Promise.all([$.store.get('config'), $.store.get('off')])
  const config = readConfig(stored)
  const isOff = offHere ?? off === true
  if (config === null || isOff) return { config, isOff, decision: null, now }

  const id = JSON.stringify(config)
  if (cached?.id !== id || now < cached.where.last.at || now >= cached.where.next.at) {
    cached = { id, where: around(config, now) }
  }
  const { key } = cached.where.last
  const [answer, startedAt] = await Promise.all([$.store.get(`answer:${key}`), $.store.get(`start:${key}`)])
  return {
    config,
    isOff,
    now,
    decision: decide(
      config,
      now,
      answeredHere.get(key) ?? (answer === 'prayed' || answer === 'skipped' ? answer : undefined),
      typeof startedAt === 'number' ? startedAt : undefined,
      cached.where,
    ),
  }
}

const demoPhase = (d: SalahDemo | null, now: number): 'none' | 'work' | 'break' => {
  if (d === null || now > d.startsAt + DEMO_LENGTH || now < d.startsAt - DEMO_LEAD - 1000) return 'none'
  return d.answer === undefined && now >= d.startsAt ? 'break' : 'work'
}

/**
 * Whether a person has this session. A window that showed it once is enough:
 * the app stops drawing a session as soon as another one is in front. A run
 * that never had a window (a script) has nobody to answer, and is never held.
 */
const isAttended = async ($: EngineInterface) => {
  if (wasSeen) return true
  wasSeen = (await $.session.surfaces()).length > 0 || (await read($, seenOnce))
  return wasSeen
}

/** Kept for a reload of the plugin, which forgets `wasSeen`. */
const rememberSeen = async ($: EngineInterface) => {
  if ((await isAttended($)) && !(await read($, seenOnce))) await update($, seenOnce, () => true)
}

/** Marks the start of a break that is due, and reminds the person once. */
const beginBreak = async ($: EngineInterface) => {
  if (!(await isAttended($))) return
  const { decision, now, config } = await look($)
  if (decision?.phase !== 'break' || !decision.begins) return
  // The first session to notice sets the start for all of them, and tells.
  const { isSet } = await $.store.set(`start:${decision.last.key}`, now, { ifVersion: 0 })
  if (!isSet) return
  const name = PRAYER_NAMES[decision.last.prayer]
  await $.ui
    .notify(config?.hold ? `Time for ${name}. Your agents wait for you.` : `Time for ${name}. Your agents will keep working.`, {
      title: 'Salah Break',
    })
    .catch(() => {})
}

/**
 * Whether work waits right now. Only if the person asked for that in Settings:
 * a break is a reminder, and the agents keep working through it. Any trouble
 * finding out means work does not wait.
 */
const isHeld = async ($: EngineInterface): Promise<boolean> => {
  try {
    if (!(await isAttended($))) return false
    const seen = await look($)
    if (seen.config?.hold !== true) return false
    return seen.decision?.phase === 'break' || demoPhase(demo, seen.now) === 'break'
  } catch {
    return false
  }
}

/** Resolves when work may go on, or when the person pressed Stop. */
const hold = async ($: EngineInterface, signal: AbortSignal) => {
  for (let i = 0; !signal.aborted && (await isHeld($)); i++) {
    if (i === 0) await refresh($)
    await $.salahBreak.wait({ ms: i < 30 ? 2_000 : 5_000 })
  }
}

type Counts = Pick<SalahView, 'sessions' | 'agents' | 'elsewhere' | 'open' | 'list'>

const NOBODY: Counts = { sessions: 0, agents: 0, elsewhere: 0, open: 0, list: [] }

/** Tells the other sessions that this one stops at prayer time too. */
const sayHello = async ($: EngineInterface, now: number) => {
  if (now - lastHello < 60_000 || !(await isAttended($))) return
  lastHello = now
  await $.store.set(`here:${await $.session.id()}`, now)
}

const withPlugin = async ($: EngineInterface, now: number): Promise<Set<string>> => {
  const found = new Set<string>()
  for (const key of await $.store.keys()) {
    if (!key.startsWith('here:')) continue
    const at = Number(await $.store.get(key))
    if (now - at < 3 * 60_000) found.add(key.slice(5))
    else if (now - at > 86_400_000) await $.store.delete(key)
  }
  return found
}

/** Everything at work on this computer; at the least, this session's own. */
const count = async ($: EngineInterface, now: number): Promise<Counts> => {
  const own = (await $.agent.list()).filter(a => a.status === 'running' || a.status === 'waiting').length
  if (lastLook === undefined || now - lastLook.at >= LOOK || now < lastLook.at) {
    const running = await (async () => findRunning($, now, own, isMainBusy, await withPlugin($, now)))().catch(error => {
      $.ui.log(`salah-break: could not look at other sessions: ${String(error)}`, { to: 'debug' })
      return null
    })
    lastLook = { at: now, running }
  }
  const { running } = lastLook
  if (running === null) {
    const isBusy = isMainBusy || (own === 0 && (await $.session.info()).state?.status === 'busy')
    return { ...NOBODY, sessions: isBusy ? 1 : 0, agents: own, open: 1 }
  }
  const agents = running.busy.reduce((sum, s) => sum + s.agents, 0)
  const elsewhere = running.busy.filter(s => !s.isWith).reduce((sum, s) => sum + 1 + s.agents, 0)
  return {
    sessions: running.busy.length,
    agents,
    elsewhere,
    open: running.open,
    list: running.busy.map(s => ({ name: s.name, agents: s.agents })),
  }
}

/** What a break really stops: not the sessions without Salah Break. */
const stopping = (all: Counts): Counts => {
  const busy = lastLook?.running?.busy.filter(s => s.isWith)
  if (!busy) return all
  return { ...all, sessions: busy.length, agents: busy.reduce((sum, s) => sum + s.agents, 0) }
}

const compose = async ($: EngineInterface): Promise<SalahView> => {
  const { config, isOff, decision, now } = await look($)
  const showing = demo
  const show = decision?.phase === 'break' ? 'none' : demoPhase(showing, now)
  const guess = config ?? guessPlace()
  const isHolding = config?.hold === true
  const base = { isHolding, ask: '', note: '', isReturning: false, waiting: kept.length, time: '', next: '', prayer: '' }

  if (show !== 'none' && showing !== null) {
    const day = around(guess, now).today
    const at = PRAYERS.indexOf(showing.prayer)
    const following = PRAYERS[(at + 1) % 5]!
    const label = (i: number) => clockLabel(day[i]!.at, guess.tz)
    const next = `${PRAYER_NAMES[following]} at ${label((at + 1) % 5)}`
    const { answer } = showing
    return {
      ...base,
      phase: show,
      ...NOBODY,
      agents: showing.count,
      prayer: showing.prayer,
      time: label(at),
      next,
      note:
        answer === undefined
          ? `${PRAYER_NAMES[showing.prayer]} in 1 minute`
          : `${answer === 'prayed' ? 'Welcome back.' : 'Skipped.'} Next is ${next}`,
      isReturning: answer !== undefined,
      date: civilDate(now, guess.tz),
      header: day.map((m, i) => ({
        prayer: PRAYER_NAMES[m.prayer],
        time: label(i),
        mark:
          i < at || (i === at && answer === 'prayed')
            ? 'done'
            : i === (answer === undefined ? at : at + 1)
              ? 'next'
              : '',
      })),
    }
  }

  const all = await count($, now)
  if (config === null || isOff || decision === null) {
    return {
      ...base,
      ...all,
      phase: isOff ? 'off' : 'setup',
      header: [],
      date: civilDate(now, guess.tz),
    }
  }

  const { last, next, today, phase } = decision
  const isBreak = phase === 'break' && (await isAttended($))
  if (!isBreak) frozen = undefined
  else if (frozen?.key !== last.key) frozen = { key: last.key, counts: isHolding ? stopping(all) : { ...all, elsewhere: 0 } }
  const answers: Record<string, Answer | undefined> = {}
  for (const m of today) {
    const value = answeredHere.get(m.key) ?? (await $.store.get(`answer:${m.key}`))
    if (value === 'prayed' || value === 'skipped') answers[m.key] = value
  }
  const nextText = `${PRAYER_NAMES[next.prayer]} at ${clockLabel(next.at, config.tz)}`
  const isReturning = !isBreak && returned !== undefined && now - returned.at < RETURNING
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const hasMoved = clockLabel(now, zone) !== clockLabel(now, config.tz)
  const current = isBreak ? frozen!.counts : all
  return {
    isHolding,
    phase: isBreak ? 'break' : 'work',
    ...current,
    prayer: isBreak ? last.prayer : next.prayer,
    time: clockLabel(isBreak ? last.at : next.at, config.tz),
    next: nextText,
    ask: phase === 'ask' ? last.prayer : '',
    note: hasMoved
      ? `Times are for ${config.city}. Moved? Open Settings.`
      : isReturning
        ? `${returned!.note} Next is ${nextText}`
        : `${PRAYER_NAMES[next.prayer]} ${untilText(next.at - now)}`,
    isReturning,
    waiting: kept.length,
    date: civilDate(now, config.tz),
    header: marks(today, now, answers, isBreak ? last.key : null).map((mark, i) => ({
      prayer: PRAYER_NAMES[today[i]!.prayer],
      time: clockLabel(today[i]!.at, config.tz),
      mark,
    })),
  }
}

const refresh = async ($: EngineInterface) => {
  try {
    // Begins a due break even while nothing is running.
    await beginBreak($)
    const fresh = await compose($)
    const shown = await read($, view)
    if (JSON.stringify(shown) !== JSON.stringify(fresh)) await update($, view, () => fresh)
  } catch (error) {
    $.ui.log(`salah-break: ${String(error)}`, { to: 'debug' })
  }
}

/** "I prayed" and "Skip", from a button or a command. Says what it did. */
const settle = async ($: EngineInterface, answer: Answer): Promise<string> => {
  let text = 'Nothing is waiting right now.'
  const word = answer === 'prayed' ? 'Welcome back.' : 'Skipped.'
  try {
    const { decision, now } = await look($)
    // A demo on screen is what the person answers, unless a real break is on.
    const isDemo = decision?.phase !== 'break' && demoPhase(demo, now) === 'break'
    if (decision && decision.phase !== 'work' && !isDemo) {
      const { key, prayer } = decision.last
      // Free this session first, whatever the disk says.
      answeredHere.set(key, answer)
      if (decision.phase === 'break') returned = { at: now, note: word }
      text = answer === 'prayed' ? `${PRAYER_NAMES[prayer]} marked as prayed.` : `${PRAYER_NAMES[prayer]} skipped.`
      await $.store.set(`answer:${key}`, answer)
      void tidy($, decision.today.map(m => m.key))
    } else {
      if (demo !== null && demoPhase(demo, now) === 'break') {
        demo = { ...demo, answer }
        text = `Demo: ${answer === 'prayed' ? 'prayed' : 'skipped'}. No prayer record was changed.`
      }
    }
  } catch (error) {
    // Never keep anyone waiting because something could not be saved.
    offHere = true
    text = 'Something went wrong, so Salah Break is off for this session. Work goes on.'
    $.ui.log(`salah-break: ${String(error)}`, { to: 'debug' })
  } finally {
    wakeAll()
    // Not from here: the engine takes no prompt from inside a command.
    if (kept.length > 0) $.clock.after(300, () => void tick($))
    await refresh($)
  }
  return text
}

/** Drops records older than yesterday's. */
const tidy = async ($: EngineInterface, keep: readonly string[]) => {
  const days = keep.map(k => k.slice(0, 10)).sort()
  const oldest = new Date(Date.parse(`${days[0]}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
  for (const key of await $.store.keys()) {
    const m = /^(?:answer|start):(\d{4}-\d\d-\d\d):/.exec(key)
    if (m && m[1]! < oldest) await $.store.delete(key)
  }
}

const turnOff = async ($: EngineInterface, off: boolean) => {
  offHere = off
  try {
    await $.store.set('off', off)
    offHere = undefined
  } catch {
    // Stays as asked in this session.
  }
  wakeAll()
  await refresh($)
}

const openPane = async ($: EngineInterface, isFull = false) => {
  await $.ui.open({
    id: PANE,
    title: 'Salah Break',
    backgroundColor: INK.lapis,
    columns: 42,
    ...(isFull ? { placement: 'full' as const } : {}),
  })
  await update($, isOpen, () => true)
  await $.store.set('panel', true).catch(() => {})
}

/** Back to the strip. The plugin's own hook does not hear its own close. */
const closePane = async ($: EngineInterface, isFull: boolean) => {
  await update($, draft, () => null)
  await $.store.set('panel', false).catch(() => {})
  // Out of the big view first, or the side panel stays stretched.
  // The pause lets the app act on it before the close.
  if (isFull) {
    await $.ui.open({ id: PANE, title: 'Salah Break', backgroundColor: INK.lapis, columns: 42 }).catch(() => {})
    await $.clock.sleep(400)
  }
  await $.ui.close({ id: PANE })
  await update($, isOpen, () => false)
  await refresh($)
}

/** A feeling the person picked stands for an hour; a guess never replaces it. */
const TAP_STANDS = 60 * 60_000
const GUESS_STANDS = 45 * 60_000

const feel = async ($: EngineInterface, id: SalahFeeling['id'], how: SalahFeeling['how']) => {
  const now = await $.clock.now()
  await update($, feeling, old => {
    if (how === 'tap') return old?.id === id ? null : { id, how, at: now }
    return old?.how === 'tap' && now - old.at < TAP_STANDS ? old : { id, how, at: now }
  })
  if (how === 'tap') await update($, chosen, () => '')
}

/** "Another dua": a random one, from those that fit the feeling if there is one. */
const showAnother = async ($: EngineInterface, current: string) => {
  const id = (await read($, feeling))?.id
  const next = anotherDua(id, current, Math.random())
  await update($, chosen, () => next.id)
}

/** A guess fades; the dua of the day comes back. */
const fade = async ($: EngineInterface) => {
  const old = await read($, feeling)
  if (old && (await $.clock.now()) - old.at > (old.how === 'tap' ? TAP_STANDS : GUESS_STANDS)) await update($, feeling, () => null)
}

const listen = async ($: EngineInterface, text: string) => {
  try {
    const config = readConfig(await $.store.get('config'))
    if (config === null || config.guess === false) return
    const heard = addSigns(tally, text, await $.clock.now())
    tally = heard.tally
    if (heard.feeling) await feel($, heard.feeling, 'guess')
  } catch {
    // Only a suggestion.
  }
}

const openSetup = async ($: EngineInterface) => {
  const config = readConfig(await $.store.get('config'))
  await update($, draft, () => draftFrom(config))
  await openPane($)
}

const save = async ($: EngineInterface, d: SalahDraft) => {
  const { query: _, ...place } = d
  const old = readConfig(await $.store.get('config'))
  // A new setup asks about nothing already past; an edit keeps today's record.
  const since = old?.since ?? (await $.clock.now())
  await $.store.set('config', { ...place, since })
  await update($, draft, () => null)
  await turnOff($, false)
}

const copies = async ($: EngineInterface, slot: string): Promise<string[]> => {
  const kept = await $.store.get(slot)
  return Array.isArray(kept) ? kept.filter((t): t is string => typeof t === 'string') : []
}

const keepCopy = async ($: EngineInterface, slot: string, text: string) => {
  try {
    await $.store.set(slot, [...(await copies($, slot)), text])
  } catch {
    // The prompt itself still waits in the session.
  }
}

const dropCopy = async ($: EngineInterface, slot: string, text: string) => {
  try {
    const kept = await copies($, slot)
    const at = kept.indexOf(text)
    if (at < 0) return
    kept.splice(at, 1)
    if (kept.length) await $.store.set(slot, kept)
    else await $.store.delete(slot)
  } catch {
    // An old copy can only be offered back once more.
  }
}

/** Sends what was typed during the break, now that it is over. */
const sendKept = async ($: EngineInterface) => {
  if (kept.length === 0 || isSending) return
  const texts = kept
  kept = []
  isSending = true
  const sent = await $.prompt
    .submit({ text: texts.join('\n\n'), asUser: true })
    .catch(error => {
      $.ui.log(`salah-break: could not send: ${String(error)}`, { to: 'debug' })
      return null
    })
  isSending = false
  // Not taken: the copy on disk stays, and giveBack puts it in the box.
  if (sent === null || sent.drop !== undefined) {
    hasLeftover = true
    return
  }
  const slot = `prompt:${await $.session.id()}`
  for (const text of texts) await dropCopy($, slot, text)
}

/** After the app closed during a break: puts the waiting prompt in the box. */
const giveBack = async ($: EngineInterface) => {
  try {
    if (!hasLeftover || kept.length > 0 || isSending || (await isHeld($))) return
    const slot = `prompt:${await $.session.id()}`
    const left = await copies($, slot)
    if (left.length === 0) {
      hasLeftover = false
      return
    }
    const box = await $.prompt.fill({ text: left.join('\n\n'), mode: 'append' })
    if (!box.isFilled) return
    hasLeftover = false
    await $.store.delete(slot)
    $.ui.toast('Your message from before the break is back in the box.')
  } catch {
    // Tried again at the next tick.
  }
}

/** The panel may close in ways the plugin does not hear about. */
const checkPane = async ($: EngineInterface) => {
  const isUp = (await $.ui.panes()).some(p => p.id === PANE)
  if (isUp !== (await read($, isOpen))) await update($, isOpen, () => isUp)
}

const tick = async ($: EngineInterface) => {
  await rememberSeen($).catch(() => {})
  await checkPane($).catch(() => {})
  await fade($).catch(() => {})
  await sayHello($, await $.clock.now()).catch(() => {})
  await refresh($)
  // The break may have ended by itself, or been answered in another session.
  if (kept.length > 0 && !(await isHeld($))) await sendKept($)
  await giveBack($)
}

export const register: Register = on => {
  // A hook's own time is limited to seconds; a call on `$` is not counted. So a
  // break is a chain of short waits, and what holds is judged anew after each.
  on('engine.create', async (_, e, next) => {
    const { ...beneath } = await next(e)
    const salahBreak = {
      wait: async ({ ms }: { ms: number }): Promise<null> => {
        let wake = () => {}
        const called = new Promise<void>(resolve => {
          wake = resolve
          wakers.add(wake)
        })
        try {
          const slept = beneath.clock.sleep(ms)
          slept.catch(() => {}) // it is cut short when a wake comes first
          await Promise.race([called, slept])
        } finally {
          wakers.delete(wake)
        }
        return null
      },
    }
    return { ...beneath, salahBreak }
  })

  on('session.start', async ($, e, next) => {
    const started = await next(e)
    // Immediate: they must work while a step waits, when typed lines queue up.
    await $.command.register({ name: 'salah', immediate: true, description: 'Open the Salah Break panel' })
    await $.command.register({ name: 'salah-setup', immediate: true, description: 'Set your city and prayer times', argumentHint: '[city, or latitude and longitude]' })
    await $.command.register({ name: 'salah-prayed', immediate: true, description: 'I prayed: mark it and close the prayer screen' })
    await $.command.register({ name: 'salah-skip', immediate: true, description: 'Skip this one and close the prayer screen' })
    await $.command.register({ name: 'salah-off', immediate: true, description: 'Turn Salah Break off in every session' })
    await $.command.register({ name: 'salah-on', immediate: true, description: 'Turn Salah Break back on' })
    await $.command.register({ name: 'salah-demo', immediate: true, description: 'Show the prayer screen now', argumentHint: '[how many agents, prayer name, or off]' })
    try {
      const panes = await $.ui.panes()
      const isUp = panes.some(p => p.id === PANE)
      if (isUp) await update($, isOpen, () => true)
      else if ((await $.store.get('panel')) === true) await openPane($)
    } catch {
      // No surface yet: the strip and /salah still work.
    }
    $.clock.every(TICK, () => {
      void tick($)
    })
    await refresh($)
    return started
  })

  on('ui.close', { id: PANE }, async ($, e, next) => {
    const closed = await next(e)
    await update($, isOpen, () => false)
    await update($, draft, () => null)
    if (e.origin.kind !== 'unload') await $.store.set('panel', false).catch(() => {})
    return closed
  })

  on('command.run', { command: 'salah' }, async $ => {
    await openPane($)
    await refresh($)
    return { text: 'Salah Break is open.', isTextDisplayOnly: true }
  })

  on('command.run', { command: 'salah-setup' }, async ($, e) => {
    const typed = e.args.trim()
    if (typed === '') {
      await openSetup($)
      return { text: 'Choose your city in the panel. Nothing is sent anywhere.', isTextDisplayOnly: true }
    }
    const found = placeFrom(typed)
    if (found === null) {
      return {
        text: `"${typed}" is not in the city list. Type its latitude and longitude, like: /salah-setup 43.59, -79.64`,
        isTextDisplayOnly: true,
      }
    }
    const old = readConfig(await $.store.get('config'))
    const chosen = { ...draftFrom(old), ...found }
    await save($, chosen)
    const { config } = await look($)
    const day = config ? dayTimes(config, civilDate(await $.clock.now(), config.tz)) : []
    const times = day.map(m => `${PRAYER_NAMES[m.prayer]} ${clockLabel(m.at, chosen.tz)}`).join(', ')
    const method = METHODS.find(m => m.id === chosen.method)?.name
    return {
      text: `${chosen.city} is set (${method}, ${chosen.asr === 2 ? 'Hanafi' : 'standard'} Asr).\nToday: ${times}.\nCheck these against your masjid. To adjust them, open /salah and press Settings.`,
      isTextDisplayOnly: true,
    }
  })

  on('command.run', { command: 'salah-prayed' }, async $ => ({ text: await settle($, 'prayed'), isTextDisplayOnly: true }))
  on('command.run', { command: 'salah-skip' }, async $ => ({ text: await settle($, 'skipped'), isTextDisplayOnly: true }))

  on('command.run', { command: 'salah-off' }, async $ => {
    demo = null
    await turnOff($, true)
    return { text: 'Salah Break is off in every session. Type /salah-on to bring it back.', isTextDisplayOnly: true }
  })

  on('command.run', { command: 'salah-on' }, async $ => {
    await turnOff($, false)
    return { text: 'Salah Break is on.', isTextDisplayOnly: true }
  })

  on('command.run', { command: 'salah-demo' }, async ($, e) => {
    const typed = e.args.trim().toLowerCase()
    const count = Math.min(99, Math.max(1, Number(/\d+/.exec(typed)?.[0] ?? 15)))
    if (typed === 'off') {
      demo = null
      wakeAll()
      await refresh($)
      return { text: 'Demo ended.', isTextDisplayOnly: true }
    }
    const prayer: Prayer = PRAYERS.find(p => typed.includes(p)) ?? 'maghrib'
    const now = await $.clock.now()
    demo = { startsAt: now + DEMO_LEAD, prayer, count }
    await update($, draft, () => null)
    if (!(await read($, isOpen))) await openPane($).catch(() => {})
    await refresh($)
    $.clock.after(DEMO_LEAD + 50, () => void refresh($))
    return {
      text: `Demo: ${count} ${count === 1 ? 'star' : 'stars'}, and the ${PRAYER_NAMES[prayer]} screen in a few seconds. No prayer record is changed. /salah-demo off ends it.`,
      isTextDisplayOnly: true,
    }
  })

  on('turn.start', ($, e, next) => {
    if (e.agentId === undefined) isMainBusy = true
    void refresh($)
    return next(e)
  })
  on('turn.complete', ($, e, next) => {
    if (e.agentId === undefined) isMainBusy = false
    void refresh($)
    return next(e)
  })

  // The two gates. If either fails, the engine skips it and work goes on.
  on('tool.call', async ($, e, next) => {
    await hold($, next.signal)
    if (next.signal.aborted) return { deny: 'Stopped.' }
    const ran = await next(e)
    if (e.tool === 'Bash' && 'isError' in ran && ran.isError && isTestCommand(String(e.command))) {
      await feel($, 'stuck', 'test')
    }
    return ran
  })

  // A prompt is not left hanging here: the engine lets nothing past a prompt it
  // is still taking in, not even /salah-prayed. It is kept, and sent afterwards.
  on('prompt.submit', async ($, e, next) => {
    const isPersons = ['composer', 'bridge', 'sdk', 'unclassified'].includes(e.origin.kind)
    if (isPersons && !e.isMeta && e.command === undefined) await listen($, e.text)
    // Commands always pass. So does a prompt with pictures, which could not be
    // sent again whole: its steps wait all the same.
    if (!isPersons || e.isMeta || e.command !== undefined || e.attachments?.length || !(await isHeld($))) return next(e)

    kept.push(e.text)
    await keepCopy($, `prompt:${await $.session.id()}`, e.text)
    await refresh($)
    return { drop: 'Your message is saved. It will be sent by itself when the break ends: press "I prayed" or "Skip", or type /salah-prayed or /salah-skip.' }
  })

  // ---- Drawing ----

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button, Input, Select } = $.ui.resolve(e)
    const seen = await read($, view)
    const form = await read($, draft)
    const felt = await read($, feeling)
    const Svg = e.surface === 'terminal' ? null : $.ui.resolve(e).Svg
    const isWide = e.props.bodyColumns >= 52
    const isFull = e.props.placement === 'full'
    const width = isWide ? 412 : 272
    const sceneWidth = isFull ? (seen?.phase === 'break' ? 560 : 520) : 460

    // Drawn as in the design where the surface can, else its plain button.
    const press = (key: string, label: string, isMain: boolean, act: () => unknown) =>
      e.surface === 'desktop' ? (
        <Button key={key} label={label} plain onPress={() => void act()}>
          <Box
            backgroundColor={isMain ? INK.ivory : INK.lapis}
            borderStyle="round"
            borderColor={isMain ? INK.ivory : INK.mist}
            paddingX={isWide ? 2 : 1}
          >
            <Text color={isMain ? INK.lapis : INK.ivory} weight={isMain ? 'semibold' : 'regular'}>
              {label}
            </Text>
          </Box>
        </Button>
      ) : (
        <Button key={key} label={label} variant={isMain ? 'primary' : 'secondary'} onPress={() => void act()} />
      )

    const link = (key: string, label: string, act: () => unknown) => (
      <Button key={key} label={label} plain dimColor onPress={() => void act()}>
        <Text color={INK.mist} size="footnote">{label}</Text>
      </Button>
    )

    if (form !== null) {
      const change = (part: Partial<SalahDraft>) => update($, draft, d => (d ? { ...d, ...part } : d))
      const matches = form.query === '' ? [] : findCities(form.query, form.tz)
      const spot = readCoordinates(form.query)
      const today = form.city === '' ? [] : dayTimes(form, seen?.date || civilDate(Date.now(), form.tz))
      return (
        <Box flexDirection="column" gap={1} paddingX={1}>
          <Text color={INK.ivory} size="heading" weight="semibold">Your prayer times</Text>
          <Text color={INK.mist}>Worked out on this computer. Your city is not sent anywhere.</Text>
          <Text color={INK.ivory}>City: {form.city === '' ? 'not chosen yet' : form.city}</Text>
          <Input
            key="city"
            placeholder="Type a city, or 43.59, -79.64"
            value={form.query}
            submitLabel="find"
            onInput={query => void change({ query })}
            onSubmit={query => {
              const found = placeFrom(query)
              void change(found ? { ...found, query: '' } : { query })
            }}
          />
          <Box flexWrap="wrap" gap={1}>
            {matches.map(c => (
              <Button key={`city:${c.name}:${c.country}`} label={`${c.name}, ${c.country}`} onPress={() => void change({ ...fromCity(c), query: '' })} />
            ))}
            {spot && <Button key="spot" label="Use this place" onPress={() => void change({ ...placeFrom(form.query)!, query: '' })} />}
          </Box>
          {form.query !== '' && matches.length === 0 && !spot && (
            <Text color={INK.mist}>Not in the list. Type its latitude and longitude instead.</Text>
          )}
          <Text color={INK.mist}>Method</Text>
          <Select key="method" value={form.method} options={METHODS.map(m => ({ value: m.id, label: m.name }))} onSelect={method => void change({ method })} />
          <Text color={INK.mist}>Asr</Text>
          <Select
            key="asr"
            value={String(form.asr)}
            options={[
              { value: '1', label: 'Standard (Shafi, Maliki, Hanbali)' },
              { value: '2', label: 'Hanafi' },
            ]}
            onSelect={asr => void change({ asr: asr === '2' ? 2 : 1 })}
          />
          <Text color={INK.mist}>At prayer time</Text>
          <Select
            key="hold"
            value={form.hold ? 'hold' : 'remind'}
            options={[
              { value: 'remind', label: 'Remind me, agents keep working' },
              { value: 'hold', label: 'Really pause until I answer' },
            ]}
            onSelect={hold => void change({ hold: hold === 'hold' })}
          />
          <Text color={INK.mist}>If you do not answer, end it after</Text>
          <Select
            key="wait"
            value={String(form.wait)}
            options={[
              { value: '15', label: '15 minutes' },
              { value: '30', label: '30 minutes' },
              { value: '60', label: '1 hour' },
              { value: '0', label: 'Wait until I answer' },
            ]}
            onSelect={wait => void change({ wait: Number(wait) })}
          />
          <Text color={INK.mist}>Suggest a dua from how I write to Claude</Text>
          <Select
            key="guess"
            value={form.guess ? 'on' : 'off'}
            options={[
              { value: 'off', label: 'Off, I will tap it myself' },
              { value: 'on', label: 'On, only on this computer' },
            ]}
            onSelect={guess => void change({ guess: guess === 'on' })}
          />
          {today.length > 0 && <Text color={INK.mist}>Today. Use - and + to match your masjid.</Text>}
          {today.map(m => {
            const by = form.adjust[m.prayer]
            const nudge = (n: number) =>
              void update($, draft, d =>
                d ? { ...d, adjust: { ...d.adjust, [m.prayer]: Math.max(-60, Math.min(60, d.adjust[m.prayer] + n)) } } : d,
              )
            return (
              <Box justifyContent="space-between" alignItems="center">
                <Text color={INK.ivory} tabular>
                  {PRAYER_NAMES[m.prayer]} {clockLabel(m.at, form.tz)}
                  {by === 0 ? '' : ` (${by > 0 ? '+' : ''}${by})`}
                </Text>
                <Box gap={1}>
                  <Button key={`less:${m.prayer}`} label="-" onPress={() => nudge(-1)} />
                  <Button key={`more:${m.prayer}`} label="+" onPress={() => nudge(1)} />
                </Box>
              </Box>
            )
          })}
          <Box gap={1}>
            {form.city !== '' && press('save', 'Save', true, () => save($, form))}
            {press('cancel', 'Cancel', false, () => update($, draft, () => null))}
          </Box>
        </Box>
      )
    }

    if (seen === null || seen.phase === 'setup' || seen.phase === 'off') {
      const isOff = seen?.phase === 'off'
      return (
        <Box flexDirection="column" alignItems="center" gap={1} paddingX={1}>
          {Svg && <Svg source={sceneSvg({ mode: 'work', count: seen?.open ?? 0, isResting: true })} alt="A star pattern" />}
          <Text color={INK.ivory} size="heading" weight="semibold">{isOff ? 'Salah Break is off' : 'Salah Break'}</Text>
          <Text color={INK.mist}>
            {isOff ? 'You will not be reminded at prayer time.' : 'At prayer time your agents remind you, and keep working while you pray.'}
          </Text>
          {isOff
            ? press('on', 'Turn on', true, () => turnOff($, false))
            : press('setup', 'Set your city', true, () => openSetup($))}
        </Box>
      )
    }

    const isBreak = seen.phase === 'break'
    const prayer = seen.prayer as Prayer
    const name = PRAYER_NAMES[prayer]
    const working = seen.sessions + seen.agents
    const isResting = !isBreak && working === 0
    const stars = isResting ? seen.open : working
    const shown = Math.min(stars, 15)
    const isShowingList = await read($, isListed)
    const title = isBreak && !seen.isHolding ? `Time for ${name}` : isBreak ? stoppedText(seen.sessions, seen.agents, name) : countText(seen.sessions, seen.agents, seen.open)
    const dua: Dua = duaNow(felt?.id, seen.date, await read($, chosen))

    const lead =
      felt === null
        ? 'Dua for today'
        : felt.how === 'test'
          ? 'A test just failed. For when something feels hard:'
          : felt.how === 'guess'
            ? FEELINGS.find(f => f.id === felt.id)!.guess
            : 'For how you feel now'
    // The big view has room for two columns, but a break fills it alone.
    const isSplit = isFull && !isBreak && Svg !== null
    const duaWidth = isSplit ? 460 : width - 20

    const times = Svg ? (
      <Svg
        source={timesSvg(seen.header, isFull ? 640 : width)}
        alt={seen.header.map(c => `${c.prayer} ${c.time}${c.mark === 'done' ? ', prayed' : ''}`).join('; ')}
      />
    ) : (
      <Box flexDirection="column">
        {seen.header.map(c => (
          <Text color={c.mark === 'next' ? INK.lamp : c.mark === 'done' ? INK.glaze : INK.mist}>
            {c.mark === '' ? '◇' : '◆'} {c.prayer.padEnd(8)} {c.time.padStart(8)}
          </Text>
        ))}
      </Box>
    )

    const scene = Svg ? (
      <Svg
        source={sceneSvg(
          isBreak
            ? { mode: 'break', count: stars, prayer, time: seen.time, width: sceneWidth }
            : { mode: 'work', count: stars, isResting, isReturning: seen.isReturning, width: sceneWidth },
        )}
        alt={
          isBreak
            ? `${shown} gold lamps form an arch around a glowing door. ${name}, ${seen.time}. Your turn.`
            : `${shown} ${isResting ? 'resting' : 'turquoise'} stars in an Islamic tile pattern`
        }
      />
    ) : (
      <Box flexDirection="column" alignItems="center" marginY={1}>
        <Text color={isBreak ? INK.lamp : INK.glaze}>{shown === 0 ? '✧' : Array(shown).fill('✦').join(' ')}</Text>
        {isBreak && <Text color={INK.lamp} bold>{PRAYER_ARABIC[prayer]}</Text>}
        {isBreak && <Text color={INK.lamp} bold>{name}, {seen.time}. Your turn.</Text>}
      </Box>
    )

    const words = (
      <Box flexDirection="column" alignItems="center">
        <Text color={INK.ivory} size={isFull ? 'title' : 'heading'} weight="semibold">{title}</Text>
        <Text color={INK.mist}>
          {isBreak
            ? seen.isHolding
              ? `They can't pray for you. They'll wait.${seen.waiting > 0 ? ' Your message is saved.' : ''}`
              : keepWorkingText(seen.sessions, seen.agents)
            : seen.note}
        </Text>
        {stars > 15 && <Text color={INK.mist} size="caption">15 of {stars} stars shown</Text>}
        {isBreak && seen.elsewhere > 0 && <Text color={INK.mist} size="footnote">{elsewhereText(seen.elsewhere)}</Text>}
        {isBreak && (
          <Box gap={1} marginTop={1}>
            {press('prayed', 'I prayed', true, () => settle($, 'prayed'))}
            {press('skip', 'Skip this time', false, () => settle($, 'skipped'))}
          </Box>
        )}
        {!isBreak && seen.ask !== '' && (
          <Box flexDirection="column" alignItems="center" marginTop={1} gap={1}>
            <Text color={INK.ivory}>Did you pray {PRAYER_NAMES[seen.ask as Prayer]}?</Text>
            <Box gap={1}>
              {press('ask-prayed', 'I prayed', true, () => settle($, 'prayed'))}
              {press('ask-skip', 'Not this time', false, () => settle($, 'skipped'))}
            </Box>
          </Box>
        )}
        {!isBreak && seen.list.length > 0 && (
          <Box marginTop={1}>
            {link('list', isShowingList ? 'Hide the list' : 'See what is running', () => update($, isListed, v => !v))}
          </Box>
        )}
      </Box>
    )

    const list = !isBreak && isShowingList && (
      <Box flexDirection="column" width="100%">
        {seen.list.map(s => (
          <Box width="100%" justifyContent="space-between" gap={2}>
            <Text color={INK.ivory} size="footnote" maxLines={1}>{s.name}</Text>
            <Text color={INK.mist} size="footnote">
              {s.agents === 0 ? 'working' : `${s.agents} ${s.agents === 1 ? 'agent' : 'agents'}`}
            </Text>
          </Box>
        ))}
      </Box>
    )

    const chip = ({ id, label }: (typeof FEELINGS)[number]) => {
      const isOn = felt?.id === id
      const act = () => void feel($, id, 'tap')
      return e.surface === 'terminal' ? (
        <Button key={`feel:${id}`} label={label} variant={isOn ? 'primary' : 'secondary'} onPress={act} />
      ) : (
        <Button key={`feel:${id}`} label={label} plain onPress={act}>
          <Box
            backgroundColor={isOn ? INK.glaze : INK.raised}
            borderStyle="round"
            borderColor={isOn ? INK.glaze : INK.line}
            paddingX={isSplit ? 2 : 1}
          >
            <Text color={isOn ? INK.lapis : INK.ivory} size={isSplit ? 'body' : 'footnote'}>{label}</Text>
          </Box>
        </Button>
      )
    }

    const heart = !isBreak && (
      <Box flexDirection="column" alignItems="center" width="100%" gap={1}>
        <Text color={INK.mist}>How are you feeling?</Text>
        <Box flexWrap="wrap" justifyContent="center" gap={0.5} columnGap={1}>
          {FEELINGS.map(chip)}
        </Box>
        <Box
          flexDirection="column"
          alignItems="center"
          gap={0.5}
          width="100%"
          padding={1}
          {...(Svg ? { backgroundColor: INK.raised, borderStyle: 'round', borderColor: INK.line } : {})}
        >
          <Text color={INK.lamp} size="footnote">{lead}</Text>
          {Svg ? <Svg source={duaSvg(dua.arabic, duaWidth)} alt={dua.arabic} /> : <Text dir="rtl" color={INK.ivory}>{dua.arabic}</Text>}
          <Text color={INK.ivory}>{dua.english}</Text>
          <Text color={INK.mist} size="footnote">{dua.source}</Text>
          {duasFor(felt?.id).length > 1 && link('another', 'Another dua', () => showAnother($, dua.id))}
        </Box>
      </Box>
    )

    const foot = (
      <Box gap={2} marginTop={1} justifyContent="center">
        {link('settings', 'Settings', () => openSetup($))}
        {link('size', isFull ? 'Smaller' : 'Bigger', () => openPane($, !isFull))}
        {link('close', 'Back to the strip', () => closePane($, isFull))}
      </Box>
    )

    return (
      <Box flexDirection="column" alignItems="center" width="100%">
        {isFull && (
          <Box width="100%" justifyContent="flex-end">
            <Button key="cross" label="Back to the strip" role="dismiss" onPress={() => void closePane($, true)} />
          </Box>
        )}
        {times}
        {isSplit ? (
          <Box gap={4} alignItems="center" justifyContent="center" width="100%" marginTop={1}>
            <Box flexDirection="column" alignItems="center" width="52%">
              {scene}
              {words}
              {list}
            </Box>
            <Box flexDirection="column" alignItems="center" width="44%">
              {heart}
            </Box>
          </Box>
        ) : (
          <Box flexDirection="column" alignItems="center" width="100%" paddingX={isFull ? 0 : 1} gap={1}>
            {scene}
            {words}
            {list}
            {heart}
          </Box>
        )}
        {foot}
      </Box>
    )
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const seen = await read($, view)
    const felt = await read($, feeling)
    if (e.props.hasSurvey || seen === null || seen.phase === 'off' || (await read($, isOpen))) return next(e)
    const { Box, Text, Button } = $.ui.resolve(e)
    const Svg = e.surface === 'terminal' ? null : $.ui.resolve(e).Svg
    const isBreak = seen.phase === 'break'
    const prayer = seen.prayer as Prayer
    const working = seen.sessions + seen.agents
    const isResting = !isBreak && working === 0
    const stars = isResting ? seen.open : working
    const shown = Math.min(stars, 15)
    // Nothing here has a background or a colour of its own but the stars: the
    // strip is part of Claude, in whatever theme the person has.
    if (seen.phase === 'setup') {
      return (
        <Box gap={2} alignItems="center" justifyContent="space-between" width="100%">
          <Text>Salah Break: your agents remind you at prayer time.</Text>
          <Button key="setup" label="Set your city" variant="primary" onPress={() => void openSetup($)} />
        </Box>
      )
    }
    const dua: Dua = duaNow(felt?.id, seen.date, await read($, chosen))
    const words = isBreak
      ? `${PRAYER_NAMES[prayer]}. Your turn.${seen.isHolding || stars === 0 ? '' : ' Your agents will keep working.'}`
      : `${countText(seen.sessions, seen.agents, seen.open)}. ${seen.note}`
    return (
      <Box flexDirection="column" width="100%" gap={Svg ? 0.5 : 0}>
        <Box gap={2} alignItems="center" width="100%">
          {Svg ? (
            <Svg source={rowSvg(stars, isBreak, isResting)} alt={`${shown} star-shaped agents in a row`} />
          ) : (
            <Text color={isBreak ? INK.lamp : INK.glaze}>{shown === 0 ? '✧' : '✦'.repeat(shown)}</Text>
          )}
          <Box flexGrow={1} flexShrink={1}>
            <Text maxLines={2}>{words}</Text>
          </Box>
          <Box gap={1} flexShrink={0}>
            {isBreak && <Button key="prayed" label="I prayed" variant="primary" onPress={() => void settle($, 'prayed')} />}
            {isBreak && <Button key="skip" label="Skip" onPress={() => void settle($, 'skipped')} />}
            {!isBreak && duasFor(felt?.id).length > 1 && (
              <Button key="another" label="Another" onPress={() => void showAnother($, dua.id)} />
            )}
            <Button key="open" label="Open" onPress={() => void openPane($)} />
          </Box>
        </Box>
        {!isBreak && (
          <Box flexDirection="column" alignItems="center" width="100%">
            {Svg ? <Svg source={duaSvg(dua.arabic, 680, true)} alt={dua.arabic} /> : <Text dir="rtl">{dua.arabic}</Text>}
            <Text dimColor size="footnote">
              {felt?.how === 'guess' ? `${FEELINGS.find(f => f.id === felt.id)!.guess} ` : ''}
              {dua.english} ({dua.source})
            </Text>
          </Box>
        )}
      </Box>
    )
  })
}

// ---- Places ----

const ZERO = { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 }
const localZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

const fromCity = (c: City) => ({
  city: c.name,
  lat: c.lat,
  lon: c.lon,
  tz: c.tz,
  method: usualMethod(c.country),
})

function placeFrom(typed: string) {
  const spot = readCoordinates(typed)
  if (spot) return { ...spot, city: `${spot.lat}, ${spot.lon}`, tz: localZone() }
  const [best] = findCities(typed, '', 1)
  return typed.trim() !== '' && best ? fromCity(best) : null
}

function draftFrom(config: Config | null): SalahDraft {
  if (config) {
    const { since: _, ...rest } = config
    return { ...rest, guess: config.guess !== false, hold: config.hold === true, query: '' }
  }
  const [near] = findCities('', localZone(), 1)
  return {
    query: '',
    city: '',
    lat: 0,
    lon: 0,
    tz: localZone(),
    method: 'mwl',
    ...(near ? fromCity(near) : {}),
    asr: 1,
    wait: 30,
    guess: false,
    hold: false,
    adjust: ZERO,
  }
}

/** For the demo before any setup: a city in this computer's time zone. */
function guessPlace() {
  const near = CITIES.find(c => c.tz === localZone()) ?? CITIES[0]!
  return { ...fromCity(near), asr: 1 as const, adjust: ZERO }
}
