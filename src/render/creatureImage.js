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

// Devuelve un canvas con la imagen teñida del color indicado (o la original si no hay color).
function tinted(image, width, height, hex) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  const ctx = canvas.getContext('2d')
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  if (!hex) return canvas
  const [r, g, b] = hexToRgb(hex)
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const px = data.data
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] === 0) continue
    // Luminosidad de la imagen (0 a 1), un poco realzada para que no se oscurezca.
    const l = Math.min(1.25, ((px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 255) * 1.35)
    // Brillos: por encima de 1 se acerca al blanco.
    const highlight = Math.max(0, l - 1) * 3
    px[i] = Math.min(255, r * l + (255 - r) * highlight)
    px[i + 1] = Math.min(255, g * l + (255 - g) * highlight)
    px[i + 2] = Math.min(255, b * l + (255 - b) * highlight)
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
    ctx.drawImage(tinted(image, w, h, creature.colors.second ?? creature.colors.main), -w / 2, -h / 2)
    ctx.restore()
  }

  // Sombra en el suelo.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)'
  ctx.beginPath()
  ctx.ellipse(size / 2, size * 0.95, bw * 0.4, size * 0.025, 0, 0, Math.PI * 2)
  ctx.fill()

  extras.filter((e) => e.slot.layer === 'back').forEach(drawExtra)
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
