import { describe, expect, test } from 'claude-code/testing'

import { CITIES } from '../hooks/cities'
import { around, civilDate, clockLabel, dayTimes, shiftDate } from '../hooks/times'
import type { Place } from '../hooks/times'

const zero = { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 }
const at = (lat: number, lon: number, tz: string, method: string, asr: 1 | 2 = 1): Place => ({
  lat, lon, tz, method, asr, adjust: zero,
})
const MISSISSAUGA = at(43.589, -79.6441, 'America/Toronto', 'isna')

const minutes = (ms: number, tz: string) => {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false })
    .format(new Date(ms)).split(':').map(Number)
  return h! * 60 + m!
}
// Published clock times, in the order fajr dhuhr asr maghrib isha.
const check = (place: Place, date: string, published: string, slack: number) => {
  const got = dayTimes(place, date)
  published.split(' ').forEach((text, i) => {
    const [h, m] = text.split(':').map(Number)
    const off = Math.abs(minutes(got[i]!.at, place.tz) - (h! * 60 + m!))
    expect(off, `${date} ${got[i]!.prayer}: published ${text}, got ${clockLabel(got[i]!.at, place.tz)}`)
      .toBeLessThanOrEqual(slack)
  })
}

describe('against published timetables', () => {
  // IslamicFinder prints 1 to 3 minutes later than the plain sun position.
  test('Mississauga: IslamicFinder yearly timetable 2026, ISNA', () => {
    const p = at(43.5903, -79.7598, 'America/Toronto', 'isna')
    check(p, '2026-01-01', '06:27 12:24 14:36 16:55 18:20', 3)
    check(p, '2026-03-08', '06:26 13:31 16:42 19:17 20:35', 3)
    check(p, '2026-03-20', '06:04 13:28 16:51 19:32 20:50', 3)
    check(p, '2026-06-21', '03:48 13:22 17:28 21:05 22:55', 3)
    check(p, '2026-10-01', '05:58 13:10 16:26 19:03 20:21', 3)
  })
  test('Mississauga: AlAdhan, ISNA, both sides of the clock changes', () => {
    check(MISSISSAUGA, '2026-01-01', '06:26 12:22 14:34 16:53 18:19', 1)
    check(MISSISSAUGA, '2026-03-09', '06:23 13:29 16:42 19:18 20:36', 1)
    check(MISSISSAUGA, '2026-03-20', '06:03 13:26 16:49 19:31 20:50', 1)
    check(MISSISSAUGA, '2026-06-21', '03:47 13:20 17:27 21:04 22:54', 1)
    check({ ...MISSISSAUGA, asr: 2 }, '2026-06-21', '03:47 13:20 18:41 21:04 22:54', 1)
    check(MISSISSAUGA, '2026-11-01', '05:34 12:02 14:46 17:09 18:30', 1)
  })
  test('Kuala Lumpur: official JAKIM timetable 2026, zone WLY01', () => {
    const p = at(3.139, 101.687, 'Asia/Kuala_Lumpur', 'jakim')
    check(p, '2026-01-01', '06:06 13:19 16:42 19:17 20:31', 4)
    check(p, '2026-03-20', '06:10 13:24 16:29 19:26 20:35', 4)
    check(p, '2026-06-21', '05:52 13:18 16:44 19:27 20:43', 4)
    check(p, '2026-10-01', '05:53 13:06 16:16 19:07 20:16', 4)
  })
  test('Makkah, Cairo, Karachi, Sydney: AlAdhan', () => {
    check(at(21.4225, 39.8262, 'Asia/Riyadh', 'makkah'), '2026-06-21', '04:11 12:22 15:42 19:06 20:36', 1)
    check(at(30.0444, 31.2357, 'Africa/Cairo', 'egypt'), '2026-01-15', '05:21 12:04 14:57 17:17 18:39', 1)
    check(at(24.8607, 67.0011, 'Asia/Karachi', 'karachi', 2), '2026-07-15', '04:25 12:38 17:20 19:24 20:51', 1)
    check(at(-33.8688, 151.2093, 'Australia/Sydney', 'mwl'), '2026-01-01', '04:04 12:59 16:44 20:09 21:46', 1)
  })
  // This masjid uses its own Fajr and Isha rule, so only the others are held to it.
  test('London: East London Mosque 2026, Dhuhr, Asr and Maghrib', () => {
    const p = at(51.5177, -0.0655, 'Europe/London', 'mwl')
    const rows: [string, string, string, string][] = [
      ['2026-01-01', '12:09', '13:46', '16:05'],
      ['2026-03-20', '12:13', '15:26', '18:17'],
      ['2026-03-29', '13:10', '16:35', '19:32'],
      ['2026-06-21', '13:07', '17:25', '21:25'],
      ['2026-10-01', '12:55', '15:56', '18:42'],
    ]
    for (const [date, dhuhr, asr, maghrib] of rows) {
      const got = dayTimes(p, date)
      ;[dhuhr, asr, maghrib].forEach((text, i) => {
        const [h, m] = text.split(':').map(Number)
        const off = Math.abs(minutes(got[i + 1]!.at, p.tz) - (h! * 60 + m!))
        expect(off, `${date} ${got[i + 1]!.prayer} ${text}, got ${clockLabel(got[i + 1]!.at, p.tz)}`).toBeLessThanOrEqual(6)
      })
    }
  })
})

test('minute adjustments and unknown methods', () => {
  const plain = dayTimes(MISSISSAUGA, '2026-05-05')
  const moved = dayTimes({ ...MISSISSAUGA, adjust: { ...zero, asr: 7, isha: -3 } }, '2026-05-05')
  expect(moved.map((m, i) => (m.at - plain[i]!.at) / 60000)).toEqual([0, 0, 7, 0, -3])
  expect(dayTimes({ ...MISSISSAUGA, method: 'gone' }, '2026-05-05')[0]!.at).toBe(plain[0]!.at)
})

test('every city, every week: five prayers, in order, on the right date', () => {
  for (const c of CITIES) {
    const std = -new Date(Date.UTC(2026, 0, 5)).getTimezoneOffset() * 0 + zoneHours(c.tz)
    expect(Math.abs(std - c.lon / 15), `${c.name} longitude fits its zone`).toBeLessThan(3.2)
    const p = at(c.lat, c.lon, c.tz, 'mwl')
    for (let d = 0; d < 365; d += 28) {
      const date = shiftDate('2026-01-03', d)
      const day = dayTimes(p, date)
      for (let i = 0; i < 5; i++) {
        expect(Number.isFinite(day[i]!.at), `${c.name} ${date}`).toBe(true)
        if (i) expect(day[i]!.at, `${c.name} ${date} order`).toBeGreaterThan(day[i - 1]!.at)
      }
      expect(civilDate(day[1]!.at, c.tz)).toBe(date)
    }
  }
})
const zoneHours = (tz: string) => {
  const d = Date.UTC(2026, 0, 5, 12)
  const date = civilDate(d, tz)
  return (Date.parse(date + 'T00:00:00Z') + minutes(d, tz) * 60000 - d) / 3600000
}

test('date line and polar places still work', () => {
  for (const p of [at(1.87, -157.4, 'Pacific/Kiritimati', 'mwl'), at(-13.83, -171.76, 'Pacific/Apia', 'mwl')]) {
    expect(civilDate(dayTimes(p, '2026-02-10')[1]!.at, p.tz)).toBe('2026-02-10')
  }
  for (const date of ['2026-06-21', '2026-12-21']) {
    const day = dayTimes(at(69.65, 18.96, 'Europe/Oslo', 'mwl'), date)
    for (let i = 1; i < 5; i++) expect(day[i]!.at).toBeGreaterThan(day[i - 1]!.at)
  }
})

test('after Isha the next prayer is tomorrow at Fajr, before and after midnight', () => {
  const day = dayTimes(MISSISSAUGA, '2026-12-23')
  const late = around(MISSISSAUGA, day[4]!.at + 60_000)
  expect([late.last.key, late.next.key]).toEqual(['2026-12-23:isha', '2026-12-24:fajr'])
  const small = around(MISSISSAUGA, Date.parse('2026-12-24T07:00:00Z')) // 2 am
  expect([small.last.key, small.next.key]).toEqual(['2026-12-23:isha', '2026-12-24:fajr'])
  expect(small.today[0]!.key).toBe('2026-12-23:fajr')
})

test('an Isha after midnight keeps the date of its evening', () => {
  const p = { ...at(53.8, -1.75, 'Europe/London', 'mwl'), adjust: { ...zero, isha: 90 } }
  const isha = dayTimes(p, '2026-06-21')[4]!
  expect(civilDate(isha.at, p.tz)).toBe('2026-06-22')
  expect(around(p, isha.at + 1000).last.key).toBe('2026-06-21:isha')
})
