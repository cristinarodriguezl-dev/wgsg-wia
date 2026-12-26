// Los edificios y objetos de la aldea, hechos con piezas sencillas.
// Cada función devuelve un "modelo": { solid, glow, sway, halos, smoke }
//   solid: lo que recibe luz · glow: lo que brilla (ventanas, faroles) · sway: lo que se mece con el viento
//   halos: resplandores [x, y, z, radio, fuerza] · smoke: por dónde sale humo
// La casilla mide 1 y las puertas miran hacia +z.
import * as THREE from 'three'
import { Batch, BOX, matrix, seededRandom } from './geometry.js'

const CLAY = ['#9a3a2a', '#b0482f', '#8a3028', '#a8412c', '#c0573a']
const STRAW = ['#b98130', '#cc9c52', '#a6793b', '#c18d3c', '#9a6a2e']
const SLATE = ['#50619b', '#5f6f9e', '#45528a', '#6b7bab', '#3f4c80']
const STONES = ['#a1a1a3', '#8f8a8c', '#b9b0a2', '#847d7e', '#9a958f']
const DARK_WOOD = '#643724'
const GOLD = '#c98f35'
const MARBLE = '#e2d9c4'
const WINDOW = '#ffd773'

// Aspectos de casa: 2 formas x 3 tejados x 3 colores de pared.
const ROOFS = [CLAY, STRAW, SLATE]
const WALLS = ['#d3bd94', '#c08a45', '#cfc6b4']
export const HOUSE_LOOKS = 18

function model(seed) {
  const random = seededRandom(seed)
  return { solid: new Batch(random), glow: new Batch(random), sway: new Batch(random), halos: [], smoke: [], random }
}

// Farol: un prisma que brilla con su tapa.
function lantern(m, x, y, z, r, batch = m.glow, cap = m.solid) {
  batch.tube(x, y, z, r * 0.8, r, r * 1.9, 6, '#ffe39a', { vary: 0.04 })
  cap.tube(x, y + r * 1.05, z, r * 0.5, r * 1.1, r * 0.4, 6, '#6b4426')
  m.halos.push([x, y, z, r * 6.5, 0.42])
}

// Tejado a dos aguas, por filas de tejas; la cumbrera va por el eje x.
function gableRoof(m, y, w, d, rise, colors, z = 0, columns = 8) {
  const slope = Math.hypot(d / 2, rise)
  const angle = Math.atan2(rise, d / 2)
  const rows = Math.max(3, Math.round(slope / 0.21))
  for (const side of [-1, 1]) {
    for (let row = 0; row < rows; row++) {
      for (let n = 0; n < columns; n++) {
        const t = (row + 0.5) / rows
        m.solid.box(((n + 0.5) / columns - 0.5) * w, y + rise * t + 0.05, z + ((side * d) / 2) * (1 - t), (w / columns) * 0.95, 0.08, (slope / rows) * 1.25, m.random.pick(colors), { rx: side * (angle - 0.13), vary: 0.07 })
      }
    }
  }
  m.solid.box(0, y + rise + 0.09, z, w + 0.08, 0.11, 0.15, colors[2])
}

function windowPane(m, x, y, z, turn = 0) {
  const nx = Math.sin(turn)
  const nz = Math.cos(turn)
  m.solid.box(x, y, z, 0.42, 0.48, 0.06, DARK_WOOD, { ry: turn })
  m.glow.box(x + nx * 0.025, y, z + nz * 0.025, 0.3, 0.36, 0.05, WINDOW, { ry: turn, vary: 0.1 })
  m.solid.box(x + nx * 0.05, y, z + nz * 0.05, 0.05, 0.37, 0.04, DARK_WOOD, { ry: turn })
  m.solid.box(x + nx * 0.05, y, z + nz * 0.05, 0.31, 0.05, 0.04, DARK_WOOD, { ry: turn })
  m.solid.box(x + nx * 0.07, y - 0.28, z + nz * 0.07, 0.5, 0.08, 0.16, '#8a5c30', { ry: turn })
  m.halos.push([x + nx * 0.15, y, z + nz * 0.15, 0.7, 0.3])
}

function doorway(m, z) {
  m.solid.box(0, 0.42, z, 0.54, 0.88, 0.08, '#532d24')
  m.solid.box(0, 0.4, z + 0.03, 0.42, 0.78, 0.07, '#965730')
  m.solid.ball(0.12, 0.4, z + 0.09, 0.04, '#ffd34e', { still: true })
  m.solid.box(0, 0.04, z + 0.2, 0.62, 0.09, 0.3, '#b9b0a2')
}

// look elige forma, tejado y pared. Ocupa 2 x 2 casillas (se escala al colocarla).
export function house(look) {
  const m = model(look * 97 + 13)
  const { solid, random } = m
  const round = look % 2 === 1
  const roof = ROOFS[Math.floor(look / 2) % 3]
  const wall = WALLS[Math.floor(look / 6) % 3]
  if (round) {
    const sides = 12
    const r = 0.98
    const h = 1.15
    solid.tube(0, h / 2, 0, r * 0.94, r * 0.94, h, sides, '#847d7e')
    for (let row = 0; row < 5; row++) {
      for (let n = 0; n < sides; n++) {
        const a = ((n + (row % 2) / 2) / sides) * Math.PI * 2
        solid.box(r * 0.96 * Math.sin(a), 0.12 + row * 0.23, r * 0.96 * Math.cos(a), 0.49, 0.21, 0.2, random.pick([wall, '#d3cab8', '#a89a86', '#c2b49c']), { ry: a })
      }
    }
    for (let row = 0; row < 6; row++) {
      const R = 1.38 * (1 - row / 6.3)
      const count = Math.max(6, Math.floor(R * 11))
      for (let n = 0; n < count; n++) {
        const a = ((n + (row % 2) / 2) / count) * Math.PI * 2
        solid.box((R - 0.13) * Math.sin(a), h + 0.04 + row * 0.2, (R - 0.13) * Math.cos(a), ((2 * Math.PI * R) / count) * 0.96, 0.08, 0.42, random.pick(roof), { ry: a, rx: 0.72, vary: 0.06 })
      }
    }
    solid.tube(0, h + 0.56, 0, 0.06, 1.2, 1.12, sides, roof[2])
    solid.tube(0, h + 1.27, 0, 0.03, 0.07, 0.34, 6, DARK_WOOD)
    solid.ball(0, h + 1.47, 0, 0.09, '#ffd34e', { still: true })
    doorway(m, r + 0.02)
    for (const a of [-0.95, 0.95]) windowPane(m, Math.sin(a) * r * 1.07, 0.72, Math.cos(a) * r * 1.07, a)
    lantern(m, 0.45, 1, 1.1, 0.09)
  } else {
    const w = 2.1
    const d = 1.55
    const h = 1.12
    solid.box(0, 0.14, 0, w + 0.1, 0.28, d + 0.1, '#847d7e')
    solid.box(0, h / 2 + 0.1, 0, w, h, d, wall, { vary: 0.02 })
    for (let n = 0; n < 9; n++) solid.box((n / 8 - 0.5) * w, 0.16, d / 2 + 0.06, 0.22, 0.24, 0.05, random.pick(STONES))
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) solid.box((x * w) / 2, h / 2 + 0.1, (z * d) / 2, 0.13, h, 0.13, DARK_WOOD)
      solid.gable(x * (w / 2 - 0.5), h + 0.08, 0, d, 0.86, 1, wall, { ry: Math.PI / 2, vary: 0.02 })
      solid.box((x * w) / 2, h + 0.06, 0, 0.1, 0.11, d, DARK_WOOD)
      solid.box((x * w) / 2, h + 0.4, 0, 0.09, 0.8, 0.1, DARK_WOOD)
      windowPane(m, x * 0.7, 0.74, d / 2 + 0.03)
      windowPane(m, x * (w / 2 + 0.03), 0.74, 0, (x * Math.PI) / 2)
    }
    solid.box(0, h + 0.06, d / 2 + 0.02, w, 0.11, 0.1, DARK_WOOD)
    gableRoof(m, h - 0.08, w + 0.42, d + 0.56, 1.08, roof)
    solid.box(0.62, h + 0.75, -0.42, 0.3, 1.1, 0.3, '#847d7e', { vary: 0.1 })
    solid.box(0.62, h + 1.32, -0.42, 0.38, 0.1, 0.38, '#a1a1a3')
    m.smoke.push([0.62, h + 1.5, -0.42])
    doorway(m, d / 2 + 0.02)
    lantern(m, 0.4, 1, 0.95, 0.09)
  }
  // Un barril y una cesta junto a la puerta, según la casa.
  if (look % 3 === 0) {
    solid.tube(-0.8, 0.2, 1.15, 0.15, 0.15, 0.4, 8, '#8b4e31')
    solid.tube(-0.8, 0.2, 1.15, 0.165, 0.165, 0.06, 8, '#45424f')
  } else if (look % 3 === 1) {
    solid.box(0.95, 0.14, 1.12, 0.3, 0.28, 0.28, '#a6793b', { ry: 0.4 })
    solid.ball(0.95, 0.32, 1.12, 0.1, '#bb3638')
  }
  return m
}

export function well() {
  const m = model(5)
  const { solid, random } = m
  for (let row = 0; row < 3; row++) {
    for (let n = 0; n < 10; n++) {
      const a = ((n + (row % 2) / 2) / 10) * Math.PI * 2
      solid.box(0.46 * Math.sin(a), 0.1 + row * 0.18, 0.46 * Math.cos(a), 0.3, 0.17, 0.17, random.pick(STONES), { ry: a })
    }
  }
  solid.tube(0, 0.4, 0, 0.38, 0.38, 0.02, 10, '#50619b')
  for (const x of [-0.5, 0.5]) solid.box(x, 0.75, 0, 0.09, 1.3, 0.09, '#7c4229')
  solid.tube(0, 1.15, 0, 0.05, 0.05, 1, 6, '#965730', { rz: Math.PI / 2 })
  solid.box(0, 0.92, 0, 0.03, 0.45, 0.03, '#d3cab8')
  solid.tube(0, 0.68, 0, 0.12, 0.09, 0.18, 7, '#8a5c30')
  gableRoof(m, 1.32, 1.4, 0.95, 0.4, STRAW, 0, 6)
  return m
}

export function shrine() {
  const m = model(6)
  const { solid, glow, random } = m
  solid.box(0, 0.08, 0, 1.3, 0.16, 0.9, '#847d7e')
  solid.box(0, 0.4, 0, 0.9, 0.5, 0.55, MARBLE)
  solid.box(0, 0.7, 0, 1.16, 0.12, 0.74, '#cfc6b4')
  solid.box(0, 0.4, 0.29, 0.5, 0.12, 0.03, GOLD)
  for (let n = 0; n < 5; n++) solid.ball(-0.4 + n * 0.1, 0.82, random.range(-0.1, 0.15), 0.085, random.pick(['#bb3638', '#dd6a35', '#e7c572', '#7a9e58']))
  for (const x of [0.2, 0.34, 0.46]) {
    solid.tube(x, 0.84, 0, 0.035, 0.04, 0.16, 6, '#efe6d2')
    glow.ball(x, 0.97, 0, 0.045, '#ffe39a', { still: true })
  }
  // Sol dorado detrás de la mesa: es el símbolo del dios, como en el templo.
  solid.box(0, 1, -0.3, 0.1, 0.6, 0.08, '#8a5c30')
  solid.tube(0, 1.42, -0.3, 0.2, 0.2, 0.07, 10, '#ffd34e', { rx: Math.PI / 2 })
  m.halos.push([0.33, 1, 0, 0.8, 0.45])
  return m
}

// Templo de 4,6 x 3,7. Mientras lo construyen (built = false) solo tiene la base, las columnas y andamios.
export function temple(built) {
  const m = model(7)
  const { solid, glow } = m
  for (let n = 0; n < 3; n++) solid.box(0, 0.09 + n * 0.17, 0, 4.6 - n * 0.32, 0.18, 3.7 - n * 0.32, n % 2 ? '#cfc6b4' : '#d3cab8', { vary: 0.02 })
  const y = 0.52
  const H = 1.95
  const column = (x, z, height) => {
    solid.box(x, y + 0.06, z, 0.42, 0.13, 0.42, '#cfc6b4')
    solid.tube(x, y + height / 2, z, 0.13, 0.165, height, 8, MARBLE, { vary: 0.06 })
    if (height < H) return
    solid.tube(x, y + H - 0.12, z, 0.22, 0.14, 0.15, 8, GOLD)
    solid.box(x, y + H, z, 0.42, 0.12, 0.42, '#cfc6b4')
  }
  let n = 0
  const height = () => (built ? H : [H, 1.2, 0.7, 1.6, 0.4][n++ % 5])
  for (let k = 0; k < 6; k++) for (const z of [1.35, -1.35]) column(-1.8 + k * 0.72, z, height())
  for (const z of [-0.45, 0.45]) for (const x of [-1.8, 1.8]) column(x, z, height())

  if (!built) {
    // Andamios y bloques de piedra por colocar.
    for (const x of [-2.1, 0, 2.1]) for (const z of [-1.7, 1.7]) solid.box(x, 1.3, z, 0.09, 2.6, 0.09, '#965730')
    for (const z of [-1.7, 1.7]) for (const h of [1.2, 2.3]) solid.box(0, h, z, 4.4, 0.08, 0.3, '#a6793b')
    for (let k = 0; k < 5; k++) solid.box(-1 + k * 0.5, 0.68, -0.2 + (k % 2) * 0.4, 0.4, 0.3, 0.34, m.random.pick(STONES), { ry: k })
    return m
  }

  solid.box(0, y + H / 2, -0.35, 2.5, H, 1.8, '#b98130', { vary: 0.03 })
  solid.box(0, y + 0.72, 0.56, 0.92, 1.44, 0.06, DARK_WOOD)
  glow.box(0, y + 0.68, 0.59, 0.7, 1.3, 0.06, WINDOW)
  solid.box(0, y + 0.24, 0.72, 0.34, 0.48, 0.2, MARBLE)
  glow.ball(0, y + 0.68, 0.72, 0.17, '#fbe7a4')
  for (const x of [-0.9, 0.9]) {
    solid.box(x, y + 1, 0.57, 0.36, 1.5, 0.05, '#9a282b')
    solid.box(x, y + 1, 0.6, 0.16, 0.16, 0.04, '#ffd34e', { rz: Math.PI / 4 })
  }
  solid.box(0, y + H + 0.18, 0, 4.15, 0.25, 3.2, MARBLE, { vary: 0.02 })
  solid.box(0, y + H + 0.34, 0, 4.3, 0.1, 3.35, GOLD)
  for (let k = 0; k < 13; k++) solid.box(-1.92 + k * 0.32, y + H + 0.18, 1.61, 0.13, 0.16, 0.05, k % 2 ? '#364b83' : '#9a282b')
  solid.gable(0, y + H + 0.38, 0, 4.1, 1.02, 3.1, '#d3bd94', { vary: 0.01 })
  solid.gable(0, y + H + 0.46, 0, 3.3, 0.8, 3.16, '#2a3768', { vary: 0 })
  solid.tube(0, y + H + 0.72, 1.6, 0.22, 0.22, 0.06, 10, '#ffd34e', { rx: Math.PI / 2 })
  // El tejado se hace a lo largo del eje x y se gira para que el frontón mire a la puerta.
  const roof = model(8)
  gableRoof(roof, y + H + 0.36, 3.5, 4.5, 1.12, CLAY, 0, 12)
  const positions = roof.solid.positions
  for (let k = 0; k < positions.length; k += 3) {
    const x = positions[k]
    positions[k] = positions[k + 2]
    positions[k + 2] = -x
  }
  solid.stamp(roof.solid, 0, 0, 0)
  for (const side of [-1, 1]) {
    solid.box(side * 1.1, y + H + 0.97, 1.76, 2.52, 0.12, 0.1, GOLD, { rz: -side * 0.463 })
    solid.ball(side * 2.2, y + H + 0.52, 1.7, 0.15, '#ffd34e', { still: true })
    // Braseros a los lados de la entrada.
    solid.tube(side * 1.575, 0.7, 1.62, 0.24, 0.12, 0.3, 8, GOLD)
    glow.tube(side * 1.575, 1, 1.62, 0.02, 0.17, 0.42, 5, '#ffb03a')
    m.halos.push([side * 1.575, 1, 1.75, 1.2, 0.5])
  }
  // Sol dorado sobre el tejado.
  const top = y + H + 2.2
  solid.tube(0, top - 0.5, 0.9, 0.05, 0.07, 0.7, 6, '#8a5c30')
  glow.tube(0, top, 0.9, 0.36, 0.36, 0.14, 12, '#ffdf86', { rx: Math.PI / 2, vary: 0.08 })
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2
    const length = k % 2 ? 0.3 : 0.5
    const r = 0.42 + length / 2
    solid.tube(Math.sin(a) * r, top + Math.cos(a) * r, 0.9, 0.01, 0.12, length, 4, k % 2 ? '#a6702c' : '#dfa544', { rz: -a })
  }
  m.halos.push([0, y + 1, 1, 1.9, 0.45])
  return m
}

// Campo de trigo de 2 x 2 casillas.
export function field(seed) {
  const m = model(seed)
  for (let row = 0; row < 6; row++) {
    for (let n = 0; n < 9; n++) {
      const h = m.random.range(0.28, 0.42)
      m.solid.box(-0.85 + n * 0.21, h / 2, -0.8 + row * 0.32, 0.1, h, 0.08, m.random.pick(['#e7c572', '#cc9c52', '#d9b050', '#a6793b']), { rz: m.random.range(-0.15, 0.15) })
    }
  }
  return m
}

// Piedras y troncos de la hoguera (las llamas se mueven, van aparte).
export function campfire() {
  const m = model(9)
  for (let n = 0; n < 10; n++) {
    const a = (n / 10) * Math.PI * 2
    m.solid.ball(0.42 * Math.cos(a), 0.06, 0.42 * Math.sin(a), 0.12, m.random.pick(STONES))
  }
  for (let n = 0; n < 6; n++) {
    const a = (n / 6) * Math.PI * 2
    m.solid.tube(0.14 * Math.cos(a), 0.2, 0.14 * Math.sin(a), 0.04, 0.05, 0.55, 5, m.random.pick([DARK_WOOD, '#532d24', '#7c4229']), { rx: 0.62, ry: Math.PI * 1.5 - a })
  }
  m.halos.push([0, 0.6, 0, 2.3, 0.5])
  return m
}

// Guirnalda de farolillos alrededor de la plaza, entre cuatro postes (a partir de la etapa de aldea).
export function garland(radius = 1.95) {
  const m = model(10)
  const posts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => new THREE.Vector3(x * radius, 1.65, z * radius))
  posts.forEach((from, k) => {
    m.solid.tube(from.x, 0.08, from.z, 0.1, 0.14, 0.16, 6, '#b98130')
    m.solid.tube(from.x, 0.85, from.z, 0.04, 0.055, 1.65, 6, '#7c4229')
    for (let n = 0; n < 3; n++) m.solid.tube(from.x, 0.35 + n * 0.45, from.z, 0.06, 0.06, 0.07, 6, n % 2 ? '#bb3638' : '#cc9c52')
    m.solid.ball(from.x, 1.74, from.z, 0.1, '#ffd34e', { still: true })
    const to = posts[(k + 1) % 4]
    const at = (t) => from.clone().lerp(to, t).setY(1.65 - 0.5 * 4 * t * (1 - t))
    const count = 12
    for (let n = 0; n < count; n++) {
      const a = at(n / count)
      const b = at((n + 1) / count)
      const d = b.clone().sub(a)
      const cable = matrix((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, 0.03, 0.03, d.length() * 1.05, -Math.atan2(d.y, Math.hypot(d.x, d.z)), Math.atan2(d.x, d.z))
      m.sway.add(BOX, cable, '#141018', 0)
      if (n > 0) lantern(m, a.x, a.y - 0.11, a.z, 0.075, m.sway, m.sway)
    }
  })
  return m
}

const LEAVES = ['#1d4433', '#2d5f3d', '#357045', '#43804a']

// Árboles de pocas caras: se repiten cientos de veces.
export const TREES = {
  leafy(seed) {
    const m = model(seed)
    m.solid.tube(0, 0.4, 0, 0.08, 0.14, 0.8, 5, DARK_WOOD)
    for (let n = 0; n < 6; n++) {
      const a = n * 2.4
      const r = n < 4 ? 0.34 : 0.1
      m.solid.ball(r * Math.cos(a), n < 4 ? 0.95 + (n % 2) * 0.16 : 1.35, r * Math.sin(a), m.random.range(0.32, 0.42), LEAVES[Math.min(3, (n >> 1) + (n % 2))], { vary: 0.16 })
    }
    return m
  },
  cypress(seed) {
    const m = model(seed)
    m.solid.tube(0, 0.15, 0, 0.07, 0.09, 0.3, 5, '#532d24')
    for (let n = 0; n < 5; n++) m.solid.tube(0, 0.5 + n * 0.42, 0, 0.03, 0.3 * Math.sin(((n + 1.6) / 7) * Math.PI) + 0.06, 0.72, 6, LEAVES[n % 3], { ry: n, vary: 0.16 })
    return m
  },
  snowyPine(seed) {
    const m = model(seed)
    m.solid.tube(0, 0.15, 0, 0.07, 0.1, 0.3, 5, '#532d24')
    for (let n = 0; n < 4; n++) {
      m.solid.tube(0, 0.5 + n * 0.36, 0, 0.05, 0.5 - n * 0.1, 0.5, 7, LEAVES[n % 2], { ry: n, vary: 0.14 })
      m.solid.tube(0, 0.62 + n * 0.36, 0, 0.03, 0.34 - n * 0.07, 0.3, 7, '#dfe6f0', { ry: n + 0.3, vary: 0.05 })
    }
    return m
  },
}

export function rock(seed, colors) {
  const m = model(seed)
  m.solid.ball(0, 0.25, 0, 0.6, colors[0], { flat: 0.75, vary: 0.12 })
  m.solid.ball(0.42, 0.1, 0.2, 0.34, colors[1], { flat: 0.8, vary: 0.12 })
  return m
}

export function shrub(seed) {
  const m = model(seed)
  m.solid.ball(0, 0.12, 0, 0.24, LEAVES[2], { vary: 0.15 })
  m.solid.ball(0.2, 0.08, 0.08, 0.16, LEAVES[3], { vary: 0.15 })
  return m
}
