// Todo lo que se dibuja con PixiJS. Las texturas (planeta y criaturas) se generan
// una sola vez a partir de SVG; después solo se mueven sprites, que es muy barato.
import { Application, Assets, Container, Graphics, Sprite } from 'pixi.js'
import { getLandPoints } from './planetLook.js'
import { planetSvgDataUrl } from './planetSvg.js'
import { creatureSvgDataUrl } from './creatureSvg.js'

const WIDTH = 640
const HEIGHT = 480
const PLANET_SIZE = 460
const PLANET_RADIUS = (PLANET_SIZE / 220) * 100
const SPECIES_ON_SCREEN = 6
const ANIMALS_EACH = 2
const CREATURE_SIZE = 58

function loadSvgTexture(url) {
  return Assets.load({ src: url, data: { resolution: 2 } })
}

export async function createWorldRenderer(parentElement, { planet, species, animals }) {
  const app = new Application()
  await app.init({
    width: WIDTH,
    height: HEIGHT,
    background: '#0f1424',
    antialias: true,
  })

  app.stage.addChild(drawStars())

  const world = new Container()
  world.position.set(WIDTH / 2, HEIGHT / 2)
  app.stage.addChild(world)

  const planetSprite = new Sprite(await loadSvgTexture(planetSvgDataUrl(planet, PLANET_SIZE)))
  planetSprite.anchor.set(0.5)
  planetSprite.width = PLANET_SIZE
  planetSprite.height = PLANET_SIZE
  world.addChild(planetSprite)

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
    const texture = await loadSvgTexture(creatureSvgDataUrl(group.look))
    for (let i = 0; i < group.count; i++) {
      const point = points[pointIndex++]
      const sprite = new Sprite(texture)
      sprite.anchor.set(0.5, 0.92)
      sprite.width = CREATURE_SIZE * group.scale
      sprite.height = CREATURE_SIZE * group.scale
      sprite.position.set(point.x * PLANET_RADIUS, point.y * PLANET_RADIUS)
      // Mirar a un lado o al otro para que no parezcan todas iguales.
      if (pointIndex % 2 === 0) sprite.scale.x *= -1
      sprite.baseY = sprite.y
      sprite.phase = pointIndex * 0.9
      creatures.addChild(sprite)
    }
  }
  // Las de abajo se dibujan delante.
  creatures.children.sort((a, b) => a.y - b.y)

  // Animación de espera: un leve balanceo, cada una a su ritmo.
  let time = 0
  app.ticker.add((ticker) => {
    time += ticker.deltaMS / 1000
    for (const sprite of creatures.children) {
      sprite.y = sprite.baseY - Math.abs(Math.sin(time * 1.6 + sprite.phase)) * 2.5
    }
  })

  parentElement.appendChild(app.canvas)

  return {
    destroy() {
      app.destroy(true, { children: true })
    },
  }
}

// Estrellas fijas de fondo (se dibujan una vez).
function drawStars() {
  const stars = new Graphics()
  let seed = 7
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let i = 0; i < 90; i++) {
    stars.circle(random() * WIDTH, random() * HEIGHT, random() * 1.2 + 0.3).fill({
      color: '#ffffff',
      alpha: random() * 0.6 + 0.2,
    })
  }
  return stars
}
