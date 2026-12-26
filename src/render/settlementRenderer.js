// Vista de un asentamiento en 3D pixelado (three.js): monta la escena con lo que hay en village/,
// la actualiza cuando la aldea crece o cambia el tiempo, y atiende al ratón, los dedos y el teclado.
import * as THREE from 'three'
import { buildLayout, buildTerrain, MAP_SIZE, terrainReader } from './settlementScene.js'
import { creatureArt } from './pixelCreature.js'
import { Batch, BOX, matrix, seededRandom } from './village/geometry.js'
import { campfire, field, garland, house, HOUSE_LOOKS, rock, shrine, shrub, temple, TREES, well } from './village/models.js'
import { createGround, isLand, readScenery } from './village/ground.js'
import { createSea, createSky } from './village/sky.js'
import { createPixelPass } from './village/pixelPass.js'
import { createSpriteFactory } from './village/creatureSprites.js'
import { createInhabitants, MAX_VISIBLE } from './village/inhabitants.js'

const PIXEL = 2 // cada píxel del dibujo ocupa 2 x 2 de la pantalla
const MAX_ROWS = 240 // píxeles del lado corto, como mucho: en una ventana grande cada píxel ocupa más, para no cargar el dispositivo
const FRAME_MS = 31 // unas 30 imágenes por segundo: para este aspecto sobra y el portátil descansa

const HOUSE_SIZE = 0.78 // escala para que cada edificio quepa en sus casillas
const TEMPLE_SIZE = 0.64
const VILLAGER_HEIGHT = 0.62 // alto en casillas (una casa mide casi 2)
const ANIMAL_HEIGHT = { 'moss-deer': 0.72, stalker: 0.68, lantern: 0.46 }

const MIN_DISTANCE = 8
const MAX_DISTANCE = 36
const MAX_PAN = 15 // casillas que se puede alejar la vista de la plaza
const SWAY = 0.5 // cuánto gira sola la cámara a cada lado
const TREE_LIMIT = 700

// Luz de cada momento: de noche normalmente; los milagros la cambian.
// sky/ground: luz de ambiente · main: luz principal · day: 0 noche, 1 día · glow: fuerza de los faroles
const MOODS = {
  night: { sky: '#a9b8f0', ground: '#54382c', ambient: 1.75, main: '#ffe9c4', light: 2.5, day: 0, glow: 1 },
  sun: { sky: '#dfeaff', ground: '#8a7a50', ambient: 2.2, main: '#fff1c8', light: 4, day: 1, glow: 0.35 },
  drought: { sky: '#ffdca8', ground: '#a0703c', ambient: 2, main: '#ffc070', light: 4.2, day: 1, glow: 0.35 },
  rain: { sky: '#8fa0d8', ground: '#40364a', ambient: 1.7, main: '#b9c4e6', light: 1.4, day: 0, glow: 1 },
  flood: { sky: '#7488c8', ground: '#30304a', ambient: 1.5, main: '#9fb0dc', light: 1, day: 0, glow: 1 },
}
const moodOf = (effects = {}) => ['flood', 'rain', 'drought', 'sun'].find((name) => effects[name]) ?? 'night'

const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

// Medidas para una ventana de width x height píxeles de pantalla (en el ordenador, 640 x 480).
// w y h: píxeles del dibujo · pixel: cuánto ocupa cada uno · width y height: lo que ocupa el dibujo entero.
function measure(width, height) {
  const pixel = Math.max(PIXEL, Math.min(width, height) / MAX_ROWS)
  const w = Math.max(1, Math.ceil(width / pixel))
  const h = Math.max(1, Math.ceil(height / pixel))
  return { w, h, pixel, width: w * pixel, height: h * pixel }
}

// onTap recibe qué has pulsado (una casa, un habitante, el suelo...) y dónde, para enseñar su bocadillo.
export function createSettlementRenderer(parentElement, { settlement, species, planet, nearbyAnimals, onTap, reducedMotion = false, autoRotate = false }) {
  let calm = reducedMotion
  let turning = autoRotate
  let current = settlement
  const seed = settlement.id * 7919 + (planet.seed ?? 1)

  let size = measure(parentElement.clientWidth, parentElement.clientHeight)
  const canvas = document.createElement('canvas')
  canvas.className = 'village-canvas pixelated'
  canvas.tabIndex = 0
  canvas.setAttribute('role', 'application')
  canvas.setAttribute('aria-label', 'Vista del asentamiento. Flechas para moverte, Q y E para girar, más y menos para acercar o alejar.')
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.BasicShadowMap
  renderer.shadowMap.autoUpdate = false // las sombras solo se calculan cuando cambia algo que no se mueve

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(36, size.w / size.h, 0.5, 300)
  const pass = createPixelPass(size.w, size.h, camera)
  const rows = { value: size.h } // alto del dibujo, para los resplandores
  const spriteScreen = new THREE.Vector2(size.w, size.h)
  function applySize() {
    renderer.setSize(size.w, size.h, false)
    canvas.style.width = `${size.width}px`
    canvas.style.height = `${size.height}px`
    camera.aspect = size.w / size.h
    camera.updateProjectionMatrix()
    pass.resize(size.w, size.h)
    rows.value = size.h
    spriteScreen.set(size.w, size.h)
  }
  applySize()
  const time = { value: 0 }
  const day = { value: 0 }
  const garbage = [] // geometrías y materiales que hay que liberar al salir
  const keep = (thing) => {
    garbage.push(thing)
    return thing
  }

  // ---------- Terreno ----------
  const readTile = terrainReader(settlement, planet)
  const tiles = buildTerrain(readTile)
  const scenery = readScenery(tiles, readTile)
  let layout = buildLayout(tiles, settlement)
  const center = layout.center
  const ground = createGround(scenery, seed)
  const sky = createSky(time, day)
  scene.add(sky, createSea(scenery, time, day), ground.mesh)

  const solidMaterial = keep(new THREE.MeshLambertMaterial({ vertexColors: true }))
  const glowMaterial = keep(new THREE.MeshBasicMaterial({ vertexColors: true }))
  // Los farolillos se mecen: la tarjeta gráfica mueve un poco cada punto según la hora.
  const swayMaterial = keep(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }))
  swayMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.time = time
    shader.vertexShader = `uniform float time;\n${shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n transformed += vec3(sin(time*1.7+position.z*1.3), .3*sin(time*2.3+position.x*2.), cos(time*1.4+position.x*1.3))*.03;',
    )}`
  }
  scatterNature()

  // Árboles, rocas y matas: pocos modelos repetidos muchas veces.
  function scatterNature() {
    const random = seededRandom(seed)
    const kinds = new Map()
    const place = (name, x, z, size, turn = random.range(0, 6)) => {
      if (!kinds.has(name)) kinds.set(name, [])
      kinds.get(name).push(matrix(x, 0, z, size, size * random.range(0.9, 1.15), size, 0, turn))
    }
    // De cerca a lejos, para que si se llega al límite falten los del fondo.
    const near = scenery.all.map((t) => ({ t, d: Math.hypot(t.i - center.i, t.j - center.j) })).sort((a, b) => a.d - b.d)
    let trees = 0
    for (const { t } of near) {
      const x = t.i + random.range(-0.3, 0.3)
      const z = t.j + random.range(-0.3, 0.3)
      if (!isLand(t)) continue
      // Rocas en la orilla, que tapan el corte entre la tierra y el mar.
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (scenery.at(t.i + a, t.j + b)?.type !== 'water' || t.type === 'ice') continue
        for (let n = 0; n < 2; n++) {
          const along = random.range(-0.5, 0.5)
          if (!kinds.has('shore')) kinds.set('shore', [])
          kinds.get('shore').push(matrix(t.i + a * 0.52 + b * along, -0.42, t.j + b * 0.52 + a * along, 0.62, random.range(0.55, 0.95), 0.62, 0, random.range(0, 6)))
        }
      }
      // En el claro de la aldea no hay árboles (se han talado), para que no tapen a los habitantes.
      const cleared = isCleared(t.i, t.j)
      const chance = t.type === 'forest' ? 0.85 : t.type === 'grass' ? 0.03 + t.fertility * 0.05 : t.type === 'snow' ? 0.06 : 0
      if (!cleared && trees < TREE_LIMIT && random() < chance) {
        trees++
        const cold = t.temp < 0.28
        place(cold ? 'pine' : random() < 0.2 ? 'cypress' : `leafy${random() < 0.5 ? 1 : 2}`, x, z, random.range(0.8, 1.2))
      } else if (t.type === 'rock' ? random() < 0.35 : !cleared && random() < 0.015) place('rock', x, z, random.range(0.4, 1))
      else if (!cleared && t.type === 'grass' && random() < 0.08) place('shrub', x, z, random.range(0.8, 1.3))
    }
    const models = {
      pine: TREES.snowyPine(1), cypress: TREES.cypress(2), leafy1: TREES.leafy(3), leafy2: TREES.leafy(4),
      rock: rock(5, ['#7a7478', '#6d6a72']), shore: rock(6, ['#6d6a72', '#7a5a48']), shrub: shrub(7),
    }
    for (const [name, list] of kinds) {
      const mesh = keep(new THREE.InstancedMesh(keep(models[name].solid.geometry()), solidMaterial, list.length))
      list.forEach((m, n) => mesh.setMatrixAt(n, m))
      mesh.castShadow = mesh.receiveShadow = true
      mesh.frustumCulled = false
      scene.add(mesh)
    }
  }
  function isCleared(i, j) {
    return Math.max(Math.abs(i - center.i), Math.abs(j - center.j)) <= 13
  }

  // ---------- Luces ----------
  const ambient = new THREE.HemisphereLight('#a9b8f0', '#54382c', 1.75)
  const main = new THREE.DirectionalLight('#ffe9c4', 2.5)
  main.position.set(center.i - 9, 26, center.j + 18)
  main.target.position.set(center.i, 0, center.j)
  main.castShadow = true
  main.shadow.mapSize.set(2048, 2048)
  main.shadow.normalBias = 0.05
  Object.assign(main.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 70 })
  const fireLight = new THREE.PointLight('#ff9a3c', 8, 7, 1.6)
  fireLight.position.set(center.i, 0.9, center.j)
  const templeLight = new THREE.PointLight('#ffb648', 0, 4, 1.6)
  scene.add(ambient, main, main.target, fireLight, templeLight)

  // ---------- Edificios ----------
  const houseModels = new Map() // cada aspecto de casa se construye una sola vez
  const modelFor = (look) => {
    const k = look % HOUSE_LOOKS
    if (!houseModels.has(k)) houseModels.set(k, house(k))
    return houseModels.get(k)
  }
  const village = [new THREE.Mesh(), new THREE.Mesh(), new THREE.Mesh()]
  village.forEach((mesh, n) => {
    mesh.material = [solidMaterial, glowMaterial, swayMaterial][n]
    mesh.frustumCulled = false
    scene.add(mesh)
  })
  village[0].castShadow = village[0].receiveShadow = true
  let tappable = [] // cajas de los edificios, para saber cuál se pulsa
  let blocked = new Uint8Array(MAP_SIZE * MAP_SIZE)
  let chimneys = []

  // Resplandores: puntos que aclaran lo que tienen detrás. Se queda el más fuerte en vez de sumarse,
  // así muchos farolillos juntos no queman la imagen.
  const glowStrength = { value: 1 }
  const halos = new THREE.Points(
    new THREE.BufferGeometry(),
    keep(
      new THREE.ShaderMaterial({
        uniforms: { time, strength: glowStrength, rows },
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendEquation: THREE.MaxEquation,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        vertexShader: `attribute vec3 data; varying vec3 v; uniform float rows; void main(){ v=data; vec4 m=modelViewMatrix*vec4(position,1.); m.z+=.2;
          gl_Position=projectionMatrix*m; gl_PointSize=min(300.,data.x*projectionMatrix[1][1]*rows/-m.z); }`,
        fragmentShader: `varying vec3 v; uniform float time, strength; void main(){ float r=length(gl_PointCoord-.5)*2., k=max(0.,1.-r); k*=k;
          gl_FragColor=vec4(vec3(1.,.52,.16)*k*v.y*strength*(1.+.1*sin(time*7.+v.z)),1.); }`,
      }),
    ),
  )
  halos.frustumCulled = false
  halos.renderOrder = 2
  scene.add(halos)

  function buildVillage() {
    const solid = new Batch()
    const glow = new Batch()
    const sway = new Batch()
    const points = []
    chimneys = []
    tappable = []
    blocked = new Uint8Array(MAP_SIZE * MAP_SIZE)
    tiles.forEach((t, k) => {
      if (t.type === 'water' || t.type === 'ice' || t.type === 'rock') blocked[k] = 1
    })
    const put = (model, x, z, size) => {
      solid.stamp(model.solid, x, 0, z, size)
      glow.stamp(model.glow, x, 0, z, size)
      sway.stamp(model.sway, x, 0, z, size)
      for (const [a, b, c, r, k] of model.halos) points.push([x + a * size, b * size, z + c * size, r * size, k])
      for (const [a, b, c] of model.smoke) chimneys.push([x + a * size, b * size, z + c * size])
    }
    // Cada edificio va en el centro de lo que ocupa en el suelo, y esas casillas quedan
    // bloqueadas para andar (solo se rodean).
    const build = (spot, model, size, info, height) => {
      for (let a = 0; a < spot.size; a++) for (let b = 0; b < spot.size; b++) blocked[(spot.j - b) * MAP_SIZE + spot.i - a] = 1
      const { i, j } = spot.center
      put(model, i, j, size)
      const half = spot.size / 2
      tappable.push({ info, box: new THREE.Box3(new THREE.Vector3(i - half, 0, j - half), new THREE.Vector3(i + half, height, j + half)) })
    }
    for (const h of layout.huts) build(h, modelFor(h.look), HOUSE_SIZE, { kind: 'hut' }, 1.5)
    if (layout.well) build(layout.well, well(), 0.72, { kind: 'well' }, 1.2)
    if (layout.shrine) build(layout.shrine, shrine(), 0.75, { kind: 'shrine' }, 1.1)
    const done = Boolean(current.temple)
    if (layout.temple) {
      build(layout.temple, temple(done), TEMPLE_SIZE, { kind: 'temple', built: done }, 2.4)
      templeLight.position.set(layout.temple.center.i, 1, layout.temple.center.j + 1.4)
    }
    templeLight.userData.on = Boolean(layout.temple && done)
    layout.fields.forEach((f, n) => put(field(20 + n), f.i + 0.5, f.j + 0.5, 1))
    put(campfire(), center.i, center.j, 1)
    if (current.stage !== 'camp') put(garland(), center.i, center.j, 1)

    ;[solid, glow, sway].forEach((batch, n) => {
      village[n].geometry.dispose()
      village[n].geometry = batch.geometry()
    })
    halos.geometry.dispose()
    halos.geometry = new THREE.BufferGeometry()
    halos.geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flatMap((p) => p.slice(0, 3)), 3))
    halos.geometry.setAttribute('data', new THREE.Float32BufferAttribute(points.flatMap((p, n) => [p[3], p[4], n * 2.1]), 3))
    ground.paintLayout(layout)
    renderer.shadowMap.needsUpdate = true
  }

  // ---------- Fuego, chispas y humo ----------
  const tongue = keep(new THREE.LatheGeometry([[0, 0], [0.75, 0.08], [1, 0.28], [0.72, 0.55], [0.3, 0.82], [0, 1]].map((p) => new THREE.Vector2(...p)), 6))
  const flames = []
  ;[['#dd5a2a', 0.2, 0.72], ['#ffb03a', 0.14, 0.52], ['#fff0b0', 0.08, 0.32]].forEach(([color, radius, height], layer) => {
    const material = keep(new THREE.MeshBasicMaterial({ color }))
    for (let n = 0; n < 4; n++) {
      const mesh = new THREE.Mesh(tongue, material)
      flames.push({ mesh, radius, height, layer, n })
      scene.add(mesh)
    }
  })
  const PUFFS = 5
  const MAX_CHIMNEYS = 8
  const smoke = keep(new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(1, 0)), keep(new THREE.MeshLambertMaterial({ color: '#7f90cc', flatShading: true })), PUFFS * MAX_CHIMNEYS))
  smoke.frustumCulled = false
  scene.add(smoke)

  function animateFire(t) {
    const beat = Math.floor(t * 10) // las llamas cambian de forma a saltos, como un dibujo animado
    const noise = (a) => Math.abs(Math.sin(beat * 12.9 + a) * 43758.5) % 1
    for (const { mesh, radius, height, layer, n } of flames) {
      const angle = n * 1.57 + 0.6
      const out = n ? 0.13 * (1 - layer * 0.25) : 0
      const dx = camera.position.x - center.i
      const dz = camera.position.z - center.j
      const forward = (0.15 * layer) / Math.hypot(dx, dz) // lo más claro, por delante
      const s = n * 78 + layer * 37
      mesh.position.set(center.i + out * Math.cos(angle) + dx * forward, 0.1, center.j + out * Math.sin(angle) + dz * forward)
      mesh.scale.set(radius * 0.8, height * (n ? 0.7 : 1.2) * (0.75 + 0.45 * noise(s)), radius * 0.8)
      mesh.rotation.set((noise(s + 1) - 0.5) * 0.3, noise(s + 2), (noise(s + 3) - 0.5) * 0.3)
    }
    fireLight.intensity = (7 + 1.5 * Math.sin(beat * 2.3)) * (0.3 + 0.7 * glowStrength.value)
    templeLight.intensity = templeLight.userData.on ? 3.5 * glowStrength.value : 0
  }

  const puff = new THREE.Matrix4()
  function animateSmoke(t) {
    for (let c = 0; c < MAX_CHIMNEYS; c++) {
      const from = chimneys[c]
      for (let n = 0; n < PUFFS; n++) {
        const k = (t * 0.11 + n / PUFFS + c * 0.3) % 1
        const size = from ? 0.17 * Math.sin(Math.min(1, k * 1.25) * Math.PI) : 0
        if (from) puff.copy(matrix(from[0] + k * 0.7 + 0.1 * Math.sin(k * 9 + c), from[1] + k * 1.4, from[2] - k * 0.2, size, size, size, n + k, n * 2))
        else puff.makeScale(0, 0, 0)
        smoke.setMatrixAt(c * PUFFS + n, puff)
      }
    }
    smoke.instanceMatrix.needsUpdate = true
  }

  // ---------- Lluvia y rayo ----------
  const DROPS = 260
  const rain = new THREE.LineSegments(
    keep(new THREE.BufferGeometry()),
    keep(
      new THREE.ShaderMaterial({
        uniforms: { time },
        transparent: true,
        depthTest: false,
        depthWrite: false,
        vertexShader: 'attribute vec3 data; uniform float time; void main(){ float k=fract(data.y+time*data.z); vec2 p=vec2(fract(data.x-k*.12)*2.2-1.1, 1.15-k*2.3); gl_Position=vec4(p+position.xy,0.,1.); }',
        fragmentShader: 'void main(){ gl_FragColor=vec4(.42,.5,.75,.8); }',
      }),
    ),
  )
  {
    const random = seededRandom(11)
    const ends = []
    const data = []
    for (let n = 0; n < DROPS; n++) {
      const d = [random(), random(), random.range(0.9, 1.4)]
      ends.push(0, 0, 0, 0.012, 0.065, 0)
      data.push(...d, ...d)
    }
    rain.geometry.setAttribute('position', new THREE.Float32BufferAttribute(ends, 3))
    rain.geometry.setAttribute('data', new THREE.Float32BufferAttribute(data, 3))
  }
  rain.frustumCulled = false
  rain.renderOrder = 10
  rain.visible = false
  const bolt = new THREE.Mesh(new THREE.BufferGeometry(), keep(new THREE.MeshBasicMaterial({ color: '#fff6d0' })))
  bolt.visible = false
  bolt.frustumCulled = false
  scene.add(rain, bolt)
  let lastStrike = settlement.strikeTick ?? 0
  let strikeTime = 0

  function strike() {
    // Un zigzag desde el cielo hasta la plaza, distinto cada vez.
    const batch = new Batch()
    let from = new THREE.Vector3(center.i + 1, 0, center.j - 1)
    for (let n = 1; n <= 7; n++) {
      const to = new THREE.Vector3(center.i + 1 + (Math.random() - 0.5) * 2.4, n * 1.7, center.j - 1 + (Math.random() - 0.5) * 2.4)
      const d = to.clone().sub(from)
      const m = new THREE.Matrix4().compose(from.clone().add(to).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.clone().normalize()), new THREE.Vector3(0.12, 0.12, d.length() * 1.05))
      batch.add(BOX, m, '#fff6d0', 0)
      from = to
    }
    bolt.geometry.dispose()
    bolt.geometry = batch.geometry()
    strikeTime = 0.6
  }

  // La luz pasa poco a poco de un momento a otro.
  const colors = { sky: ambient.color, ground: ambient.groundColor, main: main.color }
  let mood = MOODS[moodOf(settlement.effects)]
  const target = new THREE.Color()
  function blendMood(k) {
    for (const name of ['sky', 'ground', 'main']) colors[name].lerp(target.set(mood[name]), k)
    ambient.intensity += (mood.ambient - ambient.intensity) * k
    main.intensity += (mood.light - main.intensity) * k
    day.value += (mood.day - day.value) * k
    glowStrength.value += (mood.glow - glowStrength.value) * k
  }
  blendMood(1)

  // ---------- Criaturas ----------
  const isWalkable = (i, j) => {
    const a = Math.round(i)
    const b = Math.round(j)
    return a >= 0 && b >= 0 && a < MAP_SIZE && b < MAP_SIZE && !blocked[b * MAP_SIZE + a]
  }
  buildVillage()
  const inhabitants = createInhabitants({ layout: () => layout, settlement: () => current, isWalkable })
  const sprites = createSpriteFactory(spriteScreen)
  const shadowGeometry = keep(new THREE.CircleGeometry(0.17, 8).rotateX(-Math.PI / 2))
  const shadowMaterial = keep(new THREE.MeshBasicMaterial({ color: '#0b1020', transparent: true, opacity: 0.45, depthWrite: false }))
  const actors = new Map() // de cada habitante o animal, su dibujo

  function addActor(walker, creature, height) {
    const art = creatureArt(creature)
    if (!art) return
    const sprite = sprites.create(art)
    const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial)
    scene.add(sprite.mesh, shadow)
    actors.set(walker, { sprite, shadow, height, facesRight: art.facesRight, flying: creature.id === 'lantern' })
  }
  function removeActor(walker) {
    const actor = actors.get(walker)
    if (actor) scene.remove(actor.sprite.mesh, actor.shadow)
    actors.delete(walker)
  }
  for (const { animal, role } of nearbyAnimals) {
    for (const walker of inhabitants.addAnimals(animal, role)) addActor(walker, animal, ANIMAL_HEIGHT[animal.id] ?? 0.6)
  }

  const right = new THREE.Vector3()
  const point = new THREE.Vector3()
  function drawActors() {
    right.setFromMatrixColumn(camera.matrixWorld, 0)
    const zoom = (camera.projectionMatrix.elements[5] * size.h) / 2
    for (const [walker, { sprite, shadow, height, facesRight, flying }] of actors) {
      const { mesh } = sprite
      mesh.visible = shadow.visible = walker.visible
      if (!walker.visible) continue
      mesh.position.set(walker.tile.i, flying ? 0.25 : 0, walker.tile.j)
      shadow.position.set(walker.tile.i, 0.02, walker.tile.j)
      const depth = -point.copy(mesh.position).applyMatrix4(camera.matrixWorldInverse).z
      // Cada dibujo mira hacia un lado: se voltea si anda hacia el otro, tal como se ve en pantalla.
      const side = walker.dir.i * right.x + walker.dir.j * right.z
      if (Math.abs(side) > 0.05) walker.facing = side > 0 === facesRight ? 1 : -1
      // Posturas: andar da saltitos; trabajar, un vaivén rápido; rezar, se inclina despacio; sentado, más bajito.
      const { phase, pose } = walker
      let lift = 0
      if (!calm && walker.path) lift = Math.round(Math.abs(Math.sin(phase * 8)) * Math.max(1, (zoom / depth) * 0.07))
      else if (!calm && pose === 'work') lift = Math.abs(Math.sin(phase * 5)) > 0.6 ? 1 : 0
      const low = pose === 'sit' ? 0.86 : pose === 'pray' && (calm || Math.sin(phase * 1.5) > 0) ? 0.86 : 1
      sprite.draw((zoom / depth) * height * low, walker.facing ?? 1, lift)
      walker.depth = depth
    }
  }

  // ---------- Cámara ----------
  const look = new THREE.Vector3(center.i, 1.4, center.j)
  const view = { turn: 0.45, rise: 0.36, distance: 19, sway: 0 }
  function placeCamera() {
    view.rise = clamp(view.rise, 0.2, 1.2)
    view.distance = clamp(view.distance, MIN_DISTANCE, MAX_DISTANCE)
    look.x = clamp(look.x, center.i - MAX_PAN, center.i + MAX_PAN)
    look.z = clamp(look.z, center.j - MAX_PAN, center.j + MAX_PAN)
    const a = view.turn + SWAY * Math.sin(view.sway * 0.14)
    camera.position.set(look.x + view.distance * Math.sin(a) * Math.cos(view.rise), look.y + view.distance * Math.sin(view.rise), look.z + view.distance * Math.cos(a) * Math.cos(view.rise))
    camera.lookAt(look)
    camera.updateMatrixWorld()
    sky.position.set(camera.position.x, 0, camera.position.z)
  }
  // Mueve la vista por el suelo; dx y dy van en píxeles de la ventana.
  function pan(dx, dy) {
    const k = (view.distance * 2 * Math.tan((camera.fov * Math.PI) / 360)) / size.height
    right.setFromMatrixColumn(camera.matrixWorld, 0)
    const up = (dy * k) / Math.max(0.35, Math.sin(view.rise))
    look.x -= right.x * dx * k - right.z * up
    look.z -= right.z * dx * k + right.x * up
  }
  const zoomBy = (factor) => (view.distance /= factor)
  const rotateBy = (angle) => (view.turn += angle)

  // ---------- Ratón, dedos y teclado ----------
  // Arrastrar mueve la vista; con el botón derecho (o con dos dedos) se gira. Pulsar sin arrastrar toca lo que haya debajo.
  const pointers = new Map()
  let pinch = null
  let press = null
  const toView = (e) => {
    const rect = canvas.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }
  const listeners = {
    pointerdown(e) {
      canvas.setPointerCapture(e.pointerId)
      const p = toView(e)
      pointers.set(e.pointerId, p)
      // Un dedo tiembla más que un ratón: se le deja más margen antes de contarlo como arrastrar.
      press = pointers.size === 1 ? { ...p, moved: false, turn: e.button === 2 || e.shiftKey, slack: e.pointerType === 'mouse' ? 5 : 10 } : null
      pinch = null
    },
    pointermove(e) {
      const last = pointers.get(e.pointerId)
      if (!last) return
      const p = toView(e)
      if (press) {
        if (Math.hypot(p.x - press.x, p.y - press.y) > press.slack) press.moved = true
        if (!press.moved) return
        if (press.turn) {
          view.turn -= (p.x - last.x) * 0.006
          view.rise += (p.y - last.y) * 0.004
        } else pan(p.x - last.x, p.y - last.y)
      }
      pointers.set(e.pointerId, p)
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()]
        const now = { length: Math.hypot(a.x - b.x, a.y - b.y), angle: Math.atan2(b.y - a.y, b.x - a.x) }
        if (pinch) {
          zoomBy(now.length / Math.max(1, pinch.length))
          view.turn += Math.atan2(Math.sin(now.angle - pinch.angle), Math.cos(now.angle - pinch.angle))
        }
        pinch = now
      }
    },
    pointerup(e) {
      const tapped = press && !press.moved && !press.turn
      pointers.delete(e.pointerId)
      press = pinch = null
      if (tapped) handleTap(toView(e), e.pointerType === 'mouse' ? 4 : 12)
    },
    pointercancel(e) {
      pointers.delete(e.pointerId)
      press = pinch = null
    },
    contextmenu: (e) => e.preventDefault(),
    wheel(e) {
      e.preventDefault()
      zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15)
    },
    keydown(e) {
      const action = {
        ArrowLeft: () => pan(40, 0),
        ArrowRight: () => pan(-40, 0),
        ArrowUp: () => pan(0, 40),
        ArrowDown: () => pan(0, -40),
        q: () => rotateBy(-0.15),
        e: () => rotateBy(0.15),
        '+': () => zoomBy(1.15),
        '-': () => zoomBy(1 / 1.15),
      }[e.key.length === 1 ? e.key.toLowerCase() : e.key]
      if (!action || e.ctrlKey || e.metaKey) return
      e.preventDefault()
      action()
    },
  }
  for (const [name, fn] of Object.entries(listeners)) canvas.addEventListener(name, fn, { passive: false })

  // Se mira primero quien camina, luego los edificios y al final el suelo.
  const ray = new THREE.Raycaster()
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  // margin: píxeles de más alrededor de cada criatura, porque son pequeñas (con el dedo se acierta menos).
  function handleTap({ x, y }, margin) {
    if (!onTap) return
    ray.setFromCamera(new THREE.Vector2((x / size.width) * 2 - 1, 1 - (y / size.height) * 2), camera)
    let building = null
    let distance = Infinity
    for (const item of tappable) {
      const hit = ray.ray.intersectBox(item.box, point)
      const d = hit ? hit.distanceTo(ray.ray.origin) : Infinity
      if (d < distance) [building, distance] = [item, d]
    }
    let chosen = null
    for (const [walker, { sprite }] of actors) {
      if (!walker.visible || walker.depth > distance + 0.5) continue
      point.copy(sprite.mesh.position).project(camera)
      const left = (point.x * 0.5 + 0.5) * size.width
      const foot = (0.5 - point.y * 0.5) * size.height
      const inside = Math.abs(x - left) < (sprite.size.x * size.pixel) / 2 + margin && y < foot + margin && y > foot - sprite.size.y * size.pixel - margin
      if (inside && (!chosen || walker.depth < chosen.depth)) chosen = walker
    }
    if (chosen) return onTap({ ...chosen.info, x, y })
    if (building) return onTap({ ...building.info, x, y })
    const spot = ray.ray.intersectPlane(floor, point)
    const i = spot ? Math.round(spot.x) : -1
    const j = spot ? Math.round(spot.z) : -1
    const tile = i >= 0 && j >= 0 && i < MAP_SIZE && j < MAP_SIZE ? tiles[j * MAP_SIZE + i] : null
    if (!tile) return onTap({ kind: 'none', x, y })
    if (Math.abs(i - center.i) <= 1 && Math.abs(j - center.j) <= 1) return onTap({ kind: 'campfire', x, y })
    if (layout.fields.some((f) => i >= f.i && i <= f.i + 1 && j >= f.j && j <= f.j + 1)) return onTap({ kind: 'field', x, y })
    onTap({ kind: 'terrain', terrain: tile.type === 'forest' && isCleared(i, j) ? 'grass' : tile.type, x, y })
  }

  // ---------- Actualización y bucle ----------
  const looksOf = (s, l) => [l.huts.length, l.fields.length, Boolean(l.shrine), Boolean(l.temple), Boolean(s.temple), s.stage].join()
  let looks = looksOf(settlement, layout)

  function update(next) {
    current = next
    for (const gone of inhabitants.setVisibleCount(Math.min(next.population, MAX_VISIBLE))) removeActor(gone)
    for (const walker of inhabitants.villagers) if (!actors.has(walker)) addActor(walker, species, VILLAGER_HEIGHT)
    mood = MOODS[moodOf(next.effects)]
    rain.visible = Boolean(next.effects?.rain || next.effects?.flood)
    if ((next.strikeTick ?? 0) !== lastStrike) {
      lastStrike = next.strikeTick ?? 0
      strike()
    }
    // Solo se reconstruye si caben más (o menos) casas o campos, o aparece el altar o el templo.
    const nextLayout = buildLayout(tiles, next)
    if (looksOf(next, nextLayout) !== looks) {
      looks = looksOf(next, nextLayout)
      layout = nextLayout
      buildVillage()
    }
  }
  update(settlement)

  function draw(dt) {
    if (!calm) time.value += dt
    if (turning && !calm && !pointers.size) view.sway += dt
    placeCamera()
    blendMood(calm ? 1 : 1 - Math.exp(-dt * 1.5))
    animateFire(time.value)
    animateSmoke(time.value)
    inhabitants.step(dt)
    drawActors()
    // Sin destellos si se han quitado las animaciones: el rayo se ve, pero la pantalla no parpadea.
    strikeTime = Math.max(0, strikeTime - dt)
    bolt.visible = strikeTime > 0
    pass.flash.value = calm ? 0 : strikeTime > 0.45 ? 0.7 : strikeTime * 0.4
    pass.render(renderer, scene)
  }
  let last = 0
  renderer.setAnimationLoop((now) => {
    if (now - last < FRAME_MS) return
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    draw(dt)
  })

  parentElement.appendChild(canvas)

  return {
    update,
    zoomBy,
    rotateBy,
    // La ventana ha cambiado de tamaño (al girar el móvil, por ejemplo).
    resize(width, height) {
      if (!width || !height) return
      size = measure(width, height)
      applySize()
    },
    // Giro automático de la cámara: al quitarlo se queda donde está.
    setAutoRotate(value) {
      turning = value
    },
    // Sin destellos, saltitos ni giro: para quien se marea o le molestan las animaciones.
    setReducedMotion(value) {
      calm = value
    },
    destroy() {
      renderer.setAnimationLoop(null)
      for (const [name, fn] of Object.entries(listeners)) canvas.removeEventListener(name, fn)
      sprites.dispose()
      ground.dispose()
      pass.dispose()
      scene.traverse((o) => {
        o.geometry?.dispose()
        o.material?.dispose?.()
      })
      garbage.forEach((thing) => thing.dispose())
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
