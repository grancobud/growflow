import { Link } from 'react-router-dom'
import { Home, SearchX } from 'lucide-react'
import { Marca } from '../components/Marca'
import { btnPrimario, cabecera, tituloPantalla, bajadaPantalla } from '../lib/ui'

/** 404: la ruta `*`. */
export default function Pagina404() {
  return (
    <div className="min-h-[100dvh] flex-1 bg-[#0a0a0f] text-[#d4d4dd] font-sans flex items-center justify-center p-4">
      <div className={`${cabecera} w-full max-w-md mx-0! mt-0! p-6! sm:p-8! text-center`}>
        <Link to="/" className="inline-flex mb-6" aria-label="Volver al inicio">
          <Marca tamano="md" />
        </Link>
        <span aria-hidden className="ficha-3d mx-auto mb-5 w-14 h-14 rounded-2xl flex items-center justify-center border border-[#2c3a1a] bg-[#a3e635]/[0.08]">
          <SearchX className="w-7 h-7 text-[#a3e635]" />
        </span>
        <h1 className={tituloPantalla}>Página no encontrada</h1>
        <p className={bajadaPantalla}>El enlace no existe o cambió de lugar.</p>
        <Link to="/" className={`${btnPrimario} w-full mt-6`}>
          <Home className="w-4 h-4" /> Ir al inicio
        </Link>
      </div>
    </div>
  )
}
