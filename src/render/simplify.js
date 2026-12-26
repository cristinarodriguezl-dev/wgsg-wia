// Simplifica un dibujo: menos píxeles y pocos tonos planos. Lo usan la aldea (al tamaño exacto
// que ocupa cada criatura en pantalla) y el editor (a un tercio de su definición).

const luma = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]
const clamp = (v) => Math.max(0, Math.min(255, v))

// Reduce la imagen a "height" píxeles de alto haciendo la media de los que caen en cada uno de los
// nuevos. minAlpha: a partir de qué opacidad media (0-255) queda píxel; cover es esa opacidad.
export function shrink(image, height, minAlpha = 110) {
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(image, 0, 0)
  const { data } = ctx.getImageData(0, 0, image.width, image.height)
  const k = image.height / height
  const width = Math.max(1, Math.round(image.width / k))
  const cells = []
  const cover = []
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sum = [0, 0, 0]
      let alpha = 0
      let count = 0
      for (let b = Math.floor(y * k); b < Math.max((y + 1) * k, Math.floor(y * k) + 1); b++) {
        for (let a = Math.floor(x * k); a < Math.max((x + 1) * k, Math.floor(x * k) + 1); a++) {
          count++
          if (a >= image.width || b >= image.height) continue
          const i = (b * image.width + a) * 4
          alpha += data[i + 3]
          for (let c = 0; c < 3; c++) sum[c] += data[i + c] * data[i + 3]
        }
      }
      cells.push(alpha > count * minAlpha ? sum.map((v) => v / alpha) : null)
      cover.push(alpha / count)
    }
  }
  return { width, height, cells, cover }
}

// Más contraste y color, y luego se agrupan los colores parecidos en unos pocos (k-medias).
export function flatten(cells, { tones, contrast, saturation, light = 0, minShare = 0 }) {
  const solid = cells.filter(Boolean)
  const mean = [0, 1, 2].map((c) => solid.reduce((s, v) => s + v[c], 0) / solid.length)
  const vivid = solid.map((v) => {
    const strong = v.map((x, c) => mean[c] + (x - mean[c]) * contrast + light)
    const l = luma(strong)
    return strong.map((x) => clamp(l + (x - l) * saturation))
  })
  const sorted = [...vivid].sort((a, b) => luma(a) - luma(b))
  let centers = Array.from({ length: tones }, (_, n) => sorted[Math.floor(((n + 0.5) / tones) * sorted.length)])
  const nearest = (v) => {
    let best = 0
    let bestD = Infinity
    centers.forEach((c, n) => {
      const d = (c[0] - v[0]) ** 2 + (c[1] - v[1]) ** 2 + (c[2] - v[2]) ** 2
      if (d < bestD) [best, bestD] = [n, d]
    })
    return best
  }
  for (let round = 0; round < 8; round++) {
    const groups = centers.map(() => [0, 0, 0, 0])
    for (const v of vivid) {
      const g = groups[nearest(v)]
      for (let c = 0; c < 3; c++) g[c] += v[c]
      g[3]++
    }
    centers = groups.map((g, n) => (g[3] ? [g[0] / g[3], g[1] / g[3], g[2] / g[3]] : centers[n]))
  }
  // Un tono con muy pocos píxeles se vería como una mancha suelta: esos píxeles pasan al más parecido.
  const used = centers.map(() => 0)
  for (const v of vivid) used[nearest(v)]++
  centers = centers.filter((_, n) => used[n] >= Math.max(1, minShare * solid.length))
  let k = 0
  return cells.map((cell) => (cell ? centers[nearest(vivid[k++])] : null))
}
