// El armazón de una fila que se toca. Sólo la caja: el contenido lo pone quien la usa.
//
// POR QUÉ EXISTE
//
// Esta misma fila —56px de alto, `rounded-lg`, borde `#2a2a3a` sobre `#15151d`,
// el hover que corre el borde a lima— se escribió TRES veces: en el Panel, en la
// portada de la O.N.G. y en las tarjetas de variedad de Cosecha. Las dos
// primeras se unificaron el 28/08/2026 y quedó `FilaAccion`; la tercera seguía
// aparte porque no es un link a una ruta sino un botón que abre un modal, y por
// eso `FilaAccion` no le servía.
//
// Esa es toda la diferencia, y no justifica un segundo diseño. Acá el armazón se
// escribe una vez y elige la etiqueta: `Link` si hay `to`, `button` si hay
// `onClick`. Lo de adentro lo decide cada pantalla, que es lo único que de
// verdad cambia entre una acción y una variedad.
//
// LA ALTURA LA DA EL CONTENIDO, Y LOS TÍTULOS SE ALINEAN. (30/08/2026)
//
// Antes eran 56px fijos con el contenido centrado. Con seis filas donde dos
// llevan una segunda línea —«Ojo: el recibo va a salir sin CUIT»— eso deja los
// títulos a alturas distintas dentro de cada fila: en la de un renglón el
// título cae en el centro de los 56; en la de dos, ocho píxeles más arriba.
// Todas las filas medían lo mismo y ninguna línea de texto coincidía con la de
// al lado. Es lo que se ve como «desbalanceado» al recorrer la lista de arriba
// abajo, aunque cada fila por separado esté perfecta.
//
// Ahora el contenido se alinea ARRIBA y el padding es explícito (12px), así que
// el título arranca siempre a la misma distancia del borde de su fila y la
// segunda línea cuelga. Las filas dejan de medir todas igual —una con dos
// renglones es más alta, que es la verdad— y a cambio la columna de títulos
// queda a plomo.
//
// El mínimo táctil de 44 se mantiene: con 12px arriba y abajo, una fila de un
// solo renglón mide 42 y el `min-h` la lleva a 44 sin dejar el texto pegado al
// borde, que era el motivo por el que antes hacían falta 56.

import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { presionFila } from '../../lib/ui'

// `h-full` con `w-full`: en una grilla de dos columnas, la tarjeta que trae el
// aviso naranja («Ojo: el recibo va a salir sin CUIT») es mas alta que la de al
// lado, y sin esto la fila queda despareja y con el fondo cortado a distinta
// altura. El alto de la celda lo iguala `auto-rows-fr` en la grilla; esto hace
// que la tarjeta lo OCUPE. Los dos hacen falta: uno solo no alcanza.
// `presionFila` reemplaza al `transition-colors` que estaba: agrega el hundido
// al tocar sin perder la transición de color. Es la fila más tocada de la app
// —las seis acciones de la portada y las variedades de Cosecha—, y en el
// teléfono era la que menos contestaba: el `hover:` de acá abajo no existe con
// el dedo, así que entre el toque y la pantalla nueva no pasaba nada.
// 08/12/2026: de caja a tecla. Eran rectángulos de borde gris con 8 px de
// radio, todos iguales, y se leían como celdas de una planilla. Ahora: 12 px de
// radio, superficie con luz arriba (degradé de 2 tonos del mismo gris), y al
// pasar el mouse se levantan un píxel y el borde y la sombra toman el lima de
// la marca. Siguen siendo filas —el texto es lo que se lee—, pero se ven como
// algo que se aprieta.
const BASE = `group relative flex items-center gap-3 px-3.5 py-3 min-h-[52px] h-full rounded-xl border ${presionFila} transition-[color,background-color,border-color,box-shadow,transform] duration-200 text-left w-full`
const VIVA = 'border-white/[0.07] bg-[linear-gradient(180deg,#191922_0%,#13131a_100%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_1px_2px_rgba(0,0,0,0.4)] '
  + 'hover:border-[#a3e635]/35 hover:-translate-y-px hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_8px_24px_-10px_rgba(163,230,53,0.35)] '
  + 'focus-visible:outline-none focus-visible:border-[#a3e635]/60'
const APAGADA = 'border-white/[0.04] bg-[#0e0e14] hover:border-white/[0.09]'

export function FilaTocable({ to, onClick, apagada = false, etiqueta, children }: {
  /** Adónde lleva. Excluyente con `onClick`. */
  to?: string
  /** Qué hace, cuando no lleva a ningún lado (abrir un modal, por ejemplo). */
  onClick?: () => void
  /** Para lo que no se puede hacer todavía: mismo tamaño, menos peso. */
  apagada?: boolean
  /** El `aria-label`, cuando el contenido visible no alcanza para entenderla. */
  etiqueta?: string
  children: ReactNode
}) {
  const clase = `${BASE} ${apagada ? APAGADA : VIVA}`
  return to
    ? <Link to={to} aria-label={etiqueta} className={clase}>{children}</Link>
    : <button type="button" onClick={onClick} aria-label={etiqueta} className={clase}>{children}</button>
}
