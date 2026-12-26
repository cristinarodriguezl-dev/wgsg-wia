// Vista de un asentamiento desde arriba en diagonal, al estilo de los juegos de construir ciudades:
// el terreno y las chozas pintados en un canvas grande, y encima los habitantes yendo de un
// sitio a otro. Se puede arrastrar para mirar alrededor.
import { Application, Container, Graphics, Sprite, Texture } from 'pixi.js'
import { drawCreatureMini } from './pixelCreature.js'
import { ART_SCALE, HOUSE_LOOKS, drawPixelHut, drawPixelShrine, drawPixelTemple, drawPixelWell, PIXEL_HUT, PIXEL_SHRINE, PIXEL_TEMPLE, PIXEL_WELL } from './pixelArt.js'
import {
  buildLayout,
  buildTerrain,
  CANVAS_H,
  CANVAS_W,
  drawBuildings,
  drawTerrain,
  MAP_SIZE,
  screenToTile,
  tileToScreen,
} from './settlementScene.js'
import { findPath } from './pathfinding.js'

const VIEW_W = 640
const VIEW_H = 480
// Solo se ven unos pocos habitantes, cada uno con una tarea (no deambulan).
const MAX_VISIBLE = 8

// onTap recibe qué has pulsado (una casa, un habitante, el suelo...) y dónde, para enseñar su bocadillo.
export async function createSettlementRenderer(parentElement, { settlement, species, planet, nearbyAnimals, onTap, reducedMotion = false }) {
  let calm = reducedMotion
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
  // Zoom: no se puede alejar tanto que se vea el borde del mapa.
  const MIN_ZOOM = Math.max(0.6, VIEW_W / CANVAS_W, VIEW_H / CANVAS_H)
  const MAX_ZOOM = 2.5
  const clampMap = () => {
    map.x = Math.min(0, Math.max(VIEW_W - CANVAS_W * map.scale.x, map.x))
    map.y = Math.min(0, Math.max(VIEW_H - CANVAS_H * map.scale.y, map.y))
  }
  map.position.set(VIEW_W / 2 - plaza.x, VIEW_H / 2 - plaza.y)
  clampMap()

  // Acerca o aleja manteniendo quieto el punto (px, py) de la pantalla.
  function zoomAt(factor, px = VIEW_W / 2, py = VIEW_H / 2) {
    const old = map.scale.x
    const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, old * factor))
    map.x = px - ((px - map.x) * next) / old
    map.y = py - ((py - map.y) * next) / old
    map.scale.set(next)
    clampMap()
  }
  const onWheel = (e) => {
    e.preventDefault()
    const rect = app.canvas.getBoundingClientRect()
    zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, ((e.clientX - rect.left) * VIEW_W) / rect.width, ((e.clientY - rect.top) * VIEW_H) / rect.height)
  }
  app.canvas.addEventListener('wheel', onWheel, { passive: false })

  // Arrastrar mueve la vista; pulsar sin arrastrar es "tocar" lo que haya debajo.
  app.stage.eventMode = 'static'
  app.stage.hitArea = app.screen
  let drag = null
  app.stage.on('pointerdown', (e) => (drag = { x: e.global.x - map.x, y: e.global.y - map.y, startX: e.global.x, startY: e.global.y, moved: false }))
  app.stage.on('pointerup', (e) => {
    if (drag && !drag.moved) handleTap(e.global.x, e.global.y)
    drag = null
  })
  app.stage.on('pointerupoutside', () => (drag = null))
  app.stage.on('pointermove', (e) => {
    if (!drag) return
    if (Math.hypot(e.global.x - drag.startX, e.global.y - drag.startY) > 5) drag.moved = true
    if (!drag.moved) return
    map.position.set(e.global.x - drag.x, e.global.y - drag.y)
    clampMap()
  })
  app.canvas.style.cursor = 'grab'

  // Casas: cada una es un sprite aparte, ordenado por profundidad junto a los habitantes,
  // así tapa a quien pasa por detrás.
  // Los dibujos en pixel art se muestran sin suavizar ("nearest") para que los píxeles sigan nítidos.
  const pixelTexture = (canvas) => {
    const texture = Texture.from(canvas)
    texture.source.scaleMode = 'nearest'
    return texture
  }
  // Coloca un dibujo de pixel art con su tamaño real (1 píxel del mapa por píxel de dibujo).
  const placeArt = (sprite, art) => {
    sprite.width = art.w * ART_SCALE
    sprite.height = art.h * ART_SCALE
    sprite.anchor.set(art.anchorX / art.w, art.anchorY / art.h)
  }
  const hutTextures = Array.from({ length: HOUSE_LOOKS }, (_, v) => pixelTexture(drawPixelHut(v)))
  const wellTexture = pixelTexture(drawPixelWell())
  const shrineTexture = pixelTexture(drawPixelShrine())
  const templeTexture = pixelTexture(drawPixelTemple())
  let current = settlement
  let hutSprites = []
  let blocked = new Uint8Array(MAP_SIZE * MAP_SIZE)
  function placeHuts() {
    hutSprites.forEach((sprite) => actors.removeChild(sprite))
    blocked = new Uint8Array(MAP_SIZE * MAP_SIZE)
    tiles.forEach((t, k) => {
      if (t.type === 'water' || t.type === 'ice' || t.type === 'rock') blocked[k] = 1
    })
    // Cada edificio se pone en el centro de lo que ocupa en el suelo, y todas esas casillas
    // quedan bloqueadas para andar (solo se rodean).
    const place = (spot, texture, art, info) => {
      for (let a = 0; a < spot.size; a++) for (let b = 0; b < spot.size; b++) blocked[(spot.j - b) * MAP_SIZE + spot.i - a] = 1
      const sprite = new Sprite(texture)
      sprite.info = info
      placeArt(sprite, art)
      const p = tileToScreen(spot.center.i, spot.center.j)
      sprite.position.set(p.x, p.y)
      // Orden de dibujo: por la fila de delante del edificio, así tapa a quien pasa por detrás
      // y quien pasa por delante lo tapa a él.
      sprite.zIndex = tileToScreen(spot.i, spot.j).y - 1
      actors.addChild(sprite)
      return sprite
    }
    // Cada casa tiene su aspecto fijo (forma y colores), elegido al colocarla.
    hutSprites = layout.huts.map((h) => place(h, hutTextures[h.look % HOUSE_LOOKS], PIXEL_HUT, { kind: 'hut' }))
    if (layout.well) hutSprites.push(place(layout.well, wellTexture, PIXEL_WELL, { kind: 'well' }))
    if (layout.shrine) hutSprites.push(place(layout.shrine, shrineTexture, PIXEL_SHRINE, { kind: 'shrine' }))
    if (layout.temple) {
      const sprite = place(layout.temple, templeTexture, PIXEL_TEMPLE, { kind: 'temple', built: Boolean(current.temple) })
      // Mientras lo construyen se ve a medias.
      sprite.alpha = current.temple ? 1 : 0.45
      hutSprites.push(sprite)
    }
  }
  placeHuts()

  const isWalkable = (i, j) => {
    const ri = Math.round(i)
    const rj = Math.round(j)
    return ri >= 0 && rj >= 0 && ri < MAP_SIZE && rj < MAP_SIZE && !blocked[rj * MAP_SIZE + ri]
  }

  // ---------- Tareas de los habitantes ----------
  // Cada habitante visible tiene un papel. Su "guion" devuelve el siguiente paso:
  // ir a un sitio, quedarse un rato (con una postura) o meterse en casa.
  const randomHut = () => layout.huts[Math.floor(Math.random() * layout.huts.length)]
  const door = (h) => h.door
  const front = (spot) => spot.door
  const firePlace = (k) => {
    const angle = (k / 3) * Math.PI * 2 + 0.6
    return { i: layout.center.i + Math.cos(angle) * 1.1, j: layout.center.j + Math.sin(angle) * 1.1 }
  }
  const lookAt = (target) => ({ lookI: target.center?.i ?? target.i, lookJ: target.center?.j ?? target.j })

  // Va a casa, entra y se queda dentro un rato.
  // Sin casas espera un momento: así cada vuelta de una tarea avanza al menos un paso
  // y nunca se queda dando vueltas sin parar (eso colgaba la página).
  const goHome = function* () {
    if (!layout.huts.length) {
      yield { wait: 3 + Math.random() * 3, pose: 'idle' }
      return
    }
    yield { goto: door(randomHut()) }
    yield { hide: 3 + Math.random() * 6 }
  }

  const ROLES = {
    // Sentado junto a la hoguera, mirando al fuego.
    fire: (k) =>
      function* () {
        const spot = firePlace(k)
        yield { place: spot }
        for (;;) yield { wait: 30, pose: 'sit', ...lookAt(layout.center) }
      },
    // Sale de casa, saca agua del pozo y vuelve.
    water: () =>
      function* () {
        for (;;) {
          yield* goHome()
          if (layout.well) {
            yield { goto: front(layout.well) }
            yield { wait: 3 + Math.random() * 2, pose: 'work', ...lookAt(layout.well) }
          }
        }
      },
    // Va al altar a rezar.
    pray: () =>
      function* () {
        for (;;) {
          yield* goHome()
          if (layout.shrine) {
            yield { goto: front(layout.shrine) }
            yield { wait: 6 + Math.random() * 6, pose: 'pray', ...lookAt(layout.shrine) }
          } else {
            // Sin altar todavía: se acerca a charlar junto a la hoguera.
            yield { goto: { i: layout.center.i - 0.4, j: layout.center.j + 1.6 } }
            yield { wait: 4 + Math.random() * 3, pose: 'idle', ...lookAt(layout.center) }
          }
        }
      },
    // Trabaja un rato en un campo.
    field: () =>
      function* () {
        for (;;) {
          yield* goHome()
          if (layout.fields.length) {
            const f = layout.fields[Math.floor(Math.random() * layout.fields.length)]
            yield { goto: { i: f.i + 0.2 + Math.random() * 0.6, j: f.j + 0.2 + Math.random() * 0.6 } }
            yield { wait: 8 + Math.random() * 6, pose: 'work' }
          }
        }
      },
    // Se acerca un momento a la hoguera y vuelve a otra casa (o va a rezar si les pediste más adoración).
    visit: () =>
      function* () {
        for (;;) {
          yield* goHome()
          if (current.effects?.worship && layout.shrine) {
            yield { goto: { i: layout.shrine.i + 0.8, j: layout.shrine.j + 1 } }
            yield { wait: 6 + Math.random() * 6, pose: 'pray', ...lookAt(layout.shrine) }
            continue
          }
          yield { goto: { i: layout.center.i + 1.6, j: layout.center.j + 0.4 } }
          yield { wait: 4 + Math.random() * 3, pose: 'idle', ...lookAt(layout.center) }
        }
      },
  }
  // Orden en que aparecen según crece la población (como mucho MAX_VISIBLE).
  const ROLE_ORDER = [ROLES.fire(0), ROLES.water(), ROLES.fire(1), ROLES.field(), ROLES.pray(), ROLES.fire(2), ROLES.visit(), ROLES.field()]

  function makeWalker(look, start, script, speed) {
    const sprite = new Sprite(look.texture)
    sprite.anchor.set(0.5, look.anchorY)
    sprite.baseW = look.w
    sprite.baseH = look.h
    sprite.tile = { ...start }
    sprite.script = script()
    sprite.speed = speed
    sprite.path = null
    sprite.wait = 0
    sprite.pose = 'idle'
    sprite.phase = Math.random() * 10
    actors.addChild(sprite)
    return sprite
  }

  // Aspecto en pixel art: textura y tamaño en el mapa.
  const pixelLook = (creature) => {
    const art = drawCreatureMini(creature)
    return { texture: pixelTexture(art.canvas), w: art.w, h: art.h, anchorY: art.anchorY }
  }
  const speciesLook = pixelLook(species)
  const villagers = []
  function setVisibleCount(count) {
    while (villagers.length < count) {
      const start = layout.huts.length ? door(randomHut()) : { ...layout.center, i: layout.center.i + 1 }
      const walker = makeWalker(speciesLook, start, ROLE_ORDER[villagers.length], 1.1)
      walker.info = { kind: 'villager' }
      villagers.push(walker)
    }
    while (villagers.length > count) actors.removeChild(villagers.pop())
  }

  // Animales cercanos: presas pastando lejos de las chozas y algún depredador en el borde.
  const animals = []
  for (const { animal, role } of nearbyAnimals) {
    const look = pixelLook(animal)
    const predator = role === 'Depredador'
    const angle = Math.random() * Math.PI * 2
    const home = { i: MAP_SIZE / 2 + Math.cos(angle) * (predator ? 20 : 13), j: MAP_SIZE / 2 + Math.sin(angle) * (predator ? 20 : 13) }
    const pick = () => ({ i: home.i + (Math.random() - 0.5) * 6, j: home.j + (Math.random() - 0.5) * 6 })
    // Los animales sí pastan de un sitio a otro, despacio.
    const graze = function* () {
      for (;;) {
        yield { goto: pick() }
        yield { wait: 2 + Math.random() * 5, pose: 'idle' }
      }
    }
    for (let n = 0; n < (predator ? 1 : 4); n++) {
      const walker = makeWalker(look, pick(), graze, predator ? 0.9 : 0.6)
      walker.info = { kind: 'animal', name: animal.name }
      animals.push(walker)
    }
  }

  function update(next) {
    const templeDone = current.temple !== next.temple
    current = next
    setVisibleCount(Math.min(next.population, MAX_VISIBLE))
    updateWeather(next)
    // Si ahora caben más (o menos) chozas o campos, o aparece el altar o el templo, se vuelve a pintar el lugar.
    const nextLayout = buildLayout(tiles, next)
    const changed =
      nextLayout.huts.length !== layout.huts.length ||
      nextLayout.fields.length !== layout.fields.length ||
      Boolean(nextLayout.shrine) !== Boolean(layout.shrine) ||
      Boolean(nextLayout.temple) !== Boolean(layout.temple) ||
      templeDone
    if (changed) {
      layout = nextLayout
      placeHuts()
      drawBuildings(buildingsCanvas, layout)
      buildingsTexture.source.update()
    }
  }
  // ---------- Tiempo: lluvia, sol, sequía y rayos ----------
  const weather = new Container()
  weather.eventMode = 'none'
  const tint = new Graphics().rect(0, 0, VIEW_W, VIEW_H).fill('#ffffff')
  tint.alpha = 0
  const drops = Array.from({ length: 90 }, () => {
    const drop = new Graphics().moveTo(0, 0).lineTo(-2, 9).stroke({ width: 1, color: '#c9dcf2', alpha: 0.55 })
    drop.position.set(Math.random() * VIEW_W, Math.random() * VIEW_H)
    drop.speed = 380 + Math.random() * 160
    return drop
  })
  const rain = new Container()
  rain.addChild(...drops)
  const flash = new Graphics().rect(0, 0, VIEW_W, VIEW_H).fill('#ffffff')
  flash.alpha = 0
  const bolt = new Graphics()
  weather.addChild(tint, rain, bolt, flash)
  app.stage.addChild(weather)
  let lastStrike = settlement.strikeTick ?? 0
  let strikeTime = 0

  function updateWeather(next) {
    const e = next.effects ?? {}
    rain.visible = Boolean(e.rain || e.flood)
    const look = e.flood ? ['#1d2a44', 0.28] : e.rain ? ['#2a3a5a', 0.18] : e.drought ? ['#d9a050', 0.2] : e.sun ? ['#ffd88a', 0.1] : ['#ffffff', 0]
    tint.tint = look[0]
    tint.alpha = look[1]
    if ((next.strikeTick ?? 0) !== lastStrike) {
      lastStrike = next.strikeTick
      strikeTime = 0.6
      // Un zigzag desde arriba hasta la plaza.
      const target = tileToScreen(layout.center.i + 1, layout.center.j - 1)
      const x = target.x + map.x
      const y = target.y + map.y
      bolt.clear().moveTo(x + 30, 0)
      for (let n = 1; n <= 6; n++) bolt.lineTo(x + 30 - (30 * n) / 6 + (n % 2 ? 12 : -10), (y * n) / 6)
      bolt.lineTo(x, y).stroke({ width: 3, color: '#fffbe8' })
    }
  }

  app.ticker.add((ticker) => {
    const dt = Math.min(0.1, ticker.deltaMS / 1000)
    if (rain.visible && !calm) {
      for (const drop of drops) {
        drop.y += drop.speed * dt
        drop.x -= drop.speed * dt * 0.2
        if (drop.y > VIEW_H) {
          drop.y = -10
          drop.x = Math.random() * (VIEW_W + 60)
        }
      }
    }
    strikeTime = calm ? 0 : Math.max(0, strikeTime - dt)
    flash.alpha = strikeTime > 0.45 ? 0.7 : strikeTime * 0.4
    bolt.alpha = strikeTime > 0.2 ? 1 : strikeTime * 5
  })

  // ---------- Tocar cosas ----------
  // Se mira de lo más cercano a lo más lejano: primero quien camina, luego los edificios y al final el suelo.
  function hits(sprite, x, y, shrink) {
    if (!sprite.visible) return false
    const b = sprite.getBounds()
    const padX = b.width * shrink
    return x > b.x + padX && x < b.x + b.width - padX && y > b.y + b.height * shrink && y < b.y + b.height
  }
  function handleTap(x, y) {
    const walkers = [...villagers, ...animals].filter((w) => w.visible).sort((a, b) => b.zIndex - a.zIndex)
    const walker = walkers.find((w) => hits(w, x, y, 0.1))
    if (walker) return onTap?.({ ...walker.info, x, y })
    const building = [...hutSprites].sort((a, b) => b.zIndex - a.zIndex).find((sprite) => hits(sprite, x, y, 0.22))
    if (building) return onTap?.({ ...building.info, x, y })
    const tile = screenToTile((x - map.x) / map.scale.x, (y - map.y) / map.scale.y)
    if (Math.abs(tile.i - layout.center.i) <= 1 && Math.abs(tile.j - layout.center.j) <= 1) return onTap?.({ kind: 'campfire', x, y })
    if (layout.fields.some((f) => tile.i >= f.i && tile.i <= f.i + 1 && tile.j >= f.j && tile.j <= f.j + 1)) return onTap?.({ kind: 'field', x, y })
    const t = tiles[tile.j * MAP_SIZE + tile.i]
    if (!t) return onTap?.({ kind: 'none', x, y })
    const cleared = Math.max(Math.abs(tile.i - layout.center.i), Math.abs(tile.j - layout.center.j)) <= 13
    onTap?.({ kind: 'terrain', terrain: t.type === 'forest' && cleared ? 'grass' : t.type, x, y })
  }

  update(settlement)

  // Avanza el guion de cada uno: andar por el camino, esperar con su postura o estar en casa.
  function nextStep(walker) {
    const step = walker.script.next().value
    if (!step) {
      walker.wait = 1
      return
    }
    walker.visible = !step.hide
    walker.pose = step.pose ?? 'idle'
    walker.look = step.lookI !== undefined ? { i: step.lookI, j: step.lookJ } : null
    if (step.place) {
      walker.tile = { ...step.place }
      walker.wait = 0.01
    } else if (step.goto) {
      const path = isWalkable(step.goto.i, step.goto.j) ? findPath(walker.tile, step.goto, isWalkable, MAP_SIZE) : null
      if (path) walker.path = path
      else walker.wait = 1
    } else {
      walker.wait = step.wait ?? step.hide ?? 1
    }
  }

  app.ticker.add((ticker) => {
    const dt = Math.min(0.1, ticker.deltaMS / 1000)
    for (const walker of [...villagers, ...animals]) {
      walker.phase += dt
      if (walker.path) {
        const next = walker.path[0]
        const di = next.i - walker.tile.i
        const dj = next.j - walker.tile.j
        const d = Math.hypot(di, dj)
        const step = walker.speed * dt
        if (d <= step) {
          walker.tile.i = next.i
          walker.tile.j = next.j
          walker.path.shift()
          if (!walker.path.length) walker.path = null
        } else {
          walker.tile.i += (di / d) * step
          walker.tile.j += (dj / d) * step
          // En pantalla, avanzar en i va a la derecha y avanzar en j a la izquierda.
          if (Math.abs(di - dj) > 0.01) walker.facing = di - dj > 0 ? 1 : -1
        }
      } else if (walker.wait > 0) {
        walker.wait -= dt
      } else {
        nextStep(walker)
      }
      if (walker.look && !walker.path) {
        const di = walker.look.i - walker.tile.i
        const dj = walker.look.j - walker.tile.j
        if (Math.abs(di - dj) > 0.05) walker.facing = di - dj > 0 ? 1 : -1
      }
      const p = tileToScreen(walker.tile.i, walker.tile.j)
      // Posturas: andar da saltitos; trabajar, un vaivén rápido; rezar, inclinarse despacio; sentado, más bajito.
      let lift = 0
      let squash = 1
      let tilt = 0
      if (calm) lift = 0
      // Los saltitos van de píxel en píxel del dibujo, para no romper el pixel art.
      else if (walker.path) lift = Math.round(Math.abs(Math.sin(walker.phase * 8)) * 2) * ART_SCALE
      else if (walker.pose === 'work') lift = Math.abs(Math.sin(walker.phase * 5)) * 1.2
      else if (walker.pose === 'pray') tilt = (0.15 + Math.sin(walker.phase * 1.5) * 0.12) * (walker.facing === 1 ? 1 : -1)
      else if (walker.pose === 'sit') squash = 0.88 + Math.sin(walker.phase * 1.2) * 0.01
      // Posición redondeada a píxeles enteros para que el pixel art no tiemble.
      walker.position.set(Math.round(p.x), Math.round(p.y - lift))
      walker.rotation = tilt
      walker.height = walker.baseH * squash
      walker.width = walker.baseW
      // Las imágenes miran a la izquierda: se voltean al mirar a la derecha.
      walker.scale.x = Math.abs(walker.scale.x) * (walker.facing === 1 ? -1 : 1)
      walker.zIndex = p.y + 0.5
    }
  })

  parentElement.appendChild(app.canvas)

  return {
    update,
    zoomBy: (factor) => zoomAt(factor),
    // Sin destellos ni saltitos: para quien se marea o le molestan las animaciones.
    setReducedMotion(value) {
      calm = value
    },
    destroy() {
      app.canvas.removeEventListener('wheel', onWheel)
      app.destroy(true, { children: true })
    },
  }
}
