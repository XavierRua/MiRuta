import { createContext, useContext, useEffect, useState } from 'react';
import { cancelarRecordatorios, notificarAhora, notificarEnviado } from '../services/notificaciones';
import { api } from '../services/api';
import { useJornadaDia } from './JornadaDiaContext';
import { leerBateria } from '../services/bateria';
import { ahoraServidor, horaConocida, sincronizarHora } from '../services/horaServidor';
import { alEnviarDeCola, encolar, iniciarCola, registrarEnviador, suscribirCola } from '../services/cola';
import { guardarFotoPermanente } from '../services/archivos';

const ReportesContext = createContext(null);

// Un reporte guardado en la cola, tal como se muestra mientras espera señal
const comoPendiente = (item) => ({
  ...item.datos,
  id: item.clave,
  clave: item.clave,
  enviadoEn: new Date(item.creadoEn), // hora en que lo hizo
  estado: 'guardado',
  pendienteEnvio: true,
});

// Las fotos de la cámara quedan en una carpeta temporal que el sistema puede borrar antes de que vuelva la
// señal: se copian a la carpeta de la app.
const fotoPermanente = (f, nombre) => (f?.uri ? { ...f, uri: guardarFotoPermanente(f.uri, nombre) } : f);

// Reportes enviados desde este celular.
// En modo demo quedan en memoria; con Supabase se suben al servidor (ver services/api.js).
// Sin señal (decisión "Sin señal", opción B): el reporte se puede hacer dentro de su hora; se guarda con la hora en
// que se hizo y se envía solo cuando vuelve la señal (services/cola.js).
export function ReportesProvider({ children }) {
  const [enviados, setEnviados] = useState([]);
  const [enCola, setEnCola] = useState([]); // reportes guardados esperando señal (sobreviven a cerrar la app)
  const { dia } = useJornadaDia(); // pausas del día: extienden la ventana del reporte

  useEffect(() => {
    // Cómo se envía un reporte de la cola: con la hora en que se hizo y su clave (evita duplicados)
    registrarEnviador('reporte', (item) =>
      api.enviarReporte(item.datos, item.pausas ?? [], { creadoEn: item.creadoEn, clave: item.clave }),
    );
    const quitarCola = suscribirCola((lista) => setEnCola(lista.filter((i) => i.tipo === 'reporte')));
    const quitarEnvio = alEnviarDeCola((item, resultado, error) => {
      if (item.tipo !== 'reporte') return;
      if (resultado) {
        setEnviados((lista) => [resultado, ...lista.filter((r) => r.clave !== item.clave)]);
        const texto =
          resultado.estado === 'fuera_de_plazo'
            ? `Tu reporte de ${resultado.franja} llegó después del plazo de la empresa. Tu jefe puede aceptarlo.`
            : `Tu reporte de ${resultado.franja}, hecho sin señal, ya quedó registrado.`;
        notificarAhora('Reporte enviado', texto, { tipo: 'enviado' }).catch(() => {});
      } else {
        notificarAhora('Reporte no recibido', `${item.datos.franja}: ${error?.message ?? 'el servidor lo rechazó.'}`, {
          tipo: 'no_reporto',
        }).catch(() => {});
      }
    });
    iniciarCola();
    return () => {
      quitarCola();
      quitarEnvio();
    };
  }, []);

  // Si el servidor rechaza el reporte (por ejemplo, porque ya cerró la hora), lanza un error.
  // Devuelve el reporte; si no había señal, con pendienteEnvio: true.
  const enviarReporte = async (reporte) => {
    // La batería al enviar queda en el reporte (respaldo ante "se me descargó el celular")
    const bateria = await leerBateria();
    const datos = { ...reporte, bateria };

    const enLinea = await sincronizarHora();
    if (!enLinea && horaConocida()) {
      // Sin señal: se valida aquí con la hora oficial estimada y se guarda para enviarlo después
      const hechoEn = ahoraServidor();
      api.validarReporte(datos, dia.pausas, hechoEn);
      const sufijo = `${reporte.franjaId}-${hechoEn.getTime()}`;
      const item = await encolar(
        'reporte',
        {
          ...datos,
          fotosTarea: (datos.fotosTarea ?? []).map((f, i) => fotoPermanente(f, `rep-${sufijo}-${i}.jpg`)),
          selfie: fotoPermanente(datos.selfie, `rep-${sufijo}-selfie.jpg`),
        },
        { creadoEn: hechoEn.toISOString(), pausas: dia.pausas },
      );
      await cancelarRecordatorios(reporte.franjaId);
      return comoPendiente(item);
    }

    const guardado = await api.enviarReporte(datos, dia.pausas);
    setEnviados((lista) => [guardado, ...lista]);
    await cancelarRecordatorios(reporte.franjaId);
    notificarEnviado(reporte.franja).catch(() => {});
    return guardado;
  };

  // Lista para la app: los que esperan señal primero (no se repiten si ya llegaron)
  const pendientes = enCola.map(comoPendiente).filter((p) => !enviados.some((r) => r.clave === p.clave));
  const reportes = [...pendientes, ...enviados];

  return (
    <ReportesContext.Provider value={{ reportes, enviarReporte, pendientesEnvio: pendientes.length }}>
      {children}
    </ReportesContext.Provider>
  );
}

export function useReportes() {
  return useContext(ReportesContext);
}
