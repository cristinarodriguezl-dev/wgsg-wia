// Todo lo que se dibuja con PixiJS. Formas vectoriales planas, sin efectos.
import { Application, Container, Graphics } from 'pixi.js'

const WIDTH = 640
const HEIGHT = 480

export async function createWorldRenderer(parentElement) {
  const app = new Application()
  await app.init({
    width: WIDTH,
    height: HEIGHT,
    background: '#bfe6ff',
    antialias: true,
  })
  parentElement.appendChild(app.canvas)

  const planet = new Graphics()
    .circle(WIDTH / 2, HEIGHT / 2, 170)
    .fill('#8fd694')
    .stroke({ width: 6, color: '#5fae6a' })
  app.stage.addChild(planet)

  const creature = drawTestCreature()
  creature.position.set(WIDTH / 2, HEIGHT / 2)
  app.stage.addChild(creature)

  // Prueba: la criatura da saltitos para comprobar que el dibujo se actualiza.
  let time = 0
  app.ticker.add((ticker) => {
    time += ticker.deltaMS / 1000
    creature.y = HEIGHT / 2 - Math.abs(Math.sin(time * 3)) * 20
  })

  return {
    destroy() {
      app.destroy(true, { children: true })
    },
  }
}

function drawTestCreature() {
  const creature = new Container()
  const body = new Graphics()
    .circle(0, 0, 28)
    .fill('#ffb7c5')
    .stroke({ width: 4, color: '#e88aa0' })
  const leftEye = new Graphics().circle(-10, -6, 5).fill('#3a3350')
  const rightEye = new Graphics().circle(10, -6, 5).fill('#3a3350')
  const mouth = new Graphics()
    .arc(0, 4, 8, 0.2 * Math.PI, 0.8 * Math.PI)
    .stroke({ width: 3, color: '#3a3350' })
  creature.addChild(body, leftEye, rightEye, mouth)
  return creature
}
