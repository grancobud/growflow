// Recargar NO alcanza para salir de una versión vieja: el service worker sirve
// el index.html guardado, que pide chunks que el deploy ya borró, y se vuelve
// al mismo error para siempre. Primero hay que sacar al service worker y lo que
// tiene guardado de la app. Los datos (growflow-api, localStorage) no se tocan.

const ES_DE_LA_APP = /^workbox-precache|^growflow-assets$/

export async function limpiarVersionVieja(): Promise<void> {
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations()) ?? []
    await Promise.all(regs.map((r) => r.unregister()))
  } catch { /* sin service worker no hay nada que sacar */ }
  try {
    const claves = await caches.keys()
    await Promise.all(claves.filter((c) => ES_DE_LA_APP.test(c)).map((c) => caches.delete(c)))
  } catch { /* sin caches tampoco */ }
}

export async function traerVersionNueva(): Promise<void> {
  // Si el navegador se cuelga limpiando, se recarga igual.
  await Promise.race([limpiarVersionVieja(), new Promise((r) => setTimeout(r, 3000))])
  window.location.reload()
}
