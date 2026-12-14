// «¿Qué querés hacer?» arriba del cultivo.
//
// POR QUÉ CERRADA POR DEFECTO
//
// Las nueve acciones en fila miden unos 640px en un teléfono. Cultivo no es una
// pantalla de entrada: es Plantas, y a Plantas se entra a mirar las plantas. Una
// botonera abierta empujaría la primera planta abajo del pliegue TODAS las
// veces, para ofrecer algo que se usa una vez por semana. Cerrada cuesta 44px y
// sigue estando a un toque.
//
// Es el mismo trato que ya hace la O.N.G. con «ver todo»: lo de todos los días
// arriba, el resto detrás de un botón. Acá no hay «lo de todos los días» porque
// ninguna de las nueve lo es —cargar plantas o crear un área se hacen al empezar
// un ciclo, no cada mañana—, así que van las nueve juntas.
//
// Sin animación de altura, a propósito: se muestra o no se muestra. Animar el
// alto de un bloque que crece 640px es lo que hace saltar la pantalla en el
// teléfono, y el movimiento que aporta no vale lo que cuesta.

import { useState } from 'react'
import { ChevronDown, Wrench } from 'lucide-react'
import { FilaAccion } from './ong/FilaAccion'
import { ACCIONES_CULTIVO, saleDeCultivo } from '../lib/accionesOng'
import { tarjetaLimpia, tituloSeccion } from '../lib/ui'

export function BotoneraCultivo() {
  const [abierta, setAbierta] = useState(false)

  return (
    <section className={`${tarjetaLimpia} overflow-hidden`}>
      <button onClick={() => setAbierta(v => !v)}
        aria-expanded={abierta}
        className="group w-full flex items-center gap-3 px-4 lg:px-5 py-3 min-h-[52px] text-left hover:bg-white/[0.06] transition-colors">
        <span aria-hidden className="ficha-3d w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 border border-[#2c3a1a] bg-[#a3e635]/[0.08]">
          <Wrench className="w-4 h-4 text-[#a3e635]" strokeWidth={1.8} />
        </span>
        <span className={tituloSeccion}>
          ¿Qué querés hacer?
        </span>
        <span className="px-2 py-0.5 rounded-full bg-white/[0.05] text-[13px] font-medium text-[#a6a6b5] tabular-nums">{ACCIONES_CULTIVO.length}</span>
        <ChevronDown aria-hidden
          className={`w-4 h-4 text-[#8a8a9c] ml-auto flex-shrink-0 transition-transform ${abierta ? 'rotate-180' : ''}`} />
      </button>

      {abierta && (
        <div className="px-4 lg:px-5 pb-4 lg:pb-5 border-t border-white/[0.07] pt-4 grid gap-2 sm:gap-2.5 sm:grid-cols-2 auto-rows-fr">
          {ACCIONES_CULTIVO.map(a => (
            <FilaAccion key={a.id} a={a} detalle sale={saleDeCultivo(a)} />
          ))}
        </div>
      )}
    </section>
  )
}
