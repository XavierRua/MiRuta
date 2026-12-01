import { createContext, useContext, useState } from 'react';
import { aTextoFecha } from '../utils/fechas';
import {
  DOCUMENTOS_POR_TIPO,
  DIAS_ADICIONALES_DEFECTO,
  DIAS_CONSULTA_DEFECTO,
  DIAS_AVISO_FIN,
  DIAS_AVISO_PAGO,
  DIAS_PRUEBA_DEFECTO,
  PLANES_INICIALES,
} from '../config/planes';
import { api } from '../services/api';
import { PAQUETE_BASE_INICIAL } from '../config/paqueteBase';

// Todo lo que maneja el administrador de la aplicación: empresas (clientes), planes, pagos, documentos,
// solicitudes de cambio de administrador, gastos de la plataforma y sus avisos.
// En la demo se guarda en el navegador; con Supabase son las tablas de las migraciones 0018 y 0019.
const PlataformaContext = createContext(null);
const CLAVE = 'miruta.plataforma.v2';

// ---------- Fechas ----------
export const sumarDias = (texto, n) => {
  const d = new Date(`${texto}T00:00`);
  d.setDate(d.getDate() + n);
  return aTextoFecha(d);
};
export const sumarMeses = (texto, n) => {
  const d = new Date(`${texto}T00:00`);
  d.setMonth(d.getMonth() + n);
  return aTextoFecha(d);
};
export const diasEntre = (desde, hasta) =>
  Math.round((new Date(`${hasta}T00:00`) - new Date(`${desde}T00:00`)) / 86400000);
export const fechaLarga = (t) =>
  t ? new Date(`${t}T00:00`).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const ahora = () => new Date().toISOString();
const nuevoId = (p) => `${p}-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
const soloDigitos = (v) => String(v ?? '').replace(/\D/g, '');
const normal = (v) =>
  String(v ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '');

// ---------- Estado de la empresa ----------
// Situación de la cuenta (la decide el administrador de la aplicación):
//   normal · revision (con o sin acceso) · historico (cliente que ya no está; datos conservados)
// Estado por pago: prueba · activa · por_vencer (7 días o menos) · gracia (días adicionales) · suspendida
export function estadoEmpresa(e, hoy = aTextoFecha(new Date())) {
  if (e.situacion === 'historico') {
    return {
      clave: 'historico',
      texto: 'Histórico',
      clase: 'muted',
      bloqueada: true,
      desde: e.historico?.fecha?.slice(0, 10),
    };
  }
  const pago = estadoPago(e, hoy);
  if (e.situacion === 'revision') {
    const conAcceso = !!e.revision?.conAcceso;
    return {
      clave: 'revision',
      texto: conAcceso ? 'En revisión' : 'En revisión · sin acceso',
      clase: 'warn',
      conAcceso,
      bloqueada: !conAcceso || pago.clave === 'suspendida',
      pago,
    };
  }
  return { ...pago, bloqueada: pago.clave === 'suspendida' };
}

// Tarjeta en la que aparece la empresa: activas · revision · suspendidas · historico
export function grupoEmpresa(e, hoy = aTextoFecha(new Date())) {
  const est = estadoEmpresa(e, hoy);
  if (est.clave === 'historico') return 'historico';
  if (est.clave === 'revision') return 'revision';
  if (est.clave === 'suspendida') return 'suspendidas';
  return 'activas';
}

// Desde cuándo está suspendida (texto AAAA-MM-DD) y cuántos días lleva
export function tiempoSuspendida(e, hoy = aTextoFecha(new Date())) {
  const est = estadoPago(e, hoy);
  if (est.clave !== 'suspendida') return null;
  const desde = e.suspendidaManual ? e.suspension?.fecha?.slice(0, 10) : est.desde;
  return desde ? { desde, dias: diasEntre(desde, hoy) } : null;
}

// Quién de la empresa puede entrar (tipo: 'admin' o 'perfil'; los trabajadores siguen la misma regla que 'perfil'):
//   total · consulta (solo ver y descargar) · ninguno
//   · Histórico: nadie desde el primer día.
//   · Suspendida: solo el administrador de la empresa, a consultar y descargar, durante los días de consulta
//     (30 por defecto, cambiables por empresa); los demás perfiles y los trabajadores, sin acceso desde el primer día.
//   · En revisión sin acceso: todos solo consultan.
export function accesoEmpresa(e, tipo, hoy = aTextoFecha(new Date())) {
  if (!e || tipo === 'plataforma') return { nivel: 'total' };
  const est = estadoEmpresa(e, hoy);
  if (est.clave === 'historico') return { nivel: 'ninguno', motivo: 'historico' };
  const susp = tiempoSuspendida(e, hoy);
  if (susp) {
    const hasta = sumarDias(susp.desde, (e.diasConsulta ?? DIAS_CONSULTA_DEFECTO) - 1);
    if (tipo !== 'admin') return { nivel: 'ninguno', motivo: 'suspendida', hasta };
    return hoy <= hasta
      ? { nivel: 'consulta', motivo: 'suspendida', hasta }
      : { nivel: 'ninguno', motivo: 'vencido', hasta };
  }
  if (est.clave === 'revision' && !est.conAcceso) return { nivel: 'consulta', motivo: 'revision' };
  return { nivel: 'total' };
}

// Hasta cuándo puede consultar el administrador de una empresa suspendida
export function consultaHasta(e, hoy = aTextoFecha(new Date())) {
  const susp = tiempoSuspendida(e, hoy);
  return susp ? sumarDias(susp.desde, (e.diasConsulta ?? DIAS_CONSULTA_DEFECTO) - 1) : null;
}

// Documentos que faltan o están vencidos (para "En revisión")
export function documentosFaltantes(e, documentos, hoy = aTextoFecha(new Date())) {
  const propios = documentos.filter((d) => d.empresaId === e.id);
  const faltan = (DOCUMENTOS_POR_TIPO[e.tipo] ?? DOCUMENTOS_POR_TIPO.juridica)
    .filter((p) => !propios.some((d) => d.clave === p.clave && d.versiones.length))
    .map((p) => p.nombre);
  const vencidos = propios.filter((d) => d.vence && d.vence < hoy).map((d) => `${d.nombre} (vencido)`);
  return [...faltan, ...vencidos];
}

function estadoPago(e, hoy) {
  if (e.suspendidaManual) return { clave: 'suspendida', texto: 'Suspendida', clase: 'danger', motivo: 'manual' };
  if (!e.pagadoHasta) {
    const hasta = sumarDias(e.creadaEn, Math.max(0, e.diasPrueba ?? 0) - 1);
    if ((e.diasPrueba ?? 0) > 0 && hoy <= hasta) {
      return { clave: 'prueba', texto: 'Prueba gratis', clase: 'info', hasta, restantes: diasEntre(hoy, hasta) };
    }
    return {
      clave: 'suspendida',
      texto: 'Terminó la prueba',
      clase: 'danger',
      motivo: 'prueba',
      desde: sumarDias(hasta, 1),
    };
  }
  if (hoy <= e.pagadoHasta) {
    const restantes = diasEntre(hoy, e.pagadoHasta);
    return restantes <= DIAS_AVISO_PAGO
      ? { clave: 'por_vencer', texto: 'Por vencer', clase: 'warn', hasta: e.pagadoHasta, restantes }
      : { clave: 'activa', texto: 'Al día', clase: 'ok', hasta: e.pagadoHasta };
  }
  const adicionales = e.diasAdicionales ?? DIAS_ADICIONALES_DEFECTO;
  const hasta = sumarDias(e.pagadoHasta, adicionales);
  if (hoy <= hasta) {
    return { clave: 'gracia', texto: 'Días adicionales', clase: 'warn', hasta, restantes: diasEntre(hoy, hasta) };
  }
  return {
    clave: 'suspendida',
    texto: 'Suspendida por falta de pago',
    clase: 'danger',
    motivo: 'pago',
    desde: sumarDias(hasta, 1),
  };
}

// Avisos de una empresa para hoy (al cliente y al administrador de la aplicación):
// prueba y días adicionales → 3 días antes, el último día y al suspender; pago → 7 días antes.
export function avisosEmpresa(e, hoy = aTextoFecha(new Date())) {
  if (e.situacion === 'historico' || e.situacion === 'revision') return [];
  const est = estadoEmpresa(e, hoy);
  const que = est.clave === 'prueba' ? 'la prueba gratis' : 'los días adicionales';
  if ((est.clave === 'prueba' || est.clave === 'gracia') && est.restantes <= DIAS_AVISO_FIN) {
    return [
      {
        nivel: est.restantes === 0 ? 'error' : 'advertencia',
        texto:
          est.restantes === 0
            ? `Hoy es el último día de ${que}. Mañana la cuenta se suspende si no se registra el pago.`
            : `${que[0].toUpperCase()}${que.slice(1)} terminan el ${fechaLarga(est.hasta)} (quedan ${est.restantes} ${
                est.restantes === 1 ? 'día' : 'días'
              }).`.replace('La prueba gratis terminan', 'La prueba gratis termina'),
      },
    ];
  }
  if (est.clave === 'por_vencer') {
    return [{ nivel: 'info', texto: `El plan vence el ${fechaLarga(est.hasta)}.` }];
  }
  if (est.clave === 'suspendida' && est.motivo !== 'manual' && diasEntre(est.desde, hoy) <= 7) {
    return [
      {
        nivel: 'error',
        texto:
          est.motivo === 'prueba'
            ? `La prueba gratis terminó y la cuenta se suspendió el ${fechaLarga(est.desde)}.`
            : `La cuenta se suspendió el ${fechaLarga(est.desde)} por falta de pago.`,
      },
    ];
  }
  return [];
}

// Valor de la diferencia al subir de plan en un plan anual: (anual nuevo − anual actual) × meses que faltan / 12
export function diferenciaAnual(e, planNuevo, hoy = aTextoFecha(new Date())) {
  const meses = Math.max(1, Math.ceil(diasEntre(hoy, e.pagadoHasta) / 30.4));
  const valor = Math.max(0, ((planNuevo.anual ?? planNuevo.mensual * 10) - (e.precio?.anual ?? 0)) * (meses / 12));
  return { meses, valor: Math.round(valor / 100) * 100 };
}

// Coincidencias con otras empresas (control de pruebas repetidas). datos: los de la empresa nueva o editada.
export function buscarCoincidencias(datos, empresas, excluirId) {
  const telefonos = (x) => [x.telefono, ...(x.contactos ?? []).map((c) => c.telefono)].map(soloDigitos).filter(Boolean);
  const correos = (x) =>
    [x.correoEmpresa, x.correoFacturacion, x.representante?.correo, x.administrador?.correo]
      .map((c) =>
        String(c ?? '')
          .trim()
          .toLowerCase(),
      )
      .filter(Boolean);
  const cedulas = (x) => [x.representante?.cedula, x.administrador?.cedula].map(soloDigitos).filter(Boolean);
  const misCedulasTrab = excluirId ? api.getTrabajadores(excluirId).map((t) => soloDigitos(t.cedula)) : [];

  return empresas
    .filter((e) => e.id !== excluirId)
    .map((e) => {
      const motivos = [];
      if (soloDigitos(datos.documento) && soloDigitos(datos.documento) === soloDigitos(e.documento)) {
        motivos.push(`mismo ${e.tipo === 'natural' ? 'número de cédula' : 'NIT'}`);
      }
      if (cedulas(datos).some((c) => cedulas(e).includes(c) || c === soloDigitos(e.documento))) {
        motivos.push('misma cédula del representante o del administrador');
      }
      if (telefonos(datos).some((t) => telefonos(e).includes(t))) motivos.push('mismo teléfono');
      if (correos(datos).some((c) => correos(e).includes(c))) motivos.push('mismo correo');
      if (
        normal(datos.direccion) &&
        normal(datos.direccion) === normal(e.direccion) &&
        datos.municipio === e.municipio
      ) {
        motivos.push('misma dirección');
      }
      const otrasCedulas = api.getTrabajadores(e.id).map((t) => soloDigitos(t.cedula));
      const repetidos = misCedulasTrab.filter((c) => otrasCedulas.includes(c)).length;
      if (repetidos)
        motivos.push(`${repetidos} ${repetidos === 1 ? 'trabajador' : 'trabajadores'} con la misma cédula`);
      return { empresa: e, motivos };
    })
    .filter((c) => c.motivos.length);
}

// ---------- Uso de cada empresa (detectar clientes en riesgo) ----------
// e.uso: { ultimoAccesoAdmin (ISO), usaronApp7d, reportes7d, esperados7d }.
// Con Supabase lo calcula la función uso_empresas() (0023): último ingreso del administrador a la web,
// trabajadores que abrieron la app en 7 días y reportes enviados contra esperados.
export const DIAS_SIN_ENTRAR_RIESGO = 14;
export function usoEmpresa(e, hoy = new Date()) {
  const conCelular = api.getTrabajadores(e.id).filter((t) => t.celular).length;
  const u = e.uso ?? {};
  const diasAdmin = u.ultimoAccesoAdmin ? Math.floor((hoy - new Date(u.ultimoAccesoAdmin)) / 86400000) : null;
  const pctApp = conCelular ? Math.round(((u.usaronApp7d ?? 0) / conCelular) * 100) : 0;
  const pctReportes = u.esperados7d ? Math.round(((u.reportes7d ?? 0) / u.esperados7d) * 100) : null;
  const motivos = [];
  if (!conCelular) motivos.push('ningún trabajador ha activado la app');
  else if (pctApp < 50)
    motivos.push(`solo ${u.usaronApp7d ?? 0} de ${conCelular} trabajadores usaron la app en 7 días`);
  if (pctReportes != null && pctReportes < 60) motivos.push(`envían el ${pctReportes} % de los reportes`);
  if (diasAdmin == null) motivos.push('el administrador nunca ha entrado a la web');
  else if (diasAdmin > DIAS_SIN_ENTRAR_RIESGO) motivos.push(`el administrador no entra hace ${diasAdmin} días`);
  const nivel = !conCelular
    ? { clave: 'sin_uso', texto: 'Sin uso', clase: 'danger' }
    : pctApp >= 80 && (pctReportes ?? 100) >= 70 && (diasAdmin ?? 99) <= 7
      ? { clave: 'alto', texto: 'Uso alto', clase: 'ok' }
      : pctApp >= 50 && (pctReportes ?? 100) >= 60
        ? { clave: 'medio', texto: 'Uso medio', clase: 'warn' }
        : { clave: 'bajo', texto: 'Uso bajo', clase: 'danger' };
  return {
    conCelular,
    usaronApp7d: u.usaronApp7d ?? 0,
    pctApp,
    pctReportes,
    diasAdmin,
    nivel,
    motivos,
    riesgo: motivos.length > 0,
  };
}

// ---------- Datos de ejemplo ----------
function ejemplo() {
  const hoy = aTextoFecha(new Date());
  const hace = (n) => sumarDias(hoy, -n);
  const precio = (id) => {
    const p = PLANES_INICIALES.find((x) => x.id === id);
    return { mensual: p.mensual, anual: p.anual };
  };
  const empresas = [
    {
      id: 'e1',
      tipo: 'juridica',
      nombre: 'Distribuciones Andina S.A.S.',
      acronimo: 'Andina',
      documento: '900456789',
      dv: '4',
      direccion: 'Cra. 43A # 1-50, oficina 802',
      departamento: 'Antioquia',
      municipio: 'Medellín',
      lat: 6.2087,
      lng: -75.5694,
      correoEmpresa: 'contacto@andina.com.co',
      correoFacturacion: 'facturacion@andina.com.co',
      telefono: '604 444 1020',
      contactos: [
        { nombre: 'Juan Restrepo', cargo: 'Jefe de operaciones', telefono: '310 555 2020' },
        { nombre: 'Marta López', cargo: 'Contadora', telefono: '315 222 4040' },
      ],
      representante: { nombre: 'Carolina Andrade', cedula: '43555111', correo: 'gerencia@andina.com.co' },
      administrador: {
        nombre: 'Paula Mejía',
        cedula: '1036555222',
        cargo: 'Coordinadora administrativa',
        telefono: '300 111 2233',
        correo: 'admin@andina.com.co',
      },
      adminAnteriores: [],
      planId: 'p10',
      planTrabajadores: 10,
      ciclo: 'mensual',
      precio: precio('p10'),
      diasPrueba: 15,
      diasAdicionales: 5,
      creadaEn: '2026-08-01',
      pagadoHasta: sumarDias(hoy, 20),
      suspendidaManual: false,
    },
    {
      id: 'e2',
      tipo: 'juridica',
      nombre: 'Mensajería Rápida Medellín S.A.S.',
      acronimo: 'MRM',
      documento: '901222333',
      dv: '9',
      direccion: 'Calle 10 # 52-30',
      departamento: 'Antioquia',
      municipio: 'Medellín',
      lat: 6.2005,
      lng: -75.5781,
      correoEmpresa: 'gerencia@mensajeriarapida.co',
      correoFacturacion: 'pagos@mensajeriarapida.co',
      telefono: '604 333 9090',
      contactos: [
        { nombre: 'Luis Gómez', cargo: 'Supervisor', telefono: '301 444 5566' },
        { nombre: '', cargo: '', telefono: '' },
      ],
      representante: { nombre: 'Andrés Toro', cedula: '71888999', correo: 'gerencia@mensajeriarapida.co' },
      administrador: {
        nombre: 'Andrés Toro',
        cedula: '71888999',
        cargo: 'Gerente',
        telefono: '300 555 0101',
        correo: 'gerencia@mensajeriarapida.co',
      },
      adminAnteriores: [],
      planId: 'p6',
      planTrabajadores: 6,
      ciclo: 'mensual',
      precio: precio('p6'),
      diasPrueba: 30,
      diasAdicionales: 5,
      creadaEn: '2026-09-15',
      pagadoHasta: hace(3),
      suspendidaManual: false,
    },
    {
      id: 'e3',
      tipo: 'natural',
      nombre: 'Jorge Iván Cardona',
      acronimo: 'Instalaciones JC',
      documento: '98666777',
      dv: '',
      direccion: 'Calle 50 # 45-12',
      departamento: 'Antioquia',
      municipio: 'Bello',
      lat: 6.3373,
      lng: -75.5579,
      correoEmpresa: 'instalacionesjc@gmail.com',
      correoFacturacion: 'instalacionesjc@gmail.com',
      telefono: '312 777 8899',
      contactos: [
        { nombre: '', cargo: '', telefono: '' },
        { nombre: '', cargo: '', telefono: '' },
      ],
      representante: { nombre: 'Jorge Iván Cardona', cedula: '98666777', correo: 'instalacionesjc@gmail.com' },
      administrador: {
        nombre: 'Jorge Iván Cardona',
        cedula: '98666777',
        cargo: 'Propietario',
        telefono: '312 777 8899',
        correo: 'instalacionesjc@gmail.com',
      },
      adminAnteriores: [],
      planId: 'p4',
      planTrabajadores: 4,
      ciclo: 'mensual',
      precio: precio('p4'),
      diasPrueba: 15,
      diasAdicionales: 5,
      creadaEn: hace(12),
      pagadoHasta: null,
      suspendidaManual: false,
    },
  ];
  empresas.push({
    ...empresas[2],
    id: 'e4',
    tipo: 'juridica',
    nombre: 'Logística del Norte S.A.S.',
    acronimo: 'LogiNorte',
    documento: '900777888',
    dv: '2',
    direccion: 'Calle 80 # 65-20',
    municipio: 'Medellín',
    correoEmpresa: 'info@loginorte.co',
    correoFacturacion: 'info@loginorte.co',
    telefono: '604 222 3344',
    representante: { nombre: 'Sandra Ríos', cedula: '43999111', correo: 'gerencia@loginorte.co' },
    administrador: {
      nombre: 'Sandra Ríos',
      cedula: '43999111',
      cargo: 'Gerente',
      telefono: '300 999 1122',
      correo: 'gerencia@loginorte.co',
    },
    planId: 'p6',
    planTrabajadores: 6,
    precio: precio('p6'),
    creadaEn: '2026-03-01',
    pagadoHasta: '2026-07-31',
    suspendidaManual: false,
    situacion: 'historico',
    historico: { motivo: 'Terminó el contrato y no renovó', fecha: '2026-09-10T10:00:00', por: 'Xavier Rúa' },
    suspensiones: [
      { tipo: 'historico', motivo: 'Terminó el contrato y no renovó', fecha: '2026-09-10T10:00:00', por: 'Xavier Rúa' },
    ],
  });
  const haceIso = (dias) => new Date(Date.now() - dias * 86400000).toISOString();
  empresas[0].uso = { ultimoAccesoAdmin: haceIso(1), usaronApp7d: 6, reportes7d: 236, esperados7d: 270 };
  empresas[1].uso = { ultimoAccesoAdmin: haceIso(19), usaronApp7d: 0, reportes7d: 6, esperados7d: 45 };
  empresas[2].uso = { ultimoAccesoAdmin: haceIso(9), usaronApp7d: 0, reportes7d: 0, esperados7d: 0 };
  const version = (dias, nombre, quien) => ({
    id: nuevoId('v'),
    archivo: nombre,
    tamanoKB: 240,
    url: null,
    subidoEn: `${hace(dias)}T10:00:00`,
    subidoPor: quien,
  });
  const documentos = [
    {
      id: 'd1',
      empresaId: 'e1',
      clave: 'contrato',
      nombre: 'Contrato',
      vence: null,
      versiones: [version(120, 'contrato-andina-firmado.pdf', 'Xavier Rúa')],
    },
    {
      id: 'd2',
      empresaId: 'e1',
      clave: 'rut',
      nombre: 'RUT',
      vence: null,
      versiones: [version(120, 'rut-andina-2025.pdf', 'Xavier Rúa'), version(10, 'rut-andina-2026.pdf', 'Paula Mejía')],
    },
    {
      id: 'd3',
      empresaId: 'e1',
      clave: 'camara',
      nombre: 'Cámara de comercio',
      vence: sumarDias(hoy, 12),
      versiones: [version(80, 'camara-comercio-andina.pdf', 'Xavier Rúa')],
    },
  ];
  const solicitudes = [
    {
      id: 's1',
      empresaId: 'e2',
      creadaEn: `${hace(1)}T15:20:00`,
      solicitadaPor: 'Andrés Toro',
      anterior: empresas[1].administrador,
      nuevo: {
        nombre: 'Luis Gómez',
        cedula: '1017888444',
        cargo: 'Supervisor',
        telefono: '301 444 5566',
        correo: 'supervisor@mensajeriarapida.co',
      },
      motivo: 'El gerente delega el manejo de la plataforma al supervisor de operaciones.',
      soporte: { tipo: 'correo', correoRemitente: 'gerencia@mensajeriarapida.co', archivo: 'correo-solicitud.pdf' },
      estado: 'pendiente',
    },
  ];
  const pagos = [
    {
      id: 'pg1',
      empresaId: 'e1',
      fecha: hace(70),
      concepto: 'mensual',
      valor: 189900,
      hasta: sumarDias(hoy, -40),
      nota: 'Transferencia Bancolombia',
      registradoPor: 'Xavier Rúa',
    },
    {
      id: 'pg2',
      empresaId: 'e1',
      fecha: hace(40),
      concepto: 'mensual',
      valor: 189900,
      hasta: sumarDias(hoy, -10),
      nota: 'Transferencia Bancolombia',
      registradoPor: 'Xavier Rúa',
    },
    {
      id: 'pg3',
      empresaId: 'e1',
      fecha: hace(10),
      concepto: 'mensual',
      valor: 189900,
      hasta: sumarDias(hoy, 20),
      nota: 'Nequi',
      registradoPor: 'Xavier Rúa',
    },
    {
      id: 'pg4',
      empresaId: 'e2',
      fecha: hace(64),
      concepto: 'mensual',
      valor: 124900,
      hasta: hace(33),
      nota: '',
      registradoPor: 'Xavier Rúa',
    },
    {
      id: 'pg5',
      empresaId: 'e2',
      fecha: hace(34),
      concepto: 'mensual',
      valor: 124900,
      hasta: hace(3),
      nota: '',
      registradoPor: 'Xavier Rúa',
    },
  ];
  const gastos = [
    {
      id: 'g1',
      concepto: 'Base de datos',
      proveedor: 'Supabase (plan Pro)',
      valor: 25,
      moneda: 'USD',
      trm: 3300,
      frecuencia: 'mensual',
      fecha: hace(75),
      nota: '',
    },
    {
      id: 'g2',
      concepto: 'Cuenta de Apple (App Store)',
      proveedor: 'Apple',
      valor: 99,
      moneda: 'USD',
      trm: 3310,
      frecuencia: 'anual',
      fecha: hace(75),
      nota: '',
    },
    {
      id: 'g3',
      concepto: 'Cuenta de Google Play',
      proveedor: 'Google',
      valor: 25,
      moneda: 'USD',
      trm: 3310,
      frecuencia: 'unica',
      fecha: hace(75),
      nota: '',
    },
    {
      id: 'g4',
      concepto: 'Dominio miruta.co',
      proveedor: 'Registrador',
      valor: 90000,
      moneda: 'COP',
      trm: null,
      frecuencia: 'anual',
      fecha: hace(75),
      nota: '',
    },
  ];
  const notificaciones = [
    {
      id: 'n1',
      fecha: `${hace(10)}T09:15:00`,
      empresaId: 'e1',
      texto: 'Paula Mejía subió una nueva versión del RUT.',
      leida: false,
    },
    {
      id: 'n2',
      fecha: `${hace(1)}T15:20:00`,
      empresaId: 'e2',
      texto: 'Nueva solicitud de cambio de administrador.',
      leida: false,
    },
  ];
  return {
    empresas,
    planes: PLANES_INICIALES,
    documentos,
    solicitudes,
    pagos,
    gastos,
    notificaciones,
    paqueteBase: { ...PAQUETE_BASE_INICIAL, actualizadoEn: null },
  };
}

function leer() {
  try {
    const d = JSON.parse(localStorage.getItem(CLAVE) ?? 'null');
    return d?.empresas ? d : ejemplo();
  } catch {
    return ejemplo();
  }
}

export function PlataformaProvider({ children }) {
  const [datos, setDatos] = useState(leer);
  const guardar = (cambio) =>
    setDatos((d) => {
      const nuevo = { ...d, ...cambio(d) };
      try {
        localStorage.setItem(CLAVE, JSON.stringify(nuevo));
      } catch {
        // archivo muy pesado para el navegador: queda en memoria mientras la página esté abierta
      }
      return nuevo;
    });
  const { empresas, planes, documentos, solicitudes, pagos, gastos, notificaciones } = datos;
  const paqueteBase = datos.paqueteBase ?? PAQUETE_BASE_INICIAL;
  const planDe = (e) => planes.find((p) => p.id === e?.planId);
  const notificar = (s, empresaId, texto) => ({
    notificaciones: [{ id: nuevoId('n'), fecha: ahora(), empresaId, texto, leida: false }, ...s.notificaciones],
  });

  // ---------- Empresas ----------
  const crearEmpresa = (d) => {
    const plan = planes.find((p) => p.id === d.planId);
    const nueva = {
      id: nuevoId('e'),
      adminAnteriores: [],
      suspendidaManual: false,
      creadaEn: aTextoFecha(new Date()),
      pagadoHasta: null,
      ciclo: 'mensual',
      diasPrueba: DIAS_PRUEBA_DEFECTO,
      diasAdicionales: DIAS_ADICIONALES_DEFECTO,
      diasConsulta: DIAS_CONSULTA_DEFECTO,
      ...d,
      planTrabajadores: plan?.trabajadores ?? 0,
      precio: { mensual: plan?.mensual ?? 0, anual: plan?.anual ?? null },
      // Configuración con la que arrancó (copia del paquete base de ese momento)
      configInicial: { ...paqueteBase, aplicadoEn: ahora() },
      uso: null,
    };
    guardar((s) => ({ empresas: [...s.empresas, nueva] }));
    return nueva;
  };
  // Cambios de estado de la cuenta, siempre con motivo (queda el historial en la empresa y en la bitácora):
  //   suspender · reactivar · revision (con o sin acceso) · aprobar (sale de revisión)
  //   historico (solo si está suspendida) · restablecer (del histórico pasa a revisión sin acceso)
  const cambiarEstadoCuenta = (id, accion, motivo, quien, conAcceso = true) =>
    guardar((s) => ({
      empresas: s.empresas.map((e) => {
        if (e.id !== id) return e;
        const fecha = ahora();
        const cambio = {
          suspender: { suspendidaManual: true, suspension: { motivo, fecha, por: quien } },
          reactivar: { suspendidaManual: false, suspension: null },
          revision: { situacion: 'revision', revision: { motivo, conAcceso, fecha, por: quien } },
          aprobar: { situacion: 'normal', revision: null },
          historico: { situacion: 'historico', historico: { motivo, fecha, por: quien } },
          restablecer: {
            situacion: 'revision',
            historico: null,
            suspendidaManual: false,
            suspension: null,
            revision: { motivo, conAcceso: false, fecha, por: quien },
          },
        }[accion];
        return {
          ...e,
          ...cambio,
          suspensiones: [{ tipo: accion, motivo, fecha, por: quien, conAcceso }, ...(e.suspensiones ?? [])],
        };
      }),
    }));
  const editarEmpresa = (id, cambio) =>
    guardar((s) => ({ empresas: s.empresas.map((e) => (e.id === id ? { ...e, ...cambio } : e)) }));

  // ---------- Planes ----------
  const guardarPlan = (plan) =>
    guardar((s) => ({
      planes: (s.planes.some((p) => p.id === plan.id)
        ? s.planes.map((p) => (p.id === plan.id ? plan : p))
        : [...s.planes, { ...plan, id: nuevoId('p') }]
      ).sort((a, b) => a.trabajadores - b.trabajadores),
    }));

  // Subir o bajar de plan. Devuelve qué pasó, para mostrarlo y dejarlo en la bitácora.
  //  · Subir, mensual o en prueba: se aplica ya; el valor nuevo se cobra desde el siguiente mes.
  //  · Subir, anual: queda pendiente la diferencia (un solo pago); se activa al registrar ese pago.
  //  · Bajar: se aplica en la siguiente renovación.
  const cambiarPlan = (empresaId, planIdNuevo) => {
    const e = empresas.find((x) => x.id === empresaId);
    const nuevo = planes.find((p) => p.id === planIdNuevo);
    const actual = planDe(e);
    if (!e || !nuevo || nuevo.id === e.planId) return null;
    if (nuevo.trabajadores < (actual?.trabajadores ?? 0)) {
      editarEmpresa(empresaId, { planProximo: nuevo.id, planPendiente: null });
      return { tipo: 'bajar', texto: `Pasa a ${nuevo.nombre} en la siguiente renovación.` };
    }
    if (e.ciclo === 'anual' && e.pagadoHasta) {
      const dif = diferenciaAnual(e, nuevo);
      editarEmpresa(empresaId, {
        planPendiente: { planId: nuevo.id, valor: dif.valor, meses: dif.meses },
        planProximo: null,
      });
      return {
        tipo: 'pendiente',
        texto: `Diferencia por ${dif.meses} ${dif.meses === 1 ? 'mes' : 'meses'}: un solo pago. ${nuevo.nombre} se activa al registrarlo.`,
        valor: dif.valor,
      };
    }
    editarEmpresa(empresaId, {
      planId: nuevo.id,
      planTrabajadores: nuevo.trabajadores,
      planPendiente: null,
      planProximo: null,
    });
    return {
      tipo: 'inmediato',
      texto: e.pagadoHasta
        ? `${nuevo.nombre} activo desde hoy; el valor nuevo se cobra desde el siguiente mes.`
        : `${nuevo.nombre} activo desde hoy.`,
    };
  };

  // Pago: mensual (+1 mes), anual (+12 meses) o diferencia (activa el plan pendiente).
  // En la renovación se aplica el plan próximo (si bajó) y el precio vigente del plan.
  const registrarPago = (empresaId, { concepto, valor, fecha, nota }, quien) => {
    const e = empresas.find((x) => x.id === empresaId);
    if (!e) return null;
    let cambio = {};
    let hasta = e.pagadoHasta;
    if (concepto === 'diferencia' && e.planPendiente) {
      const p = planes.find((x) => x.id === e.planPendiente.planId);
      cambio = {
        planId: p.id,
        planTrabajadores: p.trabajadores,
        planPendiente: null,
        precio: { ...e.precio, anual: (e.precio?.anual ?? 0) + e.planPendiente.valor },
      };
    } else {
      const hoy = aTextoFecha(new Date());
      const base = e.pagadoHasta && e.pagadoHasta >= hoy ? sumarDias(e.pagadoHasta, 1) : hoy;
      hasta = sumarDias(sumarMeses(base, concepto === 'anual' ? 12 : 1), -1);
      const p = planes.find((x) => x.id === (e.planProximo ?? e.planId));
      cambio = {
        pagadoHasta: hasta,
        ciclo: concepto === 'anual' ? 'anual' : 'mensual',
        planId: p.id,
        planTrabajadores: p.trabajadores,
        planProximo: null,
        precio: { mensual: p.mensual, anual: p.anual },
      };
    }
    guardar((s) => ({
      empresas: s.empresas.map((x) => (x.id === empresaId ? { ...x, ...cambio } : x)),
      pagos: [
        { id: nuevoId('pg'), empresaId, fecha, concepto, valor: Number(valor) || 0, hasta, nota, registradoPor: quien },
        ...s.pagos,
      ],
    }));
    return { hasta, cambio };
  };

  // ---------- Documentos ----------
  // El administrador de la empresa también sube; cada vez llega una notificación al de la aplicación.
  const subirDocumento = (empresaId, { docId, clave, nombre, vence }, archivo, quien, desdeEmpresa) => {
    const version = { id: nuevoId('v'), ...archivo, subidoEn: ahora(), subidoPor: quien };
    const existente = documentos.find((d) => d.id === docId);
    const texto = `${quien} ${existente ? 'subió una nueva versión de' : 'subió'} ${existente?.nombre ?? nombre}.`;
    guardar((s) => ({
      documentos: existente
        ? s.documentos.map((d) =>
            d.id === docId ? { ...d, vence: vence ?? d.vence, versiones: [...d.versiones, version] } : d,
          )
        : [...s.documentos, { id: nuevoId('d'), empresaId, clave, nombre, vence: vence || null, versiones: [version] }],
      ...(desdeEmpresa ? notificar(s, empresaId, texto) : {}),
    }));
    return texto;
  };
  const cambiarVencimiento = (docId, vence) =>
    guardar((s) => ({ documentos: s.documentos.map((d) => (d.id === docId ? { ...d, vence: vence || null } : d)) }));
  // Solo el administrador de la aplicación
  const borrarVersion = (docId, versionId) =>
    guardar((s) => ({
      documentos: s.documentos
        .map((d) => (d.id === docId ? { ...d, versiones: d.versiones.filter((v) => v.id !== versionId) } : d))
        .filter((d) => d.versiones.length),
    }));
  const borrarDocumento = (docId) => guardar((s) => ({ documentos: s.documentos.filter((d) => d.id !== docId) }));

  // ---------- Cambio de administrador ----------
  const crearSolicitud = (empresaId, { nuevo, motivo, soporte }, quien) => {
    const e = empresas.find((x) => x.id === empresaId);
    const solicitud = {
      id: nuevoId('s'),
      empresaId,
      creadaEn: ahora(),
      solicitadaPor: quien,
      anterior: e.administrador,
      nuevo,
      motivo,
      soporte,
      estado: 'pendiente',
    };
    guardar((s) => ({
      solicitudes: [solicitud, ...s.solicitudes],
      ...notificar(s, empresaId, `Nueva solicitud de cambio de administrador (${nuevo.nombre}).`),
    }));
    return solicitud;
  };
  const resolverSolicitud = (id, aprobar, motivoRechazo, quien) => {
    const sol = solicitudes.find((x) => x.id === id);
    if (!sol || sol.estado !== 'pendiente') return;
    const hoy = aTextoFecha(new Date());
    guardar((s) => ({
      solicitudes: s.solicitudes.map((x) =>
        x.id === id
          ? {
              ...x,
              estado: aprobar ? 'aprobada' : 'rechazada',
              resueltaPor: quien,
              resueltaEn: ahora(),
              motivoRechazo: aprobar ? null : motivoRechazo,
            }
          : x,
      ),
      empresas: aprobar
        ? s.empresas.map((e) =>
            e.id === sol.empresaId
              ? {
                  ...e,
                  administrador: sol.nuevo,
                  adminAnteriores: [...(e.adminAnteriores ?? []), { ...e.administrador, hasta: hoy, solicitud: id }],
                }
              : e,
          )
        : s.empresas,
    }));
  };

  // ---------- Gastos de la plataforma ----------
  const guardarGasto = (g) =>
    guardar((s) => ({
      gastos: s.gastos.some((x) => x.id === g.id)
        ? s.gastos.map((x) => (x.id === g.id ? g : x))
        : [{ ...g, id: nuevoId('g') }, ...s.gastos],
    }));
  const borrarGasto = (id) => guardar((s) => ({ gastos: s.gastos.filter((x) => x.id !== id) }));

  // Configuración inicial para empresas nuevas (no cambia las que ya existen)
  const guardarPaqueteBase = (paquete, quien) =>
    guardar(() => ({ paqueteBase: { ...paquete, actualizadoEn: ahora(), actualizadoPor: quien } }));
  // Demo: el administrador de la empresa entró a la web (con Supabase sale del inicio de sesión)
  const marcarAccesoAdmin = (id) =>
    guardar((s) => ({
      empresas: s.empresas.map((e) =>
        e.id === id ? { ...e, uso: { ...(e.uso ?? {}), ultimoAccesoAdmin: ahora() } } : e,
      ),
    }));

  const marcarLeidas = () => guardar((s) => ({ notificaciones: s.notificaciones.map((n) => ({ ...n, leida: true })) }));

  return (
    <PlataformaContext.Provider
      value={{
        empresas,
        planes,
        documentos,
        solicitudes,
        pagos,
        gastos,
        notificaciones,
        planDe,
        crearEmpresa,
        editarEmpresa,
        cambiarEstadoCuenta,
        guardarPlan,
        cambiarPlan,
        registrarPago,
        subirDocumento,
        cambiarVencimiento,
        borrarVersion,
        borrarDocumento,
        crearSolicitud,
        resolverSolicitud,
        guardarGasto,
        borrarGasto,
        marcarLeidas,
        paqueteBase,
        guardarPaqueteBase,
        marcarAccesoAdmin,
      }}
    >
      {children}
    </PlataformaContext.Provider>
  );
}

export function usePlataforma() {
  return useContext(PlataformaContext);
}

// ---------- Resultados del mes (ingresos vs. gastos) ----------
// Gastos en pesos: en dólares se usa la TRM registrada. Mensual: todos los meses desde su fecha;
// anual: valor / 12 durante 12 meses; pago único: solo el mes de su fecha.
export function resultadosMensuales(pagos, gastos, meses = 6, hoy = new Date()) {
  const lista = [];
  for (let i = meses - 1; i >= 0; i--) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
    const clave = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const ingresos = pagos.filter((p) => p.fecha.slice(0, 7) === clave).reduce((t, p) => t + p.valor, 0);
    const gastosMes = gastos.reduce((t, g) => {
      const inicio = g.fecha.slice(0, 7);
      const enPesos = g.moneda === 'USD' ? g.valor * (Number(g.trm) || 0) : g.valor;
      const mesesDesde =
        (d.getFullYear() - Number(inicio.slice(0, 4))) * 12 + (d.getMonth() + 1 - Number(inicio.slice(5, 7)));
      if (mesesDesde < 0) return t;
      if (g.frecuencia === 'mensual') return t + enPesos;
      if (g.frecuencia === 'anual') return t + enPesos / 12;
      return t + (mesesDesde === 0 ? enPesos : 0);
    }, 0);
    lista.push({
      clave,
      texto: d.toLocaleDateString('es-CO', { month: 'short', year: '2-digit' }),
      ingresos,
      gastos: Math.round(gastosMes),
      queda: ingresos - Math.round(gastosMes),
    });
  }
  return lista;
}
