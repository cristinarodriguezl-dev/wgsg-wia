// Pixel art hecho a mano para lo que está vivo o se puede tocar (criaturas, casas, pozo, altar, templo, hoguera).
// El suelo y el planeta siguen pintados; para que todo parezca una sola cosa:
// - cada píxel del dibujo mide 2 píxeles en el mapa (la misma escala para todo),
// - los colores salen de la misma gama tierra que el suelo, con la luz desde la izquierda,
// - el contorno es marrón oscuro, nunca negro,
// - y debajo llevan la misma sombra suave que el resto del mapa.
// Los dibujos se guardan a 4 píxeles de pantalla por píxel de dibujo y se muestran sin suavizar,
// así siguen nítidos aunque acerques el zoom.

export const ART_SCALE = 2 // píxeles del mapa por píxel de dibujo
const STORE = 4 // píxeles del canvas por píxel de dibujo
const OUTLINE = '#3b2a20'

// ---------- Herramientas ----------

// Lienzo a resolución de dibujo (w x h). Al terminar, `finish` lo amplía sin suavizar.
function artCanvas(w, h) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  const px = (x, y, color) => {
    if (!color) return
    ctx.fillStyle = color
    ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
  }
  return { canvas, ctx, px }
}

// Sombra suave (como la de las cosas pintadas) y el dibujo ampliado encima.
function finish(art, shadow = null) {
  const out = document.createElement('canvas')
  out.width = art.canvas.width * STORE
  out.height = art.canvas.height * STORE
  const ctx = out.getContext('2d')
  if (shadow) {
    ctx.fillStyle = 'rgba(10, 15, 5, 0.3)'
    ctx.beginPath()
    ctx.ellipse(shadow.x * STORE, shadow.y * STORE, shadow.rx * STORE, shadow.ry * STORE, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(art.canvas, 0, 0, out.width, out.height)
  return out
}

// Triángulo relleno píxel a píxel. color puede ser una función (x, y) => color.
function tri(px, a, b, c, color) {
  const minX = Math.floor(Math.min(a[0], b[0], c[0]))
  const maxX = Math.ceil(Math.max(a[0], b[0], c[0]))
  const minY = Math.floor(Math.min(a[1], b[1], c[1]))
  const maxY = Math.ceil(Math.max(a[1], b[1], c[1]))
  const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const p = [x + 0.5, y + 0.5]
      const s1 = side(a, b, p)
      const s2 = side(b, c, p)
      const s3 = side(c, a, p)
      if ((s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0)) px(x, y, typeof color === 'function' ? color(x, y) : color)
    }
  }
}
const quad = (px, a, b, c, d, color) => {
  tri(px, a, b, c, color)
  tri(px, a, c, d, color)
}

// Dibujo a partir de filas de letras: cada letra es un color de la paleta; '.' es transparente.
function stamp(px, rows, palette, x = 0, y = 0) {
  rows.forEach((row, r) => [...row].forEach((ch, k) => px(x + k, y + r, palette[ch])))
}

// Pequeño azar con semilla, para que cada casa tenga siempre las mismas manchas.
function seeded(seed) {
  let v = seed >>> 0 || 1
  return () => {
    v = (Math.imul(v, 1664525) + 1013904223) >>> 0
    return v / 4294967296
  }
}

// Rampa de 4 tonos a partir de un color: claro, medio, sombra y contorno.
export function ramp(hex) {
  const n = parseInt(hex.slice(1), 16)
  const rgb = [n >> 16, (n >> 8) & 255, n & 255]
  const mix = (f, target) => '#' + rgb.map((v, k) => Math.round(v + (target[k] - v) * f).toString(16).padStart(2, '0')).join('')
  return { l: mix(0.35, [255, 248, 228]), m: hex, d: mix(0.32, [52, 36, 48]), o: mix(0.72, [44, 30, 26]) }
}

// ---------- Casas y objetos ----------

// Paletas de casa: pared con luz, pared en sombra, y tejado claro, medio y oscuro.
const HOUSE_PALETTES = [
  { wall: ['#cfae84', '#9a7c5a'], roof: ['#d6b066', '#b08c46', '#86662f'] },
  { wall: ['#bf9f7a', '#8c7054'], roof: ['#c29a5a', '#9f7a3e', '#765828'] },
  { wall: ['#d8c3a0', '#a48d6c'], roof: ['#a86a4c', '#8a5238', '#683b28'] }, // tejas de barro
]
export const HOUSE_LOOKS = 9 // 3 formas x 3 paletas

export const PIXEL_HUT = { w: 30, h: 28, anchorX: 15, anchorY: 22 }

// Casas en pixel art. Hay tres formas (redonda con tejado cónico, de cuatro aguas y alargada
// a dos aguas con chimenea) y tres paletas. Coordenadas isométricas en píxeles de dibujo:
// u va abajo a la derecha, v abajo a la izquierda y h hacia arriba.
export function drawPixelHut(look) {
  const art = artCanvas(PIXEL_HUT.w, PIXEL_HUT.h)
  const { px } = art
  const random = seeded(look * 97 + 13)
  const shape = look % 3
  const { wall, roof } = HOUSE_PALETTES[Math.floor(look / 3) % HOUSE_PALETTES.length]
  const cx = PIXEL_HUT.anchorX
  const by = PIXEL_HUT.anchorY
  const P = (u, v, h) => [cx + (u - v), by + (u + v) / 2 - h]
  const speckle = (base, alt, chance = 0.1) => () => (random() < chance ? alt : base)
  let shadow

  if (shape === 0) {
    // Choza redonda: pared cilíndrica y tejado cónico de paja.
    const rx = 7
    const ry = 3.5
    const wallH = 6
    for (let x = -rx; x <= rx; x++) {
      const bottom = by + ry * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2))
      const light = x < -2 ? wall[0] : x < 3 ? mixHex(wall[0], wall[1], 0.5) : wall[1]
      for (let y = Math.round(bottom - wallH); y <= Math.round(bottom); y++) px(cx + x, y, random() < 0.08 ? wall[1] : light)
      px(cx + x, Math.round(bottom) + 1, OUTLINE)
    }
    // Puerta redondeada.
    for (let y = 0; y < 4; y++) for (let x = -4; x <= -2; x++) px(cx + x, by + 1 - y, y === 3 && x !== -3 ? null : '#3b2619')
    const roofRx = 8.5
    const roofBase = by - wallH
    const apexY = roofBase - 10
    for (let x = -Math.ceil(roofRx); x <= Math.ceil(roofRx); x++) {
      const t = Math.min(1, Math.abs(x) / roofRx)
      const top = apexY + t * (roofBase - apexY) * 0.85
      const bottom = roofBase + 4 * Math.sqrt(Math.max(0, 1 - t * t))
      for (let y = Math.round(top); y <= Math.round(bottom); y++) {
        const band = (y - apexY) % 3 === 0
        const col = x < -1 ? (band ? roof[1] : roof[0]) : x < 3 ? (band ? roof[2] : roof[1]) : band ? '#5e4522' : roof[2]
        px(cx + x, y, col)
      }
      px(cx + x, Math.round(bottom) + 1, roof[2])
    }
    px(cx, apexY - 1, '#6b4a2a')
    px(cx, apexY - 2, '#6b4a2a')
    shadow = { x: cx + 2, y: by + 1, rx: 10, ry: 4.5 }
  } else if (shape === 1) {
    // Casa cuadrada con tejado de cuatro aguas, postes de madera y ventana.
    const w = 7
    const wallH = 6
    const L = P(-w, w, 0)
    const F = P(w, w, 0)
    const R = P(w, -w, 0)
    const up = ([x, y], h) => [x, y - h]
    quad(px, up(L, wallH), up(F, wallH), F, L, speckle(wall[0], wall[1]))
    quad(px, up(F, wallH), up(R, wallH), R, F, speckle(wall[1], '#6d553e'))
    for (const corner of [L, F, R]) for (let h = 0; h <= wallH; h++) px(corner[0], corner[1] - h, '#5a3e28')
    for (let k = 0; k <= 14; k++) {
      px(L[0] + k, L[1] + k / 2, OUTLINE)
      px(R[0] - k, R[1] + k / 2, OUTLINE)
    }
    quad(px, P(-3, w, 0.5), P(0, w, 0.5), P(0, w, 5), P(-3, w, 5), '#3b2619')
    px(...P(-0.5, w, 2.5), '#c9973f')
    quad(px, P(w, -3, 2), P(w, -5.5, 2), P(w, -5.5, 4.5), P(w, -3, 4.5), '#2b1e16')
    px(...P(w, -4, 3.5), '#e8b060')
    const o = 1.5
    const eL = up(P(-w - o, w + o, 0), wallH)
    const eF = up(P(w + o, w + o, 0), wallH)
    const eR = up(P(w + o, -w - o, 0), wallH)
    const apex = up(P(0, 0, 0), wallH + 9)
    // Paja en hileras horizontales, con alguna brizna suelta.
    tri(px, eL, eF, apex, (x, y) => (y % 3 === 0 ? roof[1] : random() < 0.08 ? roof[1] : roof[0]))
    tri(px, eF, eR, apex, (x, y) => (y % 3 === 0 ? roof[2] : random() < 0.08 ? roof[2] : roof[1]))
    edge(px, eL, eF, roof[2])
    edge(px, eF, eR, '#5e4522')
    shadow = { x: cx + 3, y: by - 3, rx: 12, ry: 5.5 }
  } else {
    // Casa alargada a dos aguas: hastial a la derecha, chimenea y alero marcado.
    const a = 8
    const b = 5
    const wallH = 6
    const ridgeH = wallH + 6
    const up = ([x, y], h) => [x, y - h]
    const L = P(-a, b, 0)
    const F = P(a, b, 0)
    const R = P(a, -b, 0)
    quad(px, up(L, wallH), up(F, wallH), F, L, speckle(wall[0], wall[1]))
    tri(px, up(F, wallH), up(R, wallH), P(a, 0, ridgeH), wall[1])
    quad(px, up(F, wallH), up(R, wallH), R, F, speckle(wall[1], '#6d553e'))
    for (let x = 0; x < 16; x += 3) for (let h = 0; h <= wallH; h++) px(L[0] + x, L[1] + x / 2 - h, x === 0 ? '#5a3e28' : null)
    for (let k = 0; k <= 16; k++) px(L[0] + k, L[1] + k / 2, OUTLINE)
    for (let k = 0; k <= 13; k++) px(R[0] - k, R[1] + k / 2, OUTLINE)
    quad(px, P(-1, b, 0.5), P(2, b, 0.5), P(2, b, 5), P(-1, b, 5), '#3b2619')
    quad(px, P(-6, b, 2), P(-4, b, 2), P(-4, b, 4.5), P(-6, b, 4.5), '#2b1e16')
    px(...P(-5, b, 3.5), '#e8b060')
    // Faldón delantero (con luz) y el de atrás asomando.
    const o = 1.2
    quad(px, P(-a - o, 0, ridgeH), P(a + o, 0, ridgeH), P(a + o, -b - o, wallH - 1), P(-a - o, -b - o, wallH - 1), roof[2])
    quad(px, P(-a - o, b + o, wallH - 1), P(a + o, b + o, wallH - 1), P(a + o, 0, ridgeH), P(-a - o, 0, ridgeH), (x, y) => ((y * 3 + x) % 5 === 0 ? roof[1] : roof[0]))
    edge(px, P(-a - o, b + o, wallH - 1), P(a + o, b + o, wallH - 1), roof[2])
    edge(px, P(-a - o, 0, ridgeH), P(a + o, 0, ridgeH), mixHex(roof[0], '#ffffff', 0.25))
    // Chimenea con humo.
    const [chx, chy] = P(-3, -2, ridgeH)
    for (let h = 0; h < 4; h++) {
      px(chx, chy - h, '#8d8473')
      px(chx + 1, chy - h, '#6d6558')
    }
    shadow = { x: cx + 3, y: by - 2, rx: 14, ry: 6 }
  }
  return finish(art, shadow)
}

// Línea de un píxel entre dos puntos.
function edge(px, a, b, color) {
  const n = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])))
  for (let k = 0; k <= n; k++) px(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, color)
}

function mixHex(a, b, t) {
  const pa = parseInt(a.slice(1), 16)
  const pb = parseInt(b.slice(1), 16)
  return '#' + [16, 8, 0].map((sh) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t).toString(16).padStart(2, '0')).join('')
}

export const PIXEL_PROP = { w: 20, h: 20, anchorX: 10, anchorY: 16 }

export function drawPixelWell() {
  const art = artCanvas(PIXEL_PROP.w, PIXEL_PROP.h)
  stamp(
    art.px,
    [
      '..o.........o..',
      '.owoooooooooow.',
      '..w.........w..',
      '..w....r....w..',
      '..w....r....w..',
      '..w...obo...w..',
      '..sollllllldos.',
      '.slllnnnnnlldds',
      '.olbbbbbbbbbddo',
      '.ollllllllldddo',
      '.olldllldllddo.',
      '..ooooooooooo..',
    ],
    { o: OUTLINE, w: '#7a5634', r: '#9a8a70', b: '#2f5d8a', n: '#3a6c9b', l: '#c9c0ad', d: '#8d8473', s: '#a9a08e' },
    2,
    4,
  )
  return finish(art, { x: 11, y: 15, rx: 8, ry: 3 })
}

export function drawPixelShrine() {
  const art = artCanvas(PIXEL_PROP.w, PIXEL_PROP.h)
  stamp(
    art.px,
    [
      '.....oo.....',
      '....ollo....',
      '....olldo...',
      '....olldo...',
      '....oyydo...',
      '....oywdo...',
      '....olldo...',
      '....olldo...',
      'c..ollldoo.c',
      'f.olllllddof',
      '.ollllllldddo',
      '.ooooooooooo.',
    ],
    { o: OUTLINE, l: '#d0c8b6', d: '#8d8473', y: '#ffd27a', w: '#fff1c8', c: '#ffc46b', f: '#efe6d2' },
    4,
    3,
  )
  return finish(art, { x: 11, y: 14.5, rx: 7, ry: 2.5 })
}

export const PIXEL_TEMPLE = { w: 32, h: 32, anchorX: 16, anchorY: 24 }

export function drawPixelTemple() {
  const art = artCanvas(PIXEL_TEMPLE.w, PIXEL_TEMPLE.h)
  const { px } = art
  const cx = 16
  const by = 28
  const P = (u, v, h) => [cx + (u - v) * 5, by + (u + v) * 2.5 - h]
  // Plataforma de piedra.
  quad(px, P(-1.3, 1.3, 0), P(1.3, 1.3, 0), P(1.3, 1.3, 3), P(-1.3, 1.3, 3), '#a59b88')
  quad(px, P(1.3, -1.3, 0), P(1.3, 1.3, 0), P(1.3, 1.3, 3), P(1.3, -1.3, 3), '#7d7464')
  quad(px, P(-1.3, -1.3, 3), P(1.3, -1.3, 3), P(1.3, 1.3, 3), P(-1.3, 1.3, 3), '#cfc6b2')
  // Sala del fondo con luz cálida.
  quad(px, P(-0.8, -0.8, 3), P(0.8, -0.8, 3), P(0.8, -0.8, 13), P(-0.8, -0.8, 13), '#9b917e')
  quad(px, P(-0.8, -0.8, 3), P(-0.8, 0.8, 3), P(-0.8, 0.8, 13), P(-0.8, -0.8, 13), '#b4aa96')
  const [gx, gy] = P(-0.4, -0.4, 7)
  px(gx, gy, '#ffe9b0')
  px(gx + 1, gy, '#ffd27a')
  px(gx, gy + 1, '#ffd27a')
  // Columnas (las de atrás primero).
  const columns = [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0, 0.9], [0.9, 0], [0.9, 0.9]].sort((a, b) => a[0] + a[1] - (b[0] + b[1]))
  for (const [u, v] of columns) {
    const [x, y] = P(u, v, 3)
    for (let h = 0; h < 10; h++) {
      px(x - 1, y - h, '#efe7d6')
      px(x, y - h, '#c9c0ad')
      px(x + 1, y - h, '#9c927f')
    }
    px(x - 1, y - 10, '#ddd4c0')
    px(x, y - 10, '#ddd4c0')
    px(x + 1, y - 10, '#b4aa96')
  }
  // Tejado a dos aguas.
  const eave = 13
  const ridge = 19
  quad(px, P(-1.1, -1.1, eave), P(1.1, -1.1, eave), P(1.1, 0, ridge), P(-1.1, 0, ridge), '#7e4f3b')
  quad(px, P(-1.1, 1.1, eave), P(1.1, 1.1, eave), P(1.1, 0, ridge), P(-1.1, 0, ridge), (x, y) => ((x + y) % 3 === 0 ? '#9c5f47' : '#b4745a'))
  tri(px, P(1.1, -1.1, eave), P(1.1, 1.1, eave), P(1.1, 0, ridge), '#d8cdb8')
  const [rx, ry] = P(1.1, 0, ridge)
  px(rx, ry - 1, '#e8c36a')
  return finish(art, { x: 18, y: 27, rx: 15, ry: 6 })
}

// Hoguera pequeña: piedras en corro y llama.
export function drawPixelCampfire() {
  const art = artCanvas(12, 10)
  stamp(
    art.px,
    [
      '.....y......',
      '....yoy.....',
      '...yorry....',
      '...orrro....',
      '..sbrrrbs...',
      '.s.bbbbb.s..',
      '.s.......s..',
      '..ss...ss...',
      '....sss.....',
    ],
    { y: '#ffd35a', o: '#ff9a3a', r: '#e0502a', b: '#5a3e28', s: '#8f897d' },
  )
  return finish(art)
}

// ---------- Criaturas en miniatura (para el mapa), mirando a la izquierda ----------
// m: color de la especie, l: su luz, d: su sombra, o: contorno, k: ojos, p: mejillas.
// En el editor y los bocadillos se usa otra versión grande y detallada.

const MINI_BODIES = {
  biped: [
    '..oooo..',
    '.ollllo.',
    'olkllkmo',
    'olpllpmo',
    '.ommmmo.',
    'omllllmo',
    '.ollmmo.',
    '.om..mo.',
    '.oo..oo.',
  ],
  quadruped: [
    '.o.o......',
    'ollmo.....',
    'okllmoooo.',
    'olplllllmo',
    '.ommmmmmdo',
    '.om.om.omo',
    '.o..o..o.o',
  ],
  serpentine: [
    '.ooo.......',
    'okllo......',
    'ollmo.ooo..',
    '.omlooolmo.',
    '..ommmmmmoo',
    '...oooooo..',
  ],
  radial: [
    '..oooo..',
    '.ollllo.',
    'olkllkmo',
    'ollllmmo',
    '.ommmmo.',
    '.om.mo..',
    '.o.om.o.',
    '...o....',
  ],
  ethereal: [
    '..oooo..',
    '.ollllo.',
    'olkllkmo',
    'ollllmmo',
    'olllmmmo',
    'ommmmmmo',
    'om.om.mo',
    'o..o...o',
  ],
  amorphous: [
    '...ooo...',
    '.oolllloo',
    'olkllkmmo',
    'olpllpmmo',
    'ollllmmmo',
    '.ooooooo.',
  ],
}

// Animales del ecosistema: dibujos propios con sus colores fijos.
const MINI_ANIMALS = {
  'moss-deer': {
    rows: [
      'a.a.......',
      '.a........',
      '.omo......',
      'okllmo....',
      'olllmoooo.',
      '.olggglmmo',
      '.ommmmmmdo',
      '.om.om.omo',
      '.o..o..o.o',
    ],
    palette: { ...ramp('#c9973f'), a: '#6b4a2a', g: '#7fa860', k: '#2a2030' },
  },
  stalker: { rows: MINI_BODIES.serpentine, palette: { ...ramp('#8a919b'), k: '#f2d16b' } },
  lantern: { rows: MINI_BODIES.radial, palette: { ...ramp('#6fc2c0'), k: '#2a2030' } },
}

export const DEFAULT_SPECIES_COLOR = '#a9c79a'

// Devuelve la miniatura de una criatura (la especie del jugador o un animal), su tamaño en el mapa
// y dónde quedan los pies (anchorY, de 0 a 1).
// Piezas en miniatura: unos pocos píxeles encima de la cabeza o detrás del cuerpo.
// Para cada cuerpo: columnas de la cabeza (x0, x1) y puntos de la espalda y de atrás (en sus filas).
const MINI_ANCHORS = {
  biped: { x0: 2, x1: 5, back: [7, 4], rear: [7, 6] },
  quadruped: { x0: 1, x1: 3, back: [6, 2], rear: [9, 3] },
  serpentine: { x0: 1, x1: 3, back: [6, 2], rear: [10, 4] },
  radial: { x0: 2, x1: 5, back: [7, 2], rear: [7, 4] },
  ethereal: { x0: 2, x1: 5, back: [7, 3], rear: [7, 5] },
  amorphous: { x0: 3, x1: 6, back: [8, 2], rear: [8, 4] },
}
// Coordenadas relativas: y = 0 es la fila de arriba de la cabeza; las piezas van en las filas -1 y -2.
function miniPartPixels(id, { x0, x1, back, rear }) {
  const mid = Math.round((x0 + x1) / 2)
  switch (id) {
    case 'ears':
      return [[x0, -1, 'm'], [x0, -2, 'o'], [x1, -1, 'm'], [x1, -2, 'o']]
    case 'horns':
      return [[x0, -1, 'b'], [x0 - 1, -2, 'b'], [x1, -1, 'b'], [x1 + 1, -2, 'b']]
    case 'antennae':
      return [[x0 + 1, -1, 'o'], [x0, -2, 'a'], [x1 - 1, -1, 'o'], [x1, -2, 'a']]
    case 'crest':
      return [[mid - 1, -1, 'a'], [mid, -2, 'a'], [mid + 1, -1, 'a']]
    case 'wings':
      return [[back[0], back[1] - 1, 'l'], [back[0] + 1, back[1] - 2, 'l'], [back[0] + 1, back[1] - 1, 'm'], [back[0] + 2, back[1] - 3, 'l']]
    case 'tail':
      return [[rear[0] + 1, rear[1], 'm'], [rear[0] + 2, rear[1] - 1, 'a']]
    default:
      return []
  }
}

// Las piezas que lleva una criatura (las partidas antiguas guardaban una sola "variante").
export function extrasOf(creature) {
  if (creature.parts?.extras) return creature.parts.extras
  const variant = creature.parts?.variant
  return variant && variant !== 'none' ? [variant] : []
}

export function drawPixelMini(creature) {
  const animal = MINI_ANIMALS[creature.id]
  const bodyId = creature.parts?.body in MINI_BODIES ? creature.parts.body : 'biped'
  const rows = animal ? animal.rows : MINI_BODIES[bodyId]
  const palette = animal
    ? animal.palette
    : { ...ramp(creature.colors?.main ?? DEFAULT_SPECIES_COLOR), k: '#2a2030', p: '#e8a0a4', b: '#e6d8b8', a: creature.colors?.accent ?? '#e8a0a4' }
  const extras = animal ? [] : extrasOf(creature)
  // Dos filas y dos columnas de margen para las piezas, y dos filas abajo para la sombra.
  const top = extras.length ? 2 : 0
  const w = Math.max(...rows.map((r) => r.length)) + (extras.length ? 3 : 0)
  const h = rows.length + top + 2
  const art = artCanvas(w, h)
  const filled = new Set()
  rows.forEach((row, r) => [...row].forEach((ch, k) => ch !== '.' && filled.add(`${k},${r + top}`)))
  stamp(art.px, rows, palette, 0, top)
  for (const id of extras) {
    for (const [x, y, ch] of miniPartPixels(id, MINI_ANCHORS[bodyId])) {
      if (x < 0 || x >= w || filled.has(`${x},${y + top}`)) continue
      art.px(x, y + top, palette[ch])
    }
  }
  const canvas = finish(art, { x: (w - (extras.length ? 3 : 0)) / 2, y: rows.length + top - 0.2, rx: w * 0.34, ry: 1.3 })
  return { canvas, w: w * ART_SCALE, h: h * ART_SCALE, anchorY: (rows.length + top - 0.5) / h }
}
