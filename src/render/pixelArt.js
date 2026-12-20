// Pixel art hecho a mano para lo que está vivo o se puede tocar (criaturas, casas, pozo, altar, templo, hoguera).
// El suelo y el planeta siguen pintados; para que todo parezca una sola cosa:
// - cada píxel del dibujo mide 1 píxel en el mapa (la misma escala para todo),
// - los colores salen de la misma gama tierra que el suelo, con la luz desde la izquierda,
// - el contorno es marrón oscuro, nunca negro,
// - y debajo llevan la misma sombra suave que el resto del mapa.
// Los dibujos se guardan a 4 píxeles de pantalla por píxel de dibujo y se muestran sin suavizar,
// así siguen nítidos aunque acerques el zoom.

export const ART_SCALE = 1 // píxeles del mapa por píxel de dibujo
const STORE = 4 // píxeles del canvas por píxel de dibujo

// ---------- Herramientas ----------

// Lienzo a resolución de dibujo (w x h). Al terminar, `finish` lo amplía sin suavizar.
function artCanvas(w, h) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  const px = (x, y, color) => {
    if (!color) return
    ctx.fillStyle = color
    ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
  }
  return { canvas, ctx, px }
}

// Sombra suave (como la de las cosas pintadas) y el dibujo ampliado encima.
function finish(art, shadow = null) {
  const out = document.createElement('canvas')
  out.width = art.canvas.width * STORE
  out.height = art.canvas.height * STORE
  const ctx = out.getContext('2d')
  if (shadow) {
    ctx.fillStyle = 'rgba(10, 15, 5, 0.3)'
    ctx.beginPath()
    ctx.ellipse(shadow.x * STORE, shadow.y * STORE, shadow.rx * STORE, shadow.ry * STORE, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(art.canvas, 0, 0, out.width, out.height)
  return out
}

// Triángulo relleno píxel a píxel. color puede ser una función (x, y) => color.
function tri(px, a, b, c, color) {
  const minX = Math.floor(Math.min(a[0], b[0], c[0]))
  const maxX = Math.ceil(Math.max(a[0], b[0], c[0]))
  const minY = Math.floor(Math.min(a[1], b[1], c[1]))
  const maxY = Math.ceil(Math.max(a[1], b[1], c[1]))
  const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const p = [x + 0.5, y + 0.5]
      const s1 = side(a, b, p)
      const s2 = side(b, c, p)
      const s3 = side(c, a, p)
      if ((s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0)) px(x, y, typeof color === 'function' ? color(x, y) : color)
    }
  }
}
const quad = (px, a, b, c, d, color) => {
  tri(px, a, b, c, color)
  tri(px, a, c, d, color)
}

// Dibujo a partir de filas de letras: cada letra es un color de la paleta; '.' es transparente.
function stamp(px, rows, palette, x = 0, y = 0) {
  rows.forEach((row, r) => [...row].forEach((ch, k) => px(x + k, y + r, palette[ch])))
}

// Pequeño azar con semilla, para que cada casa tenga siempre las mismas manchas.
function seeded(seed) {
  let v = seed >>> 0 || 1
  return () => {
    v = (Math.imul(v, 1664525) + 1013904223) >>> 0
    return v / 4294967296
  }
}

// Rampa de 4 tonos a partir de un color: claro, medio, sombra y contorno.
export function ramp(hex) {
  const n = parseInt(hex.slice(1), 16)
  const rgb = [n >> 16, (n >> 8) & 255, n & 255]
  const mix = (f, target) => '#' + rgb.map((v, k) => Math.round(v + (target[k] - v) * f).toString(16).padStart(2, '0')).join('')
  return { l: mix(0.35, [255, 248, 228]), m: hex, d: mix(0.32, [52, 36, 48]), o: mix(0.72, [44, 30, 26]) }
}

// Línea de un píxel entre dos puntos.
function edge(px, a, b, color) {
  const n = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])))
  for (let k = 0; k <= n; k++) px(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, color)
}


// ---------- Casas y objetos ----------
// Todo a 1 píxel de dibujo por píxel del mapa, como las criaturas.
// Coordenadas isométricas en píxeles: u va abajo a la derecha, v abajo a la izquierda y h hacia arriba;
// una casilla del suelo mide 16 en u y 16 en v (32 x 16 píxeles en pantalla).

// Contorno automático: cada píxel vacío que toca el dibujo se pinta con el color vecino muy oscurecido
// (marrón, nunca negro), como el borde de las criaturas.
function outline(art) {
  const { canvas, ctx } = art
  const { width: w, height: h } = canvas
  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data
  const src = new Uint8ClampedArray(d)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4
      if (src[k + 3] > 0) continue
      let n = -1
      for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0], [0, -1]]) {
        const xx = x + dx
        const yy = y + dy
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
        const kk = (yy * w + xx) * 4
        if (src[kk + 3] > 200) {
          n = kk
          break
        }
      }
      if (n < 0) continue
      d[k] = Math.round(src[n] * 0.32 + 59 * 0.4)
      d[k + 1] = Math.round(src[n + 1] * 0.32 + 42 * 0.4)
      d[k + 2] = Math.round(src[n + 2] * 0.32 + 32 * 0.4)
      d[k + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
}

// Ayudas para dibujar en isométrico.
function iso(art, cx, cy) {
  const { px } = art
  const P = (u, v, h = 0) => [cx + u - v, cy + (u + v) / 2 - h]
  // Pared que mira abajo a la izquierda (con luz): v fija, u de u0 a u1, h de h0 a h1.
  // color(u, h) devuelve el color de cada píxel; así se pintan tablas, piedras y vigas.
  const wallL = (v, u0, u1, h0, h1, color) => {
    for (let u = Math.ceil(u0); u <= Math.floor(u1); u++) {
      const [x, y] = P(u, v, 0)
      for (let h = Math.ceil(h0); h <= Math.floor(h1); h++) px(x, Math.round(y - h), color(u, h))
    }
  }
  // Pared que mira abajo a la derecha (en sombra): u fija, v de v0 a v1.
  const wallR = (u, v0, v1, h0, h1, color) => {
    for (let v = Math.ceil(v0); v <= Math.floor(v1); v++) {
      const [x, y] = P(u, v, 0)
      for (let h = Math.ceil(h0); h <= Math.floor(h1); h++) px(x, Math.round(y - h), color(v, h))
    }
  }
  return { P, wallL, wallR }
}

// Paletas de casa: pared (luz, media, sombra, sombra honda), tejado (luz, media, sombra, honda) y madera.
const HOUSE_PALETTES = [
  { wall: ['#e2c9a0', '#cdb084', '#a08562', '#7d6549'], roof: ['#e3c172', '#c9a256', '#9c7a3c', '#6f5428'], wood: ['#9a6b43', '#74502f', '#52371f'] },
  { wall: ['#d6c2a6', '#bba486', '#8f7a60', '#6d5c47'], roof: ['#c99a5e', '#a87b45', '#7f5a30', '#5a3f20'], wood: ['#8a5e3a', '#664427', '#472e18'] },
  { wall: ['#e9dcc4', '#d2c2a4', '#a6957a', '#7f705a'], roof: ['#c2765a', '#a35c43', '#7c4231', '#5a2e22'], wood: ['#7d5536', '#5c3c24', '#402816'] }, // tejas de barro
]
export const HOUSE_LOOKS = 9 // 3 formas x 3 paletas

// Cada dibujo dice dónde cae el centro de lo que ocupa en el suelo (anchor).
export const PIXEL_HUT = { w: 76, h: 76, anchorX: 38, anchorY: 56 } // 2 x 2 casillas

const STONE = ['#c9c2b3', '#a9a191', '#857d6e', '#625b50']

// Casas en pixel art. Tres formas (choza redonda de paja, casa cuadrada con entramado de madera
// y casa alargada de tablas sobre piedra con tejas) y tres paletas.
// La puerta queda en la pared de la izquierda, en su mitad derecha: justo delante está la casilla libre.
export function drawPixelHut(look) {
  const art = artCanvas(PIXEL_HUT.w, PIXEL_HUT.h)
  const { px } = art
  const random = seeded(look * 97 + 13)
  const noise = (a, b) => ((Math.sin(a * 12.9898 + b * 78.233 + look) * 43758.5453) % 1 + 1) % 1
  const shape = look % 3
  const { wall, roof, wood } = HOUSE_PALETTES[Math.floor(look / 3) % HOUSE_PALETTES.length]
  const cx = PIXEL_HUT.anchorX
  const cy = PIXEL_HUT.anchorY
  const { P, wallL, wallR } = iso(art, cx, cy)

  if (shape === 0) {
    // ---- Choza redonda: zócalo de piedras, pared de barro, tejado cónico de paja por capas ----
    const rx = 21
    const ry = 10.5
    const wallH = 20
    for (let x = -rx; x <= rx; x++) {
      const t = x / rx
      const bottom = cy + ry * Math.sqrt(Math.max(0, 1 - t * t))
      const light = t < -0.45 ? 0 : t < 0.15 ? 1 : t < 0.7 ? 2 : 3
      for (let k = 0; k <= wallH; k++) {
        const y = Math.round(bottom - k)
        let col = wall[light]
        if (k <= 2) col = STONE[Math.min(3, light + ((x + k * 3) % 5 === 0 ? 1 : 0))] // piedras del zócalo
        else if (noise(x, k) < 0.12) col = wall[Math.min(3, light + 1)] // grietas del barro
        else if (noise(k, x) < 0.06) col = wall[Math.max(0, light - 1)]
        px(cx + x, y, col)
      }
    }
    // Puerta de tablas con marco, en la mitad derecha de la pared de delante.
    const doorX = cx + 4
    for (let k = 0; k < 11; k++) {
      for (let x = -3; x <= 3; x++) {
        const bottom = cy + ry * Math.sqrt(Math.max(0, 1 - ((doorX - cx + x) / rx) ** 2))
        const y = Math.round(bottom - 1 - k)
        if (k === 10 && Math.abs(x) === 3) continue
        const frame = Math.abs(x) === 3 || k === 9 || k === 10
        px(doorX + x, y, frame ? wood[0] : x === 0 ? wood[2] : (x + 10) % 2 === 0 ? wood[1] : '#5c3e24')
      }
    }
    // Ventanita redonda a la izquierda con postigo.
    const wx = cx - 11
    const wb = cy + ry * Math.sqrt(1 - ((wx - cx) / rx) ** 2)
    stamp(px, ['.fff.', 'fdddf', 'fdgdf', 'fdddf', '.fff.'], { f: wood[1], d: '#2c1f17', g: '#e8b060' }, wx - 2, Math.round(wb - 11))
    // Tejado: cono de paja en tres capas que asoman, con el alero hacia fuera.
    const roofRx = 26
    const roofBase = cy - wallH + 2
    const apexY = roofBase - 24
    for (let x = -roofRx; x <= roofRx; x++) {
      const t = Math.abs(x) / roofRx
      const top = apexY + Math.pow(t, 1.15) * (roofBase - apexY) * 0.92
      const bottom = roofBase + 12 * Math.sqrt(Math.max(0, 1 - t * t))
      const side = x / roofRx
      const light = side < -0.35 ? 0 : side < 0.2 ? 1 : side < 0.65 ? 2 : 3
      for (let y = Math.round(top); y <= Math.round(bottom); y++) {
        const depth = (y - top) / Math.max(1, bottom - top)
        // Las capas: cada ~8 píxeles el borde de una capa hace sombra debajo.
        const layer = (y - apexY + Math.round(Math.abs(x) * 0.15)) % 8
        let shade = light
        if (layer === 0) shade = Math.min(3, light + 1)
        else if (layer === 1 && light > 0) shade = light - 1
        if (noise(x, y) < 0.14) shade = Math.min(3, shade + 1) // briznas sueltas
        if (depth > 0.92) shade = Math.min(3, shade + 1)
        px(cx + x, y, roof[shade])
      }
      // Flecos del alero, irregulares.
      if (random() < 0.6) px(cx + x, Math.round(bottom) + 1, roof[Math.min(3, light + 1)])
    }
    // Remate: un palo atado en la punta.
    for (let k = 1; k <= 5; k++) px(cx, apexY - k + 1, k > 3 ? wood[0] : wood[1])
    px(cx - 1, apexY + 1, roof[2])
    px(cx + 1, apexY + 1, roof[3])
  } else if (shape === 1) {
    // ---- Casa cuadrada: zócalo de piedra, paredes encaladas con entramado de madera y tejado de cuatro aguas ----
    const W = 12
    const wallH = 16
    const plinth = 3
    const stone = (light) => (a, h) => (h <= plinth ? STONE[Math.min(3, light + ((a + h * 3) % 6 === 0 ? 1 : 0))] : null)
    const timber = (a, edge0, edge1) => a <= edge0 || a >= edge1 || Math.abs(a - (edge0 + edge1) / 2) < 1
    wallL(W, -W, W, 0, wallH, (u, h) => {
      if (h <= plinth) return stone(0)(u, h)
      if (timber(u, -W + 1, W - 1) || h === wallH || h === plinth + 1 || h === 10) return h === wallH ? wood[1] : wood[0]
      return noise(u, h) < 0.08 ? wall[1] : wall[0]
    })
    wallR(W, -W, W, 0, wallH, (v, h) => {
      if (h <= plinth) return stone(2)(v, h)
      if (timber(v, -W + 1, W - 1) || h === wallH || h === plinth + 1 || h === 10) return wood[2]
      return noise(v, h) < 0.08 ? wall[3] : wall[2]
    })
    // Diagonales del entramado en la pared de luz.
    for (let k = 0; k < 6; k++) {
      px(...P(-W + 2 + k, W, 10 + k), wood[0])
      px(...P(-W + 2 + k, W, 9 - k), wood[0])
    }
    // Puerta (mitad derecha de la pared de delante) con escalón de piedra.
    wallL(W, 2, 8, plinth + 1, plinth + 11, (u, h) => (u === 2 || u === 8 || h === plinth + 11 ? wood[1] : u === 5 ? wood[2] : '#5c3e24'))
    px(...P(7, W, plinth + 6), '#d9a441')
    wallL(W + 1, 1, 9, 0, 1, () => STONE[0])
    // Ventana con postigos en la pared de sombra y luz dentro.
    wallR(W, -6, 0, 8, 13, (v, h) => (v === -6 || v === 0 || h === 8 || h === 13 ? wood[2] : v === -3 ? wood[2] : h > 10 ? '#f0c070' : '#c98d3a'))
    // Tejado de cuatro aguas: alero que sobresale, paja en hileras y cumbrera corta.
    const o = 4
    const eL = P(-W - o, W + o, wallH)
    const eF = P(W + o, W + o, wallH)
    const eR = P(W + o, -W - o, wallH)
    const top0 = P(-3, 3, wallH + 17)
    const top1 = P(3, -3, wallH + 17)
    const thatch = (base) => (x, y) => {
      const row = (y + Math.round(noise(x, 0) * 2)) % 5
      let s = base
      if (row === 0) s = Math.min(3, base + 1)
      if (noise(x, y) < 0.1) s = Math.min(3, s + 1)
      return roof[s]
    }
    quad(px, eL, eF, top1, top0, thatch(0))
    tri(px, eF, eR, top1, thatch(2))
    edge(px, eL, eF, roof[3])
    edge(px, eF, eR, roof[3])
    edge(px, eF, top1, roof[1])
    edge(px, top0, top1, roof[0])
  } else {
    // ---- Casa alargada: base de piedra, tablas de madera, tejado de tejas a dos aguas y chimenea ----
    const A = 13
    const B = 9
    const wallH = 14
    const ridgeH = wallH + 13
    const plinth = 4
    wallL(B, -A, A, 0, wallH, (u, h) => {
      if (h <= plinth) return STONE[(u + h * 2) % 7 === 0 ? 2 : h === plinth ? 0 : 1]
      if (u === -A || u === A) return wood[2]
      return h % 3 === 0 ? wood[1] : noise(u, h) < 0.1 ? wood[1] : wood[0] // tablas horizontales
    })
    wallR(A, -B, B, 0, wallH, (v, h) => {
      if (h <= plinth) return STONE[(v + h * 2) % 7 === 0 ? 3 : 2]
      if (v === -B || v === B) return wood[2]
      return h % 3 === 0 ? wood[2] : '#5e4128'
    })
    // Hastial (triángulo de la pared de la derecha) con tablas verticales.
    for (let v = -B; v <= B; v++) {
      const top = wallH + (B - Math.abs(v)) * (ridgeH - wallH) / B
      for (let h = wallH + 1; h <= top; h++) {
        const [x, y] = P(A, v, 0)
        px(x, Math.round(y - h), v % 3 === 0 ? wood[2] : '#5e4128')
      }
    }
    // Puerta y ventana en la pared de delante.
    wallL(B, 3, 9, plinth + 1, plinth + 10, (u, h) => (u === 3 || u === 9 || h === plinth + 10 ? wood[2] : u === 6 ? '#3e2a19' : '#4e3520'))
    px(...P(8, B, plinth + 5), '#d9a441')
    wallL(B, -8, -3, 8, 12, (u, h) => (u === -8 || u === -3 || h === 8 || h === 12 ? wood[2] : h > 10 ? '#f0c070' : '#c98d3a'))
    wallL(B + 1, 2, 10, 0, 1, () => STONE[0])
    // Leña apilada junto a la pared de sombra.
    for (let v = -6; v <= -1; v++) for (let h = 0; h <= 4; h++) {
      const [x, y] = P(A + 2, v, 0)
      px(x, Math.round(y - h), (v + h) % 2 === 0 ? '#b07a48' : '#7a5232')
    }
    // Faldón de delante con tejas (hileras con sombra debajo de cada una) y el de atrás asomando.
    const o = 2
    const ridge0 = P(-A - o, 0, ridgeH)
    const ridge1 = P(A + o, 0, ridgeH)
    quad(px, ridge0, ridge1, P(A + o, -B - o, wallH - 1), P(-A - o, -B - o, wallH - 1), roof[3])
    const fL = P(-A - o, B + o, wallH - 1)
    const fR = P(A + o, B + o, wallH - 1)
    quad(px, fL, fR, ridge1, ridge0, (x, y) => {
      const row = (y - ridge0[1] + Math.floor((x - fL[0]) / 2)) % 4
      const tile = (x + Math.floor((y - ridge0[1]) / 4) * 2) % 4
      if (row === 3) return roof[2]
      if (tile === 0) return roof[1]
      return noise(x, y) < 0.08 ? roof[1] : roof[0]
    })
    edge(px, fL, fR, roof[3])
    edge(px, ridge0, ridge1, roof[1])
    edge(px, fR, ridge1, roof[2])
    // Chimenea de piedra con humo.
    const [chx, chy] = P(-5, -3, ridgeH - 2)
    for (let h = 0; h < 9; h++) {
      for (let k = 0; k < 4; k++) px(chx + k, chy - h, STONE[k < 2 ? ((h + k) % 3 === 0 ? 1 : 0) : 2])
    }
    for (let k = -1; k < 5; k++) px(chx + k, chy - 9, STONE[3])
  }
  outline(art)
  return finish(art, { x: cx + 2, y: cy + 2, rx: 30, ry: 13 })
}

export const PIXEL_WELL = { w: 40, h: 46, anchorX: 20, anchorY: 34 } // 1 casilla

export function drawPixelWell() {
  const art = artCanvas(PIXEL_WELL.w, PIXEL_WELL.h)
  const { px } = art
  const cx = PIXEL_WELL.anchorX
  const cy = PIXEL_WELL.anchorY
  const rx = 10
  const ry = 5
  const wallH = 8
  // Brocal de piedras: cilindro con juntas.
  for (let x = -rx; x <= rx; x++) {
    const t = x / rx
    const bottom = cy + ry * Math.sqrt(Math.max(0, 1 - t * t))
    const light = t < -0.4 ? 0 : t < 0.3 ? 1 : t < 0.75 ? 2 : 3
    for (let k = 0; k <= wallH; k++) {
      const joint = k % 3 === 0 || (x + (Math.floor(k / 3) % 2) * 3) % 6 === 0
      px(cx + x, Math.round(bottom - k), joint ? STONE[Math.min(3, light + 1)] : STONE[light])
    }
  }
  // Boca: borde claro y agua oscura con un brillo.
  const top = cy - wallH
  for (let x = -rx; x <= rx; x++) {
    const t = x / rx
    const s = Math.sqrt(Math.max(0, 1 - t * t))
    for (let y = Math.round(top - ry * s); y <= Math.round(top + ry * s); y++) {
      const inner = Math.abs(x) <= rx - 2 && Math.abs(y - top) <= (ry - 1.5) * Math.sqrt(Math.max(0, 1 - (x / (rx - 2)) ** 2))
      px(cx + x, y, inner ? (y < top - 1 ? '#1f3b52' : '#2f5d8a') : STONE[0])
    }
  }
  px(cx - 3, top + 1, '#8fc3e8')
  px(cx - 2, top + 1, '#8fc3e8')
  // Postes, travesaño con manivela, cuerda y cubo.
  for (let h = 0; h < 18; h++) {
    px(cx - rx + 1, top - h, '#8a5e3a')
    px(cx - rx + 2, top - h, '#664427')
    px(cx + rx - 2, top - h, '#664427')
    px(cx + rx - 1, top - h, '#472e18')
  }
  for (let x = -rx + 1; x <= rx + 1; x++) px(cx + x, top - 16, x === rx + 1 ? '#9a8a70' : '#74502f')
  px(cx + rx + 1, top - 15, '#9a8a70')
  px(cx + rx + 1, top - 14, '#9a8a70')
  for (let h = 15; h > 5; h--) px(cx, top - h, '#c8b48a')
  stamp(px, ['ooooo', 'obbbo', 'obbbo', '.ooo.'], { o: '#6b4a2a', b: '#8a6238' }, cx - 2, top - 6)
  // Tejadillo de tablas.
  for (let k = 0; k < 4; k++) {
    for (let x = -rx - 2 + k; x <= rx + 2 - k; x++) px(cx + x, top - 17 - k, k === 0 ? '#6b4a2a' : x < 0 ? '#a8794b' : '#8a6238')
  }
  outline(art)
  return finish(art, { x: cx + 1, y: cy + 1, rx: 13, ry: 5 })
}

export const PIXEL_SHRINE = { w: 36, h: 46, anchorX: 18, anchorY: 34 } // 1 casilla

export function drawPixelShrine() {
  const art = artCanvas(PIXEL_SHRINE.w, PIXEL_SHRINE.h)
  const { px } = art
  const cx = PIXEL_SHRINE.anchorX
  const cy = PIXEL_SHRINE.anchorY
  const { P, wallL, wallR } = iso(art, cx, cy)
  const L = ['#e6dfcf', '#d0c8b6', '#a99f8b', '#857c6a']
  // Peana de dos escalones.
  const step = (W, h0, h1) => {
    wallL(W, -W, W, h0, h1, (u, h) => (h === h1 ? L[0] : (u + h) % 5 === 0 ? L[2] : L[1]))
    wallR(W, -W, W, h0, h1, (v, h) => (h === h1 ? L[1] : (v + h) % 5 === 0 ? L[3] : L[2]))
    quad(px, P(-W, W, h1), P(W, W, h1), P(W, -W, h1), P(-W, -W, h1), L[0])
  }
  step(10, 0, 3)
  step(7, 4, 6)
  // Piedra alta con una gema que brilla.
  const W = 3
  wallL(W, -W, W, 7, 24, (u, h) => (u === -W ? L[0] : h > 22 ? L[0] : L[1]))
  wallR(W, -W, W, 7, 24, (v) => (v === W ? L[3] : L[2]))
  quad(px, P(-W, W, 25), P(W, W, 25), P(W, -W, 25), P(-W, -W, 25), L[0])
  const [gx, gy] = P(0, W, 17)
  stamp(px, ['.y.', 'ywy', 'yyy', '.d.'], { y: '#ffd27a', w: '#fff6d8', d: '#c98d24' }, gx - 2, gy - 2)
  // Velas a los lados con su llama.
  for (const [u, v] of [[-8, 8], [8, 8], [8, -6]]) {
    const [x, y] = P(u, v, 4)
    px(x, y, '#efe6d2')
    px(x, y - 1, '#efe6d2')
    px(x, y - 2, '#ffc46b')
    px(x, y - 3, '#fff1c8')
  }
  outline(art)
  return finish(art, { x: cx + 1, y: cy + 1, rx: 13, ry: 5 })
}

export const PIXEL_TEMPLE = { w: 112, h: 110, anchorX: 56, anchorY: 76 } // 3 x 3 casillas

export function drawPixelTemple() {
  const art = artCanvas(PIXEL_TEMPLE.w, PIXEL_TEMPLE.h)
  const { px } = art
  const cx = PIXEL_TEMPLE.anchorX
  const cy = PIXEL_TEMPLE.anchorY
  const { P, wallL, wallR } = iso(art, cx, cy)
  const L = ['#efe8d8', '#d6cdb9', '#ada38f', '#857c6a']
  // Basamento de tres escalones.
  const block = (W, D, h0, h1) => {
    wallL(D, -W, W, h0, h1, (u, h) => (h === h1 ? L[0] : (u * 3 + h * 7) % 11 === 0 ? L[2] : L[1]))
    wallR(W, -D, D, h0, h1, (v, h) => (h === h1 ? L[1] : (v * 3 + h * 7) % 11 === 0 ? L[3] : L[2]))
    quad(px, P(-W, D, h1), P(W, D, h1), P(W, -D, h1), P(-W, -D, h1), L[0])
  }
  block(23, 23, 0, 3)
  block(21, 21, 4, 6)
  block(19, 19, 7, 9)
  // Sala del fondo con su puerta iluminada.
  const S = 12
  const hall = 30
  wallL(S, -S, S, 10, hall, (u, h) => (Math.abs(u) <= 3 && h < 24 ? (h > 18 ? '#ffe9b0' : '#ffd27a') : (h % 6 === 0 ? L[2] : L[1])))
  wallR(S, -S, S, 10, hall, (v, h) => (h % 6 === 0 ? L[3] : L[2]))
  // Columnas: las de atrás primero, cada una con basa, fuste estriado y capitel.
  const C = 17
  const cols = []
  for (let k = -C; k <= C; k += 8.5) {
    cols.push([k, C])
    cols.push([C, k])
  }
  cols.sort((a, b) => a[0] + a[1] - (b[0] + b[1]))
  for (const [u, v] of cols) {
    const [x, y] = P(u, v, 10)
    for (let h = 0; h < 22; h++) {
      const cap = h >= 20 || h === 0
      px(x - 2, y - h, cap ? L[1] : L[0])
      px(x - 1, y - h, cap ? L[1] : L[1])
      px(x, y - h, cap ? L[2] : h % 2 ? L[2] : L[1])
      px(x + 1, y - h, cap ? L[2] : L[3])
      if (cap) {
        px(x - 3, y - h, L[1])
        px(x + 2, y - h, L[3])
      }
    }
  }
  // Arquitrabe y tejado a dos aguas de tejas rojas con frontón.
  const E = 21
  const eave = 33
  const ridge = 48
  wallL(E, -E, E, 32, eave, () => L[1])
  wallR(E, -E, E, 32, eave, () => L[2])
  quad(px, P(-E - 1, 0, ridge), P(E + 1, 0, ridge), P(E + 1, -E - 2, eave), P(-E - 1, -E - 2, eave), '#6e3f2e')
  const fL = P(-E - 1, E + 2, eave)
  quad(px, fL, P(E + 1, E + 2, eave), P(E + 1, 0, ridge), P(-E - 1, 0, ridge), (x, y) => {
    const row = (y - fL[1] + Math.floor((x - fL[0]) / 2) + 400) % 4
    return row === 0 ? '#8a4c37' : (x + Math.floor(y / 4) * 2) % 5 === 0 ? '#a65d44' : '#bf6f52'
  })
  // Frontón (triángulo de la derecha) con un sol dorado.
  for (let v = -E - 2; v <= E + 2; v++) {
    const top = eave + ((E + 2 - Math.abs(v)) * (ridge - eave)) / (E + 2)
    const [x, y] = P(E + 1, v, 0)
    for (let h = eave + 1; h <= top; h++) px(x, Math.round(y - h), h >= top - 1 ? L[1] : L[2])
  }
  const [sx, sy] = P(E + 1, 0, eave + 6)
  stamp(px, ['.y.y.', 'yywyy', '.yyy.', 'y.y.y'], { y: '#e8c36a', w: '#fff1c8' }, sx - 2, sy - 2)
  edge(px, P(-E - 1, 0, ridge), P(E + 1, 0, ridge), '#d98c6c')
  const [rx, ry] = P(E + 1, 0, ridge)
  px(rx, ry - 1, '#e8c36a')
  px(rx, ry - 2, '#fff1c8')
  outline(art)
  return finish(art, { x: cx + 3, y: cy + 3, rx: 44, ry: 18 })
}

// Hoguera: piedras en corro, troncos cruzados y llama.
export function drawPixelCampfire() {
  const art = artCanvas(24, 22)
  stamp(
    art.px,
    [
      '..........y.............',
      '.........yy.............',
      '........ywy..y..........',
      '.......yowoy.yy.........',
      '......yoowwoyoy.........',
      '......orowwooro.........',
      '.....oorowworro.........',
      '.....rorroorrro.........',
      '....srrrrrrrrrrs........',
      '...sbbrrrrrrrbbls.......',
      '..ss.dbbbbbbbbd.ss......',
      '..s..ddbbbbbbdd..s......',
      '.ls....dd..dd....sl.....',
      '..ss............ss......',
      '...lss........ssl.......',
      '.....lssssssssl.........',
    ],
    { y: '#ffe27a', w: '#fff6d0', o: '#ffa040', r: '#e0582a', b: '#8a5e3a', d: '#5a3e28', s: '#9a9488', l: '#c4beb2' },
    0,
    3,
  )
  outline(art)
  return finish(art)
}
