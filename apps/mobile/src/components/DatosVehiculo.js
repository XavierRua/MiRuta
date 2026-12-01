import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { color } from '../theme/colors';

// Datos del vehículo propio: la empresa solo registró la placa; el trabajador completa el resto al registrarse.
export const TIPOS_VEHICULO = [
  ['moto', 'Moto', 'motorbike'],
  ['carro', 'Carro', 'car'],
  ['camioneta', 'Camioneta', 'car-estate'],
  ['camion', 'Camión', 'truck'],
];
const ANIO = new Date().getFullYear();

// Qué falta para que los datos estén completos ([] = completos)
export const faltanDatosVehiculo = (d) =>
  [
    !d?.tipo && 'tipo',
    !d?.marca?.trim() && 'marca',
    !d?.linea?.trim() && 'línea',
    !(Number(d?.anio) >= 1980 && Number(d?.anio) <= ANIO + 1) && 'modelo (año)',
    !d?.color?.trim() && 'color',
    !(Number(d?.cilindraje) > 0) && 'cilindraje',
  ].filter(Boolean);

export default function DatosVehiculo({ placa, valor, onCambiar }) {
  const d = valor ?? {};
  const campo = (k) => (t) => onCambiar({ ...d, [k]: t });
  const faltan = faltanDatosVehiculo(d);
  return (
    <View style={s.tarjeta}>
      <View style={s.cab}>
        <Text style={s.titulo}>Datos de tu vehículo</Text>
        <Text style={s.placa}>{placa}</Text>
      </View>
      <Text style={s.sub}>
        La empresa registró la placa. Completa lo demás como aparece en la tarjeta de propiedad.
      </Text>

      <Text style={s.etiqueta}>Tipo</Text>
      <View style={s.tipos}>
        {TIPOS_VEHICULO.map(([k, texto, icono]) => (
          <Pressable key={k} style={[s.tipo, d.tipo === k && s.tipoSel]} onPress={() => onCambiar({ ...d, tipo: k })}>
            <MaterialCommunityIcons name={icono} size={20} color={d.tipo === k ? '#fff' : color.texto} />
            <Text style={[s.tipoTexto, d.tipo === k && { color: '#fff' }]}>{texto}</Text>
          </Pressable>
        ))}
      </View>

      <View style={s.fila}>
        <Campo etiqueta="Marca" valor={d.marca} onCambiar={campo('marca')} ejemplo="Yamaha" />
        <Campo etiqueta="Línea" valor={d.linea} onCambiar={campo('linea')} ejemplo="FZ 2.0" />
      </View>
      <View style={s.fila}>
        <Campo etiqueta="Modelo (año)" valor={d.anio} onCambiar={campo('anio')} ejemplo="2022" numero max={4} />
        <Campo etiqueta="Color" valor={d.color} onCambiar={campo('color')} ejemplo="Azul" />
      </View>
      <View style={s.fila}>
        <Campo
          etiqueta="Cilindraje (cc)"
          valor={d.cilindraje}
          onCambiar={campo('cilindraje')}
          ejemplo="150"
          numero
          max={5}
        />
        <View style={{ flex: 1 }} />
      </View>

      <Text style={[s.estado, faltan.length ? s.falta : s.listo]}>
        {faltan.length ? `Falta: ${faltan.join(', ')}` : 'Datos completos'}
      </Text>
    </View>
  );
}

function Campo({ etiqueta, valor, onCambiar, ejemplo, numero, max }) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <Text style={s.etiqueta}>{etiqueta}</Text>
      <TextInput
        style={s.input}
        value={valor ?? ''}
        onChangeText={(t) => onCambiar(numero ? t.replace(/\D/g, '') : t)}
        placeholder={ejemplo}
        keyboardType={numero ? 'number-pad' : 'default'}
        maxLength={max}
      />
    </View>
  );
}

const s = StyleSheet.create({
  tarjeta: {
    backgroundColor: color.tarjeta,
    borderRadius: 16,
    padding: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: color.borde,
  },
  cab: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  titulo: { fontSize: 16, fontWeight: '700', color: color.texto },
  placa: {
    backgroundColor: color.amarillo,
    color: color.oscuro,
    fontWeight: '800',
    letterSpacing: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    overflow: 'hidden',
  },
  sub: { color: color.suave, fontSize: 13, lineHeight: 18 },
  etiqueta: { fontSize: 13, fontWeight: '600', color: color.texto },
  tipos: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  tipo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: color.borde,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  tipoSel: { backgroundColor: color.primario, borderColor: color.primario },
  tipoTexto: { fontWeight: '600', color: color.texto },
  fila: { flexDirection: 'row', gap: 10 },
  input: { borderWidth: 1, borderColor: color.borde, borderRadius: 10, padding: 10, color: color.texto },
  estado: { fontSize: 12, fontWeight: '600', marginTop: 4 },
  falta: { color: color.ambar },
  listo: { color: color.verde },
});
