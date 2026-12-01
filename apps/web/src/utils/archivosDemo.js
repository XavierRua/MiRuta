// Archivos de la demo (documentos del cliente y soportes de solicitudes).
// Se guardan en el navegador con IndexedDB: aguanta archivos de varios MB y no se pierden al recargar.
// Con Supabase se guardan en el bucket privado "documentos-clientes" (migración 0019).
const BD = 'miruta-archivos';
const ALMACEN = 'archivos';

function abrir() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(BD, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ALMACEN);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function operar(modo, accion) {
  return abrir().then(
    (bd) =>
      new Promise((resolve, reject) => {
        const tx = bd.transaction(ALMACEN, modo);
        const pedido = accion(tx.objectStore(ALMACEN));
        tx.oncomplete = () => resolve(pedido?.result);
        tx.onerror = () => reject(tx.error);
      }),
  );
}

export const nuevoIdArchivo = () => `f-${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
export const guardarArchivo = (id, archivo) => operar('readwrite', (a) => a.put(archivo, id));
export const leerArchivo = (id) => operar('readonly', (a) => a.get(id));
export const borrarArchivo = (id) => operar('readwrite', (a) => a.delete(id)).catch(() => {});

// Descarga el archivo con su nombre. Devuelve false si no está (p. ej., los documentos de ejemplo).
export async function descargarArchivo(id, nombre) {
  const archivo = id ? await leerArchivo(id).catch(() => null) : null;
  if (!archivo) {
    window.alert('Este es un documento de ejemplo de la demo: no tiene un archivo para descargar.');
    return false;
  }
  const url = URL.createObjectURL(archivo);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return true;
}
