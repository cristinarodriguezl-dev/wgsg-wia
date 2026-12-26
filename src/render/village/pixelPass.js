// Lo que da el aspecto pixelado: la escena 3D se dibuja en una imagen pequeña y luego cada
// píxel se cambia por el color más parecido de una paleta corta, con un contorno oscuro.
import * as THREE from 'three'

// Los únicos colores que pueden salir en pantalla (las criaturas llevan los suyos).
const PALETTE = [
  '0b1020', '141a30', '1f2641', '2a3768', '364b83', '50619b', '7485bd', '3f5873', '1b1820', '2b272e', '45424f', '5f626f',
  '847d7e', 'a1a1a3', 'b9b0a2', 'd3cab8', 'efe6d2', '31201b', '532d24', '643724', '7c4229', '965730', 'b0673a', '63422f',
  '8a5c30', 'a6793b', 'b98130', 'cc9c52', 'e7c572', 'fbe7a4', 'ffd34e', '4d1826', '7a1f28', '9a282b', 'bb3638', 'dd6a35',
  '12302b', '1d4433', '2d5f3d', '43804a', '7a9e58', '6f8f74', '9db98f', 'c9d6ab',
  // Solo para el día, la nieve y el hielo.
  '5e93c4', '9cc3dd', 'aab8dc', 'dfe6f0', '5fa052', '98bf62',
]
const OUTLINE = '1b1820'

const rawRgb = (hex) => new THREE.Vector3(...[0, 2, 4].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255))

// OKLab: un espacio de color donde "parecido" en números es parecido a la vista.
function toOklab(hex) {
  const { r, g, b } = new THREE.Color(`#${hex}`)
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * b)
  const m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b)
  const s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b)
  return new THREE.Vector3(0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s)
}

export function createPixelPass(width, height, camera) {
  const target = new THREE.WebGLRenderTarget(width, height, {
    type: THREE.HalfFloatType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthTexture: new THREE.DepthTexture(width, height, THREE.UnsignedIntType),
  })
  const flash = { value: 0 }
  const material = new THREE.ShaderMaterial({
    depthTest: false,
    uniforms: {
      flash,
      image: { value: target.texture },
      depth: { value: target.depthTexture },
      size: { value: new THREE.Vector2(width, height) },
      lab: { value: PALETTE.map(toOklab) },
      rgb: { value: PALETTE.map(rawRgb) },
      outline: { value: rawRgb(OUTLINE) },
    },
    vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `
    uniform sampler2D image, depth; uniform vec2 size; uniform float flash; uniform vec3 outline;
    uniform vec3 lab[${PALETTE.length}], rgb[${PALETTE.length}];
    const float NEAR=${camera.near.toFixed(2)}, FAR=${camera.far.toFixed(1)};
    float Z(vec2 p){ float d=texture2D(depth,(p+.5)/size).r; return NEAR*FAR/(FAR-d*(FAR-NEAR)); }
    bool creature(vec2 p){ return texture2D(image,(p+.5)/size).a<.75; } // las criaturas se marcan en el canal alfa
    bool covers(vec2 p, float z){ return creature(p) && Z(p)<z; }
    void main(){
      vec2 p=floor(gl_FragCoord.xy), X=vec2(1,0), Y=vec2(0,1);
      vec4 t=texture2D(image,(p+.5)/size);
      if(creature(p)){ gl_FragColor=vec4(mix(t.rgb,vec3(1.),flash),1.); return; } // las criaturas ya traen sus colores
      float z=Z(p);
      // Contorno de 1 píxel alrededor de cada criatura, para que resalte del fondo.
      if(covers(p+X,z)||covers(p-X,z)||covers(p+Y,z)||covers(p-Y,z)){ gl_FragColor=vec4(outline,1.); return; }
      vec3 c=min(t.rgb,vec3(1.));
      // Borde oscuro de los objetos, solo por abajo y por la derecha.
      if(z<90. && max(Z(p+X),Z(p-Y))-z > .5+z*.02) c*=.25;
      c=mix(c,vec3(1.),flash);
      float l=pow(.4122*c.r+.5363*c.g+.0515*c.b,1./3.), m=pow(.2119*c.r+.6807*c.g+.1074*c.b,1./3.), s=pow(.0883*c.r+.2817*c.g+.63*c.b,1./3.);
      vec3 o=vec3(.2105*l+.7936*m-.0041*s, 1.978*l-2.4286*m+.4506*s, .0259*l+.7828*m-.8087*s);
      float best=9.; vec3 color=vec3(0.);
      for(int i=0;i<${PALETTE.length};i++){ vec3 d=o-lab[i]; d.yz*=1.5; float k=dot(d,d); if(k<best){ best=k; color=rgb[i]; } }
      gl_FragColor=vec4(color,1.);
    }`,
  })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
  quad.frustumCulled = false
  const scene = new THREE.Scene().add(quad)
  return {
    flash,
    resize(nextWidth, nextHeight) {
      target.setSize(nextWidth, nextHeight)
      material.uniforms.size.value.set(nextWidth, nextHeight)
    },
    render(renderer, world) {
      renderer.setRenderTarget(target)
      renderer.render(world, camera)
      renderer.setRenderTarget(null)
      renderer.render(scene, camera)
    },
    dispose() {
      target.depthTexture.dispose()
      target.dispose()
      quad.geometry.dispose()
      material.dispose()
    },
  }
}
