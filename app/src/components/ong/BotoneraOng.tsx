// Las dos botoneras de O.N.G.: los cinco grupos arriba y las solapas del grupo
// elegido abajo.
//
// EN GRILLA Y NO EN TIRA (09/12/2026). Eran un riel de pastillas y, debajo, una
// fila de solapas subrayadas: dos tiras horizontales que en el celular había que
// leer como texto corrido. Gastón pidió que todas las botoneras de la app se
// vean como las de Cultivo —botones con ícono y nombre, todos a la vista— en el
// celular y en la PC.
//
// Los dos niveles se ven distintos a propósito, igual que Sala y sus modos: el
// grupo es el botón grande (ficha de 36-40 px, nombre abajo) y la solapa el
// chico (ícono y nombre en una línea en la PC). Así se lee primero «estás en
// Personas» y después «en Pacientes».

import { type LucideIcon,
  LayoutGrid, Landmark, Users, PackageOpen, FileText,
  Gauge, ShieldCheck, UserCog, Building2, BadgeCheck, MapPin, BookOpen, ScrollText,
  Inbox, DoorOpen, HeartPulse, ClipboardCheck, Activity,
  ShoppingBag, PackageCheck, Truck, ArrowLeftRight, Wallet,
  FilePen, ClipboardList, FolderOpen, Circle,
} from 'lucide-react'
import type { Tab } from '../../lib/pestanasOng'

const ICONO_GRUPO: Record<string, LucideIcon> = {
  panel: LayoutGrid,
  institucional: Landmark,
  personas: Users,
  operacion: PackageOpen,
  papeles: FileText,
}

const ICONO_TAB: Record<Tab, LucideIcon> = {
  estado: Gauge, coherencia: ShieldCheck, usuarios: UserCog,
  entidad: Building2, autoridades: BadgeCheck, predios: MapPin, libros: BookOpen, actas: ScrollText,
  solicitudes: Inbox, visitas: DoorOpen, pacientes: HeartPulse, asociados: Users,
  cupo: ClipboardCheck, seguimiento: Activity,
  portal: ShoppingBag, dispensas: PackageCheck, proveedores: Truck, movimientos: ArrowLeftRight,
  economia: Wallet,
  declaraciones: FilePen, nomina: ClipboardList, documentos: FolderOpen,
}

// Con accesor y `??`: un grupo o una solapa nueva sin ícono no tumba la barra.
const iconoGrupo = (id: string) => ICONO_GRUPO[id] ?? Circle
const iconoTab = (id: Tab) => ICONO_TAB[id] ?? Circle

export interface GrupoOng {
  id: string
  label: string
  /** Cruces abiertos de este grupo. Cero no dibuja nada. */
  badge?: number
}

export function GruposOng({ grupos, activo, onCambio }: {
  grupos: GrupoOng[]
  activo: string
  onCambio: (id: string) => void
}) {
  return (
    // Los cinco en una fila también en el celular: son la navegación de toda la
    // pantalla, y partidos en 3 + 2 el último renglón quedaba cojo.
    <div role="tablist" aria-label="Áreas de la O.N.G."
      style={{ '--cols': grupos.length } as React.CSSProperties}
      className="grid grid-cols-[repeat(var(--cols),minmax(0,1fr))] gap-1 sm:gap-2">
      {grupos.map(g => {
        const sel = activo === g.id
        const Ic = iconoGrupo(g.id)
        return (
          <button key={g.id} role="tab" aria-selected={sel}
            onClick={() => onCambio(g.id)}
            className={`group relative flex flex-col items-center justify-start gap-1.5 sm:gap-2 rounded-2xl px-0.5 pt-2.5 sm:pt-3 pb-2 sm:pb-2.5 min-h-[76px] sm:min-h-[92px] text-[10.5px] sm:text-[13px] leading-tight text-center font-semibold border transition-[color,background-color,border-color,box-shadow] duration-200 ${
              sel
                ? 'border-[#a3e635]/45 text-[#ecfccb] bg-[linear-gradient(180deg,rgba(163,230,53,0.18),rgba(163,230,53,0.06))] shadow-[inset_0_1px_0_rgba(255,255,255,0.07),0_8px_24px_-12px_rgba(163,230,53,0.45)]'
                : 'border-transparent text-[#a6a6b5] hover:text-[#ececf1] hover:bg-white/[0.05] hover:border-white/[0.07]'}`}>
            <span aria-hidden className={`ficha-3d flex items-center justify-center flex-shrink-0 w-9 h-9 sm:w-10 sm:h-10 rounded-xl border ${
              sel ? 'border-[#2c3a1a] bg-[#a3e635]/[0.10]' : 'border-white/[0.07] bg-[#15151d]'}`}>
              <Ic className={`w-[18px] h-[18px] sm:w-5 sm:h-5 ${sel ? 'text-[#a3e635]' : 'text-[#8a8a9c] group-hover:text-[#ececf1]'}`} strokeWidth={1.8} />
            </span>
            <span className="max-w-full truncate">{g.label}</span>
            {!!g.badge && (
              // Ámbar y no rojo: son cruces para revisar, no errores. Va sobre la
              // esquina de la ficha para no cambiar la altura del botón.
              <span aria-label={`${g.badge} sin resolver`}
                className="absolute top-1.5 right-1.5 sm:top-2 sm:right-2 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] leading-[18px] font-mono tabular-nums bg-[#fbbf24] text-[#1c1405] font-semibold">
                {g.badge}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export function SolapasOng({ solapas, activa, onCambio }: {
  solapas: { id: Tab; label: string }[]
  activa: Tab
  onCambio: (id: Tab) => void
}) {
  // En el celular, de a tres como máximo (el nombre más largo, «Autodispensación»,
  // no entra en un cuarto de pantalla); desde `sm`, todas en una fila.
  const n = solapas.length
  return (
    <div role="tablist" aria-label="Pantallas del área"
      style={{ '--cols-cel': Math.min(3, n), '--cols': n } as React.CSSProperties}
      className="grid grid-cols-[repeat(var(--cols-cel),minmax(0,1fr))] sm:grid-cols-[repeat(var(--cols),minmax(0,1fr))] gap-1.5 sm:gap-2">
      {solapas.map(s => {
        const sel = activa === s.id
        const Ic = iconoTab(s.id)
        return (
          <button key={s.id} role="tab" aria-selected={sel} data-activa={sel ? '1' : undefined}
            onClick={() => onCambio(s.id)}
            className={`group min-w-0 inline-flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 h-[52px] sm:h-10 px-1 sm:px-3 rounded-xl border text-[11px] sm:text-[12.5px] font-medium transition-[color,background-color,border-color] duration-200 ${
              sel
                ? 'border-[#a3e635]/45 bg-[#a3e635]/[0.05] text-[#ecfccb]'
                : 'border-white/[0.07] bg-[linear-gradient(180deg,#191922_0%,#13131a_100%)] text-[#a6a6b5] hover:text-[#ececf1] hover:border-white/[0.14]'}`}>
            <Ic aria-hidden className={`w-4 h-4 flex-shrink-0 ${sel ? 'text-[#a3e635]' : 'text-[#8a8a9c] group-hover:text-[#ececf1]'}`} strokeWidth={1.8} />
            <span className="max-w-full truncate">{s.label}</span>
          </button>
        )
      })}
    </div>
  )
}
