/**
 * El fetch que usa Supabase, con un tiempo máximo.
 *
 * Con la señal del celular cortada a medias, una consulta puede quedar colgada
 * sin respuesta y sin error: la pantalla se queda cargando para siempre y nadie
 * sabe si tocar algo. Con el límite, la consulta falla y la pantalla muestra el
 * error como cualquier otro, con su botón para reintentar.
 *
 * Las subidas de archivos no tienen límite: una foto o un PDF por datos móviles
 * puede tardar más, y cortarla a la mitad sería peor.
 */
export const LIMITE_MS = 30_000

export function esSubida(init?: RequestInit): boolean {
  const b = init?.body
  return typeof Blob !== 'undefined' && b instanceof Blob
    || typeof FormData !== 'undefined' && b instanceof FormData
    || typeof ArrayBuffer !== 'undefined' && b instanceof ArrayBuffer
}

export function fetchConLimite(entrada: RequestInfo | URL, init?: RequestInit, ms = LIMITE_MS): Promise<Response> {
  if (esSubida(init) || typeof AbortController === 'undefined') return fetch(entrada, init)
  const control = new AbortController()
  const reloj = setTimeout(() => control.abort(new DOMException('La conexión tardó demasiado. Probá de nuevo.', 'TimeoutError')), ms)
  // Si quien llama ya traía su propia señal, cortar por cualquiera de las dos.
  const suya = init?.signal
  if (suya) {
    if (suya.aborted) control.abort(suya.reason)
    else suya.addEventListener('abort', () => control.abort(suya.reason), { once: true })
  }
  return fetch(entrada, { ...init, signal: control.signal }).finally(() => clearTimeout(reloj))
}
