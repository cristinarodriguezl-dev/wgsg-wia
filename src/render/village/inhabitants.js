// Lo que hacen los habitantes y los animales: a dónde van, cuánto se quedan y en qué postura.
// Aquí no se dibuja nada; solo se mueven sobre las casillas (i, j).
import { MAP_SIZE } from '../settlementScene.js'
import { findPath } from '../pathfinding.js'

// Solo se ven unos pocos habitantes, cada uno con una tarea (no deambulan).
export const MAX_VISIBLE = 8

// layout y settlement son funciones, para leer siempre lo último (la aldea va creciendo).
export function createInhabitants({ layout, settlement, isWalkable }) {
  // ---------- Tareas de los habitantes ----------
  // Cada habitante visible tiene un papel. Su "guion" devuelve el siguiente paso:
  // ir a un sitio, quedarse un rato (con una postura) o meterse en casa.
  const randomHut = () => layout().huts[Math.floor(Math.random() * layout().huts.length)]
  const door = (h) => h.door
  const front = (spot) => spot.door
  const firePlace = (k) => {
    const angle = (k / 3) * Math.PI * 2 + 0.6
    return { i: layout().center.i + Math.cos(angle) * 1.1, j: layout().center.j + Math.sin(angle) * 1.1 }
  }
  const lookAt = (target) => ({ lookI: target.center?.i ?? target.i, lookJ: target.center?.j ?? target.j })

  // Va a casa, entra y se queda dentro un rato.
  // Sin casas espera un momento: así cada vuelta de una tarea avanza al menos un paso
  // y nunca se queda dando vueltas sin parar (eso colgaba la página).
  const goHome = function* () {
    if (!layout().huts.length) {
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
        for (;;) yield { wait: 30, pose: 'sit', ...lookAt(layout().center) }
      },
    // Sale de casa, saca agua del pozo y vuelve.
    water: () =>
      function* () {
        for (;;) {
          yield* goHome()
          if (layout().well) {
            yield { goto: front(layout().well) }
            yield { wait: 3 + Math.random() * 2, pose: 'work', ...lookAt(layout().well) }
          }
        }
      },
    // Va al altar a rezar.
    pray: () =>
      function* () {
        for (;;) {
          yield* goHome()
          if (layout().shrine) {
            yield { goto: front(layout().shrine) }
            yield { wait: 6 + Math.random() * 6, pose: 'pray', ...lookAt(layout().shrine) }
          } else {
            // Sin altar todavía: se acerca a charlar junto a la hoguera.
            yield { goto: { i: layout().center.i - 0.4, j: layout().center.j + 1.6 } }
            yield { wait: 4 + Math.random() * 3, pose: 'idle', ...lookAt(layout().center) }
          }
        }
      },
    // Trabaja un rato en un campo.
    field: () =>
      function* () {
        for (;;) {
          yield* goHome()
          if (layout().fields.length) {
            const f = layout().fields[Math.floor(Math.random() * layout().fields.length)]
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
          if (settlement().effects?.worship && layout().shrine) {
            yield { goto: { i: layout().shrine.i + 0.8, j: layout().shrine.j + 1 } }
            yield { wait: 6 + Math.random() * 6, pose: 'pray', ...lookAt(layout().shrine) }
            continue
          }
          yield { goto: { i: layout().center.i + 1.6, j: layout().center.j + 0.4 } }
          yield { wait: 4 + Math.random() * 3, pose: 'idle', ...lookAt(layout().center) }
        }
      },
  }
  // Orden en que aparecen según crece la población (como mucho MAX_VISIBLE).
  const ROLE_ORDER = [ROLES.fire(0), ROLES.water(), ROLES.fire(1), ROLES.field(), ROLES.pray(), ROLES.fire(2), ROLES.visit(), ROLES.field()]

  const villagers = []
  const animals = []

  function makeWalker(start, script, speed, info) {
    return { tile: { ...start }, script: script(), speed, info, path: null, wait: 0, pose: 'idle', visible: true, phase: Math.random() * 10, dir: { i: -1, j: 0 } }
  }

  // Avanza el guion de cada uno: andar por el camino, esperar con su postura o estar en casa.
  function nextStep(walker) {
    const step = walker.script.next().value
    if (!step) {
      walker.wait = 1
      return
    }
    walker.visible = !step.hide
    walker.pose = step.pose ?? 'idle'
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
    if (step.lookI !== undefined) walker.dir = { i: step.lookI - walker.tile.i, j: step.lookJ - walker.tile.j }
  }

  function move(walker, dt) {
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
        walker.dir = { i: di, j: dj }
      }
    } else if (walker.wait > 0) {
      walker.wait -= dt
    } else {
      nextStep(walker)
    }
  }

  return {
    villagers,
    animals,
    // Añade o quita habitantes hasta que haya "count". Devuelve los que se han quitado.
    setVisibleCount(count) {
      while (villagers.length < count) {
        const start = layout().huts.length ? door(randomHut()) : { ...layout().center, i: layout().center.i + 1 }
        villagers.push(makeWalker(start, ROLE_ORDER[villagers.length], 1.1, { kind: 'villager' }))
      }
      return villagers.splice(count)
    },
    // Presas pastando lejos de las casas y algún depredador en el borde.
    addAnimals(animal, role) {
      const predator = role === 'Depredador'
      const angle = Math.random() * Math.PI * 2
      const far = predator ? 20 : 13
      const home = { i: MAP_SIZE / 2 + Math.cos(angle) * far, j: MAP_SIZE / 2 + Math.sin(angle) * far }
      const pick = () => ({ i: home.i + (Math.random() - 0.5) * 6, j: home.j + (Math.random() - 0.5) * 6 })
      // Empiezan en una casilla por la que se pueda andar (si no la hay cerca, no salen).
      const start = () => Array.from({ length: 30 }, pick).find((p) => isWalkable(p.i, p.j))
      // Los animales sí pastan de un sitio a otro, despacio.
      const graze = function* () {
        for (;;) {
          yield { goto: pick() }
          yield { wait: 2 + Math.random() * 5, pose: 'idle' }
        }
      }
      const added = []
      for (let n = 0; n < (predator ? 1 : 4); n++) {
        const at = start()
        if (at) added.push(makeWalker(at, graze, predator ? 0.9 : 0.6, { kind: 'animal', name: animal.name }))
      }
      animals.push(...added)
      return added
    },
    step(dt) {
      for (const walker of villagers) move(walker, dt)
      for (const walker of animals) move(walker, dt)
    },
  }
}
