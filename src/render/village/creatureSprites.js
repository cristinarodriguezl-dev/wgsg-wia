// Criaturas de la aldea: el dibujo grande (ya teñido con sus colores) reducido a la altura exacta
// que ocupa en pantalla y con pocos tonos planos. Así 1 píxel del dibujo = 1 píxel de la pantalla
// y no se ven con más resolución que las casas.
import * as THREE from 'three'

const TONES = 6 // colores distintos que quedan en cada criatura
const DARK = [27, 24, 32]
const HIGHLIGHT = [255, 240, 196]
const luma = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]
const clamp = (v) => Math.max(0, Math.min(255, v))

// Reduce la imagen haciendo la media de los píxeles que caen en cada uno de los nuevos.
function shrink(image, height) {
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(image, 0, 0)
  const { data } = ctx.getImageData(0, 0, image.width, image.height)
  const k = image.height / height
  const width = Math.max(1, Math.round(image.width / k))
  const cells = []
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
      cells.push(alpha > count * 110 ? sum.map((v) => v / alpha) : null)
    }
  }
  return { width, height, cells }
}

// Más contraste y color, y luego se agrupan los colores parecidos en unos pocos (k-medias).
function flatten(cells) {
  const solid = cells.filter(Boolean)
  const mean = [0, 1, 2].map((c) => solid.reduce((s, v) => s + v[c], 0) / solid.length)
  const vivid = solid.map((v) => {
    const strong = v.map((x, c) => mean[c] + (x - mean[c]) * 1.35 + 8)
    const l = luma(strong)
    return strong.map((x) => clamp(l + (x - l) * 1.5))
  })
  const sorted = [...vivid].sort((a, b) => luma(a) - luma(b))
  let centers = Array.from({ length: TONES }, (_, n) => sorted[Math.floor(((n + 0.5) / TONES) * sorted.length)])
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
  let k = 0
  return cells.map((cell) => (cell ? centers[nearest(vivid[k++])] : null))
}

function bake(art, height) {
  const { width, cells } = shrink(art.image, height)
  const flat = flatten(cells)
  const k = height / art.image.height
  // Los ojos se pintan aparte: al reducir tanto el dibujo desaparecerían.
  for (const [cx, cy, rx, ry] of art.eyes) {
    const w = Math.max(1, Math.round(rx * 2 * k))
    const h = Math.max(height < 11 ? 1 : 2, Math.round(ry * 2 * k))
    const x0 = Math.round(cx * k - w / 2)
    const y0 = Math.round(cy * k - h / 2)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (flat[(y0 + y) * width + x0 + x]) flat[(y0 + y) * width + x0 + x] = y === 0 && x === 0 && w > 1 ? HIGHLIGHT : DARK
  }
  const bytes = new Uint8Array(width * height * 4)
  flat.forEach((c, n) => {
    if (!c) return
    // Las texturas empiezan por abajo.
    const i = ((height - 1 - Math.floor(n / width)) * width + (n % width)) * 4
    bytes.set([c[0], c[1], c[2], 255], i)
  })
  const texture = new THREE.DataTexture(bytes, width, height)
  texture.needsUpdate = true
  return { texture, width, height }
}

const QUAD = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)

// screen: tamaño de la imagen pequeña en píxeles. dispose() libera los dibujos hechos.
export function createSpriteFactory(screen) {
  const baked = new Map()
  const materials = []
  const sprite = (art, height) => {
    const key = `${art.kind}|${height}`
    if (!baked.has(key)) baked.set(key, bake(art, height))
    return baked.get(key)
  }
  return {
    // Un cartel que siempre mira a cámara y se coloca en píxeles enteros.
    create(art) {
      const uniforms = { map: { value: null }, size: { value: new THREE.Vector2() }, screen: { value: screen }, flip: { value: 1 }, lift: { value: 0 } }
      const material = new THREE.ShaderMaterial({
        uniforms,
        transparent: true,
        blending: THREE.NoBlending,
        side: THREE.DoubleSide,
        vertexShader: `uniform vec2 size, screen; uniform float flip, lift; varying vec2 v;
        void main(){ v=uv; vec4 foot=projectionMatrix*modelViewMatrix*vec4(0.,.02,0.,1.);
          vec2 p=floor((foot.xy/foot.w*.5+.5)*screen+.5)+vec2(position.x*flip*size.x+mod(size.x,2.)*.5,position.y*size.y+lift);
          gl_Position=vec4((p/screen*2.-1.)*foot.w, foot.z-.0004*foot.w, foot.w); }`,
        fragmentShader: 'uniform sampler2D map; varying vec2 v; void main(){ vec4 c=texture2D(map,v); if(c.a<.5) discard; gl_FragColor=vec4(c.rgb,.5); }',
      })
      materials.push(material)
      const mesh = new THREE.Mesh(QUAD, material)
      mesh.frustumCulled = false
      mesh.renderOrder = 5 // después de los resplandores, para que no pierda su color
      let height = 0
      return {
        mesh,
        // pixels: alto que debe tener en pantalla. Solo se cambia de dibujo si varía bastante, para que no parpadee.
        draw(pixels, facing, lift) {
          if (!height || Math.abs(pixels - height) > 0.75) {
            height = Math.max(6, Math.min(art.image.height, Math.round(pixels)))
            const s = sprite(art, height)
            uniforms.map.value = s.texture
            uniforms.size.value.set(s.width, s.height)
          }
          uniforms.flip.value = facing
          uniforms.lift.value = lift
        },
        get size() {
          return uniforms.size.value
        },
      }
    },
    dispose() {
      baked.forEach((s) => s.texture.dispose())
      materials.forEach((m) => m.dispose())
    },
  }
}
