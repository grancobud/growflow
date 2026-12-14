/**
 * Sacarle el fondo claro a la foto de una genética.
 *
 * Las fotos de los bancos vienen sobre fondo blanco o crema: sobre la app negra
 * se ven como un cuadrado pegado. Si el borde de la foto es claro y parejo, ese
 * color es el fondo y se vuelve transparente. Si no, la foto se deja como está.
 */
const FONDO = 46      // distancia al color del fondo: de acá para abajo, es fondo
const PLANTA = 100    // de acá para arriba, es planta; en el medio, borde suave
const HUECO = 90      // px de un hueco entre hojas para sacarlo también: menos, es brillo de resina

function mediana(v: number[]): number {
  return v.sort((a, b) => a - b)[v.length >> 1]
}

/** Color del fondo si la foto tiene uno claro y parejo; si no, null. */
export function fondoClaro(d: Uint8ClampedArray, w: number, h: number): [number, number, number] | null {
  const px: number[] = []
  for (let x = 0; x < w; x++) px.push(x)
  for (let y = 0; y < h * 0.4; y++) px.push(y * w, y * w + w - 1)
  const c = [0, 1, 2].map(k => mediana(px.map(p => d[p * 4 + k]))) as [number, number, number]
  if (Math.min(...c) < 180) return null
  const iguales = px.filter(p => Math.hypot(d[p * 4] - c[0], d[p * 4 + 1] - c[1], d[p * 4 + 2] - c[2]) < FONDO).length
  return iguales / px.length > 0.7 ? c : null
}

/** Vuelve transparente el fondo, sobre los mismos píxeles. Devuelve si había algo para sacar. */
export function quitarFondo(d: Uint8ClampedArray, w: number, h: number): boolean {
  const c = fondoClaro(d, w, h)
  if (!c) return false
  const n = w * h
  const dist = new Float32Array(n)
  for (let p = 0; p < n; p++) dist[p] = Math.hypot(d[p * 4] - c[0], d[p * 4 + 1] - c[1], d[p * 4 + 2] - c[2])

  // Manchas del color del fondo: se sacan las que tocan el borde y los huecos grandes.
  const visto = new Uint8Array(n)
  const fondo = new Uint8Array(n)
  for (let s = 0; s < n; s++) {
    if (visto[s] || dist[s] >= FONDO) continue
    const mancha = [s]
    visto[s] = 1
    let toca = false
    for (let i = 0; i < mancha.length; i++) {
      const p = mancha[i], x = p % w, y = (p / w) | 0
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) toca = true
      for (const [q, ok] of [[p - 1, x > 0], [p + 1, x < w - 1], [p - w, y > 0], [p + w, y < h - 1]] as const) {
        if (ok && !visto[q] && dist[q] < FONDO) { visto[q] = 1; mancha.push(q) }
      }
    }
    if (toca || mancha.length > HUECO) for (const p of mancha) fondo[p] = 1
  }

  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = y * w + x
    if (fondo[p]) { d[p * 4 + 3] = 0; continue }
    let cerca = false
    for (let j = -2; j <= 2 && !cerca; j++) for (let i = -2; i <= 2; i++) {
      if (x + i >= 0 && x + i < w && y + j >= 0 && y + j < h && fondo[p + j * w + i]) { cerca = true; break }
    }
    if (!cerca) continue
    const a = Math.min(1, Math.max(0.05, (dist[p] - FONDO * 0.5) / (PLANTA - FONDO * 0.5)))
    // Se le resta al color lo que tiene mezclado del fondo: sin esto queda un halo blanco.
    for (let k = 0; k < 3; k++) d[p * 4 + k] = (d[p * 4 + k] - (1 - a) * c[k]) / a
    d[p * 4 + 3] = a * 255
  }
  return true
}

const LADO = 720
const hechos = new Map<string, Promise<string | null>>()

/** URL de la foto sin fondo, o null si no tiene fondo claro o el sitio no deja leerla. */
export function recortar(url: string): Promise<string | null> {
  let r = hechos.get(url)
  if (!r) hechos.set(url, r = hacer(url).catch(() => null))
  return r
}

async function hacer(url: string): Promise<string | null> {
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.referrerPolicy = 'no-referrer'
  img.src = url
  await img.decode()
  const k = Math.min(1, LADO / Math.max(img.naturalWidth, img.naturalHeight))
  const lienzo = document.createElement('canvas')
  lienzo.width = Math.round(img.naturalWidth * k)
  lienzo.height = Math.round(img.naturalHeight * k)
  const ctx = lienzo.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(img, 0, 0, lienzo.width, lienzo.height)
  const datos = ctx.getImageData(0, 0, lienzo.width, lienzo.height)
  if (!quitarFondo(datos.data, lienzo.width, lienzo.height)) return null
  ctx.putImageData(datos, 0, 0)
  const blob = await new Promise<Blob | null>(ok => lienzo.toBlob(ok, 'image/webp', 0.9))
  return blob && URL.createObjectURL(blob)
}
