// Todo lo que se dibuja con PixiJS. Formas vectoriales planas, sin efectos.
import { Application, Assets, Container, Graphics, Sprite } from 'pixi.js'
import { getLandPoints, getPlanetLook } from './planetLook.js'
import { creatureSvgDataUrl } from './creatureSvg.js'

const WIDTH = 640
const HEIGHT = 480
const PLANET_RADIUS = 210
const SPECIES_ON_SCREEN = 6
const ANIMALS_EACH = 2
const CREATURE_SIZE = 44

export async function createWorldRenderer(parentElement, { planet, species, animals }) {
  const app = new Application()
  await app.init({
    width: WIDTH,
    height: HEIGHT,
    background: '#1e2a4a',
    antialias: true,
  })

  const world = new Container()
  world.position.set(WIDTH / 2, HEIGHT / 2)
  app.stage.addChild(world)
  world.addChild(drawPlanet(planet))

  // Cada especie se convierte en una textura una sola vez;
  // después todas sus criaturas son sprites (más rápido que redibujar).
  const creatures = new Container()
  world.addChild(creatures)

  const groups = [
    { look: species, count: SPECIES_ON_SCREEN, scale: 1 },
    ...animals.map((animal) => ({ look: animal, count: ANIMALS_EACH, scale: animal.scale })),
  ]
  const totalCount = groups.reduce((sum, group) => sum + group.count, 0)
  const points = getLandPoints(planet, totalCount)

  let pointIndex = 0
  for (const group of groups) {
    const texture = await Assets.load(creatureSvgDataUrl(group.look))
    for (let i = 0; i < group.count; i++) {
      const point = points[pointIndex++]
      const sprite = new Sprite(texture)
      sprite.anchor.set(0.5, 1)
      sprite.width = CREATURE_SIZE * group.scale
      sprite.height = CREATURE_SIZE * group.scale
      sprite.position.set(point.x * PLANET_RADIUS, point.y * PLANET_RADIUS)
      sprite.baseY = sprite.y
      sprite.phase = pointIndex * 0.9
      creatures.addChild(sprite)
    }
  }

  // Animación de espera: las criaturas dan saltitos, cada una a su ritmo.
  let time = 0
  app.ticker.add((ticker) => {
    time += ticker.deltaMS / 1000
    for (const sprite of creatures.children) {
      sprite.y = sprite.baseY - Math.abs(Math.sin(time * 2.5 + sprite.phase)) * 6
    }
  })

  parentElement.appendChild(app.canvas)

  return {
    destroy() {
      app.destroy(true, { children: true })
    },
  }
}

function drawPlanet(planet) {
  const look = getPlanetLook(planet)
  const R = PLANET_RADIUS
  const container = new Container()

  container.addChild(new Graphics().circle(0, 0, R).fill(look.ocean))

  const land = new Graphics()
  for (const spot of look.land) {
    land.circle(spot.x * R, spot.y * R, spot.r * R).fill(look.landColor)
  }
  for (const tree of look.trees) {
    land.circle(tree.x * R, tree.y * R, 9).fill(look.treeColor)
  }
  const mask = new Graphics().circle(0, 0, R).fill('#ffffff')
  land.mask = mask
  container.addChild(land, mask)

  container.addChild(new Graphics().circle(0, 0, R).stroke({ width: 8, color: look.oceanOutline }))
  return container
}
