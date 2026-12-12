// "Mi plan": el calendario propio de 14 semanas (sala con CO₂) con las dosis de
// cada etapa, lo que sale comprando Ryanodine y lo que sale clonándolo.
// El costo del clon se calcula con el mismo solver de la calculadora, así que
// sigue los precios que estén cargados en Proveedores.

import { useMemo } from 'react'
import { CalendarRange, ShoppingCart, ChevronDown, ChevronRight, Info as InfoIcon } from 'lucide-react'
import {
  PLAN_CO2, PRESETS, calcularReceta, kitParaPerfil, opcionesDeMarca,
  type EtapaPlan, type Sal, type Perfil, type Proveedor,
} from '../../lib/nutrientes'

const money = (n: number) => (Math.round(n) < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('es-AR')
const card = 'rounded-3xl bg-[#111118] border border-white/[0.07]'

/** Precio por mL de cada comercial, tomado del proveedor marcado como referencia. */
function preciosComerciales(proveedores: Proveedor[]) {
  const TAM: Record<string, number> = { L: 1, '1L': 1, '5L': 5, '10L': 10, '20L': 20 }
  const PESO: Record<string, number> = { g: 0.001, '500g': 0.5, '800g': 0.8, kg: 1, '1kg': 1 }
  const out: Record<string, number> = {}   // $ por mL (líquidos) o por g (Finis)
  for (const p of proveedores) {
    if (!p.precio || !p.sal_id?.startsWith('ryano_')) continue
    const litros = TAM[p.unidad ?? '']
    const kilos = PESO[p.unidad ?? '']
    if (litros) out[p.sal_id] = p.precio / (litros * 1000)
    else if (kilos) out[p.sal_id] = p.precio / (kilos * 1000)
  }
  return out
}

interface FilaCosto extends EtapaPlan {
  litros: number
  costoComercial: number
  costoClon: number
}

export default function PlanTab({ salesTodas, proveedores, onUsarPreset, irAProveedores }: {
  salesTodas: Sal[]
  proveedores: Proveedor[]
  onUsarPreset: (perfil: Perfil, presetId: string) => void
  irAProveedores?: () => void
}) {
  const precios = useMemo(() => preciosComerciales(proveedores), [proveedores])

  const filas = useMemo<FilaCosto[]>(() => PLAN_CO2.map(e => {
    const litros = e.nSemanas * 7 * e.litrosDia

    // Lo que cuesta comprando los bidones de Ryanodine.
    const pMakro = precios['ryano_makro'] ?? 0
    const pMikro = precios['ryano_mikro'] ?? 0
    const pCalcis = precios['ryano_calcis'] ?? 0
    const pFinis = precios['ryano_finis'] ?? 0
    const comercialPorLitro =
      (e.makro ?? 0) * pMakro + e.mikro * pMikro + (e.calcis ?? 0) * pCalcis + (e.finis ?? 0) * pFinis

    // Lo que cuesta clonándolo: se resuelve el perfil con el solver y se suman
    // las sales al precio que tenga cada una cargado.
    const preset = PRESETS.find(p => p.id === e.presetId)
    let clonPorLitro = 0
    if (preset) {
      const kit = kitParaPerfil(preset.perfil, opcionesDeMarca(''))
      const disp = salesTodas.filter(s => kit.includes(s.id))
      if (disp.length) {
        const res = calcularReceta(preset.perfil, disp)
        clonPorLitro = res.dosis.reduce((s, d) => s + (d.gramosPorL / 1000) * (d.sal.costoKg ?? 0), 0)
      }
    }
    return { ...e, litros, costoComercial: comercialPorLitro * litros, costoClon: clonPorLitro * litros }
  }), [precios, salesTodas])

  const tot = useMemo(() => filas.reduce((a, f) => ({
    litros: a.litros + f.litros,
    comercial: a.comercial + f.costoComercial,
    clon: a.clon + f.costoClon,
    semanas: a.semanas + f.nSemanas,
  }), { litros: 0, comercial: 0, clon: 0, semanas: 0 }), [filas])

  const ahorro = tot.comercial - tot.clon
  const ahorroPct = tot.comercial > 0 ? (ahorro / tot.comercial) * 100 : 0

  // Cuántos bidones/potes hay que comprar para el ciclo entero.
  const compras = useMemo(() => {
    const ml = { makro: 0, mikro: 0, calcis: 0, finis: 0 }
    filas.forEach(f => {
      ml.makro += (f.makro ?? 0) * f.litros
      ml.mikro += f.mikro * f.litros
      ml.calcis += (f.calcis ?? 0) * f.litros
      ml.finis += (f.finis ?? 0) * f.litros
    })
    return [
      { nombre: 'Makro (A)', cant: ml.makro / 1000, unidad: 'L', envase: 10, precio: 205000 },
      { nombre: 'Mikro (B)', cant: ml.mikro / 1000, unidad: 'L', envase: 10, precio: 210000 },
      { nombre: 'Calcis (C)', cant: ml.calcis / 1000, unidad: 'L', envase: 10, precio: 150000 },
      { nombre: 'Finis', cant: ml.finis / 1000, unidad: 'kg', envase: 0.8, precio: 90000 },
    ].filter(x => x.cant > 0)
      .map(x => ({ ...x, envases: Math.ceil(x.cant / x.envase), total: Math.ceil(x.cant / x.envase) * x.precio }))
  }, [filas])

  const totalCompra = compras.reduce((s, c) => s + c.total, 0)

  const hayPrecios = tot.comercial > 0 || tot.clon > 0
  // Colores de la línea de tiempo: de verde claro (arranque) a violeta (cierre).
  const tono = (f: FilaCosto) => f.finis ? '#c4b5fd' : f.ec >= 3 ? '#bef264' : f.ec >= 2 ? '#a3e635' : f.ec >= 1.2 ? '#65a30d' : '#3f6212'

  return (
    <div className="space-y-3">
      {/* ── Resumen del ciclo con la línea de tiempo ─────────────── */}
      <section className={`${card} p-4 sm:p-5`}>
        <div className="flex items-start gap-3">
          <span className="w-9 h-9 rounded-xl bg-[#a3e635]/10 border border-[#a3e635]/20 flex items-center justify-center flex-shrink-0">
            <CalendarRange className="w-4 h-4 text-[#bef264]" strokeWidth={1.8} />
          </span>
          <div className="min-w-0">
            <h2 className="font-display font-semibold text-[17px] text-[#ececf1] leading-tight">Ciclo de {tot.semanas} semanas</h2>
            <p className="text-[13px] text-[#8a8a9c] leading-snug mt-0.5">6 m² con CO₂ en floración y agua de ósmosis. Arranca suave, pica en <b className="text-[#d9f99d]">EC 3,0 en engorde</b> y cierra con Finis.</p>
          </div>
        </div>

        {/* Una barra por semana: se ve de un vistazo cuánto dura cada etapa. */}
        <div className="mt-4 flex gap-[3px] h-3 rounded-full overflow-hidden" aria-hidden>
          {filas.map(f => (
            <span key={f.presetId} style={{ flex: f.nSemanas, background: tono(f) }} title={f.etapa} />
          ))}
        </div>
        <div className="mt-1.5 flex justify-between text-[12px] text-[#8a8a9c] tabular-nums">
          <span>Semana 1</span><span>Semana {tot.semanas}</span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <Dato label="Riego del ciclo" valor={`${Math.round(tot.litros).toLocaleString('es-AR')} L`} sub={`${tot.semanas} semanas`} />
          {hayPrecios
            ? <Dato label="Ahorro clonándolo" valor={money(ahorro)} sub={`${ahorroPct.toFixed(0)}% menos que Ryanodine`} color="#bef264" />
            : <Dato label="Costo" valor="Sin precios" sub="cargalos en Proveedores" color="#a6a6b5" />}
        </div>
        {hayPrecios && (
          <p className="mt-2 text-[13px] text-[#8a8a9c] tabular-nums">
            Comprando Ryanodine <b className="text-[#ff8a7a] font-semibold">{money(tot.comercial)}</b> · clonándolo vos <b className="text-[#bef264] font-semibold">{money(tot.clon)}</b>
          </p>
        )}
        {!hayPrecios && irAProveedores && (
          <button type="button" onClick={irAProveedores}
            className="mt-2 text-[13px] text-[#facc15] min-h-[44px] sm:min-h-0 hover:underline">Cargar precios para ver cuánto sale</button>
        )}
      </section>

      {/* ── Las etapas ───────────────────────────────────────────── */}
      <div className="flex items-baseline justify-between px-1 pt-1">
        <h3 className="font-display font-semibold text-[16px] text-[#ececf1]">Etapas</h3>
        <span className="text-[13px] text-[#8a8a9c]">tocá una para calcularla</span>
      </div>
      <ol className="space-y-2">
        {filas.map(f => {
          const dosis: [string, string][] = []
          if (f.makro != null) dosis.push(['Makro', `${f.makro.toFixed(2)} mL`])
          dosis.push(['Mikro', `${f.mikro.toFixed(2)} mL`])
          if (f.calcis != null) dosis.push(['Calcis', `${f.calcis.toFixed(2)} mL`])
          if (f.finis != null) dosis.push(['Finis', `${f.finis} g`])
          return (
            <li key={f.presetId}>
              <button type="button" onClick={() => cargar(f)}
                className="w-full text-left rounded-3xl bg-[#111118] border border-white/[0.07] hover:border-[#a3e635]/30 transition-colors p-3 sm:p-4 flex gap-3 group">
                <span className="w-1 rounded-full flex-shrink-0" style={{ background: tono(f) }} aria-hidden />
                <span className="flex-1 min-w-0">
                  <span className="flex items-baseline gap-2">
                    <span className="text-[15px] font-semibold text-[#ececf1] flex-1 min-w-0">{f.etapa}</span>
                    <span className="text-[12px] text-[#8a8a9c] tabular-nums flex-shrink-0">semana {f.semanas}</span>
                  </span>
                  <span className="mt-2 flex items-center gap-3">
                    <span className="flex-shrink-0">
                      <span className="block text-[12px] text-[#8a8a9c] leading-none">EC</span>
                      <span className="block text-[22px] font-bold tabular-nums leading-tight" style={{ color: f.ec >= 3 ? '#bef264' : '#ececf1' }}>{f.ec.toFixed(1)}</span>
                    </span>
                    <span className="flex flex-wrap gap-1.5 min-w-0">
                      {dosis.map(([n, v]) => (
                        <span key={n} className="text-[13px] rounded-lg bg-white/[0.04] border border-white/[0.07] px-2 py-0.5 tabular-nums text-[#a6a6b5]">
                          {n} <b className="text-[#ececf1] font-semibold">{v}</b>
                        </span>
                      ))}
                    </span>
                  </span>
                  <span className="mt-2 flex items-center gap-3 text-[13px] text-[#8a8a9c] tabular-nums">
                    <span>{f.litrosDia} L por día</span>
                    {hayPrecios && <span className="ml-auto"><span className="text-[#ff8a7a]">{money(f.costoComercial)}</span> → <span className="text-[#bef264] font-medium">{money(f.costoClon)}</span></span>}
                  </span>
                  {f.nota && (
                    <span className="mt-2 flex items-start gap-1.5 text-[13px] text-[#a6a6b5] leading-snug">
                      <InfoIcon className="w-3.5 h-3.5 text-[#6e6e80] flex-shrink-0 mt-0.5" strokeWidth={1.8} />{f.nota}
                    </span>
                  )}
                </span>
                <ChevronRight className="w-4 h-4 text-[#6e6e80] group-hover:text-[#a3e635] self-center flex-shrink-0" />
              </button>
            </li>
          )
        })}
      </ol>
      <p className="px-1 text-[13px] text-[#8a8a9c]">Las dosis son mL o g por litro de agua.</p>

      {/* ── Lista de compras, plegada ───────────────────────────── */}
      <details className="group rounded-3xl bg-[#111118] border border-white/[0.07] overflow-hidden">
        <summary className="flex items-center gap-3 px-4 min-h-[56px] cursor-pointer list-none [&::-webkit-details-marker]:hidden">
          <span className="w-8 h-8 rounded-xl bg-white/[0.04] border border-white/[0.07] flex items-center justify-center flex-shrink-0">
            <ShoppingCart className="w-4 h-4 text-[#fbbf24]" strokeWidth={1.8} />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[15px] font-semibold text-[#ececf1]">Si comprás Ryanodine</span>
            <span className="block text-[13px] text-[#8a8a9c] tabular-nums">Bidones para todo el ciclo · {money(totalCompra)}</span>
          </span>
          <ChevronDown className="w-4 h-4 text-[#8a8a9c] transition-transform group-open:rotate-180" />
        </summary>
        <ul className="divide-y divide-white/[0.06] border-t border-white/[0.07]">
          {compras.map(c => (
            <li key={c.nombre} className="flex items-center gap-3 px-4 min-h-[48px]">
              <span className="flex-1 min-w-0">
                <span className="block text-[14px] text-[#d4d4dd]">{c.nombre}</span>
                <span className="block text-[12px] text-[#8a8a9c] tabular-nums">{c.cant.toFixed(1)} {c.unidad} · {c.envases} de {c.envase}{c.unidad === 'kg' ? ' kg' : ' L'}</span>
              </span>
              <span className="text-[14px] text-[#ececf1] tabular-nums font-semibold">{money(c.total)}</span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  )

  function cargar(f: FilaCosto) {
    const preset = PRESETS.find(p => p.id === f.presetId)
    if (preset) onUsarPreset(preset.perfil, preset.id)
  }
}

function Dato({ label, valor, sub, color }: { label: string; valor: string; sub: string; color?: string }) {
  return (
    <div className="rounded-xl bg-white/[0.03] border border-white/[0.09] px-3 py-2.5">
      <div className="text-[12px] text-[#8a8a9c] font-medium truncate">{label}</div>
      <div className="mt-1 text-[16px] sm:text-[16px] font-semibold tabular-nums leading-none" style={{ color: color ?? '#ececf1' }}>{valor}</div>
      <div className="text-[12px] text-[#8a8a9c] mt-1 leading-snug">{sub}</div>
    </div>
  )
}
