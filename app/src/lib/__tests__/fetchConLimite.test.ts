import { describe, it, expect, vi, afterEach } from 'vitest'
import { fetchConLimite, esSubida } from '../fetchConLimite'

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

/** Un fetch que no contesta nunca, salvo que lo corten. */
const colgado = () => vi.fn((_: unknown, init?: RequestInit) => new Promise<Response>((_, mal) => {
  init?.signal?.addEventListener('abort', () => mal(init.signal!.reason))
}))

describe('fetch con límite', () => {
  it('una consulta colgada falla al pasar el tiempo, en vez de quedar cargando', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', colgado())
    const p = fetchConLimite('https://x/rest/v1/plantas', {}, 1000)
    const fallo = expect(p).rejects.toThrow('tardó demasiado')
    await vi.advanceTimersByTimeAsync(1001)
    await fallo
  })

  it('una respuesta a tiempo pasa igual', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('ok')))
    const r = await fetchConLimite('https://x', {}, 1000)
    expect(await r.text()).toBe('ok')
  })

  it('una subida no tiene límite', async () => {
    const f = vi.fn(async () => new Response('ok'))
    vi.stubGlobal('fetch', f)
    const init = { method: 'POST', body: new Blob(['foto']) }
    expect(esSubida(init)).toBe(true)
    await fetchConLimite('https://x/storage', init, 1)
    expect(f).toHaveBeenCalledWith('https://x/storage', init)
  })

  it('respeta la señal de quien llama', async () => {
    vi.stubGlobal('fetch', colgado())
    const propia = new AbortController()
    const p = fetchConLimite('https://x', { signal: propia.signal }, 60_000)
    propia.abort(new Error('cancelado'))
    await expect(p).rejects.toThrow('cancelado')
  })
})
