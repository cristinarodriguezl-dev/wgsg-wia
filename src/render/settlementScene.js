// Fondo de la vista de cerca de un asentamiento: cielo, colinas, suelo, plantas y chozas.
// Se pinta una vez en un canvas (con degradados) y PixiJS lo usa como textura;
// solo se vuelve a pintar si el asentamiento cambia de etapa.

export const SCENE_WIDTH = 640
export const SCENE_HEIGHT = 480
export const HORIZON = 175

const lerp = (a, b, t) => a + (b - a) * t
const mixColor = (a, b, t) => `rgb(${Math.round(lerp(a[0], b[0], t))}, ${Math.round(lerp(a[1], b[1], t))}, ${Math.round(lerp(a[2], b[2], t))})`

function seededRandom(seed) {
  let value = seed >>> 0 || 1
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0
    return value / 4294967296
  }
}

// Sitios de las chozas según la etapa (x, y del pie de la choza).
const HUT_SPOTS = [
  [190, 232], [420, 226], [300, 214], [530, 250], [95, 262], [250, 262], [470, 272], [365, 248],
]
const HUTS_BY_STAGE = { camp: 0, village: 4, town: 8 }

export function hutSpots(stage) {
  return HUT_SPOTS.slice(0, HUTS_BY_STAGE[stage] ?? 0)
}

export function drawSettlementScene(canvas, settlement, planet) {
  canvas.width = SCENE_WIDTH
  canvas.height = SCENE_HEIGHT
  const ctx = canvas.getContext('2d')
  const random = seededRandom(settlement.id * 7919 + (planet.seed ?? 1))
  const fertility = settlement.fertility
  const cold = planet.temperature < 5

  // Cielo.
  const sky = ctx.createLinearGradient(0, 0, 0, HORIZON)
  sky.addColorStop(0, '#7e9cbf')
  sky.addColorStop(1, '#d9dccf')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, SCENE_WIDTH, HORIZON + 2)

  // Colinas lejanas (dos capas, la de atrás más azulada).
  const dry = cold ? [150, 150, 136] : [170, 150, 98]
  const lush = [84, 120, 66]
  drawHills(ctx, random, HORIZON - 30, 26, mixColor([140, 158, 170], [120, 140, 150], fertility))
  drawHills(ctx, random, HORIZON - 8, 18, mixColor(dry, lush, fertility * 0.8).replace('rgb', 'rgba').replace(')', ', 0.85)'))

  // Suelo con degradado: más claro al fondo, más oscuro delante.
  const groundFar = mixColor(dry, lush, fertility)
  const groundNear = mixColor(dry.map((c) => c * 0.7), lush.map((c) => c * 0.62), fertility)
  const ground = ctx.createLinearGradient(0, HORIZON, 0, SCENE_HEIGHT)
  ground.addColorStop(0, groundFar)
  ground.addColorStop(1, groundNear)
  ctx.fillStyle = ground
  ctx.fillRect(0, HORIZON, SCENE_WIDTH, SCENE_HEIGHT - HORIZON)

  // Manchas de hierba y tierra para que el suelo no sea liso.
  for (let i = 0; i < 260; i++) {
    const y = HORIZON + Math.pow(random(), 0.8) * (SCENE_HEIGHT - HORIZON)
    const depth = (y - HORIZON) / (SCENE_HEIGHT - HORIZON)
    const x = random() * SCENE_WIDTH
    const r = 6 + depth * 26 * random()
    const light = random() < 0.5
    ctx.fillStyle = light ? 'rgba(255, 250, 220, 0.05)' : 'rgba(20, 30, 10, 0.07)'
    ctx.beginPath()
    ctx.ellipse(x, y, r * 1.8, r * 0.45, 0, 0, Math.PI * 2)
    ctx.fill()
  }

  // Briznas de hierba (más cuanto más fértil).
  const blades = Math.round(150 + fertility * 450)
  for (let i = 0; i < blades; i++) {
    const y = HORIZON + 6 + random() * (SCENE_HEIGHT - HORIZON)
    const depth = (y - HORIZON) / (SCENE_HEIGHT - HORIZON)
    const x = random() * SCENE_WIDTH
    const h = 3 + depth * 9 * (0.5 + random())
    ctx.strokeStyle = mixColor(dry.map((c) => c * 0.8), [70, 112, 52], fertility * (0.6 + random() * 0.4))
    ctx.lineWidth = 0.6 + depth
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.quadraticCurveTo(x + (random() - 0.5) * 3, y - h * 0.6, x + (random() - 0.5) * 6, y - h)
    ctx.stroke()
  }

  // Arbustos y árboles al fondo y a los lados.
  const plants = Math.round(4 + fertility * 10)
  for (let i = 0; i < plants; i++) {
    const side = random() < 0.5
    const x = side ? random() * 120 : SCENE_WIDTH - random() * 120
    const y = HORIZON + 10 + random() * 90
    drawBush(ctx, x, y, 14 + random() * 16, mixColor([120, 120, 70], [52, 92, 48], fertility), random)
  }

  // Hoguera en el centro (todas las etapas) y chozas.
  drawCampfire(ctx, 320, 300)
  for (const [x, y] of hutSpots(settlement.stage)) drawHut(ctx, x, y, settlement.stage === 'town' ? 1.1 : 1, random)

  // Viñeta suave para dar profundidad.
  const vignette = ctx.createRadialGradient(SCENE_WIDTH / 2, SCENE_HEIGHT * 0.55, 160, SCENE_WIDTH / 2, SCENE_HEIGHT * 0.55, 460)
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)')
  vignette.addColorStop(1, 'rgba(10, 8, 20, 0.35)')
  ctx.fillStyle = vignette
  ctx.fillRect(0, 0, SCENE_WIDTH, SCENE_HEIGHT)
  return canvas
}

function drawHills(ctx, random, baseY, height, color) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(0, HORIZON + 2)
  let y = baseY
  for (let x = 0; x <= SCENE_WIDTH; x += 40) {
    y = baseY - random() * height
    ctx.quadraticCurveTo(x - 20, y - height * 0.3, x, y)
  }
  ctx.lineTo(SCENE_WIDTH, HORIZON + 2)
  ctx.closePath()
  ctx.fill()
}

function drawBush(ctx, x, y, size, color, random) {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)'
  ctx.beginPath()
  ctx.ellipse(x, y, size * 1.1, size * 0.25, 0, 0, Math.PI * 2)
  ctx.fill()
  for (let i = 0; i < 5; i++) {
    const bx = x + (random() - 0.5) * size
    const by = y - size * 0.5 - random() * size * 0.5
    const r = size * (0.45 + random() * 0.3)
    const g = ctx.createRadialGradient(bx - r * 0.3, by - r * 0.4, r * 0.1, bx, by, r)
    g.addColorStop(0, 'rgba(255, 255, 220, 0.25)')
    g.addColorStop(0.3, color)
    g.addColorStop(1, 'rgba(20, 30, 15, 0.9)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(bx, by, r, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawCampfire(ctx, x, y) {
  const glow = ctx.createRadialGradient(x, y - 6, 2, x, y - 6, 60)
  glow.addColorStop(0, 'rgba(255, 190, 90, 0.35)')
  glow.addColorStop(1, 'rgba(255, 190, 90, 0)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(x, y - 6, 60, 0, Math.PI * 2)
  ctx.fill()
  // Piedras.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    ctx.fillStyle = i % 2 ? '#7d776e' : '#948d82'
    ctx.beginPath()
    ctx.ellipse(x + Math.cos(a) * 15, y + Math.sin(a) * 5, 5, 3.5, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  // Leños.
  ctx.strokeStyle = '#5b3f2a'
  ctx.lineWidth = 4
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x - 10, y + 2)
  ctx.lineTo(x + 8, y - 4)
  ctx.moveTo(x + 10, y + 2)
  ctx.lineTo(x - 8, y - 4)
  ctx.stroke()
}

function drawHut(ctx, x, y, scale, random) {
  const depth = (y - HORIZON) / (SCENE_HEIGHT - HORIZON)
  const w = (46 + depth * 26) * scale
  const h = w * 0.85
  // Sombra.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)'
  ctx.beginPath()
  ctx.ellipse(x + w * 0.1, y, w * 0.62, w * 0.14, 0, 0, Math.PI * 2)
  ctx.fill()
  // Cúpula de paja con luz desde arriba a la izquierda.
  const thatch = ctx.createRadialGradient(x - w * 0.2, y - h * 0.8, w * 0.05, x, y - h * 0.4, w * 0.7)
  thatch.addColorStop(0, '#e3c98d')
  thatch.addColorStop(0.55, '#b38a52')
  thatch.addColorStop(1, '#6e4f2e')
  ctx.fillStyle = thatch
  ctx.beginPath()
  ctx.moveTo(x - w / 2, y)
  ctx.bezierCurveTo(x - w / 2, y - h * 0.9, x - w * 0.18, y - h * 1.05, x, y - h)
  ctx.bezierCurveTo(x + w * 0.18, y - h * 1.05, x + w / 2, y - h * 0.9, x + w / 2, y)
  ctx.closePath()
  ctx.fill()
  // Franjas de paja.
  ctx.strokeStyle = 'rgba(80, 55, 25, 0.35)'
  ctx.lineWidth = 1
  for (let i = 1; i < 4; i++) {
    const ty = y - h * (i / 4.2)
    const tw = (w / 2) * Math.sqrt(1 - Math.pow(i / 4.4, 2))
    ctx.beginPath()
    ctx.moveTo(x - tw, ty)
    ctx.quadraticCurveTo(x, ty + h * 0.06, x + tw, ty)
    ctx.stroke()
  }
  // Puerta.
  const door = ctx.createLinearGradient(x, y - h * 0.45, x, y)
  door.addColorStop(0, '#2a1d14')
  door.addColorStop(1, '#4a3324')
  ctx.fillStyle = door
  ctx.beginPath()
  const dw = w * 0.16 * (0.9 + random() * 0.2)
  ctx.moveTo(x - dw, y)
  ctx.lineTo(x - dw, y - h * 0.3)
  ctx.quadraticCurveTo(x, y - h * 0.48, x + dw, y - h * 0.3)
  ctx.lineTo(x + dw, y)
  ctx.closePath()
  ctx.fill()
}
