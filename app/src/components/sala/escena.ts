// La escena 3D de la sala, sin React: se crea, se le pasan los datos y se destruye.
// Se mueve sólo mientras se la ve; fuera de pantalla, o en un teléfono lento, queda quieta.
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import urlCama from '../../assets/sala3d/cama.glb?url'
import urlLuz from '../../assets/sala3d/luz.glb?url'
import urlVege from '../../assets/sala3d/planta-vege.glb?url'
import urlFlora from '../../assets/sala3d/planta-flora.glb?url'
import { lucesDe, tamanoSala, type Cama3D, type Etapa3D } from '../../lib/sala3d'
import { geometriaPlantula } from './plantula'

const ALTO_BANDEJA = 0.58
const ALTO_LUZ = 1.8
const ALTO_MACETA = 0.27
const ALTO_TIERRA = 0.25
const FONDO = '#0c0c12'

export interface PlantaEnEscena { id: string; slot: string; etapa: Etapa3D; talla: number }
/** `cama-0`, `cama-1`… o una de las generales. */
export type Vista = 'general' | 'arriba' | `cama-${number}`
export interface Encima { slot: string; x: number; y: number }

interface Opciones {
  camas: Cama3D[]
  /** El lugar tocado, con o sin planta; null si tocó afuera. */
  alTocar: (slot: string | null) => void
  /** Con mouse: el lugar que tiene abajo del puntero. */
  alPasar: (e: Encima | null) => void
}

function dibujo(w: number, h: number, pintar: (g: CanvasRenderingContext2D) => void, color = true) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  pintar(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  if (color) t.colorSpace = THREE.SRGBColorSpace
  return t
}

function cartel(texto: string) {
  const mapa = dibujo(256, 72, g => {
    g.fillStyle = 'rgba(10,10,15,.85)'
    g.beginPath(); g.roundRect(4, 4, 248, 64, 32); g.fill()
    g.strokeStyle = 'rgba(163,230,53,.55)'; g.lineWidth = 2; g.stroke()
    g.fillStyle = '#ecfccb'; g.font = '600 36px Outfit, system-ui, sans-serif'
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(texto, 128, 38)
  })
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: mapa, depthTest: false, transparent: true, toneMapped: false }))
  s.scale.set(1.15, 0.323, 1)
  s.renderOrder = 5
  return s
}

export async function crearEscena(caja: HTMLElement, { camas, alTocar, alPasar }: Opciones) {
  // En el teléfono, sin suavizado de bordes: con 76 plantas en flor son 350.000
  // triángulos de hojas recortadas, y el suavizado multiplica el trabajo de cada uno.
  const tactil = matchMedia('(pointer: coarse)').matches
  const renderer = new THREE.WebGLRenderer({ antialias: !tactil, powerPreference: 'high-performance' })
  // Dibujar a 2x (o a 3x en el teléfono) con sombras y hojas recortadas traba la sala
  // en muchas compus (Mauro, 12/12/2026). Arranca en 1.5 (1 en el teléfono) y baja
  // sola si no da abasto. Mientras se mueve la cámara dibuja a 1x y al soltar vuelve:
  // el giro queda fluido y la imagen quieta, nítida.
  let nitidez = Math.min(window.devicePixelRatio, tactil ? 1 : 1.5)
  renderer.setPixelRatio(nitidez)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.25
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  const lienzo = renderer.domElement
  lienzo.style.cssText = 'display:block;width:100%;height:100%;outline:none'
  caja.appendChild(lienzo)

  const escena = new THREE.Scene()
  escena.background = new THREE.Color(FONDO)
  const { ancho, largo: LARGO } = tamanoSala(camas)
  const pmrem = new THREE.PMREMGenerator(renderer)
  const cuarto = new RoomEnvironment()
  const ambiente = pmrem.fromScene(cuarto, 0.04)
  cuarto.dispose(); pmrem.dispose()
  escena.environment = ambiente.texture
  escena.environmentIntensity = 0.45

  const camara = new THREE.PerspectiveCamera(38, 1, 0.05, 80)
  const control = new OrbitControls(camara, lienzo)
  control.enableDamping = true
  control.dampingFactor = 0.09
  control.maxPolarAngle = 1.52
  control.minDistance = 0.3
  control.maxDistance = 70
  control.zoomToCursor = true
  control.zoomSpeed = 1.4
  // En la página, un dedo hacia arriba o abajo la desliza como siempre; a lo ancho gira el 3D.
  lienzo.style.touchAction = 'pan-y'

  escena.add(new THREE.HemisphereLight('#f2f6ff', '#4a4a55', 1.5))
  const sol = new THREE.DirectionalLight('#fff3df', 3)
  sol.position.set(1.2, 6, 1.8)
  sol.castShadow = true
  const media = Math.max(ancho, LARGO) / 2 + 1
  Object.assign(sol.shadow.camera, { left: -media, right: media, top: media, bottom: -media, near: 1, far: 12 })
  sol.shadow.mapSize.set(tactil ? 1024 : 2048, tactil ? 1024 : 2048)
  sol.shadow.bias = -0.0015
  sol.shadow.normalBias = 0.03
  sol.shadow.radius = 3
  escena.add(sol)

  // El piso se funde con el fondo: no hace falta pared.
  const piso = new THREE.Mesh(
    new THREE.CircleGeometry(Math.max(6, ancho * 1.1, LARGO * 1.1), 64),
    new THREE.MeshStandardMaterial({
      roughness: 0.75, metalness: 0.1, transparent: true, envMapIntensity: 0.3,
      color: '#3f3f4c',
      alphaMap: dibujo(256, 256, g => {
        const r = g.createRadialGradient(128, 128, 10, 128, 128, 127)
        r.addColorStop(0, '#fff'); r.addColorStop(0.4, '#bbb'); r.addColorStop(1, '#000')
        g.fillStyle = r; g.fillRect(0, 0, 256, 256)
      }, false),
    }))
  piso.rotation.x = -Math.PI / 2
  piso.receiveShadow = true
  escena.add(piso)

  // ---- cámara ----
  const centro = new THREE.Vector3(0, 0.95, 0)
  const luces = new THREE.Group()
  escena.add(luces)
  const carteles: THREE.Sprite[] = []
  let vista: Vista = 'general'
  let enfocado: string | null = null
  let completa = false
  const lugares = new Map(camas.flatMap(c => c.lugares.map(l => [l.slot, l] as const)))
  const slots = [...lugares.keys()]

  interface Toma { pos: THREE.Vector3; mira: THREE.Vector3; fov: number }
  /** La distancia justa para que entre algo de w × h, sea apaisado o angosto. */
  const distancia = (w: number, h: number, fov = 38) => {
    const t = Math.tan(THREE.MathUtils.degToRad(fov / 2))
    return Math.max(h / 2 / t, w / 2 / (t * camara.aspect))
  }
  const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  const desde = (mira: THREE.Vector3, dir: THREE.Vector3, d: number): Toma =>
    ({ pos: dir.normalize().multiplyScalar(d).add(mira), mira, fov: 38 })
  const tomaDe = (v: Vista): Toma => {
    if (v === 'arriba') {
      // Casi sin perspectiva: es un plano de las plantas.
      return { pos: v3(0, centro.y + distancia(ancho, LARGO + 1.1, 12) + 1, 0.01), mira: centro.clone(), fov: 12 }
    }
    const cama = v.startsWith('cama-') ? camas[Number(v.slice(5))] : undefined
    if (cama) return desde(v3(cama.x, 1.05, 0), v3(0.55, 0.55, 1), distancia(Math.max(2.2, cama.ancho + 1), Math.max(2.2, cama.largo + 0.1)) + 0.9)
    return desde(centro.clone(), v3(0.5, 0.48, 0.8), distancia(ancho + 0.4, Math.max(3.7, LARGO + 1.6)) + 1.1)
  }
  const tomaPlanta = (slot: string): Toma | null => {
    const l = lugares.get(slot)
    const cama = camas.find(c => c.lugares.some(x => x.slot === slot))
    if (!l || !cama) return null
    const p = lista.find(x => x.slot === slot)
    const chica = p?.etapa === 'plantula'
    // Se mira desde el lado de afuera de la cama, para no tener otra maceta adelante.
    const sx = l.x >= cama.x ? 1 : -1
    const sz = l.z >= 0 ? 1 : -1
    return desde(v3(l.x, ALTO_BANDEJA + (chica ? 0.27 : 0.34), l.z),
      v3(0.9 * sx, chica ? 0.6 : 0.42, 0.12 * sz), (chica ? 0.62 : 1) * Math.max(1, 0.85 / camara.aspect))
  }

  let vuelo: { a: Toma; b: Toma; t0: number; ms: number } | null = null
  const tomar = (t: Toma) => {
    camara.position.copy(t.pos); control.target.copy(t.mira)
    if (camara.fov !== t.fov) { camara.fov = t.fov; camara.updateProjectionMatrix() }
  }
  const menosMovimiento = matchMedia('(prefers-reduced-motion: reduce)')
  const ir = (b: Toma, suave = true, ms = 900) => {
    if (!suave || menosMovimiento.matches) { vuelo = null; tomar(b); pedir(); return }
    vuelo = { a: { pos: camara.position.clone(), mira: control.target.clone(), fov: camara.fov }, b, t0: performance.now(), ms }
    mover(ms + 250)
    pedir()
  }
  const acomodarCarteles = () => {
    const arriba = vista === 'arriba' && !enfocado
    luces.visible = !arriba
    for (const n of carteles) {
      n.visible = !enfocado && !vista.startsWith('cama-')
      n.position.set(n.position.x, arriba ? 1 : 2.3, arriba ? LARGO / 2 + 0.3 : 0)
    }
  }
  const ver = (v: Vista, suave = true) => { vista = v; enfocado = null; acomodarCarteles(); ir(tomaDe(v), suave) }
  const enfocar = (slot: string | null) => {
    if (!slot) { if (enfocado) ver(vista); return }
    const t = tomaPlanta(slot)
    if (!t) return
    enfocado = slot
    acomodarCarteles()
    ir(t)
  }
  const acercar = (f: number) => {
    const v = camara.position.clone().sub(control.target)
    v.setLength(THREE.MathUtils.clamp(v.length() * f, control.minDistance, control.maxDistance))
    ir({ pos: v.add(control.target), mira: control.target.clone(), fov: camara.fov }, true, 260)
  }
  /** Que arrastrando no se pierda la sala de vista. */
  const cerca = () => {
    const t = control.target
    t.set(THREE.MathUtils.clamp(t.x, -ancho / 2, ancho / 2), THREE.MathUtils.clamp(t.y, 0.2, 2), THREE.MathUtils.clamp(t.z, -1.4, 1.4))
  }

  // ---- el motor ----
  let vivo = true, cuadro = 0, hacenFalta = 0, aLaVista = true, lento = false
  let ultimo = 0, demora = 0.016, tocado = 0, bajada = 0
  /** Moviendo: dibuja a 1x hasta `hasta` (ms de performance.now). */
  let moviendo = false, hasta = 0
  const aplicarNitidez = () => {
    const n = moviendo ? Math.min(1, nitidez) : nitidez
    if (renderer.getPixelRatio() !== n) { renderer.setPixelRatio(n); medir() }
  }
  const mover = (ms: number) => {
    hasta = Math.max(hasta, performance.now() + ms)
    if (!moviendo) { moviendo = true; aplicarNitidez() }
  }
  const tiempo = { value: 0 }
  // El viento obliga a dibujar sin parar mientras la sala está en pantalla. Con
  // muchas plantas, o en el teléfono, eso traba la página entera y calienta el
  // equipo (Gastón, 14/12/2026): ahí la sala queda quieta y sólo se dibuja al
  // girarla, tocarla o acercarla.
  const POCAS = 30
  const animar = () => aLaVista && !lento && !tactil && lista.length <= POCAS
    && !menosMovimiento.matches && document.visibilityState === 'visible'
  const pedir = () => {
    hacenFalta = 40 // el freno suave del giro necesita unos cuadros más
    if (!cuadro && vivo) cuadro = requestAnimationFrame(paso)
  }
  const paso = (ahora: number) => {
    cuadro = 0
    if (!vivo) return
    const sigue = animar()
    const dt = Math.min(0.1, (ahora - ultimo) / 1000)
    // Quieta, con 30 cuadros alcanza; girando o volando, todos.
    const apurada = vuelo != null || hacenFalta > 0
    if (apurada || ahora - ultimo > 32) {
      // Un hueco largo es que estuvo quieta, no que sea lenta: no cuenta.
      if (ultimo && dt > 0 && ahora - ultimo < 100) {
        demora = demora * 0.9 + dt * 0.1
        // Por debajo de ~40 cuadros por segundo: primero menos resolución; si ni así, sin viento.
        if (apurada && demora > 0.025 && ahora - bajada > 800) {
          if (nitidez > 1) {
            nitidez = Math.max(1, nitidez - 0.25)
            aplicarNitidez()
          } else if (sigue) lento = true
          bajada = ahora; demora = 0.016
        }
      }
      ultimo = ahora
      if (hacenFalta > 0) hacenFalta--
      tiempo.value += dt
      if (vuelo) {
        const k = Math.max(0, Math.min(1, (ahora - vuelo.t0) / vuelo.ms))
        const e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2
        tomar({
          pos: vuelo.a.pos.clone().lerp(vuelo.b.pos, e), mira: vuelo.a.mira.clone().lerp(vuelo.b.mira, e),
          fov: vuelo.a.fov + (vuelo.b.fov - vuelo.a.fov) * e,
        })
        if (k === 1) { vuelo = null; tocado = ahora }
        hacenFalta = Math.max(hacenFalta, 2)
      }
      // Mirando una planta sin tocar nada, la cámara le da la vuelta despacio.
      // En el teléfono no: obliga a dibujar sin parar y calienta y traba.
      control.autoRotate = !tactil && enfocado != null && !vuelo && ahora - tocado > 1200 && sigue
      control.autoRotateSpeed = 1.6
      control.update(dt || 0.016)
      cerca()
      if (marca.visible) marca.scale.setScalar(sigue ? 1 + Math.sin(tiempo.value * 4) * 0.04 : 1)
      // Soltó la cámara: vuelve a la nitidez de siempre.
      if (moviendo && !vuelo && ahora > hasta) { moviendo = false; aplicarNitidez() }
      renderer.render(escena, camara)
    }
    if (sigue || vuelo || moviendo || hacenFalta > 0) cuadro = requestAnimationFrame(paso)
  }
  const alMover = () => { tocado = performance.now(); pedir() }
  control.addEventListener('start', () => { vuelo = null; mover(1e9); alMover() })
  control.addEventListener('end', () => { hasta = performance.now() + 350; alMover() })
  control.addEventListener('change', () => { if (!cuadro) pedir() })
  document.addEventListener('visibilitychange', pedir)
  const mirador = new IntersectionObserver(([e]) => { aLaVista = e.isIntersecting; if (aLaVista) pedir() })
  mirador.observe(caja)

  // La rueda del mouse desliza la página hasta que tocás el 3D; desde ahí, acerca.
  let adentro = false
  const rueda = (e: WheelEvent) => { if (!adentro && !completa && !e.ctrlKey) e.stopImmediatePropagation(); else { mover(350); alMover() } }
  lienzo.addEventListener('wheel', rueda, true)

  let aspectoPrevio = 0
  const medir = () => {
    const w = caja.clientWidth, h = caja.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camara.aspect = w / h
    camara.updateProjectionMatrix()
    if (Math.abs(camara.aspect - aspectoPrevio) > 0.05) {
      aspectoPrevio = camara.aspect
      ir((enfocado && tomaPlanta(enfocado)) || tomaDe(vista), false)
    }
    // En el acto: si no, al cambiar de tamaño se ve un pestañeo negro.
    if (vivo) renderer.render(escena, camara)
    pedir()
  }
  const observador = new ResizeObserver(medir)
  let lista: PlantaEnEscena[] = []

  const marca = new THREE.Mesh(
    new THREE.TorusGeometry(0.185, 0.008, 10, 56).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#d9f99d', toneMapped: false }))
  marca.visible = false
  escena.add(marca)

  const limpiar = () => {
    vivo = false
    cancelAnimationFrame(cuadro)
    observador.disconnect(); mirador.disconnect(); control.dispose()
    document.removeEventListener('visibilitychange', pedir)
    escena.traverse(o => {
      const m = o as THREE.Mesh
      m.geometry?.dispose()
      for (const mat of m.material ? [m.material].flat() : []) {
        for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose()
        mat.dispose()
      }
    })
    ambiente.dispose(); renderer.dispose(); lienzo.remove()
  }

  // ---- piezas ----
  const cargador = new GLTFLoader()
  let cama: THREE.Group, luz: THREE.Group, vege: THREE.Group
  try {
    [cama, luz, vege] = (await Promise.all([urlCama, urlLuz, urlVege].map(u => cargador.loadAsync(u)))).map(g => g.scene)
  } catch (e) { limpiar(); throw e }

  cama.traverse(o => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    m.castShadow = m.receiveShadow = true
    // El negro mate del catálogo se pierde sobre el fondo oscuro de la app.
    const mat = m.material as THREE.MeshStandardMaterial
    mat.color.lerp(new THREE.Color('#8b93a5'), 0.28)
    mat.metalness = 0.55; mat.roughness = 0.42
  })
  const matHaz = new THREE.MeshBasicMaterial({
    map: dibujo(4, 128, g => {
      const r = g.createLinearGradient(0, 0, 0, 128)
      r.addColorStop(0, '#fff'); r.addColorStop(1, '#000')
      g.fillStyle = r; g.fillRect(0, 0, 4, 128)
    }, false),
    color: '#ffe9b8', transparent: true, opacity: 0.075, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  })
  const matBrillo = new THREE.SpriteMaterial({
    map: dibujo(128, 128, g => {
      const r = g.createRadialGradient(64, 64, 2, 64, 64, 64)
      r.addColorStop(0, 'rgba(255,240,205,1)'); r.addColorStop(0.35, 'rgba(255,214,150,.35)'); r.addColorStop(1, 'rgba(255,200,130,0)')
      g.fillStyle = r; g.fillRect(0, 0, 128, 128)
    }),
    transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  })
  for (const c of camas) {
    const mueble = cama.clone()
    // El modelo mide 2,04 × 1,04 a lo largo de X; acá va a lo largo de Z.
    mueble.scale.set(c.largo / 2.04, 1, c.ancho / 1.04)
    mueble.rotation.y = Math.PI / 2
    mueble.position.x = c.x
    escena.add(mueble)
    for (const z of lucesDe(c.largo)) {
      const l = luz.clone()
      l.position.set(c.x, ALTO_LUZ, z)
      const alto = ALTO_LUZ - ALTO_BANDEJA - 0.2
      const cono = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.66, alto, 4, 1, true), matHaz)
      cono.rotation.y = Math.PI / 4
      cono.position.set(c.x, ALTO_LUZ - alto / 2, z)
      cono.scale.set(1, 1, 0.8)
      const brillo = new THREE.Sprite(matBrillo)
      brillo.position.set(c.x, ALTO_LUZ - 0.06, z)
      brillo.scale.set(1.5, 0.55, 1)
      luces.add(l, cono, brillo)
    }
    const nombre = cartel(c.nombre)
    nombre.position.set(c.x, 2.3, 0)
    carteles.push(nombre)
    escena.add(nombre)
  }

  // ---- plantas: una malla repetida por pieza, no una por planta ----
  type Pieza = { geo: THREE.BufferGeometry; mat: THREE.Material; local: THREE.Matrix4; hoja: boolean }
  /** Que las hojas se muevan apenas, como con el ventilador prendido. */
  const conViento = (mat: THREE.Material, base: number, fuerza: number) => {
    mat.onBeforeCompile = s => {
      s.uniforms.uT = tiempo
      s.uniforms.uBase = { value: base }
      s.uniforms.uFuerza = { value: fuerza }
      s.vertexShader = 'uniform float uT, uBase, uFuerza;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float fase = instanceMatrix[3].x * 3.1 + instanceMatrix[3].z * 4.7;
          float alto = max(0.0, position.y - uBase) * uFuerza;
          transformed.x += (sin(uT * 1.5 + fase) + 0.4 * sin(uT * 3.7 + fase * 2.0 + position.y * 12.0)) * alto;
          transformed.z += cos(uT * 1.1 + fase * 1.3) * alto * 0.7;
        #endif`)
    }
  }
  const despiezar = (raiz: THREE.Object3D): Pieza[] => {
    raiz.updateMatrixWorld(true)
    const r: Pieza[] = []
    raiz.traverse(o => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      const mat = m.material as THREE.MeshStandardMaterial
      if (/^material/i.test(mat.name)) return
      const hoja = /leaf|bud/i.test(mat.name)
      if (hoja) {
        // Recorte y no transparencia: las hojas superpuestas no se ordenan solas.
        mat.transparent = false; mat.alphaTest = 0.4; mat.side = THREE.DoubleSide; mat.depthWrite = true
        if (/leaf/i.test(mat.name)) mat.color.set('#eaffb0')
        conViento(mat, ALTO_TIERRA, 0.05)
      }
      // Macetas negras de 10 litros, con un poco de brillo para que no sean un agujero.
      if (/plastic/i.test(mat.name)) { mat.color.set('#1b1b1f'); mat.roughness = 0.5; mat.metalness = 0 }
      r.push({ geo: m.geometry, mat, local: m.matrixWorld.clone(), hoja })
    })
    return r
  }
  const piezasVege = despiezar(vege)
  // La plántula usa la misma maceta, con su tallito en el medio de la tierra.
  const matPlantula = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.55 })
  conViento(matPlantula, 0, 0.09)
  const piezasPlantula: Pieza[] = [
    ...piezasVege.filter(p => !p.hoja),
    { geo: geometriaPlantula(), mat: matPlantula, local: new THREE.Matrix4().makeTranslation(0, ALTO_TIERRA, 0), hoja: true },
  ]
  let piezasFlora: Pieza[] | null = null
  const grupo = new THREE.Group()
  escena.add(grupo)

  // Se puede tocar cualquier lugar, también los vacíos: ahí se apoya una planta al mover.
  const toques = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.6, 8).translate(0, 0.3, 0),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), Math.max(1, slots.length))
  toques.count = slots.length
  slots.forEach((s, i) => {
    const l = lugares.get(s)!
    toques.setMatrixAt(i, new THREE.Matrix4().makeTranslation(l.x, ALTO_BANDEJA, l.z))
  })
  toques.computeBoundingSphere()
  escena.add(toques)

  let elegida: string | null = null
  const ponerMarca = () => {
    const p = lista.find(x => x.id === elegida)
    const l = p && lugares.get(p.slot)
    marca.visible = !!l
    if (l) marca.position.set(l.x, ALTO_BANDEJA + ALTO_MACETA, l.z)
    pedir()
  }

  let tanda = 0
  const ponerPlantas = async (nuevas: PlantaEnEscena[]) => {
    const mia = ++tanda
    if (!piezasFlora && nuevas.some(p => p.etapa === 'flora')) {
      try { piezasFlora = despiezar((await cargador.loadAsync(urlFlora)).scene) } catch { piezasFlora = piezasVege }
    }
    if (!vivo || mia !== tanda) return
    for (const h of [...grupo.children]) { grupo.remove(h); (h as THREE.InstancedMesh).dispose() }
    lista = nuevas.filter(p => lugares.has(p.slot))
    const m = new THREE.Matrix4()
    const eje = v3(0, 1, 0)
    const anchoDe: Record<Etapa3D, number> = { plantula: 1, vege: 1.45, flora: 0.62 }
    const matrizDe = (p: PlantaEnEscena, hoja: boolean) => {
      const l = lugares.get(p.slot)!
      const s = hoja ? p.talla : 1
      const a = hoja ? anchoDe[p.etapa] : 1
      // Crece desde la tierra, no desde la base de la maceta.
      return new THREE.Matrix4().compose(
        v3(l.x, ALTO_BANDEJA + ALTO_TIERRA * (1 - s), l.z),
        new THREE.Quaternion().setFromAxisAngle(eje, l.giro), v3(s * a, s, s * a))
    }
    const piezasDe: Record<Etapa3D, Pieza[]> = { plantula: piezasPlantula, vege: piezasVege, flora: piezasFlora ?? piezasVege }
    for (const etapa of ['plantula', 'vege', 'flora'] as const) {
      const ps = lista.filter(p => p.etapa === etapa)
      if (!ps.length) continue
      for (const z of piezasDe[etapa]) {
        const im = new THREE.InstancedMesh(z.geo, z.mat, ps.length)
        ps.forEach((p, i) => im.setMatrixAt(i, m.multiplyMatrices(matrizDe(p, z.hoja), z.local)))
        im.castShadow = im.receiveShadow = true
        grupo.add(im)
      }
    }
    renderer.shadowMap.needsUpdate = true
    // Los shaders se preparan en segundo plano: si no, el primer cuadro congela
    // la pantalla un momento mientras el teléfono los compila.
    try { await renderer.compileAsync(escena, camara) } catch { /* se compilan al dibujar */ }
    if (!vivo || mia !== tanda) return
    ponerMarca()
  }

  // ---- tocar ----
  const rayo = new THREE.Raycaster()
  const lugarEn = (e: PointerEvent): string | null => {
    const r = lienzo.getBoundingClientRect()
    rayo.setFromCamera(new THREE.Vector2(
      ((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camara)
    const i = rayo.intersectObject(toques)[0]?.instanceId
    return i == null ? null : slots[i]
  }
  const dedos = new Set<number>()
  let bajo: { x: number; y: number } | null = null
  lienzo.addEventListener('pointerdown', e => {
    dedos.add(e.pointerId)
    adentro = true
    // Con dos dedos es zoom: que al levantarlos no toque una planta.
    bajo = dedos.size === 1 ? { x: e.clientX, y: e.clientY } : null
    alPasar(null)
  })
  lienzo.addEventListener('pointercancel', e => { dedos.delete(e.pointerId); bajo = null })
  lienzo.addEventListener('pointerleave', e => {
    if (e.pointerType === 'mouse') adentro = false
    alPasar(null)
  })
  lienzo.addEventListener('pointerup', e => {
    dedos.delete(e.pointerId)
    const b = bajo
    bajo = null
    if (!b || e.button > 0 || Math.hypot(e.clientX - b.x, e.clientY - b.y) > 8) return
    alTocar(lugarEn(e))
  })
  let abajo: string | null = null
  lienzo.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || e.buttons) return
    const s = lugarEn(e)
    lienzo.style.cursor = s ? 'pointer' : 'grab'
    if (!s && !abajo) return
    abajo = s
    const r = lienzo.getBoundingClientRect()
    alPasar(s ? { slot: s, x: e.clientX - r.left, y: e.clientY - r.top } : null)
  })

  acomodarCarteles()
  medir()
  observador.observe(caja)
  renderer.shadowMap.needsUpdate = true
  pedir()
  return {
    ponerPlantas, ver, acercar, limpiar, enfocar,
    elegir: (id: string | null) => { elegida = id; ponerMarca() },
    pantallaCompleta: (si: boolean) => {
      completa = si
      // Ocupando toda la pantalla no hay página que deslizar: se gira para cualquier lado.
      lienzo.style.touchAction = si ? 'none' : 'pan-y'
      medir()
    },
  }
}

export type Escena = Awaited<ReturnType<typeof crearEscena>>
