// Qué parte de una foto es la planta. Algunos bancos sólo publican folletos, con
// el nombre, los datos y el logo encima: acá se dice dónde mirar, en fracciones
// del ancho y del alto. Una foto que no está en la lista se usa entera.
//
// La lista es de cada instalación: depende de las fotos que cargó. Arranca vacía.

export interface Encuadre { x: number; y: number; w: number; h: number; /** Baja el brillo, para un fondo que no es oscuro. */ brillo?: number }
const ENTERA: Encuadre = { x: 0, y: 0, w: 1, h: 1 }

const ENCUADRES: [parteDeLaDireccion: string, e: Encuadre][] = []

export const encuadreDe = (url: string | null | undefined): Encuadre =>
  ENCUADRES.find(([p]) => url?.includes(p))?.[1] ?? ENTERA
