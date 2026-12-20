// Vista del planeta con PixiJS. Las texturas (planeta y criaturas) se pintan una sola vez
// en un canvas; después solo se mueven sprites, que es muy barato.
import { Application, Container, Graphics, Sprite, Text, Texture } from 'pixi.js'
import { drawPlanet } from './planetTexture.js'
import { drawCreature } from './creatureImage.js'

const WIDTH = 640
const HEIGHT = 480
const PLANET_SIZE = 460
const ZONE_RADIUS = 26
const MAX_DOTS_PER_ZONE = 12
const SPECIES_SIZE = 46
// Tamaño del marcador de un asentamiento según su etapa.
const MARKER_SIZES = { camp: 18, village: 24, town: 30 }

export async function createWorldRenderer(parentElement, { planet, species, animals }, initialState, { onSelect, onPick }) {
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
  // Pulsar el planeta sirve para elegir un sitio (por ejemplo, adónde mudarse).
  let picking = false
  planetSprite.eventMode = 'static'
  planetSprite.on('pointertap', (e) => {
    if (!picking) return
    const p = world.toLocal(e.global)
    onPick(p.x / PLANET_RADIUS, p.y / PLANET_RADIUS)
  })

  // Zonas de animales: puntitos de colores que se mueven un poco dentro de su zona.
  // Hay más o menos puntitos según cuántos animales queden.
  const zones = new Container()
  world.addChild(zones)
  const zoneViews = initialState.zones.map((zone, index) => {
    const animal = animals.find((a) => a.id === zone.animalId)
    const cx = zone.x * PLANET_RADIUS
    const cy = zone.y * PLANET_RADIUS
    zones.addChild(new Graphics().circle(cx, cy, ZONE_RADIUS).fill({ color: animal.zoneColor, alpha: 0.12 }))
    const dots = []
    for (let i = 0; i < MAX_DOTS_PER_ZONE; i++) {
      const angle = i * 2.39
      const distance = ZONE_RADIUS * 0.75 * Math.sqrt((i + 0.5) / MAX_DOTS_PER_ZONE)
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
    return dots
  })

  // Asentamientos de tu especie: una criatura pequeña (más grande cuanto mayor es el sitio)
  // con su población debajo. Se pueden pulsar para verlos de cerca.
  const speciesCanvas = await drawCreature(document.createElement('canvas'), species, SPECIES_SIZE * 2)
  const speciesTexture = Texture.from(speciesCanvas)
  const markers = new Container()
  world.addChild(markers)
  const markerViews = new Map()

  function createMarker(settlement) {
    const marker = new Container()
    marker.position.set(settlement.x * PLANET_RADIUS, settlement.y * PLANET_RADIUS)
    const ring = new Graphics()
    const sprite = new Sprite(speciesTexture)
    sprite.anchor.set(0.5, 0.92)
    const label = new Text({
      text: '',
      style: { fill: '#f4ecd8', fontSize: 10, fontFamily: 'system-ui, sans-serif', fontWeight: '600', stroke: { color: '#14121a', width: 3 } },
    })
    label.anchor.set(0.5, 0)
    label.y = 3
    marker.addChild(ring, sprite, label)
    marker.eventMode = 'static'
    marker.cursor = 'pointer'
    marker.on('pointertap', () => onSelect(settlement.id))
    marker.phase = settlement.id * 0.7
    markers.addChild(marker)
    return { marker, ring, sprite, label, stage: null, knows: null }
  }

  function update(state) {
    const alive = new Set()
    for (const settlement of state.settlements) {
      alive.add(settlement.id)
      let view = markerViews.get(settlement.id)
      if (!view) {
        view = createMarker(settlement)
        markerViews.set(settlement.id, view)
      }
      view.label.text = String(settlement.population)
      // Si se han mudado, el marcador va con ellos.
      view.marker.position.set(settlement.x * PLANET_RADIUS, settlement.y * PLANET_RADIUS)
      if (view.stage !== settlement.stage) {
        view.stage = settlement.stage
        const size = MARKER_SIZES[settlement.stage]
        view.sprite.width = size
        view.sprite.height = size
        view.ring.clear().ellipse(0, 0, size * 0.55, size * 0.2).fill({ color: '#f4ecd8', alpha: settlement.stage === 'camp' ? 0.15 : 0.3 })
        // Los que te conocen llevan un aro dorado.
        if (settlement.knowsGod) view.ring.ellipse(0, 0, size * 0.62, size * 0.24).stroke({ width: 1.5, color: '#e8c36a', alpha: 0.85 })
      }
    }
    for (const [id, view] of markerViews) {
      if (!alive.has(id)) {
        markers.removeChild(view.marker)
        markerViews.delete(id)
      }
    }
    state.zones.forEach((zone, index) => {
      const visible = Math.ceil(Math.min(1, zone.population / 50) * MAX_DOTS_PER_ZONE)
      zoneViews[index].forEach((dot, i) => (dot.visible = i < visible))
    })
  }
  update(initialState)

  // Movimiento suave: los puntitos deambulan cerca de su sitio y las criaturas se balancean.
  let time = 0
  app.ticker.add((ticker) => {
    time += ticker.deltaMS / 1000
    for (const dots of zoneViews) {
      for (const dot of dots) {
        dot.x = dot.homeX + Math.sin(time * 0.7 + dot.phase) * 3
        dot.y = dot.homeY + Math.cos(time * 0.5 + dot.phase * 1.7) * 3
      }
    }
    for (const view of markerViews.values()) {
      view.sprite.y = -Math.abs(Math.sin(time * 1.6 + view.marker.phase)) * 2
    }
  })

  parentElement.appendChild(app.canvas)

  return {
    update,
    setPicking(value) {
      picking = value
      planetSprite.cursor = value ? 'crosshair' : 'default'
      markers.eventMode = value ? 'none' : 'auto'
    },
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
