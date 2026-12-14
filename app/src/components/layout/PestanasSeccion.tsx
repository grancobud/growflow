// Barra de pestañas para las pantallas que agrupan varias vistas bajo un solo
// item de menú (Cultivo, Instalación).
//
// Dos decisiones que hacen que funcione sin tocar las páginas que agrupa:
//
// 1. La sección sale del pathname, no de un useState. Así las URLs viejas
//    siguen andando, los links internos entre secciones no se rompen y se puede
//    compartir o marcar una vista concreta.
// 2. La barra va FUERA del área que scrollea. Cada página conserva adentro su
//    propio header sticky con sus controles y no hay dos barras peleando por
//    el top.

import { Suspense, useEffect, useRef, type ComponentType } from 'react'
import { NavLink, useLocation, Navigate } from 'react-router-dom'
import { Loader2, type LucideIcon } from 'lucide-react'
import { useDesbordeHorizontal } from '../../lib/useDesbordeHorizontal'

export interface Seccion {
  ruta: string
  label: string
  icono: LucideIcon
  Vista: ComponentType
}

export function PestanasSeccion({ secciones, etiqueta }: {
  secciones: readonly Seccion[]
  /** Para el aria-label del nav; describe el grupo, no la pestaña activa. */
  etiqueta: string
}) {
  const { pathname } = useLocation()
  // Antes del return condicional de abajo: un hook no puede quedar detrás de un
  // early return.
  const { refWrapper, refScroller } = useDesbordeHorizontal<HTMLDivElement, HTMLElement>(secciones.length)
  const primerRender = useRef(true)
  // La solapa activa se trae a la vista, igual que en `BarraPestanas`. Entrando
  // por URL a la ultima (/insumos-faltantes) quedaba fuera de cuadro en 375 px:
  // la barra se veia sin ninguna seleccionada y con una pestaña cortada al borde.
  useEffect(() => {
    const link = refScroller.current?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!link) return
    link.scrollIntoView({ block: 'nearest', inline: 'nearest',
      behavior: primerRender.current ? 'instant' : 'smooth' })
    primerRender.current = false
  }, [pathname, refScroller])
  // POR SEGMENTO, NO POR PREFIJO DE STRING.
  //
  // Con `startsWith` a secas, `/plantas` empieza con `/plan` — asi que al sumar
  // la seccion del plan de cultivo, entrar a Plantas mostraba el Plan con la
  // URL diciendo `/plantas`. Una pantalla que no es la que pediste y una URL
  // que jura que si.
  //
  // No es un caso raro ni buscado: pasa cada vez que una ruta nueva es prefijo
  // de una vieja, y el orden del arreglo decide cual gana. Comparar por
  // segmento lo saca del azar.
  const esLaSeccion = (ruta: string) => pathname === ruta || pathname.startsWith(ruta + '/')
  const actual = secciones.find(s => esLaSeccion(s.ruta))

  // SIN SECCIONES NO SE DIBUJA NADA, y esto no es defensivo de mas: paso.
  //
  // Al agrupar el modulo agronomico las secciones pasaron a filtrarse por
  // permiso, y `tienePermiso` contesta que no mientras el usuario todavia se
  // esta cargando. Con la lista vacia el `Navigate` de abajo leia
  // `secciones[0].ruta` y tiraba la pantalla entera al ErrorBoundary — pantalla
  // en negro y «Cannot read properties of undefined».
  //
  // Un componente que recibe una lista no puede reventar con la lista vacia,
  // aunque hoy el unico que se la pase vacia sea un caso de carrera.
  if (secciones.length === 0) return null

  // La ruta contenedora (/agronomico, /cultivo) cae en la primera vista.
  if (!actual) return <Navigate to={secciones[0].ruta} replace />
  const { Vista } = actual

  // LAS SECCIONES SON EL NIVEL DE ARRIBA, Y SE VEN MÁS GRANDES QUE LO DE ADENTRO.
  // Botón de 84-92 px con ficha de 36-40 px y nombre en 12-13 px semibold; los
  // modos de cada pantalla (Regar, Escorrentía…) son más chicos y su activo no
  // lleva relleno. Así la vista lee primero «estás en Sala» y después «regando».
  // Gastón lo marcó: con el relleno, Regar pesaba más que Sala.
  //
  // LAS SECCIONES SON UNA GRILLA DE BOTONES, EN EL CELULAR Y EN LA PC (08/12/2026).
  //
  // Eran siete solapas en una tira que había que deslizar de costado: en el
  // celular «Genéticas» quedaba cortada y las dos últimas no se veían. Ahora
  // son botones —ícono en su ficha arriba, nombre abajo— todos a la vista: de
  // a cuatro por fila en el celular y todos en una fila desde `sm`. Se probó
  // ponerlas en columna al costado en la PC y Gastón prefirió que se vean igual
  // que en el celular.
  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[#0a0a0f]">
      <div ref={refWrapper} className="ct-tabs-fade flex-shrink-0 border-b border-white/[0.07] bg-[#0a0a0f]">
        <nav aria-label={etiqueta} ref={refScroller}
          // Las columnas salen de cuántas secciones hay: Cultivo tiene siete,
          // Econometría e Instalación menos. En el celular, de a cuatro como
          // máximo (más no entran con el nombre); de `sm` a `lg`, todas en una fila.
          style={{ '--cols-cel': Math.min(4, secciones.length), '--cols': secciones.length } as React.CSSProperties}
          className="grid grid-cols-[repeat(var(--cols-cel),minmax(0,1fr))] sm:grid-cols-[repeat(var(--cols),minmax(0,1fr))] gap-1.5 sm:gap-2 px-4 sm:px-6 lg:px-8 py-3">
          {secciones.map(({ ruta, label, icono: Ic }) => (
            <NavLink key={ruta} to={ruta}
              className={({ isActive }) =>
                `group flex flex-col items-center justify-start gap-1.5 rounded-2xl px-1 pt-2 pb-1.5 min-h-[66px] sm:min-h-[76px] text-[13px] sm:text-[13px] leading-tight text-center font-semibold border transition-[color,background-color,border-color,box-shadow] duration-200 ${
                  isActive
                    ? 'border-[#a3e635]/45 text-[#ecfccb] bg-[linear-gradient(180deg,rgba(163,230,53,0.18),rgba(163,230,53,0.06))] shadow-[inset_0_1px_0_rgba(255,255,255,0.07),0_8px_24px_-12px_rgba(163,230,53,0.45)]'
                    : 'border-transparent text-[#a6a6b5] hover:text-[#ececf1] hover:bg-white/[0.05] hover:border-white/[0.07]'}`}>
              {({ isActive }) => (
                <>
                  <span aria-hidden className={`ficha-3d flex items-center justify-center flex-shrink-0 w-8 h-8 sm:w-9 sm:h-9 rounded-xl border ${
                    isActive ? 'border-[#2c3a1a] bg-[#a3e635]/[0.10]' : 'border-white/[0.07] bg-white/[0.04]'}`}>
                    <Ic className={`w-[18px] h-[18px] sm:w-5 sm:h-5 ${isActive ? 'text-[#a3e635]' : 'text-[#8a8a9c] group-hover:text-[#ececf1]'}`} strokeWidth={1.8} />
                  </span>
                  {label}
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="flex-1 min-w-0 min-h-0 flex flex-col">
      <Suspense fallback={
        <div className="flex-1 flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-[#8a8a9c]" aria-label="Cargando" />
        </div>
      }>
        <Vista />
      </Suspense>
      </div>
    </div>
  )
}
