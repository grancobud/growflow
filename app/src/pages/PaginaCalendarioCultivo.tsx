// PaginaCalendarioCultivo — vista mensual estilo iCloud. Agrega todos los eventos
// del cultivo (riegos, fertilizaciones, podas, cosechas, mantenimientos) +
// recordatorios propios con repeticion. Filtros por tipo (color).

import { useDialogo } from '../lib/useDialogo'
import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { toast } from 'sonner'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import interactionPlugin from '@fullcalendar/interaction'
import esLocale from '@fullcalendar/core/locales/es'
import type { EventInput, DatesSetArg, EventClickArg, EventContentArg } from '@fullcalendar/core'
import type { DateClickArg } from '@fullcalendar/interaction'
import { Plus, X, Loader2, Trash2, Pencil, ChevronLeft, ChevronRight, SlidersHorizontal, ChevronDown } from 'lucide-react'
import {
  calendarioService, COLOR_CAL, TIPOS_CAL, REPETICIONES, LABEL_CAL, ICONO_CAL,
  type EventoCal, type TipoCal, type Recordatorio, type Repeticion, iconoCal } from '../lib/calendario'
import { btnPrimario, btnSutil, tarjetaLimpia, cabecera, tituloPantalla, bajadaPantalla } from '../lib/ui'
import { hoyLocal, fechaLocal } from '../lib/fechaLocal'
import { useAnchoDesde, SM } from '../lib/useAnchoDesde'

// text-[16px] en celular: iOS Safari hace zoom sobre cualquier campo con letra
// menor y deja el formulario descuadrado. En desktop vuelve al tamaño real.
const inputCls = 'w-full px-3 py-2.5 sm:py-2 rounded-xl bg-[#0c0c12] border border-white/[0.09] text-[16px] sm:text-[14px] text-[#ececf1] placeholder-[#8a8a9c] focus:outline-none focus:border-[#a3e635]/60 transition-colors'
const labelCls = 'block text-[12px] text-[#8a8a9c] font-medium mb-1'

const hoyISO = () => hoyLocal()

/**
 * UN SOLO RENGLÓN POR TIPO Y POR DÍA (10/12/2026, «queda feo», Gastón).
 *
 * Antes iba un ícono por evento: catorce plantas germinadas el mismo día eran
 * el mismo brote repetido y un «+22 más». Ahora es el ícono una vez y la
 * cantidad al lado; tocándolo se abre la lista del día.
 */
interface Grupo { fecha: string; tipo: TipoCal; color: string; eventos: EventoCal[] }

function agruparPor(evs: EventoCal[], clave: (e: EventoCal) => string): Grupo[] {
  const m = new Map<string, Grupo>()
  for (const e of evs) {
    const k = clave(e)
    const g = m.get(k)
    if (g) g.eventos.push(e)
    else m.set(k, { fecha: e.fecha, tipo: e.tipo, color: e.color, eventos: [e] })
  }
  return [...m.values()]
}
/** La misma anotación cargada en varias plantas es UNA cosa que pasó, no catorce. */
const juntarIguales = (evs: EventoCal[]) => agruparPor(evs, e => `${e.fecha}|${e.tipo}|${e.detalle ?? e.titulo}`)

function renderEvento(arg: EventContentArg) {
  const g = arg.event.extendedProps.grupo as Grupo
  const Ic = iconoCal(g.tipo)
  const n = g.eventos.length
  return (
    <div className="flex items-center gap-1.5 w-full min-w-0 h-[24px] px-2 leading-none">
      <Ic className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
      <span className="truncate text-[12px] flex-1">{n > 1 ? (LABEL_CAL[g.tipo] ?? g.tipo) : arg.event.title}</span>
      {n > 1 && <span className="shrink-0 text-[12px] font-semibold tabular-nums">{n}</span>}
    </div>
  )
}

/** En el teléfono la celda mide ~50 px: ícono y cantidad, centrados. */
function renderEventoIcono(arg: EventContentArg) {
  const g = arg.event.extendedProps.grupo as Grupo
  const Ic = iconoCal(g.tipo)
  const n = g.eventos.length
  return (
    <span className="flex items-center justify-center gap-1 w-full h-[24px]" title={LABEL_CAL[g.tipo] ?? g.tipo}>
      <Ic className="w-[15px] h-[15px] shrink-0" strokeWidth={2} />
      {n > 1 && <span className="text-[12px] font-semibold leading-none tabular-nums">{n}</span>}
    </span>
  )
}

// EL CALENDARIO, REDISEÑADO EL 08/12/2026 («está horrible», Gastón).
//
// - La navegación del mes deja de ser la barra de FullCalendar (tres botones de
//   28 px a la izquierda y el mes al centro, sin relación entre sí): es una
//   cabecera propia, mes grande a la izquierda y ◀ Hoy ▶ juntos a la derecha.
// - HOY SE MARCA CON EL LIMA DE LA MARCA, en un círculo alrededor del número,
//   no con el violeta que no aparece en ningún otro lado de la app.
// - La grilla vive en una tarjeta con el ancho máximo del Panel (1120 px):
//   estirada a 1366 px, cada día medía 150 px de ancho por 66 de alto.
// - El número del día va arriba a la izquierda, como se lee una agenda.
// - Los eventos son pastillas con una franja del color de su tipo.
const CAL_CSS = `
.gf-cal { --fc-border-color:rgba(255,255,255,0.06); --fc-page-bg-color:#101016; --fc-neutral-bg-color:#0c0c11; --fc-today-bg-color:transparent; overflow-x:hidden; }
.gf-cal .fc-scrollgrid { table-layout:fixed !important; border:none !important; }
.gf-cal .fc-scrollgrid, .gf-cal .fc-scrollgrid > table, .gf-cal .fc-col-header, .gf-cal .fc-daygrid-body, .gf-cal .fc-scrollgrid-sync-table { width:100% !important; }
.gf-cal .fc-scrollgrid-section > td, .gf-cal .fc-scrollgrid-section > th { border:none !important; }
.gf-cal .fc-daygrid-day-frame { overflow:hidden; }
.gf-cal .fc { color:#cfcfda; font-family:inherit; }
.gf-cal .fc .fc-col-header-cell { background:#0c0c11; border-bottom:1px solid rgba(255,255,255,0.06) !important; }
.gf-cal .fc .fc-col-header-cell-cushion { color:#8a8a9c; font-size:12px; font-weight:600; text-transform:uppercase; letter-spacing:0.12em; text-decoration:none; padding:10px 4px; }
.gf-cal .fc .fc-daygrid-day-top { flex-direction:row; padding:6px 6px 2px; }
.gf-cal .fc .fc-daygrid-day-number { color:#c4c4d0; font-size:12.5px; font-weight:500; text-decoration:none; padding:0; width:26px; height:26px; display:flex; align-items:center; justify-content:center; border-radius:999px; font-variant-numeric:tabular-nums; }
.gf-cal .fc .fc-day-today .fc-daygrid-day-number { background:#a3e635; color:#0a0a0f; font-weight:700; box-shadow:0 0 0 3px rgba(163,230,53,0.18); }
.gf-cal .fc .fc-day-today { background:rgba(163,230,53,0.035) !important; }
.gf-cal .fc .fc-day-other { background:#0c0c11; }
.gf-cal .fc .fc-day-other .fc-daygrid-day-number { color:#8a8a9c; }
.gf-cal .fc .fc-day-other .fc-daygrid-day-events { opacity:.4; }
.gf-cal .fc .fc-daygrid-day { cursor:pointer; transition:background-color .15s ease; }
.gf-cal .fc .fc-daygrid-day:not(.fc-day-other):hover { background:rgba(255,255,255,0.025); }
.gf-cal .fc-theme-standard td, .gf-cal .fc-theme-standard th { border-color:rgba(255,255,255,0.06); }
.gf-cal .fc-daygrid-event { border-style:solid !important; border-width:0 0 0 3px !important; border-radius:8px; padding:0; margin:0 6px 4px !important; overflow:hidden; font-size:12px; font-weight:500; cursor:pointer; transition:filter .12s ease; }
.gf-cal.gf-cal-angosto .fc-daygrid-event { border-width:0 !important; }
.gf-cal .fc-daygrid-event:hover { filter:brightness(1.3); }
.gf-cal .fc .fc-daygrid-day-frame { min-height:132px; }
.gf-cal-angosto .fc .fc-daygrid-day-frame { min-height:94px; }
.gf-cal-angosto .fc .fc-daygrid-day-top { justify-content:center; padding:6px 0 4px; }
.gf-cal-angosto .fc .fc-col-header-cell-cushion { letter-spacing:0.04em; padding:10px 0; }
.gf-cal-angosto .fc .fc-daygrid-event { margin:0 4px 3px !important; padding:0; border-radius:8px; }
.gf-cal-angosto .fc .fc-daygrid-day-bottom { margin:0 !important; text-align:center; }
.gf-cal-angosto .fc .fc-more-link { padding:2px 0; float:none; }
.gf-cal .fc .fc-daygrid-day-top, .gf-cal .fc .fc-day-other .fc-daygrid-day-top { opacity:1; }
.gf-cal .fc .fc-more-link { color:#a6a6b5; font-size:12px; font-weight:500; padding-left:6px; }
`

export default function PaginaCalendarioCultivo() {
  const [eventos, setEventos] = useState<EventoCal[]>([])
  const [cargando, setCargando] = useState(true)
  const anchoPC = useAnchoDesde(SM)
  // El dia abierto en el telefono: la lista de sus eventos con el titulo entero.
  const [dia, setDia] = useState<string | null>(null)
  const refDia = useDialogo(() => setDia(null), !!dia)
  const [rango, setRango] = useState<{ desde: string; hasta: string }>({ desde: hoyISO(), hasta: hoyISO() })
  const [ocultos, setOcultos] = useState<Set<TipoCal>>(new Set())
  const [modal, setModal] = useState(false)
  const [editRec, setEditRec] = useState<Recordatorio | null>(null)
  const [fechaPre, setFechaPre] = useState<string | null>(null)
  const [detalle, setDetalle] = useState<EventoCal | null>(null)
  const refDetalle = useDialogo(() => setDetalle(null), !!detalle)
  const recsRef = useRef<Recordatorio[]>([])
  const calRef = useRef<FullCalendar>(null)
  const [titulo, setTitulo] = useState('')
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false)

  const cargar = useCallback(async (desde: string, hasta: string) => {
    setCargando(true)
    try {
      const [evs, recs] = await Promise.all([
        calendarioService.cargarEventos(desde, hasta),
        calendarioService.getRecordatorios(),
      ])
      recsRef.current = recs
      setEventos(evs)
    } catch (err) { toast.error(`Error cargando calendario: ${(err as Error).message}`) }
    finally { setCargando(false) }
  }, [])

  useEffect(() => { if (rango.desde !== rango.hasta) cargar(rango.desde, rango.hasta) }, [rango, cargar])

  const onDatesSet = (arg: DatesSetArg) => {
    const desde = arg.startStr.slice(0, 10)
    const hasta = arg.endStr.slice(0, 10)
    setRango(prev => (prev.desde === desde && prev.hasta === hasta ? prev : { desde, hasta }))
    // «diciembre de 2026» → «Diciembre 2026»: el «de» no dice nada y en el
    // celular era lo que hacía que el mes no entrara entero.
    setTitulo(arg.view.title.replace(' de ', ' '))
  }

  const eventosFC: EventInput[] = useMemo(() => agruparPor(eventos.filter(e => !ocultos.has(e.tipo)), e => `${e.fecha}|${e.tipo}`)
    .map(g => ({
      id: `${g.fecha}|${g.tipo}`, title: g.eventos[0].titulo, start: g.fecha, allDay: true,
      backgroundColor: g.color + '26', borderColor: g.color, textColor: g.color,
      extendedProps: { grupo: g },
    })), [eventos, ocultos])

  const toggleTipo = (t: TipoCal) => setOcultos(prev => {
    const n = new Set(prev); if (n.has(t)) n.delete(t); else n.add(t); return n
  })

  const onEventClick = (arg: EventClickArg) => {
    // En el teléfono, o si son varios, se abre la lista del día.
    const g = arg.event.extendedProps.grupo as Grupo
    if (!anchoPC || g.eventos.length > 1) { setDia(g.fecha); return }
    setDetalle(g.eventos[0])
  }

  const borrarDetalle = async () => {
    if (!detalle) return
    if (!window.confirm(`¿Borrar "${detalle.titulo}" del ${detalle.fecha}?${detalle.fuente === 'recordatorio' ? ' (se borra el recordatorio y todas sus repeticiones)' : ''}`)) return
    try {
      await calendarioService.eliminarEvento(detalle.fuente, detalle.id)
      toast.success('Borrado')
      setDetalle(null); recargar()
    } catch (err) { toast.error(`No se pudo borrar: ${(err as Error).message}`) }
  }

  const editarDetalle = () => {
    if (!detalle || detalle.fuente !== 'recordatorio') return
    const id = detalle.id.split(':')[1]
    const rec = recsRef.current.find(r => r.id === id)
    if (rec) { setDetalle(null); setEditRec(rec); setFechaPre(null); setModal(true) }
  }

  const onDateClick = (arg: DateClickArg) => {
    const fecha = arg.dateStr.slice(0, 10)
    if (!anchoPC) { setDia(fecha); return }
    setEditRec(null); setFechaPre(fecha); setModal(true)
  }
  const eventosDelDia = dia ? eventos.filter(e => e.fecha === dia && !ocultos.has(e.tipo)) : []

  const recargar = () => cargar(rango.desde, rango.hasta)
  const juntos = juntarIguales(eventos)
  const conteo = (t: TipoCal) => juntos.filter(g => g.tipo === t).length

  return (
    <div className="flex-1 overflow-y-auto bg-[#0a0a0f] text-[#d4d4dd] font-sans">
      <style>{CAL_CSS}</style>
      <div className={`${cabecera}`}>
        {/* La misma cabecera que el Panel y la Sala: título grande, el dato del
            mes abajo y la acción principal a la derecha. */}
        <div className="flex items-center gap-3 sm:gap-4">
          <div className="min-w-0">
            <h1 className={tituloPantalla}>Calendario</h1>
            <p className={bajadaPantalla}>
              <span className="text-[#ececf1] font-medium tabular-nums">{juntos.length}</span> {juntos.length === 1 ? 'evento' : 'eventos'} en este mes
            </p>
          </div>
          <div className="flex-1" />
          <button onClick={() => { setEditRec(null); setFechaPre(hoyISO()); setModal(true) }} className={btnPrimario}>
            <Plus aria-hidden className="w-4 h-4" /> <span>Recordatorio</span>
          </button>
        </div>
      </div>

      <div className="w-full px-3 sm:px-6 pt-4 sm:pt-6 pb-24 space-y-4">
        {/* Filtros por tipo: chips con el ícono en el color del tipo. Tocar uno
            lo oculta; el chip queda apagado para que se vea qué falta.
            EN EL CELULAR VAN DETRÁS DE UN BOTÓN: los nueve chips eran cuatro
            renglones —180 px— antes de llegar al calendario, que es lo que se
            viene a mirar. En la PC entran en uno y quedan a la vista. */}
        <button onClick={() => setFiltrosAbiertos(v => !v)} aria-expanded={filtrosAbiertos}
          className="sm:hidden w-full flex items-center gap-2 px-3.5 min-h-[44px] rounded-xl border border-white/[0.08] bg-[linear-gradient(180deg,#191922_0%,#13131a_100%)] text-[13px] font-medium text-[#d4d4dd]">
          <SlidersHorizontal aria-hidden className="w-4 h-4 text-[#8a8a9c]" />
          Filtrar por tipo
          {ocultos.size > 0 && <span className="px-1.5 rounded-full bg-[#a3e635]/15 text-[12px] text-[#d9f99d] tabular-nums">{ocultos.size} oculto{ocultos.size === 1 ? '' : 's'}</span>}
          <ChevronDown aria-hidden className={`ml-auto w-4 h-4 text-[#8a8a9c] transition-transform ${filtrosAbiertos ? 'rotate-180' : ''}`} />
        </button>
        {/* UNA GRILLA PAREJA Y NO CHIPS SUELTOS (08/12/2026). Los chips medían
            lo que su palabra —«Otro» 70 px, «Mantenimiento» 150— y caían en
            filas desparejas, con «Otro» solo en el último renglón. En grilla
            todos miden lo mismo y quedan en columnas, como las secciones de
            Cultivo: ficha del color del tipo arriba, nombre abajo. */}
        <div className={`${filtrosAbiertos ? 'grid' : 'hidden'} sm:grid grid-cols-3 sm:grid-cols-[repeat(var(--tipos),minmax(0,1fr))] gap-2`}
          style={{ '--tipos': TIPOS_CAL.length } as React.CSSProperties}>
          {TIPOS_CAL.map(t => {
            const off = ocultos.has(t)
            const Ic = ICONO_CAL[t]
            const n = conteo(t)
            return (
              <button key={t} onClick={() => toggleTipo(t)}
                className={`relative flex flex-col items-center justify-start gap-1.5 px-1 pt-2.5 pb-2 min-h-[76px] rounded-xl border text-[12px] font-medium leading-tight text-center transition-[color,background-color,border-color,opacity] ${
                  off ? 'border-white/[0.04] bg-transparent text-[#8a8a9c]'
                      : 'border-white/[0.08] bg-[linear-gradient(180deg,#191922_0%,#13131a_100%)] text-[#d4d4dd] hover:border-white/[0.16]'}`}
                title={off ? `Mostrar ${LABEL_CAL[t]}` : `Ocultar ${LABEL_CAL[t]}`}
                aria-pressed={!off}>
                <span aria-hidden className="ficha-3d w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 border"
                  style={{ background: off ? '#15151d' : COLOR_CAL[t] + '1f', borderColor: off ? 'rgba(255,255,255,0.06)' : COLOR_CAL[t] + '55' }}>
                  <Ic className="w-4 h-4" strokeWidth={1.8} style={{ color: off ? '#6e6e80' : COLOR_CAL[t] }} />
                </span>
                <span className="w-full truncate px-0.5">{LABEL_CAL[t]}</span>
                {n > 0 && (
                  <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-white/[0.08] text-[12px] leading-[18px] text-[#d4d4dd] tabular-nums">{n}</span>
                )}
              </button>
            )
          })}
        </div>

        <section className={`${tarjetaLimpia} overflow-hidden`}>
          {/* NAVEGACIÓN PROPIA: el mes grande a la izquierda y ◀ Hoy ▶ juntos a
              la derecha. La de FullCalendar ponía los tres botones de 28 px en
              un rincón y el mes, solo, en el centro. */}
          <div className="flex items-center gap-3 px-4 lg:px-5 py-3.5 border-b border-white/[0.06]">
            <h2 className="font-display font-semibold text-[16px] sm:text-[20px] tracking-[-0.01em] text-[#ececf1] first-letter:uppercase min-w-0 truncate">{titulo}</h2>
            {cargando && <Loader2 aria-label="Cargando" className="w-4 h-4 animate-spin text-[#a3e635] flex-shrink-0" />}
            <div className="flex-1" />
            <div className="flex items-center gap-1 p-1 rounded-xl border border-white/[0.07] bg-[#0c0c11]">
              <button onClick={() => calRef.current?.getApi().prev()} aria-label="Mes anterior"
                className="w-11 h-11 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center text-[#a6a6b5] hover:text-[#ececf1] hover:bg-white/[0.06] transition-colors">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button onClick={() => calRef.current?.getApi().today()}
                className="h-11 sm:h-9 px-3 sm:px-3.5 rounded-xl text-[13px] font-medium text-[#d4d4dd] hover:text-[#ececf1] hover:bg-white/[0.06] transition-colors">
                Hoy
              </button>
              <button onClick={() => calRef.current?.getApi().next()} aria-label="Mes siguiente"
                className="w-11 h-11 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center text-[#a6a6b5] hover:text-[#ececf1] hover:bg-white/[0.06] transition-colors">
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className={`gf-cal ${anchoPC ? '' : 'gf-cal-angosto'}`}>
            <FullCalendar
              ref={calRef}
              plugins={[dayGridPlugin, interactionPlugin]}
              initialView="dayGridMonth"
              locale={esLocale}
              firstDay={1}
              height="auto"
              headerToolbar={false}
              events={eventosFC}
              datesSet={onDatesSet}
              eventClick={onEventClick}
              dateClick={onDateClick}
              dayMaxEvents={anchoPC ? 3 : 2}
              moreLinkContent={arg => (anchoPC ? `+${arg.num} más` : `+${arg.num}`)}
              moreLinkClick={arg => { setDia(fechaLocal(arg.date)) }}
              fixedWeekCount={false}
              eventContent={anchoPC ? renderEvento : renderEventoIcono}
            />
          </div>
        </section>
        <p className="text-[13px] text-[#8a8a9c] [text-wrap:pretty]">{anchoPC ? 'Tocá un día para agregar un recordatorio.' : 'Tocá un día para ver sus eventos o agregar un recordatorio.'} Las fertilizaciones, podas, cosechas y mantenimientos aparecen solos desde lo que cargás en la app; los riegos no, porque son de todos los días.</p>
      </div>

      {modal && <ModalRecordatorio rec={editRec} fechaPre={fechaPre} onCerrar={() => setModal(false)} onGuardado={() => { setModal(false); recargar() }} />}

      {dia && (
        <div ref={refDia} className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm sm:p-4" onClick={() => setDia(null)}>
          <div className="bg-[#111118] border border-white/[0.09] w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl max-h-[80dvh] flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="px-4 py-3 border-b border-white/[0.07] flex items-center gap-2">
              <h2 className="font-display font-semibold text-[16px] text-[#ececf1] flex-1 first-letter:uppercase">
                {new Date(dia + 'T00:00:00').toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })}
              </h2>
              <button onClick={() => setDia(null)} aria-label="Cerrar" className="inline-flex items-center justify-center flex-shrink-0 min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl border border-white/[0.07] bg-white/[0.04] text-[#a6a6b5] hover:text-white hover:bg-white/[0.08] transition-colors"><X className="w-4 h-4" /></button>
            </div>
            <div className="overflow-y-auto overscroll-contain">
              {eventosDelDia.length === 0
                ? <p className="px-4 py-6 text-center text-[13px] text-[#8a8a9c]">No hay nada cargado este día.</p>
                : <ul className="divide-y divide-white/[0.07]">
                    {juntarIguales(eventosDelDia).map(g => {
                      const Ic = iconoCal(g.tipo)
                      const [e] = g.eventos
                      const n = g.eventos.length
                      const ficha = (
                        <span className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 border"
                          style={{ background: g.color + '1a', borderColor: g.color + '40' }}>
                          <Ic className="w-4 h-4" style={{ color: g.color }} strokeWidth={2} />
                        </span>
                      )
                      const tipo = LABEL_CAL[g.tipo] ?? g.tipo
                      if (n === 1) return (
                        <li key={e.id}>
                          <button onClick={() => { setDia(null); setDetalle(e) }}
                            className="w-full flex items-center gap-3 px-4 py-2.5 min-h-[56px] text-left hover:bg-white/[0.06] transition-colors">
                            {ficha}
                            <span className="min-w-0 flex-1">
                              <span className="block text-[14px] text-[#ececf1] truncate">{e.titulo}</span>
                              <span className="block text-[12px] text-[#8a8a9c] truncate">{e.detalle ?? tipo}</span>
                            </span>
                          </button>
                        </li>
                      )
                      return (
                        <li key={e.id}>
                          <details className="group">
                            <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer flex items-center gap-3 px-4 py-2.5 min-h-[56px] hover:bg-white/[0.06] transition-colors">
                              {ficha}
                              <span className="min-w-0 flex-1">
                                <span className="block text-[14px] text-[#ececf1]">{tipo}</span>
                                {e.detalle && <span className="block text-[12px] text-[#8a8a9c] line-clamp-2">{e.fuente === 'planta' ? `${n} variedades` : e.detalle}</span>}
                              </span>
                              <span className="min-w-[28px] px-2 py-0.5 rounded-full bg-white/[0.08] text-center text-[13px] font-semibold text-[#ececf1] tabular-nums">{n}</span>
                              <ChevronDown aria-hidden className="w-4 h-4 text-[#8a8a9c] flex-shrink-0 transition-transform group-open:rotate-180" />
                            </summary>
                            <ul className="pb-2">
                              {g.eventos.map(x => (
                                <li key={x.id}>
                                  <button onClick={() => { setDia(null); setDetalle(x) }}
                                    className="w-full min-h-[44px] pl-16 pr-4 text-left text-[13px] text-[#d4d4dd] truncate hover:bg-white/[0.06] transition-colors">{x.titulo}</button>
                                </li>
                              ))}
                            </ul>
                          </details>
                        </li>
                      )
                    })}
                  </ul>}
            </div>
            <div className="px-4 py-3 border-t border-white/[0.07] pb-[calc(0.75rem+env(safe-area-inset-bottom))] flex gap-2">
              <button onClick={() => setDia(null)} className={`${btnSutil} min-h-[44px] px-4`}>Cerrar</button>
              <button onClick={() => { const f = dia; setDia(null); setEditRec(null); setFechaPre(f); setModal(true) }}
                className={`${btnPrimario} flex-1 justify-center min-h-[44px]`}>
                <Plus className="w-4 h-4" /> Agregar recordatorio
              </button>
            </div>
          </div>
        </div>
      )}

      {detalle && (
        <div ref={refDetalle} className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4" onClick={() => setDetalle(null)}>
          <div className="bg-[#111118] border border-white/[0.09] w-full sm:max-w-sm sm:rounded-3xl rounded-t-3xl" onClick={e => e.stopPropagation()}>
            <div className="px-4 py-3 border-b border-white/[0.07] flex items-center gap-2.5">
              {(() => { const Ic = iconoCal(detalle.tipo); return (
                <span className="w-7 h-7 rounded-xl flex items-center justify-center flex-shrink-0 border"
                  style={{ background: detalle.color + '1a', borderColor: detalle.color + '40' }}>
                  <Ic className="w-3.5 h-3.5" style={{ color: detalle.color }} strokeWidth={2} />
                </span>
              ) })()}
              <div className="min-w-0 flex-1">
                <div className="font-display font-semibold text-[14px] text-[#ececf1] truncate">{detalle.titulo}</div>
                <div className="text-[12px] text-[#8a8a9c] first-letter:uppercase">{LABEL_CAL[detalle.tipo] ?? detalle.tipo} · {new Date(detalle.fecha + 'T00:00:00').toLocaleDateString('es-AR', { weekday: 'long', day: '2-digit', month: 'long' })}</div>
              </div>
              <button onClick={() => setDetalle(null)} aria-label="Cerrar" className="inline-flex items-center justify-center flex-shrink-0 min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl border border-white/[0.07] bg-white/[0.04] text-[#a6a6b5] hover:text-white hover:bg-white/[0.08] transition-colors"><X className="w-4 h-4" /></button>
            </div>
            <div className="px-4 py-3 space-y-1.5">
              {detalle.detalle && <p className="text-[13px] text-[#d4d4dd] leading-relaxed">{detalle.detalle}</p>}
              <p className="text-[12px] text-[#8a8a9c]">Origen: {({ evento: 'Evento de planta', riego: 'Riego / escorrentía', aplicacion: 'Aplicación', cosecha: 'Cosecha', mantenimiento: 'Mantenimiento (Stock)', recordatorio: 'Recordatorio propio', planta: 'Ficha de planta (germinación / cosecha)' })[detalle.fuente]}</p>
            </div>
            <div className="px-4 py-3 border-t border-white/[0.07] flex justify-between gap-2">
              {detalle.fuente === 'planta'
                ? <span className="text-[12px] text-[#8a8a9c] self-center">Se edita desde la ficha de la planta</span>
                : <button onClick={borrarDetalle} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#5a2a26] bg-[#ff8a7a]/10 hover:bg-[#ff8a7a]/20 transition-colors text-[12px] text-[#ff8a7a]"><Trash2 className="w-3.5 h-3.5" /> Borrar</button>}
              {detalle.fuente === 'recordatorio'
                ? <button onClick={editarDetalle} className={btnPrimario}><Pencil className="w-3.5 h-3.5" /> Editar</button>
                : <button onClick={() => setDetalle(null)} className={btnSutil}>Cerrar</button>}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function ModalRecordatorio({ rec, fechaPre, onCerrar, onGuardado }: { rec: Recordatorio | null; fechaPre: string | null; onCerrar: () => void; onGuardado: () => void }) {
  const refDialogo = useDialogo(onCerrar)
  const [f, setF] = useState<Partial<Recordatorio>>(rec ?? { tipo: 'Recordatorio', fecha: fechaPre ?? hoyISO(), repeticion: 'ninguna' })
  const [guardando, setGuardando] = useState(false)
  const set = <K extends keyof Recordatorio>(k: K, v: Recordatorio[K]) => setF(prev => ({ ...prev, [k]: v }))

  const guardar = async () => {
    if (!f.titulo?.trim()) { toast.error('Poné un título'); return }
    setGuardando(true)
    try {
      const payload: Partial<Recordatorio> = {
        titulo: f.titulo, tipo: f.tipo, fecha: f.fecha || hoyISO(), hora: f.hora || null,
        repeticion: f.repeticion || 'ninguna',
        intervalo: f.repeticion === 'cada_n_dias' ? Number(f.intervalo) || 1 : null,
        hasta: f.hasta || null, notas: f.notas || null,
      }
      if (rec) await calendarioService.actualizarRecordatorio(rec.id, payload)
      else await calendarioService.crearRecordatorio(payload)
      toast.success(rec ? 'Recordatorio actualizado' : 'Recordatorio creado'); onGuardado()
    } catch (err) { toast.error(`Error: ${(err as Error).message}`) }
    finally { setGuardando(false) }
  }

  const borrar = async () => {
    if (!rec || !window.confirm('¿Borrar este recordatorio (y todas sus repeticiones)?')) return
    try { await calendarioService.eliminarRecordatorio(rec.id); toast.success('Recordatorio borrado'); onGuardado() }
    catch (err) { toast.error(`No se pudo borrar: ${(err as Error).message}`) }
  }

  return (
    <div ref={refDialogo} className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4" onClick={onCerrar}>
      <div className="bg-[#111118] border border-white/[0.09] w-full sm:max-w-md sm:rounded-3xl rounded-t-3xl max-h-[92vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="sticky top-0 bg-[#111118] border-b border-white/[0.07] px-4 py-3 flex items-center justify-between">
          <h2 className="font-display font-semibold text-[16px] text-[#ececf1]">{rec ? 'Editar recordatorio' : 'Nuevo recordatorio'}</h2>
          <button onClick={onCerrar} aria-label="Cerrar" className="inline-flex items-center justify-center flex-shrink-0 min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl border border-white/[0.07] bg-white/[0.04] text-[#a6a6b5] hover:text-white hover:bg-white/[0.08] transition-colors"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-4 space-y-3">
          <div><label className={labelCls}>Título *</label><input className={inputCls} value={f.titulo ?? ''} onChange={e => set('titulo', e.target.value)} placeholder="Ej: Regar carpa, Cambiar solución, Revisar pH" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Tipo (color)</label>
              <select className={inputCls} value={f.tipo} onChange={e => set('tipo', e.target.value as TipoCal)}>
                {TIPOS_CAL.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div><label className={labelCls}>Fecha</label><input type="date" className={inputCls} value={f.fecha ?? hoyISO()} onChange={e => set('fecha', e.target.value)} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Repetición</label>
              <select className={inputCls} value={f.repeticion} onChange={e => set('repeticion', e.target.value as Repeticion)}>
                {REPETICIONES.map(r => <option key={r.valor} value={r.valor}>{r.label}</option>)}
              </select>
            </div>
            {f.repeticion === 'cada_n_dias' ? (
              <div><label className={labelCls}>Cada cuántos días</label><input type="number" min={1} className={inputCls} value={f.intervalo ?? ''} onChange={e => set('intervalo', e.target.value === '' ? null : Number(e.target.value))} placeholder="Ej: 2" /></div>
            ) : <div><label className={labelCls}>Hora (opcional)</label><input type="time" className={inputCls} value={f.hora ?? ''} onChange={e => set('hora', e.target.value || null)} /></div>}
          </div>
          {f.repeticion !== 'ninguna' && (
            <div><label className={labelCls}>Repetir hasta (opcional)</label><input type="date" className={inputCls} value={f.hasta ?? ''} onChange={e => set('hasta', e.target.value || null)} /></div>
          )}
          <div><label className={labelCls}>Notas</label><textarea rows={2} className={inputCls + ' resize-none'} value={f.notas ?? ''} onChange={e => set('notas', e.target.value)} /></div>
        </div>
        <div className="sticky bottom-0 bg-[#111118] border-t border-white/[0.07] px-4 py-3 flex justify-between gap-2">
          <div>{rec && <button onClick={borrar} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#5a2a26] bg-[#ff8a7a]/10 hover:bg-[#ff8a7a]/20 transition-colors text-[12px] text-[#ff8a7a]"><Trash2 className="w-3.5 h-3.5" /> Borrar</button>}</div>
          <div className="flex gap-2">
            <button onClick={onCerrar} className={btnSutil}>Cancelar</button>
            <button onClick={guardar} disabled={guardando} className={btnPrimario}>{guardando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}{rec ? 'Guardar' : 'Crear'}</button>
          </div>
        </div>
      </div>
    </div>
  )
}
