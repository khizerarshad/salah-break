// Prayer times, worked out on this computer. Nothing here touches the network.
// Sun position: the low-precision solar formulas of the Astronomical Almanac.

export const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const
export type Prayer = (typeof PRAYERS)[number]
export type Minutes = Record<Prayer, number>

export const PRAYER_NAMES: Record<Prayer, string> = {
  fajr: 'Fajr',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  maghrib: 'Maghrib',
  isha: 'Isha',
}
export const PRAYER_ARABIC: Record<Prayer, string> = {
  fajr: 'الفجر',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
}

type Method = {
  id: string
  name: string
  fajr: number
  /** Isha as a sun angle, or as minutes after Maghrib. */
  isha: number
  ishaMinutes?: number
  /** The authority's own built-in minutes. */
  shift?: Partial<Minutes>
}

export const METHODS: readonly Method[] = [
  { id: 'isna', name: 'ISNA, North America', fajr: 15, isha: 15 },
  { id: 'mwl', name: 'Muslim World League', fajr: 18, isha: 17 },
  { id: 'makkah', name: 'Umm al-Qura, Makkah', fajr: 18.5, isha: 0, ishaMinutes: 90 },
  { id: 'egypt', name: 'Egyptian Authority', fajr: 19.5, isha: 17.5 },
  { id: 'karachi', name: 'Karachi University', fajr: 18, isha: 18 },
  { id: 'jakim', name: 'JAKIM, Malaysia', fajr: 18, isha: 18 },
  { id: 'singapore', name: 'MUIS, Singapore', fajr: 20, isha: 18 },
  { id: 'turkey', name: 'Diyanet, Turkey', fajr: 18, isha: 17, shift: { dhuhr: 4, asr: 4, maghrib: 7 } },
  { id: 'dubai', name: 'Dubai', fajr: 18.2, isha: 18.2, shift: { dhuhr: 2, asr: 3, maghrib: 3 } },
  { id: 'kuwait', name: 'Kuwait', fajr: 18, isha: 17.5 },
  { id: 'qatar', name: 'Qatar', fajr: 18, isha: 0, ishaMinutes: 90 },
  { id: 'france', name: 'France, 12 degrees', fajr: 12, isha: 12 },
]

export type Place = {
  lat: number
  lon: number
  /** An IANA zone name, such as America/Toronto. */
  tz: string
  method: string
  /** Shadow length for Asr: 1 is Shafi, Maliki and Hanbali; 2 is Hanafi. */
  asr: 1 | 2
  adjust: Minutes
}

export type Moment = {
  prayer: Prayer
  at: number
  /** Names this prayer on this day, the same in every session. */
  key: string
}

const DAY = 86_400_000
const rad = Math.PI / 180
const sin = (d: number) => Math.sin(d * rad)
const cos = (d: number) => Math.cos(d * rad)
const tan = (d: number) => Math.tan(d * rad)
const turn = (d: number) => ((d % 360) + 360) % 360

function sun(ms: number) {
  const n = ms / DAY + 2440587.5 - 2451545
  const g = turn(357.529 + 0.98560028 * n)
  const q = turn(280.459 + 0.98564736 * n)
  const l = turn(q + 1.915 * sin(g) + 0.02 * sin(2 * g))
  const e = 23.439 - 0.00000036 * n
  const ra = turn(Math.atan2(cos(e) * sin(l), cos(l)) / rad) / 15
  let equation = q / 15 - ra
  if (equation > 12) equation -= 24
  if (equation < -12) equation += 24
  return { declination: Math.asin(sin(e) * sin(l)) / rad, equation }
}

/** The calendar day a moment falls on in a zone, as 2026-12-23. */
export function civilDate(ms: number, tz: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    calendar: 'gregory',
    numberingSystem: 'latn',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(ms))
  const part = (type: string) => parts.find(p => p.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

export function clockLabel(ms: number, tz: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
    .format(new Date(ms))
    .replace(/\s/g, ' ')
    .toLowerCase()
}

function isRamadan(noon: number): boolean {
  try {
    const month = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
      timeZone: 'UTC',
      month: 'numeric',
    }).format(new Date(noon))
    return parseInt(month, 10) === 9
  } catch {
    return false
  }
}

/** The five prayers of one calendar day (`date` as 2026-12-23) at a place. */
export function dayTimes(place: Place, date: string): Moment[] {
  const method = METHODS.find(m => m.id === place.method) ?? METHODS[0]!
  const midnight = Date.parse(`${date}T00:00:00Z`)

  const noonFrom = (base: number) => {
    let t = base + (12 - place.lon / 15) * 3_600_000
    for (let i = 0; i < 3; i++) t = base + (12 - place.lon / 15 - sun(t).equation) * 3_600_000
    return t
  }
  // Near the date line the sun's noon can fall on the neighbouring date.
  let noon = noonFrom(midnight)
  const landed = civilDate(noon, place.tz)
  if (landed !== date) noon = noonFrom(midnight + (landed < date ? DAY : -DAY))

  // When the sun stands `angle` below the horizon (negative: above it).
  const reach = (angle: number, side: -1 | 1, lat: number, from = noon) => {
    let t = from
    for (let i = 0; i < 4; i++) {
      const { declination, equation } = sun(t)
      const middle = from + (sun(from).equation - equation) * 3_600_000
      const c = (-sin(angle) - sin(lat) * sin(declination)) / (cos(lat) * cos(declination))
      if (!(Math.abs(c) <= 1)) return NaN
      t = middle + side * (Math.acos(c) / rad / 15) * 3_600_000
    }
    return t
  }

  // Where the sun does not rise or set that day, use the nearest latitude
  // where it does.
  let lat = place.lat
  while (
    Number.isNaN(reach(0.833, -1, lat)) ||
    Number.isNaN(reach(0.833, 1, lat)) ||
    Number.isNaN(reach(0.833, -1, lat, noon + DAY))
  ) {
    lat -= Math.sign(lat) * 0.5
  }

  const sunrise = reach(0.833, -1, lat)
  const sunset = reach(0.833, 1, lat)
  const night = reach(0.833, -1, lat, noon + DAY) - sunset

  // Far from the equator twilight can last all night: keep Fajr and Isha
  // within half of the night, or a seventh of it beyond 48 degrees.
  const share = night * (Math.abs(lat) > 48 ? 1 / 7 : 1 / 2)
  const dawn = reach(method.fajr, -1, lat)
  const fajr = Number.isNaN(dawn) ? sunrise - share : Math.max(dawn, sunrise - share)
  let isha: number
  if (method.ishaMinutes !== undefined) {
    isha = sunset + (method.id === 'makkah' && isRamadan(noon) ? 120 : method.ishaMinutes) * 60_000
  } else {
    const dusk = reach(method.isha, 1, lat)
    isha = Number.isNaN(dusk) ? sunset + share : Math.min(dusk, sunset + share)
  }

  const lean = Math.abs(lat - sun(noon).declination)
  const asr = reach(-Math.atan(1 / (place.asr + tan(lean))) / rad, 1, lat)

  // Dhuhr starts just after the sun has passed its highest point.
  const raw: Minutes = { fajr, dhuhr: noon + 60_000, asr, maghrib: sunset, isha }

  return PRAYERS.map(prayer => ({
    prayer,
    at:
      Math.round(raw[prayer] / 60_000) * 60_000 +
      ((method.shift?.[prayer] ?? 0) + (place.adjust[prayer] ?? 0)) * 60_000,
    key: `${date}:${prayer}`,
  }))
}

export function shiftDate(date: string, days: number): string {
  return new Date(Date.parse(`${date}T12:00:00Z`) + days * DAY).toISOString().slice(0, 10)
}

export type Around = {
  /** The prayers of the day being shown: until Fajr, still yesterday's. */
  today: Moment[]
  last: Moment
  next: Moment
}

/** Where a moment stands: the prayer it is time for, and the one to come. */
export function around(place: Place, now: number): Around {
  const date = civilDate(now, place.tz)
  const days = [-1, 0, 1, 2].map(d => dayTimes(place, shiftDate(date, d)))
  const all = days.flat().sort((a, b) => a.at - b.at)
  let i = all.findIndex(m => m.at > now)
  if (i < 1) i = 1
  const last = all[i - 1]!
  const next = all[i]!
  const today = days.find(day => day.some(m => m.key === last.key)) ?? days[1]!
  return { today, last, next }
}
