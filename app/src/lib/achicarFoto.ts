/**
 * Achicar una foto antes de subirla.
 *
 * Una foto del celular o de la página de un banco pesa 2 o 3 MB. Así subida,
 * cada tarjeta de Genéticas la baja entera y el teléfono la tiene que decodificar
 * y recortar: con quince genéticas, la pantalla queda trabada varios segundos.
 * Achicada a 1280 px de lado en webp pesa unos 100 a 200 KB y se ve igual.
 */
export const LADO_MAX = 1280
const CALIDAD = 0.85

/** El tamaño final: el lado más largo hasta `lado`, sin agrandar nunca. */
export function medidasAchicadas(w: number, h: number, lado = LADO_MAX): { w: number; h: number } {
  if (!(w > 0 && h > 0)) return { w: 0, h: 0 }
  const k = Math.min(1, lado / Math.max(w, h))
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) }
}

/**
 * La foto achicada, o la original si no hace falta o no se puede (un archivo que
 * no es imagen, un navegador sin canvas). Nunca falla: subir la original es
 * mejor que no subir nada.
 */
export async function achicarFoto(file: File, lado = LADO_MAX): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.type === 'image/svg+xml') return file
  try {
    const bmp = await createImageBitmap(file)
    const { w, h } = medidasAchicadas(bmp.width, bmp.height, lado)
    // Chica y liviana ya: se deja como vino.
    if (w === bmp.width && file.size < 400 * 1024) { bmp.close(); return file }
    const lienzo = document.createElement('canvas')
    lienzo.width = w
    lienzo.height = h
    const ctx = lienzo.getContext('2d')
    if (!ctx) { bmp.close(); return file }
    ctx.drawImage(bmp, 0, 0, w, h)
    bmp.close()
    const blob = await new Promise<Blob | null>(ok => lienzo.toBlob(ok, 'image/webp', CALIDAD))
    if (!blob || blob.size >= file.size) return file
    const nombre = file.name.replace(/\.[^.]+$/, '') + '.webp'
    return new File([blob], nombre, { type: 'image/webp' })
  } catch {
    return file
  }
}
