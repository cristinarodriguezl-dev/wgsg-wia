// Vista de cerca de un asentamiento: el fondo pintado y los habitantes paseando.
// Se dibujan como mucho MAX_VISIBLE criaturas; el resto se indica con un número.
import { Application, Container, Sprite, Text, Texture } from 'pixi.js'
import { drawCreature } from './creatureImage.js'
import { drawSettlementScene, HORIZON, SCENE_HEIGHT, SCENE_WIDTH } from './settlementScene.js'

const MAX_VISIBLE = 24
const CREATURE_SIZE = 64
const WALK_TOP = 285
const WALK_BOTTOM = 455

// Tamaño según la profundidad: lo de lejos se ve más pequeño.
const depthScale = (y) => 0.6 + ((y - HORIZON) / (SCENE_HEIGHT - HORIZON)) * 0.6

export async function createSettlementRenderer(parentElement, { settlement, species, planet, nearbyAnimals }) {
  const app = new Application()
  await app.init({ width: SCENE_WIDTH, height: SCENE_HEIGHT, background: '#1b1a20', antialias: true })

  const backgroundCanvas = document.createElement('canvas')
  const background = new Sprite(Texture.from(drawSettlementScene(backgroundCanvas, settlement, planet)))
  app.stage.addChild(background)
  let currentStage = settlement.stage

  const actors = new Container()
  actors.sortableChildren = true
  app.stage.addChild(actors)

  const speciesTexture = Texture.from(await drawCreature(document.createElement('canvas'), species, CREATURE_SIZE * 2))
  const random = Math.random

  function makeWalker(texture, area, speed) {
    const sprite = new Sprite(texture)
    sprite.anchor.set(0.5, 0.95)
    sprite.area = area
    sprite.speed = speed
    sprite.position.set(area.left + random() * (area.right - area.left), area.top + random() * (area.bottom - area.top))
    sprite.target = null
    sprite.wait = random() * 3
    sprite.phase = random() * 10
    sprite.baseSize = CREATURE_SIZE
    return sprite
  }

  const villagers = []
  const villagerArea = { left: 40, right: SCENE_WIDTH - 40, top: WALK_TOP, bottom: WALK_BOTTOM }

  function setVisibleCount(count) {
    while (villagers.length < count) {
      const walker = makeWalker(speciesTexture, villagerArea, 28)
      villagers.push(walker)
      actors.addChild(walker)
    }
    while (villagers.length > count) actors.removeChild(villagers.pop())
  }

  // Animales cercanos: un par de presas pastando a un lado y, si hay, un depredador al acecho a lo lejos.
  const animals = []
  for (const { animal, role } of nearbyAnimals) {
    const texture = Texture.from(await drawCreature(document.createElement('canvas'), animal, CREATURE_SIZE * 2))
    const isPredator = role === 'Depredador'
    const area = isPredator
      ? { left: 20, right: 160, top: HORIZON + 15, bottom: HORIZON + 45 }
      : { left: SCENE_WIDTH - 190, right: SCENE_WIDTH - 30, top: HORIZON + 30, bottom: HORIZON + 95 }
    const count = isPredator ? 1 : 2
    for (let i = 0; i < count; i++) {
      const walker = makeWalker(texture, area, isPredator ? 14 : 10)
      walker.baseSize = CREATURE_SIZE * (isPredator ? 0.9 : 0.8)
      animals.push(walker)
      actors.addChild(walker)
    }
  }

  const extraLabel = new Text({
    text: '',
    style: { fill: '#f4ecd8', fontSize: 15, fontFamily: 'Georgia, serif', dropShadow: { color: '#000', blur: 3, distance: 1, alpha: 0.7 } },
  })
  extraLabel.anchor.set(1, 1)
  extraLabel.position.set(SCENE_WIDTH - 14, SCENE_HEIGHT - 10)
  app.stage.addChild(extraLabel)

  function update(next) {
    const visible = Math.min(next.population, MAX_VISIBLE)
    setVisibleCount(visible)
    extraLabel.text = next.population > MAX_VISIBLE ? `y ${next.population - MAX_VISIBLE} más` : ''
    if (next.stage !== currentStage) {
      currentStage = next.stage
      background.texture.destroy(true)
      background.texture = Texture.from(drawSettlementScene(document.createElement('canvas'), next, planet))
    }
  }
  update(settlement)

  // Cada criatura elige un sitio, va andando dando saltitos, se para un rato y vuelve a empezar.
  app.ticker.add((ticker) => {
    const dt = Math.min(0.1, ticker.deltaMS / 1000)
    for (const walker of [...villagers, ...animals]) {
      walker.phase += dt
      if (walker.wait > 0) {
        walker.wait -= dt
        if (walker.wait <= 0) {
          const a = walker.area
          walker.target = { x: a.left + random() * (a.right - a.left), y: a.top + random() * (a.bottom - a.top) }
        }
      } else if (walker.target) {
        const dx = walker.target.x - walker.x
        const dy = walker.target.y - walker.y
        const d = Math.hypot(dx, dy)
        const step = walker.speed * depthScale(walker.y) * dt
        if (d <= step) {
          walker.target = null
          walker.wait = 1 + random() * 4
        } else {
          walker.x += (dx / d) * step
          walker.y += (dy / d) * step
          walker.facing = dx < 0 ? -1 : 1
        }
      }
      const size = walker.baseSize * depthScale(walker.y)
      const hop = walker.target ? Math.abs(Math.sin(walker.phase * 7)) * size * 0.06 : 0
      walker.width = size
      walker.height = size
      // Las imágenes miran a la izquierda: se voltean al andar hacia la derecha.
      walker.scale.x = Math.abs(walker.scale.x) * (walker.facing === 1 ? -1 : 1)
      walker.pivot.y = hop / Math.abs(walker.scale.y)
      walker.zIndex = walker.y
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
