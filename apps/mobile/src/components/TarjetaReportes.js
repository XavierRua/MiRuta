import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { color } from '../theme/colors';
import { config } from '../config/app';
import { HORA_SERVIDOR } from '../config/reportes';
import { cierreDe, franjasParaEnviar, hhmm, minutosRestantes } from '../utils/reportes';
import { nombrePausa, pausasEnVentana } from '../utils/pausas';
import { textoDuracion } from '../config/formularios';
import { useHorasExtra } from '../context/HorasExtraContext';
import { api } from '../services/api';
import { useReportes } from '../context/ReportesContext';

const info = {
  enviado: { icono: 'checkmark-circle', color: color.verde, texto: 'Enviado' },
  disponible: { icono: 'time', color: color.ambar, texto: 'Envíalo ahora' },
  no_reporto: { icono: 'close-circle', color: color.rojo, texto: 'No reportó' },
  proximo: { icono: 'ellipse-outline', color: color.suave, texto: 'Próximo' },
  excluida: { icono: 'school', color: color.morado, texto: 'No aplica (capacitación)' },
  en_pausa: { icono: 'pause-circle', color: color.morado, texto: 'En pausa' },
  // Hecho sin señal: está guardado en el celular y se envía solo cuando vuelva la señal
  guardado: { icono: 'cloud-upload', color: color.ambar, texto: 'Guardado (sin señal)' },
};

const esActividad = (p) => p.clase === 'actividad';

// Mensaje mientras dura la pausa: "Desayuno en curso. Tienes +15 min para enviar el reporte."
// o, para una actividad autorizada: "Estás en capacitación. Tienes +30 min para enviar el reporte."
function mensajePausa(p, min) {
  const extra = p.finPrevisto
    ? `Tienes +${textoDuracion(min)} para enviar el reporte.`
    : `Tu ventana se extiende mientras dure (+${textoDuracion(min)} hasta ahora).`;
  return esActividad(p) ? `Estás en ${nombrePausa(p)}. ${extra}` : `${p.texto} en curso. ${extra}`;
}

// Tarjeta de la pantalla Jornada: reportes de hoy y botón para enviar el de la hora actual
export default function TarjetaReportes({
  franjas,
  conEstado,
  reportes,
  ahora,
  horaVerificada,
  horaConocida,
  desfaseMin,
  onEnviar,
  cierreHoy,
  pausaActiva,
}) {
  const horarioHoy = api.getHorarioDia(ahora); // horario que configuró el administrador
  const { pendientesEnvio } = useReportes();
  // Sin señal se puede hacer el reporte si ya se conoce la hora oficial (se sincronizó al menos una vez)
  const sinSenal = !horaVerificada;
  const puedeHacer = horaVerificada || horaConocida;
  // Ventanas abiertas ahora (con una pausa pueden ser dos: la anterior extendida y la actual)
  const abiertas = franjasParaEnviar(franjas, reportes, config.modoDemo, ahora, !!horarioHoy);
  const siguiente = abiertas[0] ?? null;
  // Jornada finalizada: pasó el fin del horario + la hora de más, y no hay horas extras activas
  const { activa: extraActiva } = useHorasExtra();
  const cierre = cierreHoy; // fin del horario + hora de más (+ la extensión por pausas de la última ventana)
  const jornadaFinalizada = !!cierre && ahora >= cierre && !extraActiva;
  const enviados = conEstado.filter((f) => f.estado === 'enviado').length;
  const noReporto = conEstado.filter((f) => f.estado === 'no_reporto').length;
  // Ventanas que la pausa en curso está extendiendo (para el mensaje)
  const extendidasPorPausa = pausaActiva
    ? conEstado
        .map((f) => ({ f, r: pausasEnVentana(f, [pausaActiva], ahora) }))
        .filter(({ f, r }) => r.extensionMs > 0 && !f.enPausa && f.estado !== 'enviado')
    : [];
  const proxima = conEstado.find((f) => f.estado === 'proximo');

  return (
    <View style={s.tarjeta}>
      <View style={s.cab}>
        <Text style={s.titulo}>Reportes de actividad</Text>
        <Text style={s.contador}>
          {enviados} / {franjas.length || '—'}
        </Text>
      </View>
      <Text style={s.sub}>
        Cada reporte se envía dentro de su hora: el de las 9:00, entre 9:00 y 9:59. Hora oficial: {hhmm(ahora)}
      </Text>

      {sinSenal && !horaConocida && (
        <View style={s.aviso}>
          <Ionicons name="cloud-offline" size={18} color={color.rojo} />
          <Text style={s.avisoTexto}>
            Sin conexión: no podemos verificar la hora. Conéctate para enviar tu reporte.
          </Text>
        </View>
      )}
      {sinSenal && horaConocida && (
        <View style={[s.aviso, s.avisoSinSenal]}>
          <Ionicons name="cloud-offline" size={18} color={color.ambar} />
          <Text style={[s.avisoTexto, { color: color.ambar }]}>
            Sin señal. Haz tu reporte dentro de su hora: se guarda en el celular y se envía solo cuando vuelva la señal.
          </Text>
        </View>
      )}
      {pendientesEnvio > 0 && (
        <View style={[s.aviso, s.avisoSinSenal]}>
          <Ionicons name="cloud-upload" size={18} color={color.ambar} />
          <Text style={[s.avisoTexto, { color: color.ambar }]}>
            {pendientesEnvio === 1
              ? '1 reporte guardado esperando señal para enviarse.'
              : `${pendientesEnvio} reportes guardados esperando señal para enviarse.`}
          </Text>
        </View>
      )}
      {horaVerificada && Math.abs(desfaseMin) >= HORA_SERVIDOR.maxDesfaseMin && (
        <View style={s.aviso}>
          <Ionicons name="warning" size={18} color={color.rojo} />
          <Text style={s.avisoTexto}>
            La hora de tu celular está {desfaseMin > 0 ? 'adelantada' : 'atrasada'} {Math.abs(desfaseMin)} min. MiRuta
            usa la hora oficial.
          </Text>
        </View>
      )}

      {pausaActiva ? (
        // Durante la pausa: el botón se desactiva y los recordatorios de reporte se detienen
        <View style={s.pausa}>
          <View style={s.pausaFila}>
            <Ionicons name={pausaActiva.icono ?? 'pause-circle'} size={22} color={color.morado} />
            <Text style={s.pausaTitulo}>
              {extendidasPorPausa.length === 1
                ? mensajePausa(pausaActiva, extendidasPorPausa[0].r.extensionMin)
                : esActividad(pausaActiva)
                  ? `Estás en ${nombrePausa(pausaActiva)}.`
                  : `${pausaActiva.texto} en curso.`}
            </Text>
          </View>
          {extendidasPorPausa.length > 1 &&
            extendidasPorPausa.map(({ f }) => (
              <Text key={f.id} style={s.pausaLinea}>
                Ventana {hhmm(f.inicio)} extendida hasta las {hhmm(cierreDe(f))}
              </Text>
            ))}
          <View style={[s.boton, s.botonOff, s.botonPausa]}>
            <Ionicons name="camera" size={20} color="#fff" />
            <Text style={s.botonTexto}>Enviar reporte (en pausa)</Text>
          </View>
        </View>
      ) : jornadaFinalizada && !siguiente ? (
        <View style={[s.boton, s.botonOff, s.finalizada]}>
          <Ionicons name="lock-closed" size={20} color="#fff" />
          <View style={{ alignItems: 'center' }}>
            <Text style={s.botonTexto}>Jornada finalizada</Text>
            <Text style={s.botonSub}>No se pueden enviar más reportes. (Cerró a las {hhmm(cierre)})</Text>
          </View>
        </View>
      ) : abiertas.length ? (
        abiertas.map((f) => {
          const restan = minutosRestantes(f, ahora);
          return (
            <View key={f.id} style={{ gap: 6 }}>
              <Pressable
                style={[s.boton, restan <= 10 && s.botonUrgente, !puedeHacer && s.botonOff]}
                disabled={!puedeHacer}
                onPress={() => onEnviar(f)}
              >
                <Ionicons name="camera" size={20} color="#fff" />
                <View style={{ alignItems: 'center' }}>
                  <Text style={s.botonTexto}>
                    {sinSenal ? 'Hacer reporte' : 'Enviar reporte'} {f.etiqueta}
                  </Text>
                  <Text style={s.botonSub}>Cierra en {restan} min</Text>
                </View>
              </Pressable>
              {/* Al terminar la pausa: "Ventana extendida hasta las 9:15 por desayuno" */}
              {f.extensionMin > 0 && (
                <Text style={s.extendida}>
                  Ventana {hhmm(f.inicio)} extendida hasta las {hhmm(cierreDe(f))} por{' '}
                  {f.motivosExtension.map((m) => nombrePausa(m.pausa)).join(' y ')}
                </Text>
              )}
            </View>
          );
        })
      ) : (
        <View style={s.alDia}>
          <Ionicons name="checkmark-done" size={18} color={color.verde} />
          <Text style={s.alDiaTexto}>
            {proxima
              ? `Tu próximo reporte se habilita a las ${hhmm(proxima.inicio)}.`
              : cierre && !extraActiva
                ? `No tienes reportes pendientes. Los reportes de hoy cierran a las ${hhmm(cierre)}.`
                : 'No tienes reportes pendientes.'}
          </Text>
        </View>
      )}

      {noReporto > 0 && (
        <Text style={s.noReporto}>
          {noReporto} {noReporto === 1 ? 'hora' : 'horas'} sin reporte hoy. Ya no se pueden enviar.
        </Text>
      )}

      {conEstado.length > 0 && (
        <View style={s.lista}>
          {conEstado.map((f) => {
            const i = info[f.estado === 'enviado' && f.reporte?.pendienteEnvio ? 'guardado' : f.estado];
            // Texto de la ventana: "En pausa – Almuerzo", "Extendida hasta 9:15" o el estado normal
            const texto =
              f.estado === 'en_pausa'
                ? `En pausa – ${f.enPausa.texto}`
                : f.estado === 'disponible' && f.extensionMin
                  ? `Extendida hasta ${hhmm(cierreDe(f))}`
                  : f.estado === 'enviado' && f.reporte?.pendienteEnvio
                    ? i.texto
                    : f.estado === 'enviado' && f.reporte?.extensionMin
                      ? `Enviado (+${f.reporte.extensionMin} min)`
                      : i.texto;
            return (
              <View key={f.id} style={s.fila}>
                <Ionicons name={i.icono} size={18} color={i.color} />
                <Text style={s.franja}>
                  {f.etiqueta}
                  {f.extra ? <Text style={s.extra}> EXTRA</Text> : null}
                </Text>
                <Text style={[s.estado, { color: i.color }]} numberOfLines={1}>
                  {texto}
                </Text>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  finalizada: { backgroundColor: color.suave },
  tarjeta: { backgroundColor: color.tarjeta, borderRadius: 16, padding: 16, gap: 10 },
  cab: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  titulo: { fontWeight: '700', fontSize: 16, color: color.texto },
  contador: { fontWeight: '800', color: color.primario },
  sub: { color: color.suave, fontSize: 13, marginTop: -4, lineHeight: 18 },
  aviso: { flexDirection: 'row', gap: 8, backgroundColor: color.rojoSuave, borderRadius: 10, padding: 10 },
  avisoTexto: { flex: 1, color: color.rojo, fontSize: 13, lineHeight: 18 },
  avisoSinSenal: { backgroundColor: color.ambarSuave },
  boton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: color.primario,
    borderRadius: 12,
    paddingVertical: 12,
  },
  botonUrgente: { backgroundColor: color.rojo },
  botonOff: { opacity: 0.4 },
  botonTexto: { color: '#fff', fontWeight: '700', fontSize: 15 },
  botonSub: { color: 'rgba(255,255,255,0.9)', fontSize: 12 },
  alDia: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: color.verdeSuave,
    borderRadius: 10,
    padding: 10,
  },
  alDiaTexto: { flex: 1, color: color.verde, fontWeight: '600' },
  noReporto: { color: color.rojo, fontSize: 13, fontWeight: '600' },
  lista: { gap: 8, marginTop: 4 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  franja: { flex: 1, color: color.texto, fontVariant: ['tabular-nums'] },
  extra: { color: color.morado, fontWeight: '800', fontSize: 11 },
  estado: { fontSize: 13, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  pausa: { backgroundColor: color.moradoSuave, borderRadius: 12, padding: 12, gap: 8 },
  pausaFila: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pausaTitulo: { flex: 1, color: color.morado, fontWeight: '700', lineHeight: 19 },
  pausaLinea: { color: color.morado, fontSize: 13, marginLeft: 32 },
  botonPausa: { backgroundColor: color.morado },
  extendida: { color: color.morado, fontSize: 12, fontWeight: '600', textAlign: 'center' },
});
