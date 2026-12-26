// Cielo (franjas de color, montañas, luna o sol y estrellas) y mar.
// Los dos se pintan con colores planos, sin degradados, y pueden pasar de noche (day = 0) a día (day = 1).
import * as THREE from 'three'
import { BORDER, MAP_SIZE } from '../settlementScene.js'
import { seededRandom } from './geometry.js'

const NOISE = `
  float h1(float x){ return fract(sin(x*127.1)*43758.5); }
  float n1(float x){ float i=floor(x), f=fract(x); return mix(h1(i), h1(i+1.), f); }
  vec3 S(float r, float g, float b){ return pow(vec3(r,g,b)/255., vec3(2.2)); }`
const VERTEX = 'varying vec3 v; void main(){ v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }'

export function createSky(time, day) {
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(150, 40, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { time, day },
      vertexShader: VERTEX,
      fragmentShader: `varying vec3 v; uniform float time, day; ${NOISE}
      void main(){
        vec3 d=normalize(v); float a=atan(d.x,-d.z), e=asin(d.y);
        float o=.03*sin(a*5.+time*.03)+.018*sin(a*11.+1.);
        vec3 c = e+o>.62 ? mix(S(20.,26.,48.),S(80.,140.,190.),day) : e+o>.4 ? mix(S(31.,38.,65.),S(94.,147.,196.),day)
               : e+o*1.6>.21 ? mix(S(42.,55.,104.),S(126.,176.,212.),day) : mix(S(54.,75.,131.),S(156.,195.,221.),day);
        vec3 L=normalize(vec3(-.9,.3,-1.)), u=normalize(cross(L,vec3(0,1,0))), w=cross(u,L); vec2 m=vec2(dot(d,u),dot(d,w));
        bool moon=length(m)<.052 && length(m-vec2(.022,.015))>.045, sun=length(m)<.06;
        if(dot(d,L)>0. && (day>.5 ? sun : moon)) c=S(231.,197.,114.);
        float n=.105*n1(a*3.2+5.)+.045*n1(a*9.); if(e<n+.035) c=mix(S(80.,97.,155.),S(116.,150.,190.),day);
        n=.09*n1(a*4.1+20.)+.035*n1(a*13.); if(e<n+.012) c=mix(S(42.,55.,104.),S(80.,120.,150.),day);
        n=.055*n1(a*5.3+40.)+.03*n1(a*15.); if(e<n) c=mix(S(31.,38.,65.),S(63.,100.,110.),day);
        gl_FragColor=vec4(c,1.); }`,
    }),
  )
  dome.renderOrder = -2

  // Estrellas: cruces de 3 a 9 píxeles que parpadean.
  const random = seededRandom(3)
  const count = 260
  const positions = []
  const data = []
  for (let n = 0; n < count; n++) {
    const a = random.range(0, Math.PI * 2)
    const h = random.range(0.13, 0.9)
    positions.push(140 * Math.cos(a) * Math.cos(h), 140 * Math.sin(h), 140 * Math.sin(a) * Math.cos(h))
    data.push(random.pick([3, 3, 3, 5, 5, 7, 9]), random.range(0, 6), random() > 0.3 ? 1 : 0)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('data', new THREE.Float32BufferAttribute(data, 3))
  const stars = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: { time, day },
      depthWrite: false,
      transparent: true,
      vertexShader: 'attribute vec3 data; varying vec3 v; void main(){ v=data; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=data.x; }',
      fragmentShader: `varying vec3 v; uniform float time, day;
      void main(){ vec2 c=abs(gl_PointCoord-.5)*2.; if(day>.4 || min(c.x,c.y)>1.15/v.x || (v.x<4. && sin(time*1.3+v.y)<-.7)) discard;
        gl_FragColor=vec4(v.z>.5?vec3(.83,.58,.19):vec3(.38,.46,.7),1.); }`,
    }),
  )
  stars.renderOrder = -1
  const group = new THREE.Group()
  group.add(dome, stars)
  return group
}

// El mar cubre todo por debajo del suelo. Para dibujar la espuma necesita saber dónde hay tierra:
// se le pasa un mapa pequeño (una casilla = un punto) suavizado.
export function createSea(scenery, time, day) {
  const side = MAP_SIZE + BORDER * 2
  const data = new Uint8Array(side * side)
  scenery.all.forEach((t, k) => {
    if (t.type !== 'water') data[k] = 255
  })
  const blurred = data.map((_, k) => {
    const x = k % side
    const y = Math.floor(k / side)
    let sum = 0
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (x + a >= 0 && y + b >= 0 && x + a < side && y + b < side) sum += data[(y + b) * side + x + a]
    return sum / 25
  })
  const land = new THREE.DataTexture(blurred, side, side, THREE.RedFormat)
  land.magFilter = land.minFilter = THREE.LinearFilter
  land.unpackAlignment = 1
  land.needsUpdate = true
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(148, 48).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: { time, day, land: { value: land } },
      vertexShader: 'varying vec3 v; void main(){ v=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(v,1.); }',
      fragmentShader: `varying vec3 v; uniform float time, day; uniform sampler2D land; ${NOISE}
      void main(){
        vec3 deep=mix(S(31.,38.,65.),S(63.,100.,140.),day), mid=mix(S(42.,55.,104.),S(74.,124.,170.),day);
        vec3 shallow=mix(S(54.,75.,131.),S(94.,147.,196.),day), foam=mix(S(116.,133.,189.),S(223.,230.,240.),day);
        vec3 c=deep;
        if(sin(v.x*.5+time*.5)+sin(v.z*.9-time*.4+sin(v.x*.3))>.75) c=mid;
        vec2 uv=(v.xz+${(BORDER + 0.5).toFixed(1)})/${side.toFixed(1)};
        float k=(uv.x>0.&&uv.y>0.&&uv.x<1.&&uv.y<1.) ? texture2D(land,uv).r : 0.;
        k+=.05*sin(v.x*2.1+time)+.04*sin(v.z*2.7-time*1.2);
        if(k>.07) c=mid; if(k>.16) c=shallow; if(k>.42 || abs(k-.27-.03*sin(time*.8))<.025) c=foam;
        float z=floor(v.z*2.2); if(k<.06 && fract(v.x*.22+h1(z+3.)*40.+time*(.3+.4*h1(z)))<.12*h1(z+9.)) c=mix(S(80.,97.,155.),S(156.,195.,221.),day);
        gl_FragColor=vec4(c,1.); }`,
    }),
  )
  mesh.position.set(MAP_SIZE / 2, -0.38, MAP_SIZE / 2)
  return mesh
}
