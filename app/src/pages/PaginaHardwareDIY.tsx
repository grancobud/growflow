import GuiaHardware from '../components/hardware/GuiaHardware'
import { cabecera, tituloPantalla, bajadaPantalla } from '../lib/ui'

export default function PaginaHardwareDIY() {
  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden bg-[#0a0a0f] text-[#d4d4dd] font-sans ct-page-scroll">
      {/* TopBar */}
      <div className={cabecera}>
        <div className="flex items-center gap-2 sm:gap-4 w-full">
          <div className="min-w-0">
            <h1 className={tituloPantalla}>
              Hardware DIY — Clon de Growcast
            </h1>
            <div className={bajadaPantalla}>
              Insumos, sensores y specs para armar tu controlador
              <span className="hidden sm:inline"><span className="text-[#30303e] mx-1">│</span>ESP32 + ESPHome · multi-sensor · 220V</span>
            </div>
          </div>
          <div className="flex-1" />
        </div>
      </div>

      <div className="px-3 sm:px-6 py-4 sm:py-5 pb-20 w-full">
        <GuiaHardware />
      </div>
    </div>
  )
}
