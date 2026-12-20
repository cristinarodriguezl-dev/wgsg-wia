// Criaturas grandes y detalladas en pixel art (editor, ficha y bocadillos).
// Cada cuerpo y cada pieza (orejas, cuernos, alas...) se describe con formas sencillas
// (óvalos, trazos que se afinan, triángulos) sobre una rejilla de 40 x 40 píxeles.
// Luego se "rasteriza" a píxeles: cada píxel toma uno de 3 tonos según le dé la luz
// (arriba a la izquierda) y alrededor de cada capa se pone un contorno de 1 píxel.
// Como las piezas se dibujan dentro de la misma capa que el cuerpo, comparten contorno
// y parecen una sola criatura, no pegotes.
import { extrasOf, ramp } from './pixelArt.js'

export const BIG = 40 // tamaño de la rejilla
const STORE = 4 // píxeles del canvas por píxel de dibujo
const DEFAULT_COLOR = '#a9c79a'
const EYE = '#2a2030'
const CHEEK = '#e8a0a4'
const BONE = ramp('#e6d8b8')

// ---------- Formas ----------

const ellipse = (x, y, rx, ry, angle = 0, tone = null) => ({ kind: 'ellipse', x, y, rx, ry, angle, tone })

// Trazo curvo (curva de Bézier de 3 puntos) que pasa de grosor r0 a r1.
function stroke(points, r0, r1, tone = null) {
  const [a, b, c] = points
  const steps = 24
  const circles = []
  for (let k = 0; k <= steps; k++) {
    const t = k / steps
    const x = (1 - t) ** 2 * a[0] + 2 * (1 - t) * t * b[0] + t * t * c[0]
    const y = (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * b[1] + t * t * c[1]
    circles.push(ellipse(x, y, r0 + (r1 - r0) * t, r0 + (r1 - r0) * t, 0, tone))
  }
  return circles
}

const polygon = (points, tone = null) => ({ kind: 'polygon', points, tone })

// ¿Está el punto dentro de la forma? Devuelve también una "normal" aproximada para sombrear.
function hit(shape, x, y) {
  if (shape.kind === 'ellipse') {
    const cos = Math.cos(shape.angle)
    const sin = Math.sin(shape.angle)
    const dx = x - shape.x
    const dy = y - shape.y
    const u = (dx * cos + dy * sin) / shape.rx
    const v = (-dx * sin + dy * cos) / shape.ry
    if (u * u + v * v > 1) return null
    // normal de vuelta a la pantalla
    return [u * cos - v * sin, u * sin + v * cos]
  }
  const pts = shape.points
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i]
    const [xj, yj] = pts[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  if (!inside) return null
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length
  const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length
  return [(x - cx) / 6, (y - cy) / 6]
}

// ---------- Cuerpos ----------
// Cada cuerpo da sus formas (la última que contiene un píxel es la que lo pinta),
// las piernas o brazos que van delante (con su propio contorno), dónde van los ojos
// y los puntos donde se enganchan las piezas.

const BODIES = {
  biped: {
    shapes: [ellipse(20, 29, 8, 7), ellipse(16, 36, 3, 2.5), ellipse(24, 36, 3, 2.5), ellipse(19, 15, 10.5, 9.5)],
    front: [ellipse(12.5, 28, 2.6, 3.6, 0.5), ellipse(27.5, 28, 2.6, 3.6, -0.5)],
    eyes: [[14, 15], [21, 15]],
    head: { x: 19, y: 15, top: 6, rx: 10.5 },
    back: [26, 25],
    rear: [26, 33],
  },
  quadruped: {
    shapes: [ellipse(25, 26, 12, 6.5), ellipse(11, 18, 8, 7.5)],
    front: [ellipse(16, 33, 2.4, 4), ellipse(31, 33, 2.4, 4)],
    behind: [ellipse(20, 32, 2.2, 3.6), ellipse(35, 31, 2.2, 3.6)],
    eyes: [[7, 18], [13, 18]],
    head: { x: 11, y: 18, top: 10.5, rx: 8 },
    back: [27, 20],
    rear: [34, 22],
  },
  serpentine: {
    shapes: [...stroke([[34, 33], [16, 38], [18, 26]], 3.5, 5.5), ellipse(13, 16, 8, 7)],
    eyes: [[9, 16], [15, 16]],
    head: { x: 13, y: 16, top: 9, rx: 8 },
    back: [21, 25],
    rear: [34, 33],
  },
  radial: {
    shapes: [ellipse(20, 18, 12, 10)],
    front: [...stroke([[12, 25], [10, 31], [12, 36]], 2.4, 1.2), ...stroke([[18, 27], [17, 32], [19, 37]], 2.4, 1.2), ...stroke([[24, 27], [25, 32], [23, 37]], 2.4, 1.2), ...stroke([[29, 24], [31, 30], [29, 35]], 2.4, 1.2)],
    eyes: [[14, 17], [22, 17]],
    head: { x: 20, y: 18, top: 8, rx: 12 },
    back: [28, 16],
    rear: [30, 22],
  },
  ethereal: {
    shapes: [ellipse(20, 22, 10.5, 13), ...stroke([[13, 30], [11, 35], [14, 38]], 3, 1), ...stroke([[20, 32], [20, 36], [18, 39]], 3, 1), ...stroke([[27, 30], [29, 35], [26, 38]], 3, 1)],
    eyes: [[15, 18], [22, 18]],
    head: { x: 20, y: 17, top: 9, rx: 10 },
    back: [27, 22],
    rear: [27, 32],
  },
  amorphous: {
    shapes: [ellipse(21, 30, 14, 7.5), ellipse(17, 21, 9.5, 8.5), ellipse(29, 25, 5, 4)],
    eyes: [[13, 21], [20, 21]],
    head: { x: 17, y: 21, top: 12.5, rx: 9.5 },
    back: [28, 24],
    rear: [33, 30],
  },
}

// ---------- Piezas ----------
// Cada pieza devuelve formas para la capa de detrás (back) o para la del cuerpo (body).

const PARTS = {
  ears: {
    label: 'Orejas',
    make: ({ head }) => ({
      body: [
        polygon([[head.x - head.rx * 0.75, head.top + 4], [head.x - head.rx * 0.95, head.top - 5], [head.x - head.rx * 0.2, head.top + 1.5]]),
        polygon([[head.x + head.rx * 0.2, head.top + 1.5], [head.x + head.rx * 0.65, head.top - 5.5], [head.x + head.rx * 0.8, head.top + 4]]),
      ],
      inner: [
        polygon([[head.x - head.rx * 0.7, head.top + 2], [head.x - head.rx * 0.85, head.top - 3], [head.x - head.rx * 0.4, head.top + 1]]),
        polygon([[head.x + head.rx * 0.35, head.top + 1], [head.x + head.rx * 0.62, head.top - 3.5], [head.x + head.rx * 0.7, head.top + 2]]),
      ],
    }),
  },
  horns: {
    label: 'Cuernos',
    make: ({ head }) => ({
      body: [
        ...stroke([[head.x - head.rx * 0.45, head.top + 2], [head.x - head.rx * 0.8, head.top - 3], [head.x - head.rx * 0.45, head.top - 6]], 1.8, 0.6, 'bone'),
        ...stroke([[head.x + head.rx * 0.35, head.top + 2], [head.x + head.rx * 0.7, head.top - 3], [head.x + head.rx * 0.4, head.top - 6]], 1.8, 0.6, 'bone'),
      ],
    }),
  },
  antennae: {
    label: 'Antenas',
    make: ({ head }) => ({
      body: [
        ...stroke([[head.x - 2, head.top + 1], [head.x - 4, head.top - 4], [head.x - 7, head.top - 6]], 0.7, 0.6),
        ellipse(head.x - 7.5, head.top - 6.5, 1.8, 1.8, 0, 'accent'),
        ...stroke([[head.x + 2, head.top + 1], [head.x + 3, head.top - 4], [head.x + 6, head.top - 7]], 0.7, 0.6),
        ellipse(head.x + 6.5, head.top - 7.5, 1.8, 1.8, 0, 'accent'),
      ],
    }),
  },
  crest: {
    label: 'Cresta',
    make: ({ head }) => ({
      body: [-0.5, 0.05, 0.6].map((t, n) =>
        polygon(
          [
            [head.x + head.rx * (t - 0.3), head.top + 2.5],
            [head.x + head.rx * (t - 0.05) - 1, head.top - 4 - (n === 1 ? 2 : 0)],
            [head.x + head.rx * (t + 0.25), head.top + 2.5],
          ],
          'accent',
        ),
      ),
    }),
  },
  wings: {
    label: 'Alas',
    make: ({ back }) => ({
      // Tres plumas largas en abanico que salen de la espalda.
      back: [
        ellipse(back[0] + 6, back[1] - 2, 2.6, 7.5, 1.2, 'light'),
        ellipse(back[0] + 5, back[1] - 6, 2.8, 8.5, 0.75, 'light'),
        ellipse(back[0] + 2, back[1] - 8, 3, 8.5, 0.3, 'light'),
      ],
    }),
  },
  tail: {
    label: 'Cola',
    make: ({ rear }) => ({
      back: [...stroke([rear, [Math.min(37, rear[0] + 6), rear[1] + 1], [Math.min(35, rear[0] + 3), rear[1] - 9]], 2.6, 1.2), ellipse(Math.min(35, rear[0] + 3), rear[1] - 10, 2.6, 2.6, 0, 'accent')],
    }),
  },
}

// Qué piezas tienen sentido en cada cuerpo.
export const PARTS_BY_BODY = {
  biped: ['ears', 'horns', 'antennae', 'crest', 'wings', 'tail'],
  quadruped: ['ears', 'horns', 'antennae', 'crest', 'wings', 'tail'],
  serpentine: ['horns', 'antennae', 'crest', 'wings'],
  radial: ['horns', 'antennae', 'wings'],
  ethereal: ['ears', 'horns', 'antennae', 'wings'],
  amorphous: ['ears', 'horns', 'antennae', 'wings'],
}
export const PART_LABELS = Object.fromEntries(Object.entries(PARTS).map(([id, p]) => [id, p.label]))

// ---------- Rasterizar ----------

// Tono según la luz (arriba a la izquierda): luz, color medio o sombra, en bloques limpios.
function toneFor(normal) {
  const light = -normal[0] * 0.55 - normal[1] * 0.85
  if (light > 0.4) return 'l'
  if (light > -0.32) return 'm'
  return 'd'
}

// Pinta una capa: rellena con tonos y pone el contorno alrededor (encima de lo de debajo).
function paintLayer(grid, shapes, palettes) {
  if (!shapes.length) return
  const mask = new Array(BIG * BIG).fill(null)
  for (let y = 0; y < BIG; y++) {
    for (let x = 0; x < BIG; x++) {
      for (const shape of shapes) {
        const n = hit(shape, x + 0.5, y + 0.5)
        if (n) mask[y * BIG + x] = { shape, n }
      }
    }
  }
  for (let y = 0; y < BIG; y++) {
    for (let x = 0; x < BIG; x++) {
      const cell = mask[y * BIG + x]
      if (cell) {
        const palette = palettes[cell.shape.tone ?? 'main']
        grid[y * BIG + x] = palette[toneFor(cell.n)]
      }
    }
  }
  const outline = palettes.main.o
  for (let y = 0; y < BIG; y++) {
    for (let x = 0; x < BIG; x++) {
      if (mask[y * BIG + x]) continue
      const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => x + a >= 0 && x + a < BIG && y + b >= 0 && y + b < BIG && mask[(y + b) * BIG + x + a])
      if (near) grid[y * BIG + x] = outline
    }
  }
}

// Dibuja la criatura grande. creature.parts: { body, extras: ['ears', ...] }
export function drawPixelCreatureBig(creature) {
  const color = creature.colors?.main ?? DEFAULT_COLOR
  const main = ramp(color)
  const accentBase = creature.colors?.accent ?? '#e8a0a4'
  const palettes = {
    main,
    light: ramp(mixColor(color, '#ffffff', 0.3)),
    bone: BONE,
    accent: ramp(accentBase),
  }
  const body = BODIES[creature.parts?.body] ?? BODIES.biped
  const allowed = PARTS_BY_BODY[creature.parts?.body] ?? []
  const extras = extrasOf(creature).filter((id) => allowed.includes(id))
  const made = extras.map((id) => PARTS[id].make(body))

  const grid = new Array(BIG * BIG).fill(null)
  // De atrás hacia delante: piezas de detrás, patas del fondo, cuerpo con sus piezas, y lo de delante.
  paintLayer(grid, made.flatMap((m) => m.back ?? []), palettes)
  paintLayer(grid, body.behind ?? [], { ...palettes, main: { ...main, l: main.m, m: main.d } })
  paintLayer(grid, [...made.flatMap((m) => m.body ?? []), ...body.shapes], palettes)
  for (const m of made) for (const shape of m.inner ?? []) {
    for (let y = 0; y < BIG; y++) for (let x = 0; x < BIG; x++) if (hit(shape, x + 0.5, y + 0.5)) grid[y * BIG + x] = CHEEK
  }
  paintLayer(grid, body.front ?? [], palettes)

  // Cara: ojos grandes con brillo, mejillas y boquita.
  for (const [ex, ey] of body.eyes) {
    for (let dy = -2; dy <= 1; dy++) for (let dx = 0; dx <= 1; dx++) grid[(ey + dy) * BIG + ex + dx] = EYE
    grid[(ey - 2) * BIG + ex] = '#ffffff'
    grid[(ey + 3) * BIG + ex - 1] = CHEEK
    grid[(ey + 3) * BIG + ex + 2] = CHEEK
  }
  const [lx, ly] = body.eyes[0]
  const [rx] = body.eyes[1]
  const mouth = Math.round((lx + rx) / 2) + 1
  grid[(ly + 3) * BIG + mouth] = main.o
  grid[(ly + 3) * BIG + mouth - 1] = main.d

  const canvas = document.createElement('canvas')
  canvas.width = BIG * STORE
  canvas.height = BIG * STORE
  const ctx = canvas.getContext('2d')
  grid.forEach((col, k) => {
    if (!col) return
    ctx.fillStyle = col
    ctx.fillRect((k % BIG) * STORE, Math.floor(k / BIG) * STORE, STORE, STORE)
  })
  return canvas
}

function mixColor(a, b, t) {
  const pa = parseInt(a.slice(1), 16)
  const pb = parseInt(b.slice(1), 16)
  return '#' + [16, 8, 0].map((s) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t).toString(16).padStart(2, '0')).join('')
}
