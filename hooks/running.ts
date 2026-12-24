// What is running on this computer: every open Claude session and its agents.
// Claude keeps a small status file for each open session, and a log for each
// agent. Only names, states and times are used; nothing is sent anywhere.
import type { EngineInterface } from 'claude-code'

export type Running = {
  /** Sessions working now, this one first. `isWith`: has Salah Break and stops. */
  busy: { name: string; agents: number; isWith: boolean }[]
  /** Sessions open, working or not. */
  open: number
}

const RECENT = 15 * 60_000
const AGENT_RECENT = 10 * 60_000
const TAIL = 6_000

type SessionFile = { sessionId: string; cwd: string; status: string; name: string; changed: number }

export function readSession(text: string): SessionFile | null {
  try {
    const s = JSON.parse(text) as Record<string, unknown>
    if (typeof s.sessionId !== 'string' || typeof s.cwd !== 'string') return null
    return {
      sessionId: s.sessionId,
      cwd: s.cwd,
      status: String(s.status ?? ''),
      name: typeof s.name === 'string' ? s.name : '',
      changed: Number(s.statusUpdatedAt ?? s.updatedAt ?? 0),
    }
  } catch {
    return null
  }
}

/** The folder Claude keeps a project's sessions in. */
export const projectFolder = (cwd: string) => cwd.replace(/[^A-Za-z0-9]/g, '-')

/** Whether an agent's log ends with its last word, not in the middle of work. */
export function hasFinished(tail: string): boolean {
  const last = tail.trimEnd().split('\n').pop() ?? ''
  const stops = [...last.matchAll(/"stop_reason":"(\w+)"/g)]
  return stops[stops.length - 1]?.[1] === 'end_turn'
}

// An unchanged log is not looked at twice.
const known = new Map<string, { time: number; isDone: boolean }>()

async function countRunningAgents($: EngineInterface, folder: string, now: number): Promise<number> {
  if (!(await $.fs.exists(folder))) return 0
  let count = 0
  for (const entry of await $.fs.list(folder)) {
    if (!entry.name.endsWith('.jsonl') || now - entry.mtimeMs > AGENT_RECENT) continue
    const path = `${folder}/${entry.name}`
    let seen = known.get(path)
    if (seen?.time !== entry.mtimeMs) {
      const offset = Math.max(0, entry.size - TAIL)
      const tail = await $.fs.read(path, { offset, length: TAIL }).catch(() => '')
      seen = { time: entry.mtimeMs, isDone: hasFinished(String(tail)) }
      if (known.size > 500) known.clear()
      known.set(path, seen)
    }
    if (!seen.isDone) count += 1
  }
  return count
}

/** `own` and `isBusy`: this session's, which the engine knows exactly. */
export async function findRunning(
  $: EngineInterface,
  now: number,
  own: number,
  isBusy: boolean,
  withPlugin: ReadonlySet<string>,
): Promise<Running | null> {
  const transcript = (await $.session.info()).transcriptPath.replace(/\\/g, '/')
  const at = transcript.lastIndexOf('/projects/')
  if (at < 0) return null
  const home = transcript.slice(0, at)
  const me = await $.session.id()
  const files = (await $.fs.list(`${home}/sessions`)).filter(f => /^\d+\.json$/.test(f.name))
  const sessions = (
    await Promise.all(files.map(f => $.fs.read(`${home}/sessions/${f.name}`).then(t => readSession(String(t)), () => null)))
  ).filter((s): s is SessionFile => s !== null)
  // A session run by a script is not on Claude's list.
  if (isBusy && !sessions.some(s => s.sessionId === me))
    sessions.push({ sessionId: me, cwd: '', status: 'busy', name: 'This session', changed: now })

  const busy: (Running['busy'][number] & { isMe: boolean })[] = []
  for (const s of sessions) {
    if (s.status !== 'busy') continue
    const base = `${home}/projects/${projectFolder(s.cwd)}/${s.sessionId}`
    const isMe = s.sessionId === me
    const agents = isMe ? own : await countRunningAgents($, `${base}/subagents`, now).catch(() => 0)
    // A session that crashed can leave "busy" behind: it must show some life.
    const isAlive =
      isMe ||
      agents > 0 ||
      now - s.changed < RECENT ||
      now - (await $.fs.stat(`${base}.jsonl`).then(f => f.mtimeMs, () => 0)) < RECENT
    if (isAlive) busy.push({ name: s.name || 'Untitled session', agents, isWith: isMe || withPlugin.has(s.sessionId), isMe })
  }
  busy.sort((a, b) => Number(b.isMe) - Number(a.isMe) || b.agents - a.agents)
  return { busy: busy.map(({ isMe: _, ...rest }) => rest), open: sessions.length }
}
