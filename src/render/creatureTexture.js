// Pinta una criatura píxel a píxel a partir de su modelo (creatureModel.js).
// Cada forma tiene una "distancia con signo": negativa dentro, positiva fuera.
// Sumando esas distancias de forma suave (suavizado logarítmico) las piezas se funden
// en las uniones. Con la distancia se calcula además la altura de la superficie, y con
// la altura la luz, el brillo, el contorno y la textura de piel.
import { buildCreatureModel } from './creatureModel.js'
import { fbm } from './planetTexture.js'
import { darken, mixColors } from './colors.js'

const LIGHT = normalize([-0.45, -0.6, 0.66])
const HALF = normalize([LIGHT[0], LIGHT[1], LIGHT[2] + 1])

function normalize(v) {
  const l = Math.hypot(...v)
  return v.map((c) => c / l)
}

function hexToRgb(hex) {
  const value = parseInt(hex.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

const clamp01 = (v) => Math.max(0, Math.min(1, v))

// ---------- Distancias con signo (en píxeles) ----------

function sdCapsule(px, py, p) {
  const dx = p.bx - p.ax
  const dy = p.by - p.ay
  const t = clamp01(((px - p.ax) * dx + (py - p.ay) * dy) / (dx * dx + dy * dy || 1))
  const r = p.ra + (p.rb - p.ra) * t
  return [Math.hypot(px - (p.ax + dx * t), py - (p.ay + dy * t)) - r, r]
}

function sdEllipse(px, py, p) {
  const x = px - p.cx
  const y = py - p.cy
  const lx = x * p.cos + y * p.sin
  const ly = -x * p.sin + y * p.cos
  const k = Math.hypot(lx / p.rx, ly / p.ry)
  const r = Math.min(p.rx, p.ry)
  return [(k - 1) * r, r]
}

function sdPolygon(px, py, p) {
  const v = p.points
  let d = Infinity
  let inside = false
  for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
    const ex = v[j][0] - v[i][0]
    const ey = v[j][1] - v[i][1]
    const wx = px - v[i][0]
    const wy = py - v[i][1]
    const t = clamp01((wx * ex + wy * ey) / (ex * ex + ey * ey))
    d = Math.min(d, Math.hypot(wx - ex * t, wy - ey * t))
    if (v[i][1] > py !== v[j][1] > py && px < (ex * (py - v[i][1])) / ey + v[i][0]) inside = !inside
  }
  return [(inside ? -d : d) - p.thickness * 0.3, p.thickness]
}

const SDF = { cap: sdCapsule, ell: sdEllipse, poly: sdPolygon }

// Pasa una forma de coordenadas del lienzo (160) a píxeles y calcula su caja.
function toPixels(prim, s, colors) {
  const p = { ...prim }
  let minX
  let minY
  let maxX
  let maxY
  if (p.type === 'cap') {
    ;['ax', 'ay', 'bx', 'by', 'ra', 'rb'].forEach((k) => (p[k] *= s))
    const r = Math.max(p.ra, p.rb)
    minX = Math.min(p.ax, p.bx) - r
    maxX = Math.max(p.ax, p.bx) + r
    minY = Math.min(p.ay, p.by) - r
    maxY = Math.max(p.ay, p.by) + r
  } else if (p.type === 'ell') {
    ;['cx', 'cy', 'rx', 'ry'].forEach((k) => (p[k] *= s))
    p.cos = Math.cos((p.rot * Math.PI) / 180)
    p.sin = Math.sin((p.rot * Math.PI) / 180)
    const r = Math.max(p.rx, p.ry)
    minX = p.cx - r
    maxX = p.cx + r
    minY = p.cy - r
    maxY = p.cy + r
  } else {
    p.points = p.points.map(([x, y]) => [x * s, y * s])
    p.thickness *= s
    minX = Math.min(...p.points.map((q) => q[0]))
    maxX = Math.max(...p.points.map((q) => q[0]))
    minY = Math.min(...p.points.map((q) => q[1]))
    maxY = Math.max(...p.points.map((q) => q[1]))
  }
  p.box = [minX, minY, maxX, maxY]
  p.rgb = colors[p.color] ?? colors.main
  p.patternWeight = p.pattern ? 1 : 0
  p.sdf = SDF[p.type]
  return p
}

function patternMask(kind, x, y) {
  if (kind === 'spots') return clamp01((fbm(x / 7, y / 7, 3.3, 71, 3) - 0.56) * 9)
  if (kind === 'stripes') {
    const wobble = fbm(x / 20, y / 20, 1.7, 33, 2) * 14
    return clamp01((Math.sin((x * 0.8 + y * 0.35 + wobble) / 3.4) - 0.15) * 3)
  }
  return 0
}

function blendPixel(data, i, rgb, alpha) {
  const a = data[i + 3] / 255
  const outA = alpha + a * (1 - alpha)
  for (let k = 0; k < 3; k++) {
    data[i + k] = outA > 0 ? (rgb[k] * alpha + data[i + k] * a * (1 - alpha)) / outA : 0
  }
  data[i + 3] = outA * 255
}

function renderLayer(data, size, s, layer, colors, patternKind) {
  const prims = layer.prims.map((p) => toPixels(p, s, colors))
  const k = layer.blend * s
  const margin = k * 3 + 2
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const p of prims) {
    x0 = Math.min(x0, p.box[0] - margin)
    y0 = Math.min(y0, p.box[1] - margin)
    x1 = Math.max(x1, p.box[2] + margin)
    y1 = Math.max(y1, p.box[3] + margin)
  }
  x0 = Math.max(0, Math.floor(x0))
  y0 = Math.max(0, Math.floor(y0))
  x1 = Math.min(size - 1, Math.ceil(x1))
  y1 = Math.min(size - 1, Math.ceil(y1))
  const w = x1 - x0 + 1
  const h = y1 - y0 + 1
  if (w <= 0 || h <= 0) return

  const dist = new Float32Array(w * h).fill(99)
  const height = new Float32Array(w * h)
  const rgb = new Float32Array(w * h * 3)
  const pat = new Float32Array(w * h)
  const sd = new Float32Array(prims.length)
  const rr = new Float32Array(prims.length)

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const px = x + 0.5
      const py = y + 0.5
      let minD = Infinity
      let count = 0
      for (let j = 0; j < prims.length; j++) {
        const p = prims[j]
        if (px < p.box[0] - margin || px > p.box[2] + margin || py < p.box[1] - margin || py > p.box[3] + margin) {
          sd[j] = Infinity
          continue
        }
        const [d, r] = p.sdf(px, py, p)
        sd[j] = d
        rr[j] = r
        if (d < minD) minD = d
        count++
      }
      if (!count || minD > margin) continue
      // Unión suave: las formas cercanas se funden.
      let sum = 0
      let rLocal = 0
      let cr = 0
      let cg = 0
      let cb = 0
      let pw = 0
      for (let j = 0; j < prims.length; j++) {
        if (sd[j] === Infinity) continue
        const wgt = Math.exp(-(sd[j] - minD) / k)
        sum += wgt
        rLocal += wgt * rr[j]
        cr += wgt * prims[j].rgb[0]
        cg += wgt * prims[j].rgb[1]
        cb += wgt * prims[j].rgb[2]
        pw += wgt * prims[j].patternWeight
      }
      const S = minD - k * Math.log(sum)
      const i = (y - y0) * w + (x - x0)
      dist[i] = S
      rLocal /= sum
      if (S < 0) {
        const u = Math.min(-S, rLocal)
        height[i] = Math.sqrt(u * (2 * rLocal - u))
      }
      rgb[i * 3] = cr / sum
      rgb[i * 3 + 1] = cg / sum
      rgb[i * 3 + 2] = cb / sum
      pat[i] = pw / sum
    }
  }

  const second = colors.second
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      const S = dist[i]
      const coverage = clamp01(0.5 - S)
      if (coverage <= 0) continue
      const hl = height[x > 0 ? i - 1 : i]
      const hr = height[x < w - 1 ? i + 1 : i]
      const hu = height[y > 0 ? i - w : i]
      const hd = height[y < h - 1 ? i + w : i]
      const n = normalize([(hl - hr) / 2, (hu - hd) / 2, 1])
      const diffuse = Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2])
      const specular = Math.pow(Math.max(0, n[0] * HALF[0] + n[1] * HALF[1] + n[2] * HALF[2]), 40) * 0.22 * layer.gloss
      const gx = (x + x0) / s
      const gy = (y + y0) / s
      let r = rgb[i * 3]
      let g = rgb[i * 3 + 1]
      let b = rgb[i * 3 + 2]
      if (pat[i] > 0.01 && patternKind !== 'none') {
        const m = patternMask(patternKind, gx, gy) * pat[i]
        r += (second[0] - r) * m
        g += (second[1] - g) * m
        b += (second[2] - b) * m
      }
      const grain = 0.93 + 0.14 * fbm(gx / 2.2, gy / 2.2, 0.5, 17, 3)
      const edge = clamp01(-S / (1.4 * s))
      const outline = 0.55 + 0.45 * edge
      const shade = (0.3 + 0.82 * diffuse) * grain * outline * layer.shade
      blendPixel(
        data,
        ((y + y0) * size + (x + x0)) * 4,
        [Math.min(255, r * shade + 255 * specular), Math.min(255, g * shade + 255 * specular), Math.min(255, b * shade + 255 * specular)],
        coverage * layer.alpha,
      )
    }
  }
}

function renderEye(data, size, s, eye, colors) {
  const cx = eye.x * s
  const cy = eye.y * s
  const r = eye.r * s
  const x0 = Math.max(0, Math.floor(cx - r - 1))
  const x1 = Math.min(size - 1, Math.ceil(cx + r + 1))
  const y0 = Math.max(0, Math.floor(cy - r - 1))
  const y1 = Math.min(size - 1, Math.ceil(cy + r + 1))
  const irisX = (eye.facing ?? 0) * 0.28
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const u = (x + 0.5 - cx) / r
      const v = (y + 0.5 - cy) / r
      const d = Math.hypot(u, v)
      const coverage = clamp01((1 - d) * r + 0.5)
      if (coverage <= 0) continue
      const z = Math.sqrt(Math.max(0, 1 - d * d))
      let base
      let gloss = 0.9
      if (eye.kind === 'bead') {
        base = [24, 20, 28]
      } else if (eye.kind === 'compound') {
        const facets = 0.8 + 0.2 * Math.abs(Math.sin(u * 14) * Math.sin(v * 14))
        base = [40 * facets, 48 * facets, 66 * facets]
      } else {
        const di = Math.hypot(u - irisX, v - 0.04)
        if (eye.slit && Math.abs(u - irisX) < 0.12 && di < 0.56) base = [18, 14, 20]
        else if (!eye.slit && di < 0.27) base = [18, 14, 20]
        else if (di < 0.58) base = colors.iris.map((c) => c * (1.05 - di * 0.6))
        else base = [238, 232, 220]
        if (eye.lids && (v < -0.38 + 0.3 * u * u || v > 0.46 - 0.22 * u * u)) {
          base = colors.main
          gloss = 0.15
        }
      }
      const diffuse = Math.max(0, u * LIGHT[0] + v * LIGHT[1] + z * LIGHT[2])
      const specular = Math.pow(Math.max(0, u * HALF[0] + v * HALF[1] + z * HALF[2]), 60) * gloss
      const rim = 0.6 + 0.4 * clamp01((1 - d) * r / 1.2)
      const shade = (0.45 + 0.65 * diffuse) * rim
      blendPixel(
        data,
        (y * size + x) * 4,
        base.map((c) => Math.min(255, c * shade + 255 * specular)),
        coverage,
      )
    }
  }
}

export function drawCreature(canvas, creature, size) {
  const model = buildCreatureModel(creature)
  const s = size / 160
  const main = hexToRgb(creature.colors.main)
  const colors = {
    main,
    second: hexToRgb(creature.colors.second),
    dark: hexToRgb(darken(creature.colors.main, 0.35)),
    claw: [40, 34, 30],
    bone: [226, 214, 189],
    beak: [211, 154, 60],
    wing: [221, 232, 238],
    white: [243, 239, 230],
    iris: hexToRgb(mixColors(creature.colors.second, '#7a5a20', 0.55)),
  }

  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  const image = ctx.createImageData(size, size)
  const data = image.data

  // Sombra en el suelo.
  const shadow = model.floating ? { cy: 154, rx: 20, a: 0.14 } : { cy: 148, rx: 38, a: 0.3 }
  const scx = 80 * s
  const scy = shadow.cy * s
  const srx = shadow.rx * s
  const sry = 5 * s
  for (let y = Math.floor(scy - sry); y <= Math.ceil(scy + sry) && y < size; y++) {
    for (let x = Math.floor(scx - srx); x <= Math.ceil(scx + srx); x++) {
      const q = ((x - scx) / srx) ** 2 + ((y - scy) / sry) ** 2
      if (q < 1 && y >= 0) blendPixel(data, (y * size + x) * 4, [0, 0, 0], shadow.a * (1 - q))
    }
  }

  const patternKind = creature.parts.pattern ?? 'none'
  for (const layer of model.layers) renderLayer(data, size, s, layer, colors, patternKind)
  for (const eye of model.eyes) renderEye(data, size, s, eye, colors)
  ctx.putImageData(image, 0, 0)

  // Líneas de la boca.
  ctx.strokeStyle = 'rgba(28, 22, 30, 0.85)'
  ctx.lineWidth = 1.6 * s
  ctx.lineCap = 'round'
  for (const line of model.lines) {
    ctx.beginPath()
    ctx.moveTo(line.from[0] * s, line.from[1] * s)
    ctx.quadraticCurveTo(line.ctrl[0] * s, line.ctrl[1] * s, line.to[0] * s, line.to[1] * s)
    ctx.stroke()
  }
  return canvas
}
