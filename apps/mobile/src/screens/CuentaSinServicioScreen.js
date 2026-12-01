import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { color } from '../theme/colors';
import { config } from '../config/app';
import { simularEstadoCuenta } from '../services/cuenta';

// La empresa tiene la cuenta suspendida o ya no tiene servicio con MiRuta: el trabajador no tiene acceso.
// No se registran recorridos, reportes ni formularios, y no se pide la ubicación.
export default function CuentaSinServicioScreen({ estado }) {
  const historico = estado === 'historico';
  return (
    <SafeAreaView style={s.fondo}>
      <View style={s.contenido}>
        <View style={s.icono}>
          <Ionicons name={historico ? 'archive' : 'pause-circle'} size={34} color={color.rojo} />
        </View>
        <Text style={s.titulo}>{historico ? 'Sin servicio' : 'Cuenta suspendida'}</Text>
        <Text style={s.texto}>
          {historico
            ? 'Tu empresa ya no tiene servicio activo con MiRuta.'
            : 'Tu empresa tiene la cuenta de MiRuta suspendida.'}{' '}
          Mientras tanto no puedes usar la app: no se registra tu ubicación, ni tus reportes ni formularios.
        </Text>
        <Text style={s.texto}>Si tienes dudas, comunícate con tu empresa.</Text>
        {config.modoDemo && (
          <Pressable style={s.demo} onPress={() => simularEstadoCuenta('activa')}>
            <Text style={s.demoTexto}>Volver a activar la cuenta (solo en la demo)</Text>
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: color.fondo },
  contenido: { flex: 1, padding: 28, alignItems: 'center', justifyContent: 'center', gap: 14 },
  icono: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: color.rojoSuave,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titulo: { fontSize: 22, fontWeight: '800', color: color.texto },
  texto: { fontSize: 15, color: color.suave, textAlign: 'center', lineHeight: 22 },
  demo: { marginTop: 18 },
  demoTexto: { color: color.suave, fontSize: 12, textDecorationLine: 'underline' },
});
