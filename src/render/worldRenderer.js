// Todo lo que se dibuja con PixiJS. Las texturas (planeta y criaturas) se generan
// una sola vez a partir de SVG; después solo se mueven sprites, que es muy barato.
import { Application, Assets, Container, Graphics, Sprite, Texture } from 'pixi.js'
import { drawPlanet, getLandPoints } from './planetTexture.js'
import { creatureSvgDataUrl } from './creatureSvg.js'

const WIDTH = 640
const HEIGHT = 480
const PLANET_SIZE = 460
const ZONE_RADIUS = 26
const DOTS_PER_ZONE = 9
const SPECIES_SIZE = 40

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

  // El planeta se pinta una vez en un canvas y se usa como textura.
  const planetCanvas = document.createElement('canvas')
  const { radius: PLANET_RADIUS } = drawPlanet(planetCanvas, planet, PLANET_SIZE)
  const planetSprite = new Sprite(Texture.from(planetCanvas))
  planetSprite.anchor.set(0.5)
  world.addChild(planetSprite)

  // Zonas de animales: puntitos de colores que se mueven un poco dentro de su zona.
  const zones = new Container()
  world.addChild(zones)
  const points = getLandPoints(planet, animals.length + 1)
  const dots = []

  animals.forEach((animal, index) => {
    const center = points[index + 1]
    const cx = center.x * PLANET_RADIUS
    const cy = center.y * PLANET_RADIUS
    zones.addChild(new Graphics().circle(cx, cy, ZONE_RADIUS).fill({ color: animal.zoneColor, alpha: 0.12 }))
    for (let i = 0; i < DOTS_PER_ZONE; i++) {
      const angle = i * 2.39
      const distance = ZONE_RADIUS * 0.75 * Math.sqrt((i + 0.5) / DOTS_PER_ZONE)
      const dot = new Graphics()
        .circle(0, 0, 3.2)
        .fill(animal.zoneColor)
        .stroke({ width: 1, color: '#1b1a20', alpha: 0.6 })
      dot.homeX = cx + Math.cos(angle) * distance
      dot.homeY = cy + Math.sin(angle) * distance
      dot.position.set(dot.homeX, dot.homeY)
      dot.phase = i * 1.3 + index
      zones.addChild(dot)
      dots.push(dot)
    }
  })

  // Tu especie: una sola criatura pequeña donde vive.
  const home = points[0]
  const speciesSprite = new Sprite(await loadSvgTexture(creatureSvgDataUrl(species)))
  speciesSprite.anchor.set(0.5, 0.92)
  speciesSprite.width = SPECIES_SIZE
  speciesSprite.height = SPECIES_SIZE
  speciesSprite.position.set(home.x * PLANET_RADIUS, home.y * PLANET_RADIUS)
  world.addChild(speciesSprite)
  const speciesBaseY = speciesSprite.y

  // Movimiento suave: los puntitos deambulan cerca de su sitio y la criatura se balancea.
  let time = 0
  app.ticker.add((ticker) => {
    time += ticker.deltaMS / 1000
    for (const dot of dots) {
      dot.x = dot.homeX + Math.sin(time * 0.7 + dot.phase) * 3
      dot.y = dot.homeY + Math.cos(time * 0.5 + dot.phase * 1.7) * 3
    }
    speciesSprite.y = speciesBaseY - Math.abs(Math.sin(time * 1.6)) * 2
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
