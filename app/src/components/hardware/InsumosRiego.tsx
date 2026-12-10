// Insumos de Riego — catálogo tipo "Sustancias" del creador de fertilizantes.
// Reusa la capa de datos de Instalaciones (lib/instalaciones) scopeada al sistema "Riego":
// cada insumo tiene ofertas de proveedor con precio + imagen; la elegida vincula el precio.

import { useDialogo } from '../../lib/useDialogo'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Plus, ChevronDown, Star, Trash2, Pencil, ImagePlus, Loader2, X, Store } from 'lucide-react'
import {
  instalacionesService, type ItemInstalacion, type OfertaInstalacion, type ProveedorInstalacion,
  UNIDADES_INST,
} from '../../lib/instalaciones'

const SISTEMA = 'Riego'
const card = 'rounded-xl bg-[#111119] border border-white/[0.07] p-4 sm:p-5'
const inp = 'w-full bg-white/[0.04] border border-white/[0.07] rounded-lg px-2 py-1.5 text-[16px] sm:text-[14px] text-[#ececf1] focus:border-[#a3e635]/30 outline-none'
const btnIcono = 'flex items-center justify-center flex-shrink-0 min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 rounded-xl hover:bg-[#1f1f2b] transition-colors'

// Reescala una imagen a max 1000px y devuelve data URL JPEG (base64 liviano).
function comprimirImagen(file: File, max = 1000): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const escala = Math.min(1, max / Math.max(img.width, img.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(img.width * escala)
        canvas.height = Math.round(img.height * escala)
        const ctx = canvas.getContext('2d')
        if (!ctx) { reject(new Error('sin canvas')); return }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.8))
      }
      img.onerror = () => reject(new Error('imagen inválida'))
      img.src = reader.result as string
    }
    reader.onerror = () => reject(new Error('no se pudo leer'))
    reader.readAsDataURL(file)
  })
}

const fmt = (n: number | null | undefined) => n != null ? '$' + Number(n).toLocaleString('es-AR') : '—'

export default function InsumosRiego() {
  const [items, setItems] = useState<ItemInstalacion[]>([])
  const [provs, setProvs] = useState<ProveedorInstalacion[]>([])
  const [ofertas, setOfertas] = useState<Record<string, OfertaInstalacion[]>>({})
  const [abierto, setAbierto] = useState<string | null>(null)
  const [nuevoOpen, setNuevoOpen] = useState(false)
  const [verImg, setVerImg] = useState<string | null>(null)
  const refVerImg = useDialogo(() => setVerImg(null), !!verImg)
  const [editItem, setEditItem] = useState<string | null>(null)
  const [editOferta, setEditOferta] = useState<string | null>(null)
  const provNombre = useMemo(() => Object.fromEntries(provs.map(p => [p.id, p.nombre])), [provs])

  async function refrescarOfertas(itemId: string) {
    const of = await instalacionesService.getOfertas(itemId)
    setOfertas(o => ({ ...o, [itemId]: of }))
    setProvs(await instalacionesService.getProveedores())
  }

  async function cargar() {
    try {
      const [its, ps] = await Promise.all([instalacionesService.getItems(), instalacionesService.getProveedores()])
      setItems(its.filter(i => i.sistema === SISTEMA))
      setProvs(ps)
    } catch (e) { toast.error(String(e)) }
  }
  // Cargar al montar: los datos llegan de forma asincronica, no hay render en cadena.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { cargar() }, [])

  async function toggleFav(it: ItemInstalacion) {
    setItems(xs => xs.map(x => x.id === it.id ? { ...x, favorito: !x.favorito } : x))
    try { await instalacionesService.actualizarItem(it.id, { favorito: !it.favorito }) }
    catch (e) { toast.error(String(e)); cargar() }
  }

  async function toggle(id: string) {
    if (abierto === id) { setAbierto(null); return }
    setAbierto(id)
    if (!ofertas[id]) {
      try { setOfertas(o => ({ ...o, [id]: [] })); const of = await instalacionesService.getOfertas(id); setOfertas(o => ({ ...o, [id]: of })) }
      catch (e) { toast.error(String(e)) }
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <p className="text-[13px] text-[#a6a6b5]">Insumos de riego · {items.length}</p>
        <div className="flex-1" />
        <button onClick={() => setNuevoOpen(v => !v)} className="flex items-center justify-center gap-1 text-[12px] bg-[#7dd3fc]/15 border border-[#7dd3fc]/30 text-[#7dd3fc] rounded-lg px-2 py-2 min-h-[44px] sm:min-h-[40px] sm:py-1 hover:bg-[#7dd3fc]/25">
          <Plus className="w-3.5 h-3.5" /> Nuevo insumo
        </button>
      </div>

      {nuevoOpen && <FormItem onListo={() => { setNuevoOpen(false); cargar() }} />}

      {items.length === 0 && !nuevoOpen && (
        <p className="text-[13px] text-[#8a8a9c] py-6 text-center">Todavía no cargaste insumos de riego. Tocá «Nuevo insumo».</p>
      )}

      {items.map(it => (
        <div key={it.id} className={card}>
          <div className="w-full flex items-center gap-2.5">
            <button title={it.favorito ? 'Quitar de elegidos' : 'Marcar como elegido'} onClick={() => toggleFav(it)} className="flex-shrink-0">
              <Star className="w-4 h-4" fill={it.favorito ? '#facc15' : 'none'} stroke={it.favorito ? '#facc15' : '#8a8a9c'} />
            </button>
            <button onClick={() => toggle(it.id)} className="flex-1 flex items-center gap-3 text-left min-w-0">
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-display font-semibold text-[#ececf1] truncate">{it.nombre}</p>
                <p className="text-[12px] text-[#8a8a9c]">{[it.marca, it.modelo, it.specs].filter(Boolean).join(' · ') || 'Sin datos'}</p>
              </div>
              <span className="text-[13px] tabular-nums font-bold text-[#d9f99d]">{fmt(it.precio)}{it.unidad ? <span className="text-[12px] text-[#8a8a9c]"> /{it.unidad}</span> : null}</span>
              <ChevronDown className={`w-4 h-4 text-[#8a8a9c] transition-transform ${abierto === it.id ? 'rotate-180' : ''}`} />
            </button>
          </div>

          {abierto === it.id && (
            <div className="mt-3 pt-3 border-t border-white/[0.07] space-y-2">
              {editItem === it.id
                ? <FormItem item={it} onListo={() => { setEditItem(null); cargar() }} onCancelar={() => setEditItem(null)} />
                : (ofertas[it.id] ?? []).map(o => (
                  editOferta === o.id ? (
                    <FormOferta key={o.id} itemId={it.id} provs={provs} oferta={o} onCancelar={() => setEditOferta(null)}
                      onListo={async () => { setEditOferta(null); await refrescarOfertas(it.id); cargar() }} />
                  ) : (
                    <div key={o.id} className="flex items-center gap-2 bg-white/[0.04] border border-white/[0.07] rounded-xl p-2">
                      {o.imagen
                        ? <button onClick={() => setVerImg(o.imagen!)} className="flex-shrink-0"><img src={o.imagen} alt="" className="w-12 h-12 rounded-xl object-cover border border-white/[0.09]" /></button>
                        : <div className="w-12 h-12 rounded-xl bg-[#111118] border border-white/[0.09] flex items-center justify-center flex-shrink-0"><Store className="w-4 h-4 text-[#3a3a4a]" /></div>}
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] text-[#d4d4dd] truncate">{o.proveedor_id ? provNombre[o.proveedor_id] ?? 'Proveedor' : 'Proveedor'}</p>
                        <p className="text-[12px] text-[#8a8a9c] truncate">{[o.presentacion, o.nota].filter(Boolean).join(' · ')}</p>
                      </div>
                      <span className="text-[13px] tabular-nums font-bold text-[#ececf1]">{fmt(o.precio)}</span>
                      <button title="Usar este precio" className={btnIcono} onClick={async () => { await instalacionesService.elegirOferta(o.id, it.id, o.precio ?? null, o.proveedor_id ?? null); await cargar(); }}>
                        <Star className="w-4 h-4" fill={o.elegido ? '#facc15' : 'none'} stroke={o.elegido ? '#facc15' : '#8a8a9c'} />
                      </button>
                      <button title="Editar proveedor" aria-label="Editar proveedor" className={btnIcono} onClick={() => setEditOferta(o.id)}>
                        <Pencil className="w-3.5 h-3.5 text-[#8a8a9c]" />
                      </button>
                      <button title="Eliminar" aria-label="Eliminar proveedor" className={btnIcono} onClick={async () => {
                        if (!confirm(`¿Borrar el precio de ${o.proveedor_id ? provNombre[o.proveedor_id] ?? 'este proveedor' : 'este proveedor'}?`)) return
                        await instalacionesService.eliminarOferta(o.id)
                        setOfertas(x => ({ ...x, [it.id]: x[it.id].filter(y => y.id !== o.id) }))
                        if (o.elegido) cargar()  // el insumo se queda sin precio elegido
                      }}>
                        <Trash2 className="w-3.5 h-3.5 text-[#ff8a7a]" />
                      </button>
                    </div>
                  )
                ))}
              {editItem !== it.id && <>
                {!editOferta && <FormOferta itemId={it.id} provs={provs} onListo={() => refrescarOfertas(it.id)} />}
                <div className="flex items-center gap-3 pt-1">
                  <button onClick={() => setEditItem(it.id)} className="flex items-center gap-1 text-[12px] text-[#7dd3fc] hover:underline py-2 min-h-[44px] sm:min-h-0">
                    <Pencil className="w-3 h-3" /> Editar ficha
                  </button>
                  <button onClick={async () => { if (confirm(`¿Eliminar "${it.nombre}" y sus precios de proveedor?`)) { await instalacionesService.eliminarItem(it.id); cargar() } }}
                    className="flex items-center gap-1 text-[12px] text-[#ff8a7a] hover:underline py-2 min-h-[44px] sm:min-h-0">
                    <Trash2 className="w-3 h-3" /> Eliminar insumo
                  </button>
                </div>
              </>}
            </div>
          )}
        </div>
      ))}

      {verImg && (
        <div ref={refVerImg} className="fixed inset-0 z-50 bg-black/80 flex flex-col items-center justify-center gap-4 p-6" onClick={() => setVerImg(null)}>
          <img src={verImg} alt="" className="max-w-full max-h-[80vh] rounded-xl" />
          <button onClick={() => setVerImg(null)} aria-label="Cerrar" className="absolute top-4 right-4 min-h-[44px] min-w-[44px] flex items-center justify-center text-white"><X className="w-6 h-6" /></button>
          <button onClick={() => setVerImg(null)} className="px-5 min-h-[44px] rounded-xl border border-white/20 text-white text-[14px]">Cerrar</button>
        </div>
      )}
    </div>
  )
}

// Sirve para alta y para edición: con `item` actualiza esa ficha, sin él crea una nueva.
function FormItem({ item, onListo, onCancelar }: { item?: ItemInstalacion; onListo: () => void; onCancelar?: () => void }) {
  const [f, setF] = useState({
    nombre: item?.nombre ?? '', marca: item?.marca ?? '', modelo: item?.modelo ?? '',
    unidad: item?.unidad ?? 'u', specs: item?.specs ?? '', url: item?.url ?? '',
  })
  const set = (k: string, v: string) => setF(p => ({ ...p, [k]: v }))
  const guardar = async () => {
    if (!f.nombre.trim()) { toast.error('Poné un nombre'); return }
    const datos = {
      nombre: f.nombre.trim(), marca: f.marca || null, modelo: f.modelo || null,
      unidad: f.unidad, specs: f.specs || null, url: f.url || null,
    }
    try {
      if (item) { await instalacionesService.actualizarItem(item.id, datos); toast.success('Insumo actualizado') }
      else { await instalacionesService.crearItem({ ...datos, sistema: SISTEMA }); toast.success('Insumo agregado') }
      onListo()
    } catch (e) { toast.error(String(e)) }
  }
  return (
    <div className={card}>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <label className="text-[12px] text-[#a6a6b5] col-span-2 sm:col-span-1">Nombre<input className={`${inp} mt-0.5`} value={f.nombre} onChange={e => set('nombre', e.target.value)} placeholder="Electroválvula RPE 3/4" /></label>
        <label className="text-[12px] text-[#a6a6b5]">Marca<input className={`${inp} mt-0.5`} value={f.marca} onChange={e => set('marca', e.target.value)} /></label>
        <label className="text-[12px] text-[#a6a6b5]">Modelo<input className={`${inp} mt-0.5`} value={f.modelo} onChange={e => set('modelo', e.target.value)} /></label>
        <label className="text-[12px] text-[#a6a6b5]">Unidad
          <select className={`${inp} mt-0.5`} value={f.unidad} onChange={e => set('unidad', e.target.value)}>{UNIDADES_INST.map(u => <option key={u} value={u}>{u}</option>)}</select>
        </label>
        <label className="text-[12px] text-[#a6a6b5] col-span-2 sm:col-span-2">Specs<input className={`${inp} mt-0.5`} value={f.specs} onChange={e => set('specs', e.target.value)} placeholder="NC 220V, 3/4, diafragma" /></label>
        <label className="text-[12px] text-[#a6a6b5] col-span-2 sm:col-span-3">Link (opcional)<input className={`${inp} mt-0.5`} value={f.url} onChange={e => set('url', e.target.value)} placeholder="https://..." /></label>
      </div>
      <div className="flex items-center gap-2 mt-2">
        <button onClick={guardar} className="text-[12px] bg-[#7dd3fc]/15 border border-[#7dd3fc]/30 text-[#7dd3fc] rounded-lg px-3 py-2 min-h-[44px] sm:min-h-[40px] sm:py-1.5 hover:bg-[#7dd3fc]/25">
          {item ? 'Guardar cambios' : 'Guardar insumo'}
        </button>
        {onCancelar && <button onClick={onCancelar} className="text-[12px] text-[#8a8a9c] px-2 py-2 min-h-[44px] sm:min-h-0 hover:text-[#a6a6b5]">Cancelar</button>}
      </div>
    </div>
  )
}

// Igual que FormItem: con `oferta` edita esa fila, sin ella agrega una nueva.
function FormOferta({ itemId, provs, oferta, onListo, onCancelar }: {
  itemId: string; provs: ProveedorInstalacion[]; oferta?: OfertaInstalacion
  onListo: () => void; onCancelar?: () => void
}) {
  const [f, setF] = useState({
    proveedor: oferta?.proveedor_id ? (provs.find(p => p.id === oferta.proveedor_id)?.nombre ?? '') : '',
    precio: oferta?.precio != null ? String(oferta.precio) : '',
    presentacion: oferta?.presentacion ?? '', imagen: oferta?.imagen ?? '', nota: oferta?.nota ?? '',
  })
  const [subiendo, setSubiendo] = useState(false)
  const set = (k: string, v: string) => setF(p => ({ ...p, [k]: v }))
  const onFoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return
    setSubiendo(true)
    try { set('imagen', await comprimirImagen(file)) } catch (err) { toast.error(`No se pudo procesar la imagen: ${(err as Error).message}`) } finally { setSubiendo(false) }
  }
  const guardar = async () => {
    try {
      let proveedorId: string | null = null
      const nombre = f.proveedor.trim()
      if (nombre) {
        const existente = provs.find(p => p.nombre.toLowerCase() === nombre.toLowerCase())
        proveedorId = existente ? existente.id : (await instalacionesService.crearProveedor({ nombre, tipo: 'proveedor' })).id
      }
      const datos = {
        proveedor_id: proveedorId, precio: f.precio ? Number(f.precio) : null,
        presentacion: f.presentacion || null, imagen: f.imagen || null, nota: f.nota || null,
      }
      if (oferta) {
        await instalacionesService.actualizarOferta(oferta.id, datos)
        // Si era la elegida, el precio del insumo tiene que seguirla o queda desfasado.
        if (oferta.elegido) await instalacionesService.elegirOferta(oferta.id, itemId, datos.precio, proveedorId)
        toast.success('Proveedor actualizado')
      } else {
        await instalacionesService.crearOferta({ ...datos, item_id: itemId, elegido: false })
        setF({ proveedor: '', precio: '', presentacion: '', imagen: '', nota: '' })
        toast.success('Proveedor agregado')
      }
      onListo()
    } catch (e) { toast.error(String(e)) }
  }
  return (
    <div className="rounded-xl bg-[#111118] border border-white/[0.07] p-2.5">
      <div className="flex items-start gap-2">
        {f.imagen
          ? <img src={f.imagen} alt="" className="w-16 h-16 rounded-xl object-cover border border-white/[0.09] flex-shrink-0" />
          : <label className="w-16 h-16 rounded-xl bg-white/[0.04] border border-dashed border-white/[0.09] flex flex-col items-center justify-center gap-0.5 cursor-pointer flex-shrink-0 text-[#7dd3fc]">
              {subiendo ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
              <span className="text-[11px]">Foto</span>
              <input type="file" accept="image/*" className="hidden" onChange={onFoto} />
            </label>}
        <div className="flex-1 grid grid-cols-2 gap-1.5">
          <input className={inp} value={f.proveedor} onChange={e => set('proveedor', e.target.value)} placeholder="Proveedor" />
          <input className={inp} inputMode="decimal" value={f.precio} onChange={e => set('precio', e.target.value.replace(',', '.'))} placeholder="Precio $" />
          <input className={inp} value={f.presentacion} onChange={e => set('presentacion', e.target.value)} placeholder="Presentación (c/u, kit...)" />
          <input className={inp} value={f.nota} onChange={e => set('nota', e.target.value)} placeholder="Nota" />
        </div>
      </div>
      <div className="flex items-center gap-2 mt-2 flex-wrap">
        <button onClick={guardar} className="text-[12px] bg-[#7dd3fc]/15 border border-[#7dd3fc]/30 text-[#7dd3fc] rounded-lg px-3 py-2 min-h-[44px] sm:min-h-[40px] sm:py-1 hover:bg-[#7dd3fc]/25">
          {oferta ? 'Guardar cambios' : 'Agregar proveedor'}
        </button>
        {onCancelar && <button onClick={onCancelar} className="text-[12px] text-[#8a8a9c] px-2 py-2 min-h-[44px] sm:min-h-0 hover:text-[#a6a6b5]">Cancelar</button>}
        {f.imagen && <button onClick={() => set('imagen', '')} className="text-[12px] text-[#ff8a7a] hover:underline px-2 py-2 min-h-[44px] sm:min-h-0">Quitar foto</button>}
      </div>
    </div>
  )
}
