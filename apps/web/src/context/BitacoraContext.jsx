import { createContext, useContext, useState } from 'react';
import { useSesion } from './SesionContext';

const BitacoraContext = createContext(null);
const CLAVE = 'miruta.bitacora';

// Bitácora: todo cambio importante en la web queda con quién, cuándo, qué cambió y cómo estaba antes.
// Nadie la puede borrar ni editar (aquí no hay función para eso). Con Supabase la llenan triggers en el servidor
// (tabla bitacora, 0018), así que también queda lo que se haga por fuera de esta pantalla.
export function BitacoraProvider({ children }) {
  const { usuario, empresaId } = useSesion();
  const [registros, setRegistros] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(CLAVE) ?? 'null') ?? ejemplos();
    } catch {
      return ejemplos();
    }
  });

  // accion: texto corto ("Cambió la configuración") · detalle: qué · antes / despues: valores (opcionales)
  const registrar = ({ accion, detalle, antes = null, despues = null, empresa = empresaId }) => {
    const nuevo = {
      id: `b-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      fecha: new Date().toISOString(),
      empresaId: empresa,
      quien: usuario?.nombre ?? '—',
      perfil: usuario?.rol ?? '—',
      accion,
      detalle,
      antes,
      despues,
    };
    setRegistros((l) => {
      const lista = [nuevo, ...l];
      try {
        localStorage.setItem(CLAVE, JSON.stringify(lista.slice(0, 2000)));
      } catch {
        // queda en memoria
      }
      return lista;
    });
  };

  return <BitacoraContext.Provider value={{ registros, registrar }}>{children}</BitacoraContext.Provider>;
}

export function useBitacora() {
  return useContext(BitacoraContext);
}

function ejemplos() {
  const hace = (min) => new Date(Date.now() - min * 60000).toISOString();
  const e = (min, quien, perfil, accion, detalle, antes, despues) => ({
    id: `b-ej-${min}`,
    fecha: hace(min),
    empresaId: 'e1',
    quien,
    perfil,
    accion,
    detalle,
    antes,
    despues,
  });
  return [
    e(
      95,
      'Laura Gómez',
      'SG-SST',
      'Apagó el GPS',
      'Mateo Vélez · Se verificó por teléfono: no está en condiciones de trabajar. Se remite a la EPS.',
    ),
    e(
      240,
      'Jorge Pérez',
      'Jefe de servicio técnico',
      'Cambió un horario',
      'Andrés Gómez',
      '7:00 – 17:00',
      '8:00 – 18:00',
    ),
    e(
      60 * 26,
      'Paula Mejía',
      'Administrador de la empresa',
      'Cambió la configuración',
      'Tolerancia de llegada',
      '10 min',
      '15 min',
    ),
    e(
      60 * 50,
      'Xavier Rúa',
      'Administrador de la aplicación',
      'Entró a la empresa',
      'Soporte: revisión de horarios a solicitud del cliente',
    ),
  ];
}
