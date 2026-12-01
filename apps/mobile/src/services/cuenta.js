// Estado de la cuenta de la empresa en MiRuta (lo decide el administrador de la aplicación).
// Si la cuenta está suspendida o en histórico, los trabajadores no tienen acceso a la app desde el primer día:
// no se registra nada y no se pide la ubicación. Con Supabase se consulta con la función estado_acceso() (0022).
// En la demo se simula desde Menú → Seguridad.
let estado = 'activa'; // 'activa' · 'suspendida' · 'historico'
const oyentes = new Set();

export const estadoCuenta = () => estado;

export function simularEstadoCuenta(nuevo) {
  estado = nuevo;
  oyentes.forEach((fn) => fn(estado));
}

export function suscribirCuenta(fn) {
  oyentes.add(fn);
  return () => oyentes.delete(fn);
}
