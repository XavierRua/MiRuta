import { useRef, useState } from 'react';
import { FiClock, FiDownload, FiFilePlus, FiTrash2, FiUpload } from 'react-icons/fi';
import { DOCUMENTOS_POR_TIPO } from '../../config/planes';
import { diasEntre, fechaLarga, usePlataforma } from '../../context/PlataformaContext';
import { useSesion } from '../../context/SesionContext';
import { useBitacora } from '../../context/BitacoraContext';
import { aTextoFecha } from '../../utils/fechas';

const MAX_MB = 10;
const fechaHora = (iso) =>
  new Date(iso).toLocaleString('es-CO', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

// Lee el archivo elegido. En la demo, los archivos pequeños se guardan en el navegador para poder abrirlos;
// los grandes solo mientras la página esté abierta. Con Supabase van a un bucket privado (migración 0019).
function leerArchivo(archivo) {
  return new Promise((resolve) => {
    const base = { archivo: archivo.name, tamanoKB: Math.round(archivo.size / 1024) };
    if (archivo.size > 400 * 1024) return resolve({ ...base, url: URL.createObjectURL(archivo), temporal: true });
    const lector = new FileReader();
    lector.onload = () => resolve({ ...base, url: lector.result });
    lector.onerror = () => resolve({ ...base, url: null });
    lector.readAsDataURL(archivo);
  });
}

// Documentos del cliente con versiones. Los sube el administrador de la aplicación o el de la empresa;
// solo el de la aplicación borra (esPlataforma).
export default function DocumentosEmpresa({ empresa, esPlataforma }) {
  const { documentos, subirDocumento, cambiarVencimiento, borrarVersion, borrarDocumento } = usePlataforma();
  const { usuario } = useSesion();
  const { registrar } = useBitacora();
  const [abierto, setAbierto] = useState(null); // documento con el historial abierto
  const [otro, setOtro] = useState('');
  const [error, setError] = useState(null);
  const input = useRef(null);
  const destino = useRef(null); // { docId } o { clave, nombre }
  const hoy = aTextoFecha(new Date());

  const propios = documentos.filter((d) => d.empresaId === empresa.id);
  const predefinidos = DOCUMENTOS_POR_TIPO[empresa.tipo] ?? DOCUMENTOS_POR_TIPO.juridica;
  const filas = [
    ...predefinidos.map((p) => propios.find((d) => d.clave === p.clave) ?? { ...p, pendiente: true }),
    ...propios.filter((d) => !predefinidos.some((p) => p.clave === d.clave)),
  ];

  const elegir = (d) => {
    destino.current = d.pendiente ? { clave: d.clave, nombre: d.nombre } : { docId: d.id };
    setError(null);
    input.current?.click();
  };
  const alElegir = async (ev) => {
    const archivo = ev.target.files?.[0];
    ev.target.value = '';
    if (!archivo || !destino.current) return;
    if (archivo.size > MAX_MB * 1024 * 1024) return setError(`El archivo pesa más de ${MAX_MB} MB.`);
    const datos = await leerArchivo(archivo);
    const texto = subirDocumento(empresa.id, destino.current, datos, usuario.nombre, !esPlataforma);
    registrar({ accion: 'Subió un documento', detalle: `${empresa.nombre} · ${texto}`, empresa: empresa.id });
    destino.current = null;
  };
  const agregarOtro = () => {
    const nombre = otro.trim();
    if (nombre.length < 3) return setError('Escribe el nombre del documento (mínimo 3 letras).');
    elegir({ pendiente: true, clave: `otro-${Date.now().toString(36)}`, nombre });
    setOtro('');
  };

  return (
    <div className="docs-empresa">
      <input ref={input} type="file" hidden accept=".pdf,image/*,.doc,.docx" onChange={alElegir} />
      <table>
        <thead>
          <tr>
            <th>Documento</th>
            <th>Versión actual</th>
            <th>Vence</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {filas.map((d) => {
            const actual = d.versiones?.[d.versiones.length - 1];
            const faltan = d.vence ? diasEntre(hoy, d.vence) : null;
            return [
              <tr key={d.id ?? d.clave}>
                <td>
                  <strong>{d.nombre}</strong>
                  {d.pendiente && <small className="bloque texto-suave">Sin subir</small>}
                </td>
                <td>
                  {actual ? (
                    <>
                      {actual.url ? (
                        <a href={actual.url} target="_blank" rel="noreferrer" download={actual.archivo}>
                          <FiDownload /> {actual.archivo}
                        </a>
                      ) : (
                        actual.archivo
                      )}
                      <small className="bloque">
                        {fechaHora(actual.subidoEn)} · {actual.subidoPor}
                      </small>
                    </>
                  ) : (
                    '—'
                  )}
                </td>
                <td>
                  {d.pendiente ? (
                    '—'
                  ) : esPlataforma ? (
                    <input
                      type="date"
                      value={d.vence ?? ''}
                      onChange={(e) => {
                        cambiarVencimiento(d.id, e.target.value);
                        registrar({
                          accion: 'Cambió el vencimiento de un documento',
                          detalle: `${empresa.nombre} · ${d.nombre}`,
                          antes: d.vence ?? 'Sin fecha',
                          despues: e.target.value || 'Sin fecha',
                          empresa: empresa.id,
                        });
                      }}
                    />
                  ) : (
                    fechaLarga(d.vence)
                  )}
                  {faltan != null && faltan <= 30 && (
                    <span className={`chip ${faltan < 0 ? 'danger' : 'warn'} bloque-chip`}>
                      {faltan < 0 ? 'Vencido' : `Vence en ${faltan} días`}
                    </span>
                  )}
                </td>
                <td className="acciones-fila">
                  <button className="btn peq" onClick={() => elegir(d)}>
                    <FiUpload /> {d.pendiente ? 'Subir' : 'Nueva versión'}
                  </button>
                  {!d.pendiente && (
                    <button className="btn peq" onClick={() => setAbierto(abierto === d.id ? null : d.id)}>
                      <FiClock /> {d.versiones.length}
                    </button>
                  )}
                  {!d.pendiente && esPlataforma && (
                    <button
                      className="btn peq peligro"
                      title="Borrar el documento con todas sus versiones"
                      onClick={() => {
                        if (!window.confirm(`¿Borrar "${d.nombre}" con todas sus versiones?`)) return;
                        borrarDocumento(d.id);
                        registrar({
                          accion: 'Borró un documento',
                          detalle: `${empresa.nombre} · ${d.nombre} (${d.versiones.length} versiones)`,
                          empresa: empresa.id,
                        });
                      }}
                    >
                      <FiTrash2 />
                    </button>
                  )}
                </td>
              </tr>,
              abierto === d.id && (
                <tr key={`${d.id}-h`} className="fila-historial">
                  <td colSpan={4}>
                    <strong>Historial de versiones</strong>
                    <ol className="versiones">
                      {[...d.versiones].reverse().map((v, i) => (
                        <li key={v.id}>
                          <span>
                            {i === 0 && <span className="chip ok">Actual</span>}{' '}
                            {v.url ? (
                              <a href={v.url} target="_blank" rel="noreferrer" download={v.archivo}>
                                {v.archivo}
                              </a>
                            ) : (
                              v.archivo
                            )}{' '}
                            <small>
                              · {fechaHora(v.subidoEn)} · {v.subidoPor} · {v.tamanoKB} KB
                            </small>
                          </span>
                          {esPlataforma && (
                            <button
                              className="btn peq enlace-peligro"
                              onClick={() => {
                                if (!window.confirm('¿Borrar esta versión?')) return;
                                borrarVersion(d.id, v.id);
                                registrar({
                                  accion: 'Borró una versión de un documento',
                                  detalle: `${empresa.nombre} · ${d.nombre} · ${v.archivo}`,
                                  empresa: empresa.id,
                                });
                              }}
                            >
                              <FiTrash2 /> Borrar
                            </button>
                          )}
                        </li>
                      ))}
                    </ol>
                  </td>
                </tr>
              ),
            ];
          })}
        </tbody>
      </table>
      <div className="fila-otro-doc">
        <input value={otro} onChange={(e) => setOtro(e.target.value)} placeholder="Otro documento (nombre libre)" />
        <button className="btn" onClick={agregarOtro}>
          <FiFilePlus /> Agregar y subir
        </button>
      </div>
      {error && <div className="aviso error">{error}</div>}
      <small className="nota">
        PDF, imagen o Word, máximo {MAX_MB} MB. Al subir una versión nueva, la anterior queda en el historial.
        {esPlataforma
          ? ' Solo tú puedes borrar documentos o versiones.'
          : ' Cada documento que subas le llega al administrador de MiRuta. Los documentos no se pueden borrar desde aquí.'}
      </small>
    </div>
  );
}
