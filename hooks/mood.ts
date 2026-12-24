// A guess at how someone feels, from the words they type to Claude. It runs
// here, on this computer; the words are not kept, only the feeling.

export type Feeling = 'worried' | 'sad' | 'stuck' | 'wrong' | 'angry' | 'grateful'

export const FEELINGS: readonly { id: Feeling; label: string; guess: string }[] = [
  { id: 'worried', label: 'Worried', guess: 'You sound worried. Maybe this helps:' },
  { id: 'sad', label: 'Sad', guess: 'You sound sad. Maybe this helps:' },
  { id: 'stuck', label: 'Stuck', guess: 'This seems hard today. Maybe this helps:' },
  { id: 'wrong', label: 'It went wrong', guess: 'Something went wrong. Maybe this helps:' },
  { id: 'angry', label: 'Angry', guess: 'You sound frustrated. Maybe this helps:' },
  { id: 'grateful', label: 'Grateful', guess: 'Good news! A way to say thanks:' },
]

// Each match adds its points. Strong words count double.
const SIGNS: [Feeling, number, RegExp][] = [
  ['angry', 2, /\b(wtf|terrible|useless|horrible|ridiculous|stupid|so (angry|annoyed|frustrat\w+)|very (angry|annoyed|frustrat\w+)|i('?m| am) (angry|annoyed|frustrat\w+|fed up|mad)|(bad|awful) job|sick of|hate this)\b/g],
  ['angry', 1, /\b(ugh+|frustrat\w+|annoying|annoyed|still (wrong|broken|not|bad|ugly)|wrong again|again wrong|not what i (asked|said|want\w*)|i (already )?told you|how many times|why (did|do|are) you|why is (it|this) still|ugly|you (broke|ruined|messed))\b/g],
  ['sad', 2, /\b(i('?m| am| feel|'?m feeling) (so |very |really )?(sad|down|depressed|heartbroken|lonely|hopeless)|passed away|lost my (job|mother|father|mom|dad|wife|husband|son|daughter|friend|brother|sister)|heartbroken|crying)\b/g],
  ['worried', 2, /\b(i('?m| am) (so |very |really )?(worried|scared|nervous|anxious|afraid|stressed)|panick\w*)\b/g],
  ['worried', 1, /\b(worried|nervous|anxious|stress(ed|ful)?|deadline|running out of time)\b/g],
  ['stuck', 2, /\b(i('?m| am) (so |really |totally )?(stuck|lost|confused)|no idea (how|why|what)|can('?t|not) figure)\b/g],
  ['stuck', 1, /\b(stuck|confus(ed|ing)|(does|do|is|did)(n'?t| not) work(ing)?|not working|still fail\w*)\b/g],
  ['wrong', 2, /\b(lost (all|everything|my (work|data|files|money))|(got|was) rejected|i messed up|disaster)\b/g],
  ['grateful', 2, /\b(alhamdulillah|alhamdulilah|mashallah|masha'?allah|love (it|this)|amazing|awesome|excellent|it('?s| is) perfect|looks? (great|perfect|beautiful)|well done|(great|good|nice) (job|work))\b/g],
  // Worth nothing alone, but "not good" counts the other way.
  ['grateful', 0, /\b(good|happy)\b/g],
  ['grateful', 1, /\b(thank(s| you)|jazak\w*|perfect|great|beautiful|finally works?|it works)\b/g],
]
const TURNED = /\b(not|isn'?t|wasn'?t|never|no|don'?t|hardly)( \w+)? $/

/** Points for each feeling in one message. */
export function readSigns(text: string): Partial<Record<Feeling, number>> {
  // Code, quotes and long pastes are not how someone feels.
  const own = text
    .replace(/```[\s\S]*?(```|$)/g, ' ')
    .replace(/`[^`]*`|"[^"]*"|“[^”]*”/g, ' ')
    .replace(/^>.*$/gm, ' ')
    .replace(/[’‘]/g, "'")
  if (own.length > 1500) return {}
  const plain = own.toLowerCase()
  const points: Partial<Record<Feeling, number>> = {}
  for (const [feeling, worth, sign] of SIGNS)
    for (const found of plain.matchAll(sign)) {
      const isTurned = TURNED.test(plain.slice(0, found.index))
      // "Not good" is no thanks; "not angry" is not anger.
      if (!isTurned) points[feeling] = (points[feeling] ?? 0) + worth
      else if (feeling === 'grateful') points.angry = (points.angry ?? 0) + 1
    }
  const words = own.match(/[A-Za-z]{3,}/g) ?? []
  const shouted = words.filter(w => w === w.toUpperCase()).length
  const isShouting = words.length >= 4 && shouted / words.length > 0.6
  if (isShouting || /[!?]{3,}/.test(own)) if (!points.grateful) points.angry = (points.angry ?? 0) + 1
  return points
}

export type Tally = { at: number; points: Partial<Record<Feeling, number>> }

const HALF_LIFE = 10 * 60_000
const ENOUGH = 1.8

/** Adds a message to the running score. Older messages count less and less. */
export function addSigns(tally: Tally, text: string, now: number): { tally: Tally; feeling: Feeling | null } {
  const keep = 0.5 ** (Math.max(0, now - tally.at) / HALF_LIFE)
  const fresh = readSigns(text)
  const points: Partial<Record<Feeling, number>> = {}
  for (const { id } of FEELINGS) {
    const sum = (tally.points[id] ?? 0) * keep + (fresh[id] ?? 0)
    if (sum > 0.05) points[id] = Math.min(sum, 6)
  }
  // The newest message decides between two feelings that are both there.
  const best = FEELINGS.map(f => f.id)
    .filter(id => (points[id] ?? 0) >= ENOUGH && (fresh[id] ?? 0) > 0)
    .sort((a, b) => fresh[b]! - fresh[a]! || points[b]! - points[a]!)[0]
  // Good news clears the bad mood, and the other way round.
  if (best === 'grateful') return { tally: { at: now, points: { grateful: points.grateful! } }, feeling: best }
  if (best) delete points.grateful
  return { tally: { at: now, points }, feeling: best ?? null }
}
