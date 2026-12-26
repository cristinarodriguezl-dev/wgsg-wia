// Constructor de piezas 3D: junta muchas formas sencillas en una sola malla, con un color por cara.
// Una malla grande se dibuja mucho más rápido que cientos de mallas pequeñas.
import * as THREE from 'three'

export const BOX = new THREE.BoxGeometry(1, 1, 1).toNonIndexed()
const BALL = new THREE.IcosahedronGeometry(1, 0)
const cylinders = new Map()

function cylinder(top, bottom, height, sides) {
  const key = `${top}|${bottom}|${height}|${sides}`
  if (!cylinders.has(key)) cylinders.set(key, new THREE.CylinderGeometry(top, bottom, height, sides).toNonIndexed())
  return cylinders.get(key)
}

// Triángulo de ancho 1, alto 1 y fondo 1 (para los lados de los tejados), sin la cara de abajo.
const GABLE = (() => {
  const points = [
    [-0.5, 0, 0.5], [0.5, 0, 0.5], [0, 1, 0.5],
    [0.5, 0, -0.5], [-0.5, 0, -0.5], [0, 1, -0.5],
  ]
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3))
})()

const euler = new THREE.Euler()
const quaternion = new THREE.Quaternion()
const position = new THREE.Vector3()
const scale = new THREE.Vector3()
const vertex = new THREE.Vector3()
const tint = new THREE.Color()

export function matrix(x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
  return new THREE.Matrix4().compose(position.set(x, y, z), quaternion.setFromEuler(euler.set(rx, ry, rz, 'YXZ')), scale.set(sx, sy, sz))
}

// Azar con semilla, para que cada aldea salga siempre igual.
export function seededRandom(seed) {
  let value = seed >>> 0 || 1
  const next = () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0
    return value / 4294967296
  }
  next.range = (a, b) => a + (b - a) * next()
  next.pick = (list) => list[Math.floor(next() * list.length)]
  return next
}

export class Batch {
  constructor(random = seededRandom(1)) {
    this.positions = []
    this.colors = []
    this.random = random
  }

  // vary: cuánto cambia al azar la luz de cada cara (para que no se vea liso).
  add(geometry, m, color, vary = 0.05) {
    const source = geometry.attributes.position
    tint.set(color)
    let k = 1
    for (let n = 0; n < source.count; n++) {
      if (n % 3 === 0) k = 1 + this.random.range(-vary, vary)
      vertex.fromBufferAttribute(source, n).applyMatrix4(m)
      this.positions.push(vertex.x, vertex.y, vertex.z)
      this.colors.push(tint.r * k, tint.g * k, tint.b * k)
    }
    return this
  }

  // o: giros (rx, ry, rz) y vary.
  box(x, y, z, w, h, d, color, o = {}) {
    return this.add(BOX, matrix(x, y, z, w, h, d, o.rx, o.ry, o.rz), color, o.vary)
  }

  tube(x, y, z, top, bottom, h, sides, color, o = {}) {
    return this.add(cylinder(top, bottom, h, sides), matrix(x, y, z, 1, 1, 1, o.rx, o.ry, o.rz), color, o.vary)
  }

  ball(x, y, z, r, color, o = {}) {
    const turn = o.still ? 0 : this.random.range(0, 3)
    return this.add(BALL, matrix(x, y, z, r, r * (o.flat ?? 1), r, turn, turn * 2), color, o.vary)
  }

  gable(x, y, z, w, h, d, color, o = {}) {
    return this.add(GABLE, matrix(x, y, z, w, h, d, 0, o.ry), color, o.vary)
  }

  // Copia otra pieza ya hecha, movida y a otro tamaño (así cada tipo de casa se construye una sola vez).
  stamp(other, x, y, z, size = 1) {
    for (let n = 0; n < other.positions.length; n += 3) {
      this.positions.push(other.positions[n] * size + x, other.positions[n + 1] * size + y, other.positions[n + 2] * size + z)
    }
    for (const c of other.colors) this.colors.push(c)
    return this
  }

  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    g.computeVertexNormals()
    return g
  }
}
