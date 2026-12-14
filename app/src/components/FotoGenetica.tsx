import { useEffect, useRef, useState } from 'react'
import { Leaf } from 'lucide-react'
import { urlDeFoto } from '../lib/archivos'
import { recortar } from '../lib/recorte'
import { encuadreDe } from '../lib/encuadres'

/**
 * La foto de una genética. Vengan de donde vengan, todas se ven igual: la planta
 * sola, sobre el mismo fondo oscuro con luz verde.
 *
 * - Con fondo claro (las de los bancos): se recorta la planta.
 * - Cualquier otra: se encuadra la planta (los folletos traen texto y marcos) y
 *   se funde en el fondo con los bordes redondos, sin una sola línea recta.
 * - Sin foto: una hoja, para que la grilla no quede despareja.
 */
const ESCENA = 'radial-gradient(62% 60% at 50% 46%, rgba(163,230,53,0.22), rgba(52,201,122,0.08) 55%, transparent 82%), linear-gradient(180deg, #12171a 0%, #0d0e12 100%)'
const TONO = 'saturate(1.06) contrast(1.06) brightness(1.02)'
const BORDES_RECORTE = 'linear-gradient(90deg, transparent, #000 10%, #000 90%, transparent), linear-gradient(180deg, #000 72%, transparent 99%)'
const REDONDO = 'radial-gradient(ellipse 50% 54% at 50% 46%, #000 48%, rgba(0,0,0,0.75) 68%, transparent 100%)'
// Más cerrado, para las que tienen un fondo claro que no se pudo sacar.
const CERRADO = 'radial-gradient(ellipse 44% 50% at 50% 48%, #000 30%, rgba(0,0,0,0.6) 60%, transparent 100%)'

export function FotoGenetica({ valor, nombre, referencia = false, className = '' }: { referencia?: boolean; valor: string | null | undefined; nombre: string; className?: string }) {
  const [foto, setFoto] = useState<{ de: string; url: string; recorte: string | null } | null>(null)
  const [fallo, setFallo] = useState<string | null>(null)
  const [tam, setTam] = useState<{ url: string; w: number; h: number } | null>(null)
  // La foto se baja y se recorta recién cuando la tarjeta está por entrar en
  // pantalla. Antes se hacían todas juntas al abrir Genéticas, y el recorte corre
  // en el procesador del teléfono: la página quedaba trabada.
  const caja = useRef<HTMLDivElement>(null)
  const [cerca, setCerca] = useState(typeof IntersectionObserver === 'undefined')
  useEffect(() => {
    const el = caja.current
    if (cerca || !el) return
    const obs = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) setCerca(true) }, { rootMargin: '300px' })
    obs.observe(el)
    return () => obs.disconnect()
  }, [cerca])
  useEffect(() => {
    if (!valor || !cerca) return
    let vigente = true
    urlDeFoto(valor)
      .then(async url => {
        const recorte = await recortar(url)
        if (vigente) setFoto({ de: valor, url, recorte })
      })
      .catch(() => { if (vigente) setFallo(valor) })
    return () => { vigente = false }
  }, [valor, cerca])

  const lista = foto && foto.de === valor ? foto : null
  const vacia = !valor || fallo === valor
  const e = encuadreDe(valor)
  const medida = tam && tam.url === lista?.url ? tam : null
  return (
    <div ref={caja} className={`relative overflow-hidden ${className}`} style={{ background: ESCENA }}>
      {vacia && (
        <div className="absolute inset-0 flex items-center justify-center" title="Todavía sin foto">
          <Leaf aria-hidden className="w-14 h-14 text-[#a3e635]/30" strokeWidth={1.1} />
        </div>
      )}
      {!vacia && !lista && <div className="absolute inset-0 animate-pulse bg-white/[0.03]" />}
      {!vacia && lista && (lista.recorte ? (
        <img src={lista.recorte} alt={nombre} decoding="async"
          className="absolute left-1/2 -translate-x-1/2 bottom-0 h-[94%] w-auto max-w-none transition-transform duration-500 ease-out motion-safe:group-hover:scale-[1.04]"
          style={{ filter: `${TONO} drop-shadow(0 0 18px rgba(163,230,53,0.16))`, maskImage: BORDES_RECORTE, WebkitMaskImage: BORDES_RECORTE, maskComposite: 'intersect', WebkitMaskComposite: 'source-in' }} />
      ) : (
        // La ventana tiene la forma del encuadre; la foto va corrida adentro. `lighten`
        // deja pasar el fondo de la tarjeta donde la foto es negra.
        <div className="absolute left-1/2 -translate-x-1/2 top-0 h-full overflow-hidden transition-transform duration-500 ease-out motion-safe:group-hover:scale-[1.04]"
          style={{
            aspectRatio: medida ? `${e.w * medida.w} / ${e.h * medida.h}` : '1 / 1', opacity: medida ? 1 : 0,
            mixBlendMode: 'lighten', maskImage: e.brillo ? CERRADO : REDONDO, WebkitMaskImage: e.brillo ? CERRADO : REDONDO,
          }}>
          <img src={lista.url} alt={nombre} decoding="async" referrerPolicy="no-referrer" onError={() => setFallo(valor ?? null)}
            onLoad={ev => setTam({ url: lista.url, w: ev.currentTarget.naturalWidth, h: ev.currentTarget.naturalHeight })}
            className="absolute max-w-none"
            style={{ width: `${100 / e.w}%`, height: `${100 / e.h}%`, left: `${-100 * e.x / e.w}%`, top: `${-100 * e.y / e.h}%`, filter: e.brillo ? `saturate(0.95) contrast(1.2) brightness(${e.brillo})` : TONO }} />
        </div>
      ))}
      {referencia && !vacia && <span className="absolute z-10 top-2.5 left-2.5 rounded-full bg-black/60 px-2 py-0.5 text-[13px] text-[#d4d4dd]">Referencia</span>}
      {/* El pie se funde con la tarjeta: la foto no termina en una línea. */}
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[#101016] to-transparent pointer-events-none" />
    </div>
  )
}
