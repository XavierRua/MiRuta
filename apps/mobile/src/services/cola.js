// Cola de envíos pendientes (decisión "Sin señal", opción B).
// Lo que el trabajador hace sin señal (por ahora, los reportes de actividad) se guarda en el celular
// con la hora en que lo hizo y se envía solo cuando vuelve la señal:
// - Se reintenta cada 30 segundos, al volver la app al frente y al recuperar la señal.
// - Cada registro lleva una clave única: si se envía dos veces (se cortó la señal a mitad), el servidor
//   reconoce la clave y no lo duplica (reportes_actividad.clave_local, migración 0018).
// - La cola queda guardada en un archivo: no se pierde si se cierra la app o se apaga el celular.
import { AppState } from 'react-native';
import { guardarJson, leerJson } from './archivos';
import { suscribirConexion } from './conexion';

const ARCHIVO = 'cola_envios.json';
const CADA_MS = 30 * 1000;

let items = [];
let carga = null;
let enviando = false;
let iniciada = false;
const enviadores = {}; // tipo → async (item) => resultado
const oyentes = new Set(); // cambios en la lista de pendientes
const alEnviar = new Set(); // (item, resultado | null, error | null)

// Error que indica "no hay señal": el registro se queda en la cola y se reintenta
export class ErrorSinSenal extends Error {
  constructor(mensaje = 'Sin señal') {
    super(mensaje);
    this.sinSenal = true;
  }
}

function cargar() {
  if (!carga) {
    carga = leerJson(ARCHIVO).then((d) => {
      if (Array.isArray(d)) items = d;
    });
  }
  return carga;
}

function guardarYAvisar() {
  try {
    guardarJson(ARCHIVO, items);
  } catch {
    // queda en memoria mientras la app esté abierta
  }
  const copia = [...items];
  oyentes.forEach((fn) => fn(copia));
}

function claveUnica() {
  const azar = Math.floor(Math.random() * 1e9).toString(36);
  return `${Date.now().toString(36)}-${azar}`;
}

// Guarda un registro para enviarlo cuando haya señal. Devuelve el registro con su clave.
export async function encolar(tipo, datos, extra = {}) {
  await cargar();
  const item = { clave: claveUnica(), tipo, datos, ...extra, intentos: 0, guardadoEn: new Date().toISOString() };
  items = [...items, item];
  guardarYAvisar();
  return item;
}

export async function pendientes(tipo) {
  await cargar();
  return tipo ? items.filter((i) => i.tipo === tipo) : [...items];
}

export function suscribirCola(fn) {
  oyentes.add(fn);
  cargar().then(() => fn([...items]));
  return () => oyentes.delete(fn);
}

// fn(item, resultado, error): resultado cuando el servidor lo recibió; error si lo rechazó (no se reintenta)
export function alEnviarDeCola(fn) {
  alEnviar.add(fn);
  return () => alEnviar.delete(fn);
}

export function registrarEnviador(tipo, fn) {
  enviadores[tipo] = fn;
}

// Intenta enviar todo lo pendiente, en el orden en que se hizo. Si no hay señal, para y espera.
export async function procesarCola() {
  await cargar();
  if (enviando || !items.length) return;
  enviando = true;
  try {
    for (const item of [...items]) {
      const enviar = enviadores[item.tipo];
      if (!enviar) continue;
      try {
        const resultado = await enviar(item);
        items = items.filter((i) => i.clave !== item.clave);
        guardarYAvisar();
        alEnviar.forEach((fn) => fn(item, resultado, null));
      } catch (e) {
        if (e?.sinSenal) break; // sigue sin señal: se reintenta después
        // El servidor lo rechazó (p. ej., datos inválidos): sale de la cola y se avisa
        items = items.filter((i) => i.clave !== item.clave);
        guardarYAvisar();
        alEnviar.forEach((fn) => fn(item, null, e));
      }
    }
  } finally {
    enviando = false;
  }
}

// Arranca los reintentos (una sola vez por sesión de la app)
export function iniciarCola() {
  if (iniciada) return;
  iniciada = true;
  setInterval(() => procesarCola().catch(() => {}), CADA_MS);
  AppState.addEventListener('change', (e) => {
    if (e === 'active') procesarCola().catch(() => {});
  });
  suscribirConexion((sinSenal) => {
    if (!sinSenal) procesarCola().catch(() => {});
  });
  procesarCola().catch(() => {});
}
