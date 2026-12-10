import CreadorNutrientes from '../components/nutrientes/CreadorNutrientes'
import { cabecera, tituloPantalla, bajadaPantalla } from '../lib/ui'

export default function PaginaCreadorNutrientes() {
  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden bg-[#0a0a0f] text-[#d4d4dd] font-sans ct-page-scroll">
      {/* TopBar */}
      <div className={cabecera}>
        <div className="flex items-center gap-2 sm:gap-4 w-full">
          <div className="min-w-0">
            <h1 className={tituloPantalla}>
              Calculadora creadora de fertilizantes
            </h1>
            <div className={bajadaPantalla}>
              Perfil objetivo → sales e insumos necesarios
              <span className="hidden sm:inline"><span className="text-[#30303e] mx-1">│</span>Solver NNLS · base de sales · presets coco</span>
            </div>
          </div>
          <div className="flex-1" />
        </div>
      </div>

      <div className="px-3 sm:px-6 py-4 sm:py-5 pb-20 w-full">
        <CreadorNutrientes />
      </div>
    </div>
  )
}
