import { describe, it, expect } from 'vitest'
import { achicarFoto, medidasAchicadas, LADO_MAX } from '../achicarFoto'

describe('achicar foto', () => {
  it('el lado más largo queda en el máximo y se mantiene la proporción', () => {
    expect(medidasAchicadas(4000, 3000)).toEqual({ w: LADO_MAX, h: 960 })
    expect(medidasAchicadas(3000, 4000)).toEqual({ w: 960, h: LADO_MAX })
  })

  it('una foto chica no se agranda', () => {
    expect(medidasAchicadas(800, 600)).toEqual({ w: 800, h: 600 })
  })

  it('medidas rotas no explotan', () => {
    expect(medidasAchicadas(0, 600)).toEqual({ w: 0, h: 0 })
    expect(medidasAchicadas(NaN, 600)).toEqual({ w: 0, h: 0 })
  })

  it('lo que no es una foto se sube tal cual', async () => {
    const pdf = new File(['x'], 'receta.pdf', { type: 'application/pdf' })
    expect(await achicarFoto(pdf)).toBe(pdf)
  })

  it('si el navegador no puede achicarla, sube la original', async () => {
    // En el entorno de tests no hay createImageBitmap: tiene que caer a la original.
    const foto = new File(['x'], 'planta.jpg', { type: 'image/jpeg' })
    expect(await achicarFoto(foto)).toBe(foto)
  })
})
