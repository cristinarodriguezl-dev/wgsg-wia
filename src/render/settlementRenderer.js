// Vista de un asentamiento desde arriba en diagonal, al estilo de los juegos de construir ciudades:
// el terreno y las chozas pintados en un canvas grande, y encima los habitantes yendo de un
// sitio a otro. Se puede arrastrar para mirar alrededor.
import { Application, Container, Sprite, Text, Texture } from 'pixi.js'
import { drawCreature } from './creatureImage.js'
import {
  buildLayout,
  buildTerrain,
  CANVAS_H,
  CANVAS_W,
  drawBuildings,
  drawHutCanvas,
  drawTerrain,
  HUT_ANCHOR_X,
  HUT_ANCHOR_Y,
  HUT_CANVAS_H,
  HUT_CANVAS_W,
  HUT_VARIANTS,
  MAP_SIZE,
  tileToScreen,
} from './settlementScene.js'
import { findPath } from './pathfinding.js'

const VIEW_W = 640
const VIEW_H = 480
const MAX_VISIBLE = 40
const WALKER_SIZE = 22

export async function createSettlementRenderer(parentElement, { settlement, species, planet, nearbyAnimals }) {
  const app = new Application()
  await app.init({ width: VIEW_W, height: VIEW_H, background: '#16141b', antialias: true })

  const tiles = buildTerrain(settlement, planet)
  let layout = buildLayout(tiles, settlement)
  const map = new Container()
  app.stage.addChild(map)
  // El terreno se pinta una sola vez; los campos y la tierra de las puertas van en otra capa
  // que se repinta (rápido) cuando el asentamiento gana o pierde casas.
  map.addChild(new Sprite(Texture.from(drawTerrain(document.createElement('canvas'), tiles, settlement, planet))))
  const buildingsCanvas = drawBuildings(document.createElement('canvas'), layout)
  const buildingsTexture = Texture.from(buildingsCanvas)
  map.addChild(new Sprite(buildingsTexture))
  const actors = new Container()
  actors.sortableChildren = true
  map.addChild(actors)

  // La vista empieza centrada en la plaza.
  const plaza = tileToScreen(layout.center.i, layout.center.j)
  const clampMap = () => {
    map.x = Math.min(0, Math.max(VIEW_W - CANVAS_W, map.x))
    map.y = Math.min(0, Math.max(VIEW_H - CANVAS_H, map.y))
  }
  map.position.set(VIEW_W / 2 - plaza.x, VIEW_H / 2 - plaza.y)
  clampMap()

  // Arrastrar para mover la vista.
  app.stage.eventMode = 'static'
  app.stage.hitArea = app.screen
  let drag = null
  app.stage.on('pointerdown', (e) => (drag = { x: e.global.x - map.x, y: e.global.y - map.y }))
  app.stage.on('pointerup', () => (drag = null))
  app.stage.on('pointerupoutside', () => (drag = null))
  app.stage.on('pointermove', (e) => {
    if (!drag) return
    map.position.set(e.global.x - drag.x, e.global.y - drag.y)
    clampMap()
  })
  app.canvas.style.cursor = 'grab'

  // Casas: cada una es un sprite aparte, ordenado por profundidad junto a los habitantes,
  // así tapa a quien pasa por detrás.
  const hutTextures = Array.from({ length: HUT_VARIANTS }, (_, v) => Texture.from(drawHutCanvas(v)))
  let hutSprites = []
  let blocked = new Uint8Array(MAP_SIZE * MAP_SIZE)
  function placeHuts() {
    hutSprites.forEach((sprite) => actors.removeChild(sprite))
    blocked = new Uint8Array(MAP_SIZE * MAP_SIZE)
    tiles.forEach((t, k) => {
      if (t.type === 'water' || t.type === 'ice' || t.type === 'rock') blocked[k] = 1
    })
    hutSprites = layout.huts.map((h, n) => {
      blocked[h.j * MAP_SIZE + h.i] = 1
      const sprite = new Sprite(hutTextures[(h.i * 7 + h.j * 3 + n) % HUT_VARIANTS])
      sprite.width = HUT_CANVAS_W
      sprite.height = HUT_CANVAS_H
      sprite.anchor.set(HUT_ANCHOR_X / HUT_CANVAS_W, HUT_ANCHOR_Y / HUT_CANVAS_H)
      const p = tileToScreen(h.i, h.j)
      sprite.position.set(p.x, p.y)
      sprite.zIndex = p.y
      actors.addChild(sprite)
      return sprite
    })
  }
  placeHuts()

  const isWalkable = (i, j) => {
    const ri = Math.round(i)
    const rj = Math.round(j)
    return ri >= 0 && rj >= 0 && ri < MAP_SIZE && rj < MAP_SIZE && !blocked[rj * MAP_SIZE + ri]
  }

  // Sitios a los que van los habitantes: la puerta de una choza, un campo o la plaza.
  function villagerTarget() {
    const roll = Math.random()
    if (roll < 0.4 && layout.huts.length) {
      const h = layout.huts[Math.floor(Math.random() * layout.huts.length)]
      return { i: h.i, j: h.j + 1, enter: true }
    }
    if (roll < 0.7 && layout.fields.length) {
      const f = layout.fields[Math.floor(Math.random() * layout.fields.length)]
      return { i: f.i + Math.random() * 1.6 - 0.3, j: f.j + Math.random() * 1.6 - 0.3 }
    }
    return { i: layout.center.i + (Math.random() - 0.5) * 2.4, j: layout.center.j + (Math.random() - 0.5) * 2.4 }
  }

  function makeWalker(texture, size, start, pickTarget, speed) {
    const sprite = new Sprite(texture)
    sprite.anchor.set(0.5, 0.92)
    sprite.width = size
    sprite.height = size
    sprite.tile = { ...start }
    sprite.pickTarget = pickTarget
    sprite.speed = speed
    sprite.path = null
    sprite.wait = Math.random() * 3
    sprite.phase = Math.random() * 10
    actors.addChild(sprite)
    return sprite
  }

  const speciesTexture = Texture.from(await drawCreature(document.createElement('canvas'), species, WALKER_SIZE * 3))
  const villagers = []
  function setVisibleCount(count) {
    while (villagers.length < count) villagers.push(makeWalker(speciesTexture, WALKER_SIZE, villagerTarget(), villagerTarget, 1.1))
    while (villagers.length > count) actors.removeChild(villagers.pop())
  }

  // Animales cercanos: presas pastando lejos de las chozas y algún depredador en el borde.
  const animals = []
  for (const { animal, role } of nearbyAnimals) {
    const texture = Texture.from(await drawCreature(document.createElement('canvas'), animal, WALKER_SIZE * 3))
    const predator = role === 'Depredador'
    const angle = Math.random() * Math.PI * 2
    const home = { i: MAP_SIZE / 2 + Math.cos(angle) * (predator ? 20 : 13), j: MAP_SIZE / 2 + Math.sin(angle) * (predator ? 20 : 13) }
    const pick = () => ({ i: home.i + (Math.random() - 0.5) * 6, j: home.j + (Math.random() - 0.5) * 6 })
    for (let n = 0; n < (predator ? 1 : 4); n++) animals.push(makeWalker(texture, WALKER_SIZE * (predator ? 1.1 : 1), pick(), pick, predator ? 0.9 : 0.6))
  }

  const extraLabel = new Text({
    text: '',
    style: { fill: '#f4ecd8', fontSize: 14, fontFamily: 'Georgia, serif', dropShadow: { color: '#000', blur: 3, distance: 1, alpha: 0.8 } },
  })
  extraLabel.anchor.set(1, 1)
  extraLabel.position.set(VIEW_W - 12, VIEW_H - 10)
  app.stage.addChild(extraLabel)

  function update(next) {
    setVisibleCount(Math.min(next.population, MAX_VISIBLE))
    extraLabel.text = next.population > MAX_VISIBLE ? `y ${next.population - MAX_VISIBLE} más` : ''
    // Si ahora caben más (o menos) chozas o campos, se vuelve a pintar el lugar.
    const nextLayout = buildLayout(tiles, next)
    if (nextLayout.huts.length !== layout.huts.length || nextLayout.fields.length !== layout.fields.length) {
      layout = nextLayout
      placeHuts()
      drawBuildings(buildingsCanvas, layout)
      buildingsTexture.source.update()
    }
  }
  update(settlement)

  // Cada uno elige un destino, va por un camino que rodea casas y agua, se para un rato
  // (o entra en casa y desaparece) y vuelve a empezar.
  app.ticker.add((ticker) => {
    const dt = Math.min(0.1, ticker.deltaMS / 1000)
    for (const walker of [...villagers, ...animals]) {
      walker.phase += dt
      if (walker.wait > 0) {
        walker.wait -= dt
        if (walker.wait <= 0) {
          walker.visible = true
          const target = walker.pickTarget()
          const path = isWalkable(target.i, target.j) ? findPath(walker.tile, target, isWalkable, MAP_SIZE) : null
          if (path) {
            walker.path = path
            walker.enter = target.enter
          } else {
            walker.wait = 0.5
          }
        }
      } else if (walker.path) {
        const next = walker.path[0]
        const di = next.i - walker.tile.i
        const dj = next.j - walker.tile.j
        const d = Math.hypot(di, dj)
        const step = walker.speed * dt
        if (d <= step) {
          walker.tile.i = next.i
          walker.tile.j = next.j
          walker.path.shift()
          if (!walker.path.length) {
            walker.path = null
            // Al llegar a la puerta de una casa, entra un rato.
            if (walker.enter) walker.visible = false
            walker.wait = walker.enter ? 3 + Math.random() * 6 : 1 + Math.random() * 4
          }
        } else {
          walker.tile.i += (di / d) * step
          walker.tile.j += (dj / d) * step
          // En pantalla, avanzar en i va a la derecha y avanzar en j a la izquierda.
          if (Math.abs(di - dj) > 0.01) walker.facing = di - dj > 0 ? 1 : -1
        }
      }
      const p = tileToScreen(walker.tile.i, walker.tile.j)
      const hop = walker.path ? Math.abs(Math.sin(walker.phase * 8)) * 2 : 0
      walker.position.set(p.x, p.y - hop)
      // Las imágenes miran a la izquierda: se voltean al andar hacia la derecha.
      walker.scale.x = Math.abs(walker.scale.x) * (walker.facing === 1 ? -1 : 1)
      walker.zIndex = p.y + 0.5
    }
  })

  parentElement.appendChild(app.canvas)

  return {
    update,
    destroy() {
      app.destroy(true, { children: true })
    },
  }
}
