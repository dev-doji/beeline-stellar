// Draws the landing page's isometric artwork into web/public/art-green. Run: node scripts/art.mjs
import { mkdirSync, writeFileSync } from 'node:fs'

const COS = Math.cos(Math.PI / 6)
const light = ['#ffffff', '#e8ece0', '#d3d9c6']
const mid = ['#ddfbea', '#b4f5d0', '#86ecb2']
const dark = ['#00e364', '#00b850', '#008f3e']
const out = new URL('../web/public/art-green/', import.meta.url)

mkdirSync(out, { recursive: true })
const point = (x, y, z) => [(x - y) * COS, (x + y) / 2 - z]
const path = (points, fill, extra = '') => `<path d="M${points.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L')}Z" fill="${fill}" stroke="${fill}" stroke-width="1" stroke-linejoin="round"${extra}/>`

// A box from corner (x, y, z), w along the right axis, d along the left, h up.
function box(x, y, z, w, d, h, [top, left, right]) {
  return path([point(x, y + d, z), point(x + w, y + d, z), point(x + w, y + d, z + h), point(x, y + d, z + h)], left) +
    path([point(x + w, y, z), point(x + w, y + d, z), point(x + w, y + d, z + h), point(x + w, y, z + h)], right) +
    path([point(x, y, z + h), point(x + w, y, z + h), point(x + w, y + d, z + h), point(x, y + d, z + h)], top)
}

// Beeline's hexagon, `size` wide, with its corner at 0 0.
const mark = (size, fill, bar) => `<g transform="scale(${size / 236})"><path fill="${fill}" d="M113 13a10 10 0 0 1 10 0l92 53a10 10 0 0 1 5 9v106a10 10 0 0 1-5 9l-92 53a10 10 0 0 1-10 0l-92-53a10 10 0 0 1-5-9v-23a10 10 0 0 1 10-10h72a20 20 0 0 0 0-40H26a10 10 0 0 1-10-10V75a10 10 0 0 1 5-9z"/><path fill="${bar}" d="M14 108h84a20 20 0 0 1 0 40H14a20 20 0 0 1 0-40z"/></g>`

// Flat drawing lying on a box's top, centred on (x, y): squashed rather than skewed, so it still reads.
const lying = (x, y, z, size, inner) => {
  const [px, py] = point(x, y, z)
  return `<g transform="translate(${px.toFixed(1)} ${py.toFixed(1)}) scale(1 .6) translate(${-size / 2} ${-size / 2})">${inner}</g>`
}

const shadow = (cx, cy, rx) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${rx * 0.32}" fill="url(#shade)"/>`

function save(name, viewBox, body) {
  writeFileSync(new URL(`${name}.svg`, out), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"><defs><radialGradient id="shade"><stop offset="0" stop-color="#111" stop-opacity=".22"/><stop offset="1" stop-color="#111" stop-opacity="0"/></radialGradient></defs>${body}</svg>\n`)
}

// Hero: an exchange with its lid lifted and rows of assets inside.
{
  let art = shadow(0, 215, 290)
  const pipe = (from, bend, to) => {
    const d = `M${point(...from)}Q${point(...bend)} ${point(...to)}`
    const [ex, ey] = point(...to)
    return `<ellipse cx="${ex}" cy="${ey + 12}" rx="30" ry="16" fill="#85837d"/><ellipse cx="${ex}" cy="${ey + 6}" rx="30" ry="16" fill="#dad8d0"/><path d="${d}" fill="none" stroke="#a3a19a" stroke-width="28" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#ecebe6" stroke-width="19" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#008f3e" stroke-width="6" stroke-linecap="round" stroke-dasharray="0 15"/>`
  }
  art += pipe([-100, 30, 24], [-190, 40, 40], [-185, 60, -45]) + pipe([30, -100, 24], [40, -190, 40], [60, -185, -45])
  art += box(-110, -110, -20, 220, 220, 62, light) + box(-96, -96, 42, 192, 192, 6, dark)
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) art += box(-84 + i * 46, -84 + j * 46, 48, 32, 32, 8 + ((i * 3 + j * 5) % 4) * 7, (i + j) % 3 === 0 ? dark : (i + j) % 3 === 1 ? mid : light)
  art += pipe([110, 40, 12], [200, 45, 30], [200, 40, -60]) + pipe([40, 110, 12], [45, 200, 30], [40, 200, -60])
  for (const [x, y] of [[-96, 96], [96, -96], [96, 96]]) art += `<path d="M${point(x, y, 48)}L${point(x, y, 148)}" stroke="#85837d" stroke-width="3" stroke-dasharray="2 9" stroke-linecap="round" fill="none"/>`
  art += box(-108, -108, 150, 216, 216, 58, dark) + box(-90, -90, 208, 180, 180, 8, dark)
  art += lying(0, 0, 216, 132, mark(132, '#111111', '#ffffff'))
  save('hero', '-310 -345 620 660', art)
}

// Five small objects for the map of the app.
const icons = {
  markets: [0, 1, 2].map((i) => box(-42 + i * 30, -12, 0, 22, 22, 24 + i * 22, i === 2 ? mid : light)).join(''),
  trade: box(-40, -10, 0, 40, 40, 14, mid) + box(-40, -10, 16, 40, 40, 14, light) + box(8, -34, 0, 40, 40, 14, light) + box(8, -34, 16, 40, 40, 14, light) + box(8, -34, 32, 40, 40, 14, mid),
  exit: [0, 1, 2, 3].map((i) => box(-34, -34, i * 16, 68, 68, 9, i === 3 ? light : mid)).join('') + lying(0, 0, 57, 52, mark(52, '#2a2925', '#fbfaf7')),
  portfolio: box(-38, -38, 0, 76, 76, 34, light) + box(-28, -28, 34, 24, 56, 26, mid) + box(2, -28, 34, 24, 56, 16, light),
  approval: box(-40, -40, 0, 80, 80, 16, light) + lying(0, 0, 16, 80, '<path d="M18 40l15 16 30-34" fill="none" stroke="#161614" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>'),
}
for (const [name, body] of Object.entries(icons)) save(name, '-80 -88 160 140', body)

// How a round works: three steps, each higher than the last.
{
  let art = shadow(10, 130, 250)
  art += box(-185, -60, -10, 370, 120, 14, light)
  const steps = [[-175, 30, light], [-44, 68, mid], [87, 108, dark]]
  steps.forEach(([x, h, tone], i) => {
    art += box(x, -48, 4, 86, 96, h, tone)
    art += lying(x + 43, 0, 4 + h, 0, `<text x="0" y="20" text-anchor="middle" font-family="Inter,system-ui,sans-serif" font-size="52" font-weight="300" fill="#111111">${i + 1}</text>`)
  })
  save('steps', '-260 -200 520 420', art)
}

// Call to action: blocks of orders gathered on one base.
{
  let art = shadow(0, 175, 240) + box(-110, -110, -10, 220, 220, 48, light) + box(-96, -96, 38, 192, 192, 5, mid)
  const towers = [[-80, -80, 3], [6, -80, 2], [-80, 6, 2], [6, 6, 1]]
  for (const [x, y, n] of towers) for (let i = 0; i < n; i++) art += box(x, y, 50 + i * 42, 70, 70, 26, i === n - 1 ? dark : light)
  save('blocks', '-250 -230 500 500', art)
}

save('cube', '-40 -50 80 90', box(-22, -22, -18, 44, 44, 40, light))
