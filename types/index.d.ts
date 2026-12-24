/** What the drawings read. One value, written whole. */
export type SalahView = {
  phase: 'setup' | 'off' | 'work' | 'break'
  /** Sessions and agents drawn as stars: at work, or stopped in a break. */
  sessions: number
  agents: number
  /** In a break: those in sessions without Salah Break, which do not stop. */
  elsewhere: number
  /** Sessions open, working or not. */
  open: number
  /** The working sessions by name, for the list in the panel. */
  list: { name: string; agents: number }[]
  prayer: string
  time: string
  next: string
  header: { prayer: string; time: string; mark: '' | 'done' | 'next' }[]
  /** A prayer that came and went with no answer: asked about, never held. */
  ask: string
  note: string
  /** True just after a break, to play the way back to the pattern. */
  isReturning: boolean
  /** Whether a break really holds work, or only reminds. */
  isHolding: boolean
  /** Prompts waiting for the break to end. */
  waiting: number
  date: string
}

export type SalahDemo = {
  startsAt: number
  prayer: 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha'
  /** How many stars to show. */
  count: number
  answer?: 'prayed' | 'skipped'
}

/** `how`: picked by the person, guessed, or offered after a failed test. */
export type SalahFeeling = {
  id: 'worried' | 'sad' | 'stuck' | 'wrong' | 'angry' | 'grateful'
  how: 'tap' | 'guess' | 'test'
  at: number
}

export type SalahDraft = {
  query: string
  city: string
  lat: number
  lon: number
  tz: string
  method: string
  asr: 1 | 2
  wait: number
  /** Whether to guess a feeling from what is typed. */
  guess: boolean
  /** Whether work is really held at prayer time. */
  hold: boolean
  adjust: { fajr: number; dhuhr: number; asr: number; maghrib: number; isha: number }
}

export type SalahBreak = {
  /** Resolves after `ms`, or sooner when a break is answered here. */
  wait: (e: { ms: number }) => Promise<null>
}

declare module 'claude-code' {
  interface EngineInterface {
    salahBreak: SalahBreak
  }
  interface PluginState {
    'salah-break': {
      view: Shaped<SalahView | null>
      draft: Shaped<SalahDraft | null>
      isOpen: boolean
      feeling: Shaped<SalahFeeling | null>
      isListed: boolean
      seenOnce: boolean
      chosen: string
    }
  }
}
