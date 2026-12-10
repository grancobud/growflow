import { useState } from 'react'
import { Boxes, BookOpen } from 'lucide-react'
import GuiaRiego from '../components/hardware/GuiaRiego'
import InsumosRiego from '../components/hardware/InsumosRiego'
import { cabecera, tituloPantalla, bajadaPantalla, pestanas, pestana } from '../lib/ui'

export default function PaginaRiego() {
  const [tab, setTab] = useState<'insumos' | 'guia'>('insumos')
  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden bg-[#0a0a0f] text-[#d4d4dd] font-sans ct-page-scroll">
      {/* TopBar */}
      <div className={cabecera}>
        <div className="flex items-center gap-2 sm:gap-4 w-full">
          <div className="min-w-0">
            <h1 className={tituloPantalla}>
              Riego — Clon de Growcast
            </h1>
            <div className={bajadaPantalla}>
              Insumos, válvulas, bomba y crop steering
              <span className="hidden sm:inline"><span className="text-[#30303e] mx-1">│</span>P0/P1/P2 · ESP32 + ESPHome</span>
            </div>
          </div>
          <div className="flex-1" />
        </div>
        <div className={`${pestanas} mt-4 sm:w-fit`}>
          <button className={pestana(tab === 'insumos')} onClick={() => setTab('insumos')}><Boxes className="w-3.5 h-3.5" /> Insumos</button>
          <button className={pestana(tab === 'guia')} onClick={() => setTab('guia')}><BookOpen className="w-3.5 h-3.5" /> Guía</button>
        </div>
      </div>

      <div className="px-3 sm:px-6 py-4 sm:py-5 pb-20 w-full">
        {tab === 'insumos' ? <InsumosRiego /> : <GuiaRiego />}
      </div>
    </div>
  )
}
