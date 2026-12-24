// The drawings, as SVG text. Everything that moves is CSS inside the picture.
import { DUA_FONT, LABEL_FONT, NAME_FONT, TITLE_FONT } from './fonts'
import { PRAYER_ARABIC, PRAYER_NAMES } from './times'
import type { Prayer } from './times'

export const INK = {
  lapis: '#0b1b3d',
  raised: '#13284f',
  line: '#2b4a83',
  glaze: '#46cfc4',
  ivory: '#f7efda',
  mist: '#a9b9da',
  lamp: '#f4b04a',
}

const TILE = 92
export const SEATS = 15

const star = (outer: number) => {
  const inner = (outer * Math.cos(Math.PI / 4)) / Math.cos(Math.PI / 8)
  let d = ''
  for (let k = 0; k < 16; k++) {
    const a = (k * Math.PI) / 8
    const r = k % 2 ? inner : outer
    d += `${k ? 'L' : 'M'}${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`
  }
  return `${d}Z`
}

// How the stars sit for each number of agents: one string to a row, `x` a star.
// Fewer agents get a wider grid, so each one is drawn bigger.
const LAYOUTS: readonly string[] = [
  '',
  'x',
  'xx',
  'xxx',
  'xx/xx',
  'x.x/.x./x.x',
  'xxx/xxx',
  'xxx/.x./xxx',
  'xxx/x.x/xxx',
  'xxx/xxx/xxx',
  'xxxxx/xxxxx',
  '.xxx./xxxxx/.xxx.',
  'xxxx/xxxx/xxxx',
  'xxxxx/.xxx./xxxxx',
  'xxxxx/xx.xx/xxxxx',
  'xxxxx/xxxxx/xxxxx',
]

/** The tile size and the middle of every star, in the 460 by 400 picture. */
export function layout(stars: number): { tile: number; home: [number, number][] } {
  if (stars === 0) return { tile: TILE, home: [] }
  const rows = LAYOUTS[Math.min(stars, SEATS)]!.split('/')
  const columns = rows[0]!.length
  const tile = Math.min(columns < 3 ? 190 : 150, 460 / columns, 285 / rows.length)
  const home: [number, number][] = []
  rows.forEach((row, r) =>
    [...row].forEach((mark, c) => {
      if (mark === 'x')
        home.push([230 + (c - (columns - 1) / 2) * tile, 195 + (r - (rows.length - 1) / 2) * tile])
    }),
  )
  return { tile, home }
}

// Fifteen places along the arch, evenly spaced from the left foot to the right.
const ARCH: [number, number][] = (() => {
  const cubic = (a: number[], b: number[], c: number[], d: number[]) =>
    Array.from({ length: 101 }, (_, i) => {
      const t = i / 100
      const u = 1 - t
      const mix = (n: number) => u ** 3 * a[n]! + 3 * u * u * t * b[n]! + 3 * u * t * t * c[n]! + t ** 3 * d[n]!
      return [mix(0), mix(1)] as [number, number]
    })
  const path: [number, number][] = [
    [124, 380],
    ...cubic([124, 194], [124, 116], [178, 76], [230, 30]),
    ...cubic([230, 30], [282, 76], [336, 116], [336, 194]),
    [336, 380],
  ]
  const run = [0]
  for (let i = 1; i < path.length; i++)
    run.push(run[i - 1]! + Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![1] - path[i - 1]![1]))
  const total = run[run.length - 1]!
  return Array.from({ length: SEATS }, (_, k) => {
    const want = (total * k) / (SEATS - 1)
    const i = Math.max(1, run.findIndex(x => x >= want - 1e-6))
    const t = (want - run[i - 1]!) / (run[i]! - run[i - 1]! || 1)
    return [
      path[i - 1]![0] + t * (path[i]![0] - path[i - 1]![0]),
      path[i - 1]![1] + t * (path[i]![1] - path[i - 1]![1]),
    ]
  })
})()

/** Which arch seat each star walks to, in the order of `layout`. */
export function seats(home: readonly [number, number][]): number[] {
  const order = home
    .map((_, i) => i)
    .sort((a, b) => {
      const [ax, ay] = home[a]!
      const [bx, by] = home[b]!
      return ax - bx || (ax < 230 ? by - ay : ay - by)
    })
  const seat: number[] = []
  order.forEach((star, k) => (seat[star] = Math.floor(((k + 0.5) * SEATS) / home.length)))
  return seat
}

const face = (family: string, data: string) =>
  `@font-face{font-family:${family};src:url(data:font/woff2;base64,${data}) format('woff2')}`
const STILL = '@media(prefers-reduced-motion:reduce){*{animation:none!important}}'
const eyes = (x: number, w: number, h: number, delay: number) =>
  [-x - w, x].map(
    at => `<rect class="eye" x="${at}" y="${-h / 2}" width="${w}" height="${h}" rx="${w / 2}" style="animation-delay:${-delay}s"/>`,
  )

// The pattern lines, shifted so that a star always sits inside a tile.
const pattern = (tile: number, [x, y]: [number, number]) => {
  let net = ''
  const left = x - Math.ceil(x / tile + 0.5) * tile
  const top = y - Math.ceil(y / tile + 0.5) * tile
  for (let cy = top; cy < 400 + tile; cy += tile)
    for (let cx = left; cx < 460 + tile; cx += tile) net += `<use href="#b" x="${cx.toFixed(1)}" y="${cy.toFixed(1)}"/>`
  return net
}

export type Scene = {
  mode: 'work' | 'break'
  count: number
  /** Work only: nothing works, and the stars rest with closed eyes. */
  isResting?: boolean
  /** Work only: the stars come back from the arch first. */
  isReturning?: boolean
  prayer?: Prayer
  time?: string
  /** Drawn this wide, in pixels. */
  width?: number
}

/** The star pattern while agents work, and the arch at prayer time. */
export function sceneSvg({ mode, count, isReturning = false, isResting = false, prayer = 'maghrib', time = '', width = 460 }: Scene): string {
  const stars = Math.min(count, SEATS)
  const { tile, home } = layout(stars)
  const big = tile / TILE
  const seat = seats(home)
  // Fewer lamps are bigger too, so that the arch stays full.
  const lamp = stars > 9 ? 0.62 : stars > 5 ? 0.78 : 0.95
  const isBreak = mode === 'break'
  const moves = isBreak || isReturning

  const agents = home.map(([hx, hy], i) => {
    // Bigger lamps stand a little further out, clear of the door.
    const [sx, sy] = ARCH[seat[i]!]!
    const out = Math.max(0, 25 * lamp - 15.5) / Math.hypot(sx - 230, sy - 230)
    const ax = sx + (sx - 230) * out * 1.3
    const ay = Math.max(27, Math.min(376, sy + (sy - 230) * out))
    const at = (x: number, y: number, by: number) => `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${by.toFixed(3)})`
    const here = at(hx, hy, big)
    const arch = at(ax, ay, lamp)
    const wait = isBreak ? seat[i]! * 0.07 : 0
    const body = `<path class="outline${i % 2 ? ' back' : ''}" pathLength="100" d="${star(TILE / 2)}" style="--t:${(2.6 + ((i * 7) % 5) * 0.45).toFixed(2)}s"/><path class="core" d="${star(25)}"/>${eyes(3, 4, 8, i * 0.7).join('')}`
    const style = `transform:${isBreak ? arch : here};--from:${isBreak ? here : arch};animation-delay:${wait.toFixed(2)}s`
    return `<g class="agent${moves ? ' go' : ''}" style="${style}">${body}</g>`
  })

  // Seats with no agent stay as thin outlines, so the arch still reads.
  const taken = new Set(seat)
  const empty = isBreak
    ? ARCH.map(([x, y], i) =>
        taken.has(i) ? '' : `<path class="empty" d="${star(9)}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"/>`,
      ).join('')
    : ''

  const door = isBreak
    ? `<g class="door"><path d="M146 384V196C146 128 192 92 230 58C268 92 314 128 314 196V384Z" fill="url(#lamp)"/><text x="230" y="222" font-size="50" font-family="SBname,Amiri,serif" direction="rtl">${PRAYER_ARABIC[prayer]}</text><text x="230" y="276" font-size="28" font-family="SBtitle,Amiri,serif">Your turn</text><text x="230" y="304" font-size="18" font-family="SBlabel,Amiri,serif">${PRAYER_NAMES[prayer]}${time ? `, ${time}` : ''}</text></g>`
    : ''

  const css = `${isBreak ? face('SBname', NAME_FONT) + face('SBtitle', TITLE_FONT) + face('SBlabel', LABEL_FONT) : ''}
.net{fill:none;stroke:${INK.line};stroke-width:1.2}
.go{animation:go 1.3s cubic-bezier(.6,0,.2,1) backwards}
@keyframes go{from{transform:var(--from)}}
.outline{fill:none;stroke:${INK.glaze};stroke-width:${(2.2 / Math.sqrt(big)).toFixed(2)};stroke-linecap:round;stroke-dasharray:15 35;animation:run var(--t) linear infinite${isReturning ? ',show .8s .9s backwards' : ''}}
.back{animation-direction:reverse${isReturning ? ',normal' : ''}}
@keyframes run{to{stroke-dashoffset:-100}}
@keyframes show{from{opacity:0}}
.core{fill:${INK.raised};stroke:${INK.glaze};stroke-width:${(1.6 / Math.sqrt(isBreak ? lamp / 0.62 : big)).toFixed(2)}}
.eye{fill:${INK.ivory};stroke:${INK.ivory};stroke-width:.8;transform-box:fill-box;transform-origin:center;animation:blink 5s infinite}
@keyframes blink{0%,95%,100%{transform:scaleY(1)}97.5%{transform:scaleY(.1)}}
${
  isReturning
    ? `.lattice{animation:dim 1.4s backwards}@keyframes dim{from{opacity:.28}}.core{animation:cool 1s backwards}@keyframes cool{from{fill:${INK.lamp};stroke:${INK.ivory}}}`
    : ''
}${
    isBreak
      ? `.lattice{opacity:.28;animation:dark 1.4s backwards}@keyframes dark{from{opacity:1}}
.outline{opacity:0;animation:hide .5s backwards}@keyframes hide{from{opacity:1}}
.core{fill:${INK.lamp};stroke:${INK.ivory};animation:warm .9s backwards}@keyframes warm{from{fill:${INK.raised};stroke:${INK.glaze}}}
.eye{fill:${INK.lapis};stroke:${INK.lapis};transform:scaleY(.25);animation:shut .5s backwards;animation-delay:0s!important}@keyframes shut{from{transform:scaleY(1);fill:${INK.ivory};stroke:${INK.ivory}}}
.empty{fill:none;stroke:${INK.lamp};stroke-width:1;opacity:.45;animation:show 1.2s 1.2s backwards}
.door{animation:show 1.2s 1.5s backwards}.door text{text-anchor:middle;fill:${INK.lapis}}`
      : ''
  }${
    isResting
      ? `.outline{display:none}.core{stroke:${INK.mist};stroke-opacity:.6}.eye{fill:${INK.mist};stroke:${INK.mist};transform:scaleY(.25);animation:none}`
      : ''
  }${STILL}`

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${Math.round((width * 400) / 460)}" viewBox="0 0 460 400"><style>${css}</style><defs><path id="b" d="${star(tile / 2)}"/><linearGradient id="f" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset=".22" stop-color="#fff"/><stop offset=".78" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient><mask id="m"><rect width="460" height="390" fill="url(#f)"/></mask><radialGradient id="lamp" cx=".5" cy=".75" r=".8"><stop offset="0" stop-color="#fff8e6"/><stop offset=".6" stop-color="#fbe3b0"/><stop offset="1" stop-color="${INK.lamp}"/></radialGradient></defs><g class="lattice" mask="url(#m)"><g class="net">${pattern(tile, home[0] ?? [230, 195])}</g></g>${empty}${door}${agents.join('')}</svg>`
}

/** The strip's row of stars. */
export function rowSvg(count: number, isBreak: boolean, isIdle = false): string {
  const stars = Math.max(1, Math.min(count, SEATS))
  const body = Array.from({ length: stars }, (_, i) => {
    const pass = `animation-delay:${(i * 0.16 - 3).toFixed(2)}s`
    return `<g transform="translate(${46 + i * TILE} 46)"><path class="core" d="${star(40)}" style="${pass}"/>${eyes(5, 8, 16, i * 0.7).join('')}</g>`
  }).join('')
  const width = stars * TILE
  const css = isBreak
    ? `.core{fill:${INK.lamp};stroke:${INK.ivory};stroke-width:5}.eye{fill:${INK.lapis};transform-box:fill-box;transform-origin:center;transform:scaleY(.25)}`
    : `.core{fill:${isIdle ? 'none' : INK.raised};stroke:${isIdle ? '#8a94a8' : INK.glaze};stroke-width:5;${isIdle ? '' : 'animation:pass 3s linear infinite'}}@keyframes pass{0%,16%,100%{fill:${INK.raised}}6%{fill:#2b8f96}}.eye{fill:${isIdle ? '#8a94a8' : INK.ivory};transform-box:fill-box;transform-origin:center;${isIdle ? 'transform:scaleY(.25)' : 'animation:blink 5s infinite'}}@keyframes blink{0%,95%,100%{transform:scaleY(1)}97.5%{transform:scaleY(.1)}}`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${(width * 26) / 92}" height="26" viewBox="0 0 ${width} 92"><style>${css}${STILL}</style>${body}</svg>`
}

export type HeaderCell = { prayer: string; time: string; mark: '' | 'done' | 'next' }

/** The five times across the top. */
export function timesSvg(cells: readonly HeaderCell[], width: number): string {
  const step = width / 5
  const font = `font-family="'Segoe UI Variable Text','Segoe UI',system-ui,sans-serif" font-size="12" text-anchor="middle"`
  const body = cells
    .map((cell, i) => {
      const x = step * (i + 0.5)
      const [fill, edge] =
        cell.mark === 'done' ? [INK.glaze, INK.glaze] : cell.mark === 'next' ? [INK.lamp, INK.lamp] : [INK.lapis, INK.mist]
      const ink = cell.mark === 'next' ? INK.ivory : INK.mist
      return `${i ? `<path d="M${x - step + 8} 10H${x - 8}" stroke="${INK.line}"/>` : ''}<rect x="${x - 4.5}" y="5.5" width="9" height="9" transform="rotate(45 ${x} 10)" fill="${fill}" stroke="${edge}" stroke-width="1.5"/><text ${font} x="${x}" y="34" font-weight="500" fill="${ink}">${cell.prayer}</text><text ${font} x="${x}" y="51" fill="${ink}">${cell.time.replace(/ [ap]m$/, '')}</text>`
    })
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="56" viewBox="0 0 ${width} 56">${body}</svg>`
}

const BARE = /[\u064b-\u065f\u0670]/g

/** Splits Arabic into even lines, by an estimate of each word's width. */
export function arabicLines(text: string, size: number, width: number, letter = 0.44): string[] {
  const words = text.split(' ')
  const wide = (word: string) => word.replace(BARE, '').length * size * letter + size * 0.25
  const total = words.reduce((sum, word) => sum + wide(word), 0)
  for (let count = Math.max(1, Math.ceil(total / width)); ; count++) {
    const lines: string[] = []
    let line: string[] = []
    let used = 0
    let left = total
    for (const word of words) {
      const share = left / (count - lines.length)
      if (line.length && lines.length < count - 1 && used + wide(word) / 2 > share) {
        lines.push(line.join(' '))
        left -= used
        line = []
        used = 0
      }
      line.push(word)
      used += wide(word)
    }
    lines.push(line.join(' '))
    const longest = Math.max(...lines.map(l => l.split(' ').reduce((sum, word) => sum + wide(word), 0)))
    if (longest <= width || count >= words.length) return lines
  }
}

/** `isPlain`: for the strip, in ink that suits a light or a dark app. */
export function duaSvg(arabic: string, width: number, isPlain = false): string {
  const size = isPlain ? 20 : width < 340 ? 22 : 27
  const lines = arabicLines(arabic, size, width, isPlain ? 0.33 : 0.44)
  const step = size * 1.95
  const text = lines
    .map((line, i) => `<text x="${width / 2}" y="${(step * (i + 0.66)).toFixed(1)}">${line}</text>`)
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${Math.ceil(step * lines.length)}" viewBox="0 0 ${width} ${Math.ceil(step * lines.length)}"><style>${face('SBdua', DUA_FONT)}text{font:400 ${size}px SBdua,Amiri,'Traditional Arabic',serif;fill:${INK.ivory};text-anchor:middle;direction:rtl}${isPlain ? 'text{fill:#ececea}@media(prefers-color-scheme:light){text{fill:#2b2b29}}' : ''}</style>${text}</svg>`
}
