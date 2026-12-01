// ¿Hay señal? En la demo se puede simular "sin señal" desde Menú → Seguridad para probar la cola.
// La señal real se detecta al consultar la hora del servidor (services/horaServidor.js).
let simulada = false;
const oyentes = new Set();

export function sinSenalSimulada() {
  return simulada;
}

export function simularSinSenal(valor) {
  simulada = !!valor;
  oyentes.forEach((fn) => fn(simulada));
}

// Avisa cuando se activa o desactiva la simulación (devuelve la función para dejar de escuchar)
export function suscribirConexion(fn) {
  oyentes.add(fn);
  return () => oyentes.delete(fn);
}
