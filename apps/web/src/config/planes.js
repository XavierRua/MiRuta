// Planes, documentos y listas de la sección "Empresas y planes" (solo el administrador de la aplicación).
// Precios iniciales en pesos colombianos, IVA aparte (docs/definicion.md, 1 de diciembre de 2026).
// Se cambian desde la web (pestaña Planes); estos son solo los valores con los que arranca la demo.

export const PLANES_INICIALES = [
  { id: 'p2', nombre: 'Inicio', trabajadores: 2, mensual: 49900, anual: 499000, activo: true },
  { id: 'p4', nombre: 'Básico', trabajadores: 4, mensual: 89900, anual: 899000, activo: true },
  { id: 'p6', nombre: 'Pyme 6', trabajadores: 6, mensual: 124900, anual: 1249000, activo: true },
  { id: 'p10', nombre: 'Pyme 10', trabajadores: 10, mensual: 189900, anual: 1899000, activo: true },
  { id: 'p16', nombre: 'Crecimiento 16', trabajadores: 16, mensual: 279900, anual: 2799000, activo: true },
  { id: 'p20', nombre: 'Crecimiento 20', trabajadores: 20, mensual: 329900, anual: 3299000, activo: true },
  { id: 'p30', nombre: 'Empresa 30', trabajadores: 30, mensual: 449900, anual: 4499000, activo: true },
  { id: 'p50', nombre: 'Empresa 50', trabajadores: 50, mensual: 690000, anual: 6900000, activo: true },
  { id: 'p100', nombre: 'Corporativo 100', trabajadores: 100, mensual: 1190000, anual: 11900000, activo: true },
];

// Valores sugeridos al crear una empresa (se pueden cambiar en cada una)
export const DIAS_PRUEBA_DEFECTO = 15;
export const DIAS_ADICIONALES_DEFECTO = 5;
// Suspendida: días que el administrador de la empresa puede entrar a consultar y descargar (luego, nadie)
export const DIAS_CONSULTA_DEFECTO = 30;
export const DIAS_AVISO_PAGO = 7; // aviso de pago antes del vencimiento
export const DIAS_AVISO_FIN = 3; // aviso de fin de la prueba o de los días adicionales

// Documentos predefinidos según el tipo de cliente (además, "otro documento" con nombre libre)
export const DOCUMENTOS_POR_TIPO = {
  juridica: [
    { clave: 'contrato', nombre: 'Contrato' },
    { clave: 'rut', nombre: 'RUT' },
    { clave: 'camara', nombre: 'Cámara de comercio' },
    { clave: 'cedula_rl', nombre: 'Cédula del representante legal' },
  ],
  natural: [
    { clave: 'contrato', nombre: 'Contrato' },
    { clave: 'rut', nombre: 'RUT' },
    { clave: 'cedula', nombre: 'Cédula' },
  ],
};

export const DEPARTAMENTOS = [
  'Amazonas',
  'Antioquia',
  'Arauca',
  'Atlántico',
  'Bogotá D.C.',
  'Bolívar',
  'Boyacá',
  'Caldas',
  'Caquetá',
  'Casanare',
  'Cauca',
  'Cesar',
  'Chocó',
  'Córdoba',
  'Cundinamarca',
  'Guainía',
  'Guaviare',
  'Huila',
  'La Guajira',
  'Magdalena',
  'Meta',
  'Nariño',
  'Norte de Santander',
  'Putumayo',
  'Quindío',
  'Risaralda',
  'San Andrés y Providencia',
  'Santander',
  'Sucre',
  'Tolima',
  'Valle del Cauca',
  'Vaupés',
  'Vichada',
];

// Municipios sugeridos (se puede escribir cualquiera)
export const MUNICIPIOS_SUGERIDOS = [
  'Medellín',
  'Bello',
  'Envigado',
  'Itagüí',
  'Sabaneta',
  'Rionegro',
  'Bogotá',
  'Soacha',
  'Chía',
  'Cali',
  'Palmira',
  'Barranquilla',
  'Soledad',
  'Cartagena',
  'Bucaramanga',
  'Floridablanca',
  'Pereira',
  'Manizales',
  'Armenia',
  'Cúcuta',
  'Ibagué',
  'Villavicencio',
  'Santa Marta',
  'Montería',
  'Pasto',
  'Neiva',
  'Valledupar',
  'Tunja',
  'Popayán',
  'Sincelejo',
  'Riohacha',
  'Yopal',
  'Quibdó',
  'Florencia',
];

// Gastos de la plataforma (sugerencias para el registro)
export const GASTOS_SUGERIDOS = [
  { concepto: 'Base de datos', proveedor: 'Supabase (plan Pro)', valor: 25, moneda: 'USD', frecuencia: 'mensual' },
  { concepto: 'Cuenta de Apple (App Store)', proveedor: 'Apple', valor: 99, moneda: 'USD', frecuencia: 'anual' },
  { concepto: 'Cuenta de Google Play', proveedor: 'Google', valor: 25, moneda: 'USD', frecuencia: 'unica' },
  { concepto: 'Fotos', proveedor: 'Cloudflare R2', valor: 0, moneda: 'USD', frecuencia: 'mensual' },
  { concepto: 'Dominio', proveedor: '', valor: 0, moneda: 'COP', frecuencia: 'anual' },
];

export const FRECUENCIAS = { mensual: 'Mensual', anual: 'Anual', unica: 'Pago único' };

// Dígito de verificación del NIT (algoritmo de la DIAN)
export function digitoVerificacion(nit) {
  const n = String(nit ?? '').replace(/\D/g, '');
  if (!n) return '';
  const pesos = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];
  let suma = 0;
  [...n].reverse().forEach((d, i) => {
    suma += Number(d) * (pesos[i] ?? 0);
  });
  const r = suma % 11;
  return String(r > 1 ? 11 - r : r);
}

export const pesos = (v) =>
  v == null || v === ''
    ? '—'
    : Number(v).toLocaleString('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
