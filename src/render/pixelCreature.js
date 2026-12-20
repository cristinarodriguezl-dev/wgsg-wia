// Criaturas grandes y detalladas en pixel art (editor, ficha y bocadillos).
//
// Cómo se dibuja:
// 1. Cada cuerpo y cada pieza se describe con formas sencillas (óvalos, tubos curvos que se
//    afinan, polígonos) en unidades de 0 a 64; se pintan a 2 píxeles por unidad y con margen. Cada forma tiene un "grupo"
//    (cuerpo, brazo, pluma...) y un orden (las de después tapan a las de antes).
// 2. Cada forma es como un cojín: tiene "altura" en el centro y cae hacia los bordes. Las
//    formas del mismo grupo se funden con una unión suave, así las orejas, el cuello o la
//    cola nacen del cuerpo sin costura.
// 3. Con esa altura se calcula hacia dónde mira cada píxel y cuánta luz le da (luz arriba a
//    la izquierda). La luz se convierte en 5 tonos; las sombras tiran a frío (morado) y las
//    luces a cálido, como en el pixel art hecho a mano.
// 4. Entre grupos distintos se pinta una línea fina y una sombra de contacto (el brazo sobre
//    la tripa, una pluma sobre otra). El contorno exterior es más suave del lado de la luz.
// 5. Se limpian los píxeles sueltos y se añaden ojos (con su color), mofletes y boca.
import { extrasOf } from './pixelArt.js'

const DEFAULT_COLOR = '#a9c79a'
const LIGHT = normalize([-0.55, -0.75, 0.7]) // de dónde viene la luz (x, y hacia abajo, z hacia ti)

// ---------- Colores ----------

function hexToHsl(hex) {
  const n = parseInt(hex.slice(1), 16)
  const r = (n >> 16) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, s, l]
}

function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360
  s = Math.min(1, Math.max(0, s))
  l = Math.min(1, Math.max(0, l))
  const k = (n) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return '#' + [f(0), f(8), f(4)].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')
}

// Gira el tono hacia otro (por el camino corto) como mucho `amount` grados.
function towardHue(h, target, amount) {
  const diff = ((target - h + 540) % 360) - 180
  return h + Math.sign(diff) * Math.min(Math.abs(diff), amount)
}

// Rampa de 5 tonos (de más luz a más sombra) más el contorno, con luces cálidas y sombras frías.
function ramp5(hex) {
  const [h, s, l] = hexToHsl(hex)
  const tones = [
    hslToHex(towardHue(h, 50, 14), s * 0.85, l + (1 - l) * 0.5),
    hslToHex(towardHue(h, 50, 7), s * 0.95, l + (1 - l) * 0.24),
    hex,
    hslToHex(towardHue(h, 255, 10), s * 0.95, l * 0.8),
    hslToHex(towardHue(h, 260, 18), s * 0.78, l * 0.63),
  ]
  const outline = hslToHex(towardHue(h, 270, 24), Math.min(0.4, s * 0.7), Math.max(0.12, l * 0.3))
  const soft = hslToHex(towardHue(h, 265, 22), s * 0.8, l * 0.47)
  return { tones, outline, soft }
}

function mixHex(a, b, t) {
  const pa = parseInt(a.slice(1), 16)
  const pb = parseInt(b.slice(1), 16)
  return '#' + [16, 8, 0].map((sh) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t).toString(16).padStart(2, '0')).join('')
}

// ---------- Formas ----------
// opts: tone (paleta), group (las del mismo grupo se funden), flat (cojín más plano),
// paint (solo pinta color, sin bulto: tripa, interior de la oreja).

const shapeOf = (kind, data, opts = {}) => ({ kind, ...data, tone: opts.tone ?? 'main', group: opts.group ?? 'body', flat: opts.flat ?? 1, paint: opts.paint ?? false })

const ellipse = (x, y, rx, ry, angle = 0, opts) => shapeOf('ellipse', { x, y, rx, ry, angle, box: [x - Math.max(rx, ry), y - Math.max(rx, ry), x + Math.max(rx, ry), y + Math.max(rx, ry)] }, opts)

// Tubo curvo (Bézier de 3 puntos). radius(t) da el grosor a lo largo; toneAt(t) puede cambiar la paleta.
function tube(points, radius, opts = {}, toneAt = null) {
  const [a, b, c] = points
  const steps = 28
  const out = []
  for (let k = 0; k <= steps; k++) {
    const t = k / steps
    const x = (1 - t) ** 2 * a[0] + 2 * (1 - t) * t * b[0] + t * t * c[0]
    const y = (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * b[1] + t * t * c[1]
    const r = typeof radius === 'function' ? radius(t) : radius
    if (r > 0.2) out.push(ellipse(x, y, r, r, 0, { ...opts, tone: toneAt?.(t) ?? opts.tone }))
  }
  return out
}
const taper = (r0, r1) => (t) => r0 + (r1 - r0) * t

const polygon = (points, opts) => {
  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  return shapeOf('polygon', { points, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }, opts)
}

// Altura de la forma en el punto (null si está fuera). Los óvalos son cúpulas;
// los polígonos suben desde el borde y se aplanan.
function heightAt(shape, x, y) {
  const [x0, y0, x1, y1] = shape.box
  if (x < x0 || x > x1 || y < y0 || y > y1) return null
  if (shape.kind === 'ellipse') {
    const cos = Math.cos(shape.angle)
    const sin = Math.sin(shape.angle)
    const dx = x - shape.x
    const dy = y - shape.y
    const u = (dx * cos + dy * sin) / shape.rx
    const v = (-dx * sin + dy * cos) / shape.ry
    const q = u * u + v * v
    if (q > 1) return null
    return Math.sqrt(1 - q) * Math.min(shape.rx, shape.ry) * shape.flat
  }
  const pts = shape.points
  let inside = false
  let best = Infinity
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i]
    const [xj, yj] = pts[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
    const ex = xj - xi
    const ey = yj - yi
    const t = Math.max(0, Math.min(1, ((x - xi) * ex + (y - yi) * ey) / (ex * ex + ey * ey)))
    best = Math.min(best, Math.hypot(x - xi - t * ex, y - yi - t * ey))
  }
  if (!inside) return null
  return Math.sqrt(Math.min(best, 4) * 4) * shape.flat
}

// Unión suave: cerca del encuentro de dos formas, la altura se redondea en vez de hacer esquina.
function smoothMax(a, b, r = 4) {
  const h = Math.max(r - Math.abs(a - b), 0)
  return Math.max(a, b) + (h * h) / (4 * r)
}

function normalize(v) {
  const len = Math.hypot(...v)
  return v.map((c) => c / len)
}

// ---------- Cuerpos ----------
// shapes: lista en orden de atrás hacia delante. eyes: centro de cada ojo.
// head/back/rear: dónde se enganchan las piezas.

function bodyDef(id) {
  switch (id) {
    case 'quadruped':
      return {
        shapes: [
          ellipse(35, 50, 3.4, 6.5, 0, { group: 'far', tone: 'far' }),
          ellipse(54, 49, 3.4, 6.5, 0, { group: 'far2', tone: 'far' }),
          ellipse(40, 41, 16, 9.5),
          // Cuello: un tubo que sube del pecho a la cabeza y se nota más estrecho que ambos.
          ...tube([[31, 39], [26, 35], [22, 30]], taper(7, 5.5)),
          ellipse(19, 25, 11.5, 10.5),
          ellipse(12, 29.5, 5, 3.6, 0.1),
          ellipse(28, 51, 4, 7, 0.05, { group: 'legA' }),
          ellipse(50, 50, 4, 7, -0.05, { group: 'legB' }),
        ],
        toes: [[28, 57.4], [50, 56.4]],
        eyes: [[14, 24.5], [23.5, 24.5]],
        head: { x: 19, y: 25, top: 14.5, rx: 11.5 },
        back: [36, 32],
        rear: [54, 37],
        tail: [[54, 37], [63, 38], [57, 18]],
      }
    case 'serpentine':
      return {
        shapes: [
          ...tube([[56, 52], [62, 49], [60, 42]], taper(5.5, 1.5)),
          // El cuerpo engorda hacia el medio y se estrecha en un cuello que sube hasta la cabeza.
          ...tube([[56, 52], [24, 66], [25, 32]], (t) => (t < 0.55 ? 5.5 + 3.5 * (t / 0.55) : 9 - 3.8 * ((t - 0.55) / 0.45))),
          ...tube([[50, 55], [27, 63], [27, 40]], (t) => (t < 0.6 ? 2.5 + 2.5 * (t / 0.6) : 5 - 2.5 * ((t - 0.6) / 0.4)), { tone: 'belly', paint: true }),
          ellipse(22, 25, 13, 11.5),
          ellipse(19, 31, 7, 4, 0, { tone: 'belly', paint: true }),
        ],
        eyes: [[15.5, 26.5], [27.5, 26.5]],
        head: { x: 22, y: 25, top: 13.5, rx: 13 },
        back: [36, 42],
        rear: [58, 48],
      }
    case 'radial':
      return {
        shapes: [
          // Los tentáculos nacen por debajo de la campana (van detrás de ella), así el borde
          // de la campana los tapa y salen lejos de la cara. Los de los lados, más oscuros.
          ...tube([[19, 36], [12, 47], [16, 57]], taper(3.4, 1.4), { group: 't1', tone: 'far' }),
          ...tube([[45, 36], [52, 47], [48, 57]], taper(3.4, 1.4), { group: 't5', tone: 'far' }),
          ...tube([[25, 38], [21, 50], [25, 60]], taper(3.8, 1.5), { group: 't2' }),
          ...tube([[39, 38], [43, 50], [39, 60]], taper(3.8, 1.5), { group: 't4' }),
          ...tube([[32, 39], [33, 50], [30, 61]], taper(3.8, 1.5), { group: 't3' }),
          ellipse(32, 28, 19, 15.5),
          ellipse(32, 40, 16, 4.5, 0, { tone: 'belly', paint: true }),
          ellipse(43, 18, 2.2, 1.6, 0, { tone: 'accent', paint: true }),
          ellipse(47, 24, 1.6, 1.3, 0, { tone: 'accent', paint: true }),
          ellipse(20, 17, 1.6, 1.3, 0, { tone: 'accent', paint: true }),
        ],
        eyes: [[24.5, 29.5], [39.5, 29.5]],
        head: { x: 32, y: 28, top: 13, rx: 19 },
        back: [44, 24],
        wingRoots: [[25, 24], [39, 24]],
        wingSpan: 21,
        rear: [48, 34],
      }
    case 'ethereal':
      return {
        shapes: [
          ...tube([[22, 44], [18, 52], [22, 60]], taper(5, 1.2)),
          ...tube([[32, 46], [33, 54], [29, 61]], taper(5, 1.2)),
          ...tube([[42, 44], [46, 52], [42, 60]], taper(5, 1.2)),
          ellipse(32, 31, 16, 18),
          ellipse(13.5, 42, 3.2, 6.5, 0.75, { group: 'armA' }),
          ellipse(50.5, 42, 3.2, 6.5, -0.75, { group: 'armB' }),
        ],
        eyes: [[25.5, 30.5], [38.5, 30.5]],
        head: { x: 32, y: 25, top: 13, rx: 16 },
        back: [42, 32],
        wingRoots: [[26, 28], [38, 28]],
        wingSpan: 19,
        rear: [44, 48],
      }
    case 'amorphous':
      return {
        shapes: [
          ellipse(35, 49, 23, 11),
          ellipse(48, 41, 8.5, 6.5),
          ellipse(27, 35, 15, 13),
          ellipse(33, 53, 16, 5, 0, { tone: 'belly', paint: true }),
        ],
        drips: true,
        eyes: [[21.5, 35.5], [33.5, 35.5]],
        head: { x: 27, y: 35, top: 22, rx: 15 },
        back: [46, 38],
        rear: [55, 47],
      }
    default:
      // Bípedo: cabeza grande, cuello corto, cuerpo pequeño, bracitos y pies.
      return {
        shapes: [
          ellipse(32, 47.5, 11, 9.5),
          ellipse(32, 37.5, 6.5, 3.5),
          ellipse(32, 24, 14.5, 12.5),
          ellipse(32, 49.5, 6.5, 6, 0, { tone: 'belly', paint: true }),
          ellipse(26, 57.5, 5, 3.4, 0, { group: 'footA' }),
          ellipse(38, 57.5, 5, 3.4, 0, { group: 'footB' }),
          ellipse(21.5, 46, 3.3, 6.5, 0.4, { group: 'armA' }),
          ellipse(42.5, 46, 3.3, 6.5, -0.4, { group: 'armB' }),
        ],
        toes: [[26, 59.2], [38, 59.2]],
        eyes: [[26.5, 25], [37.5, 25]],
        head: { x: 32, y: 24, top: 11.5, rx: 14.5 },
        back: [41, 43],
        wingRoots: [[27, 43], [37, 43]],
        wingSpan: 15,
        rear: [41, 52],
        tail: [[41, 52], [61, 57], [55, 37]],
      }
  }
}

// ---------- Piezas ----------
// Cada pieza devuelve formas para detrás del cuerpo (back), pegadas al cuerpo (body,
// se funden con él) o por encima (top).

const PARTS = {
  ears: {
    label: 'Orejas',
    make: ({ head }) => {
      const { x, top, rx } = head
      // Cada oreja es un triángulo cuya base queda metida dentro de la cabeza, así nace de ella
      // y la unión suave la funde con la coronilla. El interior rosa es el mismo triángulo encogido.
      const ear = (s) => {
        const outer = [x + s * rx * 0.8, top + 8.5]
        const inner = [x + s * rx * 0.15, top + 2.5]
        const tip = [x + s * rx * 0.74, top - 7]
        const tri = [outer, tip, inner]
        const cx = (outer[0] + tip[0] + inner[0]) / 3
        const cy = (outer[1] + tip[1] + inner[1]) / 3
        const shrink = tri.map(([px, py]) => [cx + (px - cx) * 0.5, cy + (py - cy) * 0.55 - 0.5])
        return [polygon(tri, { flat: 1.6 }), polygon(shrink, { tone: 'inner', paint: true })]
      }
      return { body: [...ear(-1), ...ear(1)] }
    },
  },
  horns: {
    label: 'Cuernos',
    make: ({ head }) => {
      const { x, top, rx } = head
      const horn = (s, g) => tube([[x + s * rx * 0.42, top + 3], [x + s * rx * 0.78, top - 5], [x + s * rx * 0.38, top - 10]], taper(2.9, 0.7), { tone: 'bone', group: g })
      return { top: [...horn(-1, 'hornA'), ...horn(1, 'hornB')] }
    },
  },
  antennae: {
    label: 'Antenas',
    make: ({ head }) => {
      const { x, top } = head
      return {
        top: [
          ...tube([[x - 3, top + 2], [x - 5, top - 6], [x - 10, top - 9]], taper(1.1, 0.8), { group: 'antA' }),
          ellipse(x - 10.5, top - 10, 2.6, 2.1, 0.5, { tone: 'accent', group: 'antA' }),
          ...tube([[x + 3, top + 2], [x + 5, top - 6], [x + 9, top - 10]], taper(1.1, 0.8), { group: 'antB' }),
          ellipse(x + 9.5, top - 11, 2.6, 2.1, -0.5, { tone: 'accent', group: 'antB' }),
        ],
      }
    },
  },
  crest: {
    label: 'Cresta',
    make: ({ head }) => {
      const { x, top, rx } = head
      // Tres mechones de pelo que nacen dentro de la coronilla (mismo grupo que el cuerpo, así se
      // funden con la cabeza) y se peinan hacia atrás. La raíz es del color del cuerpo y solo
      // lo que sobresale toma el color de los detalles.
      const tuft = (dx, len) => tube([[x + dx, top + 4], [x + dx - 1.5, top - len * 0.55], [x + dx + len * 0.55, top - len]], taper(2.3, 0.3), {}, (t) => (t < 0.38 ? 'main' : 'accent'))
      return { body: [...tuft(-rx * 0.42, 7), ...tuft(rx * 0.36, 6.5), ...tuft(-rx * 0.03, 9.5)] }
    },
  },
  wings: {
    label: 'Alas',
    // Los cuerpos de perfil enseñan un ala (la otra queda tapada); los que miran de frente
    // (wingRoots) enseñan dos, una a cada lado, simétricas.
    make: ({ back, wingRoots, wingSpan = 14 }) => {
      const wing = ([bx, by], s, id) => {
        // Un brazo del ala que sube desde la espalda y cinco plumas largas que cuelgan de él.
        const end = Math.max(4, Math.min(59, bx + s * wingSpan))
        const arm = [[bx, by], [bx + s * 3, by - 13], [end, by - 17]]
        const at = (t) => [(1 - t) ** 2 * arm[0][0] + 2 * (1 - t) * t * arm[1][0] + t * t * arm[2][0], (1 - t) ** 2 * arm[0][1] + 2 * (1 - t) * t * arm[1][1] + t * t * arm[2][1]]
        const feathers = [1, 0.8, 0.6, 0.4, 0.2].map((t, k) => {
          const [fx, fy] = at(t)
          const len = 9.5 - k * 1.1
          return ellipse(fx + s, fy + len * 0.7, 2.4, len, s * (0.35 - k * 0.07), { tone: 'wing', group: id + 'feather' + k })
        })
        return [...feathers, ...tube(arm, taper(3.2, 2.4), { tone: 'wing', group: id + 'arm' })]
      }
      if (wingRoots) return { back: [...wing(wingRoots[0], -1, 'L'), ...wing(wingRoots[1], 1, 'R')] }
      return { back: wing(back, 1, 'R') }
    },
  },
  tail: {
    label: 'Cola',
    make: ({ tail }) => {
      // Cola de zorro: nace fina, se hincha como un plumero y acaba en punta, con la punta de otro color.
      const radius = (t) => (t < 0.55 ? 1.8 + 3.6 * Math.sin((Math.PI / 2) * (t / 0.55)) : 0.3 + 5.1 * Math.cos((Math.PI / 2) * ((t - 0.55) / 0.45)) ** 0.7)
      return { back: tube(tail, radius, { group: 'tail' }, (t) => (t > 0.8 ? 'accent' : 'main')) }
    },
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
// Las formas se describen en "unidades" (0 a 64). Se pintan a 2 píxeles por unidad y con
// margen alrededor, para que cuernos, alas o colas nunca se corten por el borde.

const SCALE = 2 // píxeles de dibujo por unidad
// Margen libre: más arriba (cuernos, antenas) que abajo, donde solo están los pies.
const MARGIN_SIDE = 5
const MARGIN_TOP = 8
export const BIG = (64 + MARGIN_SIDE * 2) * SCALE // tamaño de la rejilla en píxeles (148)
const STORE = 2 // píxeles del canvas por píxel de dibujo
const toUnitX = (p) => (p + 0.5) / SCALE - MARGIN_SIDE // centro de un píxel, en unidades
const toUnitY = (p) => (p + 0.5) / SCALE - MARGIN_TOP
const toPixelX = (u) => Math.floor((u + MARGIN_SIDE) * SCALE)
const toPixelY = (u) => Math.floor((u + MARGIN_TOP) * SCALE)

// Altura del grupo en un punto: unión suave de las formas del grupo que lo contienen.
function groupHeight(groupShapes, x, y) {
  let h = null
  for (const s of groupShapes) {
    if (s.paint) continue
    const v = heightAt(s, x, y)
    if (v === null) continue
    h = h === null ? v : smoothMax(h, v)
  }
  return h ?? 0
}

// Qué tono (0 = más luz, 4 = más sombra) le toca a un píxel según su luz.
function toneIndex(light) {
  if (light > 0.93) return 0
  if (light > 0.74) return 1
  if (light > 0.44) return 2
  if (light > 0.16) return 3
  return 4
}

// Tramado 2x2: en el borde entre dos tonos alterna píxeles en damero, como en el pixel art
// hecho a mano, para que el paso de un tono a otro sea suave y no una línea dura.
const BAYER = [0, 2, 3, 1]
const ditherAt = (x, y) => (BAYER[(x & 1) + (y & 1) * 2] / 3 - 0.5) * 0.07

const NEIGHBORS = [[1, 0], [-1, 0], [0, 1], [0, -1]]
export const DEFAULT_EYE_COLOR = '#4b3d7a'
const EYE_DARK = '#221a2c'

// Las criaturas ya dibujadas se guardan para no repetir el trabajo (el editor pide muchas).
const cache = new Map()

export function drawPixelCreatureBig(creature) {
  const key = JSON.stringify([creature.parts, creature.colors])
  if (!cache.has(key)) {
    if (cache.size > 80) cache.delete(cache.keys().next().value)
    cache.set(key, paintCreature(creature))
  }
  const source = cache.get(key)
  const canvas = document.createElement('canvas')
  canvas.width = source.width
  canvas.height = source.height
  canvas.getContext('2d').drawImage(source, 0, 0)
  return canvas
}

function paintCreature(creature) {
  const color = creature.colors?.main ?? DEFAULT_COLOR
  const accent = creature.colors?.accent ?? '#e8a0a4'
  const eyeColor = creature.colors?.eyes ?? DEFAULT_EYE_COLOR
  const main = ramp5(color)
  const palettes = {
    main,
    belly: ramp5(mixHex(color, '#fff3de', 0.45)),
    wing: ramp5(mixHex(color, '#ffffff', 0.32)),
    far: { ...main, tones: [main.tones[2], main.tones[3], main.tones[3], main.tones[4], main.tones[4]] },
    accent: ramp5(accent),
    bone: ramp5('#e9dcc0'),
    inner: ramp5(mixHex('#e8a0a4', color, 0.25)),
  }

  const bodyId = creature.parts?.body in PARTS_BY_BODY ? creature.parts.body : 'biped'
  const body = bodyDef(bodyId)
  const allowed = PARTS_BY_BODY[bodyId]
  const made = extrasOf(creature)
    .filter((id) => allowed.includes(id))
    .map((id) => PARTS[id].make(body))

  // Orden de atrás hacia delante: piezas de detrás, cuerpo, piezas que se funden con él y piezas de encima.
  const shapes = [...made.flatMap((m) => m.back ?? []), ...body.shapes, ...made.flatMap((m) => m.body ?? []), ...made.flatMap((m) => m.top ?? [])]
  shapes.forEach((sh, z) => (sh.z = z))
  const groups = new Map()
  for (const sh of shapes) {
    if (!groups.has(sh.group)) groups.set(sh.group, [])
    groups.get(sh.group).push(sh)
  }

  const N = BIG
  // 1. Quién ocupa cada píxel (la forma de más delante).
  const owner = new Array(N * N).fill(null)
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const ux = toUnitX(x)
      const uy = toUnitY(y)
      for (const sh of shapes) if (heightAt(sh, ux, uy) !== null) owner[y * N + x] = sh
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= N || y >= N ? null : owner[y * N + x])

  // 2. Luz de cada píxel a partir de la altura de su grupo (con un poco de tramado).
  const tone = new Array(N * N).fill(-1)
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const sh = owner[y * N + x]
      if (!sh) continue
      const list = groups.get(sh.group)
      const cx = toUnitX(x)
      const cy = toUnitY(y)
      const e = 0.5
      const dx = (groupHeight(list, cx + e, cy) - groupHeight(list, cx - e, cy)) / (2 * e)
      const dy = (groupHeight(list, cx, cy + e) - groupHeight(list, cx, cy - e)) / (2 * e)
      const n = normalize([-dx, -dy, 1])
      const h = groupHeight(list, cx, cy)
      const light = n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]
      tone[y * N + x] = toneIndex(light * 0.9 + Math.min(1, h / 10) * 0.12 + ditherAt(x, y))
    }
  }

  // 3. Limpieza: un píxel suelto con un tono distinto a todos sus vecinos toma el más repetido.
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const k = y * N + x
      const sh = owner[k]
      if (!sh) continue
      const near = NEIGHBORS.map(([a, b]) => (at(x + a, y + b)?.group === sh.group ? tone[(y + b) * N + x + a] : null)).filter((v) => v !== null)
      if (near.length === 4 && !near.includes(tone[k]) && near.every((v) => v === near[0])) tone[k] = near[0]
    }
  }

  // 4. Sombra de contacto (lo que queda justo debajo o a la derecha de una pieza de delante)
  //    y luz rebotada (una franja más clara en el borde en sombra, abajo a la derecha).
  const finalTone = tone.slice()
  const CONTACT = [[-1, -1], [0, -1], [-1, 0], [0, -2], [-2, 0], [-1, -2], [0, -3], [-3, 0]]
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const k = y * N + x
      const sh = owner[k]
      if (!sh) continue
      const covered = CONTACT.some(([a, b]) => {
        const o = at(x + a, y + b)
        return o && o.group !== sh.group && o.z > sh.z
      })
      if (covered) finalTone[k] = Math.min(4, tone[k] + 1)
      else if (tone[k] >= 3 && (!at(x + 2, y) || !at(x, y + 2)) && at(x + 1, y) && at(x, y + 1)) finalTone[k] = tone[k] - 1
    }
  }

  // 5. Color: tonos, líneas finas entre grupos y contorno (más suave del lado de la luz).
  const grid = new Array(N * N).fill(null)
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const k = y * N + x
      const sh = owner[k]
      if (!sh) continue
      const palette = palettes[sh.tone] ?? palettes.main
      const behind = NEIGHBORS.some(([a, b]) => {
        const o = at(x + a, y + b)
        return o && o.group !== sh.group && o.z > sh.z
      })
      grid[k] = behind ? palette.soft : palette.tones[finalTone[k]]
    }
  }
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (owner[y * N + x]) continue
      const inside = NEIGHBORS.map(([a, b]) => ({ sh: at(x + a, y + b), a, b })).filter((n) => n.sh)
      if (!inside.length) continue
      const sh = inside.reduce((p, q) => (q.sh.z > p.sh.z ? q : p)).sh
      const palette = palettes[sh.tone] ?? palettes.main
      const lit = inside.some((n) => n.a > 0 || n.b > 0) && !inside.some((n) => n.a < 0 || n.b < 0)
      grid[y * N + x] = lit ? mixHex(palette.outline, palette.soft, 0.5) : palette.outline
    }
  }

  // 6. Detalles: deditos, ojos, mofletes y boca, en unidades como el resto.
  const put = (x, y, c) => {
    if (x >= 0 && y >= 0 && x < N && y < N) grid[y * N + x] = c
  }
  // Rellena un óvalo (en unidades) llamando a paint(x, y, q) con q = distancia al centro (0 a 1).
  const fillOval = (cx, cy, rx, ry, paint) => {
    for (let y = toPixelY(cy - ry) - 1; y <= toPixelY(cy + ry) + 1; y++) {
      for (let x = toPixelX(cx - rx) - 1; x <= toPixelX(cx + rx) + 1; x++) {
        const q = ((toUnitX(x) - cx) / rx) ** 2 + ((toUnitY(y) - cy) / ry) ** 2
        if (q <= 1) paint(x, y, q)
      }
    }
  }
  // Línea fina de 1 píxel a lo largo de una curva (en unidades).
  const line = (points, c) => {
    const [a, b, d] = points
    for (let k = 0; k <= 40; k++) {
      const t = k / 40
      put(toPixelX((1 - t) ** 2 * a[0] + 2 * (1 - t) * t * b[0] + t * t * d[0]), toPixelY((1 - t) ** 2 * a[1] + 2 * (1 - t) * t * b[1] + t * t * d[1]), c)
    }
  }

  for (const [tx, ty] of body.toes ?? []) {
    line([[tx - 1.4, ty - 1.4], [tx - 1.5, ty - 0.6], [tx - 1.4, ty]], main.soft)
    line([[tx + 1.4, ty - 1.4], [tx + 1.5, ty - 0.6], [tx + 1.4, ty]], main.soft)
  }

  // Ojos grandes: borde oscuro, iris con degradado (más oscuro arriba), pupila y dos brillos.
  const irisDark = mixHex(eyeColor, EYE_DARK, 0.55)
  const irisLight = mixHex(eyeColor, '#ffffff', 0.35)
  for (const [ex, ey] of body.eyes) {
    const rx = 2.5
    const ry = 3.3
    fillOval(ex, ey, rx + 0.55, ry + 0.55, (x, y) => put(x, y, EYE_DARK))
    fillOval(ex, ey, rx, ry, (x, y) => {
      const t = (toUnitY(y) - (ey - ry)) / (2 * ry)
      put(x, y, t < 0.18 ? EYE_DARK : t < 0.42 ? irisDark : t < 0.78 ? eyeColor : irisLight)
    })
    fillOval(ex + 0.15, ey + 0.2, rx * 0.42, ry * 0.45, (x, y) => put(x, y, EYE_DARK))
    fillOval(ex - 0.85, ey - 1.1, 0.95, 1.05, (x, y) => put(x, y, '#ffffff'))
    fillOval(ex + 1, ey + 1.5, 0.5, 0.5, (x, y) => put(x, y, '#e6e2f4'))
  }

  // Mofletes con un tramado suave en el borde.
  const cheek = mixHex('#f08a94', color, 0.25)
  const [lx, ly] = body.eyes[0]
  const [rx] = body.eyes[1]
  for (const cx of [lx - 1.6, rx + 1.6]) {
    fillOval(cx, ly + 4.4, 2.2, 1, (x, y, q) => {
      if (q < 0.45 || (x + y) % 2 === 0) put(x, y, cheek)
    })
  }

  // Boquita en forma de "w".
  const mx = (lx + rx) / 2
  const my = ly + 5
  line([[mx - 1.6, my], [mx - 0.8, my + 1.3], [mx, my]], main.outline)
  line([[mx, my], [mx + 0.8, my + 1.3], [mx + 1.6, my]], main.outline)

  // Brillo húmedo del cuerpo blandito.
  if (body.drips) fillOval(17, 30, 1.6, 1, (x, y) => put(x, y, main.tones[0]))

  const canvas = document.createElement('canvas')
  canvas.width = N * STORE
  canvas.height = N * STORE
  const ctx = canvas.getContext('2d')
  grid.forEach((c, k) => {
    if (!c) return
    ctx.fillStyle = c
    ctx.fillRect((k % N) * STORE, Math.floor(k / N) * STORE, STORE, STORE)
  })
  return canvas
}
