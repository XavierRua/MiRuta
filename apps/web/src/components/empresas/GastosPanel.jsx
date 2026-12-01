import { useState } from 'react';
import { FiCheck, FiDownload, FiEdit2, FiPlus, FiTrash2, FiX } from 'react-icons/fi';
import Modal from '../Modal';
import { FRECUENCIAS, GASTOS_SUGERIDOS, pesos } from '../../config/planes';
import { fechaLarga, resultadosMensuales, usePlataforma } from '../../context/PlataformaContext';
import { useBitacora } from '../../context/BitacoraContext';
import { api } from '../../services/api';
import { descargarExcel } from '../../utils/exportar';
import { aTextoFecha } from '../../utils/fechas';

const valorPesos = (g) => (g.moneda === 'USD' ? g.valor * (Number(g.trm) || 0) : g.valor);
const textoValor = (g) =>
  g.moneda === 'USD'
    ? `US$ ${g.valor} × ${Number(g.trm).toLocaleString('es-CO')} = ${pesos(valorPesos(g))}`
    : pesos(g.valor);

// Gastos de la plataforma y resultado de cada mes (solo el administrador de la aplicación)
export default function GastosPanel() {
  const { gastos, pagos, empresas, guardarGasto, borrarGasto } = usePlataforma();
  const { registrar } = useBitacora();
  const [editando, setEditando] = useState(null);
  const meses = resultadosMensuales(pagos, gastos, 6);
  const mes = meses[meses.length - 1];
  const activos = empresas.reduce((t, e) => t + api.getTrabajadores(e.id).filter((x) => x.celular).length, 0);
  const tope = Math.max(1, ...meses.map((m) => Math.max(m.ingresos, m.gastos)));

  const exportar = () =>
    descargarExcel('MiRuta-Resultados', [
      {
        nombre: 'Resultados por mes',
        filas: [['Mes', 'Ingresos', 'Gastos', 'Queda'], ...meses.map((m) => [m.texto, m.ingresos, m.gastos, m.queda])],
      },
      {
        nombre: 'Gastos',
        filas: [
          ['Fecha', 'Concepto', 'Proveedor', 'Frecuencia', 'Moneda', 'Valor', 'TRM', 'Valor en pesos', 'Nota'],
          ...gastos.map((g) => [
            g.fecha,
            g.concepto,
            g.proveedor,
            FRECUENCIAS[g.frecuencia],
            g.moneda,
            g.valor,
            g.trm ?? '',
            Math.round(valorPesos(g)),
            g.nota,
          ]),
        ],
      },
      {
        nombre: 'Pagos recibidos',
        filas: [
          ['Fecha', 'Empresa', 'Concepto', 'Valor', 'Nota'],
          ...pagos.map((p) => [
            p.fecha,
            empresas.find((e) => e.id === p.empresaId)?.nombre ?? '',
            p.concepto,
            p.valor,
            p.nota,
          ]),
        ],
      },
    ]);

  return (
    <>
      <div className="kpis">
        <div className="kpi">
          <span>Ingresos de {mes.texto}</span>
          <strong>{pesos(mes.ingresos)}</strong>
        </div>
        <div className="kpi">
          <span>Gastos de {mes.texto}</span>
          <strong>{pesos(mes.gastos)}</strong>
        </div>
        <div className="kpi">
          <span>Queda</span>
          <strong className={mes.queda < 0 ? 'texto-danger' : ''}>{pesos(mes.queda)}</strong>
        </div>
        <div className="kpi">
          <span>Costo por trabajador activo</span>
          <strong>{activos ? pesos(Math.round(mes.gastos / activos)) : '—'}</strong>
          <small>{activos} trabajadores activos</small>
        </div>
      </div>

      <section className="panel">
        <div className="panel-cab">
          <h2>Últimos 6 meses</h2>
          <button className="btn" onClick={exportar}>
            <FiDownload /> Excel
          </button>
        </div>
        <div className="barras-resultado">
          {meses.map((m) => (
            <div key={m.clave} className="mes-barras">
              <div className="barras">
                <span
                  className="barra-mes ingreso"
                  style={{ height: `${(m.ingresos / tope) * 100}%` }}
                  title={`Ingresos ${pesos(m.ingresos)}`}
                />
                <span
                  className="barra-mes gasto"
                  style={{ height: `${(m.gastos / tope) * 100}%` }}
                  title={`Gastos ${pesos(m.gastos)}`}
                />
              </div>
              <strong className={m.queda < 0 ? 'texto-danger' : ''}>{pesos(m.queda)}</strong>
              <small>{m.texto}</small>
            </div>
          ))}
        </div>
        <div className="leyenda-barras">
          <span>
            <i className="ingreso" /> Ingresos (pagos registrados)
          </span>
          <span>
            <i className="gasto" /> Gastos (los anuales se reparten por mes)
          </span>
        </div>
      </section>

      <section className="panel">
        <div className="panel-cab">
          <h2>Gastos de la plataforma ({gastos.length})</h2>
          <button className="btn primario" onClick={() => setEditando({})}>
            <FiPlus /> Nuevo gasto
          </button>
        </div>
        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Concepto</th>
              <th>Frecuencia</th>
              <th>Valor</th>
              <th>Por mes</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {gastos.map((g) => (
              <tr key={g.id}>
                <td>{fechaLarga(g.fecha)}</td>
                <td>
                  <strong>{g.concepto}</strong>
                  <small className="bloque">
                    {g.proveedor}
                    {g.nota ? ` · ${g.nota}` : ''}
                  </small>
                </td>
                <td>{FRECUENCIAS[g.frecuencia]}</td>
                <td>{textoValor(g)}</td>
                <td>
                  {g.frecuencia === 'unica'
                    ? '—'
                    : pesos(Math.round(valorPesos(g) / (g.frecuencia === 'anual' ? 12 : 1)))}
                </td>
                <td className="acciones-fila">
                  <button className="btn peq" onClick={() => setEditando(g)}>
                    <FiEdit2 />
                  </button>
                  <button
                    className="btn peq peligro"
                    onClick={() => {
                      if (!window.confirm(`¿Borrar el gasto "${g.concepto}"?`)) return;
                      borrarGasto(g.id);
                      registrar({
                        accion: 'Borró un gasto de la plataforma',
                        detalle: `${g.concepto} · ${textoValor(g)}`,
                        empresa: null,
                      });
                    }}
                  >
                    <FiTrash2 />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <small className="nota">
          Los gastos en dólares se pasan a pesos con la TRM que registres el día del pago. Solo tú ves esta sección.
        </small>
      </section>

      {editando && (
        <GastoModal
          gasto={editando}
          onCerrar={() => setEditando(null)}
          onGuardar={(g) => {
            guardarGasto(g);
            registrar({
              accion: editando.id ? 'Cambió un gasto de la plataforma' : 'Registró un gasto de la plataforma',
              detalle: g.concepto,
              antes: editando.id ? textoValor(editando) : null,
              despues: textoValor(g),
              empresa: null,
            });
            setEditando(null);
          }}
        />
      )}
    </>
  );
}

function GastoModal({ gasto, onCerrar, onGuardar }) {
  const [f, setF] = useState({
    concepto: gasto.concepto ?? '',
    proveedor: gasto.proveedor ?? '',
    valor: gasto.valor ?? '',
    moneda: gasto.moneda ?? 'COP',
    trm: gasto.trm ?? '',
    frecuencia: gasto.frecuencia ?? 'mensual',
    fecha: gasto.fecha ?? aTextoFecha(new Date()),
    nota: gasto.nota ?? '',
  });
  const campo = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const errores = [
    f.concepto.trim().length < 3 && 'Escribe el concepto.',
    !(Number(f.valor) >= 0) || f.valor === '' ? 'Escribe el valor.' : null,
    f.moneda === 'USD' && !(Number(f.trm) > 1000) && 'Escribe la TRM del día del pago.',
  ].filter(Boolean);
  return (
    <Modal
      titulo={gasto.id ? 'Editar gasto' : 'Nuevo gasto'}
      onCerrar={onCerrar}
      pie={
        <>
          <button className="btn" onClick={onCerrar}>
            <FiX /> Cancelar
          </button>
          <button
            className="btn primario"
            disabled={errores.length > 0}
            onClick={() =>
              onGuardar({
                ...gasto,
                ...f,
                concepto: f.concepto.trim(),
                valor: Number(f.valor),
                trm: f.moneda === 'USD' ? Number(f.trm) : null,
              })
            }
          >
            <FiCheck /> Guardar
          </button>
        </>
      }
    >
      <div className="form-actividad">
        {!gasto.id && (
          <div className="sugerencias">
            <small className="nota">Sugerencias:</small>
            {GASTOS_SUGERIDOS.map((s) => (
              <button key={s.concepto} className="btn peq" onClick={() => setF({ ...f, ...s, valor: s.valor || '' })}>
                {s.concepto}
              </button>
            ))}
          </div>
        )}
        <div className="fila-form">
          <label>
            <span>Concepto</span>
            <input value={f.concepto} onChange={campo('concepto')} />
          </label>
          <label>
            <span>Proveedor</span>
            <input value={f.proveedor} onChange={campo('proveedor')} />
          </label>
        </div>
        <div className="grid-3">
          <label>
            <span>Moneda</span>
            <select value={f.moneda} onChange={campo('moneda')}>
              <option value="COP">Pesos (COP)</option>
              <option value="USD">Dólares (USD)</option>
            </select>
          </label>
          <label>
            <span>Valor</span>
            <input type="number" min={0} step="0.01" value={f.valor} onChange={campo('valor')} />
          </label>
          {f.moneda === 'USD' && (
            <label>
              <span>TRM del día del pago</span>
              <input type="number" min={0} value={f.trm} onChange={campo('trm')} placeholder="3.310" />
            </label>
          )}
        </div>
        <div className="fila-form">
          <label>
            <span>Frecuencia</span>
            <select value={f.frecuencia} onChange={campo('frecuencia')}>
              {Object.entries(FRECUENCIAS).map(([k, t]) => (
                <option key={k} value={k}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Fecha {f.frecuencia === 'unica' ? 'del pago' : 'desde la que aplica'}</span>
            <input type="date" value={f.fecha} onChange={campo('fecha')} />
          </label>
        </div>
        <label>
          <span>Nota (opcional)</span>
          <input value={f.nota} onChange={campo('nota')} />
        </label>
        {f.moneda === 'USD' && Number(f.valor) > 0 && Number(f.trm) > 0 && (
          <small className="nota">Equivale a {pesos(Number(f.valor) * Number(f.trm))}.</small>
        )}
        {errores.length > 0 && <div className="aviso error">{errores.join(' ')}</div>}
      </div>
    </Modal>
  );
}
