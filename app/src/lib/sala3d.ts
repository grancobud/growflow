// La cuenta de la sala 3D: dónde va cada cama y cada planta. Sin dibujar nada.
import type { Area } from './areas'

/**
 * Medidas de una cama cuando el área no las tiene cargadas, en metros. Son las
 * del plan de cultivo de Florever, de donde viene el 3D.
 */
export const LARGO_CAMA = 2.1
export const ANCHO_CAMA = 1.2
/** Espacio entre camas. */
export const PASILLO = 0.75
/** Lo más chico y lo más grande que se dibuja: un dato mal cargado no rompe la escena. */
const MIN = 0.5, MAX = 8

export interface Lugar3D { slot: string; x: number; z: number; giro: number }
/** Una cama: su centro en X, su ancho (X) y su largo (Z), en metros. */
export interface Cama3D { nombre: string; x: number; ancho: number; largo: number; lugares: Lugar3D[] }

const medida = (m: number | null | undefined, porDefecto: number) =>
  m != null && Number.isFinite(m) && m > 0 ? Math.min(MAX, Math.max(MIN, m)) : porDefecto

/**
 * Cada área es una cama, una al lado de la otra y centradas en el origen. Los
 * lugares siguen la misma grilla que el tablero —columnas a lo largo, filas a lo
 * ancho— y llevan el mismo `slot`: mover una planta allá la mueve también acá.
 * El tamaño sale del largo y el ancho del área; si no están, el de una cama común.
 */
export function camasDe(areas: Pick<Area, 'id' | 'nombre' | 'cols' | 'rows' | 'ancho_m' | 'largo_m'>[]): Cama3D[] {
  const base = areas
    .filter(a => a.cols > 0 && a.rows > 0)
    .map(a => {
      const ancho = medida(a.ancho_m, ANCHO_CAMA), largo = medida(a.largo_m, LARGO_CAMA)
      // Las columnas van a lo largo. Si la grilla tiene más columnas que filas
      // pero el área se cargó más ancha que larga (o al revés), la cama se gira:
      // el lado con más lugares va siempre sobre el lado más largo.
      const girar = a.cols !== a.rows && (a.cols > a.rows) !== (largo >= ancho)
      return girar ? { a, ancho: largo, largo: ancho } : { a, ancho, largo }
    })
  const total = base.reduce((s, c) => s + c.ancho, 0) + PASILLO * Math.max(0, base.length - 1)
  let borde = -total / 2
  return base.map(({ a, ancho, largo }) => {
    const x = borde + ancho / 2
    borde += ancho + PASILLO
    const { cols, rows } = a
    return {
      nombre: a.nombre, x, ancho, largo,
      lugares: Array.from({ length: cols * rows }, (_, i) => {
        const col = i % cols, fila = Math.floor(i / cols)
        return {
          slot: `${a.id}-${i}`,
          x: x + ((fila + 0.5) / rows - 0.5) * (ancho - 0.06),
          z: ((col + 0.5) / cols - 0.5) * (largo - 0.06),
          giro: (i * 2.4) % (Math.PI * 2),
        }
      }),
    }
  })
}

/** Lo que ocupan todas las camas juntas: ancho total (X) y el largo de la más larga (Z). */
export function tamanoSala(camas: Cama3D[]): { ancho: number; largo: number } {
  if (!camas.length) return { ancho: ANCHO_CAMA, largo: LARGO_CAMA }
  const izq = Math.min(...camas.map(c => c.x - c.ancho / 2))
  const der = Math.max(...camas.map(c => c.x + c.ancho / 2))
  return { ancho: der - izq, largo: Math.max(...camas.map(c => c.largo)) }
}

/** Dónde van las luces de una cama, a lo largo: una cada metro y algo, centradas. */
export function lucesDe(largo: number): number[] {
  const n = Math.max(1, Math.round(largo / 1.05))
  return Array.from({ length: n }, (_, k) => ((k + 0.5) / n - 0.5) * largo)
}

export type Etapa3D = 'plantula' | 'vege' | 'flora'

/** Qué dibujo le toca a cada fase. Una que no se conoce se dibuja en vegetativo. */
export function etapaDe(fase: string | null | undefined): Etapa3D {
  if (/^(germinaci|pl[aá]ntula)/i.test(fase ?? '')) return 'plantula'
  return /^(flor|secad|curad|cosechad)/i.test(fase ?? '') ? 'flora' : 'vege'
}

/** El tamaño del dibujo: las plántulas, todas iguales; después crece con los días. 1 es el modelo tal cual. */
export function tallaDe(fase: string | null | undefined, dias: number | null): number {
  const e = etapaDe(fase)
  const entre = (desde: number, hasta: number, min: number, max: number) =>
    +(min + (max - min) * Math.min(1, Math.max(0, ((dias ?? desde) - desde) / (hasta - desde)))).toFixed(3)
  if (e === 'plantula') return 1 // todas iguales
  return e === 'vege' ? entre(14, 40, 0.8, 1.15) : entre(28, 60, 0.8, 1.05)
}

/**
 * Qué planta va en cada lugar. Las ubicadas, en el suyo; las sueltas llenan los
 * lugares libres sólo para el dibujo: no se guarda nada. `afuera` son las que no entran.
 */
export function ocupar<P extends { id: string; slot: string | null }>(camas: Cama3D[], plantas: P[]) {
  const slots = camas.flatMap(c => c.lugares.map(l => l.slot))
  const validos = new Set(slots)
  const enSlot = new Map<string, P>()
  const sueltas: P[] = []
  for (const p of plantas) {
    if (p.slot && validos.has(p.slot) && !enSlot.has(p.slot)) enSlot.set(p.slot, p)
    else sueltas.push(p)
  }
  const provisorias = new Set<string>()
  let k = 0
  for (const s of slots) {
    if (k >= sueltas.length) break
    if (enSlot.has(s)) continue
    enSlot.set(s, sueltas[k])
    provisorias.add(sueltas[k].id)
    k++
  }
  return { enSlot, provisorias, afuera: sueltas.length - k }
}
