// Construye una criatura como un conjunto de formas simples (cápsulas, elipses, polígonos)
// agrupadas en capas. Dentro de cada capa las formas se FUNDEN entre sí (como plastilina),
// así hombros, cuello o caderas no parecen piezas pegadas. El dibujo está en creatureTexture.js.
// Coordenadas en un lienzo de 160 x 160; el suelo está en y = 148.

const toRad = (deg) => (deg * Math.PI) / 180

function along(x, y, angle, d) {
  return [x + Math.cos(toRad(angle)) * d, y + Math.sin(toRad(angle)) * d]
}

// Línea curva: avanza en "angle" y se dobla "bend" grados en total.
function curve(x, y, angle, length, bend, steps = 8) {
  const points = [[x, y]]
  let px = x
  let py = y
  for (let i = 1; i <= steps; i++) {
    ;[px, py] = along(px, py, angle + (bend * i) / steps, length / steps)
    points.push([px, py])
  }
  return points
}

// ---------- Formas básicas ----------

const cap = (a, b, ra, rb, color = 'main', opts = {}) => ({
  type: 'cap',
  ax: a[0],
  ay: a[1],
  bx: b[0],
  by: b[1],
  ra,
  rb,
  color,
  ...opts,
})

const ell = (cx, cy, rx, ry, rot = 0, color = 'main', opts = {}) => ({
  type: 'ell',
  cx,
  cy,
  rx,
  ry,
  rot,
  color,
  ...opts,
})

const poly = (points, thickness, color = 'second', opts = {}) => ({
  type: 'poly',
  points,
  thickness,
  color,
  ...opts,
})

// Cadena de cápsulas que se estrecha de rStart a rEnd.
function chain(points, rStart, rEnd, color = 'main', opts = {}) {
  const prims = []
  for (let i = 0; i < points.length - 1; i++) {
    const t0 = i / (points.length - 1)
    const t1 = (i + 1) / (points.length - 1)
    prims.push(
      cap(points[i], points[i + 1], rStart + (rEnd - rStart) * t0, rStart + (rEnd - rStart) * t1, color, opts),
    )
  }
  return prims
}

function bezier(p0, p1, p2, p3, steps) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps
    const u = 1 - t
    return [0, 1].map(
      (k) => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k],
    )
  })
}

// ---------- Cuerpos ----------
// layer de cada extremidad: 'back' (detrás, más oscura), 'body' (se funde con el cuerpo)
// o 'front' (delante del cuerpo, como los brazos).

const serpentSpine = bezier([26, 138], [62, 156], [78, 104], [104, 74], 14)
const spineAt = (i, dy = 0) => ({ x: serpentSpine[i][0], y: serpentSpine[i][1] + dy })

export const BODIES = {
  biped: {
    facing: 0,
    centerX: 80,
    prims: [
      ell(80, 92, 18, 24, 0, 'main', { pattern: true }),
      ell(80, 110, 15, 10, 0, 'main', { pattern: true }),
      cap([80, 76], [80, 62], 7, 6.5),
      ell(80, 49, 16, 17),
    ],
    eyes: { x: 80, y: 48, spacing: 13, size: 0.95 },
    mouth: { x: 80, y: 58, size: 0.9 },
    headTop: { x: 80, y: 34 },
    headSides: [
      { x: 66, y: 46, angle: 205 },
      { x: 94, y: 46, angle: -25 },
    ],
    limbs: [
      { x: 63, y: 76, angle: 114, length: 32, role: 'arm', layer: 'front' },
      { x: 97, y: 76, angle: 66, length: 32, role: 'arm', layer: 'front' },
      { x: 71, y: 113, angle: 96, length: 31, role: 'leg', layer: 'body' },
      { x: 89, y: 113, angle: 84, length: 31, role: 'leg', layer: 'body' },
    ],
    tail: { x: 86, y: 110, angle: 25 },
    wings: { x: 80, y: 80, size: 1 },
  },
  quadruped: {
    facing: 1,
    centerX: 78,
    prims: [
      ell(74, 96, 34, 17, 0, 'main', { pattern: true }),
      ell(98, 92, 16, 16, 0, 'main', { pattern: true }),
      ell(50, 94, 14, 14, 0, 'main', { pattern: true }),
      cap([102, 86], [114, 69], 9, 7.5),
      ell(119, 63, 13, 11.5),
      ell(130, 67, 8, 6, 10),
    ],
    eyes: { x: 122, y: 59, spacing: 9, size: 0.78 },
    mouth: { x: 133, y: 71, size: 0.7 },
    headTop: { x: 117, y: 52 },
    headSides: [
      { x: 110, y: 56, angle: 235 },
      { x: 123, y: 53, angle: -65 },
    ],
    limbs: [
      { x: 106, y: 100, angle: 88, length: 41, role: 'leg', layer: 'back' },
      { x: 58, y: 100, angle: 88, length: 41, role: 'leg', layer: 'back' },
      { x: 98, y: 102, angle: 91, length: 40, role: 'leg', layer: 'body' },
      { x: 50, y: 102, angle: 91, length: 40, role: 'leg', layer: 'body' },
    ],
    tail: { x: 40, y: 90, angle: 200 },
    wings: { x: 74, y: 82, size: 1 },
  },
  serpentine: {
    facing: 1,
    centerX: 70,
    prims: [
      ...chain(serpentSpine.slice(0, 5), 3, 8, 'main', { pattern: true }),
      ...chain(serpentSpine.slice(4), 8, 9.5, 'main', { pattern: true }),
      ell(110, 66, 14, 10.5, -20),
      ell(121, 62, 7, 5.5, -20),
    ],
    eyes: { x: 112, y: 60, spacing: 9, size: 0.72 },
    mouth: { x: 123, y: 66, size: 0.65 },
    headTop: { x: 107, y: 55 },
    headSides: [
      { x: 101, y: 61, angle: 215 },
      { x: 115, y: 56, angle: -60 },
    ],
    limbs: [
      { ...spineAt(5, 4), angle: 98, length: 9, role: 'leg', layer: 'back' },
      { ...spineAt(9, 5), angle: 95, length: 15, role: 'leg', layer: 'back' },
      { ...spineAt(6, 5), angle: 90, length: 9, role: 'leg', layer: 'body' },
      { ...spineAt(10, 5), angle: 88, length: 16, role: 'leg', layer: 'body' },
    ],
    tail: { x: 27, y: 138, angle: 190 },
    wings: { x: 86, y: 104, size: 0.9 },
  },
  radial: {
    facing: 0,
    centerX: 80,
    prims: [ell(80, 82, 33, 25, 0, 'main', { pattern: true }), ell(80, 98, 29, 8)],
    eyes: { x: 80, y: 80, spacing: 17, size: 1 },
    mouth: { x: 80, y: 93, size: 0.9 },
    headTop: { x: 80, y: 58 },
    headSides: [
      { x: 51, y: 76, angle: 205 },
      { x: 109, y: 76, angle: -25 },
    ],
    limbs: [
      { x: 56, y: 100, angle: 102, length: 44, role: 'leg', layer: 'back' },
      { x: 80, y: 102, angle: 90, length: 44, role: 'leg', layer: 'back' },
      { x: 104, y: 100, angle: 78, length: 44, role: 'leg', layer: 'back' },
      { x: 67, y: 103, angle: 96, length: 44, role: 'leg', layer: 'body' },
      { x: 93, y: 103, angle: 84, length: 44, role: 'leg', layer: 'body' },
    ],
    tail: { x: 110, y: 92, angle: 10 },
    wings: { x: 80, y: 74, size: 1 },
  },
  ethereal: {
    facing: 0,
    centerX: 80,
    floating: true,
    alpha: 0.9,
    prims: [ell(80, 92, 25, 23, 0, 'main', { pattern: true }), cap([80, 80], [80, 34], 21, 2.5, 'main', { pattern: true })],
    eyes: { x: 80, y: 86, spacing: 14, size: 1 },
    mouth: { x: 80, y: 100, size: 0.9 },
    headTop: { x: 80, y: 46 },
    headSides: [
      { x: 60, y: 80, angle: 195 },
      { x: 100, y: 80, angle: -15 },
    ],
    limbs: [
      { x: 66, y: 108, angle: 105, length: 24, role: 'leg', layer: 'body' },
      { x: 94, y: 108, angle: 75, length: 24, role: 'leg', layer: 'body' },
      { x: 80, y: 112, angle: 90, length: 28, role: 'leg', layer: 'body' },
    ],
    tail: { x: 100, y: 104, angle: 30 },
    wings: { x: 80, y: 82, size: 1 },
  },
  amorphous: {
    facing: 0,
    centerX: 84,
    prims: [
      ell(70, 124, 27, 19, 0, 'main', { pattern: true }),
      ell(97, 118, 25, 21, 0, 'main', { pattern: true }),
      ell(84, 101, 21, 17, 0, 'main', { pattern: true }),
      ell(112, 133, 15, 11, 0, 'main', { pattern: true }),
      ell(52, 135, 13, 9, 0, 'main', { pattern: true }),
    ],
    eyes: { x: 86, y: 104, spacing: 16, size: 1 },
    mouth: { x: 86, y: 118, size: 1 },
    headTop: { x: 84, y: 85 },
    headSides: [
      { x: 47, y: 118, angle: 200 },
      { x: 124, y: 112, angle: -20 },
    ],
    limbs: [
      { x: 46, y: 130, angle: 165, length: 22, role: 'leg', layer: 'body' },
      { x: 124, y: 126, angle: 15, length: 22, role: 'leg', layer: 'body' },
    ],
    tail: { x: 42, y: 132, angle: 190 },
    wings: { x: 84, y: 102, size: 1 },
  },
}

// ---------- Extremidades ----------

function footDirection(l, body) {
  if (body.facing) return body.facing
  return l.x < body.centerX ? -1 : 1
}

function digits(x, y, baseAngle, spread, count, length, r0, r1, color = 'main', opts = {}) {
  const prims = []
  for (let i = 0; i < count; i++) {
    const a = baseAngle + (count === 1 ? 0 : -spread / 2 + (spread * i) / (count - 1))
    prims.push(cap([x, y], along(x, y, a, length), r0, r1, color, opts))
  }
  return prims
}

function jointedLimb(l, body, thickness, ends) {
  const dir = l.angle
  const len = l.length
  const prims = []
  if (l.role === 'arm') {
    // Brazo: hombro, codo, muñeca y mano con dedos.
    const forearmAngle = dir + (90 - dir) * 0.6
    const elbow = along(l.x, l.y, dir, len * 0.48)
    const wrist = along(elbow[0], elbow[1], forearmAngle, len * 0.42)
    prims.push(ell(l.x, l.y, 6.4 * thickness, 6.4 * thickness))
    prims.push(cap([l.x, l.y], elbow, 5.2 * thickness, 4.3 * thickness))
    prims.push(cap(elbow, wrist, 4.3 * thickness, 3.3 * thickness))
    const hand = along(wrist[0], wrist[1], forearmAngle, 3)
    prims.push(ell(hand[0], hand[1], 3.9 * thickness, 4.4 * thickness, forearmAngle - 90))
    const tips = along(hand[0], hand[1], forearmAngle, 2.2)
    if (ends === 'claws') {
      prims.push(...digits(tips[0], tips[1], forearmAngle, 50, 3, 6, 1.6, 0.3, 'claw'))
    } else {
      prims.push(...digits(tips[0], tips[1], forearmAngle, 62, 4, 5.4, 1.35, 1))
      // Pulgar hacia el cuerpo.
      const thumbSide = Math.cos(toRad(dir)) < 0 ? 1 : -1
      prims.push(cap(hand, along(hand[0], hand[1], forearmAngle - 60 * thumbSide, 5.5), 1.5, 1.1))
    }
    return prims
  }
  // Pierna: muslo, rodilla, tobillo y pie con dedos.
  const f = footDirection(l, body)
  const knee = along(l.x, l.y, dir - f * 6, len * 0.5)
  const ankle = along(knee[0], knee[1], dir + f * 8, len * 0.47)
  prims.push(cap([l.x, l.y], knee, 6.2 * thickness, 4.6 * thickness))
  prims.push(cap(knee, ankle, 4.6 * thickness, 3.4 * thickness))
  prims.push(ell(ankle[0] + f * 3.5, ankle[1] + 1.2, 6.2 * thickness, 3.1 * thickness))
  const toes = [ankle[0] + f * 8.5, ankle[1] + 1.6]
  if (ends === 'claws') {
    prims.push(...digits(toes[0], toes[1], f > 0 ? 20 : 160, 40, 3, 4.5, 1.5, 0.3, 'claw'))
  } else {
    prims.push(...digits(toes[0] - f * 1.5, toes[1], f > 0 ? 5 : 175, 34, 3, 2.6, 1.5, 1.2))
  }
  return prims
}

export const LIMBS = {
  legs: (l, body) => jointedLimb(l, body, 1, 'toes'),
  claws: (l, body) => jointedLimb(l, body, 1.22, 'claws'),
  insect: (l, body) => {
    const cosine = Math.cos(toRad(l.angle))
    const out = Math.abs(cosine) > 0.25 ? Math.sign(cosine) : l.x < body.centerX ? -1 : 1
    const knee = along(l.x, l.y, l.angle - out * 55, l.length * 0.48)
    const end = along(knee[0], knee[1], l.angle + out * 20, l.length * 0.62)
    return [
      ell(l.x, l.y, 3, 3, 0, 'dark'),
      cap([l.x, l.y], knee, 2.3, 1.9, 'dark'),
      ell(knee[0], knee[1], 2.6, 2.6, 0, 'dark'),
      cap(knee, end, 1.9, 0.6, 'dark'),
    ]
  },
  tentacles: (l) => {
    const bend = Math.cos(toRad(l.angle)) < 0 ? 45 : -45
    return chain(curve(l.x, l.y, l.angle, l.length, bend, 10), 5.5, 0.9)
  },
  fins: (l) => {
    const c = along(l.x, l.y, l.angle, l.length * 0.42)
    return [cap([l.x, l.y], c, 3.5, 3), ell(c[0], c[1], l.length * 0.46, l.length * 0.16, l.angle, 'second')]
  },
}

// ---------- Cabeza ----------
// layer: 'body' se funde con la cabeza; 'acc' va encima (cuernos, antenas...).

export const HEADS = {
  none: () => [],
  ears: (body) =>
    body.headSides.flatMap((side) => {
      const tilt = Math.cos(toRad(side.angle)) < 0 ? 40 : -40
      return chain(curve(side.x, side.y, side.angle + tilt, 15, -tilt * 0.4, 4), 5.5, 1.2).map((p) => ({ ...p, layer: 'body' }))
    }),
  horns: (body) =>
    [-1, 1].flatMap((side) =>
      chain(curve(body.headTop.x + side * 6, body.headTop.y + 3, -90 + side * 28, 22, side * 50, 8), 3.6, 0.7, 'bone').map(
        (p) => ({ ...p, layer: 'acc' }),
      ),
    ),
  antennae: (body) =>
    [-1, 1].flatMap((side) => {
      const points = curve(body.headTop.x + side * 4, body.headTop.y + 2, -90 + side * 22, 20, side * 18, 5)
      const tip = points[points.length - 1]
      return [...chain(points, 1.3, 0.9, 'dark'), ell(tip[0], tip[1], 2.6, 2.6, 0, 'second')].map((p) => ({ ...p, layer: 'acc' }))
    }),
  crest: (body) =>
    [-10, 0, 10].flatMap((dx, i) => {
      const base = [body.headTop.x + dx, body.headTop.y + 4]
      return [cap(base, along(base[0], base[1], -90 + dx * 1.6, i === 1 ? 14 : 10), 3.4, 0.5, 'second', { layer: 'acc' })]
    }),
}

// ---------- Cola ----------

export const TAILS = {
  none: () => [],
  short: (t) => chain(curve(t.x, t.y, t.angle, 15, -25, 5), 6, 2),
  long: (t) => {
    const bend = Math.cos(toRad(t.angle)) < 0 ? 75 : -75
    return chain(curve(t.x, t.y, t.angle, 46, bend, 12), 5.2, 1)
  },
  fin: (t) => {
    const end = along(t.x, t.y, t.angle, 16)
    const a1 = along(end[0], end[1], t.angle - 42, 17)
    const a2 = along(end[0], end[1], t.angle + 42, 17)
    const mid = along(end[0], end[1], t.angle, 9)
    return [...chain([[t.x, t.y], end], 6, 3.5), poly([end, a1, mid, a2], 1.6, 'second')]
  },
}

// ---------- Alas ----------

export const WINGS = {
  none: () => [],
  feathers: (w) =>
    [-1, 1].flatMap((side) => {
      const s = w.size
      const shoulder = [w.x + side * 6, w.y]
      const wrist = [w.x + side * 30 * s, w.y - 24 * s]
      const feathers = []
      for (let i = 0; i < 7; i++) {
        const t = i / 6
        const base = [shoulder[0] + (wrist[0] - shoulder[0]) * t, shoulder[1] + (wrist[1] - shoulder[1]) * t]
        const angle = side > 0 ? 20 - 75 * t + 90 : 160 + 75 * t - 90
        feathers.push(cap(base, along(base[0], base[1], angle, (18 + 20 * t) * s), 4.2, 1.6, 'second'))
      }
      return [cap(shoulder, wrist, 3.6, 2.4), ...feathers]
    }),
  membrane: (w) =>
    [-1, 1].flatMap((side) => {
      const s = w.size
      const p = (dx, dy) => [w.x + side * dx * s, w.y + dy * s]
      const wrist = p(34, -28)
      const fingers = [p(48, -10), p(42, 4), p(28, 10)]
      return [
        poly([p(4, 0), wrist, ...fingers, p(8, 10)], 1.4, 'second', { alpha: 0.92 }),
        cap(p(4, 0), wrist, 3, 2.2, 'dark'),
        ...fingers.map((f) => cap(wrist, f, 1.8, 0.8, 'dark')),
      ]
    }),
  insect: (w) =>
    [-1, 1].flatMap((side) => {
      const s = w.size
      return [
        ell(w.x + side * 22 * s, w.y - 15 * s, 24 * s, 9 * s, side * -25, 'wing'),
        ell(w.x + side * 18 * s, w.y + 2 * s, 18 * s, 7 * s, side * 15, 'wing'),
      ]
    }),
}

// ---------- Boca ----------
// Las líneas se dibujan encima con el canvas (overlay); el resto son formas.

export const MOUTHS = {
  none: () => ({ prims: [], lines: [] }),
  line: (m) => ({
    prims: [],
    lines: [{ from: [m.x - 5.5 * m.size, m.y], ctrl: [m.x, m.y + 1.8 * m.size], to: [m.x + 5.5 * m.size, m.y] }],
  }),
  beak: (m, body) => {
    const tip = body.facing ? [m.x + 9 * m.size, m.y + 2] : [m.x, m.y + 8 * m.size]
    const base = body.facing ? [m.x - 2, m.y - 1] : [m.x, m.y - 2]
    return { prims: [cap(base, tip, 4.2 * m.size, 0.6, 'beak', { layer: 'acc' })], lines: [] }
  },
  fangs: (m) => ({
    prims: [-1, 1].map((side) =>
      cap([m.x + side * 3.2 * m.size, m.y + 0.5], [m.x + side * 3 * m.size, m.y + 5 * m.size], 1.4 * m.size, 0.2, 'white', {
        layer: 'acc',
      }),
    ),
    lines: [{ from: [m.x - 6.5 * m.size, m.y], ctrl: [m.x, m.y + 1.5], to: [m.x + 6.5 * m.size, m.y] }],
  }),
  mandibles: (m) => ({
    prims: [-1, 1].flatMap((side) =>
      chain(curve(m.x + side * 4 * m.size, m.y - 1, 90 - side * 50, 10 * m.size, side * 70, 5), 2, 0.5, 'claw').map((p) => ({
        ...p,
        layer: 'acc',
      })),
    ),
    lines: [],
  }),
}

// ---------- Ojos ----------
// Esferas dibujadas encima del cuerpo. Los de caracol añaden tallos que se funden con la cabeza.

export const EYES = {
  round: (e, body) => ({
    prims: [],
    eyes: [-1, 1].map((side) => ({ x: e.x + (side * e.spacing) / 2, y: e.y, r: 5.2 * e.size, kind: 'eye', facing: body.facing })),
  }),
  almond: (e, body) => ({
    prims: [],
    eyes: [-1, 1].map((side) => ({
      x: e.x + (side * e.spacing) / 2,
      y: e.y,
      r: 5.6 * e.size,
      kind: 'eye',
      lids: true,
      slit: true,
      facing: body.facing,
    })),
  }),
  cyclops: (e, body) => ({ prims: [], eyes: [{ x: e.x, y: e.y, r: 8.5 * e.size, kind: 'eye', facing: body.facing }] }),
  stalk: (e, body) => {
    const prims = []
    const eyes = []
    for (const side of [-1, 1]) {
      const base = [e.x + side * 4, e.y]
      const points = curve(base[0], base[1], -90 + side * 22, 24 * e.size, side * 12, 5)
      const tip = points[points.length - 1]
      prims.push(...chain(points, 2.6, 2, 'main', { layer: 'body' }))
      eyes.push({ x: tip[0], y: tip[1], r: 4.8 * e.size, kind: 'eye', facing: body.facing })
    }
    return { prims, eyes }
  },
  spider: (e) => ({
    prims: [],
    eyes: [
      [-4, 0, 3.3],
      [4, 0, 3.3],
      [-10, -2, 2],
      [10, -2, 2],
      [-7, -7, 1.8],
      [7, -7, 1.8],
      [-2.5, -8, 1.6],
      [2.5, -8, 1.6],
    ].map(([dx, dy, r]) => ({ x: e.x + dx * e.size, y: e.y + dy * e.size, r: r * e.size, kind: 'bead' })),
  }),
  compound: (e) => ({
    prims: [],
    eyes: [-1, 1].map((side) => ({ x: e.x + side * e.spacing * 0.62, y: e.y, r: 7.2 * e.size, kind: 'compound' })),
  }),
}

const pick = (table, id, fallback) => table[id] ?? table[fallback]

// Devuelve las capas en orden de dibujo (de atrás hacia delante).
export function buildCreatureModel({ parts }) {
  const body = pick(BODIES, parts.body, 'biped')
  const limbFn = pick(LIMBS, parts.limbs, 'legs')
  const eyeSet = pick(EYES, parts.eyes, 'round')(body.eyes, body)
  const mouth = pick(MOUTHS, parts.mouth, 'none')(body.mouth, body)
  const headPrims = pick(HEADS, parts.head, 'none')(body)

  const layers = {
    wings: [...pick(WINGS, parts.wings, 'none')(body.wings)],
    back: [...pick(TAILS, parts.tail, 'none')(body.tail)],
    body: [...body.prims],
    front: [],
    acc: [],
  }
  for (const limb of body.limbs) {
    layers[limb.layer].push(...limbFn(limb, body))
  }
  for (const prim of [...headPrims, ...eyeSet.prims, ...mouth.prims]) {
    layers[prim.layer ?? 'body'].push(prim)
  }

  return {
    floating: !!body.floating,
    layers: [
      { prims: layers.wings, blend: 1.5, shade: 0.85, alpha: parts.wings === 'insect' ? 0.5 : 1, gloss: 0.6 },
      { prims: layers.back, blend: 3, shade: 0.7, alpha: body.alpha ?? 1, gloss: 1 },
      { prims: layers.body, blend: 2.4, shade: 1, alpha: body.alpha ?? 1, gloss: 1 },
      { prims: layers.front, blend: 2.6, shade: 1, alpha: body.alpha ?? 1, gloss: 1 },
      { prims: layers.acc, blend: 1, shade: 1, alpha: 1, gloss: 1.4 },
    ].filter((layer) => layer.prims.length > 0),
    eyes: eyeSet.eyes,
    lines: mouth.lines,
  }
}
