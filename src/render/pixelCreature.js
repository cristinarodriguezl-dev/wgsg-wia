// Criaturas en pixel art, en dos tamaños: grandes (editor, ficha y bocadillos) y miniaturas
// (mapa y aldea). Los animales tienen también su dibujo grande y su miniatura, sin teñir.
//
// Cada cuerpo es una imagen en pixel art a su tamaño real: public/creatures/{cuerpo}.png
// (grande), public/creatures/mini/{cuerpo}.png y public/creatures/animals/{animal}.png.
// Al dibujarla se "tiñe" con el color elegido conservando su degradado: se pasa a Lab
// (L = luz, a y b = color), se traslada el color medio de la imagen al elegido y se
// mantiene la diferencia de cada píxel con la media (sombras, brillos, contorno).
// Los ojos se tiñen aparte con el color de ojos: en cada ojo, lo más oscuro queda como
// pupila y el resto toma el color elegido; el brillo blanco no se toca.

import { flatten, shrink } from './simplify.js'

export const DEFAULT_EYE_COLOR = '#4b3d7a'
const DEFAULT_COLOR = '#a9c79a'
const FRAME = 110 // todas las criaturas grandes se colocan en un cuadro de 110 x 110, apoyadas abajo
const STORE = 4 // píxeles del canvas por píxel de dibujo

// Dónde están los ojos de cada imagen: centro (x, y) y radios, en píxeles de la imagen.
// Un quinto número, si lo hay, es hasta qué luz (0-255) cuenta como ojo (el etéreo tiene los ojos más claros).
const EYES = {
  biped: [[33.4, 35, 4.3, 4.8], [56.9, 32.9, 2.8, 4.6]],
  quadruped: [[8.4, 27.4, 2.2, 4.2], [31.6, 29.2, 4.7, 4.2]],
  serpentine: [[20.1, 29.4, 1.8, 3.2], [39.1, 29.8, 4.2, 3.7]],
  radial: [[48.4, 41, 4.2, 4.7], [71.3, 39.9, 3.2, 3.7]],
  ethereal: [[19.8, 30.6, 3.2, 3.2, 140], [44.6, 31.1, 3.8, 4.2, 140]],
  amorphous: [[25.6, 23.4, 2.2, 3.2], [50, 25.5, 3.7, 4.2]],
}
// Los dibujos de estos cuerpos miran hacia la derecha; los demás (y los animales), hacia la izquierda.
const FACES_RIGHT = new Set(['biped', 'radial'])
const EYE_DARK_LIMIT = 105 // por debajo de esta luz (0-255) un píxel del ojo es ojo, no piel

const BODIES = Object.keys(EYES)
const ANIMALS = ['moss-deer', 'stalker', 'lantern']
const images = { big: {}, mini: {}, animal: {} }

function loadImage(bucket, id, path) {
  return new Promise((resolve) => {
    const image = new Image()
    image.onload = () => {
      images[bucket][id] = image
      resolve()
    }
    // Si falla, se intenta una vez más sin caché antes de rendirse (y se avisa en la consola).
    let retried = false
    const url = `${import.meta.env.BASE_URL}creatures/${path}.png`
    image.onerror = () => {
      if (retried) {
        console.warn('No se pudo cargar la imagen', url)
        return resolve()
      }
      retried = true
      image.src = `${url}?retry=${Date.now()}`
    }
    image.src = url
  })
}

// Carga todas las imágenes una vez, antes de mostrar el juego (son pequeñas).
export function loadCreatureSprites() {
  return Promise.all([
    ...BODIES.map((id) => loadImage('big', id, id)),
    ...[...BODIES, ...ANIMALS].map((id) => loadImage('mini', id, `mini/${id}`)),
    ...ANIMALS.map((id) => loadImage('animal', id, `animals/${id}`)),
  ])
}

// ---------- Color ----------

function hexToRgb(hex) {
  const value = parseInt(hex.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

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
  const out = (c) => Math.round(Math.max(0, Math.min(255, toSrgb(Math.max(0, c)) * 255)))
  return [out(r), out(g), out(b)]
}

const mix = (p, q, t) => p.map((v, k) => Math.round(v * (1 - t) + q[k] * t))
const luma = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b

// ---------- Dibujo ----------

// Qué píxeles son ojo: dentro del óvalo de cada ojo y oscuros. Devuelve, por píxel, qué ojo es (o -1).
function eyeMap(eyeList, px, w, h) {
  const map = new Int8Array(w * h).fill(-1)
  eyeList.forEach(([cx, cy, rx, ry, limit = EYE_DARK_LIMIT], n) => {
    for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++) {
      for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
        if (x < 0 || y < 0 || x >= w || y >= h) continue
        const q = ((x + 0.5 - cx) / (rx + 0.5)) ** 2 + ((y + 0.5 - cy) / (ry + 0.5)) ** 2
        const i = (y * w + x) * 4
        // El contorno de la criatura (pegado al fondo transparente) nunca es ojo.
        const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => px[((y + b) * w + x + a) * 4 + 3] === 0)
        if (q <= 1 && !edge && px[i + 3] > 0 && luma(px[i], px[i + 1], px[i + 2]) < limit) map[y * w + x] = n
      }
    }
  })
  return map
}

// Tiñe una imagen con el color del cuerpo y el de los ojos (eyeList: dónde están los ojos;
// vacío en las miniaturas, donde los ojos son de un píxel). Devuelve un canvas a tamaño real.
function tintBody(image, eyeList, mainHex, eyeHex) {
  const w = image.width
  const h = image.height
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  ctx.drawImage(image, 0, 0)
  const data = ctx.getImageData(0, 0, w, h)
  const px = data.data
  const eyes = eyeMap(eyeList, px, w, h)

  // Color medio de la piel (sin contar los ojos).
  const lab = new Float32Array(w * h * 3)
  let sumL = 0
  let sumA = 0
  let sumB = 0
  let count = 0
  for (let k = 0; k < w * h; k++) {
    const i = k * 4
    if (px[i + 3] === 0) continue
    const [L, A, B] = rgbToLab(px[i], px[i + 1], px[i + 2])
    lab[k * 3] = L
    lab[k * 3 + 1] = A
    lab[k * 3 + 2] = B
    if (eyes[k] >= 0) continue
    sumL += L
    sumA += A
    sumB += B
    count++
  }
  const meanL = sumL / count
  const meanA = sumA / count
  const meanB = sumB / count
  const [targetL, targetA, targetB] = rgbToLab(...hexToRgb(mainHex))
  const goalL = Math.min(targetL, 82) // los colores muy claros se bajan un poco para que se vea el volumen

  // Luz mínima y máxima de cada ojo (para saber qué es pupila y qué iris).
  const eyeRange = eyeList.map(() => [255, 0])
  for (let k = 0; k < w * h; k++) {
    if (eyes[k] < 0) continue
    const l = luma(px[k * 4], px[k * 4 + 1], px[k * 4 + 2])
    const range = eyeRange[eyes[k]]
    range[0] = Math.min(range[0], l)
    range[1] = Math.max(range[1], l)
  }
  const eyeColor = hexToRgb(eyeHex)
  const eyeDark = mix(eyeColor, [18, 12, 22], 0.7)

  for (let k = 0; k < w * h; k++) {
    const i = k * 4
    if (px[i + 3] === 0) continue
    let rgb
    if (eyes[k] >= 0) {
      // Pupila (lo más oscuro) casi negra; el resto, del color de ojos, más claro cuanto más luz tenía.
      const [lo, hi] = eyeRange[eyes[k]]
      const t = hi > lo ? (luma(px[i], px[i + 1], px[i + 2]) - lo) / (hi - lo) : 1
      rgb = t < 0.3 ? eyeDark : mix(eyeColor, [255, 255, 255], (t - 0.3) * 0.35)
    } else {
      const L = lab[k * 3]
      const diff = L - meanL
      // Más contraste en las sombras que en los brillos; la sombra se enfría y la luz se calienta.
      const newL = Math.max(2, Math.min(99, goalL + diff * (diff < 0 ? 1.15 : 1.0)))
      const shade = Math.max(-1, Math.min(1, -diff / 40))
      const chroma = 1 + shade * 0.25
      const newA = (targetA + (lab[k * 3 + 1] - meanA) * 0.8) * chroma
      const newB = (targetB + (lab[k * 3 + 2] - meanB) * 0.8) * chroma - shade * 5
      rgb = labToRgb(newL, newA, newB)
    }
    px[i] = rgb[0]
    px[i + 1] = rgb[1]
    px[i + 2] = rgb[2]
  }
  ctx.putImageData(data, 0, 0)
  return canvas
}

const cache = new Map()

// Imagen teñida (guardada para no repetir el trabajo).
function tinted(size, id, main, eyes) {
  const key = `${size}|${id}|${main}|${eyes}`
  if (!cache.has(key)) cache.set(key, tintBody(images[size][id], size === 'big' ? EYES[id] : [], main, eyes))
  return cache.get(key)
}

const bodyOf = (creature) => (creature.parts?.body in EYES ? creature.parts.body : 'biped')

// Dibujo de la criatura a su tamaño real, ya teñido, dónde tiene los ojos (vacío en los animales)
// y hacia dónde mira.
// Lo usa la aldea para hacer sus versiones pequeñas.
export function creatureArt(creature) {
  const animal = images.animal[creature.id]
  if (animal) return { image: animal, eyes: [], kind: creature.id, facesRight: false }
  const body = bodyOf(creature)
  if (!images.big[body]) return null
  return {
    image: tinted('big', body, creature.colors?.main ?? DEFAULT_COLOR, creature.colors?.eyes ?? DEFAULT_EYE_COLOR),
    eyes: EYES[body],
    kind: body,
    facesRight: FACES_RIGHT.has(body),
  }
}

// Tu especie en grande lleva un tercio de los píxeles del dibujo original y 8 tonos planos, para
// que no tenga más definición que el resto del juego (opción elegida por Cris).
const BLOCK = 3
const LOOK = { tones: 8, contrast: 1.1, saturation: 1.05, minShare: 0.02 }

function simplified(body, main, eyeHex) {
  const key = `simple|${body}|${main}|${eyeHex}`
  if (cache.has(key)) return cache.get(key)
  const image = tinted('big', body, main, eyeHex)
  const { width, height, cells, cover } = shrink(image, Math.round(image.height / BLOCK), 70)
  const flat = flatten(cells, LOOK)
  const isEdge = (n) => [1, -1, width, -width].some((d) => !cells[n + d])

  // Los ojos se pintan aparte, porque al reducir se emborronan: pupila oscura, brillo arriba a la
  // izquierda y el color elegido abajo.
  const color = hexToRgb(eyeHex)
  const dark = mix(color, [18, 12, 22], 0.7)
  const iris = mix(color, [255, 255, 255], 0.12)
  for (const [cx, cy, rx, ry] of EYES[body]) {
    const w = Math.max(2, Math.round((rx * 1.9) / BLOCK))
    const h = Math.max(3, Math.round((ry * 2) / BLOCK))
    const x0 = Math.round(cx / BLOCK - w / 2)
    const y0 = Math.round(cy / BLOCK - h / 2)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const n = (y0 + y) * width + x0 + x
        if (!flat[n] || isEdge(n)) continue
        flat[n] = x === 0 && y === 0 ? [255, 250, 235] : y === h - 1 ? iris : dark
      }
    }
  }

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  const data = ctx.createImageData(width, height)
  // El borde queda algo transparente donde el dibujo solo ocupa parte del píxel.
  flat.forEach((c, n) => c && data.data.set([c[0], c[1], c[2], cover[n] > 200 ? 255 : 170], n * 4))
  ctx.putImageData(data, 0, 0)
  cache.set(key, canvas)
  return canvas
}

// Dibuja la criatura grande en un canvas cuadrado (110 x 110 píxeles de dibujo, ampliado 4 veces),
// centrada y apoyada abajo. creature.parts.body elige el cuerpo; creature.colors.main y
// creature.colors.eyes, los colores. Los animales (con creature.role) usan su dibujo sin teñir.
export function drawPixelCreatureBig(creature) {
  const animal = images.animal[creature.id]
  const body = bodyOf(creature)
  const source = animal ?? (images.big[body] && simplified(body, creature.colors?.main ?? DEFAULT_COLOR, creature.colors?.eyes ?? DEFAULT_EYE_COLOR))
  const scale = animal ? 1 : BLOCK
  const w = (source?.width ?? 0) * scale
  const h = (source?.height ?? 0) * scale
  const frame = Math.max(FRAME, w, h)
  const canvas = document.createElement('canvas')
  canvas.width = frame * STORE
  canvas.height = frame * STORE
  if (!source) return canvas
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(source, Math.floor((frame - w) / 2) * STORE, (frame - 1 - h) * STORE, w * STORE, h * STORE)
  return canvas
}

// Miniatura para el mapa y la aldea: 1 píxel del dibujo = 1 píxel del mapa, con una sombra
// suave debajo. Devuelve el canvas (ampliado 4 veces), su tamaño en el mapa (w, h) y dónde
// quedan los pies (anchorY, de 0 a 1).
export function drawCreatureMini(creature) {
  const animal = images.mini[creature.id] && ANIMALS.includes(creature.id)
  const source = animal ? images.mini[creature.id] : images.mini[bodyOf(creature)] && tinted('mini', bodyOf(creature), creature.colors?.main ?? DEFAULT_COLOR, DEFAULT_EYE_COLOR)
  const w = source?.width ?? 16
  const h = (source?.height ?? 16) + 2 // dos filas más para la sombra
  const canvas = document.createElement('canvas')
  canvas.width = w * STORE
  canvas.height = h * STORE
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'rgba(10, 15, 5, 0.3)'
  ctx.beginPath()
  ctx.ellipse((w / 2) * STORE, (h - 2.6) * STORE, w * 0.34 * STORE, 1.4 * STORE, 0, 0, Math.PI * 2)
  ctx.fill()
  if (source) {
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(source, 0, 0, source.width * STORE, source.height * STORE)
  }
  return { canvas, w, h, anchorY: (h - 2.5) / h }
}
