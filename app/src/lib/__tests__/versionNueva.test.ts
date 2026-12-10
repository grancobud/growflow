import { afterEach, describe, expect, it, vi } from 'vitest'
import { limpiarVersionVieja } from '../versionNueva'

afterEach(() => vi.unstubAllGlobals())

describe('limpiarVersionVieja', () => {
  it('saca el service worker y la app guardada, pero no los datos', async () => {
    const unregister = vi.fn().mockResolvedValue(true)
    const borrar = vi.fn().mockResolvedValue(true)
    vi.stubGlobal('navigator', { serviceWorker: { getRegistrations: async () => [{ unregister }] } })
    vi.stubGlobal('caches', { keys: async () => ['workbox-precache-v2-x', 'growflow-assets', 'growflow-api'], delete: borrar })
    await limpiarVersionVieja()
    expect(unregister).toHaveBeenCalledOnce()
    expect(borrar.mock.calls.map((c) => c[0])).toEqual(['workbox-precache-v2-x', 'growflow-assets'])
  })
  it('no falla en un navegador sin service worker', async () => {
    vi.stubGlobal('navigator', {})
    vi.stubGlobal('caches', undefined)
    await expect(limpiarVersionVieja()).resolves.toBeUndefined()
  })
})
