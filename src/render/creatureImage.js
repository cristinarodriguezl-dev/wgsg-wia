// Dibuja una criatura a partir de imágenes: el cuerpo completo y los extras encima.
// Los colores se aplican "tiñendo": se toma la luz y sombra de la imagen original
// y se le pone el color elegido, así no hace falta una imagen por color.
import { BODY_OPTIONS, EXTRA_SLOTS } from '../data/creatureParts.js'

const imageCache = new Map()

// Carga una imagen una sola vez. Devuelve null si el archivo no existe.
export function loadImage(src) {
  if (!imageCache.has(src)) {
    imageCache.set(
      src,
      new Promise((resolve) => {
        const image = new Image()
        image.onload = () => resolve(image)
        image.onerror = () => resolve(null)
        image.src = src
      }),
    )
  }
  return imageCache.get(src)
}

function hexToRgb(hex) {
  const value = parseInt(hex.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

// Conversión entre RGB y Lab (espacio de color "perceptual": L = luz, a y b = color).
const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const toSrgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
const labF = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
const labFInv = (t) => (t > 0.206893 ? t * t * t : (t - 16 / 116) / 7.787)

function rgbToLab(r, g, b) {
  const R = toLinear(r / 255)
  const G = toLinear(g / 255)
  const B = toLinear(b / 255)
  const x = labF((R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047)
  const y = labF(R * 0.2126 + G * 0.7152 + B * 0.0722)
  const z = labF((R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}

function labToRgb(L, A, Bv) {
  const y = (L + 16) / 116
  const x = labFInv(A / 500 + y) * 0.95047
  const Y = labFInv(y)
  const z = labFInv(y - Bv / 200) * 1.08883
  const r = x * 3.2406 - Y * 1.5372 - z * 0.4986
  const g = -x * 0.9689 + Y * 1.8758 + z * 0.0415
  const b = x * 0.0557 - Y * 0.204 + z * 1.057
  const out = (c) => Math.max(0, Math.min(255, toSrgb(Math.max(0, c)) * 255))
  return [out(r), out(g), out(b)]
}

// Devuelve un canvas con la imagen teñida del color indicado (o la original si no hay color).
// Se "traslada" el color medio de la imagen al elegido, conservando lo demás: sombras,
// brillos, degradados, mofletes... Las sombras se oscurecen y se vuelven algo más intensas,
// y lo muy oscuro (pupilas) conserva su color original.
function tinted(image, width, height, hex, crop = null) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  const ctx = canvas.getContext('2d')
  if (crop) {
    const [sx, sy, sw, sh] = crop
    ctx.drawImage(image, sx * image.width, sy * image.height, sw * image.width, sh * image.height, 0, 0, canvas.width, canvas.height)
  } else {
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  }
  if (!hex) return canvas
  const [tr, tg, tb] = hexToRgb(hex)
  const [targetL, targetA, targetB] = rgbToLab(tr, tg, tb)
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const px = data.data
  const lab = new Float32Array((px.length / 4) * 3)
  let sumL = 0
  let sumA = 0
  let sumB = 0
  let count = 0
  for (let i = 0, j = 0; i < px.length; i += 4, j += 3) {
    if (px[i + 3] === 0) continue
    const [L, A, B] = rgbToLab(px[i], px[i + 1], px[i + 2])
    lab[j] = L
    lab[j + 1] = A
    lab[j + 2] = B
    if (px[i + 3] < 128) continue
    sumL += L
    sumA += A
    sumB += B
    count++
  }
  if (!count) return canvas
  const meanL = sumL / count
  const meanA = sumA / count
  const meanB = sumB / count
  // Los colores muy claros se bajan un poco para que se vea el volumen.
  const goalL = Math.min(targetL, 80)
  for (let i = 0, j = 0; i < px.length; i += 4, j += 3) {
    if (px[i + 3] === 0) continue
    const L = lab[j]
    const diff = L - meanL
    // Más contraste en las sombras que en los brillos.
    const newL = Math.max(2, Math.min(99, goalL + diff * (diff < 0 ? 1.25 : 1.05)))
    // En sombra el color se intensifica y se enfría un poco; en luz se calienta.
    const shade = Math.max(-1, Math.min(1, -diff / 40))
    const chroma = 1 + shade * 0.35
    const newA = (targetA + (lab[j + 1] - meanA) * 0.8) * chroma
    const newB = (targetB + (lab[j + 2] - meanB) * 0.8) * chroma - shade * 6
    let [r, g, b] = labToRgb(newL, newA, newB)
    // Pupilas y contornos muy oscuros: se quedan como en la imagen original.
    const keep = Math.max(0, Math.min(1, (28 - L) / 14))
    if (keep > 0) {
      r = r * (1 - keep) + px[i] * keep
      g = g * (1 - keep) + px[i + 1] * keep
      b = b * (1 - keep) + px[i + 2] * keep
    }
    px[i] = r
    px[i + 1] = g
    px[i + 2] = b
  }
  ctx.putImageData(data, 0, 0)
  return canvas
}

// Color medio de una imagen (solo píxeles opacos), en formato #rrggbb. Se calcula una vez.
const averageCache = new Map()
function averageColor(image) {
  if (!averageCache.has(image.src)) {
    const canvas = document.createElement('canvas')
    canvas.width = 48
    canvas.height = 48
    const ctx = canvas.getContext('2d')
    ctx.drawImage(image, 0, 0, 48, 48)
    const px = ctx.getImageData(0, 0, 48, 48).data
    const sum = [0, 0, 0]
    let count = 0
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] < 200) continue
      sum[0] += px[i]
      sum[1] += px[i + 1]
      sum[2] += px[i + 2]
      count++
    }
    const hex = sum.map((v) => Math.round(v / Math.max(1, count)).toString(16).padStart(2, '0')).join('')
    averageCache.set(image.src, '#' + hex)
  }
  return averageCache.get(image.src)
}

export function findBody(id) {
  return BODY_OPTIONS.find((b) => b.id === id) ?? BODY_OPTIONS[0]
}

// Pinta la criatura centrada en un canvas cuadrado de "size" píxeles, apoyada abajo.
export async function drawCreature(canvas, creature, size) {
  // Los animales tienen su propia imagen completa (sin extras ni tinte).
  if (creature.image) return drawWholeImage(canvas, await loadImage(creature.image), size)
  const body = findBody(creature.parts.body)
  const bodyImage = await loadImage(body.src)
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, size, size)
  if (!bodyImage) return canvas

  // El cuerpo siempre ocupa lo mismo (como mucho el 60% del ancho y el 75% del alto),
  // lleve extras o no, y deja sitio alrededor para alas y colas.
  const scale = Math.min((size * 0.6) / bodyImage.width, (size * 0.75) / bodyImage.height)
  const bw = bodyImage.width * scale
  const bh = bodyImage.height * scale
  const bx = (size - bw) / 2
  const by = size * 0.95 - bh

  // Extras elegidos, con su imagen ya cargada.
  const extras = []
  for (const slot of EXTRA_SLOTS) {
    if (body.noExtras?.includes(slot.key)) continue
    const option = slot.options.find((o) => o.id === creature.parts[slot.key])
    if (!option) continue
    const image = await loadImage(option.src)
    if (image) extras.push({ slot, option, image })
  }

  const extraColor = creature.colors.second ?? creature.colors.main

  const drawExtra = ({ slot, option, image }) => {
    // Un cuerpo puede ajustar el anclaje para un extra concreto (overrides).
    const base = body.anchors[slot.anchor]
    const anchor = { ...base, ...(base.overrides?.[option.id] ?? {}) }
    const w = bw * option.size * (anchor.scale ?? 1)
    const h = (image.height / image.width) * w
    // Opcional en el anclaje: scale (tamaño), squash (estrechar en horizontal, para cuerpos vistos de lado)
    // y rotate (girar en grados).
    ctx.save()
    ctx.translate(bx + anchor.x * bw, by + anchor.y * bh)
    ctx.rotate(((anchor.rotate ?? 0) * Math.PI) / 180)
    // flip: dar la vuelta en horizontal (p. ej. una cola que sale hacia la izquierda).
    ctx.scale((anchor.squash ?? 1) * (anchor.flip ? -1 : 1), 1)
    // pivot: qué punto del extra va en el anclaje (la base de un cuerno, el arranque de una cola...).
    const pivot = option.pivot ?? slot.pivot ?? { x: 0.5, y: 0.5 }
    const color = extraColor ?? (slot.matchBody ? (creature.colors.main ?? averageColor(bodyImage)) : null)
    ctx.drawImage(tinted(image, w, h, color), -w * pivot.x, -h * pivot.y)
    ctx.restore()
  }

  // Alas plegadas (cuerpos vistos de lado): se usa la mitad derecha de la imagen, girada
  // desde la articulación para que quede tumbada sobre la espalda hacia atrás.
  // far = el ala del otro lado (más oscura y algo desplazada); si no, el ala cercana.
  // Las dos se dibujan detrás del cuerpo, así salen de la espalda.
  const drawFoldedWing = ({ slot, option, image }, far) => {
    const base = body.anchors[slot.anchor]
    const anchor = { ...base, ...(base.overrides?.[option.id] ?? {}) }
    const fold = anchor.fold
    const joint = option.joint ?? 0.5
    // foldFrom: dónde empieza el ala derecha en la imagen (para no incluir el centro).
    const from = option.foldFrom ?? 0.5
    const w = bw * option.size * (1 - from) * fold.length
    const h = (image.height / image.width) * bw * option.size * fold.thickness
    const wing = tinted(image, w, h, extraColor, [from, 0, 1 - from, 1])
    ctx.save()
    ctx.translate(bx + (anchor.x + (far ? fold.farX : 0)) * bw, by + (anchor.y + (far ? fold.farY : 0)) * bh)
    ctx.rotate((((far ? fold.farRotate : 0) + fold.rotate) * Math.PI) / 180)
    if (far) ctx.filter = 'brightness(0.72)'
    ctx.drawImage(wing, 0, -joint * h)
    ctx.restore()
  }

  const backExtras = extras.filter((e) => e.slot.layer === 'back')
  const isFolded = (e) => body.anchors[e.slot.anchor]?.fold

  // Sombra en el suelo.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)'
  ctx.beginPath()
  ctx.ellipse(size / 2, size * 0.95, bw * 0.4, size * 0.025, 0, 0, Math.PI * 2)
  ctx.fill()

  // Las dos alas plegadas van detrás del cuerpo: primero la lejana, luego la cercana.
  backExtras.forEach((e) => {
    if (!isFolded(e)) return drawExtra(e)
    drawFoldedWing(e, true)
    drawFoldedWing(e, false)
  })
  ctx.drawImage(tinted(bodyImage, bw, bh, creature.colors.main), bx, by)
  extras.filter((e) => e.slot.layer === 'front').forEach(drawExtra)
  return canvas
}

function drawWholeImage(canvas, image, size) {
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, size, size)
  if (!image) return canvas
  const scale = Math.min((size * 0.8) / image.width, (size * 0.85) / image.height)
  const w = image.width * scale
  const h = image.height * scale
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)'
  ctx.beginPath()
  ctx.ellipse(size / 2, size * 0.95, w * 0.35, size * 0.025, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.drawImage(image, (size - w) / 2, size * 0.95 - h, w, h)
  return canvas
}

// Opciones de extras cuya imagen existe (las demás no se muestran en el editor).
export async function availableExtraOptions() {
  const available = new Set()
  await Promise.all(
    EXTRA_SLOTS.flatMap((slot) =>
      slot.options.map(async (option) => {
        if (await loadImage(option.src)) available.add(option.id + '@' + slot.key)
      }),
    ),
  )
  return available
}
