// El suelo de la aldea: se pinta en un canvas visto desde arriba (hierba, arena, caminos, losas...)
// y se pega sobre un plano. Donde hay agua el canvas queda transparente y se ve el mar de debajo.
import * as THREE from 'three'
import { BORDER, MAP_SIZE } from '../settlementScene.js'
import { seededRandom } from './geometry.js'

const SIDE = MAP_SIZE + BORDER * 2 // casillas que se pintan, contando las del fondo
const PX = 25 // píxeles del canvas por casilla
export const isLand = (tile) => tile.type !== 'water'

const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getStyle()

function baseColor(tile) {
  switch (tile.type) {
    case 'ice':
      return '#a9bfdc'
    case 'snow':
      return '#cfd6e4'
    case 'rock':
      return '#7a7478'
    case 'sand':
      return '#bf9660'
    default:
      return mix('#8f7f42', tile.type === 'forest' ? '#27553a' : '#2f6340', Math.min(1, tile.fertility * 2.2))
  }
}

// Todas las casillas, también las del fondo. Lejos del centro la tierra acaba en mar,
// para que el horizonte quede limpio y no se vea un corte recto.
export function readScenery(tiles, readTile) {
  const all = []
  const c = MAP_SIZE / 2
  for (let j = -BORDER; j < MAP_SIZE + BORDER; j++) {
    for (let i = -BORDER; i < MAP_SIZE + BORDER; i++) {
      const inside = i >= 0 && j >= 0 && i < MAP_SIZE && j < MAP_SIZE
      const tile = inside ? tiles[j * MAP_SIZE + i] : readTile(i, j)
      const d = Math.hypot(i - c, j - c) + tile.patch * 6
      all.push(!inside && d > 37 ? { ...tile, type: 'water' } : tile)
    }
  }
  const at = (i, j) => {
    const a = i + BORDER
    const b = j + BORDER
    return a >= 0 && b >= 0 && a < SIDE && b < SIDE ? all[b * SIDE + a] : null
  }
  return { all, at }
}

export function createGround(scenery, seed) {
  const size = SIDE * PX
  const base = document.createElement('canvas')
  base.width = base.height = size
  paintBase(base.getContext('2d'), scenery, seed)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4

  // El centro de la casilla (i, j) está en el punto (i, 0, j) del mundo.
  const plane = new THREE.PlaneGeometry(SIDE, SIDE).rotateX(-Math.PI / 2)
  const mesh = new THREE.Mesh(plane, new THREE.MeshLambertMaterial({ map: texture, alphaTest: 0.5 }))
  mesh.position.set(MAP_SIZE / 2 - 0.5, 0, MAP_SIZE / 2 - 0.5)
  mesh.receiveShadow = true

  return {
    mesh,
    // Repinta lo que cambia al crecer (caminos, plaza y campos) encima del suelo ya pintado.
    paintLayout(layout) {
      const ctx = canvas.getContext('2d')
      ctx.globalCompositeOperation = 'copy'
      ctx.drawImage(base, 0, 0)
      ctx.globalCompositeOperation = 'source-over'
      paintVillage(ctx, layout, seed)
      texture.needsUpdate = true
    },
    dispose() {
      plane.dispose()
      mesh.material.dispose()
      texture.dispose()
    },
  }
}

const px = (tile) => (tile + BORDER + 0.5) * PX

function disc(ctx, x, y, r) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}

function paintBase(ctx, { all, at }, seed) {
  const random = seededRandom(seed)
  const land = all.filter(isLand)
  const byWater = (t) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => at(t.i + a, t.j + b)?.type === 'water')
  // 1) Orilla de arena, redondeada, por debajo de todo.
  ctx.fillStyle = '#bf9660'
  for (const t of land) if (byWater(t) && t.type !== 'ice') disc(ctx, px(t.i), px(t.j), PX * 0.82)
  // 2) Manchas de color que se pisan unas a otras, para que no se noten las casillas.
  for (const t of land) {
    ctx.fillStyle = baseColor(t)
    disc(ctx, px(t.i), px(t.j), PX * (byWater(t) ? 0.62 : 0.86))
  }
  // 3) Detalles: vetas, briznas, piedrecitas y flores. Solo sobre lo ya pintado (nunca en el agua).
  ctx.globalCompositeOperation = 'source-atop'
  const dash = (t, color, w, h) => {
    ctx.fillStyle = color
    ctx.fillRect(px(t.i) + random.range(-0.5, 0.5) * PX, px(t.j) + random.range(-0.5, 0.5) * PX, w, h)
  }
  for (const t of land) {
    const grassy = t.type === 'grass' || t.type === 'forest'
    if (random() < 0.45) {
      ctx.globalAlpha = 0.5
      ctx.fillStyle = grassy ? random.pick(['#27553a', '#3a7345', '#43804a']) : random.pick(['#ffffff', '#6b6270'])
      if (!grassy) ctx.globalAlpha = 0.12
      ctx.beginPath()
      ctx.ellipse(px(t.i) + random.range(-9, 9), px(t.j) + random.range(-9, 9), random.range(7, 22), random.range(4, 11), random.range(0, 3), 0, 7)
      ctx.fill()
      ctx.globalAlpha = 1
    }
    if (grassy) {
      for (let n = 0; n < 4; n++) dash(t, random.pick(['#1d4433', '#5c8f50', '#7a9e58', '#235037']), 3, 4)
      if (random() < 0.05 + t.fertility * 0.08) {
        const color = random.pick(['#efe6d2', '#bb3638', '#e7c572', '#7485bd'])
        for (let n = 0; n < 3; n++) dash(t, color, 4, 4)
      }
    }
    if (random() < (grassy ? 0.12 : 0.5)) dash(t, random.pick(['#a1a1a3', '#847d7e', '#b9b0a2']), 5, 4)
  }
}

function paintVillage(ctx, layout, seed) {
  const random = seededRandom(seed + 5)
  const c = layout.center
  const buildings = [...layout.huts, layout.well, layout.shrine, layout.temple].filter(Boolean)

  // Caminos de tierra: une cada casilla del camino con la siguiente; el borde es más oscuro.
  ctx.lineCap = 'round'
  for (const [width, color] of [[17, '#6a4a30'], [13, '#a07a48']]) {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.beginPath()
    for (const p of layout.paths) {
      ctx.moveTo(px(p.i), px(p.j))
      ctx.lineTo(px(p.to.i), px(p.to.j))
    }
    ctx.stroke()
  }
  // Umbral de cada puerta: llega hasta la pared.
  for (const b of buildings) {
    ctx.beginPath()
    ctx.moveTo(px(b.door.i), px(b.door.j))
    ctx.lineTo(px(b.center.i), px(b.center.j))
    ctx.stroke()
  }
  for (const p of layout.paths) {
    for (let n = 0; n < 4; n++) {
      ctx.fillStyle = random.pick(['#c79c58', '#7c5a38', '#b9b0a2'])
      ctx.fillRect(px(p.i) + random.range(-6, 4), px(p.j) + random.range(-6, 4), 3, 3)
    }
  }

  // Campos: tierra labrada con surcos.
  for (const f of layout.fields) {
    const x = px(f.i - 0.5)
    const y = px(f.j - 0.5)
    ctx.fillStyle = '#63422f'
    ctx.fillRect(x + 2, y + 2, PX * 2 - 4, PX * 2 - 4)
    ctx.fillStyle = '#4a2f24'
    for (let n = 0; n < 6; n++) ctx.fillRect(x + 3, y + 5 + n * 8, PX * 2 - 6, 3)
  }

  // Plaza de losas, en anillos.
  const x = px(c.i)
  const y = px(c.j)
  ctx.fillStyle = '#5f5a5c'
  disc(ctx, x, y, PX * 1.75)
  for (let r = 0.1; r < 1.6; r += 0.33) {
    const count = Math.max(5, Math.floor((2 * Math.PI * (r + 0.16)) / 0.46))
    const turn = random.range(0, 3)
    for (let n = 0; n < count; n++) {
      const gap = 0.04 / (r + 0.16)
      const from = turn + (n / count) * Math.PI * 2 + gap
      const to = turn + ((n + 1) / count) * Math.PI * 2 - gap
      ctx.fillStyle = random.pick(['#b9b0a2', '#a89f94', '#c6bca9', '#aba39c', '#9b9391'])
      ctx.beginPath()
      ctx.arc(x, y, (r + 0.29) * PX, from, to)
      ctx.arc(x, y, r * PX, to, from, true)
      ctx.fill()
    }
  }
}
