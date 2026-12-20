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

const WALLS = [
  ['#c9a87e', '#977a58'],
  ['#b9976f', '#8a6d4f'],
  ['#d4b994', '#a08664'],
  ['#ad9174', '#806650'],
]
const ROOFS = [
  ['#d2ac62', '#b08c46', '#8a6a32'],
  ['#c39a58', '#a17c3e', '#7c5c2c'],
  ['#b48c56', '#93703e', '#6f522c'],
  ['#cba566', '#aa8648', '#846434'],
]

export const PIXEL_HUT = { w: 24, h: 22, anchorX: 12, anchorY: 17 }

export function drawPixelHut(variant) {
  const art = artCanvas(PIXEL_HUT.w, PIXEL_HUT.h)
  const { px } = art
  const random = seeded(variant * 97 + 13)
  const [wallLight, wallDark] = WALLS[variant % WALLS.length]
  const [roofLight, roofMid, roofDark] = ROOFS[variant % ROOFS.length]
  const cx = PIXEL_HUT.anchorX
  const by = PIXEL_HUT.anchorY + 3
  const w = 7
  const wallH = 6 + (variant % 2)
  const L = [cx - w, by - w / 2]
  const F = [cx, by]
  const R = [cx + w, by - w / 2]
  // Paredes: la izquierda con luz, la derecha en sombra, con alguna mancha de adobe.
  quad(px, [L[0], L[1] - wallH], [F[0], F[1] - wallH], F, L, () => (random() < 0.1 ? wallDark : wallLight))
  quad(px, [F[0], F[1] - wallH], [R[0], R[1] - wallH], R, F, () => (random() < 0.1 ? '#6d553e' : wallDark))
  for (let k = 0; k <= w; k++) {
    px(L[0] + k, L[1] + k / 2, OUTLINE)
    px(R[0] - k, R[1] + k / 2, OUTLINE)
  }
  // Puerta en la pared izquierda; ventana en la derecha.
  quad(px, [cx - 4.5, by - 2.2 - 4], [cx - 2, by - 1 - 4], [cx - 2, by - 1], [cx - 4.5, by - 2.2], '#3b2619')
  if (variant % 2 === 0) quad(px, [cx + 3, by - 1.5 - 4], [cx + 5, by - 2.5 - 4], [cx + 5, by - 2.5 - 2.5], [cx + 3, by - 1.5 - 2.5], '#2b1e16')
  // Tejado de paja a cuatro aguas, un poco más ancho que las paredes.
  const top = by - wallH
  const o = 1.5
  const eL = [cx - w - o, top - w / 2]
  const eF = [cx, top + o]
  const eR = [cx + w + o, top - w / 2]
  const apex = [cx, top - w / 2 - 5]
  tri(px, eL, eF, apex, (x, y) => ((x + y * 2) % 4 === 0 ? roofMid : roofLight))
  tri(px, eF, eR, apex, (x, y) => ((x - y * 2) % 4 === 0 ? roofDark : roofMid))
  for (let k = 0; k <= w + o; k++) {
    const t = k / (w + o)
    px(eL[0] + k, eL[1] + t * (eF[1] - eL[1]), roofDark)
    px(eR[0] - k, eR[1] + t * (eF[1] - eR[1]), '#5e4522')
  }
  px(apex[0], apex[1], roofLight)
  return finish(art, { x: cx + 2, y: by - 2.5, rx: 10, ry: 5 })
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

// ---------- Criaturas (12 x 12 aprox., mirando a la izquierda) ----------
// m: color de la especie, l: su luz, d: su sombra, o: contorno, w/k: ojos, p: mejillas.

const BODIES = {
  biped: [
    '...oooooo...',
    '..olllllmo..',
    '.ollllllmmo.',
    '.olwkllwkmo.',
    '.olkkllkkmo.',
    '.olpllllpmo.',
    '..ommmmmmo..',
    '.omllllmmmo.',
    'omolllllmmoo',
    '.olllllmmmo.',
    '..ommmmmmo..',
    '..omo..omo..',
    '..oo....oo..',
  ],
  quadruped: [
    '.o..o.........',
    'omoomo........',
    'ollllmo.......',
    'olwkllmoooooo.',
    'olkklllllllmmo',
    'olplllllllmmmo',
    '.ommllllllmmdo',
    '..ommmmmmmmdo.',
    '..omo.omo.omo.',
    '..oo..oo..oo..',
  ],
  serpentine: [
    '.oooo...........',
    'ollllo..........',
    'olwkllo.........',
    'olkkllo..oooo...',
    '.olllmo.ollllo..',
    '..ommlooollmmmo.',
    '...omllllllmmo.o',
    '....ommmmmmmoomo',
    '.....ooooooo..o.',
  ],
  radial: [
    '...oooooo...',
    '..ollllllo..',
    '.olllllllmo.',
    '.olwkllwkmo.',
    '.olkkllkkmo.',
    '.olpllllpmo.',
    '.ommmmmmmmo.',
    '..om.mo.mo..',
    '..om.mo.om..',
    '..o..o...o..',
  ],
  ethereal: [
    '...oooooo...',
    '..ollllllo..',
    '.olllllllmo.',
    '.olwkllwkmo.',
    '.olkkllkkmo.',
    '.ollllllmmo.',
    '.olllllmmmo.',
    '.ollllmmmmo.',
    '.ommmmmmmmo.',
    '.om.om.om.o.',
    '.o..o..o....',
  ],
  amorphous: [
    '....oooo....',
    '..oolllloo..',
    '.ollllllmmo.',
    '.olwkllwkmo.',
    'olkkllllkkmo',
    'olpllllllpmo',
    'olllllllmmmo',
    '.ommmmmmmmo.',
    '..oooooooo..',
  ],
}

// Animales del ecosistema: dibujos propios con sus colores fijos.
const ANIMALS = {
  'moss-deer': {
    rows: [
      'a.a...........',
      '.aa.a.........',
      '..aao.........',
      '.omoomo.......',
      '.ollllmo......',
      'olwkllmoooooo.',
      'olkklllllllmmo',
      '.olllggglllmmo',
      '..ommggggmmmdo',
      '..ommmmmmmmdo.',
      '..omo.omo.omo.',
      '..oo..oo..oo..',
    ],
    palette: { ...ramp('#c9973f'), a: '#6b4a2a', g: '#7fa860', w: '#fffaf0', k: '#2a2030' },
  },
  stalker: { rows: BODIES.serpentine, palette: { ...ramp('#8a919b'), w: '#f2d16b', k: '#2a2030' } },
  lantern: { rows: BODIES.radial, palette: { ...ramp('#6fc2c0'), w: '#fffaf0', k: '#2a2030', p: '#ffe9a0' } },
}

export const DEFAULT_SPECIES_COLOR = '#a9c79a'

// Devuelve el dibujo de una criatura (la especie del jugador o un animal), su tamaño en el mapa
// y dónde quedan los pies (anchorY, de 0 a 1).
export function drawPixelCreature(creature) {
  const animal = ANIMALS[creature.id]
  const rows = animal ? animal.rows : BODIES[creature.parts?.body] ?? BODIES.biped
  const palette = animal ? animal.palette : { ...ramp(creature.colors?.main ?? DEFAULT_SPECIES_COLOR), w: '#fffaf0', k: '#2a2030', p: '#e8a0a4' }
  const w = Math.max(...rows.map((r) => r.length))
  // Dos filas más abajo para la sombra suave bajo los pies.
  const h = rows.length + 2
  const art = artCanvas(w, h)
  stamp(art.px, rows, palette)
  const canvas = finish(art, { x: w / 2, y: rows.length - 0.2, rx: w * 0.38, ry: 1.3 })
  return { canvas, w: w * ART_SCALE, h: h * ART_SCALE, anchorY: (rows.length - 0.5) / h }
}
