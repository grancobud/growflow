import { describe, it, expect } from 'vitest'
import { camasDe, ocupar, etapaDe, tallaDe, tamanoSala, lucesDe, ANCHO_CAMA, LARGO_CAMA, PASILLO } from '../sala3d'

const area = (id: string, cols: number, rows: number, ancho_m: number | null = null, largo_m: number | null = null) =>
  ({ id, nombre: `Área ${id}`, cols, rows, ancho_m, largo_m })

describe('sala 3D', () => {
  it('cada área es una cama, centradas, con todos sus lugares', () => {
    const c = camasDe([area('a', 6, 3), area('b', 4, 2), area('c', 6, 3)])
    expect(c.map(x => x.nombre)).toEqual(['Área a', 'Área b', 'Área c'])
    expect(c.map(x => x.lugares.length)).toEqual([18, 8, 18])
    expect(c[1].x).toBeCloseTo(0)
    expect(c[0].x).toBeCloseTo(-c[2].x)
  })

  it('sin medidas, la cama común; con medidas, las del área', () => {
    const [comun, medida] = camasDe([area('a', 6, 3), area('b', 2, 2, 1, 1.5)])
    expect([comun.ancho, comun.largo]).toEqual([ANCHO_CAMA, LARGO_CAMA])
    expect([medida.ancho, medida.largo]).toEqual([1, 1.5])
    expect(medida.x - comun.x).toBeCloseTo(ANCHO_CAMA / 2 + PASILLO + 0.5)
  })

  it('una medida absurda no rompe la escena', () => {
    const [c] = camasDe([area('a', 2, 2, 0, 500)])
    expect(c.ancho).toBe(ANCHO_CAMA)
    expect(c.largo).toBe(8)
  })

  it('los lugares siguen la grilla del tablero: columnas a lo largo, filas a lo ancho', () => {
    const [c] = camasDe([area('a', 3, 2)])
    expect(c.lugares[0].z).toBeLessThan(c.lugares[1].z)
    expect(c.lugares[0].x).toBeCloseTo(c.lugares[1].x)
    expect(c.lugares[3].x).toBeGreaterThan(c.lugares[0].x)
    expect(c.lugares[3].z).toBeCloseTo(c.lugares[0].z)
  })

  it('el lado con más lugares va sobre el lado más largo de la cama', () => {
    // Sala 2 de Aguará: 3,75 × 1,85 m con grilla de 11 × 7. Sin girar, quedaban
    // 11 plantas en 1,85 m (17 cm cada una) y 7 en 3,75 m.
    const [c] = camasDe([area('a', 11, 7, 3.75, 1.85)])
    expect([c.ancho, c.largo]).toEqual([1.85, 3.75])
    const paso = (a: number, b: number) => Math.abs(a - b)
    const aLoLargo = paso(c.lugares[0].z, c.lugares[1].z), aLoAncho = paso(c.lugares[0].x, c.lugares[11].x)
    expect(aLoLargo).toBeGreaterThan(0.3) // 34 cm entre plantas
    expect(aLoAncho).toBeGreaterThan(0.25) // 26 cm
    // Con la grilla y las medidas en el mismo sentido, no se toca.
    const [d] = camasDe([area('b', 11, 7, 1.85, 3.75)])
    expect([d.ancho, d.largo]).toEqual([1.85, 3.75])
  })

  it('ninguna planta cae fuera de su cama ni repite lugar', () => {
    const c = camasDe([area('a', 6, 3), area('b', 5, 4, 2, 3)])
    for (const cama of c) for (const l of cama.lugares) {
      expect(Math.abs(l.x - cama.x)).toBeLessThan(cama.ancho / 2)
      expect(Math.abs(l.z)).toBeLessThan(cama.largo / 2)
    }
    const slots = c.flatMap(x => x.lugares.map(l => l.slot))
    expect(new Set(slots).size).toBe(38)
    expect(slots[0]).toBe('a-0')
  })

  it('el tamaño de la sala abarca todas las camas', () => {
    const c = camasDe([area('a', 2, 2, 1, 2), area('b', 2, 2, 1, 4)])
    expect(tamanoSala(c)).toEqual({ ancho: 2 + PASILLO, largo: 4 })
  })

  it('las luces van repartidas a lo largo, sin salirse', () => {
    expect(lucesDe(2.1)).toHaveLength(2)
    expect(lucesDe(0.6)).toEqual([0])
    for (const z of lucesDe(5)) expect(Math.abs(z)).toBeLessThan(2.5)
  })

  it('respeta la planta ubicada y completa con las sueltas', () => {
    const c = camasDe([area('a', 6, 9)])
    const plantas = [{ id: 'p1', slot: 'a-3' }, ...Array.from({ length: 54 }, (_, i) => ({ id: `s${i}`, slot: null }))]
    const r = ocupar(c, plantas)
    expect(r.enSlot.get('a-3')?.id).toBe('p1')
    expect(r.provisorias.has('p1')).toBe(false)
    expect(r.enSlot.size).toBe(54)
    expect(r.afuera).toBe(1)
  })

  it('una planta con un lugar que ya no existe no se pierde', () => {
    const r = ocupar(camasDe([area('a', 6, 9)]), [{ id: 'p', slot: 'otra-1' }])
    expect([...r.enSlot.values()].map(p => p.id)).toEqual(['p'])
    expect(r.provisorias.has('p')).toBe(true)
  })

  it('cada fase tiene su dibujo, y cambia al pasar de etapa', () => {
    expect(['Germinacion', 'Plantula', 'Plántula'].map(etapaDe)).toEqual(['plantula', 'plantula', 'plantula'])
    expect(etapaDe('Vegetativo')).toBe('vege')
    expect(etapaDe('Floracion')).toBe('flora')
    expect(etapaDe('Una nueva')).toBe('vege')
    expect(etapaDe(null)).toBe('vege')
  })

  it('las plántulas son todas iguales; después crecen con los días y no se pasan', () => {
    expect([2, 8, 24, null].map(d => tallaDe('Plantula', d))).toEqual([1, 1, 1, 1])
    expect(tallaDe('Vegetativo', 30)).toBeGreaterThan(tallaDe('Vegetativo', 15))
    expect(tallaDe('Vegetativo', 300)).toBe(1.15)
  })

  it('sin áreas no rompe', () => {
    expect(camasDe([])).toEqual([])
    expect(ocupar([], [{ id: 'p', slot: null }]).afuera).toBe(1)
  })
})
