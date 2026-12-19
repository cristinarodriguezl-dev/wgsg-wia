// Dibuja una criatura a partir de su imagen completa (cuerpo básico o una de sus variantes).
// Los colores se aplican "tiñendo": se toma la luz y sombra de la imagen original
// y se le pone el color elegido, así no hace falta una imagen por color.
import { BODY_OPTIONS } from '../data/creatureParts.js'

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
function tinted(image, width, height, hex) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  const ctx = canvas.getContext('2d')
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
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

export function findBody(id) {
  return BODY_OPTIONS.find((b) => b.id === id) ?? BODY_OPTIONS[0]
}

// Imagen que toca: la de la variante elegida si existe, si no la del cuerpo básico.
export function findVariant(creature) {
  const body = findBody(creature.parts.body)
  return body.variants.find((v) => v.id === creature.parts.variant) ?? null
}

// Pinta la criatura centrada en un canvas cuadrado de "size" píxeles, apoyada abajo.
export async function drawCreature(canvas, creature, size) {
  // Los animales tienen su propia imagen completa (sin tinte).
  if (creature.image) return drawWholeImage(canvas, await loadImage(creature.image), size)
  const body = findBody(creature.parts.body)
  const variant = findVariant(creature)
  const bodyImage = (variant && (await loadImage(variant.src))) || (await loadImage(body.src))
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, size, size)
  if (!bodyImage) return canvas

  // Mismo encuadre para todas: como mucho el 80% del ancho y el 85% del alto.
  const scale = Math.min((size * 0.8) / bodyImage.width, (size * 0.85) / bodyImage.height)
  const bw = bodyImage.width * scale
  const bh = bodyImage.height * scale

  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)'
  ctx.beginPath()
  ctx.ellipse(size / 2, size * 0.95, bw * 0.35, size * 0.025, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.drawImage(tinted(bodyImage, bw, bh, creature.colors.main), (size - bw) / 2, size * 0.95 - bh)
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

// Variantes cuya imagen existe ("cuerpo-variante"); las demás no se muestran en el editor.
export async function availableVariants() {
  const available = new Set()
  await Promise.all(
    BODY_OPTIONS.flatMap((body) =>
      body.variants.map(async (variant) => {
        if (await loadImage(variant.src)) available.add(body.id + '-' + variant.id)
      }),
    ),
  )
  return available
}
