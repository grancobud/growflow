// Una plántula de cannabis, hecha a medida: tallito, dos cotiledones, el primer par
// de hojas de un solo folíolo aserrado y el segundo de tres. Mide en metros y apoya en y = 0.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const VERDE = new THREE.Color('#2c7d16')
const CLARO = new THREE.Color('#68a832')
const TALLO = new THREE.Color('#86a860')

function armar(puntos: number[], colores: number[], indices: number[]) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(puntos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colores, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

/** Un folíolo a lo largo de X: nervadura clara, borde con dientes y la punta que cae. */
function foliolo(largo: number, ancho: number, dientes = 8) {
  const n = dientes * 2
  const p: number[] = [], c: number[] = [], k: number[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const w = ancho * Math.sin(Math.PI * t ** 0.85) ** 0.9 * (dientes > 2 && i % 2 ? 0.76 : 1)
    const y = 0.16 * largo * t - 0.36 * largo * t * t
    p.push(t * largo, y + w * 0.28, -w, t * largo, y, 0, t * largo, y + w * 0.28, w)
    for (const col of [VERDE, CLARO, VERDE]) c.push(col.r, col.g, col.b)
    if (i < n) {
      const a = i * 3
      k.push(a, a + 1, a + 3, a + 1, a + 4, a + 3, a + 1, a + 2, a + 4, a + 2, a + 5, a + 4)
    }
  }
  return armar(p, c, k)
}

function tubo(largo: number, abajo: number, arriba: number) {
  const g = new THREE.CylinderGeometry(arriba, abajo, largo, 7, 1, true).translate(0, largo / 2, 0)
  g.deleteAttribute('uv')
  const n = g.attributes.position.count
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [TALLO.r, TALLO.g, TALLO.b]).flat(), 3))
  return g
}

/** Una hoja entera, con su pecíolo: `cuantos` folíolos abiertos en abanico. */
function hoja(cuantos: number, largo: number, ancho: number, peciolo: number) {
  const partes: THREE.BufferGeometry[] = []
  for (let i = 0; i < cuantos; i++) {
    const f = cuantos === 1 ? 0 : (i / (cuantos - 1)) * 2 - 1
    const talla = 1 - 0.38 * Math.abs(f)
    partes.push(foliolo(largo * talla, ancho * talla).rotateY(f * 0.95).translate(peciolo, 0, 0))
  }
  if (peciolo > 0) partes.push(tubo(peciolo, 0.0022, 0.0016).rotateZ(-Math.PI / 2))
  return partes
}

export function geometriaPlantula(): THREE.BufferGeometry {
  const todo: THREE.BufferGeometry[] = [tubo(0.115, 0.0048, 0.003)]
  /** Un par de hojas enfrentadas, a una altura y con una inclinación. */
  const par = (hacer: () => THREE.BufferGeometry[], y: number, giro: number, sube: number) => {
    for (const lado of [0, Math.PI]) {
      for (const g of hacer()) todo.push(g.rotateZ(sube).rotateY(giro + lado).translate(0, y, 0))
    }
  }
  par(() => [foliolo(0.04, 0.0125, 2)], 0.05, 0.3, 0.12)
  par(() => hoja(1, 0.075, 0.0175, 0.008), 0.078, 0.3 + Math.PI / 2, 0.28)
  par(() => hoja(3, 0.092, 0.0175, 0.022), 0.1, 0.3, 0.5)
  par(() => hoja(3, 0.05, 0.0105, 0.006), 0.114, 0.3 + Math.PI / 2, 0.95)
  par(() => hoja(1, 0.026, 0.006, 0), 0.115, 0.3, 1.25)
  const g = mergeGeometries(todo)
  todo.forEach(x => x.dispose())
  return g
}
