// Dibujo de cada pieza de criatura como código SVG.
// Lienzo de 160 x 160; el suelo está en y = 148.
// Cada cuerpo define "anclajes": dónde van los ojos, la boca, las extremidades, etc.
// Así cualquier pieza encaja en cualquier cuerpo.

const toRad = (deg) => (deg * Math.PI) / 180
const n = (value) => value.toFixed(1)

// Punto a una distancia "d" de (x, y) en la dirección "angle" (0 = derecha, 90 = abajo).
function along(x, y, angle, d) {
  return [x + Math.cos(toRad(angle)) * d, y + Math.sin(toRad(angle)) * d]
}

// Convierte una línea central con grosores en un contorno cerrado.
// Sirve para piernas, tentáculos, colas o cuerpos alargados que se estrechan.
function taperedPath(points, widths) {
  const left = []
  const right = []
  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)]
    const next = points[Math.min(points.length - 1, i + 1)]
    const dx = next[0] - prev[0]
    const dy = next[1] - prev[1]
    const length = Math.hypot(dx, dy) || 1
    const nx = -dy / length
    const ny = dx / length
    const w = widths[i] / 2
    left.push([points[i][0] + nx * w, points[i][1] + ny * w])
    right.push([points[i][0] - nx * w, points[i][1] - ny * w])
  }
  const all = [...left, ...right.reverse()]
  return 'M' + all.map(([x, y]) => `${n(x)} ${n(y)}`).join(' L') + ' Z'
}

// Línea central curva: avanza en "angle" y se dobla "bend" grados en total.
function curvedLine(x, y, angle, length, bend, steps = 8) {
  const points = [[x, y]]
  let px = x
  let py = y
  for (let i = 1; i <= steps; i++) {
    const a = angle + (bend * i) / steps
    ;[px, py] = along(px, py, a, length / steps)
    points.push([px, py])
  }
  return points
}

function range(from, to, count) {
  return Array.from({ length: count }, (_, i) => from + ((to - from) * i) / (count - 1))
}

const stroke = (c, width = 2) =>
  `stroke="${c.outline}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"`

// ---------- Cuerpos ----------

// Columna del cuerpo serpentino: una curva en S que sube hacia la cabeza.
function bezierPoints(p0, p1, p2, p3, steps) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps
    const u = 1 - t
    return [0, 1].map(
      (k) => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k],
    )
  })
}
const serpentineSpine = bezierPoints([18, 136], [60, 156], [74, 104], [102, 74], 18)
const serpentineWidths = serpentineSpine.map((_, i) => {
  const t = i / (serpentineSpine.length - 1)
  return 4 + 18 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.5)
})
const spineAt = (i, dy) => ({ x: serpentineSpine[i][0], y: serpentineSpine[i][1] + dy })

export const BODIES = {
  biped: {
    torso: (a) => `<ellipse cx="80" cy="96" rx="21" ry="27" ${a}/>`,
    bbox: { x: 59, y: 69, w: 42, h: 54 },
    neck: (a) => `<rect x="73" y="62" width="14" height="16" rx="5" ${a}/>`,
    head: (a) => `<ellipse cx="80" cy="50" rx="19" ry="20" ${a}/>`,
    eyes: { x: 80, y: 48, spacing: 15, size: 1 },
    mouth: { x: 80, y: 60, size: 1 },
    headTop: { x: 80, y: 31 },
    headSides: [
      { x: 62, y: 48, angle: 195 },
      { x: 98, y: 48, angle: -15 },
    ],
    limbs: [
      { x: 62, y: 84, angle: 115, length: 32, back: true },
      { x: 98, y: 84, angle: 65, length: 32, back: true },
      { x: 72, y: 116, angle: 95, length: 32 },
      { x: 88, y: 116, angle: 85, length: 32 },
    ],
    tail: { x: 94, y: 112, angle: 20 },
    wings: { x: 80, y: 84, size: 1 },
  },
  quadruped: {
    torso: (a) => `<ellipse cx="76" cy="98" rx="38" ry="20" ${a}/>`,
    bbox: { x: 38, y: 78, w: 76, h: 40 },
    neck: (a) => `<ellipse cx="104" cy="84" rx="10" ry="17" transform="rotate(40 104 84)" ${a}/>`,
    head: (a) => `<ellipse cx="117" cy="68" rx="17" ry="15" ${a}/>`,
    eyes: { x: 121, y: 65, spacing: 12, size: 0.85 },
    mouth: { x: 126, y: 76, size: 0.85 },
    headTop: { x: 115, y: 53 },
    headSides: [
      { x: 103, y: 60, angle: 215 },
      { x: 128, y: 57, angle: -40 },
    ],
    limbs: [
      { x: 56, y: 106, angle: 95, length: 40, back: true },
      { x: 98, y: 106, angle: 95, length: 40, back: true },
      { x: 48, y: 110, angle: 88, length: 38 },
      { x: 90, y: 110, angle: 88, length: 38 },
    ],
    tail: { x: 40, y: 94, angle: 195 },
    wings: { x: 74, y: 84, size: 1 },
  },
  serpentine: {
    torso: (a) =>
      `<path d="${taperedPath(serpentineSpine, serpentineWidths)}" ${a}/>`,
    bbox: { x: 12, y: 60, w: 110, h: 90 },
    head: (a) => `<ellipse cx="111" cy="64" rx="17" ry="13" transform="rotate(-25 111 64)" ${a}/>`,
    eyes: { x: 113, y: 61, spacing: 11, size: 0.8 },
    mouth: { x: 120, y: 70, size: 0.8 },
    headTop: { x: 107, y: 51 },
    headSides: [
      { x: 97, y: 62, angle: 200 },
      { x: 124, y: 54, angle: -40 },
    ],
    limbs: [
      { ...spineAt(6, 4), angle: 100, length: 8, back: true },
      { ...spineAt(11, 6), angle: 95, length: 16, back: true },
      { ...spineAt(7, 6), angle: 88, length: 8 },
      { ...spineAt(12, 7), angle: 85, length: 18 },
    ],
    tail: { x: 18, y: 136, angle: 190 },
    wings: { x: 88, y: 104, size: 0.9 },
  },
  radial: {
    torso: (a) => `<path d="M44 92 A36 36 0 0 1 116 92 Q116 106 80 106 Q44 106 44 92 Z" ${a}/>`,
    bbox: { x: 44, y: 56, w: 72, h: 50 },
    eyes: { x: 80, y: 80, spacing: 18, size: 1 },
    mouth: { x: 80, y: 95, size: 0.9 },
    headTop: { x: 80, y: 57 },
    headSides: [
      { x: 47, y: 80, angle: 200 },
      { x: 113, y: 80, angle: -20 },
    ],
    limbs: [
      { x: 54, y: 101, angle: 100, length: 44, back: true },
      { x: 80, y: 104, angle: 90, length: 44, back: true },
      { x: 106, y: 101, angle: 80, length: 44, back: true },
      { x: 66, y: 104, angle: 95, length: 44 },
      { x: 94, y: 104, angle: 85, length: 44 },
    ],
    tail: { x: 114, y: 96, angle: 10 },
    wings: { x: 80, y: 74, size: 1 },
  },
  ethereal: {
    torso: (a) =>
      `<path d="M80 30 C100 52 110 70 108 88 C106 106 94 116 80 116 C66 116 54 106 52 88 C50 70 60 52 80 30 Z" ${a}/>`,
    bbox: { x: 50, y: 30, w: 60, h: 86 },
    floating: true,
    glow: true,
    eyes: { x: 80, y: 82, spacing: 15, size: 1 },
    mouth: { x: 80, y: 98, size: 0.9 },
    headTop: { x: 80, y: 36 },
    headSides: [
      { x: 56, y: 76, angle: 190 },
      { x: 104, y: 76, angle: -10 },
    ],
    limbs: [
      { x: 64, y: 108, angle: 105, length: 24, back: true },
      { x: 96, y: 108, angle: 75, length: 24, back: true },
      { x: 80, y: 114, angle: 90, length: 28 },
    ],
    tail: { x: 104, y: 100, angle: 30 },
    wings: { x: 80, y: 74, size: 1 },
  },
  amorphous: {
    torso: (a) =>
      `<path d="M40 130 C30 110 44 86 62 88 C66 70 92 66 100 82 C118 78 132 96 124 114 C134 128 120 142 100 140 C88 148 60 148 50 140 C42 140 38 136 40 130 Z" ${a}/>`,
    bbox: { x: 32, y: 70, w: 100, h: 76 },
    eyes: { x: 86, y: 102, spacing: 17, size: 1 },
    mouth: { x: 86, y: 118, size: 1 },
    headTop: { x: 82, y: 75 },
    headSides: [
      { x: 42, y: 108, angle: 200 },
      { x: 126, y: 104, angle: -20 },
    ],
    limbs: [
      { x: 44, y: 126, angle: 165, length: 22 },
      { x: 124, y: 120, angle: 15, length: 22 },
    ],
    tail: { x: 40, y: 128, angle: 190 },
    wings: { x: 84, y: 92, size: 1 },
  },
}

// ---------- Extremidades (obligatorias) ----------

export const LIMBS = {
  legs: (l, c, fill) => {
    const points = curvedLine(l.x, l.y, l.angle, l.length, 0, 4)
    const [ex, ey] = points[points.length - 1]
    const footDir = Math.cos(toRad(l.angle)) < -0.3 ? -1 : 1
    return `<path d="${taperedPath(points, [10, 9, 8, 7.5, 7])}" fill="${fill}" ${stroke(c)}/>
      <ellipse cx="${n(ex + 3 * footDir)}" cy="${n(ey - 1)}" rx="7" ry="4" fill="${fill}" ${stroke(c)}/>`
  },
  claws: (l, c, fill) => {
    const points = curvedLine(l.x, l.y, l.angle, l.length, 0, 4)
    const [ex, ey] = points[points.length - 1]
    const claws = [-4, 0, 4]
      .map(
        (dx) =>
          `<path d="M${n(ex + dx)} ${n(ey - 1)} L${n(ex + dx + 2)} ${n(ey + 3)}" stroke="${c.ink}" stroke-width="2" stroke-linecap="round"/>`,
      )
      .join('')
    return `<path d="${taperedPath(points, [13, 12, 10, 9, 9])}" fill="${fill}" ${stroke(c)}/>${claws}`
  },
  insect: (l, c) => {
    const outward = Math.cos(toRad(l.angle)) < 0 ? -1 : 1
    const [kx, ky] = along(l.x, l.y, l.angle - 50 * outward, l.length * 0.5)
    const [ex, ey] = along(kx, ky, l.angle + 25 * outward, l.length * 0.62)
    const d = `M${n(l.x)} ${n(l.y)} L${n(kx)} ${n(ky)} L${n(ex)} ${n(ey)}`
    return `<path d="${d}" fill="none" stroke="${c.outline}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>
      <path d="${d}" fill="none" stroke="${c.mainFlat}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="${n(kx)}" cy="${n(ky)}" r="2.6" fill="${c.mainFlat}" ${stroke(c, 1.4)}/>`
  },
  tentacles: (l, c, fill) => {
    const bend = Math.cos(toRad(l.angle)) < 0 ? 50 : -50
    const points = curvedLine(l.x, l.y, l.angle, l.length, bend, 10)
    return `<path d="${taperedPath(points, range(9, 2, points.length))}" fill="${fill}" ${stroke(c, 1.6)}/>`
  },
  fins: (l, c) => {
    const [tx, ty] = along(l.x, l.y, l.angle, l.length * 0.75)
    const [s1x, s1y] = along(l.x, l.y, l.angle - 35, l.length * 0.45)
    const [s2x, s2y] = along(l.x, l.y, l.angle + 35, l.length * 0.45)
    return `<path d="M${n(l.x)} ${n(l.y)} Q${n(s1x)} ${n(s1y)} ${n(tx)} ${n(ty)} Q${n(s2x)} ${n(s2y)} ${n(l.x)} ${n(l.y)} Z" fill="${c.second}" ${stroke(c, 1.6)}/>`
  },
}

// ---------- Ojos (obligatorios) ----------

function realisticEye(x, y, r, c) {
  return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="#f2ede3" ${stroke(c, 1.3)}/>
    <circle cx="${n(x)}" cy="${n(y + r * 0.08)}" r="${n(r * 0.62)}" fill="${c.iris}"/>
    <circle cx="${n(x)}" cy="${n(y + r * 0.08)}" r="${n(r * 0.32)}" fill="${c.ink}"/>
    <circle cx="${n(x - r * 0.25)}" cy="${n(y - r * 0.25)}" r="${n(r * 0.17)}" fill="#ffffff"/>`
}

export const EYES = {
  round: (e, c) => {
    const r = 5.5 * e.size
    return [-1, 1].map((side) => realisticEye(e.x + (side * e.spacing) / 2, e.y, r, c)).join('')
  },
  almond: (e, c) =>
    [-1, 1]
      .map((side) => {
        const x = e.x + (side * e.spacing) / 2
        const s = e.size
        const shape = `M${n(x - 6.5 * s)} ${n(e.y + side * 0.8)} Q${n(x)} ${n(e.y - 5.5 * s)} ${n(x + 6.5 * s)} ${n(e.y - side * 0.8)} Q${n(x)} ${n(e.y + 4 * s)} ${n(x - 6.5 * s)} ${n(e.y + side * 0.8)} Z`
        const id = `${c.p}eye${side}`
        return `<clipPath id="${id}"><path d="${shape}"/></clipPath>
          <path d="${shape}" fill="#efe6c8"/>
          <g clip-path="url(#${id})">
            <circle cx="${n(x)}" cy="${n(e.y)}" r="${n(3.6 * s)}" fill="${c.iris}"/>
            <ellipse cx="${n(x)}" cy="${n(e.y)}" rx="${n(0.9 * s)}" ry="${n(3 * s)}" fill="${c.ink}"/>
          </g>
          <path d="${shape}" fill="none" ${stroke(c, 1.4)}/>`
      })
      .join(''),
  cyclops: (e, c) => realisticEye(e.x, e.y, 9 * e.size, c),
  stalk: (e, c) =>
    [-1, 1]
      .map((side) => {
        const bx = e.x + side * 4
        const tx = e.x + side * 11 * e.size
        const ty = e.y - 24 * e.size
        const d = `M${n(bx)} ${n(e.y)} Q${n(bx + side * 1)} ${n(ty + 8)} ${n(tx)} ${n(ty)}`
        return `<path d="${d}" fill="none" stroke="${c.outline}" stroke-width="5.5" stroke-linecap="round"/>
          <path d="${d}" fill="none" stroke="${c.mainFlat}" stroke-width="3" stroke-linecap="round"/>
          ${realisticEye(tx, ty, 5 * e.size, c)}`
      })
      .join(''),
  spider: (e) => {
    const s = e.size
    const eyes = [
      [-4, 0, 3.3],
      [4, 0, 3.3],
      [-10, -2, 2],
      [10, -2, 2],
      [-7, -7, 1.8],
      [7, -7, 1.8],
      [-2.5, -8, 1.6],
      [2.5, -8, 1.6],
    ]
    return eyes
      .map(
        ([dx, dy, r]) =>
          `<circle cx="${n(e.x + dx * s)}" cy="${n(e.y + dy * s)}" r="${n(r * s)}" fill="#1b1a20"/>
           <circle cx="${n(e.x + dx * s - r * s * 0.3)}" cy="${n(e.y + dy * s - r * s * 0.3)}" r="${n(r * s * 0.3)}" fill="#ffffff" opacity="0.8"/>`,
      )
      .join('')
  },
  compound: (e, c) =>
    [-1, 1]
      .map((side) => {
        const x = e.x + (side * e.spacing * 0.6)
        const s = e.size
        const dots = [
          [-2, -3],
          [2, -2],
          [-2, 2],
          [2, 3],
          [0, 0],
        ]
          .map(
            ([dx, dy]) =>
              `<circle cx="${n(x + dx * s)}" cy="${n(e.y + dy * s)}" r="${n(0.9 * s)}" fill="#ffffff" opacity="0.25"/>`,
          )
          .join('')
        return `<ellipse cx="${n(x)}" cy="${n(e.y)}" rx="${n(7 * s)}" ry="${n(9 * s)}" transform="rotate(${side * 20} ${n(x)} ${n(e.y)})" fill="url(#${c.p}eyeDark)" ${stroke(c, 1.4)}/>${dots}`
      })
      .join(''),
}

// ---------- Boca (opcional) ----------

export const MOUTHS = {
  none: () => '',
  line: (m, c) => {
    const w = 6 * m.size
    return `<path d="M${n(m.x - w)} ${n(m.y)} Q${n(m.x)} ${n(m.y + 1.5)} ${n(m.x + w)} ${n(m.y)}" fill="none" stroke="${c.ink}" stroke-width="1.8" stroke-linecap="round"/>`
  },
  beak: (m, c) => {
    const s = m.size
    return `<path d="M${n(m.x - 6 * s)} ${n(m.y - 3)} Q${n(m.x)} ${n(m.y - 5)} ${n(m.x + 6 * s)} ${n(m.y - 3)} L${n(m.x)} ${n(m.y + 7 * s)} Z" fill="url(#${c.p}beak)" ${stroke(c, 1.4)}/>`
  },
  fangs: (m, c) => {
    const s = m.size
    const fang = (dx) =>
      `<path d="M${n(m.x + dx - 1.8 * s)} ${n(m.y + 0.6)} L${n(m.x + dx)} ${n(m.y + 5 * s)} L${n(m.x + dx + 1.8 * s)} ${n(m.y + 0.6)} Z" fill="#f4efe4" stroke="${c.ink}" stroke-width="0.8"/>`
    return `${fang(-3.5 * s)}${fang(3.5 * s)}
      <path d="M${n(m.x - 7 * s)} ${n(m.y)} Q${n(m.x)} ${n(m.y + 2)} ${n(m.x + 7 * s)} ${n(m.y)}" fill="none" stroke="${c.ink}" stroke-width="1.8" stroke-linecap="round"/>`
  },
  mandibles: (m, c) => {
    const s = m.size
    return [-1, 1]
      .map(
        (side) =>
          `<path d="M${n(m.x + side * 3 * s)} ${n(m.y - 2)} Q${n(m.x + side * 10 * s)} ${n(m.y + 2)} ${n(m.x + side * 2 * s)} ${n(m.y + 8 * s)} Q${n(m.x + side * 6 * s)} ${n(m.y + 2)} ${n(m.x + side * 3 * s)} ${n(m.y - 2)} Z" fill="#2c2620" stroke="${c.ink}" stroke-width="1"/>`,
      )
      .join('')
  },
}

// ---------- Cabeza (opcional) ----------

export const HEADS = {
  none: () => '',
  ears: (body, c) =>
    body.headSides
      .map((side) => {
        const [tx, ty] = along(side.x, side.y, side.angle - 50 * Math.sign(Math.cos(toRad(side.angle))), 16)
        const [b1x, b1y] = along(side.x, side.y, side.angle - 140, 6)
        const [b2x, b2y] = along(side.x, side.y, side.angle + 140, 6)
        return `<path d="M${n(b1x)} ${n(b1y)} Q${n(tx)} ${n(ty)} ${n(tx)} ${n(ty)} L${n(b2x)} ${n(b2y)} Z" fill="${c.main}" ${stroke(c)}/>`
      })
      .join(''),
  horns: (body, c) =>
    [-1, 1]
      .map((side) => {
        const points = curvedLine(body.headTop.x + side * 7, body.headTop.y + 3, -90 + side * 25, 22, side * 45, 8)
        return `<path d="${taperedPath(points, range(6, 1.5, points.length))}" fill="url(#${c.p}bone)" ${stroke(c, 1.5)}/>`
      })
      .join(''),
  antennae: (body, c) =>
    [-1, 1]
      .map((side) => {
        const bx = body.headTop.x + side * 4
        const by = body.headTop.y + 2
        const tx = bx + side * 10
        const ty = by - 20
        return `<path d="M${n(bx)} ${n(by)} Q${n(bx + side * 2)} ${n(ty + 4)} ${n(tx)} ${n(ty)}" fill="none" stroke="${c.outline}" stroke-width="2" stroke-linecap="round"/>
          <circle cx="${n(tx)}" cy="${n(ty)}" r="3" fill="${c.second}" ${stroke(c, 1.4)}/>`
      })
      .join(''),
  crest: (body, c) => {
    const { x, y } = body.headTop
    const spikes = [-9, 0, 9]
      .map(
        (dx, i) =>
          `<path d="M${n(x + dx - 5)} ${n(y + 5)} L${n(x + dx + 1)} ${n(y - 9 - (i === 1 ? 4 : 0))} L${n(x + dx + 5)} ${n(y + 5)} Z" fill="${c.second}" ${stroke(c, 1.5)}/>`,
      )
      .join('')
    return spikes
  },
}

// ---------- Cola (opcional) ----------

export const TAILS = {
  none: () => '',
  short: (t, c) => {
    const points = curvedLine(t.x, t.y, t.angle, 14, -20, 5)
    return `<path d="${taperedPath(points, [10, 10, 9, 7, 4, 2])}" fill="${c.main}" ${stroke(c)}/>`
  },
  long: (t, c) => {
    const bend = Math.cos(toRad(t.angle)) < 0 ? 70 : -70
    const points = curvedLine(t.x, t.y, t.angle, 44, bend, 12)
    return `<path d="${taperedPath(points, range(9, 2, points.length))}" fill="${c.main}" ${stroke(c)}/>`
  },
  fin: (t, c) => {
    const [ex, ey] = along(t.x, t.y, t.angle, 14)
    const [a1x, a1y] = along(ex, ey, t.angle - 40, 16)
    const [a2x, a2y] = along(ex, ey, t.angle + 40, 16)
    const [mx, my] = along(ex, ey, t.angle, 8)
    return `<path d="${taperedPath([[t.x, t.y], [ex, ey]], [8, 5])}" fill="${c.main}" ${stroke(c)}/>
      <path d="M${n(ex)} ${n(ey)} L${n(a1x)} ${n(a1y)} Q${n(mx)} ${n(my)} ${n(a2x)} ${n(a2y)} Z" fill="${c.second}" ${stroke(c, 1.6)}/>`
  },
}

// ---------- Alas (opcional) ----------

export const WINGS = {
  none: () => '',
  feathers: (w, c) =>
    [-1, 1]
      .map((side) => {
        const s = w.size
        const x = w.x
        const y = w.y
        const tipX = x + side * 46 * s
        const shape = `M${n(x)} ${n(y)} Q${n(x + side * 30 * s)} ${n(y - 34 * s)} ${n(tipX)} ${n(y - 18 * s)} Q${n(x + side * 40 * s)} ${n(y + 6 * s)} ${n(x + side * 8 * s)} ${n(y + 10 * s)} Z`
        const lines = [0.35, 0.6, 0.85]
          .map(
            (k) =>
              `<path d="M${n(x + side * 10 * s)} ${n(y + 2)} L${n(x + side * 46 * k * s)} ${n(y - 18 * s + 22 * k * s)}" stroke="${c.outline}" stroke-width="1" opacity="0.6"/>`,
          )
          .join('')
        return `<path d="${shape}" fill="${c.second}" ${stroke(c, 1.6)}/>${lines}`
      })
      .join(''),
  membrane: (w, c) =>
    [-1, 1]
      .map((side) => {
        const s = w.size
        const x = w.x
        const y = w.y
        const p = (dx, dy) => `${n(x + side * dx * s)} ${n(y + dy * s)}`
        return `<path d="M${p(0, 0)} L${p(42, -30)} Q${p(40, -6)} ${p(46, 4)} Q${p(32, -2)} ${p(26, 8)} Q${p(16, 0)} ${p(6, 10)} Z" fill="${c.second}" opacity="0.92" ${stroke(c, 1.6)}/>
          <path d="M${p(0, 0)} L${p(42, -30)}" stroke="${c.outline}" stroke-width="2.4" stroke-linecap="round"/>`
      })
      .join(''),
  insect: (w, c) =>
    [-1, 1]
      .map((side) => {
        const s = w.size
        const x = w.x + side * 20 * s
        return `<ellipse cx="${n(x)}" cy="${n(w.y - 14 * s)}" rx="${n(24 * s)}" ry="${n(10 * s)}" transform="rotate(${side * -25} ${n(x)} ${n(w.y - 14 * s)})" fill="#e6f2f5" opacity="0.55" stroke="${c.outline}" stroke-width="1.2"/>
          <ellipse cx="${n(x)}" cy="${n(w.y + 2 * s)}" rx="${n(18 * s)}" ry="${n(7 * s)}" transform="rotate(${side * 15} ${n(x)} ${n(w.y + 2 * s)})" fill="#e6f2f5" opacity="0.5" stroke="${c.outline}" stroke-width="1.2"/>`
      })
      .join(''),
}

// ---------- Patrón (opcional, recortado a la forma del cuerpo) ----------

export const PATTERNS = {
  none: () => '',
  spots: (bbox, c) =>
    [
      [0.25, 0.3, 0.09],
      [0.62, 0.22, 0.07],
      [0.45, 0.55, 0.1],
      [0.78, 0.6, 0.08],
      [0.2, 0.75, 0.07],
      [0.6, 0.85, 0.06],
    ]
      .map(
        ([fx, fy, fr]) =>
          `<circle cx="${n(bbox.x + bbox.w * fx)}" cy="${n(bbox.y + bbox.h * fy)}" r="${n(Math.min(bbox.w, bbox.h) * fr * 1.4)}" fill="${c.secondFlat}" opacity="0.75"/>`,
      )
      .join(''),
  stripes: (bbox, c) =>
    range(0.1, 0.9, 5)
      .map((fx) => {
        const x = bbox.x + bbox.w * fx
        return `<rect x="${n(x - 3)}" y="${n(bbox.y - 10)}" width="6" height="${n(bbox.h + 20)}" transform="rotate(15 ${n(x)} ${n(bbox.y + bbox.h / 2)})" fill="${c.secondFlat}" opacity="0.7"/>`
      })
      .join(''),
}
