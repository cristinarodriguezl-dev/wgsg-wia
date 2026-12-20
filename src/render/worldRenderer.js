// Vista del planeta con PixiJS. Las texturas (planeta y criaturas) se pintan una sola vez
// en un canvas; después solo se mueven sprites, que es muy barato.
import { Application, Container, Graphics, Sprite, Text, Texture } from 'pixi.js'
import { drawPlanet } from './planetTexture.js'
import { drawCreatureMini } from './pixelCreature.js'

const WIDTH = 640
const HEIGHT = 480
const PLANET_SIZE = 460
const ZONE_RADIUS = 26
const MAX_DOTS_PER_ZONE = 12
// Tamaño del marcador de un asentamiento según su etapa.
const MARKER_SIZES = { camp: 18, village: 24, town: 30 }

// onSelect: abrir un asentamiento. onPick: elegir un sitio (para mudarse). onTap: enseñar qué hay (zonas de animales).
// onHover: nombre del asentamiento bajo el ratón.
let planetCache = null
function paintPlanetOnce(canvas, planet) {
  const key = JSON.stringify(planet)
  if (planetCache?.key !== key) {
    const source = document.createElement('canvas')
    planetCache = { key, source, ...drawPlanet(source, planet, PLANET_SIZE * 2) }
  }
  canvas.width = planetCache.source.width
  canvas.height = planetCache.source.height
  canvas.getContext('2d').drawImage(planetCache.source, 0, 0)
  return planetCache
}

export async function createWorldRenderer(parentElement, { planet, species, animals }, initialState, { onSelect, onPick, onTap, onHover, reducedMotion = false }) {
  let calm = reducedMotion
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
  // Se pinta al doble de resolución para que siga nítido al acercar el zoom.
  // Pintarlo cuesta (en un portátil lento, un par de segundos), así que se guarda la imagen
  // y al volver de un asentamiento se reutiliza en vez de pintarlo otra vez.
  const { radius } = paintPlanetOnce(planetCanvas, planet)
  const PLANET_RADIUS = radius / 2
  const planetSprite = new Sprite(Texture.from(planetCanvas))
  planetSprite.anchor.set(0.5)
  planetSprite.scale.set(0.5)
  world.addChild(planetSprite)
  // Pulsar el planeta sirve para elegir un sitio (por ejemplo, adónde mudarse).
  let picking = false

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
  // La especie, en el mismo pixel art que en la aldea (aquí se suaviza un poco al reducirla).
  const speciesArt = drawCreatureMini(species)
  const speciesTexture = Texture.from(speciesArt.canvas)
  const markers = new Container()
  world.addChild(markers)
  const markerViews = new Map()

  function createMarker(settlement) {
    const marker = new Container()
    marker.position.set(settlement.x * PLANET_RADIUS, settlement.y * PLANET_RADIUS)
    const ring = new Graphics()
    const sprite = new Sprite(speciesTexture)
    sprite.anchor.set(0.5, speciesArt.anchorY)
    const label = new Text({
      text: '',
      // Más resolución para que el número se lea nítido con zoom.
      resolution: 3,
      style: { fill: '#f4ecd8', fontSize: 10, fontFamily: 'Nunito, system-ui, sans-serif', fontWeight: '700', stroke: { color: '#14121a', width: 3 } },
    })
    label.anchor.set(0.5, 0)
    label.y = 3
    marker.addChild(ring, sprite, label)
    marker.settlementId = settlement.id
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
        view.sprite.height = size
        view.sprite.width = (size * speciesArt.w) / speciesArt.h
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

  // ---------- Zoom, arrastrar y tocar ----------
  const MAX_ZOOM = 3
  const clampWorld = () => {
    const room = (PLANET_SIZE / 2) * (world.scale.x - 1) + 20 * (world.scale.x - 1)
    world.x = Math.min(WIDTH / 2 + room, Math.max(WIDTH / 2 - room, world.x))
    world.y = Math.min(HEIGHT / 2 + room, Math.max(HEIGHT / 2 - room, world.y))
  }
  function zoomAt(factor, px = WIDTH / 2, py = HEIGHT / 2) {
    const old = world.scale.x
    const next = Math.min(MAX_ZOOM, Math.max(1, old * factor))
    world.x = px - ((px - world.x) * next) / old
    world.y = py - ((py - world.y) * next) / old
    world.scale.set(next)
    clampWorld()
  }
  const toView = (e) => {
    const rect = app.canvas.getBoundingClientRect()
    return [((e.clientX - rect.left) * WIDTH) / rect.width, ((e.clientY - rect.top) * HEIGHT) / rect.height]
  }
  const onWheel = (e) => {
    e.preventDefault()
    zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, ...toView(e))
  }
  app.canvas.addEventListener('wheel', onWheel, { passive: false })

  // Lo que hay bajo un punto de la pantalla: un asentamiento, una zona de animales o el planeta.
  function thingAt(x, y) {
    const p = world.toLocal({ x, y })
    let best = null
    for (const view of markerViews.values()) {
      const d = Math.hypot(view.marker.x - p.x, view.marker.y - (p.y + 6))
      if (d < 16 / Math.sqrt(world.scale.x) + 4 && (!best || d < best.d)) best = { d, view }
    }
    if (best) return { kind: 'settlement', id: best.view.marker.settlementId }
    const zone = initialState.zones.findIndex((z) => Math.hypot(z.x * PLANET_RADIUS - p.x, z.y * PLANET_RADIUS - p.y) < ZONE_RADIUS)
    if (zone >= 0) return { kind: 'zone', index: zone }
    if (Math.hypot(p.x, p.y) < PLANET_RADIUS) return { kind: 'planet', x: p.x / PLANET_RADIUS, y: p.y / PLANET_RADIUS }
    return null
  }

  app.stage.eventMode = 'static'
  app.stage.hitArea = app.screen
  let drag = null
  app.stage.on('pointerdown', (e) => (drag = { x: e.global.x - world.x, y: e.global.y - world.y, startX: e.global.x, startY: e.global.y, moved: false }))
  app.stage.on('pointerupoutside', () => (drag = null))
  app.stage.on('pointerup', (e) => {
    const tapped = drag && !drag.moved
    drag = null
    if (!tapped) return
    const thing = thingAt(e.global.x, e.global.y)
    if (picking) {
      if (thing?.kind !== 'settlement' && thing) {
        const p = world.toLocal(e.global)
        onPick(p.x / PLANET_RADIUS, p.y / PLANET_RADIUS)
      }
      return
    }
    if (thing?.kind === 'settlement') onSelect(thing.id)
    else if (thing?.kind === 'zone') onTap?.({ kind: 'zone', index: thing.index, x: e.global.x, y: e.global.y })
    else onTap?.(null)
  })
  app.stage.on('pointermove', (e) => {
    if (drag) {
      if (Math.hypot(e.global.x - drag.startX, e.global.y - drag.startY) > 5) drag.moved = true
      if (drag.moved && world.scale.x > 1) {
        world.position.set(e.global.x - drag.x, e.global.y - drag.y)
        clampWorld()
      }
      return
    }
    const thing = thingAt(e.global.x, e.global.y)
    app.canvas.style.cursor = picking ? 'crosshair' : thing?.kind === 'settlement' || thing?.kind === 'zone' ? 'pointer' : 'default'
    onHover?.(thing?.kind === 'settlement' ? { id: thing.id, x: e.global.x, y: e.global.y } : null)
  })

  // Movimiento suave: los puntitos deambulan cerca de su sitio y las criaturas se balancean.
  let time = 0
  app.ticker.add((ticker) => {
    if (calm) return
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
    },
    zoomBy: (factor) => zoomAt(factor),
    setReducedMotion(value) {
      calm = value
    },
    destroy() {
      app.canvas.removeEventListener('wheel', onWheel)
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
