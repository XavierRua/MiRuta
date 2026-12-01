import { useMemo, useState } from 'react';
import { FiDownload, FiFileText, FiLock } from 'react-icons/fi';
import FiltroPeriodo, { periodoInicial } from '../components/FiltroPeriodo';
import { useBitacora } from '../context/BitacoraContext';
import { useSesion } from '../context/SesionContext';
import { usePermisos } from '../context/PermisosContext';
import { usePlataforma } from '../context/PlataformaContext';
import { TIPOS_BITACORA, tipoDe } from '../components/empresas/HistorialEmpresa';
import { descargarExcel, descargarPdf } from '../utils/exportar';
import { deTextoFecha, validarRango } from '../utils/fechas';

const hora = (iso) =>
  new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

// Bitácora de la empresa (permiso web.bitacora.ver): quién hizo qué, cuándo y cómo estaba antes.
// Solo se consulta: nadie la puede borrar ni editar. Se guarda 5 años.
export default function BitacoraScreen() {
  const { registros } = useBitacora();
  const { empresaId } = useSesion();
  const { esPlataforma } = usePermisos();
  const { empresas } = usePlataforma();
  const [filtro, setFiltro] = useState(periodoInicial('Semana'));
  const [todo, setTodo] = useState(false); // todo el historial, sin fechas
  // Administrador de la aplicación: elegir la empresa (también las de histórico), todas o solo la plataforma
  const [deQuien, setDeQuien] = useState('actual');
  const [tipo, setTipo] = useState('');
  const nombreEmpresa = (id) => {
    if (!id) return 'Plataforma';
    const e = empresas.find((x) => x.id === id);
    return e ? e.acronimo || e.nombre : id;
  };
  const [quien, setQuien] = useState('');
  const [texto, setTexto] = useState('');
  const error = todo ? null : validarRango(filtro.desde, filtro.hasta);

  const objetivo = !esPlataforma || deQuien === 'actual' ? empresaId : deQuien;
  const deEmpresa = registros.filter((r) =>
    objetivo === 'todas' ? true : objetivo === 'plataforma' ? !r.empresaId : r.empresaId === objetivo,
  );
  const personas = [...new Set(deEmpresa.map((r) => r.quien))].sort();
  const lista = useMemo(() => {
    if (error) return [];
    const desde = deTextoFecha(filtro.desde);
    const hasta = new Date(deTextoFecha(filtro.hasta).getTime() + 86399999);
    const t = texto.trim().toLowerCase();
    return deEmpresa.filter((r) => {
      const f = new Date(r.fecha);
      return (
        (todo || (f >= desde && f <= hasta)) &&
        (!tipo || tipoDe(r) === tipo) &&
        (!quien || r.quien === quien) &&
        (!t || `${r.accion} ${r.detalle} ${r.antes ?? ''} ${r.despues ?? ''}`.toLowerCase().includes(t))
      );
    });
  }, [deEmpresa.length, filtro, quien, texto, error, objetivo, todo, tipo]);

  const conEmpresa = objetivo === 'todas';
  const columnas = [
    'Fecha y hora',
    ...(conEmpresa ? ['Empresa'] : []),
    'Quién',
    'Perfil',
    'Qué hizo',
    'Detalle',
    'Antes',
    'Después',
  ];
  const filas = lista.map((r) => [
    hora(r.fecha),
    ...(conEmpresa ? [nombreEmpresa(r.empresaId)] : []),
    r.quien,
    r.perfil,
    r.accion,
    r.detalle,
    r.antes ?? '',
    r.despues ?? '',
  ]);

  return (
    <div className="pagina">
      {esPlataforma && (
        <div className="barra">
          <label className="campo-fecha">
            Empresa
            <select value={deQuien} onChange={(e) => setDeQuien(e.target.value)}>
              <option value="actual">La que está abierta ({nombreEmpresa(empresaId)})</option>
              <option value="todas">Todas las empresas</option>
              <option value="plataforma">Solo plataforma (planes y gastos)</option>
              {empresas.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.acronimo || e.nombre}
                  {e.situacion === 'historico' ? ' (histórico)' : ''}
                </option>
              ))}
            </select>
          </label>
          <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="">Todos los tipos</option>
            {TIPOS_BITACORA.map(([id, t]) => (
              <option key={id} value={id}>
                {t}
              </option>
            ))}
            <option value="otros">Otros</option>
          </select>
        </div>
      )}
      <div className="barra">
        <div className="segmentos">
          <button className={todo ? 'activo' : ''} onClick={() => setTodo(true)}>
            Todo
          </button>
          <button className={!todo ? 'activo' : ''} onClick={() => setTodo(false)}>
            Por fechas
          </button>
        </div>
        {!todo && <FiltroPeriodo valor={filtro} onCambiar={setFiltro} error={error} />}
        <select value={quien} onChange={(e) => setQuien(e.target.value)}>
          <option value="">Todas las personas</option>
          {personas.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        <input placeholder="Buscar (GPS, horario, permiso…)" value={texto} onChange={(e) => setTexto(e.target.value)} />
        <button
          className="btn"
          onClick={() => descargarExcel('MiRuta-Bitacora', [{ nombre: 'Bitácora', filas: [columnas, ...filas] }])}
        >
          <FiDownload /> Excel
        </button>
        <button
          className="btn"
          onClick={() =>
            descargarPdf('Bitácora de cambios', `${lista.length} registros`, [
              { titulo: 'Bitácora', filas: [columnas, ...filas] },
            ])
          }
        >
          <FiFileText /> PDF
        </button>
      </div>

      <section className="panel">
        <h2>
          <FiLock /> Registro de cambios ({lista.length})
        </h2>
        <div className="tabla-scroll">
          <table>
            <thead>
              <tr>
                {columnas.map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lista.slice(0, 500).map((r) => (
                <tr key={r.id}>
                  <td>{hora(r.fecha)}</td>
                  {conEmpresa && <td>{nombreEmpresa(r.empresaId)}</td>}
                  <td>
                    <strong>{r.quien}</strong>
                  </td>
                  <td>{r.perfil}</td>
                  <td>{r.accion}</td>
                  <td className="celda-texto">{r.detalle}</td>
                  <td>{r.antes ? <span className="texto-tachado">{r.antes}</span> : '—'}</td>
                  <td>{r.despues ?? '—'}</td>
                </tr>
              ))}
              {lista.length === 0 && (
                <tr>
                  <td colSpan={columnas.length} className="vacio">
                    Sin cambios en este período.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <small className="nota">
          La bitácora solo se consulta: nadie la puede borrar ni editar, ni siquiera el administrador. Se guarda 5 años.
          Con Supabase la llenan los triggers del servidor, así que también queda lo que se cambie por fuera de esta
          web.
        </small>
      </section>
    </div>
  );
}
