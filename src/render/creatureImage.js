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

function rgbToHsl([r, g, b]) {
  r /= 255
  g /= 255
  b /= 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h / 6, s, l]
}

function hslToRgb(h, s, l) {
  if (s === 0) return [l * 255, l * 255, l * 255]
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const channel = (t) => {
    if (t < 0) t += 1
    if (t > 1) t -= 1
    if (t < 1 / 6) return p + (q - p) * 6 * t
    if (t < 1 / 2) return q
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
    return p
  }
  return [channel(h + 1 / 3) * 255, channel(h) * 255, channel(h - 1 / 3) * 255]
}

// Devuelve un canvas con la imagen teñida del color indicado (o la original si no hay color).
// La luz media de la imagen pasa a ser la del color elegido; las sombras y los brillos
// se reparten por encima y por debajo, así un color claro (crema) no se quema a blanco
// y uno oscuro no se vuelve negro.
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
  const [hue, sat, target] = rgbToHsl(hexToRgb(hex))
  // Intensidad del color, que se mantiene igual en luces y sombras.
  const chroma = (1 - Math.abs(2 * target - 1)) * sat
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const px = data.data
  const lum = (i) => (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 255
  let sum = 0
  let count = 0
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue
    sum += lum(i)
    count++
  }
  const mean = Math.min(0.97, Math.max(0.03, count ? sum / count : 0.5))
  // Los colores muy claros se bajan un poco para que se vea el volumen.
  const goal = Math.min(target, 0.82)
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] === 0) continue
    const l = lum(i)
    const light = l >= mean ? goal + ((l - mean) / (1 - mean)) * (1 - goal) * 0.85 : goal * (l / mean)
    const s = Math.min(1, chroma / Math.max(0.001, 1 - Math.abs(2 * light - 1)))
    const [r, g, b] = hslToRgb(hue, s, light)
    px[i] = r
    px[i + 1] = g
    px[i + 2] = b
  }
  ctx.putImageData(data, 0, 0)
  return canvas
}

export function findBody(id) {
  return BODY_OPTIONS.find((b) => b.id === id) ?? BODY_OPTIONS[0]
}

// Pinta la criatura centrada en un canvas cuadrado de "size" píxeles, apoyada abajo.
export async function drawCreature(canvas, creature, size) {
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
    ctx.scale(anchor.squash ?? 1, 1)
    ctx.drawImage(tinted(image, w, h, extraColor), -w / 2, -h / 2)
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
