// La sala en 3D: las camas con sus luces y sus plantas, cada una según su etapa.
// Se gira, se acerca y al tocar una planta la cámara va hasta ella. Reemplaza al tablero plano.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { Box, ChevronLeft, ChevronRight, Droplets, Loader2, Maximize2, Minimize2, Minus, Plus, Sprout, UserRound, X } from 'lucide-react'
import { camasDe, ocupar, etapaDe, tallaDe } from '../../lib/sala3d'
import { etiquetaFase } from '../../lib/cultivo'
import { useDialogo } from '../../lib/useDialogo'
import type { Area } from '../../lib/areas'
import { FotoGenetica } from '../FotoGenetica'
import { crearEscena, type Encima, type Escena, type Vista } from './escena'

export interface Planta3D {
  id: string; codigo: string | null; apodo: string | null; slot: string | null
  genetica_id: string | null; fase: string; dias: number | null
  /** El nombre del paciente al que está asignada; null si no tiene. */
  paciente?: string | null
}

interface Props {
  areas: Area[]
  plantas: Planta3D[]
  variedadDe: (p: Planta3D) => { nombre: string; foto: string | null }
  colorRiego: (p: Planta3D) => string
  riegoDe: (p: Planta3D) => string
  regadaHoy: (p: Planta3D) => boolean
  onRegar: (p: Planta3D) => Promise<void>
  /** Con un modo que actúa al tocar (mover, fumigar…), el toque va a la pantalla y no abre la ficha. */
  alTocar: ((slot: string, planta: Planta3D | undefined) => void) | null
  /** La que se está moviendo. */
  moviendo: string | null
  /** El dispositivo no puede con el 3D. */
  alFallar: () => void
}

const boton = 'inline-flex items-center justify-center min-h-[44px] rounded-xl border bg-[#14141b]/90 text-[14px] font-medium whitespace-nowrap transition-colors'
const apagado = 'border-white/[0.1] text-[#d4d4dd] hover:text-white'
const prendido = 'border-[#a3e635]/60 text-[#ecfccb]'

export default function Sala3D({ areas, plantas, variedadDe, colorRiego, riegoDe, regadaHoy, onRegar, alTocar, moviendo, alFallar }: Props) {
  const caja = useRef<HTMLDivElement>(null)
  const sitio = useRef<HTMLDivElement>(null)
  // El 3D vive en un div propio que se muda de la página a la pantalla completa sin rearmarse.
  const [casa] = useState(() => document.createElement('div'))
  const [escena, setEscena] = useState<Escena | null>(null)
  const [error, setError] = useState(false)
  const [vista, setVista] = useState<Vista>('general')
  const [elegida, setElegida] = useState<string | null>(null)
  const [encima, setEncima] = useState<Encima | null>(null)
  const [regando, setRegando] = useState(false)
  const [completa, setCompleta] = useState(false)
  const refDialogo = useDialogo(() => setCompleta(false), completa)

  // Por contenido y no por identidad: recargar la pantalla no rearma el 3D entero.
  const firma = JSON.stringify(areas.map(a => [a.id, a.nombre, a.cols, a.rows, a.ancho_m, a.largo_m]))
  const camas = useMemo(() => camasDe((JSON.parse(firma) as [string, string, number, number, number | null, number | null][])
    .map(([id, nombre, cols, rows, ancho_m, largo_m]) => ({ id, nombre, cols, rows, ancho_m, largo_m }))), [firma])
  const { enSlot, provisorias, afuera } = useMemo(() => ocupar(camas, plantas), [camas, plantas])
  /** En el orden en que están en las camas, que es el que siguen las flechas. */
  const enOrden = useMemo(() => camas.flatMap(c => c.lugares).filter(l => enSlot.has(l.slot))
    .map(l => ({ slot: l.slot, planta: enSlot.get(l.slot)! })), [camas, enSlot])

  useLayoutEffect(() => {
    const destino = completa ? document.body : sitio.current
    destino?.appendChild(casa)
    escena?.pantallaCompleta(completa)
  }, [completa, casa, escena])
  useEffect(() => () => casa.remove(), [casa])

  // La escena se arma una vez y el toque cambia con el modo: siempre el último.
  const toque = useRef<(slot: string | null) => void>(() => {})
  const fallo = useRef(alFallar)
  useEffect(() => {
    fallo.current = alFallar
    toque.current = s => {
      const p = s ? enSlot.get(s) : undefined
      if (!alTocar) setElegida(p?.id ?? null)
      else if (s) alTocar(s, p)
    }
  })

  useEffect(() => {
    if (!caja.current) return
    let cancelado = false
    let mia: Escena | null = null
    crearEscena(caja.current, { camas, alTocar: s => toque.current(s), alPasar: setEncima })
      .then(e => { if (cancelado) e.limpiar(); else { mia = e; setEscena(e) } })
      .catch(() => { if (!cancelado) { setError(true); fallo.current() } })
    return () => { cancelado = true; mia?.limpiar(); setEscena(null) }
  }, [camas])

  // El dibujo se rehace sólo si cambió algo que se ve.
  const dibujo = JSON.stringify(enOrden.map(({ slot, planta: p }) => ({
    id: p.id, slot, etapa: etapaDe(p.fase), talla: tallaDe(p.fase, p.dias),
  })))
  useEffect(() => { escena?.ponerPlantas(JSON.parse(dibujo)) }, [escena, dibujo])

  const resaltada = alTocar ? moviendo : null
  useEffect(() => { escena?.elegir(resaltada) }, [escena, resaltada])
  const slotElegido = (!alTocar && enOrden.find(x => x.planta.id === elegida)?.slot) || null
  useEffect(() => { escena?.enfocar(slotElegido) }, [escena, slotElegido])

  const planta = slotElegido ? enSlot.get(slotElegido) : undefined
  const variedad = planta && variedadDe(planta)
  const camaDe = (slot: string) => camas.find(c => c.lugares.some(l => l.slot === slot))?.nombre
  const pasar = (n: number) => {
    const i = enOrden.findIndex(x => x.planta.id === elegida)
    setElegida(enOrden[(i + n + enOrden.length) % enOrden.length]?.planta.id ?? null)
  }
  const regar = async () => {
    if (!planta) return
    setRegando(true)
    try { await onRegar(planta) } finally { setRegando(false) }
  }
  const bajoElMouse = encima && !planta ? enSlot.get(encima.slot) : undefined

  const vistas: [Vista, string][] = [['general', 'Toda la sala'],
    ...(camas.length > 1 ? camas.map((c, k): [Vista, string] => [`cama-${k}`, c.nombre]) : []), ['arriba', 'Desde arriba']]

  const corto: Partial<Record<Vista, string>> = { general: 'Todo', arriba: 'Arriba' }

  // Sin 3D (teléfono muy viejo) queda el tablero de siempre: no se muestra nada roto.
  if (error) return null

  return (
    <section aria-label="La sala en 3D" className="mx-3 sm:mx-6 mt-4 rounded-3xl border border-white/[0.07] bg-[#0c0c12] overflow-hidden">
      <div ref={sitio} className="h-[470px] sm:h-[600px]" />
      {createPortal(
        <div ref={refDialogo} aria-label="La sala en 3D" className={completa
          ? 'fixed inset-0 z-[90] h-[100dvh] bg-[#0c0c12] font-sans'
          : 'relative h-[470px] sm:h-[600px]'}>
          <div ref={caja} className="absolute inset-0" />
          {!escena && (
            <div className="absolute inset-0 flex items-center justify-center gap-2 text-[14px] text-[#a6a6b5]">
              <Loader2 className="w-4 h-4 animate-spin" /> Armando la sala…
            </div>
          )}
          <div role="group" aria-label="Desde dónde mirar"
            className="absolute top-3 left-3 right-3 sm:right-[68px] z-10 flex flex-wrap gap-1.5">
            {vistas.map(([v, t]) => (
              <button key={v} type="button" aria-pressed={vista === v}
                onClick={() => { setVista(v); setElegida(null); escena?.ver(v) }}
                className={`${boton} px-3 sm:px-3.5 flex-shrink-0 ${vista === v ? prendido : apagado}`}>
                {/* En el teléfono, cortos: así entran las camas en un renglón. */}
                <span className="sm:hidden">{corto[v] ?? t}</span><span className="hidden sm:inline">{t}</span>
              </button>
            ))}
          </div>
          <div className="absolute top-[62px] sm:top-3 right-3 flex flex-col gap-1.5">
            <button type="button" aria-label={completa ? 'Salir de pantalla completa' : 'Pantalla completa'} onClick={() => setCompleta(v => !v)} className={`${boton} ${apagado} min-w-[44px]`}>
              {completa ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button type="button" aria-label="Acercar" onClick={() => escena?.acercar(0.72)} className={`${boton} ${apagado} min-w-[44px]`}><Plus className="w-4 h-4" /></button>
            <button type="button" aria-label="Alejar" onClick={() => escena?.acercar(1.4)} className={`${boton} ${apagado} min-w-[44px]`}><Minus className="w-4 h-4" /></button>
          </div>

          {bajoElMouse && encima && (
            <div className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-xl border border-white/[0.12] bg-[#14141b]/95 px-3 py-2 text-center whitespace-nowrap"
              style={{ left: encima.x, top: encima.y - 14 }}>
              <p className="font-display font-semibold text-[15px] text-white">{variedadDe(bajoElMouse).nombre}</p>
              <p className="text-[13px] text-[#a6a6b5]">{bajoElMouse.codigo ?? bajoElMouse.apodo}</p>
              <p className={`text-[13px] ${bajoElMouse.paciente ? 'text-[#c4b5fd]' : 'text-[#8a8a9c]'}`}>{bajoElMouse.paciente ?? 'Sin paciente asignado'}</p>
            </div>
          )}

          {planta && variedad ? (
            <div className="absolute left-3 right-3 bottom-3 sm:left-1/2 sm:right-auto sm:w-[440px] sm:-translate-x-1/2 rounded-3xl border border-white/[0.1] bg-[#14141b]/95 p-3"
              style={completa ? { marginBottom: 'env(safe-area-inset-bottom)' } : undefined}>
              <div className="flex items-center gap-3">
                <FotoGenetica key={variedad.foto} valor={variedad.foto} nombre={variedad.nombre} className="w-[72px] h-[72px] rounded-2xl flex-shrink-0" />
                <div role="status" className="min-w-0 flex-1">
                  <p className="font-display font-semibold text-[19px] leading-tight text-white">{variedad.nombre}</p>
                  <p className="mt-1 text-[15px] font-medium text-[#d4d4dd]">{planta.codigo ?? planta.apodo}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-[14px] text-[#bef264]">
                    <Sprout aria-hidden className="w-4 h-4 flex-shrink-0" />
                    <span>{etiquetaFase(planta.fase)}{planta.dias != null && ` · día ${planta.dias}`}{!provisorias.has(planta.id) && ` · ${camaDe(slotElegido!)}`}</span>
                  </p>
                  <p className={`mt-1 flex items-center gap-1.5 text-[14px] ${planta.paciente ? 'text-[#c4b5fd]' : 'text-[#8a8a9c]'}`}>
                    <UserRound aria-hidden className="w-4 h-4 flex-shrink-0" />
                    <span className="truncate">{planta.paciente ?? 'Sin paciente asignado'}</span>
                  </p>
                </div>
                <button type="button" aria-label="Cerrar" onClick={() => setElegida(null)}
                  className="self-start -mt-1 -mr-1 inline-flex items-center justify-center w-11 h-11 text-[#8a8a9c] hover:text-white"><X className="w-5 h-5" /></button>
              </div>
              <p className="mt-2.5 flex items-center gap-2 px-1 text-[14px] text-[#d4d4dd]">
                <i aria-hidden className="w-2.5 h-2.5 rounded-full" style={{ background: colorRiego(planta) }} /> {riegoDe(planta)}
              </p>
              <div className="mt-2.5 flex gap-1.5">
                <button type="button" aria-label="Planta anterior" onClick={() => pasar(-1)} className={`${boton} ${apagado} min-w-[44px]`}><ChevronLeft className="w-5 h-5" /></button>
                {!regadaHoy(planta) && (
                  <button type="button" onClick={regar} disabled={regando} className={`${boton} flex-1 gap-1.5 border-[#38bdf8]/40 text-[#7dd3fc] disabled:opacity-50`}>
                    <Droplets className="w-4 h-4" /> Regar
                  </button>
                )}
                {/* En pantalla completa no: salir del diálogo se comería la navegación. */}
                {planta.codigo && !completa && (
                  <Link to={`/p/${encodeURIComponent(planta.codigo)}`} className={`${boton} ${apagado} flex-1`}>Ver ficha</Link>
                )}
                <button type="button" aria-label="Planta siguiente" onClick={() => pasar(1)} className={`${boton} ${apagado} min-w-[44px]`}><ChevronRight className="w-5 h-5" /></button>
              </div>
            </div>
          ) : escena && (
            <div className="pointer-events-none absolute left-3 right-3 bottom-3 flex flex-col items-center gap-2"
              style={completa ? { marginBottom: 'env(safe-area-inset-bottom)' } : undefined}>
              <p className="text-center text-[14px] text-[#d4d4dd]">
                {!alTocar ? 'Tocá una planta para verla de cerca'
                  : moviendo ? 'Ahora tocá el lugar donde va'
                    : 'Tocá una planta'}
              </p>
              {completa && (
                <button type="button" onClick={() => setCompleta(false)} className={`${boton} ${apagado} pointer-events-auto px-6`}>Cerrar</button>
              )}
            </div>
          )}
        </div>, casa)}
      {(provisorias.size > 0 || afuera > 0) && (
        <p className="flex items-start gap-2 border-t border-white/[0.07] px-4 py-3 text-[14px] leading-relaxed text-[#a6a6b5]">
          <Box aria-hidden className="w-4 h-4 mt-1 flex-shrink-0 text-[#fbbf24]" />
          <span>
            {provisorias.size > 0 && <>{provisorias.size} {provisorias.size === 1 ? 'planta está' : 'plantas están'} en un lugar de muestra. Para ubicarlas, tocá <b className="text-[#d4d4dd]">Mover</b>, la planta y su lugar. </>}
            {afuera > 0 && <>{afuera} no {afuera === 1 ? 'entra' : 'entran'} en las camas.</>}
          </span>
        </p>
      )}
    </section>
  )
}
