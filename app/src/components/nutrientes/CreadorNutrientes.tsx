import { useDialogo } from '../../lib/useDialogo'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  FlaskConical, Beaker, Droplets, ChevronDown, Sparkles, AlertTriangle,
  Save, FolderOpen, Trash2, Calculator, FlaskRound, Layers, Scale, Plus, DollarSign,
  CalendarRange, Droplet, GitCompare, Package, ShieldCheck, Copy, HelpCircle, BookOpen, Lightbulb, Printer, Store, Phone, Upload, Star, X, Sprout, FileText, Loader2,
} from 'lucide-react'
import PlanTab from './PlanTab'
import FichasTab from './FichasTab'
import { toast } from 'sonner'
import {
  SALES_DEFECTO, ELEMENTOS, PRESETS, calcularReceta, ecAprox, nTotal,
  calcularConcentrados, calcularRatios, calcularCosto, calcularBalanceIonico, calcularStocksMicros,
  redondearBalanza, AGENTES_PH, calcularAjustePH, oxidoAElemental, OXIDOS,
  recomendarEstabilizantes, esComercial, marcaDe, perfilDesdeProducto, categoriaSal, KITS_SALES, kitParaPerfil, opcionesDeMarca, DOSIS_REC, usosDeSal, compararMicros,
  CONV_OXIDO, PESO_EQ, ppmAmeq, meqAppm,
  necesitaSepararAB, bidonDeSal, detectarQuelatosRedundantes,
  perfilesNutrientesService, sustanciasService, inventarioService, aplicarInventario, proveedoresService, backfillThumbs, type Proveedor,
  UNIDADES_PROV, precioPorKg, costoDeAditivo, type CostoSustancia,
  compatibilidad, estadoRango, RANGOS_FLORA_COCO, rangosDesdePerfil,
  type ElementKey, type Perfil, type PerfilGuardado, type Sal, type Bidon,
  type Resultado, type ResultadoSal, type BidonConcentrado, type Ratios,
  type InventarioItem, type RangoPerfil,
} from '../../lib/nutrientes'
import {
  fichasService, perfilDesdeFicha, compararComercial, type FichaComercial,
} from '../../lib/fichas'
import { procesarImagen, thumbDesdeDataUrl } from '../../lib/imagen'

type SetSet = React.Dispatch<React.SetStateAction<Set<string>>>
interface CalcTabProps {
  perfil: Perfil; presetId: string; setPreset: (id: string) => void; setPpm: (k: ElementKey, v: number) => void
  macros: Elem[]; micros: Elem[]; res: Resultado; ec: number; salesTodas: Sal[]; activas: Set<string>; setActivas: SetSet
  guardados: PerfilGuardado[]; nombreNuevo: string; setNombreNuevo: (v: string) => void; guardando: boolean
  guardarPerfil: () => void; cargarPerfil: (g: PerfilGuardado) => void; borrarPerfil: (g: PerfilGuardado) => void
  resolucion: number; rangos: RangoPerfil; setRangos: React.Dispatch<React.SetStateAction<RangoPerfil>>
  modoPrep: 'polvo' | 'liquido'; setModoPrep: (m: 'polvo' | 'liquido') => void
  proveedores: Proveedor[]
  irA: (s: SubTab) => void
}
type CostoResultado = { porLitro: number; detalle: { sal: Sal; costo: number }[] }

type SubTab = 'calc' | 'plan' | 'fichas' | 'clonar' | 'sustancias' | 'proveedores' | 'agua' | 'concentrados' | 'estab' | 'ratios' | 'ph' | 'comparar' | 'enraizado' | 'elicitor' | 'bioestim' | 'hocl' | 'ayuda'

const SUBTABS: { id: SubTab; label: string; icon: typeof Calculator }[] = [
  { id: 'calc', label: 'Calculadora', icon: Calculator },
  { id: 'plan', label: 'Mi plan', icon: CalendarRange },
  { id: 'clonar', label: 'Clonar marca', icon: Copy },
  { id: 'fichas', label: 'Fichas técnicas', icon: FileText },
  { id: 'sustancias', label: 'Sustancias', icon: FlaskRound },
  { id: 'proveedores', label: 'Proveedores', icon: Store },
  // Agua y Conversor iban separadas, pero las dos hacen lo mismo: traducir un
  // dato externo (análisis del agua, etiqueta de una bolsa) a ppm elemental.
  { id: 'agua', label: 'Agua y unidades', icon: Droplets },
  { id: 'concentrados', label: 'Soluciones madre', icon: Layers },
  { id: 'estab', label: 'Estabilizantes', icon: ShieldCheck },
  { id: 'ph', label: 'Ajuste de pH', icon: Droplet },
  { id: 'comparar', label: 'Comparar', icon: GitCompare },
  { id: 'ratios', label: 'Ratios y costo', icon: Scale },
  { id: 'enraizado', label: 'Gel de enraizado', icon: Sprout },
  { id: 'elicitor', label: 'Elicitor DIY', icon: Sparkles },
  { id: 'bioestim', label: 'Bioestimulantes DIY', icon: Sparkles },
  { id: 'hocl', label: 'Hipocloroso DIY', icon: ShieldCheck },
  { id: 'ayuda', label: 'Ayuda / Guía', icon: HelpCircle },
]

// 16 pestañas en una barra ocupaban dos filas enteras. Quedan visibles las de
// uso diario y el resto pasa a un desplegable agrupado por tema.
const TABS_FIJAS: SubTab[] = ['calc', 'plan', 'sustancias', 'ratios']
const GRUPOS_TABS: { grupo: string; ids: SubTab[] }[] = [
  { grupo: 'Formular', ids: ['clonar', 'fichas', 'comparar', 'proveedores'] },
  { grupo: 'Agua y mezcla', ids: ['agua', 'concentrados', 'estab', 'ph'] },
  { grupo: 'Recetas DIY', ids: ['enraizado', 'elicitor', 'bioestim', 'hocl'] },
  { grupo: 'Ayuda', ids: ['ayuda'] },
]
const infoTab = (id: SubTab) => SUBTABS.find(t => t.id === id)!

/**
 * Barra de navegación: las cuatro de uso diario siempre visibles y el resto en
 * un desplegable agrupado. Antes las 16 juntas ocupaban dos filas.
 */
function BarraTabs({ sub, setSub }: { sub: SubTab; setSub: (s: SubTab) => void }) {
  const [abierto, setAbierto] = useState(false)
  const enMenu = !TABS_FIJAS.includes(sub)
  const actual = infoTab(sub)

  // En el celular las cinco entran en una fila, con el icono arriba y un rótulo
  // corto abajo (como la barra de una app). En la compu, icono y nombre entero.
  const btnCls = (on: boolean) =>
    `flex flex-col sm:flex-row flex-1 sm:flex-none items-center justify-center gap-0.5 sm:gap-2 px-1 sm:px-4 min-h-[52px] sm:min-h-[44px] rounded-xl text-[12px] sm:text-[14px] font-medium transition-colors whitespace-nowrap ${on ? 'bg-[#22222e] text-white' : 'text-[#a6a6b5] hover:text-white'}`

  const elegir = (id: SubTab) => { setSub(id); setAbierto(false) }
  const corto: Partial<Record<SubTab, string>> = { calc: 'Calcular', sustancias: 'Sales', ratios: 'Costo' }

  return (
    <div>
      <div data-barra-tabs
        className="flex gap-1 items-stretch rounded-2xl bg-black/30 border border-white/[0.07] p-1">
        {TABS_FIJAS.map(id => {
          const t = infoTab(id); const Icon = t.icon
          return (
            <button key={id} onClick={() => setSub(id)} className={btnCls(sub === id)} aria-label={t.label}>
              <Icon className="w-[18px] h-[18px] sm:w-3.5 sm:h-3.5" strokeWidth={1.8} />
              <span className="sm:hidden">{corto[id] ?? t.label}</span>
              <span className="hidden sm:inline">{t.label}</span>
            </button>
          )
        })}

        <div className="flex flex-1 sm:flex-none" data-menu-tabs>
          <button onClick={() => setAbierto(a => !a)} aria-expanded={abierto} aria-haspopup="true"
            aria-label={enMenu ? `${actual.label} — más herramientas` : 'Más herramientas'}
            className={`${btnCls(enMenu)} w-full`}>
            {enMenu
              ? <><actual.icon className="w-[18px] h-[18px] sm:w-3.5 sm:h-3.5 flex-shrink-0" strokeWidth={1.8} />
                  <span className="max-w-[72px] sm:max-w-none truncate">{actual.label}</span></>
              : <><ChevronDown className={`w-[18px] h-[18px] sm:hidden transition-transform ${abierto ? 'rotate-180' : ''}`} />
                  <span className="hidden sm:inline">Más herramientas</span>
                  <span className="sm:hidden">Más</span></>}
            <ChevronDown className={`hidden sm:block w-3.5 h-3.5 transition-transform ${abierto ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {/* El panel va INLINE, en el flujo del documento: aparece debajo de la
          barra y empuja el contenido. Nada de position:fixed, overlay, z-index
          ni coordenadas calculadas — todo eso fallaba en el celular por
          motivos distintos y difíciles de ver (la barra recortaba el panel, el
          scroll lo cerraba, el botón quedaba fuera de pantalla, el service
          worker servía un CSS sin las clases nuevas). Un div normal no puede
          fallar por ninguna de esas causas.

          En celular los grupos van apilados (es una columna angosta y se
          scrollea). En desktop sobra ancho y falta alto: los cuatro grupos
          pasan a ser cuatro columnas, para que el panel no empuje la
          calculadora fuera de la pantalla. */}
      {abierto && (
        <div data-panel-tabs role="group" aria-label="Más herramientas"
          className="mt-2 rounded-3xl border border-white/[0.07] bg-[#111118] px-2 pb-3 sm:grid sm:grid-cols-4 sm:gap-x-3 sm:items-start">
          {GRUPOS_TABS.map(g => (
            <div key={g.grupo}>
              <div className="px-3 pt-3 pb-1 text-[12px] text-[#8a8a9c] font-medium">
                {g.grupo}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-1 gap-1">
                {g.ids.map(id => {
                  const t = infoTab(id); const Icon = t.icon; const on = sub === id
                  return (
                    <button key={id} onClick={() => elegir(id)}
                      className={`flex items-center gap-2 px-3 py-3 min-h-[48px] sm:py-2 sm:min-h-0 rounded-xl text-left text-[14px] transition-colors ${
                        on ? 'bg-[#a3e635]/10 text-[#d9f99d]' : 'text-[#a6a6b5] hover:bg-white/[0.06] hover:text-[#ececf1]'}`}>
                      <Icon className="w-4 h-4 flex-shrink-0" strokeWidth={1.8} />
                      <span className="truncate">{t.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

const BIDON_INFO: Record<Bidon, { label: string; color: string }> = {
  A: { label: 'Bidón A · Calcio', color: '#a78bfa' },
  B: { label: 'Bidón B · Base/Sulfatos', color: '#a3e635' },
  C: { label: 'Bidón C · Micros', color: '#60a5fa' },
}

function colorDelta(logrado: number, obj: number) {
  if (obj <= 0) return { c: '#8a8a9c', bg: 'transparent' }
  const r = logrado / obj
  if (r < 0.85) return { c: '#60a5fa', bg: 'rgba(96,165,250,0.08)' }
  if (r > 1.15) return { c: '#ff8a7a', bg: 'rgba(255,138,122,0.08)' }
  return { c: '#d9f99d', bg: 'rgba(63,176,116,0.10)' }
}

/**
 * Tooltip de ayuda: "?" con la descripción y un ejemplo.
 *
 * En el celular no hay hover, así que el tooltip de sólo-hover era invisible: se
 * abre tocando. Y flotando quedaba cortado contra el borde de la pantalla
 * —estaba centrado sobre el "?"— así que abajo de sm despliega en el flujo
 * normal, ocupando el ancho de la tarjeta, donde nada se puede salir.
 */
function Info({ children }: { children: React.ReactNode }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <>
      <span className="relative inline-flex group align-middle ml-1">
        <button type="button" onClick={() => setAbierto(v => !v)} aria-expanded={abierto}
          aria-label="Qué es esto"
          className="p-2.5 -m-2.5 min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:p-0 sm:m-0 flex items-center justify-center cursor-help group">
          <span className="w-3.5 h-3.5 rounded-full bg-[#1f1f2b] border border-[#a3e635]/30 text-[#8f8f9f] text-[12px] font-bold flex items-center justify-center group-hover:text-[#d9f99d] group-hover:border-[#a3e635] transition-colors">?</span>
        </button>
        {/* Flotante sólo en desktop, donde hay mouse y espacio de sobra. */}
        <span className="hidden sm:block pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-full mb-2 w-60 max-w-[calc(100vw-2rem)] z-50 opacity-0 group-hover:opacity-100 transition-opacity bg-[#111118] border border-white/[0.09] rounded-xl px-3 py-2 text-[13px] text-[#c4c4d0] leading-relaxed shadow-2xl">
          {children}
          <span className="absolute left-1/2 -translate-x-1/2 top-full w-2 h-2 rotate-45 -mt-1 bg-[#111118] border-r border-b border-white/[0.09]" />
        </span>
      </span>
      {abierto && (
        <span className="sm:hidden block mt-1.5 rounded-xl bg-[#111118] border border-white/[0.09] px-3 py-2 text-[13px] text-[#c4c4d0] leading-relaxed">
          {children}
        </span>
      )}
    </>
  )
}

// Para qué DIY/clon sirve cada aditivo (los que el solver ignora y no salen en usosDeSal).
const CLON_ADITIVO: Record<string, string> = {
  iba: 'Radics (gel de enraizado)',
  hocl: 'Cleanse (sanitizante)',
  quitosano: 'Phitonat (elicitor)',
  acido_salicilico: 'Phitonat (elicitor)',
  aminoacidos: 'Green Sensation / bioestimulante',
  aa_triptofano: 'Súper Bioestimulante',
  aa_glicina: 'Súper Bioestimulante',
  aa_glutamico: 'Súper Bioestimulante',
  aa_prolina: 'Súper Bioestimulante',
  acido_fulvico: 'Elicitor / bioestimulante',
  humico_fulvico: 'Booster de raíz',
  kelp_polvo: 'Bioestimulante (hormonas)',
  triacontanol: 'Bioestimulante',
  vit_b1: 'Bioestimulante (vitaminas)',
  add_ascorbico: 'Bioestimulante / antioxidante',
  ksilic: 'Athena Balance',
}
const card = 'rounded-3xl bg-[#111118] border border-white/[0.07] p-3 sm:p-4'
// text-[16px] en mobile: con menos de 16px iOS Safari hace zoom al enfocar el campo
// y descuadra toda la pantalla. min-h-[40px] para que el dedo le acierte.
const inp = 'w-full bg-white/[0.04] border border-white/[0.07] rounded-xl px-2 py-2 sm:py-1 min-h-[40px] sm:min-h-0 text-[16px] sm:text-[14px] text-[#ececf1] tabular-nums focus:border-[#a3e635]/30 outline-none'

/**
 * Campo numérico que se escribe A MANO (no spinner, no cambia con la rueda del mouse).
 * Usa input de texto con inputMode decimal: permite escribir libre (coma o punto,
 * estados intermedios como "0." o vacío) y recién comitea el número parseado.
 */
function NumField({ value, onChange, className, placeholder, min }: {
  value: number; onChange: (n: number) => void; className?: string; placeholder?: string; min?: number
}) {
  const [txt, setTxt] = useState<string>(value ? String(value) : '')
  const editando = useRef(false)
  // Sincroniza el texto con el valor externo solo cuando no se esta tipeando:
  // derivarlo en el render pisaria lo que la persona escribe a medias ("1,").
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (!editando.current) setTxt(value ? String(value) : '') }, [value])
  const commit = (s: string) => {
    const norm = s.replace(',', '.')
    if (norm === '' || norm === '.' ) { onChange(0); return }
    const n = parseFloat(norm)
    if (!isNaN(n)) onChange(min != null ? Math.max(min, n) : n)
  }
  return (
    <input
      type="text" inputMode="decimal"
      value={txt}
      placeholder={placeholder ?? '0'}
      onFocus={() => { editando.current = true }}
      onBlur={() => { editando.current = false; setTxt(value ? String(value) : '') }}
      onChange={e => {
        const s = e.target.value
        if (s === '' || /^[0-9]*[.,]?[0-9]*$/.test(s)) { setTxt(s); commit(s) }
      }}
      className={className}
    />
  )
}

export default function CreadorNutrientes() {
  const [sub, setSub] = useState<SubTab>('calc')

  // estado compartido
  const [perfil, setPerfil] = useState<Perfil>(PRESETS[2].perfil)
  const [presetId, setPresetId] = useState(PRESETS[2].id)
  const [agua, setAgua] = useState<Perfil>({})
  const [activas, setActivas] = useState<Set<string>>(new Set([
    'cano3_ag', 'kno3', 'mkp', 'k2so4', 'epsom', 'cagluc', 'yeso', 'khco3',
    'fehbed', 'mnso4', 'znso4', 'cuso4', 'boric', 'namolib',
  ]))
  const [customs, setCustoms] = useState<Sal[]>([])
  const [inventario, setInventario] = useState<Record<string, InventarioItem>>({})
  const [rangos, setRangos] = useState<RangoPerfil>(RANGOS_FLORA_COCO)
  const [guardados, setGuardados] = useState<PerfilGuardado[]>([])
  const [nombreNuevo, setNombreNuevo] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [factor, setFactor] = useState(100)
  const [volBidon, setVolBidon] = useState(1)
  const [resolucion, setResolucion] = useState(0) // resolución de balanza (g); 0 = sin redondeo
  const [modoPrep, setModoPrep] = useState<'polvo' | 'liquido'>('polvo')
  const [proveedores, setProveedores] = useState<Proveedor[]>([])

  const salesTodas = useMemo(() => aplicarInventario([...SALES_DEFECTO, ...customs], inventario), [customs, inventario])
  const salesDisp = useMemo(() => salesTodas.filter(s => activas.has(s.id)), [salesTodas, activas])
  const res = useMemo(() => calcularReceta(perfil, salesDisp, agua), [perfil, salesDisp, agua])
  const ec = useMemo(() => ecAprox(res.ppmLogrado), [res])
  const concentrados = useMemo(() => calcularConcentrados(res.dosis, factor, volBidon), [res, factor, volBidon])
  const ratios = useMemo(() => calcularRatios(res.ppmLogrado), [res])
  const costo = useMemo(() => calcularCosto(res.dosis), [res])

  const macros = ELEMENTOS.filter(e => e.grupo === 'macro')
  const micros = ELEMENTOS.filter(e => e.grupo === 'micro')
  const otros = ELEMENTOS.filter(e => e.grupo === 'otro')

  async function recargarGuardados() {
    try { setGuardados(await perfilesNutrientesService.list()) } catch { /* offline */ }
  }
  async function recargarCustoms() {
    try { setCustoms(await sustanciasService.list()) } catch { /* offline */ }
  }
  async function recargarInventario() {
    try { setInventario(await inventarioService.list()) } catch { /* offline */ }
  }
  async function recargarProveedores() {
    try {
      const ps = await proveedoresService.list()
      setProveedores(ps)
      // las sales que tienen proveedor se marcan en verde (activas), sin sacar las ya activas
      const conProv = ps.map(p => p.sal_id)
      setActivas(prev => new Set([...prev, ...conProv]))
    } catch { /* offline */ }
  }
  useEffect(() => {
    recargarGuardados(); recargarCustoms(); recargarInventario()
    // Al iniciar, activas (verde) = las sales que tienen al menos un proveedor cargado
    proveedoresService.list().then(ps => {
      setProveedores(ps)
      const conProv = new Set(ps.map(p => p.sal_id))
      if (conProv.size > 0) setActivas(conProv)
    }).catch(() => { /* offline: deja el default */ })
  }, [])

  function setPreset(id: string) {
    const p = PRESETS.find(x => x.id === id)
    if (p) {
      setPerfil({ ...p.perfil }); setPresetId(id)
      // veg/flora: rangos hortícolas reales. Resto (finish/fade): banda ±15% del propio objetivo.
      setRangos(id === 'veg' || id === 'flora' ? RANGOS_FLORA_COCO : rangosDesdePerfil(p.perfil))
      // auto-elige las sales limpias correctas para ese objetivo (1 por nutriente)
      setActivas(new Set(kitParaPerfil(p.perfil)))
    }
  }
  function setPpm(k: ElementKey, v: number) { setPerfil(prev => ({ ...prev, [k]: v })); setPresetId('') }

  async function guardarPerfil() {
    const nombre = nombreNuevo.trim()
    if (!nombre) { toast.error('Poné un nombre para el perfil'); return }
    setGuardando(true)
    try {
      await perfilesNutrientesService.crear({ nombre, perfil, agua, sales: [...activas], rangos })
      setNombreNuevo(''); await recargarGuardados(); toast.success(`Perfil "${nombre}" guardado`)
    } catch (e) { toast.error('No se pudo guardar: ' + (e instanceof Error ? e.message : String(e))) }
    finally { setGuardando(false) }
  }
  function cargarPerfil(g: PerfilGuardado) {
    setPerfil({ ...g.perfil }); setAgua({ ...(g.agua ?? {}) })
    if (g.sales?.length) setActivas(new Set(g.sales))
    if (g.rangos && Object.keys(g.rangos).length) setRangos({ ...g.rangos })
    setPresetId(''); toast.success(`Cargado: ${g.nombre}`)
  }
  async function borrarPerfil(g: PerfilGuardado) {
    try { await perfilesNutrientesService.eliminar(g.id); await recargarGuardados(); toast.success('Perfil eliminado') }
    catch (e) { toast.error('No se pudo eliminar: ' + (e instanceof Error ? e.message : String(e))) }
  }

  return (
    <div className="space-y-4">
      {/* Sub-tabs: scroll horizontal en mobile, wrap en desktop */}
      <BarraTabs sub={sub} setSub={setSub} />

      {sub === 'calc' && (
        <CalcTab {...{ perfil, presetId, setPreset, setPpm, macros, micros, res, ec, salesTodas, activas, setActivas,
          guardados, nombreNuevo, setNombreNuevo, guardando, guardarPerfil, cargarPerfil, borrarPerfil, resolucion,
          rangos, setRangos, modoPrep, setModoPrep, proveedores, irA: setSub }} />
      )}
      {sub === 'sustancias' && (
        <SustanciasTab {...{ salesTodas, activas, setActivas, recargarCustoms, inventario, recargarInventario, proveedores }} />
      )}
      {sub === 'proveedores' && (
        <ProveedoresTab salesTodas={salesTodas} recargarInventario={recargarInventario} recargarProveedores={recargarProveedores} />
      )}
      {sub === 'plan' && (
        <PlanTab salesTodas={salesTodas} proveedores={proveedores} irAProveedores={() => setSub('proveedores')}
          onUsarPreset={(p, id) => { setPerfil(p); setPresetId(id); setActivas(new Set(kitParaPerfil(p, opcionesDeMarca('')))); setRangos(rangosDesdePerfil(p)); setSub('calc') }} />
      )}
      {sub === 'fichas' && (
        <FichasTab onClonar={(perfil, nombre) => {
          setPerfil(perfil); setPresetId('')
          setActivas(new Set(kitParaPerfil(perfil, opcionesDeMarca(''))))
          setRangos(rangosDesdePerfil(perfil))
          setNombreNuevo(nombre)
          setSub('calc')
        }} />
      )}
      {sub === 'agua' && (
        <div className="space-y-4">
          <AguaTab {...{ agua, setAgua, macros, micros, otros }} />
          <ConversorTab />
        </div>
      )}
      {sub === 'concentrados' && (
        <ConcentradosTab {...{ concentrados, factor, setFactor, volBidon, setVolBidon, resolucion, setResolucion, dosisCount: res.dosis.length, guardados, salesTodas, modoPrep, proveedores }} />
      )}
      {sub === 'clonar' && (
        <ClonarTab productos={salesTodas.filter(esComercial)} onUsar={(p, salId) => {
          setPerfil(p); setPresetId('')
          // sales limpias con el quelato/forma de micros de ESA marca (clon fiel)
          setActivas(new Set(kitParaPerfil(p, opcionesDeMarca(salId))))
          setRangos(rangosDesdePerfil(p)) // banda ±15% del producto: el clon "calza" si le pega
          // forma de preparación = la del producto original (líquido o polvo)
          const prod = salesTodas.find(s => s.id === salId)
          setModoPrep(prod?.liquido ? 'liquido' : 'polvo')
          setSub('calc')
        }} irA={setSub} />
      )}
      {sub === 'estab' && (
        <EstabilizantesTab dosis={res.dosis} />
      )}
      {sub === 'ph' && (
        <PHTab agua={agua} />
      )}
      {sub === 'comparar' && (
        <CompararTab guardados={guardados} perfilActual={perfil} comerciales={salesTodas.filter(esComercial)} />
      )}
      {sub === 'ratios' && (
        <RatiosTab {...{ ratios, res, costo, proveedores, irA: setSub }} />
      )}
      {sub === 'enraizado' && (
        <EnraizadoTab />
      )}
      {sub === 'elicitor' && (
        <ElicitorTab />
      )}
      {sub === 'bioestim' && (
        <div className="space-y-4">
          <SuperBioTab />
          <BioestimulantesTab />
        </div>
      )}
      {sub === 'hocl' && (
        <HipoclorosoTab />
      )}
      {sub === 'ayuda' && (
        <AyudaTab irA={setSub} />
      )}
    </div>
  )
}

// ===================== RECETA IMPRIMIBLE (PDF/print) =====================
function imprimirReceta(d: {
  nombre: string; perfil: Perfil; res: Resultado
  porBidon: { bidon: Bidon; items: ResultadoSal[] }[]
  ec: number; litros: number; modoPrep: 'polvo' | 'liquido'; resolucion: number
}) {
  const { nombre, perfil, res, porBidon, ec, litros, modoPrep, resolucion } = d
  const costo = calcularCosto(res.dosis)
  const bal = calcularBalanceIonico(res.ppmLogrado)
  const stocks = calcularStocksMicros(res.dosis, resolucion)
  const fecha = new Date().toLocaleDateString('es-AR', { day: '2-digit', month: 'long', year: 'numeric' })
  const titulo = (nombre || 'Receta de fertilizante').trim()
  const unaBotella = porBidon.length === 1
  const fmt = (g: number) => g >= 0.01 ? g.toFixed(2) : g >= 0.001 ? g.toFixed(4) : g.toFixed(6)
  const bidonLabel = (b: Bidon) => modoPrep === 'polvo' ? 'Mezcla en polvo — todo junto'
    : unaBotella ? 'Botella única — todo junto'
    : b === 'A' ? 'Bidón A — Calcio' : b === 'B' ? 'Bidón B — Base / Sulfatos' : 'Bidón C — Micros'

  const salesRows = porBidon.map(g => `
    <div class="grupo">
      <div class="grupo-tit">${bidonLabel(g.bidon)}</div>
      <table>
        <thead><tr><th>Sustancia</th><th class="num">g / L</th><th class="num">Total ${litros} L</th></tr></thead>
        <tbody>
          ${g.items.map(it => {
            const gL = resolucion > 0 ? redondearBalanza(it.gramosPorL, resolucion) : it.gramosPorL
            return `<tr><td>${it.sal.nombre}</td><td class="num">${fmt(gL)}</td><td class="num strong">${fmt(gL * litros)} g</td></tr>`
          }).join('')}
        </tbody>
      </table>
    </div>`).join('')

  const ppmRows = ELEMENTOS.filter(e => (perfil[e.key] ?? 0) > 0 || (res.ppmLogrado[e.key] ?? 0) > 0).map(e => {
    const obj = perfil[e.key] ?? 0, log = res.ppmLogrado[e.key] ?? 0
    return `<tr><td>${e.label}</td><td class="num">${obj || '—'}</td><td class="num strong">${log}</td></tr>`
  }).join('')

  const stockRows = stocks.length === 0 ? '' : `
    <div class="seccion">
      <h2>Solución stock — micros que no se pesan</h2>
      <p class="hint">Pesá grande una vez, disolvé en agua, y dosificá por volumen con jeringa.</p>
      ${stocks.map(s => `<div class="stock"><b>${s.nombre}</b> — Pesá <b>${s.pesar} g</b> · Disolvé en <b>${s.volumenStockMl} mL</b> · Agregá <b>${s.dosisMlPorL} mL/L</b> (jeringa ${s.jeringa})</div>`).join('')}
    </div>`

  const phTxt = bal.tendenciaPh === 'sube' ? 'tiende a SUBIR' : bal.tendenciaPh === 'baja' ? 'tiende a BAJAR' : 'ESTABLE'
  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>${titulo}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1f2937; padding: 40px 44px; max-width: 820px; margin: 0 auto; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .head { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #65a30d; padding-bottom: 14px; margin-bottom: 6px; }
    .brand { font-size: 13px; font-weight: 800; letter-spacing: .16em; text-transform: uppercase; color: #4d7c0f; }
    .brand small { display:block; font-size: 9px; letter-spacing:.2em; color:#9ca3af; font-weight:600; }
    .head .fecha { font-size: 11px; color: #9ca3af; }
    h1 { font-size: 25px; font-weight: 800; margin: 16px 0 4px; color: #111827; }
    .sub { font-size: 12px; color: #6b7280; margin-bottom: 18px; }
    .chips { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 22px; }
    .chip { border: 1px solid #e5e7eb; border-radius: 9px; padding: 8px 14px; }
    .chip .k { font-size: 9px; text-transform: uppercase; letter-spacing: .1em; color: #9ca3af; }
    .chip .v { font-size: 15px; font-weight: 700; color: #111827; }
    .chip.lime { background: #f7fee7; border-color: #d9f99d; } .chip.lime .v { color: #4d7c0f; }
    .seccion { margin-bottom: 22px; }
    h2 { font-size: 12px; text-transform: uppercase; letter-spacing: .1em; color: #4d7c0f; border-bottom: 1px solid #e5e7eb; padding-bottom: 5px; margin-bottom: 10px; }
    .grupo { margin-bottom: 12px; break-inside: avoid; }
    .grupo-tit { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: .08em; color: #6b7280; margin-bottom: 5px; }
    table { width: 100%; border-collapse: collapse; }
    th { font-size: 9px; text-transform: uppercase; letter-spacing: .06em; color: #9ca3af; text-align: left; padding: 4px 8px; border-bottom: 1.5px solid #e5e7eb; }
    td { font-size: 12px; padding: 6px 8px; border-bottom: 1px solid #f3f4f6; }
    .num { text-align: right; font-variant-numeric: tabular-nums; font-family: 'SF Mono', Consolas, monospace; }
    .strong { font-weight: 700; color: #111827; }
    .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
    .instr { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 10px; padding: 14px 16px; }
    .instr ol { margin-left: 16px; } .instr li { font-size: 11.5px; margin-bottom: 5px; color: #374151; }
    .hint { font-size: 10.5px; color: #9ca3af; margin-bottom: 8px; }
    .stock { font-size: 11px; padding: 7px 10px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; margin-bottom: 6px; color: #713f12; }
    .foot { margin-top: 28px; border-top: 1px solid #e5e7eb; padding-top: 12px; font-size: 10px; color: #9ca3af; display: flex; justify-content: space-between; }
    @media print { body { padding: 0; } @page { margin: 16mm; } }
  </style></head><body>
    <div class="head"><div class="brand">GrowFlow<small>Calculadora de fertilizantes</small></div><div class="fecha">${fecha}</div></div>
    <h1>${titulo}</h1>
    <div class="sub">Receta calculada para ${litros} litro${litros === 1 ? '' : 's'} de solución final · preparación en ${modoPrep === 'polvo' ? 'polvo' : 'líquido (A/B)'}.</div>
    <div class="chips">
      <div class="chip lime"><div class="k">EC estimada</div><div class="v">${ec} mS/cm</div></div>
      <div class="chip"><div class="k">Costo</div><div class="v">$${costo.porLitro}/L</div></div>
      <div class="chip"><div class="k">Volumen</div><div class="v">${litros} L</div></div>
      <div class="chip"><div class="k">NH₄ del N</div><div class="v">${bal.nh4Pct}%</div></div>
      <div class="chip"><div class="k">pH riego</div><div class="v">${phTxt}</div></div>
    </div>
    <div class="seccion"><h2>Sustancias a pesar</h2>${salesRows}</div>
    <div class="cols">
      <div class="seccion"><h2>Perfil nutricional (ppm)</h2>
        <table><thead><tr><th>Elemento</th><th class="num">Objetivo</th><th class="num">Logrado</th></tr></thead><tbody>${ppmRows}</tbody></table>
      </div>
      <div class="seccion"><h2>Cómo preparar</h2>
        <div class="instr"><ol>
          <li>Llená el tanque con ${litros} L de agua (idealmente RO u osmosis).</li>
          ${modoPrep === 'polvo' ? '<li>Agregá todas las sales pesadas y revolvé hasta disolver.</li>' : '<li>Echá primero el <b>bidón A (calcio)</b> y agitá.</li><li>Después el <b>bidón B</b>. Nunca los juntes concentrados.</li>'}
          <li>Ajustá el pH a <b>5.8 – 6.2</b> (coco).</li>
          <li>Verificá la EC (~${ec} mS/cm) antes de regar.</li>
        </ol></div>
      </div>
    </div>
    ${stockRows}
    <div class="foot"><span>Generado con GrowFlow · growflow-5vs.pages.dev</span><span>${fecha}</span></div>
    <script>window.onload=function(){setTimeout(function(){window.print()},250)}</script>
  </body></html>`

  const w = window.open('', '_blank')
  if (!w) { alert('Habilitá las ventanas emergentes para imprimir.'); return }
  w.document.write(html)
  w.document.close()
}

/** Se asume que tenés una sal si le cargaste un proveedor. */
function salesConProveedor(proveedores: Proveedor[]): Set<string> {
  return new Set(proveedores.map(p => p.sal_id))
}

/** Punto al costado del nombre: verde = la tenés, amarillo = hay que comprarla.
 *  Mismos colores que en Soluciones madre, para que se lea igual en toda la app. */
function Disp({ tiene }: { tiene: boolean }) {
  return (
    <span aria-hidden
      title={tiene ? 'Tenés proveedor cargado' : 'Sin proveedor cargado — hay que comprarla'}
      className="w-1.5 h-1.5 rounded-full flex-shrink-0"
      style={{ background: tiene ? '#4ade80' : '#facc15' }} />
  )
}

/** Familias de presets, para no mostrarlos como una bolsa plana de 18 chips. */
const GRUPOS_PRESET = [
  { id: 'base', etiqueta: 'Base', color: 'text-[#8a8a9c]', test: (id: string) => !/^(ryano_|co2_)/.test(id) },
  { id: 'ryano', etiqueta: 'Ryanodine', color: 'text-[#a6a6b5]', test: (id: string) => id.startsWith('ryano_') },
  { id: 'co2', etiqueta: 'Mi plan', color: 'text-[#a3e635]/70', test: (id: string) => id.startsWith('co2_') },
]

// ===================== CALCULADORA =====================
/**
 * La pantalla que se ve al entrar. Antes eran seis tarjetas abiertas a la vez
 * —18 botones de etapa, kits, perfiles, objetivo, receta, micros A/B, stock y
 * tabla— y la misma lista de sales aparecía tres veces. Ahora va primero lo que
 * se viene a buscar (qué etapa y cuánto pesar) y el resto queda plegado, con un
 * resumen de una línea en el título para saber si vale la pena abrirlo.
 */

/** Peso legible: debajo de 0,1 g se lee mejor en mg que con seis decimales. */
function fmtPeso(g: number): { v: string; u: string } {
  if (g >= 100) return { v: g.toFixed(0), u: 'g' }
  if (g >= 0.1) return { v: g.toFixed(2), u: 'g' }
  const mg = g * 1000
  return { v: mg >= 10 ? mg.toFixed(1) : mg >= 1 ? mg.toFixed(2) : mg.toFixed(3), u: 'mg' }
}

/** Bloque plegable con un resumen a la derecha del título. */
function Plegable({ icono: Icono, titulo, resumen, tono = 'normal', abierto, children }: {
  icono: typeof Calculator; titulo: string; resumen?: React.ReactNode
  tono?: 'normal' | 'ok' | 'aviso'; abierto?: boolean; children: React.ReactNode
}) {
  const colorResumen = tono === 'ok' ? 'text-[#a3e635]' : tono === 'aviso' ? 'text-[#facc15]' : 'text-[#8a8a9c]'
  return (
    <details className="group rounded-3xl bg-[#111118] border border-white/[0.07] overflow-hidden" open={abierto}>
      <summary className="flex items-center gap-3 px-4 min-h-[56px] cursor-pointer select-none list-none [&::-webkit-details-marker]:hidden hover:bg-white/[0.02] transition-colors">
        <span className="w-8 h-8 rounded-xl bg-white/[0.04] border border-white/[0.07] flex items-center justify-center flex-shrink-0">
          <Icono className="w-4 h-4 text-[#a3e635]" strokeWidth={1.8} />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-[15px] font-semibold text-[#ececf1] truncate">{titulo}</span>
          {resumen && <span className={`block text-[13px] leading-snug ${colorResumen}`}>{resumen}</span>}
        </span>
        <ChevronDown className="w-4 h-4 text-[#8a8a9c] flex-shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <div className="px-3 sm:px-4 pb-4 pt-1 border-t border-white/[0.07]">{children}</div>
    </details>
  )
}

/** Encabezado de cada herramienta: mismo dibujo en todas las pestañas. */
function Encabezado({ icono: Icono, titulo, sub, color = '#a3e635', children }: {
  icono: typeof Calculator; titulo: string; sub?: React.ReactNode; color?: string; children?: React.ReactNode
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 border" style={{ background: `${color}1a`, borderColor: `${color}33` }}>
        <Icono className="w-4 h-4" style={{ color }} strokeWidth={1.8} />
      </span>
      <div className="flex-1 min-w-0">
        <h3 className="font-display font-semibold text-[17px] text-[#ececf1] leading-tight">{titulo}</h3>
        {sub && <p className="text-[13px] text-[#8a8a9c] leading-snug mt-0.5">{sub}</p>}
      </div>
      {children}
    </div>
  )
}

const selCls = 'w-full bg-white/[0.04] border border-white/[0.09] rounded-xl px-3 min-h-[48px] text-[16px] sm:text-[15px] text-[#ececf1] focus:border-[#a3e635]/40 outline-none appearance-none cursor-pointer'

function CalcTab(p: CalcTabProps) {
  const { perfil, presetId, setPreset, setPpm, macros, micros, res, ec, salesTodas, activas, setActivas,
    guardados, nombreNuevo, setNombreNuevo, guardando, guardarPerfil, cargarPerfil, borrarPerfil, resolucion,
    rangos, setRangos, modoPrep, setModoPrep, proveedores, irA } = p
  const [editarRangos, setEditarRangos] = useState(false)
  const [litros, setLitros] = useState(1)
  const [guardarAbierto, setGuardarAbierto] = useState(false)
  const presetActivo = PRESETS.find(pr => pr.id === presetId)
  // "Tengo la sal" = le cargué un proveedor. Es el criterio de toda la pantalla.
  const conProveedor = useMemo(() => salesConProveedor(proveedores), [proveedores])
  const faltantesReceta = res.dosis.filter((d: ResultadoSal) => !conProveedor.has(d.sal.id)).length
  const setRango = (k: ElementKey, campo: 'min' | 'max', v: number) =>
    setRangos(prev => ({ ...prev, [k]: { min: prev[k]?.min ?? 0, max: prev[k]?.max ?? 0, [campo]: v } }))

  // en polvo seco todo va junto; solo se separa en concentrado líquido con conflicto Ca↔sulfato
  const separarBidones = modoPrep === 'liquido' && necesitaSepararAB(res.dosis)
  const porBidon = (['A', 'B', 'C'] as Bidon[]).map(b => ({
    bidon: b, items: res.dosis.filter((d: ResultadoSal) => bidonDeSal(d.sal, separarBidones) === b),
  })).filter(g => g.items.length > 0)
  const unaSolaBotella = porBidon.length === 1
  const nLog = nTotal(res.ppmLogrado)
  const stocks = useMemo(() => calcularStocksMicros(res.dosis, resolucion), [res, resolucion])
  const enStock = useMemo(() => new Set(stocks.map(s => s.salId)), [stocks])

  // Resumen de "cómo queda": cuántos de los nutrientes pedidos caen en su rango.
  const filasLogrado = ELEMENTOS.filter(e => (perfil[e.key] ?? 0) > 0 || (res.ppmLogrado[e.key] ?? 0) > 0)
  const pedidos = filasLogrado.filter(e => (perfil[e.key] ?? 0) > 0)
  const enRango = pedidos.filter(e => estadoRango(res.ppmLogrado[e.key] ?? 0, rangos[e.key]) === 'ok').length
  const fueraDeRango = pedidos.length - enRango
  const modoMicros = activas.has('fetrilon_combi2') || activas.has('afital_micromix') ? 'micromix con refuerzos' : 'sales sueltas'

  const guardar = () => { guardarPerfil(); if (nombreNuevo.trim()) setGuardarAbierto(false) }

  return (
    <div className="space-y-3">
      {/* ── 1. Qué preparo ─────────────────────────────────────────── */}
      <div className={`${card} space-y-3`}>
        <label className="block">
          <span className="block text-[13px] text-[#a6a6b5] font-medium mb-1.5">¿Para qué etapa?</span>
          <span className="relative block">
            {/* Un desplegable agrupado en vez de 18 botones sueltos. */}
            <select value={presetId} onChange={e => setPreset(e.target.value)} className={selCls}>
              {!presetActivo && <option value="">Objetivo a mano</option>}
              {GRUPOS_PRESET.map(g => {
                const items = PRESETS.filter(pr => g.test(pr.id))
                if (items.length === 0) return null
                return (
                  <optgroup key={g.id} label={g.etiqueta}>
                    {items.map(pr => (
                      <option key={pr.id} value={pr.id}>{pr.nombre.replace(/^(Ryano|Mi plan)\s·\s/, '')}</option>
                    ))}
                  </optgroup>
                )
              })}
            </select>
            <ChevronDown className="w-4 h-4 text-[#8a8a9c] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </span>
          <span className="block text-[13px] text-[#8a8a9c] mt-1.5 leading-snug">
            {presetActivo ? presetActivo.desc : 'Cambiaste los valores a mano: la receta usa tu objetivo.'}
          </span>
        </label>

        <div className="grid grid-cols-2 sm:grid-cols-[auto_auto_1fr] gap-2 sm:gap-3 items-end">
          <label className="block">
            <span className="block text-[13px] text-[#a6a6b5] font-medium mb-1.5">Litros de riego</span>
            <span className="flex items-center rounded-xl border border-white/[0.09] bg-white/[0.04] overflow-hidden">
              <button type="button" aria-label="Menos litros" onClick={() => setLitros(l => Math.max(1, Math.round(l) - 1))}
                className="w-11 min-h-[48px] text-[20px] text-[#a6a6b5] hover:text-white hover:bg-white/[0.06] transition-colors">−</button>
              <NumField value={litros} onChange={setLitros} min={0.1}
                className="w-full sm:w-16 bg-transparent text-center min-h-[48px] text-[16px] text-[#ececf1] tabular-nums outline-none" />
              <button type="button" aria-label="Más litros" onClick={() => setLitros(l => Math.round(l) + 1)}
                className="w-11 min-h-[48px] text-[20px] text-[#a6a6b5] hover:text-white hover:bg-white/[0.06] transition-colors">+</button>
            </span>
          </label>

          <div>
            <span className="flex items-center text-[13px] text-[#a6a6b5] font-medium mb-1.5">
              Cómo lo armás
              <Info><b className="text-[#d9f99d]">Polvo</b>: todo junto en un envase seco que se echa al tanque. <b className="text-[#d9f99d]">Líquido</b>: concentrado en botellas, separando el calcio (A) de los sulfatos (B) para que no se corten.</Info>
            </span>
            <div className="flex rounded-xl overflow-hidden border border-white/[0.09]">
              {(['polvo', 'liquido'] as const).map(m => (
                <button key={m} type="button" onClick={() => setModoPrep(m)} aria-pressed={modoPrep === m}
                  className={`flex-1 px-3 min-h-[48px] text-[14px] font-medium transition-colors ${modoPrep === m ? 'bg-[#a3e635]/15 text-[#d9f99d]' : 'bg-white/[0.04] text-[#a6a6b5] hover:text-white'}`}>
                  {m === 'polvo' ? 'Polvo' : 'Líquido'}
                </button>
              ))}
            </div>
          </div>

          <div className="col-span-2 sm:col-span-1 flex items-center gap-3 rounded-xl bg-[#a3e635]/[0.07] border border-[#a3e635]/20 px-3 min-h-[48px]">
            <span className="text-[13px] text-[#a6a6b5]">Conductividad esperada</span>
            <span className="ml-auto text-[20px] font-bold tabular-nums text-[#d9f99d]">{ec}<span className="text-[12px] font-normal text-[#a6a6b5] ml-1">mS/cm</span></span>
            <Info><b className="text-[#d9f99d]">La EC</b> es lo que vas a medir con el lápiz. Coco: vegetativo 1,2 a 1,8 y floración 1,8 a 2,4. Si te da mucho más, bajá las dosis.</Info>
          </div>
        </div>
      </div>

      {/* ── 2. Qué pesar ───────────────────────────────────────────── */}
      <div className={card}>
        <div className="flex items-center gap-2 mb-3">
          <span className="w-8 h-8 rounded-xl bg-[#a3e635]/10 border border-[#a3e635]/20 flex items-center justify-center flex-shrink-0">
            <Scale className="w-4 h-4 text-[#a3e635]" strokeWidth={1.8} />
          </span>
          <div className="flex-1 min-w-0">
            <h3 className="font-display font-semibold text-[17px] text-[#ececf1] leading-tight">Qué pesar</h3>
            <p className="text-[13px] text-[#8a8a9c]">para {litros} {litros === 1 ? 'litro' : 'litros'} de agua</p>
          </div>
          <button type="button" onClick={() => setGuardarAbierto(v => !v)} aria-expanded={guardarAbierto}
            className="flex items-center gap-1.5 px-3 min-h-[44px] sm:min-h-[40px] rounded-xl bg-white/[0.04] border border-white/[0.09] text-[14px] text-[#a6a6b5] hover:text-[#d9f99d] hover:border-[#a3e635]/30 transition-colors">
            <Save className="w-4 h-4" strokeWidth={1.8} /><span className="hidden sm:inline">Guardar</span>
          </button>
          <button type="button" onClick={() => imprimirReceta({ nombre: nombreNuevo, perfil, res, porBidon, ec, litros, modoPrep, resolucion })}
            disabled={porBidon.length === 0} aria-label="Imprimir la receta"
            className="flex items-center gap-1.5 px-3 min-h-[44px] sm:min-h-[40px] rounded-xl bg-white/[0.04] border border-white/[0.09] text-[14px] text-[#a6a6b5] hover:text-[#d9f99d] hover:border-[#a3e635]/30 transition-colors disabled:opacity-40">
            <Printer className="w-4 h-4" strokeWidth={1.8} /><span className="hidden sm:inline">Imprimir</span>
          </button>
        </div>

        {guardarAbierto && (
          <div className="flex gap-2 mb-3">
            <input value={nombreNuevo} onChange={e => setNombreNuevo(e.target.value)} autoFocus
              onKeyDown={e => { if (e.key === 'Enter') guardar() }}
              placeholder="Nombre, por ej. Flora semana 5"
              className="flex-1 min-w-0 bg-white/[0.04] border border-white/[0.09] rounded-xl px-3 min-h-[44px] text-[16px] sm:text-[14px] text-[#ececf1] placeholder:text-[#8a8a9c] focus:border-[#a3e635]/40 outline-none" />
            <button type="button" onClick={guardar} disabled={guardando}
              className="px-4 min-h-[44px] rounded-xl text-[14px] font-semibold bg-gradient-to-b from-[#bef264] to-[#a3e635] text-[#0a0a0f] hover:brightness-105 transition disabled:opacity-50 flex-shrink-0">
              Guardar
            </button>
          </div>
        )}

        {porBidon.length === 0 ? (
          <p className="text-[14px] text-[#8a8a9c] py-6 text-center">Ninguna sal cubre este objetivo. Activá más en «Sustancias».</p>
        ) : (
          <div className="space-y-3">
            {/* Un solo aviso arriba, en vez de una etiqueta amarilla en cada renglón. */}
            {proveedores.length === 0 ? (
              <button type="button" onClick={() => irA('proveedores')}
                className="w-full flex items-center gap-2 text-left rounded-xl bg-[#facc15]/[0.06] border border-[#facc15]/20 px-3 py-2.5 min-h-[44px] hover:border-[#facc15]/40 transition-colors">
                <Store className="w-4 h-4 text-[#facc15] flex-shrink-0" strokeWidth={1.8} />
                <span className="text-[13px] text-[#d4d4dd] flex-1">Todavía no cargaste dónde comprás las sales. <span className="text-[#facc15]">Cargar proveedores</span></span>
              </button>
            ) : faltantesReceta > 0 ? (
              <p className="flex items-center gap-2 text-[13px] text-[#a6a6b5]">
                <Disp tiene={false} /> Te {faltantesReceta === 1 ? 'falta comprar 1 sal' : `faltan comprar ${faltantesReceta} sales`} de esta receta
              </p>
            ) : (
              <p className="flex items-center gap-2 text-[13px] text-[#a3e635]"><Disp tiene /> Tenés todas las sales de esta receta</p>
            )}

            {porBidon.map(g => (
              <div key={g.bidon}>
                {(modoPrep === 'liquido' && !unaSolaBotella) && (
                  <p className="text-[13px] font-semibold mb-1.5" style={{ color: BIDON_INFO[g.bidon].color }}>{BIDON_INFO[g.bidon].label}</p>
                )}
                <ul className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.07] bg-white/[0.02] overflow-hidden">
                  {g.items.map((d: ResultadoSal) => {
                    const gv0 = resolucion > 0 ? redondearBalanza(d.gramosPorL, resolucion) : d.gramosPorL
                    const peso = fmtPeso(gv0 * litros)
                    return (
                      <li key={d.sal.id} className="flex items-center gap-3 px-3 py-2 min-h-[48px]">
                        {proveedores.length > 0 && <Disp tiene={conProveedor.has(d.sal.id)} />}
                        <span className="text-[14px] text-[#d4d4dd] flex-1 min-w-0 leading-snug">{d.sal.nombre}</span>
                        {enStock.has(d.sal.id) && (
                          <span className="flex-shrink-0 text-[12px] text-[#7dd3fc] bg-[#7dd3fc]/10 rounded-full px-2 py-0.5">jeringa</span>
                        )}
                        <span className="text-right flex-shrink-0 min-w-[84px]">
                          <span className="text-[16px] font-bold tabular-nums text-[#ececf1]">{peso.v}</span>
                          <span className="text-[13px] text-[#8a8a9c] ml-1">{peso.u}</span>
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}

            {stocks.length > 0 && (
              <details className="group rounded-2xl bg-[#7dd3fc]/[0.05] border border-[#7dd3fc]/20">
                <summary className="flex items-center gap-2 px-3 min-h-[48px] cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                  <FlaskConical className="w-4 h-4 text-[#7dd3fc] flex-shrink-0" strokeWidth={1.8} />
                  <span className="text-[13px] text-[#d4d4dd] flex-1">
                    {stocks.length === 1 ? '1 sal es' : `${stocks.length} sales son`} muy poquito para la balanza: van con jeringa
                  </span>
                  <ChevronDown className="w-4 h-4 text-[#8a8a9c] transition-transform group-open:rotate-180" />
                </summary>
                <div className="px-3 pb-3 space-y-2">
                  <p className="text-[13px] text-[#a6a6b5] leading-relaxed">
                    Pesás una cantidad grande una sola vez, la disolvés en agua y de ahí sacás con jeringa en cada riego. Rotulalo y guardalo en la heladera: te dura muchos riegos.
                  </p>
                  <ul className="space-y-1.5">
                    {stocks.map(s => (
                      <li key={s.salId} className="rounded-xl bg-black/20 border border-white/[0.06] px-3 py-2 text-[13px] text-[#a6a6b5] leading-relaxed">
                        <b className="text-[#ececf1] font-semibold">{s.nombre}</b>: pesá <b className="text-[#d9f99d] tabular-nums">{s.pesar} g</b> en <b className="text-[#7dd3fc] tabular-nums">{s.volumenStockMl} mL</b> de agua y poné <b className="text-[#d9f99d] tabular-nums">{s.dosisMlPorL} mL por litro</b> de riego (jeringa de {s.jeringa}).
                      </li>
                    ))}
                  </ul>
                </div>
              </details>
            )}
          </div>
        )}
      </div>

      {/* ── 3. Lo demás, plegado ──────────────────────────────────── */}
      <Plegable icono={Sparkles} titulo="Cómo queda la mezcla"
        resumen={pedidos.length === 0 ? 'Sin objetivo cargado'
          : fueraDeRango === 0 ? `Los ${pedidos.length} nutrientes en su rango`
          : `${fueraDeRango} de ${pedidos.length} fuera de rango`}
        tono={pedidos.length > 0 && fueraDeRango === 0 ? 'ok' : 'aviso'}>
        <div className="flex items-center gap-2 py-2">
          <p className="text-[13px] text-[#8a8a9c] flex-1">Lo que da la receta contra lo que pediste. Nitrógeno total: <b className="text-[#d4d4dd] tabular-nums">{nLog.toFixed(0)} ppm</b></p>
          <button type="button" onClick={() => setEditarRangos(v => !v)}
            className="text-[13px] px-3 min-h-[44px] sm:min-h-[36px] rounded-xl border border-white/[0.09] text-[#a6a6b5] hover:text-[#d9f99d] hover:border-[#a3e635]/30 transition-colors flex-shrink-0">
            {editarRangos ? 'Listo' : 'Editar rangos'}
          </button>
        </div>
        <div className="overflow-x-auto -mx-1">
          <table className="w-full text-[14px]">
            <thead><tr className="border-b border-white/[0.07]">
              {['Nutriente', 'Pediste', 'Da', 'Rango'].map(h => (
                <th key={h} className="px-2 py-2 text-left text-[12px] text-[#8a8a9c] font-medium">{h}</th>
              ))}
            </tr></thead>
            <tbody>
              {filasLogrado.map(e => {
                const obj = perfil[e.key] ?? 0, log = res.ppmLogrado[e.key] ?? 0
                const rg = rangos[e.key]
                const est = obj > 0 ? estadoRango(log, rg) : 'sin'
                const col = est === 'ok' ? '#d9f99d' : est === 'bajo' ? '#60a5fa' : est === 'alto' ? '#ff8a7a' : colorDelta(log, obj).c
                return (
                  <tr key={e.key} className="border-b border-white/[0.05] last:border-0">
                    <td className="px-2 py-2 text-[#d4d4dd]">{e.label}</td>
                    <td className="px-2 py-2 text-[#a6a6b5] tabular-nums">{obj || '—'}</td>
                    <td className="px-2 py-2 tabular-nums font-semibold" style={{ color: col }}>
                      {log}{est === 'bajo' && <span className="text-[12px] font-normal ml-1">bajo</span>}{est === 'alto' && <span className="text-[12px] font-normal ml-1">alto</span>}
                    </td>
                    <td className="px-2 py-2 tabular-nums text-[#8a8a9c]">
                      {editarRangos ? (
                        <span className="flex items-center gap-1">
                          <NumField value={rg?.min ?? 0} onChange={n => setRango(e.key, 'min', n)} min={0} className="w-16 bg-white/[0.04] border border-white/[0.09] rounded-lg px-1.5 min-h-[36px] text-[16px] sm:text-[13px] tabular-nums" />
                          <span>–</span>
                          <NumField value={rg?.max ?? 0} onChange={n => setRango(e.key, 'max', n)} min={0} className="w-16 bg-white/[0.04] border border-white/[0.09] rounded-lg px-1.5 min-h-[36px] text-[16px] sm:text-[13px] tabular-nums" />
                        </span>
                      ) : (obj > 0 && rg) ? `${rg.min}–${rg.max}` : '—'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Plegable>

      <Plegable icono={Beaker} titulo="Cambiar el objetivo a mano" resumen="Los ppm de cada nutriente, si querés ajustar la etapa">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
          {macros.map((e: Elem) => (
            <label key={e.key} className="block">
              <span className="text-[13px] text-[#a6a6b5]">{e.label}</span>
              <NumField value={perfil[e.key] ?? 0} onChange={n => setPpm(e.key, n)} min={0} className={inp} />
            </label>
          ))}
        </div>
        <p className="text-[13px] text-[#8a8a9c] mt-3 mb-1">Micronutrientes</p>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {micros.map((e: Elem) => (
            <label key={e.key} className="block">
              <span className="text-[13px] text-[#a6a6b5]">{e.key}</span>
              <NumField value={perfil[e.key] ?? 0} onChange={n => setPpm(e.key, n)} min={0} className={inp} />
            </label>
          ))}
        </div>
      </Plegable>

      <Plegable icono={FlaskRound} titulo="Micronutrientes: sueltos o micromix" resumen={`Ahora usa ${modoMicros}`}>
        <PanelMicros2 plano perfil={perfil} salesTodas={salesTodas} litros={litros} resolucion={resolucion} activas={activas} setActivas={setActivas} conProveedor={proveedores.length > 0 ? conProveedor : undefined} />
      </Plegable>

      <Plegable icono={Layers} titulo="Juego de sales" resumen={`${activas.size} sales activas · cambiá cuáles usa la receta`}>
        <div className="grid sm:grid-cols-2 gap-2 pt-2">
          {KITS_SALES.map(kit => (
            <button key={kit.id} type="button" onClick={() => setActivas(new Set(kit.sales))}
              className="text-left px-3 py-2.5 min-h-[44px] rounded-xl bg-white/[0.04] border border-white/[0.09] hover:border-[#a3e635]/30 transition-colors">
              <span className="block text-[14px] font-medium text-[#ececf1]">{kit.nombre}</span>
              <span className="block text-[13px] text-[#8a8a9c] leading-snug mt-0.5">{kit.desc}</span>
            </button>
          ))}
        </div>
        <button type="button" onClick={() => irA('sustancias')}
          className="mt-2 text-[13px] text-[#a3e635] min-h-[44px] sm:min-h-0 hover:underline">Elegir una por una en «Sustancias»</button>
      </Plegable>

      <Plegable icono={FolderOpen} titulo="Mis recetas guardadas"
        resumen={guardados.length === 0 ? 'Todavía no guardaste ninguna' : `${guardados.length} ${guardados.length === 1 ? 'receta' : 'recetas'}`}>
        {guardados.length === 0 ? (
          <p className="text-[13px] text-[#8a8a9c] pt-2">Armá una receta y tocá <b className="text-[#a6a6b5]">Guardar</b> en «Qué pesar» para tenerla a mano.</p>
        ) : (
          <ul className="pt-2 space-y-1.5">
            {guardados.map((g: PerfilGuardado) => (
              <li key={g.id} className="flex items-center gap-1 rounded-xl bg-white/[0.04] border border-white/[0.07]">
                <button type="button" onClick={() => cargarPerfil(g)}
                  className="flex-1 min-w-0 flex items-center gap-2 text-left px-3 min-h-[44px] text-[14px] text-[#d4d4dd] hover:text-[#d9f99d]">
                  <FolderOpen className="w-4 h-4 flex-shrink-0 text-[#6e6e80]" strokeWidth={1.8} />
                  <span className="truncate">{g.nombre}</span>
                </button>
                <button type="button" onClick={() => borrarPerfil(g)} aria-label={`Borrar ${g.nombre}`}
                  className="w-11 min-h-[44px] flex items-center justify-center rounded-xl text-[#8a8a9c] hover:text-[#ff8a7a] hover:bg-[#ff8a7a]/10 transition-colors">
                  <Trash2 className="w-4 h-4" strokeWidth={1.8} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Plegable>

      <SugerenciaSalesActivas salesTodas={salesTodas} activas={activas} setActivas={setActivas} />
    </div>
  )
}

function SugerenciaSalesActivas({ salesTodas, activas, setActivas }: { salesTodas: Sal[]; activas: Set<string>; setActivas: SetSet }) {
  return (
    <p className="text-[13px] text-[#8a8a9c] px-1 leading-relaxed">
      Antes de regar, medí la EC y dejá el pH entre 5,8 y 6,2 (coco). La conductividad es una estimación.
      {activas.size === 0 && <> <button onClick={() => setActivas(new Set(salesTodas.map((s: Sal) => s.id)))} className="text-[#a3e635] underline">Activar todas las sales</button></>}
    </p>
  )
}

// ===================== SUSTANCIAS =====================
function SustanciasTab({ salesTodas, activas, setActivas, recargarCustoms, recargarInventario, proveedores }: { salesTodas: Sal[]; activas: Set<string>; setActivas: SetSet; recargarCustoms: () => void; recargarInventario: () => void; proveedores: Proveedor[] }) {
  const [form, setForm] = useState(false)
  const [abierta, setAbierta] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<'activas' | 'proveedor' | 'todas'>(activas.size > 0 ? 'activas' : 'todas')
  const [buscar, setBuscar] = useState('')
  // Las que se apagan en el filtro «Prendidas» no desaparecen al toque: si no,
  // un toque sin querer se lleva el renglón y no hay cómo deshacerlo.
  const [tocadas, setTocadas] = useState<Set<string>>(new Set())
  const usos = useMemo(() => usosDeSal(salesTodas), [salesTodas]) // qué marca/receta necesita cada sal
  // proveedores por sal + el elegido de referencia
  const provPorSal = useMemo(() => {
    const m: Record<string, { list: Proveedor[]; star?: Proveedor }> = {}
    for (const p of proveedores) { (m[p.sal_id] ??= { list: [] }).list.push(p); if (p.elegido) m[p.sal_id].star = p }
    return m
  }, [proveedores])
  const refDe = (salId: string) => {
    const e = provPorSal[salId]
    if (!e) return { tiene: false as const }
    if (e.star) return { tiene: true as const, elegido: true as const, precio: precioPorKg(e.star.precio, e.star.unidad), local: e.star.nombre_local }
    return { tiene: true as const, elegido: false as const, count: e.list.length }
  }
  const alternar = (id: string) => {
    setTocadas(prev => new Set(prev).add(id))
    setActivas((prev: Set<string>) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n })
  }
  const q = buscar.trim().toLowerCase()
  const visibles = salesTodas.filter(s => {
    if (q && !`${s.nombre} ${s.formula ?? ''}`.toLowerCase().includes(q)) return false
    if (filtro === 'activas') return activas.has(s.id) || tocadas.has(s.id)
    if (filtro === 'proveedor') return !!provPorSal[s.id]
    return true
  })
  const conProv = salesTodas.filter(s => provPorSal[s.id]).length
  const filtros: { id: typeof filtro; label: string; n: number }[] = [
    { id: 'activas', label: 'Prendidas', n: activas.size },
    { id: 'proveedor', label: 'Con proveedor', n: conProv },
    { id: 'todas', label: 'Todas', n: salesTodas.length },
  ]

  const grupos = new Map<number, { label: string; items: Sal[] }>()
  for (const s of visibles) {
    const cat = categoriaSal(s)
    if (!grupos.has(cat.orden)) grupos.set(cat.orden, { label: cat.label, items: [] })
    grupos.get(cat.orden)!.items.push(s)
  }
  const ordenadas = [...grupos.entries()].sort((a, b) => a[0] - b[0])
  for (const [, g] of ordenadas) g.items.sort((a, b) => a.nombre.localeCompare(b.nombre))

  return (
    <div className="space-y-3">
      <div className={`${card} space-y-3`}>
        <div className="flex items-start gap-3">
          <span className="w-9 h-9 rounded-xl bg-[#a3e635]/10 border border-[#a3e635]/20 flex items-center justify-center flex-shrink-0">
            <FlaskRound className="w-4 h-4 text-[#a3e635]" strokeWidth={1.8} />
          </span>
          <div className="flex-1 min-w-0">
            <h3 className="font-display font-semibold text-[17px] text-[#ececf1] leading-tight">Mis sales</h3>
            <p className="text-[13px] text-[#8a8a9c] leading-snug mt-0.5">Prendé las que tenés: la receta solo usa las prendidas. Tocá una para ver qué es y cargarle precio.</p>
          </div>
        </div>

        <input value={buscar} onChange={e => setBuscar(e.target.value)} type="search"
          placeholder="Buscar una sal, por ej. nitrato"
          className="w-full bg-white/[0.04] border border-white/[0.09] rounded-xl px-3 min-h-[48px] text-[16px] sm:text-[14px] text-[#ececf1] placeholder:text-[#8a8a9c] focus:border-[#a3e635]/40 outline-none" />

        <div className="flex gap-1 rounded-xl bg-black/30 border border-white/[0.07] p-1">
          {filtros.map(f => (
            <button key={f.id} type="button" onClick={() => { setFiltro(f.id); setTocadas(new Set()) }} aria-pressed={filtro === f.id}
              className={`flex-1 min-h-[44px] sm:min-h-[36px] rounded-lg text-[13px] font-medium transition-colors ${filtro === f.id ? 'bg-[#22222e] text-white' : 'text-[#a6a6b5] hover:text-white'}`}>
              {f.label} <span className="tabular-nums text-[#8a8a9c]">{f.n}</span>
            </button>
          ))}
        </div>

        <button type="button" onClick={() => setForm(f => !f)} aria-expanded={form}
          className="w-full flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl border border-dashed border-white/[0.12] text-[14px] text-[#a6a6b5] hover:text-[#d9f99d] hover:border-[#a3e635]/40 transition-colors">
          <Plus className="w-4 h-4" /> Agregar una sal que no está
        </button>
        {form && <NuevaSustancia onClose={() => setForm(false)} onSaved={recargarCustoms} />}
      </div>

      {ordenadas.length === 0 && (
        <p className="text-[14px] text-[#8a8a9c] text-center py-8">
          {q ? 'Ninguna sal con ese nombre.' : filtro === 'proveedor' ? 'Todavía no cargaste proveedores.' : 'No hay sales prendidas.'}
        </p>
      )}

      {ordenadas.map(([orden, g]) => (
        <section key={orden} className="rounded-3xl bg-[#111118] border border-white/[0.07] overflow-hidden">
          <p className="px-4 pt-3 pb-2 text-[13px] text-[#a6a6b5] font-semibold">{g.label} <span className="text-[#8a8a9c] font-normal tabular-nums">· {g.items.length}</span></p>
          <ul className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
            {g.items.map((s: Sal) => {
              const on = activas.has(s.id)
              const open = abierta === s.id
              const r = refDe(s.id)
              return (
                <li key={s.id}>
                  <div className="flex items-center gap-2 pl-4 pr-2 min-h-[56px]">
                    <button type="button" onClick={() => setAbierta(open ? null : s.id)} aria-expanded={open}
                      className="min-w-0 flex-1 text-left py-2">
                      <span className={`block text-[14px] font-medium leading-snug ${on ? 'text-[#ececf1]' : 'text-[#a6a6b5]'}`}>
                        {s.nombre}
                        {s.custom && <span className="ml-1.5 text-[12px] px-1.5 rounded-full bg-[#a78bfa]/15 text-[#c4b5fd] font-normal">propia</span>}
                      </span>
                      <span className="block text-[13px] text-[#8a8a9c] leading-snug truncate">
                        {r.tiene && r.elegido && r.precio != null
                          ? <span className="text-[#facc15]">${r.precio}/kg · {r.local}</span>
                          : r.tiene && !r.elegido ? <span className="text-[#7dd3fc]">{r.count} proveedores · elegí uno</span>
                          : (s.formula || s.descripcion || s.nota || '')}
                      </span>
                    </button>
                    {/* Interruptor grande: la casilla de 14 px no se acertaba con el dedo. */}
                    <button type="button" role="switch" aria-checked={on} aria-label={`${on ? 'Apagar' : 'Prender'} ${s.nombre}`}
                      onClick={() => alternar(s.id)}
                      className="w-14 min-h-[44px] flex items-center justify-center flex-shrink-0">
                      <span className={`w-10 h-6 rounded-full p-0.5 transition-colors ${on ? 'bg-[#a3e635]' : 'bg-white/[0.12]'}`}>
                        <span className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-4' : ''}`} />
                      </span>
                    </button>
                  </div>
                  {open && (
                    <>
                      {(() => {
                        const u = usos[s.id]
                        const txt = u ? (u.marcas.length >= 4 ? 'Base de casi todas las marcas'
                          : u.marcas.length ? 'Sirve para clonar: ' + u.marcas.join(', ')
                          : u.presets.length ? 'La usan las recetas base' : null) : (CLON_ADITIVO[s.id] ? 'Sirve para: ' + CLON_ADITIVO[s.id] : null)
                        return txt ? <p className="px-4 pb-2 text-[13px] text-[#7dd3fc]">{txt}</p> : null
                      })()}
                      <FichaSal sal={s} onSaved={recargarInventario} onDelete={recargarCustoms} />
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}

function FichaSal({ sal, onSaved, onDelete }: { sal: Sal; onSaved: () => void; onDelete: () => void }) {
  const [costo, setCosto] = useState(sal.costoKg ?? 0)
  const [stock, setStock] = useState(sal.stock ?? 0)
  const [unidad, setUnidad] = useState(sal.stockUnidad ?? 'kg')
  const [nota, setNota] = useState(sal.nota ?? '')
  const [saving, setSaving] = useState(false)

  const comp = Object.entries(sal.comp).filter(([, v]) => v && v > 0)
    .map(([k, v]) => `${k} ${(v * 100).toFixed(v < 0.01 ? 2 : 1)}%`).join(' · ')

  async function guardarFicha() {
    setSaving(true)
    try {
      await inventarioService.guardar({ sal_id: sal.id, costo_kg: costo || null, stock: stock || null, unidad: unidad || null, nota: nota || null })
      toast.success('Ficha guardada'); onSaved()
    } catch (e) { toast.error('No se pudo: ' + (e instanceof Error ? e.message : String(e))) }
    finally { setSaving(false) }
  }

  return (
    <div className="border-t border-white/[0.07] px-3 py-3 space-y-3">
      <div>
        <p className="text-[12px] text-[#8a8a9c] mb-1">Qué es / para qué sirve</p>
        <p className="text-[13px] text-[#c4c4d0]">{sal.descripcion ?? 'Sin descripción.'}</p>
      </div>
      <div>
        <p className="text-[12px] text-[#8a8a9c] mb-1">Compatibilidad de mezcla</p>
        <p className="text-[13px] text-[#c4c4d0]">{compatibilidad(sal)}</p>
      </div>
      <div>
        <p className="text-[12px] text-[#8a8a9c] mb-1">Composición</p>
        <p className="text-[13px] text-[#a6a6b5] tabular-nums">{comp || '—'} <span className="text-[#8a8a9c]">· bidón {sal.bidon}{sal.liquido ? ' · líquido' : ''}</span></p>
      </div>
      {sal.docs && sal.docs.length > 0 && (
        <div>
          <p className="text-[12px] text-[#8a8a9c] mb-1.5">Fichas técnicas / PDF</p>
          <div className="space-y-1.5">
            {sal.docs.map(d => (
              <a key={d.archivo} href={`${import.meta.env.BASE_URL}docs/${d.archivo}`} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-2 text-[13px] text-[#7dd3fc] hover:underline">
                <FileText className="w-3.5 h-3.5 flex-shrink-0" /> {d.nombre}
              </a>
            ))}
          </div>
        </div>
      )}
      <div>
        <p className="text-[12px] text-[#8a8a9c] mb-1.5">Mi inventario (editable)</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <label className="text-[12px] text-[#8f8f9f]">Costo/kg (ARS)
            <NumField value={costo} onChange={setCosto} min={0} className={`${inp} mt-0.5`} /></label>
          <label className="text-[12px] text-[#8f8f9f]">Stock que tengo
            <NumField value={stock} onChange={setStock} min={0} className={`${inp} mt-0.5`} /></label>
          <label className="text-[12px] text-[#8f8f9f]">Unidad
            <select value={unidad} onChange={e => setUnidad(e.target.value)} className={`${inp} mt-0.5`}>
              {['kg', 'g', 'L', 'mL', 'u'].map(u => <option key={u} value={u}>{u}</option>)}
            </select></label>
          <label className="text-[12px] text-[#8f8f9f] col-span-2 sm:col-span-1">Nota personal
            <input value={nota} onChange={e => setNota(e.target.value)} className={`${inp.replace('tabular-nums', '')} mt-0.5`} /></label>
        </div>
      </div>
      <div className="flex gap-2 justify-end">
        {sal.custom && (
          <button onClick={async () => { try { await sustanciasService.eliminar(sal.id); await onDelete(); toast.success('Sustancia eliminada') } catch (e) { toast.error(String(e)) } }}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[14px] text-[#8a8a9c] hover:text-[#ff8a7a] hover:bg-[#ff8a7a]/10">
            <Trash2 className="w-3.5 h-3.5" /> Eliminar
          </button>
        )}
        <button onClick={guardarFicha} disabled={saving} className="flex items-center gap-1.5 px-3 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-[40px] rounded-xl text-[14px] font-semibold bg-gradient-to-b from-[#bef264] to-[#a3e635] border border-transparent text-[#0a0a0f] hover:brightness-105 disabled:opacity-50">
          <Save className="w-3.5 h-3.5" /> Guardar ficha
        </button>
      </div>
    </div>
  )
}

function NuevaSustancia({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [nombre, setNombre] = useState('')
  const [formula, setFormula] = useState('')
  const [bidon, setBidon] = useState<Bidon>('B')
  const [liquido, setLiquido] = useState(false)
  const [densidad, setDensidad] = useState(1)
  const [costoKg, setCostoKg] = useState(0)
  const [comp, setComp] = useState<Record<string, number>>({})
  const [comercial, setComercial] = useState(false)
  const [saving, setSaving] = useState(false)

  const oxideKeys = new Set(OXIDOS.map(o => o.key))
  const labelDe = (k: ElementKey) => comercial && oxideKeys.has(k) ? (OXIDOS.find(o => o.key === k)!.label) : k

  async function guardar() {
    if (!nombre.trim()) { toast.error('Falta el nombre'); return }
    let compFrac: Partial<Record<ElementKey, number>> = {}
    if (comercial) {
      // entrada en óxidos (etiqueta comercial) → elemental
      const raw: Partial<Record<ElementKey, number>> = {}
      for (const e of ELEMENTOS) { const v = comp[e.key]; if (v) raw[e.key] = v }
      compFrac = oxidoAElemental(raw)
    } else {
      for (const e of ELEMENTOS) { const v = comp[e.key]; if (v) compFrac[e.key] = v / 100 } // W/W% → fracción
    }
    if (Object.keys(compFrac).length === 0) { toast.error('Cargá al menos un elemento'); return }
    setSaving(true)
    try {
      await sustanciasService.crear({ nombre: nombre.trim(), formula: formula.trim() || undefined, comp: compFrac, bidon, liquido, densidad: liquido ? densidad : null, costo_kg: costoKg || null })
      toast.success('Sustancia agregada'); onSaved(); onClose()
    } catch (e) { toast.error('No se pudo: ' + (e instanceof Error ? e.message : String(e))) }
    finally { setSaving(false) }
  }

  return (
    <div className="rounded-2xl bg-white/[0.04] border border-[#a3e635]/30 p-3 mb-2 space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <p className="text-[13px] text-[#d9f99d] font-medium">Nueva sustancia — composición en {comercial ? 'óxidos (etiqueta)' : '%W/W'}</p>
        <label className="flex items-center gap-1.5 text-[13px] text-[#c4b5fd]">
          <input type="checkbox" checked={comercial} onChange={e => setComercial(e.target.checked)} className="accent-[#a3e635] w-4 h-4 flex-shrink-0" />
          <Package className="w-3.5 h-3.5" /> Cargar desde etiqueta comercial (óxidos)
        </label>
      </div>
      {comercial && <p className="text-[12px] text-[#8a8a9c]">Cargá los números tal cual la etiqueta (N, P₂O₅, K₂O, CaO, MgO, SO₃). Se convierten a elemental solos. Ej: tu Ryanodine Maikro/Calcis.</p>}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <label className="block col-span-2"><span className="text-[12px] text-[#8f8f9f]">Nombre</span>
          <input value={nombre} onChange={e => setNombre(e.target.value)} className={inp.replace('tabular-nums', '')} /></label>
        <label className="block"><span className="text-[12px] text-[#8f8f9f]">Fórmula</span>
          <input value={formula} onChange={e => setFormula(e.target.value)} className={inp.replace('tabular-nums', '')} /></label>
        <label className="block"><span className="text-[12px] text-[#8f8f9f]">Bidón</span>
          <select value={bidon} onChange={e => setBidon(e.target.value as Bidon)} className={inp}>
            <option value="A">A · Calcio</option><option value="B">B · Base</option><option value="C">C · Micros</option>
          </select></label>
      </div>
      <div className="flex items-center gap-3 flex-wrap">
        <label className="flex items-center gap-1.5 text-[13px] text-[#a6a6b5]">
          <input type="checkbox" checked={liquido} onChange={e => setLiquido(e.target.checked)} className="accent-[#a3e635] w-4 h-4 flex-shrink-0" /> Líquido
        </label>
        {liquido && <label className="flex items-center gap-1 text-[13px] text-[#a6a6b5]">Densidad
          <NumField value={densidad} onChange={setDensidad} className={`${inp} w-20`} /> g/mL</label>}
        <label className="flex items-center gap-1 text-[13px] text-[#a6a6b5]">Costo/kg
          <NumField value={costoKg} onChange={setCostoKg} min={0} className={`${inp} w-24`} /> ARS</label>
      </div>
      <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
        {ELEMENTOS.map(e => (
          <label key={e.key} className="block"><span className="text-[12px] text-[#8f8f9f]">{labelDe(e.key)} %</span>
            <NumField value={comp[e.key] ?? 0} onChange={n => setComp(prev => ({ ...prev, [e.key]: n }))} min={0}
              className="w-full bg-[#111118] border border-white/[0.07] rounded px-1.5 py-1 text-[13px] text-[#ececf1] tabular-nums focus:border-[#a3e635]/30 outline-none" /></label>
        ))}
      </div>
      <div className="flex gap-2 justify-end">
        <button onClick={onClose} className="px-3 py-1.5 rounded-xl text-[14px] text-[#8f8f9f] hover:text-[#d4d4dd]">Cancelar</button>
        <button onClick={guardar} disabled={saving} className="px-3 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-[40px] rounded-xl text-[14px] font-semibold bg-gradient-to-b from-[#bef264] to-[#a3e635] border border-transparent text-[#0a0a0f] hover:brightness-105 disabled:opacity-50">Agregar</button>
      </div>
    </div>
  )
}

// ===================== AGUA =====================
type Elem = (typeof ELEMENTOS)[number]
function AguaTab({ agua, setAgua, macros, micros, otros }: { agua: Perfil; setAgua: React.Dispatch<React.SetStateAction<Perfil>>; macros: Elem[]; micros: Elem[]; otros: Elem[] }) {
  const set = (k: ElementKey, v: number) => setAgua(prev => ({ ...prev, [k]: v }))
  const tieneDatos = Object.values(agua).some(v => (v ?? 0) > 0)
  const [conAnalisis, setConAnalisis] = useState(tieneDatos)
  const opcion = (on: boolean, titulo: string, sub: string, click: () => void) => (
    <button type="button" onClick={click} aria-pressed={on}
      className={`text-left rounded-2xl border px-3 py-3 min-h-[64px] transition-colors ${on ? 'border-[#a3e635]/40 bg-[#a3e635]/[0.08]' : 'border-white/[0.09] bg-white/[0.03] hover:border-white/[0.16]'}`}>
      <span className={`block text-[15px] font-semibold ${on ? 'text-[#d9f99d]' : 'text-[#ececf1]'}`}>{titulo}</span>
      <span className="block text-[13px] text-[#8a8a9c] leading-snug mt-0.5">{sub}</span>
    </button>
  )
  return (
    <div className={`${card} space-y-3`}>
      <div className="flex items-start gap-3">
        <span className="w-9 h-9 rounded-xl bg-[#7dd3fc]/10 border border-[#7dd3fc]/20 flex items-center justify-center flex-shrink-0">
          <Droplets className="w-4 h-4 text-[#7dd3fc]" strokeWidth={1.8} />
        </span>
        <div className="flex-1 min-w-0">
          <h3 className="font-display font-semibold text-[17px] text-[#ececf1] leading-tight">¿Qué agua usás?</h3>
          <p className="text-[13px] text-[#8a8a9c] leading-snug mt-0.5">Lo que el agua ya trae se descuenta de la receta, para no pasarte.</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {opcion(!conAnalisis, 'Ósmosis', 'Viene limpia: no trae nada', () => { setConAnalisis(false); setAgua({}) })}
        {opcion(conAnalisis, 'Canilla o pozo', 'Cargo lo que dice el análisis', () => setConAnalisis(true))}
      </div>
      {conAnalisis && (
        <div className="space-y-3 pt-1">
          <p className="text-[13px] text-[#a6a6b5]">Cargá los ppm del análisis. Lo que no figure, dejalo en 0.</p>
          {([['Principales', macros], ['Micronutrientes', micros], ['Otros', otros]] as const).map(([t, items]) => (
            <div key={t}>
              <p className="text-[13px] text-[#8a8a9c] font-medium mb-1.5">{t}</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {items.map(e => (
                  <label key={e.key} className="block"><span className="text-[13px] text-[#a6a6b5]">{t === 'Principales' ? e.label : e.key}</span>
                    <NumField value={agua[e.key] ?? 0} onChange={n => set(e.key, n)} min={0} className={`${inp} min-h-[44px]`} /></label>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ===================== CONCENTRADOS =====================
function ConcentradosTab({ factor, setFactor, volBidon, setVolBidon, resolucion, setResolucion, guardados, salesTodas, proveedores }: { factor: number; setFactor: (n: number) => void; volBidon: number; setVolBidon: (n: number) => void; resolucion: number; setResolucion: (n: number) => void; guardados: PerfilGuardado[]; salesTodas: Sal[]; proveedores: Proveedor[] }) {
  // sal_ids que tienen al menos un proveedor cargado (para marcar las que faltan comprar)
  const conProveedor = useMemo(() => salesConProveedor(proveedores), [proveedores])
  // Fichas comerciales, para poner al lado de cada clon lo que sale comprado.
  const [fichas, setFichas] = useState<FichaComercial[]>([])
  useEffect(() => { fichasService.listar().then(setFichas).catch(() => {}) }, [])

  // botella madre de cada perfil/clon guardado
  const botellasGuardadas = guardados.map(g => {
    const salesDisp = salesTodas.filter(s => (g.sales ?? []).includes(s.id))
    const r = calcularReceta(g.perfil, salesDisp, g.agua ?? {})
    // El clon se guarda con el nombre "<marca> <producto>", que es como lo
    // nombra el botón Clonar de las fichas: por eso el cruce es por nombre.
    const ficha = fichas.find(f => `${f.marca} ${f.producto}` === g.nombre)
    const costo = calcularCosto(r.dosis).porLitro
    return {
      nombre: g.nombre,
      concentrados: calcularConcentrados(r.dosis, factor, volBidon),
      ficha,
      diyPorLitro: costo > 0 ? costo : null,
    }
  }).filter(b => b.concentrados.length > 0)

  // sales únicas que aparecen en las soluciones madre guardadas (para la matriz de compatibilidad)
  const salesEnMadres = (() => {
    const m = new Map<string, Sal>()
    botellasGuardadas.forEach(b => b.concentrados.forEach(g => g.items.forEach(it => m.set(it.sal.id, it.sal))))
    return [...m.values()]
  })()

  return (
    <div className="space-y-3">
      <div className={`${card} space-y-3`}>
        <div className="flex items-start gap-3">
          <span className="w-9 h-9 rounded-xl bg-[#a3e635]/10 border border-[#a3e635]/20 flex items-center justify-center flex-shrink-0">
            <Layers className="w-4 h-4 text-[#a3e635]" strokeWidth={1.8} />
          </span>
          <div className="flex-1 min-w-0">
            <h3 className="font-display font-semibold text-[17px] text-[#ececf1] leading-tight">Soluciones madre</h3>
            <p className="text-[13px] text-[#8a8a9c] leading-snug mt-0.5">Botellas concentradas de tus recetas guardadas: las preparás una vez y en cada riego solo diluís.</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 items-end">
          <label className="block text-[13px] text-[#a6a6b5]">Concentrada
            <span className="mt-1 flex items-center rounded-xl border border-white/[0.09] bg-white/[0.04] pr-3">
              <NumField value={factor} onChange={setFactor} min={1} className="w-full bg-transparent px-3 min-h-[44px] text-[16px] text-[#ececf1] tabular-nums outline-none" />
              <span className="text-[#8a8a9c]">veces</span>
            </span>
          </label>
          <label className="block text-[13px] text-[#a6a6b5]">Tamaño de cada botella
            <span className="mt-1 flex items-center rounded-xl border border-white/[0.09] bg-white/[0.04] pr-3">
              <NumField value={volBidon} onChange={setVolBidon} min={0.1} className="w-full bg-transparent px-3 min-h-[44px] text-[16px] text-[#ececf1] tabular-nums outline-none" />
              <span className="text-[#8a8a9c]">L</span>
            </span>
          </label>
          <label className="block text-[13px] text-[#a6a6b5] col-span-2">Qué tan fina pesa tu balanza
            <select value={resolucion} onChange={e => setResolucion(+e.target.value)} className={`${inp} mt-1 min-h-[44px]`}>
              <option value={0}>No redondear</option>
              <option value={0.001}>Al milésimo (0,001 g)</option>
              <option value={0.01}>Al centésimo (0,01 g)</option>
              <option value={0.1}>Al décimo (0,1 g)</option>
              <option value={1}>Al gramo (1 g)</option>
            </select>
          </label>
        </div>

        <div className="rounded-xl bg-[#a3e635]/[0.07] border border-[#a3e635]/20 px-3 py-2.5 text-[14px] text-[#d4d4dd] leading-snug">
          Una botella de <b className="tabular-nums">{volBidon} L</b> rinde <b className="text-[#d9f99d] tabular-nums">{(volBidon * factor).toFixed(0)} L</b> de riego: ponés <b className="text-[#d9f99d] tabular-nums">{+(1000 / factor).toFixed(1)} mL</b> por litro de agua.
        </div>
      </div>

      {/* Galería: una botella madre por cada clon/perfil guardado */}
      {botellasGuardadas.length === 0 ? (
        <p className="text-[14px] text-[#8a8a9c] py-6 text-center leading-relaxed">Todavía no guardaste ninguna receta.<br />Armala en «Calcular» y tocá Guardar: acá aparece su botella.</p>
      ) : (
        <div className="pt-2">
          <p className="text-[15px] text-[#ececf1] font-semibold mb-2 px-1">Mis botellas · {botellasGuardadas.length}</p>
          <div className="space-y-3">
            {botellasGuardadas.map((b, i) => (
              <div key={i} className={card}>
                <p className="text-[15px] font-display font-semibold text-[#d9f99d] mb-2">{b.nombre}</p>
                {/* Las botellas y su economía, lado a lado: tener que bajar hasta
                    el final de la página para saber si conviene no sirve. En
                    celular el panel va abajo, que es la única forma que entra.
                    flex-wrap y no grid: el panel tiene que quedar PEGADO a la
                    última botella. Con [1fr_auto] se iba al borde derecho y
                    dejaba medio metro de aire en el medio. */}
                <div className="flex flex-wrap gap-3 items-start">
                  <BotellasGrid concentrados={b.concentrados} resolucion={resolucion} conProveedor={conProveedor} />
                  <PanelEconomiaClon ficha={b.ficha} diyPorLitro={b.diyPorLitro} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-start gap-2 rounded-2xl bg-[#facc15]/[0.06] border border-[#facc15]/20 px-3 py-2.5">
        <AlertTriangle className="w-4 h-4 text-[#facc15] flex-shrink-0 mt-0.5" strokeWidth={1.8} />
        <p className="text-[13px] text-[#d4d4dd] leading-snug">En el tanque echá primero la botella A (calcio), revolvé y después la B. <b>Nunca juntes A y B concentradas</b>: se cortan.</p>
      </div>

      <Plegable icono={Scale} titulo="Comprarlo hecho o hacerlo vos" resumen="Cuánto sale un litro de riego de cada forma">
        <CompararConComercial plano salesTodas={salesTodas} />
      </Plegable>

      <Plegable icono={Layers} titulo="Qué sales pueden ir juntas" resumen="Para armar las botellas sin que se corten">
        <MatrizCompatibilidad plano sales={salesEnMadres.length ? salesEnMadres : salesTodas.filter(s => !s.aditivo && Object.keys(s.comp ?? {}).length > 0).slice(0, 12)} />
      </Plegable>
    </div>
  )
}

/**
 * Comprar el comercial vs. hacerlo con sales, para cada ficha que tenga precio.
 *
 * Las dos puntas se llevan al MISMO denominador —lo que sale un litro de riego—
 * porque es lo único comparable: un envase de 500 mL y una bolsa de 25 kg no se
 * pueden mirar de frente. El costo propio sale de clonar la ficha con el mismo
 * kit de sales que usa el botón Clonar, así que es el mismo número que te va a
 * dar la calculadora.
 */
function CompararConComercial({ salesTodas, plano }: { salesTodas: Sal[]; plano?: boolean }) {
  const [fichas, setFichas] = useState<FichaComercial[]>([])
  useEffect(() => { fichasService.listar().then(setFichas).catch(() => {}) }, [])

  const filas = useMemo(() => fichas.map(f => {
    const cmp = compararComercial(f)
    // El DIY: mismo camino que Clonar (perfil a la dosis de etiqueta -> kit de
    // sales -> receta -> costo), para que los dos números sean consistentes.
    let diyPorLitro: number | null = null
    const dosis = f.dosis_ml_l ?? null
    if (dosis && Object.keys(f.composicion ?? {}).length > 0) {
      const perfil = perfilDesdeFicha(f, dosis)
      const ids = kitParaPerfil(perfil)
      const sales = salesTodas.filter(s => ids.includes(s.id))
      if (sales.length) {
        const receta = calcularReceta(perfil, sales, {})
        const c = calcularCosto(receta.dosis).porLitro
        // Sin precios de sales cargados da 0, que no es "gratis" sino "no sé".
        diyPorLitro = c > 0 ? c : null
      }
    }
    const ahorro = cmp.comercialPorLitro != null && diyPorLitro != null && cmp.comercialPorLitro > 0
      ? 1 - diyPorLitro / cmp.comercialPorLitro : null
    return { f, cmp, diyPorLitro, ahorro }
  }).filter(r => r.cmp.comercialPorLitro != null || r.diyPorLitro != null)
    .sort((a, b) => (b.ahorro ?? -1) - (a.ahorro ?? -1)), [fichas, salesTodas])

  if (filas.length === 0) return null
  const sinPrecio = fichas.length - filas.length

  return (
    <div className={plano ? 'pt-2' : card}>
      {!plano && (
        <div className="flex items-center gap-2 mb-1">
          <Scale className="w-4 h-4 text-[#facc15]" strokeWidth={1.8} />
          <h3 className="font-display font-semibold text-[16px] text-[#ececf1]">Comprarlo hecho vs. hacerlo vos</h3>
          <Info><b className="text-[#d9f99d]">Lo que sale un litro de riego</b> con el producto comercial y con tus sales.<br /><span className="text-[#a3e635]">Ej: si el comercial sale $460/L de riego y las sales $12, el ahorro es 97%.</span></Info>
        </div>
      )}
      <p className="text-[12px] text-[#8a8a9c] mb-3">
        Todo llevado a <b className="text-[#a6a6b5]">un litro de riego ya diluido</b>, que es lo único comparable entre un envase de 500 mL y una bolsa de 25 kg.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-[13px] border-collapse min-w-[640px]">
          <thead>
            <tr className="text-[12px] text-[#8a8a9c] text-left">
              <th className="py-1.5 pr-2 font-medium">Producto</th>
              <th className="py-1.5 px-2 font-medium text-right">Envase rinde</th>
              <th className="py-1.5 px-2 font-medium text-right">Comprado</th>
              <th className="py-1.5 px-2 font-medium text-right">Hecho por vos</th>
              <th className="py-1.5 px-2 font-medium text-right">Ahorro</th>
              <th className="py-1.5 pl-2 font-medium text-right">Concentrado</th>
            </tr>
          </thead>
          <tbody>
            {filas.map(({ f, cmp, diyPorLitro, ahorro }) => (
              <tr key={f.id} className="border-t border-white/[0.07]">
                <td className="py-2 pr-2">
                  <span className="text-[#ececf1]">{f.marca} {f.producto}</span>
                  {f.envase_cant && (
                    <span className="text-[#8a8a9c]"> · {fmtNum(f.envase_cant)} {f.envase_unidad}
                      {f.precio_envase != null && <> · {fmtPesos(f.precio_envase)}</>}
                    </span>
                  )}
                </td>
                <td className="py-2 px-2 text-right tabular-nums text-[#a6a6b5]">
                  {cmp.rindeL != null ? `${fmtNum(cmp.rindeL)} L` : '—'}
                </td>
                <td className="py-2 px-2 text-right tabular-nums text-[#ff8a7a]">
                  {cmp.comercialPorLitro != null ? `${fmtPesosFinos(cmp.comercialPorLitro)}/L` : 'sin precio'}
                </td>
                <td className="py-2 px-2 text-right tabular-nums text-[#bef264]">
                  {diyPorLitro != null ? `${fmtPesosFinos(diyPorLitro)}/L` : '—'}
                </td>
                <td className="py-2 px-2 text-right tabular-nums font-bold"
                  style={{ color: ahorro == null ? '#8a8a9c' : ahorro > 0 ? '#bef264' : '#ff8a7a' }}>
                  {/* Con un decimal arriba de 99%: "100%" se lee como gratis. */}
                  {ahorro == null ? '—'
                    : `${ahorro > 0 ? '' : '+'}${(Math.abs(ahorro) * 100).toLocaleString('es-AR', {
                      minimumFractionDigits: Math.abs(ahorro) > 0.99 ? 1 : 0,
                      maximumFractionDigits: Math.abs(ahorro) > 0.99 ? 1 : 0,
                    })}%`}
                </td>
                <td className="py-2 pl-2 text-right tabular-nums text-[#c4b5fd]">
                  {cmp.factorEquivalente != null ? `${fmtNum(cmp.factorEquivalente)}x` : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[12px] text-[#8a8a9c] mt-3">
        <b className="text-[#c4b5fd]">Concentrado</b> es a cuántas veces tenés que armar tu solución madre para que reemplace al comercial
        litro por litro: la usás a la misma dosis de etiqueta y te queda la misma concentración en el tanque.
        {' '}Un guion significa que falta un dato (precio del envase, o el precio de alguna sal), no que sea gratis.
        {sinPrecio > 0 && <> Hay {sinPrecio} ficha{sinPrecio === 1 ? '' : 's'} sin precio de envase cargado.</>}
      </p>
    </div>
  )
}

/**
 * La economía de un clon, al lado de sus botellas: qué sale comprado, qué sale
 * hecho por vos y cuánto rinde el envase del comercial. Es la misma cuenta de
 * la tabla de abajo, pero pegada a la botella, que es donde se necesita para
 * decidir.
 */
function PanelEconomiaClon({ ficha, diyPorLitro }: { ficha?: FichaComercial; diyPorLitro: number | null }) {
  const cmp = ficha ? compararComercial(ficha) : null
  const comercial = cmp?.comercialPorLitro ?? null
  const ahorro = comercial != null && diyPorLitro != null && comercial > 0
    ? 1 - diyPorLitro / comercial : null

  // Sin ficha enlazada no hay nada que comparar: se muestra sólo el costo propio.
  const filas: { l: string; v: string; c: string }[] = []
  if (comercial != null) filas.push({ l: 'Comprado', v: `${fmtPesosFinos(comercial)}/L`, c: '#ff8a7a' })
  if (diyPorLitro != null) filas.push({ l: 'Hecho por vos', v: `${fmtPesosFinos(diyPorLitro)}/L`, c: '#bef264' })
  if (cmp?.rindeL != null) filas.push({ l: 'El envase rinde', v: `${fmtNum(cmp.rindeL)} L`, c: '#a6a6b5' })
  if (cmp?.factorEquivalente != null) filas.push({ l: 'Concentrado', v: `${fmtNum(cmp.factorEquivalente)}x`, c: '#c4b5fd' })
  if (filas.length === 0) return null

  return (
    <div className="w-full sm:w-[230px] rounded-2xl bg-white/[0.04] border border-white/[0.07] p-3">
      {ahorro != null && (
        <div className="text-center pb-2.5 mb-2.5 border-b border-white/[0.07]">
          <div className="tabular-nums font-bold text-[22px] leading-none"
            style={{ color: ahorro > 0 ? '#bef264' : '#ff8a7a' }}>
            {ahorro > 0 ? '' : '+'}{(Math.abs(ahorro) * 100).toLocaleString('es-AR', {
              minimumFractionDigits: Math.abs(ahorro) > 0.99 ? 1 : 0,
              maximumFractionDigits: Math.abs(ahorro) > 0.99 ? 1 : 0,
            })}%
          </div>
          <div className="text-[12px] text-[#8a8a9c] mt-1">
            {ahorro > 0 ? 'más barato' : 'más caro'} que comprarlo
          </div>
        </div>
      )}
      <dl className="space-y-1.5">
        {filas.map(f => (
          <div key={f.l} className="flex items-baseline justify-between gap-2">
            <dt className="text-[12px] text-[#8a8a9c]">{f.l}</dt>
            <dd className="text-[13px] tabular-nums" style={{ color: f.c }}>{f.v}</dd>
          </div>
        ))}
      </dl>
      {ficha?.precio_envase != null && ficha.envase_cant && (
        <p className="text-[12px] text-[#8a8a9c] mt-2 pt-2 border-t border-white/[0.07] leading-snug">
          {ficha.marca} {ficha.producto} · {fmtNum(ficha.envase_cant)} {ficha.envase_unidad} · {fmtPesos(ficha.precio_envase)}
        </p>
      )}
      {!ficha && (
        <p className="text-[12px] text-[#8a8a9c] mt-2 pt-2 border-t border-white/[0.07] leading-snug">
          Sin ficha comercial enlazada: no hay contra qué comparar.
        </p>
      )}
    </div>
  )
}

// ===================== MICROS: 2 FORMAS (sueltos vs micromix + refuerzo Fe) =====================
const MICRO_LABELS: [ElementKey, string][] = [['Fe', 'Hierro'], ['Mn', 'Manganeso'], ['Zn', 'Zinc'], ['B', 'Boro'], ['Cu', 'Cobre'], ['Mo', 'Molibdeno']]
function fmtG(n: number, litros: number, resolucion: number): string {
  const g0 = resolucion > 0 ? redondearBalanza(n, resolucion) : n
  const g = g0 * litros
  return g >= 0.01 ? g.toFixed(2) : g >= 0.001 ? g.toFixed(4) : g.toFixed(6)
}
function ColMicros({ titulo, sub, dosis, litros, resolucion, acento, elegida, onElegir, conProveedor }: { titulo: string; sub: string; dosis: ResultadoSal[]; litros: number; resolucion: number; acento: string; elegida?: boolean; onElegir?: () => void; conProveedor?: Set<string> }) {
  const faltan = conProveedor ? dosis.filter(d => !conProveedor.has(d.sal.id)).length : 0
  return (
    <div className={`flex-1 min-w-0 rounded-xl bg-[#111118] border p-3 ${elegida ? 'border-[#facc15]/60' : 'border-white/[0.07]'}`}>
      <div className="flex items-center gap-2 mb-0.5">
        <p className="text-[13px] font-semibold flex-1" style={{ color: acento }}>{titulo}</p>
        {onElegir && (
          <button onClick={onElegir} title="Usar esta forma en la receta"
            className={`flex items-center gap-1 text-[12px] px-2 py-1.5 sm:py-0.5 min-h-[44px] sm:min-h-0 rounded border ${elegida ? 'bg-[#facc15]/15 border-[#facc15]/50 text-[#facc15]' : 'border-white/[0.09] text-[#8f8f9f] hover:text-[#facc15] hover:border-[#facc15]/40'}`}>
            <Star className="w-3 h-3" fill={elegida ? '#facc15' : 'none'} strokeWidth={1.8} /> {elegida ? 'Elegida' : 'Usar esta'}
          </button>
        )}
      </div>
      <div className="flex items-baseline gap-2 mb-2">
        <p className="text-[12px] text-[#8a8a9c] flex-1 min-w-0">{sub}</p>
        {conProveedor && (
          <span className={`text-[12px] flex-shrink-0 ${faltan > 0 ? 'text-[#facc15]' : 'text-[#a3e635]/70'}`}>
            {faltan > 0 ? `te falta${faltan === 1 ? '' : 'n'} ${faltan}` : 'las tenés todas'}
          </span>
        )}
      </div>
      {dosis.length === 0 ? (
        <p className="text-[13px] text-[#8a8a9c] py-2">Sin micros en este perfil.</p>
      ) : (
        <div className="space-y-1">
          {dosis.map(d => {
            const falta = conProveedor ? !conProveedor.has(d.sal.id) : false
            return (
            <div key={d.sal.id} className="flex items-center gap-2 bg-white/[0.04] border border-white/[0.07] rounded-xl px-2.5 py-1.5">
              {conProveedor && <Disp tiene={!falta} />}
              <span className="text-[13px] text-[#d4d4dd] flex-1 min-w-0 truncate">{d.sal.nombre}</span>
              {falta && <span className="flex-shrink-0 text-[12px] text-[#facc15] bg-[#facc15]/10 border border-[#facc15]/25 rounded-full px-2 py-0.5">falta</span>}
              <span className="text-[13px] tabular-nums font-bold text-[#ececf1]">{fmtG(d.gramosPorL, litros, resolucion)} <span className="text-[#8a8a9c] font-normal">{litros === 1 ? 'g/L' : 'g'}</span></span>
            </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
// ids de micros para intercambiar la forma en la receta (activas)
const MICROS_SUELTOS_IDS = ['fehbed', 'mnso4', 'znso4', 'cuso4', 'boric', 'namolib']
const MICROS_MIX_IDS = ['fetrilon_combi2', 'fehbed', 'mnso4', 'znso4', 'boric', 'namolib']
const MICROS_LIMPIAR = ['feeddha', 'feedta', 'mnedta', 'znedta', 'cuedta', 'boric', 'namolib', 'fetrilon_combi2', 'afital_micromix', 'mnso4', 'znso4', 'cuso4', 'feso4']
function PanelMicros2({ perfil, salesTodas, litros, resolucion, activas, setActivas, conProveedor, plano }: { perfil: Perfil; salesTodas: Sal[]; litros: number; resolucion: number; activas: Set<string>; setActivas: SetSet; conProveedor?: Set<string>; plano?: boolean }) {
  const cmp = useMemo(() => compararMicros(perfil, salesTodas), [perfil, salesTodas])
  const micros = MICRO_LABELS.filter(([k]) => (cmp.microPerfil[k] ?? 0) > 0)
  if (micros.length === 0) return null
  const modo: 'mix' | 'sueltos' = activas.has('fetrilon_combi2') || activas.has('afital_micromix') ? 'mix' : 'sueltos'
  const aplicar = (ids: string[]) => setActivas(prev => {
    const n = new Set(prev)
    MICROS_LIMPIAR.forEach(id => n.delete(id))
    ids.forEach(id => { if (salesTodas.some(s => s.id === id)) n.add(id) })
    return n
  })
  const estado = (obj: number, log: number) => {
    const r = log / obj
    if (r < 0.85) return { c: '#f87171', t: 'falta' }
    if (r > 1.2) return { c: '#facc15', t: 'sobra' }
    return { c: '#a3e635', t: 'ok' }
  }
  return (
    <div className={plano ? 'pt-2' : card}>
      {!plano && (
        <div className="flex items-center gap-2 mb-1 flex-wrap">
          <FlaskRound className="w-4 h-4 text-[#a3e635] flex-shrink-0" strokeWidth={1.8} />
          <h3 className="font-display font-semibold text-[16px] text-[#ececf1]">Micros: elegí cómo armarlos</h3>
          <Info><b className="text-[#d9f99d]">Esto no es otra receta.</b> Es el mismo objetivo de micros por dos caminos, y el que esté marcado <b>Elegida</b> es el que ya está aplicado arriba en la Receta.<br />Sales sueltas = cada micro por separado. Micromix = Fetrilon Combi 2 + refuerzos para completar lo que su ratio fijo deja corto.<br /><span className="text-[#a3e635]">Tocá "Usar esta" para cambiar cuál usa la receta.</span></Info>
        </div>
      )}
      {/* Sin esta línea el panel se lee como una tercera receta suelta. */}
      <p className="text-[13px] text-[#8a8a9c] mb-3 leading-relaxed">
        Son dos formas de poner los mismos micronutrientes. La marcada <span className="text-[#facc15]">Elegida</span> es
        la que ya está en «Qué pesar»: no se suma, la reemplaza.
      </p>
      <div className="flex flex-col sm:flex-row gap-2 mb-3">
        <ColMicros titulo="A · Sales sueltas" sub="cada micro por separado — clon exacto" dosis={cmp.sueltos} litros={litros} resolucion={resolucion} acento="#a3e635"
          elegida={modo === 'sueltos'} onElegir={() => aplicar(MICROS_SUELTOS_IDS)} conProveedor={conProveedor} />
        <ColMicros titulo="B · Micromix + refuerzos" sub="Fetrilon Combi 2 + Fe-HBED / Mn / B / Mo (completa lo que falta)" dosis={cmp.micromix} litros={litros} resolucion={resolucion} acento="#7dd3fc"
          elegida={modo === 'mix'} onElegir={() => aplicar(MICROS_MIX_IDS)} conProveedor={conProveedor} />
      </div>
      {/* Tabla ppm objetivo vs logrado en cada variante */}
      <div className="overflow-x-auto">
        <table className="w-full text-[13px] border-collapse">
          <thead>
            <tr className="text-[#8a8a9c] text-[12px]">
              <th className="text-left font-medium py-1">Micro</th>
              <th className="text-right font-medium py-1">Objetivo</th>
              <th className="text-right font-medium py-1 text-[#a3e635]">A · sueltos</th>
              <th className="text-right font-medium py-1 text-[#7dd3fc]">B · micromix</th>
            </tr>
          </thead>
          <tbody>
            {micros.map(([k, nombre]) => {
              const obj = cmp.microPerfil[k] ?? 0
              const a = cmp.ppmSueltos[k] ?? 0
              const b = cmp.ppmMicromix[k] ?? 0
              const eb = estado(obj, b)
              return (
                <tr key={k} className="border-t border-white/[0.07]">
                  <td className="py-1 text-[#d4d4dd]">{nombre} <span className="text-[#8a8a9c]">({k})</span></td>
                  <td className="py-1 text-right tabular-nums text-[#a6a6b5]">{obj.toFixed(2)}</td>
                  <td className="py-1 text-right tabular-nums text-[#d9f99d]">{a.toFixed(2)}</td>
                  <td className="py-1 text-right tabular-nums" style={{ color: eb.c }}>{b.toFixed(2)} <span className="text-[12px]">{eb.t}</span></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[13px] text-[#8a8a9c] mt-2 leading-relaxed">El micromix trae los micros en una proporción fija, así que se completa con sales sueltas lo que le queda corto (casi siempre boro y molibdeno). Si un micro dice <span className="text-[#f87171]">falta</span> o <span className="text-[#facc15]">sobra</span>, es por esa proporción fija (el cobre suele sobrar).</p>
    </div>
  )
}

// Mini-calculadora de dilución de HOCl (clon de Cleanse). Stock 2.5 g/5 L (0.5 g/L), dosis 1 mL/L.
function HoclDilucionCalc() {
  const [litrosStock, setLitrosStock] = useState(5)
  const [dosisMlL, setDosisMlL] = useState(1)
  const polvo = +(litrosStock * 0.5).toFixed(1)              // 0.5 g/L de polvo generador
  const rindeL = Math.round(litrosStock * 1000 / dosisMlL)   // 1 L de stock = 1000 mL → /dosis = L de riego
  const num = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 1 })
  return (
    <div className="mt-3 rounded-2xl bg-[#111118] border border-[#2f5a72]/60 p-3">
      <p className="text-[14px] text-[#7dd3fc] font-semibold mb-1">Calculadora de dilución HOCl (clon de Cleanse)</p>
      <p className="text-[13px] text-[#8a8a9c] mb-3">Con el generador de HOCl en polvo (ej. Binal BioMax) armás el stock y lo dosificás en el riego. Misma dosis que el Cleanse.</p>
      <div className="flex flex-wrap items-end gap-4 mb-3">
        <label className="text-[13px] text-[#a6a6b5]">Stock a preparar
          <div className="flex items-center gap-1 mt-1">
            <NumField value={litrosStock} onChange={setLitrosStock} min={0.5} className={`${inp} w-24`} />
            <span className="text-[#8a8a9c]">L</span>
          </div>
        </label>
        <label className="text-[13px] text-[#a6a6b5]">Dosis en el riego
          <div className="flex items-center gap-1 mt-1">
            <NumField value={dosisMlL} onChange={setDosisMlL} min={0.1} className={`${inp} w-24`} />
            <span className="text-[#8a8a9c]">mL/L</span>
          </div>
        </label>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-white/[0.04] border border-white/[0.07] px-2 py-2">
          <p className="text-[12px] text-[#8a8a9c]">1 · Pesá polvo HOCl</p>
          <p className="text-[16px] tabular-nums font-bold text-[#bef264]">{num(polvo)} g</p>
        </div>
        <div className="rounded-xl bg-white/[0.04] border border-white/[0.07] px-2 py-2">
          <p className="text-[12px] text-[#8a8a9c]">2 · Disolvé hasta</p>
          <p className="text-[16px] tabular-nums font-bold text-[#7dd3fc]">{num(litrosStock)} L</p>
        </div>
        <div className="rounded-xl bg-white/[0.04] border border-white/[0.07] px-2 py-2">
          <p className="text-[12px] text-[#8a8a9c]">3 · Rinde riego</p>
          <p className="text-[16px] tabular-nums font-bold text-[#a78bfa]">{num(rindeL)} L</p>
        </div>
      </div>
      <p className="text-[12px] text-[#8a8a9c] mt-2">Base: 0,5 g/L de polvo en el stock (= 2,5 g en 5 L) y {num(dosisMlL)} mL de stock por litro de riego. Guardá el stock al reparo de la luz.</p>
    </div>
  )
}

// Fila de ingrediente para el gel de enraizado (a nivel módulo: no recrear en cada render)
function FilaIngrediente({ nombre, cant, unidad, pct, nota }: { nombre: string; cant: string; unidad: string; pct?: string; nota?: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3 py-2.5 border-b border-white/[0.06]">
      <div className="flex-1 min-w-0">
        <p className="text-[14px] text-[#ececf1]">{nombre}</p>
        {nota && <p className="text-[12px] text-[#8a8a9c]">{nota}</p>}
      </div>
      {pct && <span className="text-[12px] text-[#8a8a9c] tabular-nums">{pct}</span>}
      <span className="text-[15px] tabular-nums font-bold text-[#d9f99d] text-right">{cant} {unidad}</span>
    </div>
  )
}

// ===================== GEL DE ENRAIZADO (clon de Radics / Clonex) =====================
// Fórmula fiel al MSDS de Clonex/Radics: HEC 1.2% + IBA 0.31% + agua destilada, pH ~6, base alcohólica.
// Todo escala linealmente con el lote. Pasos y tips tomados de foros (Rollitup) + MSDS Clonex.
function EnraizadoTab() {
  const [lote, setLote] = useState(250)   // gramos de gel a preparar
  const [conNaa, setConNaa] = useState(false)  // sumar NAA (NO es fiel a Radics; refuerza rooteo)

  const g = lote
  const iba = +(g * 0.0031).toFixed(3)          // 0.31 %
  const hec = +(g * 0.012).toFixed(2)           // 1.2 %
  const alcohol = Math.max(5, Math.round(g * 0.05)) // ~5% del volumen para disolver el IBA
  const agua = +(g - hec - iba).toFixed(1)      // resto (aprox, el alcohol se evapora/integra)
  const naa = +(g * 0.0015).toFixed(3)          // 0.15 % opcional
  const benzoato = +(g * 0.002).toFixed(2)      // ~0.2 % conservante
  const clonesAprox = Math.round(g / 0.28)      // ~0.28 g gel/clon (7 g → +25 clones)

  const num = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 3 })

  return (
    <div className="space-y-4">
      {/* Intro */}

      {/* Calculadora de lote */}
      <div className={`${card} space-y-3`}>
        <Encabezado icono={Sprout} titulo="Gel para clonar"
          sub="Igual al Radics o al Clonex: decís cuánto gel querés y te da las cantidades." />
        <div className="flex flex-wrap items-end gap-4">
          <label className="text-[13px] text-[#a6a6b5]">Gel a preparar
            <Info><b className="text-[#d9f99d]">Gramos totales de gel</b> que querés hacer. Todo lo demás se calcula solo.<br /><span className="text-[#a3e635]">Ej: 100 g rinde ~350 clones. Empezá con un lote chico para calibrar la textura.</span></Info>
            <div className="flex items-center gap-1 mt-1">
              <NumField value={lote} onChange={setLote} min={10} className={`${inp} w-28 min-h-[44px]`} />
              <span className="text-[#8a8a9c]">g</span>
            </div>
          </label>
          <label className="flex items-center gap-2 text-[13px] text-[#a6a6b5] cursor-pointer select-none">
            <input type="checkbox" checked={conNaa} onChange={e => setConNaa(e.target.checked)} className="accent-[#a3e635] w-4 h-4 flex-shrink-0" />
            Sumarle NAA (más fuerte, ya no es igual al Radics)
            <Info><b className="text-[#d9f99d]">NAA = ácido naftalenacético</b>, otra auxina. Muchos DIY combinan IBA+NAA para reforzar el enraizado de especies difíciles. Radics/Clonex NO lo llevan (son IBA solo). Actívalo solo si querés un gel más agresivo.</Info>
          </label>
          <div className="text-[13px] text-[#8a8a9c] self-end">Rinde ~<b className="text-[#bef264]">{clonesAprox.toLocaleString('es-AR')}</b> clones</div>
        </div>

        <p className="text-[15px] text-[#ececf1] font-semibold pt-1">Cantidades para {num(g)} g de gel</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 sm:gap-x-6">
          <FilaIngrediente nombre="IBA (ácido indol-3-butírico) puro" cant={num(iba)} unidad="g" pct="0,31 %" nota="la hormona — pesá con balanza de 0,001 g" />
          <FilaIngrediente nombre="Hidroxietilcelulosa (HEC / Natrosol 250)" cant={num(hec)} unidad="g" pct="1,2 %" nota="el gelificante" />
          <FilaIngrediente nombre="Alcohol (isopropílico 91° o etílico)" cant={num(alcohol)} unidad="mL" nota="para disolver el IBA primero" />
          <FilaIngrediente nombre="Agua destilada (hervida y entibiada)" cant={num(agua)} unidad="g" pct="~98 %" nota="resto del lote" />
          {conNaa && <FilaIngrediente nombre="NAA (ácido naftalenacético) — opcional" cant={num(naa)} unidad="g" pct="0,15 %" nota="refuerzo, no fiel a Radics" />}
          <FilaIngrediente nombre="Benzoato de sodio (conservante) — opcional" cant={num(benzoato)} unidad="g" pct="~0,2 %" nota="si lo guardás semanas; evita hongos" />
        </div>
        <p className="text-[12px] text-[#8a8a9c] mt-2">Colorante violeta de cristal (1 gota) y trazas de antifúngico son solo estéticos/marketing — opcionales.</p>
      </div>

      {/* Paso a paso */}
      <Plegable icono={BookOpen} titulo="Paso a paso" resumen="9 pasos, del alcohol al frasco" abierto>
        <ol className="space-y-2.5">
          {[
            { t: 'Disolvé el IBA en el alcohol PRIMERO', d: `Poné los ${num(iba)} g de IBA en los ${num(alcohol)} mL de alcohol y revolvé (ideal: agitador magnético) hasta que quede transparente. El IBA no entra en agua sola: sin este paso quedan grumos que no se integran.` },
            { t: 'Herví el agua destilada y dejala entibiar', d: `Los ${num(agua)} g de agua destilada, hervidos y tibios, hacen que el HEC se disperse sin grumos. Un DIYer lo aclara: el agua caliente "rompe" la celulosa mucho más fácil.` },
            { t: 'Agregá el HEC de a poco, en lluvia', d: `Sumá los ${num(hec)} g de hidroxietilcelulosa despacio, revolviendo constante. Empieza a espesar mientras se hidrata.` },
            { t: 'No te pases de HEC', d: 'Andá agregando y parando hasta textura de gel de pelo, NO de mermelada dura. Advertencia textual de foro: si te pasás, queda un "jelly que hace ruido cuando lo tocás" (sobre-gelificado, inutilizable). Mejor quedarse corto y espesar de a poco.' },
            { t: 'Integrá la solución de IBA+alcohol al gel', d: 'Volcá el IBA disuelto sobre el gel y homogeneizá bien hasta que quede parejo.' },
            { t: 'Ajustá el pH a ~6,0', d: 'Medí con tiritas o pHmetro y corregí con unas gotas de NaOH (o KOH) si quedó ácido. El "pH flux" es de lo que más arruina resultados según los que lo probaron: estabilizalo antes de usar.' },
            { t: 'Conservante y color (opcional)', d: `Si lo vas a guardar: ${num(benzoato)} g de benzoato de sodio como conservante. Una gota de violeta de cristal si querés el look Clonex.` },
            { t: 'Envasá y guardá bien', d: 'Frasco opaco, tapado, refrigerado (2–9 °C) y al reparo de la luz. El IBA se degrada con luz. Rotulá con fecha.' },
            { t: 'Usalo', d: 'Untá 2–3 cm de la base del esqueje en el gel e insertá directo en el sustrato/taco. Un solo uso: no metas esquejes en el frasco madre (contaminás el lote), sacá una porción aparte.' },
          ].map((p, i) => (
            <li key={i} className="flex gap-3">
              <span className="flex-shrink-0 w-6 h-6 rounded-full bg-[#1a2410] border border-[#3d5720] text-[#a3e635] text-[13px] font-bold flex items-center justify-center tabular-nums">{i + 1}</span>
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-medium text-[#ececf1]">{p.t}</p>
                <p className="text-[13px] text-[#a6a6b5] leading-relaxed">{p.d}</p>
              </div>
            </li>
          ))}
        </ol>
      </Plegable>

      {/* Tips y errores */}
      <Plegable icono={Lightbulb} titulo="Errores a evitar" resumen="Lo que aprendieron los que ya lo hicieron">
        <ul className="space-y-2 text-[13px] text-[#a6a6b5]">
          {[
            ['Conseguí IBA-K (sal potásica) si podés', 'Es soluble en agua directa: te saltea el alcohol entero y el olor. Misma potencia que el IBA puro. Ideal para gel casero.'],
            ['No uses agua de ósmosis (RO) fría directa', 'Reportaron que el IBA se les precipitó ("cayó de la solución"). Por eso: disolver en alcohol + agua destilada hervida.'],
            ['Radics/Clonex NO llevan NAA', 'Son IBA solo. Si querés clonar FIEL, dejá el NAA apagado. El NAA es para reforzar especies difíciles de rootear.'],
            ['El IAA no sirve en gel', 'Se degrada rápido en líquido. Por eso los comerciales usan IBA (estable), no IAA. No lo agregues.'],
            ['Empezá con lote chico', 'Hacé 50–100 g la primera vez para calibrar cuánto HEC necesitás antes de tirar un lote grande.'],
            ['El frasco de 25 g de IBA es casi infinito', `A 0,31 %, 25 g de IBA hacen ~8 kg de gel = decenas de miles de clones. La hormona no es el gasto: es el gelificante y el laburo.`],
          ].map(([t, d], i) => (
            <li key={i} className="flex gap-2">
              <span className="text-[#facc15] flex-shrink-0">•</span>
              <span><b className="text-[#d9f99d]">{t}:</b> {d}</span>
            </li>
          ))}
        </ul>
        <p className="text-[12px] text-[#8a8a9c] mt-3">Fuentes: MSDS Clonex (HEC 1,2 % / IBA 0,3 %), foros Rollitup y THCFarmer, literatura de propagación (rango óptimo 1.000–3.000 ppm IBA).</p>
      </Plegable>
      <Plegable icono={HelpCircle} titulo="Qué es y de dónde sale la fórmula" resumen="La explicación completa">
        <p className="text-[13px] text-[#a6a6b5]">
          Clonar <b className="text-[#d9f99d]">Ryanodine Radics</b> (o Clonex) = hacer un gel de <b>ácido indol-3-butírico (IBA) al 0,31 %</b> en
          hidroxietilcelulosa (HEC) al 1,2 %. El IBA lo tenés como materia prima en <b>Sustancias/Proveedores</b>.
          El 0,31 % (3.100 ppm) es la dosis óptima confirmada para esquejes de cannabis (rango 1.000–3.000 ppm).
        </p>
      </Plegable>
    </div>
  )
}

// ===================== HIPOCLOROSO DIY (clon de Athena Cleanse) =====================
// HOCl a base de polvo (Binal BioMax). Factor del fabricante: 0,7 g/L = 100 ppm cloro activo
// (→ 142,86 ppm por g/L). Athena Cleanse = 0,028 % HOCl = 280 ppm (SDS). Dosis tipo Cleanse: 1 mL/L.
function HipoclorosoTab() {
  const PPM_CLEANSE = 280        // Athena Cleanse SDS: 0,028 % HOCl
  const PPM_POR_GL = 142.86      // Binal: 0,7 g/L = 100 ppm cloro activo
  const [litros, setLitros] = useState(5)      // litros de stock a preparar
  const [ppm, setPpm] = useState(PPM_CLEANSE)  // concentración objetivo del stock
  const [dosis, setDosis] = useState(1)        // mL de stock por litro de riego

  const gramos = +(ppm / PPM_POR_GL * litros).toFixed(1)     // g de Binal para el stock
  const gPorL = +(gramos / litros).toFixed(3)
  const litrosRiego = Math.round(litros * 1000 / Math.max(dosis, 0.01))  // rinde (1 mL/L = 1:1000)
  const num = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 3 })
  const base = import.meta.env.BASE_URL

  return (
    <div className="space-y-4">
      {/* Intro */}

      {/* Calculadora */}
      <div className={`${card} space-y-3`}>
        <Encabezado icono={ShieldCheck} titulo="Limpiador del riego"
          sub="Igual al Athena Cleanse: mantiene limpias las raíces, el tanque y los goteros. No es nutriente." />
        <div className="flex flex-wrap items-end gap-4">
          <label className="text-[13px] text-[#a6a6b5]">Stock a preparar
            <div className="flex items-center gap-1 mt-1">
              <NumField value={litros} onChange={setLitros} min={0.5} className={`${inp} w-24 min-h-[44px]`} />
              <span className="text-[#8a8a9c]">L</span>
            </div>
          </label>
          <label className="text-[13px] text-[#a6a6b5]">Concentración objetivo
            <Info>280 ppm = igual que el Athena Cleanse (0,028 %). Si querés igualar el poder oxidante exacto (Cl₂-equivalente) usá ~378 ppm.</Info>
            <div className="flex items-center gap-1 mt-1">
              <NumField value={ppm} onChange={setPpm} min={10} className={`${inp} w-24 min-h-[44px]`} />
              <span className="text-[#8a8a9c]">ppm</span>
            </div>
          </label>
          <label className="text-[13px] text-[#a6a6b5]">Dosis de riego
            <div className="flex items-center gap-1 mt-1">
              <NumField value={dosis} onChange={setDosis} min={0.1} className={`${inp} w-24 min-h-[44px]`} />
              <span className="text-[#8a8a9c]">mL/L</span>
            </div>
          </label>
          <div className="flex gap-1.5 self-end">
            <button onClick={() => setPpm(PPM_CLEANSE)} className={`px-3 min-h-[44px] rounded-xl text-[13px] border ${ppm === PPM_CLEANSE ? 'bg-[#7dd3fc]/15 border-[#7dd3fc]/40 text-[#7dd3fc]' : 'border-white/[0.07] text-[#8f8f9f]'}`}>Igual al Cleanse</button>
            <button onClick={() => setPpm(378)} className={`px-3 min-h-[44px] rounded-xl text-[13px] border ${ppm === 378 ? 'bg-[#7dd3fc]/15 border-[#7dd3fc]/40 text-[#7dd3fc]' : 'border-white/[0.07] text-[#8f8f9f]'}`}>Más fuerte</button>
          </div>
        </div>

        <div className="rounded-2xl bg-[#111118] border border-[#7dd3fc]/20 p-3 mb-2">
          <p className="text-[13px] text-[#a6a6b5]">Poné en {num(litros)} L de agua:</p>
          <p className="text-[22px] tabular-nums font-bold text-[#7dd3fc] mt-0.5">{num(gramos)} g <span className="text-[14px] text-[#8a8a9c]">de Binal BioMax</span></p>
          <p className="text-[13px] text-[#8a8a9c] mt-0.5">= {num(gPorL)} g/L → ~{num(ppm)} ppm de HOCl</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 sm:gap-x-6">
          <FilaIngrediente nombre="Dosis en el riego" cant={num(dosis)} unidad="mL/L" nota="mL de stock por litro de agua de riego (igual que el Cleanse)" />
          <FilaIngrediente nombre="Rinde (agua de riego tratada)" cant={num(litrosRiego)} unidad="L" nota={`con ${num(litros)} L de stock a ${num(dosis)} mL/L`} />
        </div>
      </div>

      {/* Paso a paso */}
      <Plegable icono={BookOpen} titulo="Cómo prepararlo" resumen="5 pasos" abierto>
        <ol className="space-y-2.5">
          {[
            { t: 'Protección primero', d: 'Al abrir el balde y pesar el polvo: máscara para polvo + antiparras. El polvo seco irrita; disuelto en agua es suave (pH ~ piel).' },
            { t: `Pesá ${num(gramos)} g de Binal BioMax`, d: `Para tu stock de ${num(litros)} L. Con balanza de 0,1 g alcanza.` },
            { t: 'Disolvé en el agua con agitación', d: `Agregá los ${num(gramos)} g a los ${num(litros)} L de agua (potable o destilada) y revolvé hasta disolver. El fuerte olor a cloro se va al diluir.` },
            { t: 'Guardá el stock', d: 'En bidón tapado, al reparo de la luz solar. La solución madre es estable +4 meses (mucho más que el HOCl líquido comercial).' },
            { t: `Dosificá ${num(dosis)} mL por litro de riego`, d: `Igual que el Cleanse. En el reservorio, mantené el HOCl residual para agua limpia y goteros sin biofilm.` },
          ].map((p, i) => (
            <li key={i} className="flex gap-3">
              <span className="flex-shrink-0 w-6 h-6 rounded-full bg-[#0e2029] border border-[#22485a] text-[#7dd3fc] text-[13px] font-bold flex items-center justify-center tabular-nums">{i + 1}</span>
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-medium text-[#ececf1]">{p.t}</p>
                <p className="text-[13px] text-[#a6a6b5] leading-relaxed">{p.d}</p>
              </div>
            </li>
          ))}
        </ol>
      </Plegable>

      {/* Fichas PDF + datos */}
      <Plegable icono={FileText} titulo="Fichas y datos" resumen="Fichas en PDF, costo y cuidados">
        <div className="space-y-1.5 mb-3">
          <a href={`${base}docs/binal-biomax-ficha-tecnica.pdf`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-[13px] text-[#7dd3fc] hover:underline">
            <FileText className="w-3.5 h-3.5" /> Binal BioMax — ficha técnica (Axel Química)
          </a>
          <a href={`${base}docs/athena-cleanse-sds.pdf`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-[13px] text-[#7dd3fc] hover:underline">
            <FileText className="w-3.5 h-3.5" /> Athena Cleanse — SDS (0,028 % HOCl)
          </a>
        </div>
        <ul className="space-y-1.5 text-[13px] text-[#a6a6b5]">
          {[
            ['Costo irrisorio', 'A $13.200/kg, tratar 1.000 L de riego sale ~$0,03. Un bidón de 6 kg ≈ 3 millones de L. El gasto real es cero.'],
            ['No mezclar con nutrientes concentrados', 'El HOCl es oxidante: va en el agua de riego final, no en el bidón de fertilizante concentrado. Puede degradar quelatos si se junta.'],
            ['Con bioestimulantes: días alternos', 'Si sanitizás con HOCl, aplicá bioestimulantes/microbiología otro día (el HOCl mata microorganismos, incluidos los buenos).'],
            ['Proveedor', 'Axel Química (Avellaneda). WApp (011) 3554-7885. Retiro en planta. No publica precio online.'],
          ].map(([t, d], i) => (
            <li key={i} className="flex gap-2">
              <span className="text-[#7dd3fc] flex-shrink-0">•</span>
              <span><b className="text-[#d9f99d]">{t}:</b> {d}</span>
            </li>
          ))}
        </ul>
      </Plegable>
      <Plegable icono={HelpCircle} titulo="Qué es y con qué se hace" resumen="La explicación completa">
        <p className="text-[13px] text-[#a6a6b5]">
          Limpia raíces y sistema de riego, previene biofilm/algas y evita que se tapen los goteros. <b className="text-[#7dd3fc]">NO es nutriente</b> (el solver lo ignora).
          Materia prima: <b className="text-[#d9f99d]">Binal BioMax</b> de Axel Química (SKU 1022, bidón 6 kg $79.200 + IVA).
        </p>
      </Plegable>
    </div>
  )
}

// ===================== ELICITOR FOLIAR DIY (bioestimulante de defensa tipo Phitonat) =====================
// Dosis validadas en cannabis/hemp (estudios) + base de foros. Todo escala con los litros de spray.
function ElicitorTab() {
  const [litros, setLitros] = useState(1)
  const L = litros
  const quitosano = +(L * 100).toFixed(0)        // 100 mg/L (0.01%) — óptimo hemp
  const salicilico = +(L * 30).toFixed(0)        // 30 mg/L (~200 µM) — seguro y efectivo en cannabis
  const aspirinas = +(L * 30 / 450).toFixed(2)   // ~450 mg salicílico útil por aspirina de 500 mg
  const kelp = +(L * 4).toFixed(1)               // 4 mL/L
  const fulvico = +(L * 5).toFixed(1)            // 5 mL/L
  const vitB = Math.round(L * 4)                 // 4 gotas/L
  const silicato = +(L * 2).toFixed(1)           // 2 mL/L
  const citrico = +(L * 0.5).toFixed(1)          // para disolver el quitosano
  const num = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 2 })
  return (
    <div className="space-y-4">
      {/* Intro */}

      {/* Calculadora de lote */}
      <div className={`${card} space-y-3`}>
        <Encabezado icono={Sparkles} titulo="Spray de defensas"
          sub="Tipo Phitonat: ayuda a la planta a defenderse de plagas y hongos. Se rocía, no va en el riego." />
        <div className="flex flex-wrap items-end gap-4">
          <label className="text-[13px] text-[#a6a6b5]">Spray a preparar
            <Info><b className="text-[#d9f99d]">Litros de spray foliar</b>. Las cantidades escalan solas.<br /><span className="text-[#a3e635]">Ej: 1 L rinde para varias plantas rociando hasta que gotee.</span></Info>
            <div className="flex items-center gap-1 mt-1">
              <NumField value={litros} onChange={setLitros} min={0.25} className={`${inp} w-28 min-h-[44px]`} />
              <span className="text-[#8a8a9c]">L</span>
            </div>
          </label>
        </div>
        <p className="text-[15px] text-[#ececf1] font-semibold pt-1">Cantidades para {num(L)} L de spray</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 sm:gap-x-6">
          <FilaIngrediente nombre="Quitosano (chitosan)" cant={num(quitosano)} unidad="mg" pct="0,01%" nota="elicitor SAR — disolver en medio ácido" />
          <FilaIngrediente nombre="Ácido salicílico (aspirina)" cant={`${num(salicilico)} mg ≈ ${num(aspirinas)}`} unidad="aspirina/s 500mg" pct="~200µM" nota="elicitor — NO te pases, quema" />
          <FilaIngrediente nombre="Extracto de algas (kelp)" cant={num(kelp)} unidad="mL" nota="hormonas naturales" />
          <FilaIngrediente nombre="Ácido fúlvico" cant={num(fulvico)} unidad="mL" nota="mejora la absorción foliar" />
          <FilaIngrediente nombre="Complejo vitamina B" cant={num(vitB)} unidad="gotas" nota="anti-estrés" />
          <FilaIngrediente nombre="Silicato (Si)" cant={num(silicato)} unidad="mL" nota="pared celular + defensa" />
          <FilaIngrediente nombre="Ácido cítrico (para el quitosano)" cant={num(citrico)} unidad="g" nota="baja el pH para disolver el chitosan" />
        </div>
      </div>

      {/* Paso a paso */}
      <Plegable icono={BookOpen} titulo="Paso a paso" resumen="6 pasos, cada 7 días" abierto>
        <ol className="space-y-2.5">
          {[
            { t: 'Disolvé el quitosano en medio ácido', d: `Poné los ${num(citrico)} g de ácido cítrico en un poco de agua tibia, agregá los ${num(quitosano)} mg de quitosano y revolvé hasta que se disuelva (el chitosan no entra en agua neutra).` },
            { t: 'Disolvé la aspirina', d: `Triturá ${num(aspirinas)} aspirina(s) de 500 mg (sin recubrir) = ~${num(salicilico)} mg de ácido salicílico y disolvela en un poco de agua caliente.` },
            { t: 'Sumá algas, fúlvico y vitamina B', d: `Agregá ${num(kelp)} mL de kelp, ${num(fulvico)} mL de fúlvico, ${num(vitB)} gotas de complejo B y ${num(silicato)} mL de silicato.` },
            { t: 'Completá el volumen y ajustá pH', d: `Llevá a ${num(L)} L con agua (idealmente sin cloro) y ajustá el pH a ~6.` },
            { t: 'Aplicá foliar', d: 'Rociá hasta que gotee, ambas caras de la hoja, en la PRIMERA hora después de que prenden las luces (estomas abiertos). Repetí cada 7 días.' },
            { t: 'Cuándo parar', d: 'Cortá 2–3 semanas antes de cosecha (no mojar cogollos densos). En flora tardía, evitá.' },
          ].map((p, i) => (
            <li key={i} className="flex gap-3">
              <span className="flex-shrink-0 w-6 h-6 rounded-full bg-[#1a2410] border border-[#3d5720] text-[#a3e635] text-[13px] font-bold flex items-center justify-center tabular-nums">{i + 1}</span>
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-medium text-[#ececf1]">{p.t}</p>
                <p className="text-[13px] text-[#a6a6b5] leading-relaxed">{p.d}</p>
              </div>
            </li>
          ))}
        </ol>
      </Plegable>

      {/* Tips */}
      <Plegable icono={Lightbulb} titulo="Consejos" resumen="Dosis, qué no hacer y por qué funciona">
        <ul className="space-y-2 text-[13px] text-[#a6a6b5]">
          {[
            ['Quitosano es el ingrediente estrella', 'Es el elicitor SAR más potente y además mejora resina en flora. Dosis validada en hemp: 50–250 mg/L. Sin él, el elicitor pierde la mitad del efecto.'],
            ['Con el salicílico, MENOS es más', 'La ciencia en cannabis usa ~30 mg/L (200 µM). Los foros tiran 86 mg/L pero ahí empieza a quemar. Quedate en la dosis baja.'],
            ['Quitosano + salicílico juntos = sinergia', 'Un estudio 2025 mostró que combinados dieron el máximo crecimiento de tallos y hojas — justo lo que promete el Phitonat.'],
            ['No es nutrición', 'Es un spray de defensa/estímulo. No reemplaza tu fórmula de nutrientes ni va en el tanque de riego.'],
            ['Probá en pocas hojas primero', 'Antes de rociar toda la planta, probá en 1–2 hojas y esperá 24 h por si el salicílico quema.'],
          ].map(([t, d], i) => (
            <li key={i} className="flex gap-2">
              <span className="text-[#facc15] flex-shrink-0">•</span>
              <span><b className="text-[#d9f99d]">{t}:</b> {d}</span>
            </li>
          ))}
        </ul>
        <p className="text-[12px] text-[#8a8a9c] mt-3">Dosis de estudios en Cannabis sativa/hemp (quitosano 50–250 mg/L, salicílico ~200 µM) + recetas de foros (kelp/fúlvico/vit B). Insumos cargados en Sustancias.</p>
      </Plegable>
      <Plegable icono={HelpCircle} titulo="Qué es y cómo funciona" resumen="La explicación completa">
        <p className="text-[13px] text-[#a6a6b5]">
          Replica el efecto del <b className="text-[#d9f99d]">Phitonat Powerful Elicitor</b> (fórmula propietaria) combinando insumos con dosis
          validadas científicamente en cannabis: <b>quitosano</b> + <b>ácido salicílico</b> (elicitores SAR) + <b>algas</b> (hormonas) + <b>vitamina B</b> (anti-estrés).
          Foliar, cada 7 días, primera hora de luz. Cortar 2–3 semanas antes de cosecha.
        </p>
      </Plegable>
    </div>
  )
}

// ===================== BIOESTIMULANTES DIY (materias primas en polvo → stock → dosis) =====================
const BIOESTIM_INSUMOS: { nombre: string; que: string; donde: string; stock: string; dosis: string; nota: string }[] = [
  {
    nombre: 'Aminoácidos (L-aminoácidos)', que: 'Mejora fotosíntesis, recuperación de estrés y absorción. Quela micros. (Reemplaza la "proteína de leche" de boosters como Green Sensation.)',
    donde: 'Pura Química (x kg)', stock: 'Disolver directo en agua', dosis: '0,5–1 g/L (foliar o riego)', nota: 'Polvo soluble. Rinde muchísimo.',
  },
  {
    nombre: 'Ácido húmico/fúlvico (leonardita)', que: 'Acondiciona el sustrato, mejora la CIC, quela nutrientes y estimula raíces. Potencia la absorción de todo lo demás.',
    donde: 'Leonardita en polvo (bolsa 25 kg / growshop)', stock: 'Disolver directo (queda oscuro)', dosis: '0,5–1 g/L de riego', nota: 'Polvo. El fúlvico también sirve de vehículo en foliares.',
  },
  {
    nombre: 'Extracto de algas soluble (kelp)', que: 'Hormonas naturales (auxinas, citoquininas, giberelinas) + micros traza + anti-estrés. La parte "hormonal" de los boosters.',
    donde: 'Extracto de algas en polvo (agro / growshop)', stock: 'Disolver directo', dosis: '0,3–0,5 g/L', nota: 'Polvo concentrado (Ascophyllum). Rinde muchísimo vs el líquido.',
  },
  {
    nombre: 'Triacontanol', que: 'Bioestimulante de crecimiento MUY potente (alcohol graso de la alfalfa). Sube fotosíntesis, biomasa y ramas.',
    donde: 'Triacontanol puro en polvo (químicas / import)', stock: 'Impesable → 100 mg en 100 mL de alcohol (=1 mg/mL)', dosis: '0,5–1 mL de stock por litro (0,5–1 mg/L)', nota: '⚠️ Dosis ínfima: SIEMPRE por solución stock. Poco soluble en agua (por eso alcohol).',
  },
  {
    nombre: 'Vitamina C (ácido ascórbico)', que: 'Antioxidante: ayuda contra estrés oxidativo y estabiliza mezclas foliares.',
    donde: 'Pura Química / farmacia', stock: 'Disolver directo', dosis: '0,1–0,25 g/L', nota: 'Polvo. Recién hecho (se oxida).',
  },
  {
    nombre: 'Complejo vitamina B (B1/tiamina)', que: 'Cofactor anti-estrés. Ayuda en trasplante y recuperación.',
    donde: 'Pura Química / farmacia', stock: '1 g en 100 mL de agua', dosis: '1–2 mL de stock por litro', nota: 'Polvo o comprimido molido.',
  },
]
function BioestimulantesTab() {
  return (
    <div className="space-y-3">
      <div className={card}>
        <Encabezado icono={Beaker} titulo="Insumos sueltos"
          sub="Cada materia prima por separado: para qué sirve, cuánto poner y dónde se consigue." />
      </div>
      <ul className="rounded-3xl bg-[#111118] border border-white/[0.07] divide-y divide-white/[0.06] overflow-hidden">
        {BIOESTIM_INSUMOS.map((b, i) => (
          <li key={i} className="px-4 py-3">
            <p className="text-[15px] font-semibold text-[#ececf1]">{b.nombre}</p>
            <p className="text-[13px] text-[#a6a6b5] leading-snug mt-0.5">{b.que}</p>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]">
              <dt className="text-[#8a8a9c]">Cuánto</dt><dd className="text-[#d9f99d] tabular-nums">{b.dosis}</dd>
              <dt className="text-[#8a8a9c]">Cómo</dt><dd className="text-[#d4d4dd]">{b.stock}</dd>
              <dt className="text-[#8a8a9c]">Dónde</dt><dd className="text-[#d4d4dd]">{b.donde}</dd>
            </dl>
            {b.nota && <p className="text-[12px] text-[#8a8a9c] mt-1.5">{b.nota.replace(/^⚠️\s*/, '')}</p>}
          </li>
        ))}
      </ul>
    </div>
  )
}

// ===================== SÚPER BIOESTIMULANTE (fórmula completa, dosis seguras cannabis) =====================
function SuperBioTab() {
  const [litros, setLitros] = useState(1)
  const [modo, setModo] = useState<'veg' | 'flora'>('veg')
  const L = litros
  // Dosis BAJAS (cannabis sensible a aa: inhibición ~0,1 mM). Foliar/riego suave.
  const trip = +(L * 15).toFixed(0)     // mg — auxina (raíces)
  const gli = +(L * 20).toFixed(0)      // mg — quelante/clorofila
  const glu = +(L * 20).toFixed(0)      // mg — N/clorofila
  const pro = +(L * 15).toFixed(0)      // mg — anti-estrés
  const kelp = +(L * 0.4).toFixed(2)    // g — hormonas
  const fulvico = +(L * 0.5).toFixed(2) // g — vehículo/absorción
  const triac = +(L * 0.75).toFixed(2)  // mg — crecimiento potente
  const vitB = +(L * 3).toFixed(0)      // mg — anti-estrés
  const vitC = +(L * 150).toFixed(0)    // mg — antioxidante
  const silic = +(L * 0.3).toFixed(2)   // g — estructura (más en flora)
  const cocoAgua = modo === 'veg' ? +(L * 15).toFixed(0) : 0 // mL agua de coco solo veg (citoquininas)
  const num = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 2 })
  return (
    <div className="space-y-4">

      <div className={`${card} space-y-3`}>
        <Encabezado icono={Sparkles} titulo="Súper bioestimulante"
          sub="Aminoácidos, algas y vitaminas en dosis bajas, seguras para cannabis. Se rocía o va en un riego suave." />
        <div className="flex flex-wrap items-end gap-4">
          <label className="text-[13px] text-[#a6a6b5]">Preparar
            <div className="flex items-center gap-1 mt-1">
              <NumField value={litros} onChange={setLitros} min={0.25} className={`${inp} w-24 min-h-[44px]`} />
              <span className="text-[#8a8a9c]">L</span>
            </div>
          </label>
          <div className="flex gap-1">
            {(['veg', 'flora'] as const).map(m => (
              <button key={m} onClick={() => setModo(m)} className={`px-4 min-h-[44px] rounded-xl text-[14px] font-medium transition-colors ${modo === m ? 'bg-[#a3e635]/15 border border-[#a3e635]/30 text-[#d9f99d]' : 'bg-white/[0.04] border border-white/[0.07] text-[#8f8f9f]'}`}>{m === 'veg' ? 'Vegetativo' : 'Floración'}</button>
            ))}
          </div>
        </div>
        <p className="text-[15px] text-[#ececf1] font-semibold pt-1">Cantidades para {num(L)} L ({modo === 'veg' ? 'vegetativo' : 'floración'})</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 sm:gap-x-6">
          <FilaIngrediente nombre="L-Triptófano" cant={num(trip)} unidad="mg" nota="auxina → raíces/crecimiento" />
          <FilaIngrediente nombre="L-Glicina" cant={num(gli)} unidad="mg" nota="quelante + clorofila" />
          <FilaIngrediente nombre="L-Ácido glutámico" cant={num(glu)} unidad="mg" nota="N + clorofila" />
          <FilaIngrediente nombre="L-Prolina" cant={num(pro)} unidad="mg" nota="anti-estrés" />
          <FilaIngrediente nombre="Extracto de algas (kelp) polvo" cant={num(kelp)} unidad="g" nota="hormonas naturales" />
          <FilaIngrediente nombre="Ácido fúlvico" cant={num(fulvico)} unidad="g" nota="mejora absorción" />
          <FilaIngrediente nombre="Triacontanol" cant={num(triac)} unidad="mg" nota="crecimiento (por stock en alcohol)" />
          <FilaIngrediente nombre="Vitamina B (complejo/B1)" cant={num(vitB)} unidad="mg" nota="anti-estrés" />
          <FilaIngrediente nombre="Vitamina C (ascórbico)" cant={num(vitC)} unidad="mg" nota="antioxidante" />
          <FilaIngrediente nombre="Silicato (Si)" cant={num(silic)} unidad="g" nota="pared celular" />
          {cocoAgua > 0 && <FilaIngrediente nombre="Agua de coco (opcional)" cant={num(cocoAgua)} unidad="mL" nota="citoquininas (solo veg)" />}
        </div>
      </div>

      {/* Paso a paso */}
      <Plegable icono={BookOpen} titulo="Cómo prepararlo" resumen="5 pasos" abierto>
        <ol className="space-y-2.5">
          {[
            { t: 'Hacé los stocks de los impesables', d: `Triacontanol: 100 mg en 100 mL de alcohol. Vitamina B: 1 g en 100 mL de agua. Así dosificás por mL con jeringa (${num(triac)} mg y ${num(vitB)} mg no se pesan directo).` },
            { t: 'Disolvé los aminoácidos en agua tibia', d: `Triptófano, glicina, glutámico y prolina en un poco de agua tibia (el triptófano es el que menos se disuelve). Revolvé bien.` },
            { t: 'Sumá kelp, fúlvico, vitamina C y silicato', d: `${num(kelp)} g de kelp, ${num(fulvico)} g de fúlvico, ${num(vitC)} mg de vitamina C y ${num(silic)} g de silicato.` },
            { t: 'Agregá los stocks y completá volumen', d: `Sumá los mL de stock de triacontanol y vitamina B${cocoAgua > 0 ? ` + ${num(cocoAgua)} mL de agua de coco` : ''}, llevá a ${num(L)} L con agua sin cloro y ajustá pH ~6.` },
            { t: 'Aplicá', d: 'Foliar (primera hora de luz) o al riego suave. 1 vez por semana. Probá primero en pocas hojas por 24 h.' },
          ].map((p, i) => (
            <li key={i} className="flex gap-3">
              <span className="flex-shrink-0 w-6 h-6 rounded-full bg-[#1a2410] border border-[#3d5720] text-[#a3e635] text-[13px] font-bold flex items-center justify-center tabular-nums">{i + 1}</span>
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-medium text-[#ececf1]">{p.t}</p>
                <p className="text-[13px] text-[#a6a6b5] leading-relaxed">{p.d}</p>
              </div>
            </li>
          ))}
        </ol>
      </Plegable>

      {/* Preparación detallada de aminoácidos */}
      <Plegable icono={FlaskRound} titulo="Aminoácidos en detalle" resumen="Cómo disolverlos y armar un stock">
        <p className="text-[13px] text-[#a6a6b5] mb-3">La forma práctica: hacé UNA <b className="text-[#d9f99d]">solución stock de aminoácidos</b> y dosificás por mL. Rinde muchos sprays.</p>

        <div className="rounded-2xl bg-[#111118] border border-[#3d5720]/50 p-3 mb-3">
          <p className="text-[13px] text-[#d9f99d] font-semibold mb-2">Solución stock de aminoácidos (hacés 1 vez)</p>
          <p className="text-[13px] text-[#a6a6b5] mb-2">En <b>250 mL de agua tibia (~40 °C, sin cloro)</b> disolvé, de a uno, revolviendo:</p>
          <div className="space-y-1 mb-2">
            <FilaIngrediente nombre="L-Glicina" cant="1,5" unidad="g" nota="se disuelve fácil (muy soluble)" />
            <FilaIngrediente nombre="L-Prolina" cant="1,5" unidad="g" nota="se disuelve fácil (muy soluble)" />
            <FilaIngrediente nombre="L-Ácido glutámico" cant="1,5" unidad="g" nota="poco soluble → agua tibia + revolver" />
            <FilaIngrediente nombre="L-Triptófano" cant="1,5" unidad="g" nota="el menos soluble → tibia; unas gotas de bicarbonato ayudan" />
          </div>
          <p className="text-[13px] text-[#a6a6b5]">Queda un stock de <b className="text-[#bef264]">~6 mg/mL de cada aa</b> (24 mg/mL total). Filtralo si quedó turbio.</p>
        </div>

        <div className="overflow-x-auto mb-2">
          <table className="w-full text-[13px] border-collapse">
            <thead>
              <tr className="text-[#8a8a9c] text-[12px] text-left">
                <th className="font-medium py-1">Aminoácido</th>
                <th className="font-medium py-1">Dosis final</th>
                <th className="font-medium py-1">= concentración</th>
                <th className="font-medium py-1">Solubilidad</th>
              </tr>
            </thead>
            <tbody>
              {[
                ['L-Triptófano', '15 mg/L', '0,07 mM', 'baja — agua tibia'],
                ['L-Glicina', '15 mg/L', '0,20 mM', 'alta — fácil'],
                ['L-Ácido glutámico', '15 mg/L', '0,10 mM', 'baja — tibia'],
                ['L-Prolina', '15 mg/L', '0,13 mM', 'muy alta — fácil'],
              ].map(([a, d, c, s], i) => (
                <tr key={i} className="border-t border-white/[0.07]">
                  <td className="py-1 text-[#d9f99d]">{a}</td>
                  <td className="py-1 tabular-nums text-[#bef264]">{d}</td>
                  <td className="py-1 tabular-nums text-[#a6a6b5]">{c}</td>
                  <td className="py-1 text-[#8f8f9f]">{s}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[13px] text-[#a6a6b5]"><b className="text-[#d9f99d]">Dosis:</b> ~<b className="text-[#bef264]">2,5 mL de stock por litro</b> de spray → 15 mg/L de cada aa (~60 mg/L total). Todo por debajo del umbral de inhibición. <b className="text-[#d9f99d]">Conservación:</b> heladera 1–2 semanas, o congelá en cubitera (los aa fermentan). <b className="text-[#facc15]">Nunca en plántulas/clones.</b></p>
      </Plegable>

      {/* Ciencia y advertencias */}
      <Plegable icono={AlertTriangle} titulo="Cuidados" resumen="No en clones, menos es más">
        <ul className="space-y-1.5 text-[13px] text-[#a6a6b5]">
          {[
            ['El cannabis es sensible a aminoácidos', 'Un estudio mostró inhibición del crecimiento a 0,1 mM (en raíz de plántulas). Por eso las dosis son BAJAS (mg/L, no g/L). OJO: los aa NO queman como una sal — si te pasás, FRENAN el crecimiento. No subas la dosis.'],
            ['NO en plántulas ni clones', 'Los aminoácidos son sensibles en plántula/clon. Usá este spray recién en vegetativo establecido y floración. La primera vez, aplicá a MEDIA dosis y esperá 48 h.'],
            ['Qué sí podría quemar (y por qué no pasa acá)', 'Lo que quema es EC/sal alta o salicílico en mM altos. Tu salicílico (30 mg/L) está 10x por debajo del umbral, y el resto es traza. Foliar siempre con luz baja (primera hora), nunca en calor fuerte.'],
            ['Triptófano = el estrella', 'Es precursor directo de auxina (IAA) → raíces y crecimiento. Confirmado en estudios de raíz.'],
            ['El "mito B1"', 'La vitamina B1 NO estimula raíces mágicamente (mito de foros). Su valor real es anti-estrés/antioxidante. Por eso va en dosis baja.'],
            ['Menos es más', 'Este spray potencia, no alimenta. Con exceso hacés lo contrario. 1 vez/semana alcanza.'],
            ['No con HOCl', 'Si sanitizás con HOCl/Cleanse, aplicá el bioestimulante otro día.'],
          ].map(([t, d], i) => (
            <li key={i} className="flex gap-2"><span className="text-[#facc15] flex-shrink-0">•</span><span><b className="text-[#d9f99d]">{t}:</b> {d}</span></li>
          ))}
        </ul>
        <p className="text-[12px] text-[#8a8a9c] mt-3">Dosis basadas en estudios de biostimulación en Cannabis sativa (sensibilidad a aa 0,1 mM; triptófano→auxina) + literatura de vitaminas B/C en plantas. Insumos en Sustancias.</p>
      </Plegable>
      <Plegable icono={HelpCircle} titulo="Qué lleva y para qué" resumen="La explicación completa">
        <p className="text-[13px] text-[#a6a6b5]">Combina lo mejor de todo lo DIY: <b>L-triptófano</b> (auxina→raíces), <b>glicina/glutámico</b> (clorofila+quela), <b>prolina</b> (anti-estrés), <b>kelp</b> (hormonas), <b>triacontanol</b> (crecimiento), <b>vitaminas B/C</b> y <b>fúlvico</b> (absorción). Materias primas en polvo de Pura Química + agro.</p>
      </Plegable>
    </div>
  )
}

// ===================== MATRIZ DE COMPATIBILIDAD =====================
// Deriva la compatibilidad de mezcla par-a-par de la composición (no hardcodeada):
// Ca + sulfato → yeso; Ca + fosfato → fosfato de Ca; Ca + carbonato → CaCO₃; Mg + fosfato → a pH alto.
type CompatNivel = 'ok' | 'warn' | 'bad'
const _hasEl = (s: Sal, k: string) => ((s.comp as Record<string, number>)?.[k] ?? 0) > 0
const _esCarbonato = (s: Sal) => /hco3|caco3|carbon|bicarb/i.test(s.id)

// Categorías de la tabla profesional de compatibilidad de fertilizantes (IPNI / fertirriego).
type CatFert = 'urea' | 'nitrato_amonio' | 'sulfato_amonio' | 'nitrato_calcio' | 'nitrato_magnesio' | 'map' | 'mkp' | 'nitrato_potasio' | 'sulfato_potasio' | 'cloruro_potasio' | 'acido_fosforico' | 'acido_nitrico' | 'acido_sulfurico' | 'sulfatos_micros' | 'quelatos' | 'sulfato_magnesio'
function catFertDe(s: Sal): CatFert | null {
  const id = s.id
  if (/edta|eddha|dtpa|hbed/i.test(id) || id === 'fetrilon_combi2' || id === 'afital_micromix') return 'quelatos'
  const m: Record<string, CatFert> = {
    urea: 'urea', nh4no3: 'nitrato_amonio', amsulf: 'sulfato_amonio', cano3_ag: 'nitrato_calcio',
    mgno3: 'nitrato_magnesio', map: 'map', mkp: 'mkp', kno3: 'nitrato_potasio', k2so4: 'sulfato_potasio',
    kcl: 'cloruro_potasio', epsom: 'sulfato_magnesio', mnso4: 'sulfatos_micros', znso4: 'sulfatos_micros',
    cuso4: 'sulfatos_micros', feso4: 'sulfatos_micros', acido_fosforico: 'acido_fosforico',
    acido_nitrico: 'acido_nitrico', acido_sulfurico: 'acido_sulfurico',
  }
  return m[id] ?? null
}
// Excepciones de la tabla profesional (lo NO compatible). Todo par no listado y con ambas categorías = compatible.
const _keyCat = (a: string, b: string) => [a, b].sort().join('|')
const _pIncompat: [CatFert, CatFert][] = [
  ['sulfato_amonio', 'urea'], ['nitrato_calcio', 'sulfato_amonio'], ['map', 'nitrato_calcio'], ['map', 'nitrato_magnesio'],
  ['mkp', 'nitrato_calcio'], ['mkp', 'nitrato_magnesio'], ['cloruro_potasio', 'nitrato_calcio'], ['acido_fosforico', 'nitrato_calcio'],
  ['acido_sulfurico', 'sulfato_amonio'], ['acido_sulfurico', 'nitrato_calcio'], ['acido_sulfurico', 'nitrato_magnesio'],
  ['sulfatos_micros', 'nitrato_calcio'], ['quelatos', 'acido_nitrico'],
]
const _pReduce: [CatFert, CatFert][] = [
  ['nitrato_potasio', 'sulfato_amonio'], ['cloruro_potasio', 'sulfato_potasio'], ['acido_sulfurico', 'sulfato_potasio'],
  ['sulfatos_micros', 'sulfato_potasio'], ['quelatos', 'sulfato_amonio'], ['quelatos', 'nitrato_calcio'],
  ['quelatos', 'nitrato_magnesio'], ['quelatos', 'acido_fosforico'], ['sulfato_magnesio', 'sulfato_potasio'],
]
const MATRIZ_PRO = new Map<string, 'R' | 'I'>()
_pIncompat.forEach(([a, b]) => MATRIZ_PRO.set(_keyCat(a, b), 'I'))
_pReduce.forEach(([a, b]) => MATRIZ_PRO.set(_keyCat(a, b), 'R'))

function compatPar(a: Sal, b: Sal): { nivel: CompatNivel; motivo: string } {
  const caA = _hasEl(a, 'Ca'), caB = _hasEl(b, 'Ca')
  const sA = _hasEl(a, 'S'), sB = _hasEl(b, 'S')
  const pA = _hasEl(a, 'P'), pB = _hasEl(b, 'P')
  const mgA = _hasEl(a, 'Mg'), mgB = _hasEl(b, 'Mg')
  // 1) Reglas químicas duras del CONCENTRADO (mandan: el stock precipita aunque en riego diluido no).
  if ((caA && _esCarbonato(b)) || (caB && _esCarbonato(a))) return { nivel: 'bad', motivo: 'Calcio + carbonato/bicarbonato → precipita carbonato de calcio (CaCO₃, blanco).' }
  if ((caA && sB) || (caB && sA)) return { nivel: 'bad', motivo: 'Calcio + sulfato → precipita yeso (CaSO₄) en concentrado. Van en bidones separados (A y B).' }
  if ((caA && pB) || (caB && pA)) return { nivel: 'bad', motivo: 'Calcio + fosfato → precipita fosfato de calcio. Separá en A y B.' }
  if ((mgA && pB) || (mgB && pA)) return { nivel: 'warn', motivo: 'Magnesio + fosfato → puede precipitar fosfato de Mg a pH alto. Mantené el concentrado a pH < 6.' }
  // 2) Tabla profesional de fertirriego (IPNI): agrega pares que la química de arriba no cubre.
  const ca = catFertDe(a), cb = catFertDe(b)
  if (ca && cb && ca !== cb) {
    const st = MATRIZ_PRO.get(_keyCat(ca, cb))
    if (st === 'I') return { nivel: 'bad', motivo: 'Incompatible (tabla profesional de fertirriego): precipitan o reaccionan. Van en tanques separados.' }
    if (st === 'R') return { nivel: 'warn', motivo: 'Reduce la solubilidad (tabla profesional): se pueden mezclar pero baja cuánto se disuelve (posible turbidez). Mejor separadas o más diluidas.' }
    return { nivel: 'ok', motivo: 'Compatibles (tabla profesional de fertirriego): se pueden concentrar en la misma botella.' }
  }
  return { nivel: 'ok', motivo: 'Compatibles: se pueden concentrar en la misma botella.' }
}
const COMPAT_UI: Record<CompatNivel, { bg: string; em: string }> = {
  ok: { bg: 'rgba(163,230,53,0.07)', em: '#a3e635' },
  warn: { bg: 'rgba(251,191,36,0.10)', em: '#fbbf24' },
  bad: { bg: 'rgba(255,138,122,0.12)', em: '#ff8a7a' },
}
function MatrizCompatibilidad({ sales, plano }: { sales: Sal[]; plano?: boolean }) {
  const lista = sales.slice(0, 14) // acotar para que la grilla sea legible
  const abrev = (s: Sal) => s.nombre.length > 16 ? s.nombre.slice(0, 15) + '…' : s.nombre
  if (lista.length < 2) return null
  return (
    <div className={plano ? 'pt-2' : card}>
      {!plano && (
        <div className="flex items-center gap-2 mb-1">
          <Layers className="w-4 h-4 text-[#a3e635]" strokeWidth={1.8} />
          <h3 className="font-display font-semibold text-[16px] text-[#ececf1]">Compatibilidad de mezcla</h3>
          <Info><b className="text-[#d9f99d]">Qué sales podés juntar</b> en el mismo concentrado sin que precipite. Se calcula de la química de cada sal.<br /><span className="text-[#a3e635]">Ej: calcio + sulfato = 🔴 (forma yeso). Por eso van en bidones A y B separados.</span></Info>
        </div>
      )}
      <p className="text-[13px] text-[#8a8a9c] mb-3">Cruzá dos sales para ver si pueden ir juntas en la misma botella concentrada. Tocá una celda para ver por qué.</p>
      <div className="overflow-x-auto -mx-1 px-1">
        <table className="border-collapse text-[13px]">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-[#111118] p-1"></th>
              {lista.map(s => (
                <th key={s.id} className="p-1 align-bottom">
                  <div className="text-[#a6a6b5] font-medium whitespace-nowrap" style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)', height: 118 }} title={s.nombre}>{abrev(s)}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lista.map(fila => (
              <tr key={fila.id}>
                <th className="sticky left-0 z-10 bg-[#111118] text-right pr-2 py-1 text-[#d4d4dd] font-medium whitespace-nowrap max-w-[130px] truncate" title={fila.nombre}>{abrev(fila)}</th>
                {lista.map(col => {
                  if (fila.id === col.id) return <td key={col.id} className="text-center text-[#3a3a48] w-8 h-8 border border-white/[0.07]">—</td>
                  const { nivel, motivo } = compatPar(fila, col)
                  const ui = COMPAT_UI[nivel]
                  return (
                    <td key={col.id} className="text-center w-8 h-8 border border-white/[0.07] cursor-help" style={{ backgroundColor: ui.bg }} title={`${fila.nombre} + ${col.nombre}: ${motivo}`}>
                      <span className="inline-block w-2.5 h-2.5 rounded-full align-middle" style={{ background: ui.em }} />
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-3 mt-3 text-[13px] text-[#a6a6b5]">
        <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full bg-[#a3e635]" />Compatibles</span>
        <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full bg-[#fbbf24]" />Reduce solubilidad / cuidado de pH</span>
        <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full bg-[#ff8a7a]" />Incompatible — separá en bidones</span>
      </div>
      <p className="text-[12px] text-[#8a8a9c] mt-1">Basada en la tabla profesional de compatibilidad de fertirriego (IPNI) + las reglas del concentrado (Ca no va con sulfatos/fosfatos/carbonatos en stock).</p>
    </div>
  )
}

// Botella dibujada por bidón (SVG)
function BotellaSVG({ color, letra, volumenL }: { color: string; letra: string; volumenL: number }) {
  return (
    <div className="flex flex-col items-center flex-shrink-0">
      <svg viewBox="0 0 48 76" width="52" height="82">
        <rect x="18" y="2" width="12" height="7" rx="2" fill={color} opacity="0.9" />
        <rect x="20" y="9" width="8" height="6" fill={color} opacity="0.45" />
        <rect x="8" y="15" width="32" height="56" rx="7" fill={color} opacity="0.10" stroke={color} strokeWidth="1.6" />
        <rect x="10.5" y="34" width="27" height="35" rx="5" fill={color} opacity="0.32" />
        <text x="24" y="50" textAnchor="middle" fontSize="19" fontWeight="bold" fill={color} fontFamily="monospace">{letra}</text>
      </svg>
      <span className="text-[12px] text-[#8a8a9c] mt-0.5 tabular-nums">{volumenL} L</span>
    </div>
  )
}

// Grilla de botellas (bidones) reutilizable
function BotellasGrid({ concentrados, resolucion, conProveedor }: { concentrados: BidonConcentrado[]; resolucion: number; conProveedor?: Set<string> }) {
  const unica = concentrados.length === 1
  // sustancias de esta receta que todavía no tienen proveedor cargado (hay que comprarlas)
  const faltantes = conProveedor
    ? [...new Map(concentrados.flatMap(g => g.items).filter(it => !conProveedor.has(it.sal.id)).map(it => [it.sal.id, it.sal])).values()]
    : []
  // Ancho fijo por botella en vez de una grilla que reparte el espacio: con 3
  // columnas fijas, una receta de una sola botella ocupaba un tercio y dejaba
  // dos columnas vacías; y estirándola a todo el ancho, el nombre de la sal
  // quedaba a 700px de sus gramos. Un ancho propio las deja compactas y
  // legibles, y el panel de al lado se pega a continuación.
  // w-full en celular: como esto es a su vez un item de un flex, sin ancho
  // propio tomaba el de su contenido y se desbordaba de la tarjeta.
  return (
    <div className="flex flex-wrap gap-3 w-full sm:w-auto">
      {concentrados.map((g: BidonConcentrado) => (
        <div key={g.bidon} className="rounded-3xl bg-[#111118] border border-white/[0.07] p-4 w-full sm:w-[320px]">
          <p className="text-[13px] font-medium mb-2" style={{ color: BIDON_INFO[g.bidon].color }}>
            {unica ? 'Botella única · todo junto' : BIDON_INFO[g.bidon].label}
          </p>
          <div className="flex gap-3">
            <BotellaSVG color={BIDON_INFO[g.bidon].color} letra={g.bidon} volumenL={g.volumenL} />
            <div className="flex-1 min-w-0 space-y-1">
              {g.items.map(it => {
                const gv = resolucion > 0 ? redondearBalanza(it.gramos, resolucion) : it.gramos
                const falta = conProveedor ? !conProveedor.has(it.sal.id) : false
                return (
                  <div key={it.sal.id} className="flex items-center gap-2 bg-white/[0.04] border border-white/[0.07] rounded-xl px-2.5 py-1.5">
                    {conProveedor && (
                      <span title={falta ? 'Sin proveedor cargado — hay que comprarla' : 'Tenés proveedor cargado'}
                        className="flex-shrink-0 w-1.5 h-1.5 rounded-full" style={{ background: falta ? '#facc15' : '#4ade80' }} />
                    )}
                    <span className="text-[13px] text-[#d4d4dd] flex-1 min-w-0 truncate">{it.sal.nombre}</span>
                    {falta && <span className="flex-shrink-0 text-[12px] text-[#facc15] bg-[#facc15]/10 border border-[#facc15]/25 rounded-full px-2 py-0.5">falta</span>}
                    <span className="text-[14px] tabular-nums font-bold text-[#ececf1]">
                      {it.mlSiLiquido != null ? `${it.mlSiLiquido} mL` : `${gv} g`}
                    </span>
                  </div>
                )
              })}
              <p className="text-[12px] text-[#8a8a9c] pt-1">+ agua hasta {g.volumenL} L</p>
            </div>
          </div>
          {g.bidon === concentrados[0].bidon && faltantes.length > 0 && (
            <div className="flex items-start gap-2 mt-2 rounded-xl bg-[#facc15]/[0.06] border border-[#facc15]/25 px-2.5 py-1.5">
              <span className="text-[13px] mt-px">🛒</span>
              <p className="text-[12px] text-[#d4c98f]"><b>{faltantes.length}</b> sin proveedor: {faltantes.map(s => s.nombre).join(', ')}. Cargalos en la pestaña Proveedores.</p>
            </div>
          )}
          {g.advertencia && (
            <div className="flex items-start gap-2 mt-2 rounded-xl bg-[#ff8a7a]/08 border border-[#ff8a7a]/25 px-3 py-2">
              <AlertTriangle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-[#ff8a7a]" strokeWidth={1.8} />
              <p className="text-[13px] text-[#d4a89f]">{g.advertencia}</p>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

// ===================== RATIOS Y COSTO =====================
// ===================== PROVEEDORES =====================
// UNIDADES_PROV, KG_UNIDAD y precioPorKg viven en lib/nutrientes.ts: los usa
// también costoDeAditivo para calcular el rinde, y duplicar el mapa de tamaños
// de envase en dos lados es pedir que se desincronicen.
const PROVINCIAS_AR =['Buenos Aires', 'CABA', 'Catamarca', 'Chaco', 'Chubut', 'Córdoba', 'Corrientes', 'Entre Ríos', 'Formosa', 'Jujuy', 'La Pampa', 'La Rioja', 'Mendoza', 'Misiones', 'Neuquén', 'Río Negro', 'Salta', 'San Juan', 'San Luis', 'Santa Cruz', 'Santa Fe', 'Santiago del Estero', 'Tierra del Fuego', 'Tucumán', 'Online / Nacional']
function ProveedoresTab({ salesTodas, recargarInventario, recargarProveedores }: { salesTodas: Sal[]; recargarInventario: () => void; recargarProveedores: () => void }) {
  const vacio = { sal_id: '', nombre_local: '', telefono: '', email: '', provincia: '', pagina: '', precio: '', unidad: '1kg', presentacion: '', calidad: 'alta', imagen: '', nota: '' }
  const [provs, setProvs] = useState<Proveedor[]>([])
  const [form, setForm] = useState(vacio)
  const [guardando, setGuardando] = useState(false)
  const [detalle, setDetalle] = useState<Proveedor | null>(null) // ficha abierta (ver/editar)
  const refDetalle = useDialogo(() => setDetalle(null), !!detalle)
  const [filtroSal, setFiltroSal] = useState('') // '' = todas
  const [formAbierto, setFormAbierto] = useState(false)
  const cargar = () => { proveedoresService.list().then(p => { setProvs(p); recargarProveedores() }).catch(() => setProvs([])) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(cargar, [])

  // Fotos: el listado ya no trae `imagen` (eran 4,6 MB), sólo la miniatura.
  // `fotoForm`/`fotoDetalle` guardan la foto nueva sin cambios = undefined.
  const [fotoForm, setFotoForm] = useState<{ imagen: string; thumb: string } | null>(null)
  const [fotoDetalle, setFotoDetalle] = useState<{ imagen: string; thumb: string } | null | undefined>(undefined)
  const [detalleImg, setDetalleImg] = useState<string | null>(null)
  const [cargandoImg, setCargandoImg] = useState(false)

  // Foto grande de la ficha: on-demand. Depende del id, no del objeto:
  // `detalle` se muta en cada tecla al editar y recargaría la foto sin parar.
  const detalleId = detalle?.id
  useEffect(() => {
    if (!detalleId) { setDetalleImg(null); setFotoDetalle(undefined); return }
    let vigente = true
    setCargandoImg(true); setDetalleImg(null); setFotoDetalle(undefined)
    proveedoresService.getImagen(detalleId)
      .then(img => { if (vigente) setDetalleImg(img) })
      .catch(() => { /* se queda sin foto grande */ })
      .finally(() => { if (vigente) setCargandoImg(false) })
    return () => { vigente = false }
  }, [detalleId])

  // Miniaturas de filas viejas: se generan una sola vez, en segundo plano.
  const backfillCorrido = useRef(false)
  useEffect(() => {
    if (backfillCorrido.current) return
    if (!provs.some(p => p.tiene_imagen && !p.imagen_thumb)) return
    backfillCorrido.current = true
    backfillThumbs('proveedores_nutrientes', provs, thumbDesdeDataUrl, (id, thumb) => {
      setProvs(prev => prev.map(p => p.id === id ? { ...p, imagen_thumb: thumb } : p))
    })
  }, [provs])

  // solo materias primas (sales/insumos que se COMPRAN), no los productos de marca que se clonan
  const salesOrden = salesTodas.filter(s => !esComercial(s)).sort((a, b) => a.nombre.localeCompare(b.nombre))
  const salNombre = (id: string) => salesTodas.find(s => s.id === id)?.nombre ?? id

  const onImagen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; if (!f) return
    if (f.size > 12_000_000) { toast.error('Imagen muy grande (máx 12 MB)'); return }
    try {
      const r = await procesarImagen(f)          // antes entraba la foto entera
      setFotoForm(r); setForm(v => ({ ...v, imagen: r.thumb }))   // `imagen` acá es sólo el preview
    } catch { toast.error('No se pudo procesar la imagen') }
  }
  const guardar = async (): Promise<boolean> => {
    if (!form.sal_id || !form.nombre_local.trim()) { toast.error('Elegí la sal y el nombre del local'); return false }
    setGuardando(true)
    try {
      await proveedoresService.crear({
        sal_id: form.sal_id, nombre_local: form.nombre_local.trim(),
        telefono: form.telefono || null, email: form.email || null, provincia: form.provincia || null, pagina: form.pagina || null,
        precio: form.precio ? +form.precio : null, unidad: form.unidad,
        presentacion: form.presentacion || null, calidad: form.calidad,
        imagen: fotoForm?.imagen ?? null, imagen_thumb: fotoForm?.thumb ?? null,
        nota: form.nota || null,
      })
      toast.success('Proveedor guardado'); setForm(vacio); setFotoForm(null); cargar()
      return true
    } catch (e) { toast.error('No se pudo guardar: ' + (e instanceof Error ? e.message : String(e))); return false } finally { setGuardando(false) }
  }
  const borrar = async (p: Proveedor): Promise<boolean> => {
    if (!window.confirm(`¿Borrar el proveedor "${p.nombre_local}" de ${salNombre(p.sal_id)}?\n\nEsta acción no se puede deshacer.`)) return false
    try { await proveedoresService.eliminar(p.id); toast.success('Proveedor eliminado'); cargar(); return true } catch (e) { toast.error(String(e)); return false }
  }
  const toggleElegido = async (p: Proveedor) => {
    try {
      if (p.elegido) { await proveedoresService.deselegir(p.id); toast.success('Quitada la referencia') }
      else {
        const pk = precioPorKg(p.precio, p.unidad)
        await proveedoresService.elegir(p.id, p.sal_id, pk)
        toast.success(pk != null ? `Referencia: ${p.nombre_local} ($${pk}/kg)` : `Referencia: ${p.nombre_local}`)
      }
      cargar(); recargarInventario()
    } catch (e) { toast.error('No se pudo: ' + (e instanceof Error ? e.message : String(e))) }
  }
  const onImagenDetalle = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; if (!f || !detalle) return
    if (f.size > 12_000_000) { toast.error('Imagen muy grande (máx 12 MB)'); return }
    try {
      const r = await procesarImagen(f)
      setFotoDetalle(r); setDetalleImg(r.imagen)
    } catch { toast.error('No se pudo procesar la imagen') }
  }
  const guardarEdicion = async () => {
    if (!detalle) return
    if (!detalle.nombre_local?.trim()) { toast.error('Falta el nombre del local'); return }
    setGuardando(true)
    try {
      const patch: Partial<Proveedor> = {
        sal_id: detalle.sal_id, nombre_local: detalle.nombre_local.trim(),
        telefono: detalle.telefono || null, email: detalle.email || null, provincia: detalle.provincia || null, pagina: detalle.pagina || null,
        precio: detalle.precio ?? null, unidad: detalle.unidad || 'kg',
        presentacion: detalle.presentacion || null, calidad: detalle.calidad || 'alta',
        nota: detalle.nota || null,
      }
      // La foto sólo se toca si cambió: la ficha no la trae, y mandarla
      // como `detalle.imagen || null` borraría la que ya estaba guardada.
      if (fotoDetalle !== undefined) {
        patch.imagen = fotoDetalle?.imagen ?? null
        patch.imagen_thumb = fotoDetalle?.thumb ?? null
      }
      await proveedoresService.actualizar(detalle.id, patch)
      toast.success('Ficha actualizada'); setDetalle(null); cargar()
    } catch (e) { toast.error('No se pudo: ' + (e instanceof Error ? e.message : String(e))) } finally { setGuardando(false) }
  }
  const setD = (k: keyof Proveedor, v: unknown) => setDetalle(d => d ? { ...d, [k]: v } : d)

  // sales que tienen al menos un proveedor (para el filtro), ordenadas por nombre
  const salesConProv = [...new Set(provs.map(p => p.sal_id))]
    .map(id => ({ id, nombre: salNombre(id) }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre))
  const provsFiltrados = filtroSal ? provs.filter(p => p.sal_id === filtroSal) : provs
  const porSal = new Map<string, Proveedor[]>()
  for (const p of provsFiltrados) { const a = porSal.get(p.sal_id) ?? []; a.push(p); porSal.set(p.sal_id, a) }
  const ordenCal = { alta: 0, media: 1, baja: 2 } as Record<string, number>

  const campo = (k: keyof typeof vacio) => ({ value: form[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm(v => ({ ...v, [k]: e.target.value })) })
  const pkForm = form.precio ? precioPorKg(+form.precio, form.unidad) : null
  const lbl = 'block text-[13px] text-[#a6a6b5]'

  return (
    <div className="space-y-3">
      <div className={`${card} space-y-3`}>
        <div className="flex items-start gap-3">
          <span className="w-9 h-9 rounded-xl bg-[#a3e635]/10 border border-[#a3e635]/20 flex items-center justify-center flex-shrink-0">
            <Store className="w-4 h-4 text-[#a3e635]" strokeWidth={1.8} />
          </span>
          <div className="flex-1 min-w-0">
            <h3 className="font-display font-semibold text-[17px] text-[#ececf1] leading-tight">Dónde compro</h3>
            <p className="text-[13px] text-[#8a8a9c] leading-snug mt-0.5">Cada sal con su local y su precio. La estrella marca el precio que usa la app para calcular el costo.</p>
          </div>
        </div>

        {!formAbierto ? (
          <button type="button" onClick={() => setFormAbierto(true)}
            className="w-full flex items-center justify-center gap-1.5 min-h-[48px] rounded-xl text-[14px] font-semibold bg-gradient-to-b from-[#bef264] to-[#a3e635] text-[#0a0a0f] hover:brightness-105 transition">
            <Plus className="w-4 h-4" /> Agregar un proveedor
          </button>
        ) : (
          <div className="rounded-2xl border border-[#a3e635]/25 bg-white/[0.02] p-3 space-y-2.5">
            <label className={lbl}>¿Qué sal?
              <select {...campo('sal_id')} className={`${inp} mt-1 min-h-[44px]`}>
                <option value="">Elegí la sal</option>
                {salesOrden.map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}
              </select>
            </label>
            <label className={lbl}>Nombre del local
              <input {...campo('nombre_local')} placeholder="por ej. AgroCentral" className={`${inp} mt-1 min-h-[44px]`} />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className={lbl}>Precio (pesos)
                <input type="text" inputMode="decimal" value={form.precio} onChange={e => setForm(v => ({ ...v, precio: e.target.value.replace(',', '.') }))} placeholder="27596" className={`${inp} mt-1 min-h-[44px]`} />
              </label>
              <label className={lbl}>Por
                <select {...campo('unidad')} className={`${inp} mt-1 min-h-[44px]`}>
                  {UNIDADES_PROV.map(u => <option key={u.v} value={u.v}>{u.l}</option>)}
                </select>
              </label>
            </div>
            {pkForm != null && <p className="text-[13px] text-[#a3e635]">Sale ${pkForm} el kilo</p>}

            <details className="group">
              <summary className="flex items-center gap-1.5 min-h-[44px] cursor-pointer list-none [&::-webkit-details-marker]:hidden text-[13px] text-[#a6a6b5]">
                <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" /> Más datos (teléfono, página, foto…)
              </summary>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <label className={lbl}>Teléfono
                  <input {...campo('telefono')} inputMode="tel" placeholder="0351 442-1600" className={`${inp} mt-1 min-h-[44px]`} /></label>
                <label className={lbl}>Email
                  <input type="email" {...campo('email')} placeholder="ventas@local.com" className={`${inp} mt-1 min-h-[44px]`} /></label>
                <label className={lbl}>Provincia
                  <select {...campo('provincia')} className={`${inp} mt-1 min-h-[44px]`}>
                    <option value="">Sin elegir</option>
                    {PROVINCIAS_AR.map(p => <option key={p} value={p}>{p}</option>)}
                  </select></label>
                <label className={lbl}>Página
                  <input {...campo('pagina')} placeholder="agrocentral.com.ar" className={`${inp} mt-1 min-h-[44px]`} /></label>
                <label className={lbl}>Calidad
                  <select {...campo('calidad')} className={`${inp} mt-1 min-h-[44px]`}>
                    <option value="alta">Alta</option><option value="media">Media</option><option value="baja">Baja</option>
                  </select></label>
                <label className={lbl}>Envase
                  <input {...campo('presentacion')} placeholder="bolsa de 25 kg" className={`${inp} mt-1 min-h-[44px]`} /></label>
                <label className={`${lbl} sm:col-span-2`}>Nota
                  <input {...campo('nota')} placeholder="pedir por WhatsApp, mínimo 5 kg…" className={`${inp} mt-1 min-h-[44px]`} /></label>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1.5 px-3 min-h-[44px] rounded-xl text-[13px] bg-white/[0.04] border border-white/[0.09] text-[#a6a6b5] hover:text-[#d9f99d] cursor-pointer">
                    <Upload className="w-4 h-4" strokeWidth={1.8} /> Foto de la etiqueta
                    <input type="file" accept="image/*" onChange={onImagen} className="hidden" />
                  </label>
                  {form.imagen && <img src={form.imagen} alt="" className="w-11 h-11 rounded-lg object-cover border border-white/[0.07]" />}
                </div>
              </div>
            </details>

            <div className="flex gap-2 pt-1">
              <button type="button" onClick={() => { setFormAbierto(false); setForm(vacio); setFotoForm(null) }}
                className="px-4 min-h-[44px] rounded-xl text-[14px] text-[#a6a6b5] border border-white/[0.09] hover:text-white">Cancelar</button>
              <button type="button" onClick={async () => { const ok = await guardar(); if (ok) setFormAbierto(false) }} disabled={guardando}
                className="flex-1 flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl text-[14px] font-semibold bg-gradient-to-b from-[#bef264] to-[#a3e635] text-[#0a0a0f] hover:brightness-105 disabled:opacity-50">
                <Save className="w-4 h-4" strokeWidth={1.8} /> Guardar
              </button>
            </div>
          </div>
        )}

        {salesConProv.length > 1 && (
          <label className="block">
            <span className="sr-only">Ver una sola sal</span>
            <select value={filtroSal} onChange={e => setFiltroSal(e.target.value)} className={`${inp} min-h-[44px]`}>
              <option value="">Todas las sales ({provs.length} proveedores)</option>
              {salesConProv.map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}
            </select>
          </label>
        )}
      </div>

      {provs.length === 0 ? (
        <p className="text-[14px] text-[#8a8a9c] py-8 text-center leading-relaxed">Todavía no cargaste ningún proveedor.<br />Con el primero, la receta empieza a mostrar qué tenés y cuánto sale.</p>
      ) : provsFiltrados.length === 0 ? (
        <p className="text-[14px] text-[#8a8a9c] py-6 text-center">No hay proveedores para esa sal.</p>
      ) : (
        [...porSal.entries()].map(([salId, lista]) => (
          <section key={salId} className="rounded-3xl bg-[#111118] border border-white/[0.07] overflow-hidden">
            <p className="px-4 pt-3 pb-2 text-[14px] font-semibold text-[#ececf1]">{salNombre(salId)} <span className="text-[13px] text-[#8a8a9c] font-normal">· {lista.length}</span></p>
            <ul className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
              {[...lista].sort((a, b) => (ordenCal[a.calidad ?? 'baja'] ?? 3) - (ordenCal[b.calidad ?? 'baja'] ?? 3)).map(p => {
                const pk = precioPorKg(p.precio, p.unidad)
                return (
                  <li key={p.id} className={`flex items-center gap-2 pl-3 pr-1 min-h-[60px] ${p.elegido ? 'bg-[#facc15]/[0.05]' : ''}`}>
                    <button type="button" onClick={() => setDetalle(p)} className="flex-1 min-w-0 flex items-center gap-3 text-left py-2">
                      {p.imagen_thumb
                        ? <img src={p.imagen_thumb} alt="" className="w-11 h-11 rounded-lg object-cover border border-white/[0.07] flex-shrink-0" />
                        : <span className="w-11 h-11 rounded-lg bg-white/[0.04] border border-white/[0.07] flex items-center justify-center flex-shrink-0"><Store className="w-4 h-4 text-[#6e6e80]" strokeWidth={1.8} /></span>}
                      <span className="min-w-0">
                        <span className="block text-[14px] font-medium text-[#ececf1] truncate">{p.nombre_local}</span>
                        <span className="block text-[13px] text-[#8a8a9c] truncate tabular-nums">
                          {pk != null ? <span className="text-[#d9f99d]">${pk}/kg</span> : 'sin precio'}
                          {p.provincia ? ` · ${p.provincia}` : ''}{p.calidad && p.calidad !== 'alta' ? ` · calidad ${p.calidad}` : ''}
                        </span>
                      </span>
                    </button>
                    {p.telefono && (
                      <a href={`tel:${p.telefono.replace(/[^\d+]/g, '')}`} aria-label={`Llamar a ${p.nombre_local}`}
                        className="w-11 min-h-[44px] flex items-center justify-center rounded-xl text-[#7dd3fc] hover:bg-white/[0.06]">
                        <Phone className="w-4 h-4" strokeWidth={1.8} />
                      </a>
                    )}
                    <button type="button" onClick={() => toggleElegido(p)} aria-pressed={!!p.elegido}
                      aria-label={p.elegido ? `Quitar ${p.nombre_local} como precio de referencia` : `Usar el precio de ${p.nombre_local}`}
                      className="w-11 min-h-[44px] flex items-center justify-center rounded-xl hover:bg-white/[0.06]" style={{ color: p.elegido ? '#facc15' : '#8a8a9c' }}>
                      <Star className="w-5 h-5" strokeWidth={1.8} fill={p.elegido ? '#facc15' : 'none'} />
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))
      )}

      {/* Modal ficha detalle / edición */}
      {detalle && (
        <div ref={refDetalle} className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" onClick={() => setDetalle(null)}>
          <div className="bg-[#111118] border border-white/[0.09] rounded-3xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-4 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-2 mb-3">
              <Store className="w-4 h-4 text-[#a3e635]" strokeWidth={1.8} />
              <h3 className="font-display font-semibold text-[16px] text-[#ececf1]">Ficha del proveedor</h3>
              <span className="text-[12px] text-[#8a8a9c]">· {salNombre(detalle.sal_id)}</span>
              <button onClick={() => setDetalle(null)} aria-label="Cerrar" className="inline-flex items-center justify-center flex-shrink-0 min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl border border-white/[0.07] bg-white/[0.04] text-[#a6a6b5] hover:text-white hover:bg-white/[0.08] transition-colors ml-auto"><X className="w-4 h-4" /></button>
            </div>

            {/* imagen grande */}
            <div className="mb-3">
              {/* Mientras baja la foto grande se muestra la miniatura borrosa. */}
              {(detalleImg || detalle.imagen_thumb) ? (
                <div className="relative">
                  <img src={detalleImg ?? detalle.imagen_thumb ?? ''} alt=""
                    className={`w-full max-h-56 object-contain rounded-xl border border-white/[0.07] bg-[#0a0a0f] transition-[filter] ${detalleImg ? '' : 'blur-sm'}`} />
                  {cargandoImg && (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <Loader2 className="w-5 h-5 animate-spin text-[#a3e635]" />
                    </div>
                  )}
                </div>
              ) : (
                <div className="w-full h-24 rounded-xl border border-dashed border-white/[0.09] flex items-center justify-center text-[13px] text-[#8a8a9c]">Sin imagen</div>
              )}
              <label className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-2.5 sm:py-1 min-h-[44px] sm:min-h-[40px] rounded-xl text-[13px] bg-white/[0.04] border border-white/[0.07] text-[#a6a6b5] hover:text-[#d9f99d] cursor-pointer">
                <Upload className="w-3.5 h-3.5" strokeWidth={1.8} /> {(detalleImg || detalle.imagen_thumb) ? 'Cambiar foto' : 'Subir foto'}
                <input type="file" accept="image/*" onChange={onImagenDetalle} className="hidden" />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="text-[13px] text-[#a6a6b5]">Nombre del local
                <input value={detalle.nombre_local ?? ''} onChange={e => setD('nombre_local', e.target.value)} className={`${inp} mt-1`} /></label>
              <label className="text-[13px] text-[#a6a6b5]">Calidad
                <select value={detalle.calidad ?? 'alta'} onChange={e => setD('calidad', e.target.value)} className={`${inp} mt-1`}>
                  <option value="alta">Alta</option><option value="media">Media</option><option value="baja">Baja</option></select></label>
              <label className="text-[13px] text-[#a6a6b5]">Teléfono
                <input value={detalle.telefono ?? ''} onChange={e => setD('telefono', e.target.value)} className={`${inp} mt-1`} /></label>
              <label className="text-[13px] text-[#a6a6b5]">Email
                <input type="email" value={detalle.email ?? ''} onChange={e => setD('email', e.target.value)} className={`${inp} mt-1`} /></label>
              <label className="text-[13px] text-[#a6a6b5]">Provincia
                <select value={detalle.provincia ?? ''} onChange={e => setD('provincia', e.target.value)} className={`${inp} mt-1`}>
                  <option value="">— provincia —</option>
                  {PROVINCIAS_AR.map(p => <option key={p} value={p}>{p}</option>)}</select></label>
              <label className="text-[13px] text-[#a6a6b5]">Página / link
                <input value={detalle.pagina ?? ''} onChange={e => setD('pagina', e.target.value)} className={`${inp} mt-1`} /></label>
              <label className="text-[13px] text-[#a6a6b5]">Precio de la bolsa (ARS)
                <NumField value={detalle.precio ?? 0} onChange={n => setD('precio', n || null)} min={0} className={`${inp} mt-1`} /></label>
              <label className="text-[13px] text-[#a6a6b5]">Presentación (tamaño)
                <select value={detalle.unidad ?? '1kg'} onChange={e => setD('unidad', e.target.value)} className={`${inp} mt-1`}>
                  {UNIDADES_PROV.map(u => <option key={u.v} value={u.v}>{u.l}</option>)}</select>
                {precioPorKg(detalle.precio, detalle.unidad) != null && <span className="text-[12px] text-[#a3e635] block mt-0.5">= ${precioPorKg(detalle.precio, detalle.unidad)}/kg</span>}</label>
              <label className="text-[13px] text-[#a6a6b5]">Presentación
                <input value={detalle.presentacion ?? ''} onChange={e => setD('presentacion', e.target.value)} className={`${inp} mt-1`} /></label>
              <label className="text-[13px] text-[#a6a6b5]">Nota
                <input value={detalle.nota ?? ''} onChange={e => setD('nota', e.target.value)} className={`${inp} mt-1`} /></label>
            </div>

            <div className="flex gap-2 mt-3">
              <button onClick={guardarEdicion} disabled={guardando} className="flex items-center gap-1.5 px-3 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-[40px] rounded-xl text-[14px] font-semibold bg-gradient-to-b from-[#bef264] to-[#a3e635] border border-transparent text-[#0a0a0f] hover:brightness-105 disabled:opacity-50">
                <Save className="w-3.5 h-3.5" strokeWidth={1.8} /> Guardar cambios
              </button>
              <button onClick={() => setDetalle(null)} className="px-3 min-h-[44px] sm:min-h-[40px] rounded-xl text-[14px] text-[#a6a6b5] border border-white/[0.07] hover:text-[#d4d4dd]">Cerrar</button>
              <button onClick={() => borrar(detalle).then(ok => { if (ok) setDetalle(null) })} className="ml-auto flex items-center gap-1.5 px-3 min-h-[44px] sm:min-h-[40px] rounded-xl text-[14px] text-[#ff8a7a] border border-[#ff8a7a]/25 hover:bg-[#ff8a7a]/10">
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.8} /> Borrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

const RATIO_INFO: Record<string, { ideal: string; desc: string }> = {
  'N:K': { ideal: '~1 a 1.5', desc: 'Nitrógeno vs potasio. En veg querés más N (crecimiento); en flora más K (engorde) → el ratio baja.' },
  'K:Ca': { ideal: '~1.2', desc: 'Potasio vs calcio. Si el K se dispara, bloquea la entrada de Ca (blossom-end rot). Mantenelos parejos.' },
  'Ca:Mg': { ideal: '~3 a 4', desc: 'Calcio vs magnesio. Clásico 3:1 a 4:1. Mucho Ca frena el Mg (clorosis entre nervios).' },
  'K:Mg': { ideal: '~4 a 5', desc: 'Potasio vs magnesio. Si el K es muy alto, la planta absorbe poco Mg aunque haya.' },
  'NO3:NH4': { ideal: '~8 a 10', desc: 'Nitrato vs amonio. Mucho amonio acidifica y da plantas blandas; el nitrato es el N seguro en coco.' },
}

// Contenido de la guía / ayuda
const GUIA_PASOS: { n: number; t: string; d: string; ej: string }[] = [
  { n: 1, t: 'Elegí un objetivo', d: 'Todo arranca definiendo QUÉ querés lograr, en ppm (partes por millón de cada nutriente). En la pestaña Calculadora podés escribir los valores a mano, o tocar un preset armado (Vegetativo, Floración, Finish) que ya trae números probados para coco. El "objetivo" es la meta: la app va a buscar la mezcla de sales que llegue justo a esos números.', ej: 'Ejemplo: para flora en coco cargás algo como N 150 · P 55 · K 200 · Ca 170 · Mg 55 · S 90. O tocás el preset "Floración" y ya te los completa.' },
  { n: 2, t: 'O cloná una marca', d: 'Si no querés inventar la receta, copiá una comercial. En Clonar marca elegís un producto (Ryanodine Calcis, Athena Fade, Advanced Nutrients, etc.) y la app calcula el perfil ppm que da ese producto a su dosis de etiqueta, y arma la receta con sales crudas baratas que igualan ese perfil. Es como comprar la marca pero pagando la materia prima.', ej: 'Ejemplo: clonás "Ryanodine Calcis" → la app te dice que con 0.75 g/L de nitrato de calcio agrícola conseguís el mismo Ca y N que el producto original, mucho más barato.' },
  { n: 3, t: 'Ajustá tu agua', d: 'El agua NO siempre está en cero: el agua de canilla ya trae calcio, magnesio, sodio, etc. En la pestaña Agua cargás el análisis de tu agua y la app lo DESCUENTA del objetivo (solo agrega lo que falta). Si usás agua de ósmosis (RO), dejá todo en cero porque viene limpia.', ej: 'Ejemplo: si tu agua ya trae 30 ppm de Ca y tu objetivo es 170, la app solo agrega sales para los 140 que faltan.' },
  { n: 4, t: 'Mirá "Logrado vs objetivo"', d: 'La tabla del medio te muestra, elemento por elemento, cuánto pediste (Objetivo) y cuánto conseguís realmente con la receta (Logrado), más un rango verde. Si dice EN RANGO en verde, tu receta clava el objetivo. Si algo queda "bajo" o "alto", ajustás. El cloro y el sodio no se evalúan (son indeseados).', ej: 'Ejemplo: Calcio objetivo 170, logrado 168, rango 145–195 → EN RANGO ✓. Perfecto, no toques nada.' },
  { n: 5, t: 'Pesá las sales', d: 'La tarjeta "Receta" te da los gramos por litro de cada sal. Escribí cuántos litros vas a preparar y los gramos se recalculan para ese volumen. Si un micro pide una cantidad imposible de pesar (ej. 0.0006 g), aparece solo el asistente de Solución stock: pesás grande una vez y después dosificás por mililitros con jeringa.', ej: 'Ejemplo: la receta dice MKP 0.24 g/L y preparás 10 L → pesás 2.4 g de MKP. El molibdato pide 0.0004 g/L → usás el stock.' },
  { n: 6, t: 'Armá las soluciones madre', d: 'Si preferís tener concentrados listos (en vez de pesar cada vez), en Soluciones madre guardás cada receta como botella(s) concentradas. La app separa el bidón A (calcio) del B (sulfatos/fosfatos) cuando es líquido, porque juntos precipitan. Después, en el tanque, echás primero A y luego B.', ej: 'Ejemplo: guardás tu "Flora coco" como un concentrado 100x. Preparás 1 L de A y 1 L de B; con eso regás 100 L simplemente diluyendo.' },
  { n: 7, t: 'Controlá pH, balance y costo', d: 'Última parada: en Ajuste de pH ves cuánto ácido/base agregar para llegar a 5.8–6.2 (ideal coco). En Ratios y costo ves el balance iónico (te avisa si el pH del riego va a subir o bajar), los ratios entre nutrientes, y cuánto te sale por litro. Con eso sabés si la fórmula es sana y barata antes de regar.', ej: 'Ejemplo: el balance te dice "pH tiende a subir" (mucho nitrato) → sabés que vas a tener que bajar con un poco de ácido en cada riego.' },
]
const GUIA_PESTANAS: { icon: typeof Calculator; t: string; d: string; ej: string }[] = [
  { icon: Calculator, t: 'Calculadora', d: 'El corazón de todo. Cargás el objetivo en ppm (o un preset), elegís qué sales tenés disponibles, y la app resuelve la mejor receta y te muestra el logrado vs objetivo con rangos de color. También ajustás litros a preparar y modo polvo/líquido.', ej: 'Usala cuando: querés armar una receta desde cero o ver la receta de un clon.' },
  { icon: Copy, t: 'Clonar marca', d: 'Copiás un producto comercial. Elegís la marca y el producto, la app genera su perfil ppm a la dosis recomendada, y te arma la receta casera equivalente con el hierro y micros fieles a esa marca. Ideal para dejar de comprar caro.', ej: 'Usala cuando: usás Athena/Ryanodine/AN y querés hacerlo vos más barato.' },
  { icon: FlaskRound, t: 'Sustancias', d: 'La base de datos de sales: nitrato de calcio, MKP, Epsom, micros, etc. Ves la composición química de cada una, su precio por kg, y podés activar/desactivar cuáles usar o cargar tus propias sales con su análisis.', ej: 'Usala cuando: cargás un precio nuevo, agregás una sal que compraste, o querés filtrar solo las que tenés.' },
  { icon: Droplets, t: 'Agua', d: 'El análisis de tu agua de partida. Cargás los ppm que ya trae tu agua (calcio, magnesio, sodio, alcalinidad) y la app los resta del objetivo. Con ósmosis (RO) dejás todo en cero.', ej: 'Usala cuando: regás con agua de canilla o pozo y tenés su análisis.' },
  { icon: Layers, t: 'Soluciones madre', d: 'Tus clones guardados convertidos en botellas concentradas listas para preparar, con el dibujo de cada bidón y los gramos exactos. Elegís el factor de concentración (ej. 100x) y el volumen de la botella.', ej: 'Usala cuando: querés preparar stock concentrado para no pesar en cada riego.' },
  { icon: ShieldCheck, t: 'Estabilizantes', d: 'Qué aditivos sumar para que un concentrado líquido no precipite (se ponga turbio o tire sedimento) ni se contamine con hongos. Te recomienda cítrico como quelante, benzoato como conservante, etc., con las dosis.', ej: 'Usala cuando: hacés concentrados líquidos que vas a guardar semanas.' },
  { icon: Droplet, t: 'Ajuste de pH', d: 'Cuánto ácido (para bajar) o base (para subir) agregar para llevar la solución al rango del coco (5.8–6.2). Elegís el corrector (ácido fosfórico, cítrico, etc.) y te da los mL.', ej: 'Usala cuando: mediste el pH y está fuera de 5.8–6.2.' },
  { icon: GitCompare, t: 'Comparar', d: 'Poné dos perfiles guardados lado a lado para ver en qué se diferencian (más K acá, menos N allá). Útil para comparar tu clon casero contra el objetivo, o dos etapas.', ej: 'Usala cuando: querés ver la diferencia entre veg y flora, o entre dos marcas.' },
  { icon: Scale, t: 'Ratios y costo', d: 'Tres cosas: los ratios nutricionales (proporciones que avisan antagonismos), el balance iónico en mEq (valida la receta y predice la deriva de pH), y el costo por litro de la fórmula. Es el control de calidad final.', ej: 'Usala cuando: querés saber si la receta es sana, coherente y cuánto sale.' },
]
const GUIA_CONCEPTOS: { t: string; d: string; ej: string }[] = [
  { t: 'ppm (mg/L)', d: 'Partes por millón = miligramos de un nutriente por litro de agua. Es la unidad con la que se mide "cuánto" de cada cosa hay en tu solución. Todo el objetivo y el logrado se expresan en ppm.', ej: '150 ppm de nitrógeno = 150 mg de N en cada litro de agua.' },
  { t: 'EC (mS/cm)', d: 'Electroconductividad: mide cuán "cargada" de sales está el agua (a más sales, más conduce electricidad). Es tu termómetro de fuerza de la solución. La medís con un lápiz medidor de EC/TDS.', ej: 'Coco: veg 1.2–1.8, flora 1.8–2.4, finish ~1.3. Si medís EC 3.0 estás pasado de sales (riesgo de quemar).' },
  { t: 'Bidón A / B / C', d: 'La receta líquida se separa en botellas porque hay sales que juntas y concentradas reaccionan. A = el calcio (nitrato de calcio). B = sulfatos y fosfatos (Epsom, MKP, sulfato de K). C = micros. En el tanque van de a uno: primero A, agitás, después B.', ej: 'Si juntás calcio (A) con sulfato (B) concentrados, se forma yeso y precipita (se va al fondo, blanco). Por eso van separados.' },
  { t: 'Ratios', d: 'Es la proporción entre dos nutrientes. Importa porque algunos compiten: si uno está muy alto, la planta absorbe de menos el otro aunque sobre (antagonismo). Mantener los ratios en rango evita carencias "fantasma".', ej: 'Ca:Mg ideal ~3:1. Si tenés mucho potasio, bloquea el calcio y el magnesio aunque los hayas puesto.' },
  { t: 'Balance iónico (mEq)', d: 'Toda sal se disuelve en iones con carga + (cationes: Ca, Mg, K, NH₄) y – (aniones: NO₃, SO₄, fosfato, Cl). En una receta real, las cargas + deben igualar a las –. Si no cierran, la fórmula es físicamente imposible. Además, el % de amonio predice hacia dónde se mueve el pH del riego.', ej: 'Mucho amonio (NH₄) → la planta libera H⁺ → el pH del sustrato BAJA. Mucho nitrato → el pH SUBE.' },
  { t: 'Solución stock (madre)', d: 'Truco para dosificar cantidades que ninguna balanza casera pesa. En vez de pesar 0.0006 g, pesás 1 gramo (que sí podés), lo disolvés en agua, y de esa botella agregás unos mililitros con jeringa. La dilución hace el trabajo fino.', ej: '1 g de molibdato en 1 L de agua → agregás 0.6 mL por litro = los 0.0006 g exactos, medidos con jeringa.' },
  { t: 'Óxido → elemental', d: 'Las etiquetas de fertilizante dan el fósforo y potasio como óxidos (P₂O₅, K₂O), no como elemento puro. La app los convierte a P y K reales automáticamente, así los números cierran con la química de verdad.', ej: 'Una etiqueta "0-15-25" tiene 15% de P₂O₅ = 6.5% de fósforo real, y 25% de K₂O = 20.7% de potasio real.' },
  { t: 'Nitrato vs Amonio (NO₃ / NH₄)', d: 'Son las dos formas del nitrógeno. El nitrato es el N "seguro" y estable en coco. El amonio es más rápido pero en exceso acidifica y da plantas blandas. La app los separa porque afectan distinto al pH y a la planta.', ej: 'Una buena fórmula de coco tiene ~90% nitrato y ~10% amonio.' },
  { t: 'Micromix (mezcla de micros)', d: 'Un solo producto que trae todos los micronutrientes juntos (Fe, Mn, Zn, B, Cu, Mo). Reemplaza pesar 6 quelatos por separado: más práctico, pero los ratios entre micros quedan FIJOS en los de la bolsa. Se dosifica por el micro que primero se pasa de rango (normalmente Mn o Zn). Comparados en ratio Fe=100 — ideal cannabis: Mn~50, Zn~35, B~45, Cu~12, Mo~2. Fetrilon Combi 2: Mn100·Zn37·B12·Cu37 (EDTA, balanceado, el mejor de AR). Afital: Mn75·Zn100·B37·Cu15 (cargado a Zn). MicroMix Mundo Hidroponía: muy alto en B, sin Cu, diluido.', ej: 'Fetrilon Combi 2 dosificado a 3 ppm de Fe deja Mn 3, Zn 1.1, Cu 1.1, B 0.4 ppm. Perfecto para arrancar sin comprar cada micro suelto.' },
  { t: 'Completar un micro que falta (ej. hierro)', d: 'Al usar un micromix, si un elemento queda corto lo podés sumar APARTE sin tocar el resto. El caso típico es el HIERRO: casi todos los micromix son pobres en Fe relativo, y el cannabis quiere micros Fe-dominantes. La técnica pro: dosificás el micromix por Mn/Zn (para no pasarte) y completás el Fe faltante con Fe-EDDHA / Fe-DTPA / Fe-HBED por separado. Igual vale para cualquier micro puntual con su quelato individual.', ej: 'Micromix a 0.075 g/L te da Fe 3, pero querés Fe 5 → sumás Fe-EDDHA aparte para los 2 ppm que faltan, sin mover Mn/Zn/B.' },
]

// ===================== CONVERSOR =====================
function ConversorTab() {
  // 1) Óxido → elemental
  const [oxIdx, setOxIdx] = useState(0)
  const [oxVal, setOxVal] = useState('15')
  const ox = CONV_OXIDO[oxIdx]
  const oxRes = oxVal ? +(+oxVal * ox.factor).toFixed(3) : null
  // 2) Concentración: base en ppm (mg/L). 1% = 10 g/L = 10000 ppm (w/v)
  const [concVal, setConcVal] = useState('1')
  const [concUnit, setConcUnit] = useState<'pct' | 'gl' | 'ppm'>('gl')
  const ppmBase = concVal ? (concUnit === 'pct' ? +concVal * 10000 : concUnit === 'gl' ? +concVal * 1000 : +concVal) : 0
  // 3) ppm ↔ meq/L
  const [ionElem, setIonElem] = useState('Ca')
  const [ionVal, setIonVal] = useState('40')
  const [ionDir, setIonDir] = useState<'ppm2meq' | 'meq2ppm'>('ppm2meq')
  const ionRes = ionVal ? (ionDir === 'ppm2meq' ? ppmAmeq(+ionVal, ionElem) : meqAppm(+ionVal, ionElem)) : null
  // 4) unidades
  const [g, setG] = useState('100'); const [ml, setMl] = useState('4')

  const box = 'bg-white/[0.04] border border-white/[0.07] rounded-xl px-2.5 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 text-[16px] sm:text-[14px] text-[#ececf1] tabular-nums'
  const res = (v: React.ReactNode) => <span className="text-[15px] tabular-nums font-bold text-[#d9f99d]">{v}</span>

  return (
    <div className="space-y-3">
      <p className="px-1 pt-2 text-[15px] font-semibold text-[#ececf1]">Para leer etiquetas y análisis</p>
      {/* 1) Óxido → elemental */}
      <details className={`group ${card}`}>
        <summary className="flex items-center gap-2 min-h-[44px] cursor-pointer list-none [&::-webkit-details-marker]:hidden">
          <span className="flex-1 min-w-0"><span className="block text-[15px] font-semibold text-[#ececf1]">La etiqueta de una bolsa (NPK)</span><span className="block text-[13px] text-[#8a8a9c]">«0-52-34» no es 52 de fósforo real: acá se pasa</span></span>
          <ChevronDown className="w-4 h-4 text-[#8a8a9c] transition-transform group-open:rotate-180" />
        </summary>
        <div className="pt-3">
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-[12px] text-[#a6a6b5]">Valor (%)<input type="text" inputMode="decimal" value={oxVal} onChange={e => setOxVal(e.target.value.replace(',', '.'))} className={`${box} w-20 mt-0.5 block`} /></label>
          <label className="text-[12px] text-[#a6a6b5]">Forma<select value={oxIdx} onChange={e => setOxIdx(+e.target.value)} className={`${box} mt-0.5 block`}>{CONV_OXIDO.map((o, i) => <option key={i} value={i}>{o.de} → {o.a}</option>)}</select></label>
          <span className="text-[#8a8a9c] pb-1.5">=</span>
          <div className="pb-1">{res(oxRes != null ? `${oxRes} % ${ox.a}` : '—')}</div>
        </div>
        <p className="text-[12px] text-[#8a8a9c] mt-1.5">{ox.nota}. Factor ×{ox.factor}. Ej: una etiqueta 0-15-25 → P {(+15 * 0.4364).toFixed(1)}% · K {(+25 * 0.8301).toFixed(1)}%.</p>
        </div>
      </details>

      {/* 2) Concentración */}
      <details className={`group ${card}`}>
        <summary className="flex items-center gap-2 min-h-[44px] cursor-pointer list-none [&::-webkit-details-marker]:hidden">
          <span className="flex-1 min-w-0"><span className="block text-[15px] font-semibold text-[#ececf1]">Porcentaje, gramos por litro y ppm</span><span className="block text-[13px] text-[#8a8a9c]">Pasar de una unidad a otra</span></span>
          <ChevronDown className="w-4 h-4 text-[#8a8a9c] transition-transform group-open:rotate-180" />
        </summary>
        <div className="pt-3">
        <div className="flex flex-wrap items-end gap-2 mb-2">
          <label className="text-[12px] text-[#a6a6b5]">Valor<input type="text" inputMode="decimal" value={concVal} onChange={e => setConcVal(e.target.value.replace(',', '.'))} className={`${box} w-24 mt-0.5 block`} /></label>
          <label className="text-[12px] text-[#a6a6b5]">Unidad<select value={concUnit} onChange={e => setConcUnit(e.target.value as typeof concUnit)} className={`${box} mt-0.5 block`}><option value="pct">%  (w/v)</option><option value="gl">g/L</option><option value="ppm">ppm (mg/L)</option></select></label>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div className="bg-white/[0.04] border border-white/[0.07] rounded-xl px-3 py-2"><p className="text-[12px] text-[#8a8a9c]">%</p>{res(+(ppmBase / 10000).toFixed(4))}</div>
          <div className="bg-white/[0.04] border border-white/[0.07] rounded-xl px-3 py-2"><p className="text-[12px] text-[#8a8a9c]">g/L</p>{res(+(ppmBase / 1000).toFixed(3))}</div>
          <div className="bg-white/[0.04] border border-white/[0.07] rounded-xl px-3 py-2"><p className="text-[12px] text-[#8a8a9c]">ppm (mg/L)</p>{res(+ppmBase.toFixed(1))}</div>
        </div>
        <p className="text-[12px] text-[#8a8a9c] mt-1.5">1% = 10 g/L = 10.000 ppm (asume solución acuosa, densidad ~1).</p>
        </div>
      </details>

      {/* 3) ppm ↔ meq */}
      <details className={`group ${card}`}>
        <summary className="flex items-center gap-2 min-h-[44px] cursor-pointer list-none [&::-webkit-details-marker]:hidden">
          <span className="flex-1 min-w-0"><span className="block text-[15px] font-semibold text-[#ececf1]">Análisis en meq/L</span><span className="block text-[13px] text-[#8a8a9c]">Algunos laboratorios informan así el agua</span></span>
          <ChevronDown className="w-4 h-4 text-[#8a8a9c] transition-transform group-open:rotate-180" />
        </summary>
        <div className="pt-3">
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-[12px] text-[#a6a6b5]">Valor<input type="text" inputMode="decimal" value={ionVal} onChange={e => setIonVal(e.target.value.replace(',', '.'))} className={`${box} w-20 mt-0.5 block`} /></label>
          <label className="text-[12px] text-[#a6a6b5]">Dirección<select value={ionDir} onChange={e => setIonDir(e.target.value as typeof ionDir)} className={`${box} mt-0.5 block`}><option value="ppm2meq">ppm → meq/L</option><option value="meq2ppm">meq/L → ppm</option></select></label>
          <label className="text-[12px] text-[#a6a6b5]">Elemento<select value={ionElem} onChange={e => setIonElem(e.target.value)} className={`${box} mt-0.5 block`}>{Object.keys(PESO_EQ).map(k => <option key={k} value={k}>{k}</option>)}</select></label>
          <span className="text-[#8a8a9c] pb-1.5">=</span>
          <div className="pb-1">{res(ionRes != null ? `${ionRes} ${ionDir === 'ppm2meq' ? 'meq/L' : 'ppm'}` : '—')}</div>
        </div>
        <p className="text-[12px] text-[#8a8a9c] mt-1.5">Peso equivalente {ionElem} = {PESO_EQ[ionElem]} g/eq. Útil para leer dureza/bases de un análisis de agua.</p>
        </div>
      </details>

      {/* 4) Unidades */}
      <details className={`group ${card}`}>
        <summary className="flex items-center gap-2 min-h-[44px] cursor-pointer list-none [&::-webkit-details-marker]:hidden">
          <span className="flex-1 min-w-0"><span className="block text-[15px] font-semibold text-[#ececf1]">Productos importados</span><span className="block text-[13px] text-[#8a8a9c]">Onzas y mL por galón</span></span>
          <ChevronDown className="w-4 h-4 text-[#8a8a9c] transition-transform group-open:rotate-180" />
        </summary>
        <div className="pt-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex items-end gap-2">
            <label className="text-[12px] text-[#a6a6b5]">gramos<input type="text" inputMode="decimal" value={g} onChange={e => setG(e.target.value.replace(',', '.'))} className={`${box} w-20 mt-0.5 block`} /></label>
            <span className="text-[#8a8a9c] pb-1.5">=</span>
            <div className="pb-1">{res(g ? `${(+g / 28.3495).toFixed(2)} oz` : '—')}</div>
          </div>
          <div className="flex items-end gap-2">
            <label className="text-[12px] text-[#a6a6b5]">mL por galón (US)<input type="text" inputMode="decimal" value={ml} onChange={e => setMl(e.target.value.replace(',', '.'))} className={`${box} w-20 mt-0.5 block`} /></label>
            <span className="text-[#8a8a9c] pb-1.5">=</span>
            <div className="pb-1">{res(ml ? `${(+ml / 3.78541).toFixed(2)} mL/L` : '—')}</div>
          </div>
        </div>
        <p className="text-[12px] text-[#8a8a9c] mt-1.5">1 oz = 28.35 g · 1 galón US = 3.785 L. Ej: una etiqueta yanqui "4 mL/gal" = {(4 / 3.78541).toFixed(2)} mL/L.</p>
        </div>
      </details>
    </div>
  )
}

function AyudaTab({ irA }: { irA: (s: SubTab) => void }) {
  return (
    <div className="space-y-3">
      <div className={`${card} space-y-3`}>
        <Encabezado icono={Lightbulb} color="#facc15" titulo="Cómo se usa"
          sub="Arma recetas de fertilizante desde cero o copiando una marca, con sales sueltas que salen mucho más baratas." />
        <button type="button" onClick={() => irA('calc')}
          className="w-full flex items-center justify-center gap-1.5 min-h-[48px] rounded-xl text-[14px] font-semibold bg-gradient-to-b from-[#bef264] to-[#a3e635] text-[#0a0a0f] hover:brightness-105 transition">
          <Calculator className="w-4 h-4" /> Empezar a calcular
        </button>
      </div>

      <Plegable icono={BookOpen} titulo="Paso a paso" resumen={`${GUIA_PASOS.length} pasos, de la etapa a la balanza`} abierto>
        <ol className="space-y-3 pt-2">
          {GUIA_PASOS.map(p => (
            <li key={p.n} className="flex gap-3">
              <span className="w-7 h-7 flex-shrink-0 rounded-full bg-[#a3e635]/15 text-[#a3e635] text-[14px] font-bold flex items-center justify-center">{p.n}</span>
              <span className="min-w-0">
                <span className="block text-[14px] font-semibold text-[#ececf1]">{p.t}</span>
                <span className="block text-[13px] text-[#a6a6b5] leading-relaxed">{p.d}</span>
                <span className="block text-[13px] text-[#a3e635]/90 leading-snug mt-1">Por ejemplo: {p.ej.replace(/^Ej(emplo)?:\s*/i, '')}</span>
              </span>
            </li>
          ))}
        </ol>
      </Plegable>

      <Plegable icono={HelpCircle} titulo="Para qué sirve cada pestaña" resumen={`${GUIA_PESTANAS.length} herramientas`}>
        <ul className="space-y-1 pt-1">
          {GUIA_PESTANAS.map(t => {
            const Icon = t.icon
            return (
              <li key={t.t} className="flex gap-3 py-2 border-b border-white/[0.05] last:border-0">
                <Icon className="w-4 h-4 flex-shrink-0 mt-0.5 text-[#a3e635]" strokeWidth={1.8} />
                <span className="min-w-0">
                  <span className="block text-[14px] font-semibold text-[#ececf1]">{t.t}</span>
                  <span className="block text-[13px] text-[#a6a6b5] leading-relaxed">{t.d}</span>
                </span>
              </li>
            )
          })}
        </ul>
      </Plegable>

      <Plegable icono={FlaskConical} titulo="Diccionario en criollo" resumen={`${GUIA_CONCEPTOS.length} palabras que aparecen en la app`}>
        <dl className="space-y-1 pt-1">
          {GUIA_CONCEPTOS.map(c => (
            <div key={c.t} className="py-2 border-b border-white/[0.05] last:border-0">
              <dt className="text-[14px] font-semibold text-[#ececf1]">{c.t}</dt>
              <dd className="text-[13px] text-[#a6a6b5] leading-relaxed">{c.d}</dd>
              <dd className="text-[13px] text-[#a3e635]/90 leading-snug mt-0.5">{c.ej}</dd>
            </div>
          ))}
        </dl>
      </Plegable>
    </div>
  )
}

function RatiosTab({ ratios, res, costo, proveedores, irA }: { ratios: Ratios; res: Resultado; costo: CostoResultado; proveedores: Proveedor[]; irA: (s: SubTab) => void }) {
  // proveedores por sal con su $/kg → elegir con cuál presupuestar cada sal
  const provPorSal = useMemo(() => {
    const m: Record<string, { id: string; nombre: string; kg: number | null; star: boolean }[]> = {}
    for (const p of proveedores) (m[p.sal_id] ??= []).push({ id: p.id, nombre: p.nombre_local, kg: precioPorKg(p.precio, p.unidad), star: !!p.elegido })
    return m
  }, [proveedores])
  const [provElegido, setProvElegido] = useState<Record<string, string>>({})
  const gPorL = (salId: string) => res.dosis.find(d => d.sal.id === salId)?.gramosPorL ?? 0
  const detalleCosto = costo.detalle.map(d => {
    const provs = provPorSal[d.sal.id] ?? []
    const sel = provElegido[d.sal.id]
    let kg = d.sal.costoKg ?? null
    if (sel && sel !== 'ref') { const p = provs.find(x => x.id === sel); if (p && p.kg != null) kg = p.kg }
    const cst = kg != null ? +(gPorL(d.sal.id) / 1000 * kg).toFixed(2) : d.costo
    return { sal: d.sal, costo: cst, provs, sel: sel ?? 'ref' }
  })
  const totalCosto = +detalleCosto.reduce((a, b) => a + b.costo, 0).toFixed(2)
  const N = nTotal(res.ppmLogrado)
  const P = res.ppmLogrado.P ?? 0, K = res.ppmLogrado.K ?? 0
  const npk = P > 0 ? `${(N / P).toFixed(1)} : 1 : ${(K / P).toFixed(1)}` : '—'
  const bal = calcularBalanceIonico(res.ppmLogrado, res.dosis)
  const desbAbs = Math.abs(bal.desbalancePct)
  const corregir = desbAbs <= 5
    ? 'Receta balanceada: las cargas cierran. No hay nada que corregir. ✓'
    : bal.desbalancePct > 5
      ? 'Sobran cationes (+). Cómo corregir: sumá una fuente de sulfato (Epsom, sulfato de K) o nitrato, o bajá un poco el K/Ca/Mg. Si usás bicarbonato de K, gluconato o silicato, un pequeño exceso es normal (su anión no es nutriente).'
      : 'Sobran aniones (–). Cómo corregir: bajá los sulfatos/fosfatos, o subí un catión (más K con nitrato de K, o Ca con nitrato de calcio).'
  const balColor = desbAbs <= 5 ? '#a3e635' : desbAbs <= 12 ? '#facc15' : '#ff8a7a'
  const phInfo = { sube: { t: 'pH tiende a SUBIR', c: '#7dd3fc', d: 'Domina el nitrato (la planta libera OH⁻). Normal; corregí bajando con ácido.' },
    estable: { t: 'pH ESTABLE', c: '#a3e635', d: 'Relación NH₄:NO₃ equilibrada. Poca deriva.' },
    baja: { t: 'pH tiende a BAJAR', c: '#fca5a5', d: 'Mucho amonio (la planta libera H⁺). Ojo en coco, puede acidificar la rizósfera.' } }[bal.tendenciaPh]
  const catMax = Math.max(bal.cationesMeq, bal.anionesMeq, 0.001)
  const redundancias = detectarQuelatosRedundantes(res.dosis)
  const conPrecio = detalleCosto.filter(d => d.costo > 0).length
  const NOMBRE_RATIO: Record<string, string> = { 'N:K': 'Nitrógeno / potasio', 'K:Ca': 'Potasio / calcio', 'Ca:Mg': 'Calcio / magnesio', 'K:Mg': 'Potasio / magnesio', 'NO3:NH4': 'Nitrato / amonio' }
  const phPlano = { sube: 'El pH del riego va a tender a subir: es normal, se corrige con ácido.', estable: 'El pH del riego se va a mantener estable.', baja: 'El pH del riego va a tender a bajar: hay mucho amonio, ojo en coco.' }[bal.tendenciaPh]
  return (
    <div className="space-y-3">
    {redundancias.length > 0 && (
      <div className="rounded-3xl border border-[#facc15]/30 bg-[#facc15]/[0.06] p-4">
        <div className="flex items-center gap-2 mb-1.5">
          <AlertTriangle className="w-4 h-4 text-[#facc15]" strokeWidth={1.8} />
          <h3 className="font-semibold text-[15px] text-[#facc15]">Hay micros repetidos</h3>
        </div>
        <ul className="space-y-1.5">
          {redundancias.map(r => (
            <li key={r.elemento} className="text-[13px] text-[#d4d4dd] leading-snug">
              <b className="text-[#facc15]">{r.label}:</b> {r.sugerencia}
              <span className="text-[#8a8a9c]"> ({r.fuentes.join(' + ')})</span>
            </li>
          ))}
        </ul>
      </div>
    )}

    {/* ── Cuánto sale ─────────────────────────────────────────── */}
    <div className={card}>
      <div className="flex items-start gap-3">
        <span className="w-9 h-9 rounded-xl bg-[#a3e635]/10 border border-[#a3e635]/20 flex items-center justify-center flex-shrink-0">
          <DollarSign className="w-4 h-4 text-[#bef264]" strokeWidth={1.8} />
        </span>
        <div className="flex-1 min-w-0">
          <h3 className="font-display font-semibold text-[17px] text-[#ececf1] leading-tight">Cuánto sale la receta</h3>
          <p className="text-[13px] text-[#8a8a9c] leading-snug mt-0.5">La de «Calcular», con el precio que tenga cargado cada sal.</p>
        </div>
      </div>

      {conPrecio === 0 ? (
        <button type="button" onClick={() => irA('proveedores')}
          className="mt-3 w-full flex items-center gap-2 text-left rounded-xl bg-[#facc15]/[0.06] border border-[#facc15]/20 px-3 py-3 min-h-[44px] hover:border-[#facc15]/40 transition-colors">
          <Store className="w-4 h-4 text-[#facc15] flex-shrink-0" strokeWidth={1.8} />
          <span className="text-[13px] text-[#d4d4dd] flex-1">Ninguna sal tiene precio todavía. <span className="text-[#facc15]">Cargá dónde las comprás</span> y acá te aparece cuánto sale.</span>
        </button>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-[#a3e635]/[0.07] border border-[#a3e635]/20 px-3 py-2.5">
            <p className="text-[12px] text-[#a6a6b5]">Por litro</p>
            <p className="text-[22px] font-bold tabular-nums text-[#d9f99d] leading-tight">${totalCosto.toLocaleString('es-AR')}</p>
          </div>
          <div className="rounded-xl bg-white/[0.03] border border-white/[0.09] px-3 py-2.5">
            <p className="text-[12px] text-[#a6a6b5]">Por 100 litros</p>
            <p className="text-[22px] font-bold tabular-nums text-[#ececf1] leading-tight">${Math.round(totalCosto * 100).toLocaleString('es-AR')}</p>
          </div>
        </div>
      )}

      {/* Sin ningún precio, la lista era doce renglones de «sin precio». */}
      {conPrecio > 0 && (
        <ul className="mt-3 divide-y divide-white/[0.06] rounded-2xl border border-white/[0.07] bg-white/[0.02] overflow-hidden">
          {detalleCosto.map(d => (
            <li key={d.sal.id} className="px-3 py-2 min-h-[48px] flex items-center gap-2 flex-wrap">
              <span className="text-[14px] text-[#d4d4dd] flex-1 min-w-[140px] leading-snug">{d.sal.nombre}</span>
              <span className={`text-[14px] tabular-nums ${d.costo > 0 ? 'text-[#ececf1] font-semibold' : 'text-[#8a8a9c]'}`}>{d.costo > 0 ? `$${d.costo}/L` : 'sin precio'}</span>
              {d.provs.length > 1 && (
                <select value={d.sel} onChange={e => setProvElegido(prev => ({ ...prev, [d.sal.id]: e.target.value }))}
                  aria-label={`Con qué proveedor calcular ${d.sal.nombre}`}
                  className="w-full bg-white/[0.04] border border-white/[0.09] rounded-lg text-[16px] sm:text-[13px] text-[#a6a6b5] px-2 min-h-[40px] focus:border-[#a3e635]/40 outline-none">
                  <option value="ref">Proveedor de referencia</option>
                  {d.provs.map(p => <option key={p.id} value={p.id}>{p.nombre}{p.kg != null ? ` ($${p.kg}/kg)` : ' (sin precio)'}</option>)}
                </select>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>

    {/* ── ¿Está bien armada? ──────────────────────────────────── */}
    <div className={card}>
      <div className="flex items-center gap-3">
        <span className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 border" style={{ background: `${balColor}14`, borderColor: `${balColor}40` }}>
          <Scale className="w-4 h-4" style={{ color: balColor }} strokeWidth={1.8} />
        </span>
        <div className="flex-1 min-w-0">
          <h3 className="font-display font-semibold text-[17px] text-[#ececf1] leading-tight">¿Está bien armada?</h3>
          <p className="text-[14px] font-semibold" style={{ color: balColor }}>{desbAbs <= 5 ? 'Sí, la mezcla cierra' : desbAbs <= 12 ? 'Casi: tiene un leve desbalance' : 'No: está desbalanceada'}</p>
        </div>
      </div>
      <p className="mt-3 text-[13px] text-[#c4c4d0] leading-relaxed">{desbAbs <= 5 ? 'No hay nada que corregir.' : corregir}</p>
      <p className="mt-1.5 text-[13px] leading-relaxed" style={{ color: phInfo.c }}>{phPlano}</p>

      <details className="group mt-3 rounded-2xl border border-white/[0.07] bg-white/[0.02]">
        <summary className="flex items-center gap-2 px-3 min-h-[44px] cursor-pointer list-none [&::-webkit-details-marker]:hidden text-[13px] text-[#a6a6b5]">
          <span className="flex-1">Ver el detalle de cargas</span>
          <ChevronDown className="w-4 h-4 text-[#8a8a9c] transition-transform group-open:rotate-180" />
        </summary>
        <div className="px-3 pb-3 space-y-2">
          {([['Cargas positivas', bal.cationesMeq, bal.detalle.cationes, '#a78bfa'], ['Cargas negativas', bal.anionesMeq, bal.detalle.aniones, '#7dd3fc']] as const).map(([lbl, tot, items, col]) => (
            <div key={lbl}>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[13px] text-[#a6a6b5]">{lbl}</span>
                <span className="text-[13px] tabular-nums font-semibold" style={{ color: col }}>{tot} mEq/L</span>
              </div>
              <div className="flex h-5 rounded overflow-hidden bg-white/[0.04]" style={{ width: `${(tot / catMax) * 100}%`, minWidth: '30%' }}>
                {items.map((it, i) => (
                  <div key={it.k} className="flex items-center justify-center text-[12px] text-[#0a0a0f] font-semibold" title={`${it.k}: ${it.meq} mEq/L`}
                    style={{ flex: it.meq, background: col, opacity: 1 - i * 0.14, borderRight: '1px solid #0a0a0f' }}>
                    {it.meq >= tot * 0.12 ? it.k : ''}
                  </div>
                ))}
              </div>
            </div>
          ))}
          <p className="text-[13px] text-[#8a8a9c] leading-relaxed">Diferencia {bal.desbalancePct > 0 ? '+' : ''}{bal.desbalancePct}% (hasta 5% está bien) · amonio {bal.nh4Pct}% del nitrógeno.</p>
        </div>
      </details>
    </div>

    {/* ── Proporciones, plegadas ──────────────────────────────── */}
    <details className="group rounded-3xl bg-[#111118] border border-white/[0.07] overflow-hidden">
      <summary className="flex items-center gap-3 px-4 min-h-[56px] cursor-pointer list-none [&::-webkit-details-marker]:hidden">
        <span className="w-8 h-8 rounded-xl bg-white/[0.04] border border-white/[0.07] flex items-center justify-center flex-shrink-0">
          <Scale className="w-4 h-4 text-[#a3e635]" strokeWidth={1.8} />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-[15px] font-semibold text-[#ececf1]">Proporciones entre nutrientes</span>
          <span className="block text-[13px] text-[#8a8a9c] tabular-nums">N : P : K = {npk}</span>
        </span>
        <ChevronDown className="w-4 h-4 text-[#8a8a9c] transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t border-white/[0.07] px-4 py-3 space-y-3">
        <p className="text-[13px] text-[#8a8a9c] leading-relaxed">Si un nutriente está muy alto al lado de otro, la planta absorbe menos del segundo aunque esté.</p>
        <ul className="space-y-2.5">
          {Object.entries(ratios).filter(([k]) => k !== 'N:P:K').map(([k, v]) => {
            const info = RATIO_INFO[k]
            return (
              <li key={k}>
                <div className="flex items-baseline gap-2">
                  <span className="text-[14px] text-[#d4d4dd] flex-1">{NOMBRE_RATIO[k] ?? k}</span>
                  <span className="text-[16px] tabular-nums font-bold text-[#ececf1]">{(v as number) || '—'}</span>
                </div>
                {info && <p className="text-[13px] text-[#8a8a9c] leading-snug">Ideal {info.ideal}. {info.desc}</p>}
              </li>
            )
          })}
        </ul>
      </div>
    </details>
    </div>
  )
}

// ===================== CLONAR MARCA =====================
function ClonarTab({ productos, onUsar, irA }: { productos: Sal[]; onUsar: (p: Perfil, salId: string) => void; irA: (s: SubTab) => void }) {
  const [id, setId] = useState(productos[0]?.id ?? '')
  const [dosis, setDosis] = useState(DOSIS_REC[productos[0]?.id ?? ''] ?? 3)
  function elegirProducto(nuevoId: string) {
    setId(nuevoId)
    setDosis(DOSIS_REC[nuevoId] ?? 3) // autocompleta la dosis recomendada de esa marca
  }
  const prod = productos.find(p => p.id === id)
  const doseGL = prod?.liquido ? dosis * (prod.densidad ?? 1.1) : dosis
  const perfil = prod ? perfilDesdeProducto(prod, doseGL) : {}
  const marcas = [...new Set(productos.map(marcaDe))]
  const esAditivo = !!prod && Object.keys(perfil).length === 0
  // Tipo de aditivo → a qué herramienta mandar (no se clona con sales: no aporta nutrientes)
  const esEnraizante = !!prod && (/iba|radics/i.test(prod.id) || /IBA/i.test(prod.formula ?? ''))
  const esSanitizante = !!prod && (/hocl|cleanse/i.test(prod.id) || /HOCl/i.test(prod.formula ?? ''))

  return (
    <div className="space-y-3">
      <div className={`${card} space-y-3`}>
        <Encabezado icono={Copy} titulo="Copiar una marca"
          sub="Elegí el producto y la dosis que usás: la app arma la misma mezcla con sales sueltas, mucho más barata." />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="text-[13px] text-[#a6a6b5]">Producto
            <select value={id} onChange={e => elegirProducto(e.target.value)} className={`${inp} mt-1 min-h-[44px]`}>
              {marcas.map(m => (
                <optgroup key={m} label={m}>
                  {productos.filter(p => marcaDe(p) === m).map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="text-[13px] text-[#a6a6b5]">Dosis por litro de agua
            <span className="mt-1 flex items-center rounded-xl border border-white/[0.09] bg-white/[0.04] pr-3">
              <NumField value={dosis} onChange={setDosis} min={0} className="w-full bg-transparent px-3 min-h-[44px] text-[16px] text-[#ececf1] tabular-nums outline-none" />
              <span className="text-[13px] text-[#8a8a9c]">{prod?.liquido ? 'mL' : 'g'}</span>
            </span>
            {DOSIS_REC[id] != null && <span className="block text-[12px] text-[#8a8a9c] mt-1">La marca recomienda {DOSIS_REC[id]} {prod?.liquido ? 'mL' : 'g'}</span>}
          </label>
        </div>
        {prod && (
          <>
            <div className="rounded-2xl bg-white/[0.03] border border-white/[0.07] p-3">
              <p className="text-[13px] text-[#a6a6b5] mb-2">Lo que aporta a esa dosis (ppm)</p>
              <div className="flex flex-wrap gap-1.5">
                {ELEMENTOS.filter(e => (perfil[e.key] ?? 0) > 0).map(e => (
                  <span key={e.key} className="text-[13px] tabular-nums px-2 py-0.5 rounded-full bg-[#111118] border border-white/[0.07] text-[#d4d4dd]">
                    {e.key} {perfil[e.key]}
                  </span>
                ))}
                {esAditivo && <span className="text-[13px] text-[#8a8a9c]">Este producto no aporta nutrientes (es un aditivo): no se clona con sales.</span>}
              </div>
            </div>
            {esAditivo ? (
              // Los aditivos (hormona de enraizado, sanitizante) NO se clonan con sales: se mandan a su herramienta propia.
              <div className="mt-3 rounded-2xl bg-[#111118] border border-[#463a66]/50 p-3">
                {esEnraizante ? (
                  <>
                    <p className="text-[14px] text-[#d4d4dd] mb-2"><b className="text-[#d9f99d]">{prod.nombre}</b> es una <b>hormona de enraizado</b> (IBA), no un nutriente. Para hacerlo casero usá la calculadora de gel dedicada:</p>
                    <button onClick={() => irA('enraizado')} className="flex items-center gap-1.5 px-3 min-h-[44px] rounded-xl text-[14px] font-semibold bg-gradient-to-b from-[#bef264] to-[#a3e635] border border-transparent text-[#0a0a0f] hover:brightness-105">
                      <Sprout className="w-3.5 h-3.5" /> Ir a Gel de enraizado
                    </button>
                  </>
                ) : esSanitizante ? (
                  <>
                    <p className="text-[14px] text-[#d4d4dd]"><b className="text-[#d9f99d]">{prod.nombre}</b> es un <b>sanitizante (HOCl)</b>, no un nutriente. Se clona con el generador de HOCl en polvo — calculá la dilución acá:</p>
                    <HoclDilucionCalc />
                  </>
                ) : (
                  <p className="text-[14px] text-[#d4d4dd]">Es un aditivo/estabilizante: no se clona con sales porque no aporta nutrientes. Mirá su ficha en <b>Sustancias</b> o la pestaña <b>Estabilizantes</b>.</p>
                )}
              </div>
            ) : (
              <>
                <button onClick={() => onUsar(perfil, prod.id)}
                  className="w-full flex items-center justify-center gap-1.5 min-h-[48px] rounded-xl text-[14px] font-semibold bg-gradient-to-b from-[#bef264] to-[#a3e635] text-[#0a0a0f] hover:brightness-105">
                  <Copy className="w-4 h-4" /> Copiarla en «Calcular»
                </button>
                <p className="text-[13px] text-[#8a8a9c] leading-snug">
                  Si la marca viene en varias partes (A y B), copiá cada una por separado.
                </p>
              </>
            )}
          </>
        )}
      </div>
    </div>
  )
}

// ===================== ESTABILIZANTES =====================

const fmtPesos = (n: number) => (Math.round(n) < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('es-AR')
/**
 * Pesos con la precisión que haga falta: el costo de un litro de riego hecho
 * con sales puede ser de centavos, y redondeado a entero se lee "$0", o sea
 * gratis. Se muestran decimales sólo cuando el número es chico.
 */
const fmtPesosFinos = (n: number) => {
  const dec = n >= 100 ? 0 : n >= 10 ? 1 : 2
  return `$${n.toLocaleString('es-AR', { minimumFractionDigits: dec, maximumFractionDigits: dec })}`
}
/** Redondeo legible: 12.500 L, 340 L, 8,5 L. */
const fmtNum = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: n < 10 ? 1 : 0 })

/**
 * Línea de "de dónde lo saco y cuánto sale" para una sustancia: proveedor,
 * envase, precio del envase, para cuántos litros alcanza y qué cuesta lo que
 * va en este bidón. Cuando no hay proveedor cargado lo dice, en vez de mostrar
 * un precio inventado.
 */
function FilaProveedor({ costo, volumen }: { costo: CostoSustancia; volumen: number }) {
  const { proveedor, envase, precioEnvase, porUnidadBase, rindeL, costoEnBidon } = costo
  if (!proveedor) {
    return (
      <p className="mt-1.5 text-[12px] text-[#8a8a9c]">Sin proveedor: cargalo en «Proveedores» y acá aparece el precio.</p>
    )
  }
  const esLiquido = envase?.endsWith('L') || envase?.endsWith('ml')
  return (
    <div className="mt-1.5 pt-1.5 border-t border-white/[0.07] flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[12px]">
      <span className="text-[#a6a6b5]">{proveedor.nombre_local}</span>
      {envase && precioEnvase != null && (
        <span className="text-[#c4c4d0]">
          {envase} <span className="text-[#8a8a9c]">·</span> <b className="tabular-nums">{fmtPesos(precioEnvase)}</b>
        </span>
      )}
      {porUnidadBase != null && (
        <span className="text-[#8a8a9c] tabular-nums">
          {fmtPesos(Math.round(porUnidadBase))}/{esLiquido ? 'L' : 'kg'}
        </span>
      )}
      {rindeL != null && (
        <span className="text-[#d9f99d]">
          rinde <b className="tabular-nums">{fmtNum(rindeL)} L</b> de concentrado
        </span>
      )}
      {costoEnBidon != null && (
        <span className="text-[#8a8a9c]">
          en tu bidón de {volumen} L: <b className="tabular-nums text-[#a6a6b5]">{fmtPesos(Math.round(costoEnBidon))}</b>
        </span>
      )}
    </div>
  )
}
function EstabilizantesTab({ dosis }: { dosis: ResultadoSal[] }) {
  const [volumen, setVolumen] = useState(5)
  const rec = recomendarEstabilizantes(dosis, volumen)
  // Proveedores para mostrar, en cada aditivo, de dónde sale y cuánto cuesta.
  // Si falla, la pestaña sigue andando sin los precios.
  const [provs, setProvs] = useState<Proveedor[]>([])
  useEffect(() => { proveedoresService.list().then(setProvs).catch(() => {}) }, [])
  return (
    <div className="space-y-3">
      <div className={`${card} space-y-3`}>
        <Encabezado icono={ShieldCheck} titulo="Que el concentrado no se corte"
          sub="Qué agregarle a las botellas para que no se pongan turbias, no tiren polvo al fondo y no críen hongos." />
        <label className="block text-[13px] text-[#a6a6b5]">Tamaño de la botella
          <span className="mt-1 flex items-center rounded-xl border border-white/[0.09] bg-white/[0.04] pr-3">
            <NumField value={volumen} onChange={setVolumen} min={0.1} className="w-full bg-transparent px-3 min-h-[44px] text-[16px] text-[#ececf1] tabular-nums outline-none" />
            <span className="text-[13px] text-[#8a8a9c]">L</span>
          </span>
        </label>
      </div>

      {(['esencial', 'opcional'] as const).map(nivel => {
        const lista = rec.aditivos.filter(x => x.info.nivel === nivel)
        if (lista.length === 0) return null
        return (
          <section key={nivel} className="rounded-3xl bg-[#111118] border border-white/[0.07] overflow-hidden">
            <p className="px-4 pt-3 pb-2 text-[14px] font-semibold" style={{ color: nivel === 'esencial' ? '#d9f99d' : '#a6a6b5' }}>
              {nivel === 'esencial' ? 'Hay que ponerlos' : 'Opcionales'} <span className="text-[#8a8a9c] font-normal">· {lista.length}</span>
            </p>
            <ul className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
              {lista.map(({ info, cantidad }) => {
                const u = info.unidad === 'ml' ? 'mL' : 'g'
                const c = costoDeAditivo(info, provs, volumen)
                return (
                  <li key={info.id} className="px-4 py-3">
                    <div className="flex items-baseline gap-2">
                      <span className="text-[15px] font-semibold text-[#ececf1] flex-1 min-w-0">{info.nombre}</span>
                      <span className="text-[17px] tabular-nums font-bold text-[#d9f99d] flex-shrink-0">{cantidad != null ? `${cantidad} ${u}` : info.dosis}</span>
                    </div>
                    <p className="text-[13px] text-[#a6a6b5] leading-snug mt-1">{info.porque}</p>
                    <p className="text-[12px] text-[#8a8a9c] mt-0.5">{info.funcion} · dosis {info.dosis}</p>
                    <FilaProveedor costo={c} volumen={volumen} />
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}

      <Plegable icono={ShieldCheck} titulo="Reglas para tu receta" resumen={`${rec.reglas.length} cuidados al preparar las botellas`}>
        <ul className="space-y-2 pt-2">
          {rec.reglas.map((r, i) => (
            <li key={i} className="flex items-start gap-2 text-[14px] text-[#d4d4dd] leading-snug">
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#a3e635] flex-shrink-0" />{r}
            </li>
          ))}
        </ul>
      </Plegable>

      {rec.aditivos.some(x => x.info.nivel === 'evitar') && (
        <Plegable icono={AlertTriangle} titulo="Qué no usar" resumen="Productos que parecen servir pero hacen daño" tono="aviso">
          <ul className="space-y-3 pt-2">
            {rec.aditivos.filter(x => x.info.nivel === 'evitar').map(({ info }) => (
              <li key={info.id}>
                <p className="text-[14px] font-semibold text-[#ff8a7a]">{info.nombre}</p>
                <p className="text-[13px] text-[#a6a6b5] leading-snug">{info.porque}</p>
              </li>
            ))}
          </ul>
        </Plegable>
      )}

      <p className="px-1 text-[13px] text-[#8a8a9c] leading-snug">
        Las cantidades son para {volumen} L de concentrado. Los precios salen del proveedor marcado con estrella en «Proveedores».
      </p>
    </div>
  )
}

// ===================== AJUSTE DE pH =====================
function PHTab({ agua }: { agua: Perfil }) {
  const [alcActual, setAlcActual] = useState(100)
  const [alcObjetivo, setAlcObjetivo] = useState(40)
  const [volumen, setVolumen] = useState(100)
  const [agenteId, setAgenteId] = useState('h3po4')
  const subir = alcObjetivo > alcActual
  const agentes = AGENTES_PH.filter(a => (subir ? a.tipo === 'base' : a.tipo === 'acido'))
  const agente = AGENTES_PH.find(a => a.id === agenteId) ?? agentes[0]
  const valido = agente && agente.tipo === (subir ? 'base' : 'acido')
  const ag = valido ? agente : agentes[0]
  const r = ag ? calcularAjustePH(alcActual, alcObjetivo, volumen, ag) : null

  const campo = (label: string, ayuda: string, value: number, set: (n: number) => void, min: number, unidad: string) => (
    <label className="block text-[13px] text-[#a6a6b5]">{label}
      <span className="mt-1 flex items-center rounded-xl border border-white/[0.09] bg-white/[0.04] pr-3">
        <NumField value={value} onChange={set} min={min} className="w-full bg-transparent px-3 min-h-[44px] text-[16px] text-[#ececf1] tabular-nums outline-none" />
        <span className="text-[13px] text-[#8a8a9c] whitespace-nowrap">{unidad}</span>
      </span>
      <span className="block text-[12px] text-[#8a8a9c] mt-1 leading-snug">{ayuda}</span>
    </label>
  )
  return (
    <div className="space-y-3">
      <div className={`${card} space-y-3`}>
        <div className="flex items-start gap-3">
          <span className="w-9 h-9 rounded-xl bg-[#7dd3fc]/10 border border-[#7dd3fc]/20 flex items-center justify-center flex-shrink-0">
            <Droplet className="w-4 h-4 text-[#7dd3fc]" strokeWidth={1.8} />
          </span>
          <div className="flex-1 min-w-0">
            <h3 className="font-display font-semibold text-[17px] text-[#ececf1] leading-tight">Cuánto ácido poner</h3>
            <p className="text-[13px] text-[#8a8a9c] leading-snug mt-0.5">Para dejar el riego entre pH 5,8 y 6,2 (coco).</p>
          </div>
        </div>

        {/* Si en «Agua» no cargaste análisis, se asume ósmosis. */}
        {!Object.values(agua).some(v => (v ?? 0) > 0) && <div className="flex items-start gap-2 rounded-xl bg-[#a3e635]/[0.06] border border-[#a3e635]/20 px-3 py-2.5">
          <Droplets className="w-4 h-4 text-[#a3e635] flex-shrink-0 mt-0.5" strokeWidth={1.8} />
          <p className="text-[13px] text-[#d4d4dd] leading-snug">Con agua de <b>ósmosis</b> casi no hace falta: ajustá con unas gotas y medí. Esto sirve para agua de canilla o de pozo.</p>
        </div>}

        <div className="grid grid-cols-2 gap-x-2 gap-y-3">
          {campo('Dureza de tu agua', 'Alcalinidad, con kit de acuario o análisis', alcActual, setAlcActual, 0, 'ppm')}
          {campo('A cuánto la querés dejar', 'Para coco, entre 30 y 40', alcObjetivo, setAlcObjetivo, 0, 'ppm')}
          {campo('Litros del tanque', '', volumen, setVolumen, 0.1, 'L')}
          <label className="block text-[13px] text-[#a6a6b5]">{subir ? 'Con qué subirlo' : 'Con qué ácido'}
            <select value={ag?.id} onChange={e => setAgenteId(e.target.value)} className={`${inp} mt-1 min-h-[44px]`}>
              {agentes.map(a => <option key={a.id} value={a.id}>{a.nombre}</option>)}
            </select>
          </label>
        </div>
      </div>

      {r && ag && (
        <div className="rounded-3xl p-4 border border-[#a3e635]/30 bg-[#a3e635]/[0.07]">
          <p className="text-[13px] text-[#bef264]">{subir ? 'Para subir el pH, poné' : 'Para bajar el pH, poné'}</p>
          <p className="font-display font-bold tabular-nums leading-tight text-[#d9f99d] text-[34px] mt-1">
            {r.cantidad} <span className="text-[16px] font-semibold opacity-80">{r.unidad}</span>
          </p>
          <p className="text-[14px] text-[#d4d4dd] mt-1">de {ag.nombre} en {volumen} L</p>
          {ag.nota && <p className="text-[13px] text-[#a6a6b5] mt-2 leading-snug">{ag.nota}</p>}
        </div>
      )}

      <p className="flex items-start gap-2 px-1 text-[13px] text-[#8a8a9c] leading-snug">
        <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0 text-[#facc15]" strokeWidth={1.8} />
        Es un estimado: agregá de a poco, revolvé y medí con el lápiz antes de regar.
      </p>
    </div>
  )
}

// ===================== COMPARAR =====================
function CompararTab({ guardados, perfilActual, comerciales }: {
  guardados: PerfilGuardado[]
  perfilActual: Perfil
  comerciales: Sal[]
}) {
  // Lo que se compara casi siempre es "mi receta contra el producto de marca",
  // así que el lado A arranca en el perfil que está cargado en la calculadora.
  const [a, setA] = useState('__actual__')
  const [b, setB] = useState('')
  const [dosis, setDosis] = useState(4)

  const perfilDeOpcion = (id: string): { nombre: string; perfil: Perfil } | null => {
    if (!id) return null
    if (id === '__actual__') return { nombre: 'Mi receta (calculadora)', perfil: perfilActual }
    if (id.startsWith('c:')) {
      const prod = comerciales.find(s => s.id === id.slice(2))
      return prod ? { nombre: `${prod.nombre} · ${dosis} mL/L`, perfil: perfilDesdeProducto(prod, dosis) } : null
    }
    const g = guardados.find(x => x.id === id)
    return g ? { nombre: g.nombre, perfil: g.perfil as Perfil } : null
  }

  const pa = perfilDeOpcion(a)
  const pb = perfilDeOpcion(b)
  const hayComercial = b.startsWith('c:') || a.startsWith('c:')
  const ecOf = (p?: Perfil) => p ? ecAprox(p as Record<ElementKey, number>) : 0

  const opciones = (
    <>
      <option value="__actual__">Mi receta (calculadora)</option>
      {comerciales.length > 0 && (
        <optgroup label="Productos comerciales">
          {comerciales.map(s => <option key={s.id} value={`c:${s.id}`}>{s.nombre}</option>)}
        </optgroup>
      )}
      {guardados.length > 0 && (
        <optgroup label="Mis perfiles guardados">
          {guardados.map(g => <option key={g.id} value={g.id}>{g.nombre}</option>)}
        </optgroup>
      )}
    </>
  )

  // Qué tan cerca está el clon del original (solo con los que aportan algo).
  const elementos = ELEMENTOS.filter(e => (pa?.perfil[e.key] ?? 0) > 0 || (pb?.perfil[e.key] ?? 0) > 0)
  const desvios = pa && pb ? elementos.map(e => {
    const va = pa.perfil[e.key] ?? 0, vb = pb.perfil[e.key] ?? 0
    return vb > 0 ? Math.abs(va - vb) / vb * 100 : (va > 0 ? 100 : 0)
  }) : []
  const desvioMedio = desvios.length ? desvios.reduce((s, d) => s + d, 0) / desvios.length : null

  return (
    <div className="space-y-3">
      <div className={`${card} space-y-3`}>
        <Encabezado icono={GitCompare} titulo="Comparar dos recetas"
          sub="Nutriente por nutriente. Lo típico: tu receta contra la marca que querés copiar." />

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <label className="block">
            <span className="text-[13px] text-[#c4b5fd] font-medium">Una</span>
            <select value={a} onChange={e => setA(e.target.value)} className={`${inp} mt-1 min-h-[44px]`}>
              {opciones}
            </select>
          </label>
          <label className="block">
            <span className="text-[13px] text-[#a3e635] font-medium">Contra esta</span>
            <select value={b} onChange={e => setB(e.target.value)} className={`${inp} mt-1 min-h-[44px]`}>
              <option value="">Elegí una…</option>
              {opciones}
            </select>
          </label>
        </div>

        {hayComercial && (
          <label className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] text-[#a6a6b5]">Dosis de la marca, por litro</span>
            <NumField value={dosis} onChange={setDosis} min={0} className={`${inp} w-24 min-h-[44px]`} />
            <span className="text-[13px] text-[#8a8a9c]">mL o g</span>
          </label>
        )}
      </div>

      {pa && pb && (
        <>
          {desvioMedio != null && (
            <div className={card}>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="text-[12px] text-[#8a8a9c] font-medium">Qué tan parecidas son</span>
                <span className="font-display font-bold text-[22px] tabular-nums leading-none"
                  style={{ color: desvioMedio <= 10 ? '#bef264' : desvioMedio <= 25 ? '#fbbf24' : '#ff8a7a' }}>
                  {desvioMedio.toFixed(0)}%
                </span>
                <span className="text-[13px] text-[#8a8a9c]">de desvío promedio</span>
              </div>
              <p className="mt-1.5 text-[13px] text-[#8a8a9a]">
                {desvioMedio <= 10
                  ? 'Muy parecidas: el clon le pega al original.'
                  : desvioMedio <= 25
                    ? 'Se parecen, pero hay nutrientes con diferencia. Mirá las filas en rojo o azul.'
                    : 'Bastante distintas. Mirá las filas con más diferencia.'}
              </p>
            </div>
          )}

          <div className="rounded-3xl bg-[#111118] border border-white/[0.07] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] min-w-[420px]">
                <thead><tr className="border-b border-white/[0.07]">
                  <th className="px-3 py-2 text-left text-[12px] text-[#8a8a9c] font-medium">Elemento</th>
                  <th className="px-3 py-2 text-right text-[12px] text-[#a78bfa] font-medium">{pa.nombre}</th>
                  <th className="px-3 py-2 text-right text-[12px] text-[#a3e635] font-medium">{pb.nombre}</th>
                  <th className="px-3 py-2 text-right text-[12px] text-[#8a8a9c] font-medium">Diferencia</th>
                </tr></thead>
                <tbody>
                  <tr className="border-b border-white/[0.07] bg-white/[0.04]">
                    <td className="px-3 py-1.5 font-medium text-[#d4d4dd]">EC aprox</td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-[#c4b5fd]">{ecOf(pa.perfil)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-[#d9f99d]">{ecOf(pb.perfil)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-[#8a8a9c]">{(ecOf(pb.perfil) - ecOf(pa.perfil)).toFixed(2)}</td>
                  </tr>
                  {elementos.map(e => {
                    const va = pa.perfil[e.key] ?? 0, vb = pb.perfil[e.key] ?? 0
                    const d = +(vb - va).toFixed(2)
                    const pctDesvio = vb > 0 ? Math.abs(d) / vb * 100 : (va > 0 ? 100 : 0)
                    return (
                      <tr key={e.key} className="border-b border-white/[0.07] last:border-0">
                        <td className="px-3 py-1.5 font-medium text-[#d4d4dd]">{e.label}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums text-[#a6a6b5]">{va || '—'}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums text-[#a6a6b5]">{vb || '—'}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums"
                          style={{ color: pctDesvio <= 10 ? '#8a8a9c' : d > 0 ? '#60a5fa' : '#ff8a7a' }}>
                          {d > 0 ? '+' : ''}{d || '—'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <p className="px-3 py-2 text-[12px] text-[#8a8a9c] border-t border-white/[0.07]">
              Rojo: a la segunda le falta. Azul: le sobra. Gris: casi igual (menos del 10%).
            </p>
          </div>
        </>
      )}

      {!pb && (
        <p className="text-[14px] text-[#8a8a9c] py-6 text-center">Elegí arriba contra qué querés comparar.</p>
      )}
    </div>
  )
}
