import { useMemo, useState } from 'react';
import { FiDownload, FiFileText } from 'react-icons/fi';
import { useBitacora } from '../../context/BitacoraContext';
import { descargarExcel, descargarPdf } from '../../utils/exportar';

const hora = (iso) =>
  new Date(iso).toLocaleString('es-CO', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

// Tipos para filtrar el historial (por palabras de la acción)
export const TIPOS_BITACORA = [
  ['estado', 'Estado de la cuenta', /suspend|reactiv|revisi|histórico|restableci/i],
  ['pagos', 'Pagos y plan', /pago|plan|días de prueba|adicionales/i],
  ['datos', 'Datos y logo', /creó la empresa|datos de la empresa|logo/i],
  ['documentos', 'Documentos', /documento|versión/i],
  ['administrador', 'Administrador', /administrador/i],
  ['entradas', 'Entradas de MiRuta', /entró a la empresa/i],
];
export const tipoDe = (r) => TIPOS_BITACORA.find(([, , re]) => re.test(r.accion))?.[0] ?? 'otros';

// Historial de una empresa (pestaña de la ficha): todo lo que quedó en la bitácora con filtros, sin descargar
export default function HistorialEmpresa({ empresa: e }) {
  const { registros } = useBitacora();
  const [tipo, setTipo] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [texto, setTexto] = useState('');

  const lista = useMemo(() => {
    const t = texto.trim().toLowerCase();
    return registros.filter((r) => {
      const f = r.fecha.slice(0, 10);
      return (
        r.empresaId === e.id &&
        (!tipo || tipoDe(r) === tipo) &&
        (!desde || f >= desde) &&
        (!hasta || f <= hasta) &&
        (!t || `${r.quien} ${r.accion} ${r.detalle} ${r.antes ?? ''} ${r.despues ?? ''}`.toLowerCase().includes(t))
      );
    });
  }, [registros, e.id, tipo, desde, hasta, texto]);

  const columnas = ['Fecha y hora', 'Quién', 'Qué hizo', 'Detalle', 'Antes', 'Después'];
  const filas = lista.map((r) => [hora(r.fecha), r.quien, r.accion, r.detalle, r.antes ?? '', r.despues ?? '']);
  const titulo = `Historial de ${e.nombre}`;

  return (
    <div className="historial-empresa">
      <div className="barra">
        <select value={tipo} onChange={(x) => setTipo(x.target.value)}>
          <option value="">Todo</option>
          {TIPOS_BITACORA.map(([id, t]) => (
            <option key={id} value={id}>
              {t}
            </option>
          ))}
          <option value="otros">Otros (configuración, horarios…)</option>
        </select>
        <label className="campo-fecha">
          Desde
          <input type="date" value={desde} onChange={(x) => setDesde(x.target.value)} />
        </label>
        <label className="campo-fecha">
          Hasta
          <input type="date" value={hasta} onChange={(x) => setHasta(x.target.value)} />
        </label>
        <input placeholder="Buscar" value={texto} onChange={(x) => setTexto(x.target.value)} />
        <button
          className="btn"
          onClick={() =>
            descargarExcel(`MiRuta-Historial-${e.acronimo || e.id}`, [
              { nombre: 'Historial', filas: [columnas, ...filas] },
            ])
          }
        >
          <FiDownload /> Excel
        </button>
        <button
          className="btn"
          onClick={() =>
            descargarPdf(titulo, `${lista.length} registros`, [{ titulo: 'Historial', filas: [columnas, ...filas] }])
          }
        >
          <FiFileText /> PDF
        </button>
      </div>
      <table>
        <thead>
          <tr>
            {columnas.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lista.slice(0, 300).map((r) => (
            <tr key={r.id}>
              <td>{hora(r.fecha)}</td>
              <td>
                <strong>{r.quien}</strong>
                <small className="bloque">{r.perfil}</small>
              </td>
              <td>{r.accion}</td>
              <td className="celda-texto">{r.detalle}</td>
              <td>{r.antes ? <span className="texto-tachado">{r.antes}</span> : '—'}</td>
              <td>{r.despues ?? '—'}</td>
            </tr>
          ))}
          {lista.length === 0 && (
            <tr>
              <td colSpan={6} className="vacio">
                No hay registros con estos filtros.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <small className="nota">
        {lista.length} registros. Sale de la bitácora: no se puede borrar ni editar y se guarda 5 años.
      </small>
    </div>
  );
}
