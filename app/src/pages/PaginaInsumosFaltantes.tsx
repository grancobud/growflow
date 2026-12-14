// PaginaInsumosFaltantes — lista de compras de sales/insumos que hay que reponer.
// Carga tipo Proveedores (dropdown de sal del catálogo) + cantidad, prioridad, nota.
// Persiste en Supabase (tabla insumos_faltantes vía faltantesService).

import { useDialogo } from '../lib/useDialogo'
import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { toast } from 'sonner'
import {
  ShoppingCart, Plus, Trash2, Check, Loader2, RefreshCw, PackageX, Upload, ExternalLink, Pencil, Wallet, X as XIcon,
} from 'lucide-react'
import {
  faltantesService, backfillThumbs,
  type InsumoFaltante, type Prioridad,
} from '../lib/nutrientes'
import { procesarImagen, thumbDesdeDataUrl } from '../lib/imagen'
import { btnPrimario, cabecera, tituloPantalla, bajadaPantalla } from '../lib/ui'

// text-[16px] en mobile: evita el zoom automático de iOS Safari al enfocar un input.
// Alto fijo en celular: input y select tienen alturas nativas distintas, y
// «Cantidad» y «Unidad» van lado a lado — quedaban desparejos por 3 px.
const inputCls = 'w-full h-[46px] sm:h-auto px-3 py-2.5 sm:py-2 rounded-xl bg-[#0c0c12] border border-white/[0.09] text-[16px] sm:text-[14px] text-[#ececf1] placeholder-[#8a8a9c] focus:outline-none focus:border-[#a3e635]/60 transition-colors'
const labelCls = 'block text-[12px] text-[#8a8a9c] font-medium mb-1'

const UNIDADES = ['kg', 'g', 'L', 'mL', 'u'] as const

const COLOR_PRIORIDAD: Record<Prioridad, { label: string; text: string; bg: string; border: string }> = {
  alta:  { label: 'ALTA',  text: '#ff8a7a', bg: 'rgba(122,40,32,0.18)', border: '#7a2820' },
  media: { label: 'MEDIA', text: '#fbbf24', bg: 'rgba(245,158,11,0.12)', border: '#5a4a20' },
  baja:  { label: 'BAJA',  text: '#8f8f9f', bg: 'rgba(180,180,200,0.06)', border: '#2a2a3a' },
}
const ORDEN_PRIORIDAD: Record<Prioridad, number> = { alta: 0, media: 1, baja: 2 }
// Una prioridad que no este en el mapa va al final, en vez de dar NaN y
// desordenar la lista entera.
const ordenPrioridad = (p: string) => ORDEN_PRIORIDAD[p as Prioridad] ?? 9

// Las mismas que usa la tabla de vida util de Econometria: de ahi sale en
// cuantos meses se amortiza cada equipo.
const CATEGORIAS_FALTANTE = ['Iluminacion', 'Climatizacion', 'Riego', 'Medicion', 'Herramienta', 'CO2', 'Sustrato', 'Fertilizante', 'Sanidad', 'Otro'] as const

export default function PaginaInsumosFaltantes() {
  const [faltantes, setFaltantes] = useState<InsumoFaltante[]>([])
  const [cargando, setCargando] = useState(true)
  const [detalle, setDetalle] = useState<InsumoFaltante | null>(null)
  const refDetalle = useDialogo(() => setDetalle(null), !!detalle)

  // form
  const [nombre, setNombre] = useState('')
  const [cantidad, setCantidad] = useState('')
  const [unidad, setUnidad] = useState<string>('kg')
  const [prioridad, setPrioridad] = useState<Prioridad>('media')
  // Definen cuanto pesa el item sobre el ciclo en Econometria: el equipo se
  // amortiza segun su categoria y solo lo consumible cae entero.
  const [categoria, setCategoria] = useState('')
  const [claseCosto, setClaseCosto] = useState<'capex' | 'consumible' | 'gasto'>('capex')
  const [nota, setNota] = useState('')
  const [precio, setPrecio] = useState('')
  const [link, setLink] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)

  // Foto: `preview` es lo que se ve en el form (la miniatura alcanza).
  // `foto` distingue los 3 casos al guardar: undefined = sin cambios,
  // null = el usuario la quitó, objeto = subió una nueva.
  const [preview, setPreview] = useState('')
  const [foto, setFoto] = useState<{ imagen: string; thumb: string } | null | undefined>(undefined)

  // Foto grande de la ficha: se pide on-demand, no viaja en el listado.
  const [detalleImg, setDetalleImg] = useState<string | null>(null)
  const [cargandoImg, setCargandoImg] = useState(false)

  const onImagen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; if (!f) return
    if (f.size > 12_000_000) { toast.error('Imagen muy grande (máx 12 MB)'); return }
    try {
      const r = await procesarImagen(f)   // redimensiona: la foto de celular entraba entera
      setFoto(r); setPreview(r.thumb)
    } catch { toast.error('No se pudo procesar la imagen') }
  }

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      setFaltantes(await faltantesService.list())
    } catch (err) {
      toast.error(`Error cargando faltantes: ${(err as Error).message}`)
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => { cargar() }, [cargar])

  // Miniaturas faltantes (filas anteriores a `imagen_thumb`): se generan una sola
  // vez, en segundo plano, y van apareciendo en la lista a medida que se guardan.
  // El ref evita relanzarlo: cada thumb guardado muta `faltantes` y volvería a entrar.
  const backfillCorrido = useRef(false)
  useEffect(() => {
    if (backfillCorrido.current) return
    if (!faltantes.some(f => f.tiene_imagen && !f.imagen_thumb)) return
    backfillCorrido.current = true
    backfillThumbs('insumos_faltantes', faltantes, thumbDesdeDataUrl, (id, thumb) => {
      setFaltantes(prev => prev.map(f => f.id === id ? { ...f, imagen_thumb: thumb } : f))
    })
  }, [faltantes])

  // La foto grande de la ficha se pide sólo al abrirla.
  useEffect(() => {
    if (!detalle) { setDetalleImg(null); return }
    let vigente = true
    setCargandoImg(true); setDetalleImg(null)
    faltantesService.getImagen(detalle.id)
      .then(img => { if (vigente) setDetalleImg(img) })
      .catch(() => { /* se queda con la miniatura */ })
      .finally(() => { if (vigente) setCargandoImg(false) })
    return () => { vigente = false }
  }, [detalle])

  const resetForm = () => {
    setEditId(null)
    setNombre(''); setCantidad(''); setNota(''); setPrioridad('media'); setCategoria(''); setClaseCosto('capex'); setUnidad('kg')
    setPrecio(''); setLink(''); setPreview(''); setFoto(undefined)
  }
  const editar = (f: InsumoFaltante) => {
    setEditId(f.id)
    setNombre(f.nombre)
    setCantidad(f.cantidad != null ? String(f.cantidad) : '')
    setUnidad(f.unidad ?? 'kg')
    setPrioridad(f.prioridad)
    setCategoria(f.categoria ?? '')
    setClaseCosto((f.clase_costo as 'capex' | 'consumible' | 'gasto') ?? 'capex')
    setNota(f.nota ?? '')
    setPrecio(f.precio != null ? String(f.precio) : '')
    setLink(f.link ?? '')
    setPreview(f.imagen_thumb ?? ''); setFoto(undefined)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const guardar = async () => {
    const nom = nombre.trim()
    if (!nom) { toast.error('Escribí el nombre del insumo'); return }
    setGuardando(true)
    const payload: Partial<InsumoFaltante> & { nombre: string; prioridad: Prioridad } = {
      nombre: nom,
      cantidad: cantidad.trim() === '' ? null : parseFloat(cantidad.replace(',', '.')),
      unidad, prioridad, nota: nota.trim() || null,
      categoria: categoria || null, clase_costo: claseCosto,
      precio: precio.trim() === '' ? null : parseFloat(precio.replace(',', '.')),
      link: link.trim() || null,
    }
    // Sólo tocamos la foto si cambió: al editar no la traemos, así que
    // omitirla deja la que ya estaba guardada.
    if (foto !== undefined) {
      payload.imagen = foto?.imagen ?? null
      payload.imagen_thumb = foto?.thumb ?? null
    }
    try {
      if (editId) {
        await faltantesService.actualizar(editId, payload)
        toast.success('Insumo actualizado')
      } else {
        await faltantesService.crear({ sal_id: null, comprado: false, ...payload })
        toast.success(`"${nom}" agregado a la lista`)
      }
      resetForm()
      await cargar()
    } catch (err) { toast.error(`Error: ${(err as Error).message}`) }
    finally { setGuardando(false) }
  }

  const toggleComprado = async (f: InsumoFaltante) => {
    try { await faltantesService.actualizar(f.id, { comprado: !f.comprado }); cargar() }
    catch (err) { toast.error(`Error: ${(err as Error).message}`) }
  }
  const borrar = async (f: InsumoFaltante) => {
    try { await faltantesService.eliminar(f.id); toast.success('Insumo quitado'); cargar() }
    catch (err) { toast.error(`Error: ${(err as Error).message}`) }
  }

  const subtotal = (f: InsumoFaltante) => (f.precio ?? 0) * (f.cantidad ?? 1)

  // Mismo criterio que el desglose: pendientes primero y por costo (mayor arriba),
  // así la lista y el desglose van en el mismo orden.
  const ordenados = useMemo(() => [...faltantes].sort((a, b) => {
    if (!!a.comprado !== !!b.comprado) return a.comprado ? 1 : -1 // pendientes primero
    const s = subtotal(b) - subtotal(a)
    if (s !== 0) return s
    const p = ordenPrioridad(a.prioridad) - ordenPrioridad(b.prioridad)
    if (p !== 0) return p
    return (b.creado_en ?? '').localeCompare(a.creado_en ?? '')
  }), [faltantes])

  const pendientes = faltantes.filter(f => !f.comprado).length
  const totalPendiente = faltantes.filter(f => !f.comprado).reduce((a, f) => a + subtotal(f), 0)
  const totalComprado = faltantes.filter(f => f.comprado).reduce((a, f) => a + subtotal(f), 0)

  return (
    <div className="flex-1 overflow-y-auto bg-[#0a0a0f] text-[#d4d4dd] font-sans">
      <div className={cabecera}>
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          <div className="min-w-0 flex-1 basis-[200px]">
            <h1 className={tituloPantalla}>Insumos faltantes</h1>
            <div className={bajadaPantalla}>
              {pendientes} pendiente{pendientes !== 1 ? 's' : ''}
              {totalComprado > 0 && <span className="text-[#8a8a9c]"> · comprado ${totalComprado.toLocaleString('es-AR')}</span>}
            </div>
          </div>
          <div className="flex-1 sm:flex-none flex items-center gap-2 rounded-xl border border-[#a3e635]/30 bg-[#a3e635]/10 px-3 py-1.5 min-h-[44px]" title="Presupuesto de lo que falta comprar (precio × cantidad)">
            <Wallet className="w-4 h-4 text-[#bef264] flex-shrink-0" />
            <div className="leading-none sm:text-right min-w-0">
              <div className="text-[12px] text-[#8a8a9c]">Presupuesto</div>
              <div className="text-[13px] sm:text-[15px] font-display font-bold text-[#d9f99d] tabular-nums mt-0.5 truncate">${totalPendiente.toLocaleString('es-AR')}</div>
            </div>
          </div>
          <button onClick={cargar} className="p-2 sm:p-1.5 min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.06] transition-colors text-[#a6a6b5] flex-shrink-0" title="Refrescar" aria-label="Refrescar">
            <RefreshCw className={`w-4 h-4 sm:w-3.5 sm:h-3.5 ${cargando ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="px-3 sm:px-6 py-4 sm:py-5 pb-20 space-y-4">
        {/* Form de alta — arriba de todo */}
        <div className="rounded-3xl bg-[#111118] border border-white/[0.07] p-3 sm:p-4">
          <div className="flex items-center gap-2 mb-3">
            {editId ? <Pencil className="w-3.5 h-3.5 text-[#bef264]" /> : <ShoppingCart className="w-3.5 h-3.5 text-[#bef264]" />}
            <h3 className="font-display font-semibold text-[16px] text-[#ececf1]">{editId ? 'Editar insumo' : 'Agregar insumo faltante'}</h3>
            {editId && <button onClick={resetForm} className="ml-auto text-[12px] text-[#a6a6b5] hover:text-[#ececf1] underline">Cancelar</button>}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className={labelCls}>Nombre del insumo *</label>
              <input className={inputCls} placeholder="ej. maceta 11L, cinta de riego, guantes, malla…" value={nombre}
                onChange={e => setNombre(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') guardar() }} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className={labelCls}>Cantidad</label><input type="number" inputMode="decimal" className={inputCls} placeholder="5" value={cantidad} onChange={e => setCantidad(e.target.value)} /></div>
              <div><label className={labelCls}>Unidad</label>
                <select className={inputCls} value={unidad} onChange={e => setUnidad(e.target.value)}>
                  {UNIDADES.map(u => <option key={u} value={u}>{u}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className={labelCls}>Prioridad</label>
              <select className={inputCls} value={prioridad} onChange={e => setPrioridad(e.target.value as Prioridad)}>
                <option value="alta">Alta</option>
                <option value="media">Media</option>
                <option value="baja">Baja</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Categoría</label>
              <select className={inputCls} value={categoria} onChange={e => setCategoria(e.target.value)}>
                <option value="">Sin categoría</option>
                {CATEGORIAS_FALTANTE.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Cómo pesa en el costo</label>
              <select className={inputCls} value={claseCosto} onChange={e => setClaseCosto(e.target.value as 'capex' | 'consumible' | 'gasto')}>
                <option value="capex">Equipo — se amortiza</option>
                <option value="consumible">Consumible — cae en el ciclo</option>
                <option value="gasto">Pago único — no se amortiza</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Precio estimado (ARS)</label>
              <input type="number" inputMode="decimal" className={inputCls} placeholder="ej. 27596" value={precio} onChange={e => setPrecio(e.target.value)} />
            </div>
            <div>
              <label className={labelCls}>Link de compra</label>
              <input className={inputCls} placeholder="ej. mercadolibre.com.ar/…" value={link} onChange={e => setLink(e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>Nota</label>
              <input className={inputCls} placeholder="ej. conseguir en Pura Química, mínimo 5 kg…" value={nota} onChange={e => setNota(e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>Foto (etiqueta / precio)</label>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.06] hover:border-[#a3e635]/30 transition-colors text-[13px] text-[#a6a6b5] hover:text-[#ececf1] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /> {preview ? 'Cambiar foto' : 'Subir'}
                  <input type="file" accept="image/*" onChange={onImagen} className="hidden" />
                </label>
                {preview && <img src={preview} alt="" className="w-9 h-9 rounded object-cover border border-white/[0.07]" />}
                {preview && <button type="button" onClick={() => { setFoto(null); setPreview('') }} className="text-[12px] text-[#8a8a9c] hover:text-[#ff8a7a] underline">quitar</button>}
              </div>
            </div>
          </div>
          <button onClick={guardar} disabled={guardando} className={`${btnPrimario} mt-3 w-full sm:w-auto justify-center`}>
            {guardando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : editId ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />} {editId ? 'Guardar cambios' : 'Agregar a la lista'}
          </button>
        </div>

        {/* Dos columnas: desglose al costado + lista */}
        <div className="grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] gap-4 items-start">

        {/* Desglose del presupuesto — % que representa cada insumo del total */}
        {totalPendiente > 0 && (
          <div className="ct-page-scroll order-2 lg:order-1 lg:sticky lg:top-20 rounded-3xl bg-[#111118] border border-white/[0.07] overflow-hidden lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
            <div className="sticky top-0 bg-[#111118] px-4 py-3 border-b border-white/[0.07] flex items-center gap-2">
              <Wallet className="w-3.5 h-3.5 text-[#bef264]" />
              <h3 className="font-display font-semibold text-[17px] text-[#ececf1]">Desglose</h3>
              <span className="ml-auto text-[13px] font-bold text-[#d9f99d] tabular-nums">${totalPendiente.toLocaleString('es-AR')}</span>
            </div>
            <ul className="divide-y divide-white/[0.09]">
              {faltantes.filter(f => !f.comprado && subtotal(f) > 0)
                .sort((a, b) => subtotal(b) - subtotal(a))
                .map(f => {
                  const st = subtotal(f)
                  const pct = (st / totalPendiente) * 100
                  return (
                    <li key={f.id} className="px-4 py-2.5 cursor-pointer hover:bg-white/[0.06]" onClick={() => setDetalle(f)}>
                      <div className="flex items-baseline gap-2">
                        <span className="text-[13px] text-[#ececf1] truncate flex-1">{f.nombre}</span>
                        <span className="text-[13px] font-semibold text-[#d9f99d] tabular-nums flex-shrink-0">${st.toLocaleString('es-AR')}</span>
                        <span className="text-[12px] font-medium text-[#c4b5fd] tabular-nums w-10 text-right flex-shrink-0">{pct.toFixed(1)}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#1c1c27] overflow-hidden mt-1.5">
                        <div className="h-full rounded-full bg-gradient-to-r from-[#4d7c0f] to-[#a3e635]" style={{ width: `${pct}%` }} />
                      </div>
                      {(f.cantidad != null && f.precio != null) && (
                        <div className="text-[12px] text-[#8a8a9c] mt-0.5 tabular-nums">
                          {f.cantidad.toLocaleString('es-AR')} {f.unidad ?? ''} × ${f.precio.toLocaleString('es-AR')}
                        </div>
                      )}
                    </li>
                  )
                })}
            </ul>
          </div>
        )}

        {/* Lista */}
        <div className={`order-1 lg:order-2 min-w-0 ${totalPendiente > 0 ? '' : 'lg:col-span-2'}`}>
        {cargando ? (
          <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-14 bg-[#111118] border border-white/[0.07] rounded-3xl animate-pulse" />)}</div>
        ) : ordenados.length === 0 ? (
          <div className="py-16 text-center">
            <div className="mx-auto w-11 h-11 rounded-full bg-[#1c1c27] border border-white/[0.09] flex items-center justify-center mb-3"><PackageX className="w-5 h-5 text-[#8a8a9c]" /></div>
            <div className="font-display font-semibold text-[#ececf1] text-[17px]">Sin insumos faltantes</div>
            <div className="mt-1 text-[13px] text-[#8a8a9c]">Cargá lo que necesites reponer y te queda la lista de compras.</div>
          </div>
        ) : (
          <ul className="space-y-2">
            {ordenados.map(f => {
              // Sin prioridad cargada cae en 'media': un dato incompleto no puede
              // romper el listado completo.
              const cp = COLOR_PRIORIDAD[f.prioridad] ?? COLOR_PRIORIDAD.media
              return (
                <li key={f.id} className={`rounded-3xl border p-4 flex items-start gap-3 transition-colors sm:min-h-[130px] ${f.comprado ? 'bg-white/[0.03] border-white/[0.09] opacity-60' : 'bg-[#111118] border-white/[0.07] hover:border-[#a3e635]/30'}`}>
                  {/* El cuadrito sigue midiendo 24 px, pero el área que responde
                      al dedo es de 44: el padding la agranda y el margen negativo
                      lo compensa para que no empuje al resto de la fila. */}
                  <button onClick={() => toggleComprado(f)}
                    className="p-2.5 -m-2.5 sm:p-0 sm:m-0 mt-0.5 flex items-start flex-shrink-0"
                    title={f.comprado ? 'Marcar como pendiente' : 'Marcar como comprado'}>
                    <span className={`w-6 h-6 sm:w-5 sm:h-5 rounded-lg border flex items-center justify-center transition-colors ${f.comprado ? 'bg-[#a3e635]/20 border-[#a3e635]/30 text-[#bef264]' : 'border-white/[0.09] text-transparent hover:border-[#a3e635]/30'}`}>
                      <Check className="w-3.5 h-3.5" />
                    </span>
                  </button>
                  {f.imagen_thumb && <img src={f.imagen_thumb} alt="" onClick={() => setDetalle(f)} className="w-11 h-11 rounded object-cover border border-white/[0.07] flex-shrink-0 self-start cursor-pointer hover:border-[#a3e635]/30" title="Ver ficha" />}
                  <div className="min-w-0 flex-1">
                    {/* Línea 1: nombre + prioridad */}
                    <div className="flex items-center gap-2 min-w-0">
                      <button onClick={() => setDetalle(f)} className={`font-display text-[15px] font-semibold truncate text-left min-w-0 hover:text-[#bef264] transition-colors ${f.comprado ? 'line-through text-[#8a8a9c]' : 'text-[#ececf1]'}`} title="Ver ficha">{f.nombre}</button>
                      <span className="text-[12px] font-semibold tracking-wide rounded-full px-2 py-0.5 border flex-shrink-0" style={{ color: cp.text, background: cp.bg, borderColor: cp.border }}>{cp.label}</span>
                    </div>
                    {/* Línea 2 (RESALTADA): cantidad · precio · link */}
                    <div className="flex items-center gap-2 flex-wrap mt-1">
                      {f.cantidad != null && (
                        <span className="text-[12px] font-medium text-[#c4b5fd] bg-[#8b5cf6]/10 border border-[#463a66] rounded-full px-2 py-0.5 tabular-nums">
                          {f.cantidad.toLocaleString('es-AR')} {f.unidad ?? ''}
                        </span>
                      )}
                      {f.precio != null && (
                        <span className="text-[13px] font-bold text-[#d9f99d] bg-[#a3e635]/10 border border-[#a3e635]/30 rounded-full px-2 py-0.5 tabular-nums">
                          ${f.precio.toLocaleString('es-AR')}
                        </span>
                      )}
                      {f.link && (
                        <a href={/^https?:\/\//.test(f.link) ? f.link : `https://${f.link}`} target="_blank" rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[12px] font-medium text-[#38bdf8] hover:text-[#7dd3fc] bg-[#38bdf8]/10 border border-[#1e3a4a] rounded-full px-2 py-0.5">
                          <ExternalLink className="w-3 h-3" /> Comprar
                        </a>
                      )}
                    </div>
                    {/* Descripción (segundo plano, resumida — ficha completa en el modal) */}
                    {f.nota && (
                      <div className="mt-1">
                        <p className="text-[13px] text-[#8a8a9c] leading-snug line-clamp-2 break-words">{f.nota}</p>
                        <button onClick={() => setDetalle(f)} className="text-[12px] text-[#38bdf8] hover:text-[#7dd3fc] mt-0.5">ver ficha</button>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col gap-1 flex-shrink-0">
                    <button onClick={() => editar(f)} className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] border border-white/[0.07] bg-white/[0.03] rounded-xl text-[#a6a6b5] hover:text-[#bef264] transition-colors" title="Editar" aria-label="Editar">
                      <Pencil className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                    </button>
                    <button onClick={() => borrar(f)} className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] border border-white/[0.07] bg-white/[0.03] rounded-xl text-[#a6a6b5] hover:text-[#ff8a7a] transition-colors" title="Quitar" aria-label="Quitar">
                      <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        </div>
        </div>
      </div>

      {detalle && (
        <div ref={refDetalle} className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70" onClick={() => setDetalle(null)} />
          <div className="ct-page-scroll relative w-full max-w-lg max-h-[90vh] max-h-[90dvh] overflow-y-auto overscroll-contain rounded-3xl bg-[#111118] border border-white/[0.09] shadow-2xl">
            <div className="sticky top-0 bg-[#111118] flex items-center justify-between px-5 py-3.5 border-b border-white/[0.07]">
              <h2 className="font-display font-semibold text-[17px] text-[#ececf1] truncate pr-2">{detalle.nombre}</h2>
              <button onClick={() => setDetalle(null)} className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] border border-white/[0.07] bg-white/[0.03] rounded-xl text-[#a6a6b5] hover:text-[#ececf1] flex-shrink-0" aria-label="Cerrar"><XIcon className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-4">
              {/* Mientras baja la foto grande mostramos la miniatura borrosa. */}
              {(detalleImg || detalle.imagen_thumb) && (
                <div className="relative">
                  <img src={detalleImg ?? detalle.imagen_thumb ?? ''} alt=""
                    className={`w-full max-h-72 object-contain rounded-xl border border-white/[0.07] bg-[#0a0a0f] transition-[filter] ${detalleImg ? '' : 'blur-sm'}`} />
                  {cargandoImg && (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <Loader2 className="w-5 h-5 animate-spin text-[#a3e635]" />
                    </div>
                  )}
                </div>
              )}
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[12px] font-semibold tracking-wide rounded-full px-2 py-0.5 border" style={{ color: (COLOR_PRIORIDAD[detalle.prioridad] ?? COLOR_PRIORIDAD.media).text, background: (COLOR_PRIORIDAD[detalle.prioridad] ?? COLOR_PRIORIDAD.media).bg, borderColor: (COLOR_PRIORIDAD[detalle.prioridad] ?? COLOR_PRIORIDAD.media).border }}>{(COLOR_PRIORIDAD[detalle.prioridad] ?? COLOR_PRIORIDAD.media).label}</span>
                {detalle.cantidad != null && <span className="text-[13px] font-medium text-[#c4b5fd] bg-[#8b5cf6]/10 border border-[#463a66] rounded-full px-2 py-0.5 tabular-nums">{detalle.cantidad.toLocaleString('es-AR')} {detalle.unidad ?? ''}</span>}
                {detalle.precio != null && <span className="text-[13px] font-bold text-[#d9f99d] bg-[#a3e635]/10 border border-[#a3e635]/30 rounded-full px-2 py-0.5 tabular-nums">${detalle.precio.toLocaleString('es-AR')}</span>}
              </div>
              {detalle.link && (
                <a href={/^https?:\/\//.test(detalle.link) ? detalle.link : `https://${detalle.link}`} target="_blank" rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#38bdf8] hover:text-[#7dd3fc] bg-[#38bdf8]/10 border border-[#1e3a4a] rounded-xl px-3 py-1.5">
                  <ExternalLink className="w-3.5 h-3.5" /> Ir a comprar
                </a>
              )}
              {detalle.nota && (
                <div>
                  <div className="text-[12px] text-[#8a8a9c] mb-1">Descripción / ficha</div>
                  <p className="text-[13px] text-[#c9c9d4] leading-relaxed whitespace-pre-wrap break-words">{detalle.nota}</p>
                </div>
              )}
              <div className="flex gap-2 pt-1">
                <button onClick={() => { const f = detalle; setDetalle(null); editar(f) }} className={`${btnPrimario} flex-1 justify-center`}>
                  <Pencil className="w-3.5 h-3.5" /> Editar
                </button>
                <button onClick={() => setDetalle(null)} className="flex-1 justify-center inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.06] transition-colors text-[13px] text-[#a6a6b5]">Cerrar</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
