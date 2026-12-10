// PaginaSumate — la unica pantalla PUBLICA de la app.
//
// Es la que va en la bio de Instagram. Hoy ahi hay tres links sueltos y quien
// entra no sabe cual va primero, si son alternativas o si hay que hacer los
// tres. Aca estan en orden, con una linea que dice para que es cada uno.
//
// Va FUERA de RutaRaiz a proposito: todo lo demas de la app exige login, y una
// persona que todavia no es socia obviamente no tiene usuario. Si esta pantalla
// quedara adentro, el link de Instagram llevaria a la pantalla de login, que es
// exactamente lo que no queremos.
//
// DESDE EL 22/08/2026 SI ESCRIBE: el formulario crea una solicitud de alta.
// Es la unica escritura publica del sistema, y no toca la tabla directamente
// sino la funcion `solicitud_crear` de la base: `anon` no tiene ni un permiso
// sobre `ong_solicitudes`.
//
// Sigue sin LEER nada de nadie. Lo unico que devuelve es el token de la
// solicitud que acaba de crear quien lo pide, y con ese token no se llega a
// ningun otro dato del sistema.

import { Marca } from '../components/Marca'
import { FormularioSolicitud } from '../components/ong/FormularioSolicitud'
import { WHATSAPP, linkWhatsapp } from '../lib/altaSocios'

export default function PaginaSumate() {
  return (
    <div className="min-h-screen bg-[#0a0a0f] text-[#d4d4dd] font-sans">
      <div className="max-w-xl mx-auto px-4 py-10 sm:py-14">
        <header className="text-center">
          <Marca tamano="lg" centrado />
          <h1 className="mt-6 font-display font-bold tracking-tight text-[22px] sm:text-[26px] text-[#ececf1]">
            Cómo sumarte
          </h1>
          <p className="mt-2.5 text-[13px] text-[#a6a6b5] leading-relaxed">
            Completá el formulario de acá abajo para iniciar tu legajo de admisión.
            La vinculación en REPROCANN es el requisito que formaliza el ingreso al
            programa de cultivo y dispensa, y la hacemos con vos: no es un filtro
            para entrar.
          </p>
        </header>

        <div className="mt-8">
          <FormularioSolicitud />
        </div>

        <footer className="mt-8 text-center text-[12px] text-[#8a8a9c]">
          Florever Seeds Bank · trazabilidad de cultivo
        </footer>
      </div>
    </div>
  )
}
