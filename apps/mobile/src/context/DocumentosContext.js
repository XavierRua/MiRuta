import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { DOCS_ADICIONALES, DOCS_VEHICULO, DOCUMENTOS } from '../config/documentos';
import { api } from '../services/api';
import { borrarDocumentos, guardarFotoPermanente, guardarJson, leerJson } from '../services/archivos';
import { notificarAhora, prepararNotificaciones, programarAvisosDocumentos } from '../services/notificaciones';
import { estadoDocumento } from '../utils/documentos';
import { faltanDatosVehiculo } from '../components/DatosVehiculo';

const DocumentosContext = createContext(null);
const ARCHIVO = 'registro.json';

// Documentos del trabajador.
// Vehículo: { soat: { foto: { uri, pesoKB }, vence, subidoEn, version, historial: [versiones anteriores] }, … }
// Adicionales: los entrega el servidor (los sube SST); el trabajador no los puede cambiar.
export function DocumentosProvider({ children }) {
  const [vehiculo, setVehiculo] = useState({});
  const [cargado, setCargado] = useState(false);
  const adicionales = api.getDocumentosAdicionales();

  const recargar = () =>
    leerJson(ARCHIVO)
      .then((g) => setVehiculo(g ?? {}))
      .finally(() => setCargado(true));
  useEffect(() => {
    recargar();
  }, []);

  // Vehículo propio: la empresa solo registró la placa; el trabajador completa los datos al registrarse
  const { vehiculo: asignado } = api.getPerfil();
  const pideDatos = !!asignado?.propio;
  // ¿Ya tomó la foto de los 4 documentos (y, si es propio, completó los datos del vehículo)? Paso obligatorio.
  const completo =
    DOCS_VEHICULO.every((d) => vehiculo[d.id]?.foto && (!d.vence || vehiculo[d.id]?.vence)) &&
    (!pideDatos || faltanDatosVehiculo(vehiculo.datos).length === 0);

  // Todos los documentos con su estado (para la pantalla y los avisos)
  const todos = useMemo(
    () => [
      ...DOCS_VEHICULO.map((d) => ({
        ...d,
        grupo: 'vehiculo',
        ...vehiculo[d.id],
        estado: estadoDocumento(vehiculo[d.id]?.vence),
      })),
      ...DOCS_ADICIONALES.map((d) => ({
        ...d,
        grupo: 'adicional',
        ...adicionales[d.id],
        cargado: !!adicionales[d.id],
        estado: adicionales[d.id] ? estadoDocumento(adicionales[d.id].vence) : null,
      })),
    ],
    [vehiculo, adicionales],
  );

  // Avisos de vencimiento en este celular: 15 días antes y el día que vence; y uno inmediato si ya hay vencidos
  useEffect(() => {
    if (!cargado || !completo) return;
    (async () => {
      if (!(await prepararNotificaciones())) return;
      await programarAvisosDocumentos(
        todos.filter((d) => d.vence),
        DOCUMENTOS.diasAviso,
      );
      const vencidos = todos.filter((d) => d.estado?.clave === 'vencido');
      if (vencidos.length)
        await notificarAhora(
          vencidos.length === 1 ? 'Tienes un documento vencido' : `Tienes ${vencidos.length} documentos vencidos`,
          `${vencidos.map((d) => d.nombre).join(', ')}. Revísalo en Mi perfil.`,
          { tipo: 'documento_vencido' },
        );
    })().catch(() => {});
  }, [cargado, completo, todos.map((d) => `${d.id}${d.vence}`).join()]);

  // Guarda o renueva un documento del vehículo: la versión anterior queda en el historial
  const guardarDocumento = async (id, foto, vence) => {
    const actual = vehiculo[id];
    const version = (actual?.version ?? 0) + 1;
    const nuevo = {
      foto: { uri: guardarFotoPermanente(foto.uri, `${id}-v${version}.jpg`), pesoKB: foto.pesoKB },
      vence: vence ?? null,
      subidoEn: new Date().toISOString(),
      version,
      historial: actual
        ? [
            { foto: actual.foto, vence: actual.vence, subidoEn: actual.subidoEn, version: actual.version },
            ...(actual.historial ?? []),
          ].slice(0, DOCUMENTOS.versionesGuardadas)
        : [],
    };
    await api.subirDocumentoVehiculo({ id, ...nuevo });
    const todosNuevos = { ...vehiculo, [id]: nuevo };
    guardarJson(ARCHIVO, todosNuevos);
    setVehiculo(todosNuevos);
  };

  // Datos del vehículo propio (tipo, marca, línea, modelo, color, cilindraje)
  const guardarDatosVehiculo = async (datos) => {
    const limpios = { ...datos, marca: datos.marca.trim(), linea: datos.linea.trim(), color: datos.color.trim() };
    await api.guardarDatosVehiculo({ placa: asignado?.placa, ...limpios });
    const todosNuevos = { ...vehiculo, datos: limpios };
    guardarJson(ARCHIVO, todosNuevos);
    setVehiculo(todosNuevos);
  };

  const borrarTodo = () => {
    borrarDocumentos();
    setVehiculo({});
  };

  return (
    <DocumentosContext.Provider
      value={{
        cargado,
        completo,
        vehiculo,
        todos,
        guardarDocumento,
        guardarDatosVehiculo,
        pideDatos,
        placa: asignado?.placa,
        borrarTodo,
        recargar,
      }}
    >
      {children}
    </DocumentosContext.Provider>
  );
}

export function useDocumentos() {
  return useContext(DocumentosContext);
}

// Para el ingreso (SesionContext): ¿ya registró los 4 documentos (y los datos, si el vehículo es propio)?
export async function documentosVehiculoCompletos() {
  const g = (await leerJson(ARCHIVO)) ?? {};
  const propio = !!api.getPerfil().vehiculo?.propio;
  return (
    DOCS_VEHICULO.every((d) => g[d.id]?.foto && (!d.vence || g[d.id]?.vence)) &&
    (!propio || faltanDatosVehiculo(g.datos).length === 0)
  );
}
