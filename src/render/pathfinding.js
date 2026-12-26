// Búsqueda de camino en la cuadrícula del asentamiento (búsqueda en anchura, 8 direcciones).
// Devuelve la lista de casillas por las que pasar hasta el destino, o null si no se puede llegar.
// El destino puede tener decimales: el último paso va a ese punto exacto.

const DIRECTIONS = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
]

export function findPath(from, to, isWalkable, size) {
  const si = Math.round(from.i)
  const sj = Math.round(from.j)
  const ti = Math.round(to.i)
  const tj = Math.round(to.j)
  const start = sj * size + si
  const goal = tj * size + ti
  const previous = new Int32Array(size * size).fill(-1)
  previous[start] = start
  const queue = [start]
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head]
    if (current === goal) break
    const ci = current % size
    const cj = (current - ci) / size
    for (const [di, dj] of DIRECTIONS) {
      const ni = ci + di
      const nj = cj + dj
      if (ni < 0 || nj < 0 || ni >= size || nj >= size) continue
      const next = nj * size + ni
      if (previous[next] !== -1 || !isWalkable(ni, nj)) continue
      // En diagonal no se cortan esquinas de casas.
      if (di && dj && (!isWalkable(ci + di, cj) || !isWalkable(ci, cj + dj))) continue
      previous[next] = current
      queue.push(next)
    }
  }
  if (previous[goal] === -1) return null
  const path = []
  for (let node = goal; node !== start; node = previous[node]) {
    path.push({ i: node % size, j: Math.floor(node / size) })
  }
  path.reverse()
  if (path.length) path[path.length - 1] = { i: to.i, j: to.j }
  else path.push({ i: to.i, j: to.j })
  return path
}
