// Dibuja una criatura con acabado "de verdad", con la misma idea que el planeta:
// 1. Se pinta el SVG con colores lisos.
// 2. Se pinta otra versión en blanco y negro y se difumina: eso da la altura de cada pieza
//    (alta en el centro, baja en los bordes), como si fueran de plastilina.
// 3. Con esa altura se calcula la luz píxel a píxel, la sombra en las uniones y una textura de piel.
import { creatureSvgDataUrl } from './creatureSvg.js'
import { fbm } from './planetTexture.js'

const LIGHT = (() => {
  const v = [-0.5, -0.65, 0.58]
  const l = Math.hypot(...v)
  return v.map((c) => c / l)
})()

async function rasterize(url, size) {
  const image = new Image()
  image.src = url
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  ctx.drawImage(image, 0, 0, size, size)
  return ctx.getImageData(0, 0, size, size)
}

// Difuminado rápido (tres pasadas de media horizontal y vertical).
function blur(values, size, radius) {
  const temp = new Float32Array(values.length)
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < size; y++) {
      let sum = 0
      for (let x = -radius; x <= radius; x++) sum += values[y * size + Math.min(size - 1, Math.max(0, x))]
      for (let x = 0; x < size; x++) {
        temp[y * size + x] = sum / (radius * 2 + 1)
        const out = Math.max(0, x - radius)
        const inn = Math.min(size - 1, x + radius + 1)
        sum += values[y * size + inn] - values[y * size + out]
      }
    }
    for (let x = 0; x < size; x++) {
      let sum = 0
      for (let y = -radius; y <= radius; y++) sum += temp[Math.min(size - 1, Math.max(0, y)) * size + x]
      for (let y = 0; y < size; y++) {
        values[y * size + x] = sum / (radius * 2 + 1)
        const out = Math.max(0, y - radius)
        const inn = Math.min(size - 1, y + radius + 1)
        sum += temp[inn * size + x] - temp[out * size + x]
      }
    }
  }
  return values
}

const clamp01 = (v) => Math.max(0, Math.min(1, v))

export async function drawCreature(canvas, creature, size) {
  const [color, heightImage] = await Promise.all([
    rasterize(creatureSvgDataUrl(creature, 'flat'), size),
    rasterize(creatureSvgDataUrl(creature, 'height'), size),
  ])

  // Altura: brillo de la versión en blanco y negro (solo donde hay criatura).
  const height = new Float32Array(size * size)
  for (let i = 0; i < size * size; i++) {
    const a = heightImage.data[i * 4 + 3] / 255
    height[i] = (heightImage.data[i * 4] / 255) * a
  }
  const radius = Math.max(1, Math.round(size / 55))
  blur(height, size, radius)

  const data = color.data
  const strength = size / 9
  const seed = 17
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const i = y * size + x
      if (data[i * 4 + 3] === 0) continue
      const h = height[i]
      // Normal de la superficie a partir de la pendiente de la altura.
      let nx = (height[i - 1] - height[i + 1]) * strength
      let ny = (height[i - size] - height[i + size]) * strength
      let nz = 1
      const len = Math.hypot(nx, ny, nz)
      nx /= len
      ny /= len
      nz /= len
      const diffuse = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2])
      // Brillo: reflejo de la luz hacia quien mira.
      const reflectZ = 2 * diffuse * nz - LIGHT[2]
      const specular = Math.pow(Math.max(0, reflectZ), 24) * 0.2
      // Sombra en las uniones y bordes (donde la altura es baja).
      const occlusion = 0.55 + 0.45 * clamp01(h * 1.5)
      // Textura de piel: pequeñas variaciones de tono.
      const grain = 0.9 + 0.2 * fbm((x / size) * 28, (y / size) * 28, 0.5, seed, 3)
      const shade = (0.38 + 0.78 * diffuse) * occlusion * grain
      for (let k = 0; k < 3; k++) {
        data[i * 4 + k] = Math.min(255, data[i * 4 + k] * shade + 255 * specular)
      }
    }
  }

  canvas.width = size
  canvas.height = size
  canvas.getContext('2d').putImageData(color, 0, 0)
  return canvas
}
