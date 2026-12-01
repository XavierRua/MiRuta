import { useState } from 'react';
import { FiCheck, FiEdit2, FiPlus, FiX } from 'react-icons/fi';
import Modal from '../Modal';
import { pesos } from '../../config/planes';
import { usePlataforma } from '../../context/PlataformaContext';
import { useBitacora } from '../../context/BitacoraContext';

// Planes de suscripción: todos con todas las funciones; solo cambia el número de trabajadores (siempre par).
export default function PlanesPanel() {
  const { planes, empresas, guardarPlan } = usePlataforma();
  const { registrar } = useBitacora();
  const [editando, setEditando] = useState(null);
  const enPlan = (id) => empresas.filter((e) => e.planId === id).length;

  return (
    <section className="panel">
      <div className="panel-cab">
        <h2>Planes ({planes.length})</h2>
        <button className="btn primario" onClick={() => setEditando({})}>
          <FiPlus /> Nuevo plan
        </button>
      </div>
      <table>
        <thead>
          <tr>
            <th>Plan</th>
            <th>Trabajadores</th>
            <th>Valor mensual</th>
            <th>Por trabajador</th>
            <th>Valor anual</th>
            <th>Empresas</th>
            <th>Estado</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {planes.map((p) => (
            <tr key={p.id} className={p.activo ? '' : 'fila-apagada'}>
              <td>
                <strong>{p.nombre}</strong>
              </td>
              <td>{p.trabajadores}</td>
              <td>{pesos(p.mensual)}</td>
              <td>{pesos(Math.round(p.mensual / p.trabajadores))}</td>
              <td>
                {p.anual ? (
                  <>
                    {pesos(p.anual)}
                    <small className="bloque">ahorra {Math.round((1 - p.anual / (p.mensual * 12)) * 100)} %</small>
                  </>
                ) : (
                  '—'
                )}
              </td>
              <td>{enPlan(p.id)}</td>
              <td>
                <span className={`chip ${p.activo ? 'ok' : 'muted'}`}>{p.activo ? 'Activo' : 'Inactivo'}</span>
              </td>
              <td>
                <button className="btn peq" onClick={() => setEditando(p)}>
                  <FiEdit2 />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <small className="nota">
        Precios en pesos, IVA aparte. Si cambias el valor de un plan, los clientes actuales conservan su precio hasta
        que renuevan. Un plan inactivo no se ofrece a clientes nuevos, pero quienes ya lo tienen lo conservan. Más de
        100 trabajadores: crea un plan a la medida.
      </small>
      {editando && (
        <PlanModal
          plan={editando}
          onCerrar={() => setEditando(null)}
          onGuardar={(p) => {
            guardarPlan(p);
            registrar({
              accion: editando.id ? 'Cambió un plan' : 'Creó un plan',
              detalle: p.nombre,
              antes: editando.id
                ? `${editando.trabajadores} trab. · ${pesos(editando.mensual)}/mes · ${pesos(editando.anual)}/año${editando.activo ? '' : ' · inactivo'}`
                : null,
              despues: `${p.trabajadores} trab. · ${pesos(p.mensual)}/mes · ${pesos(p.anual)}/año${p.activo ? '' : ' · inactivo'}`,
              empresa: null,
            });
            setEditando(null);
          }}
        />
      )}
    </section>
  );
}

function PlanModal({ plan, onCerrar, onGuardar }) {
  const { planes } = usePlataforma();
  const [f, setF] = useState({
    nombre: plan.nombre ?? '',
    trabajadores: plan.trabajadores ?? '',
    mensual: plan.mensual ?? '',
    anual: plan.anual ?? '',
    activo: plan.activo ?? true,
  });
  const campo = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const n = Number(f.trabajadores);
  const errores = [
    f.nombre.trim().length < 3 && 'Escribe el nombre del plan.',
    !(n >= 2 && n % 2 === 0) && 'El número de trabajadores debe ser par (2, 4, 6…).',
    planes.some((p) => p.id !== plan.id && p.trabajadores === n) && `Ya existe un plan de ${n} trabajadores.`,
    !(Number(f.mensual) > 0) && 'Escribe el valor mensual.',
    f.anual !== '' &&
      Number(f.anual) >= Number(f.mensual) * 12 &&
      'El valor anual debe tener descuento (menos de 12 meses).',
  ].filter(Boolean);
  return (
    <Modal
      titulo={plan.id ? `Editar plan ${plan.nombre}` : 'Nuevo plan'}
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
                ...plan,
                nombre: f.nombre.trim(),
                trabajadores: n,
                mensual: Number(f.mensual),
                anual: f.anual === '' ? null : Number(f.anual),
                activo: f.activo,
              })
            }
          >
            <FiCheck /> Guardar
          </button>
        </>
      }
    >
      <div className="form-actividad">
        <div className="fila-form">
          <label>
            <span>Nombre</span>
            <input value={f.nombre} onChange={campo('nombre')} />
          </label>
          <label>
            <span>Trabajadores (número par)</span>
            <input type="number" min={2} step={2} value={f.trabajadores} onChange={campo('trabajadores')} />
          </label>
        </div>
        <div className="fila-form">
          <label>
            <span>Valor mensual (COP)</span>
            <input type="number" min={0} value={f.mensual} onChange={campo('mensual')} />
            {n > 0 && Number(f.mensual) > 0 && (
              <small className="nota">{pesos(Math.round(Number(f.mensual) / n))} por trabajador</small>
            )}
          </label>
          <label>
            <span>Valor anual con descuento (opcional)</span>
            <input
              type="number"
              min={0}
              value={f.anual}
              onChange={campo('anual')}
              placeholder={f.mensual ? `Ej.: ${Number(f.mensual) * 10} (paga 10 meses)` : ''}
            />
          </label>
        </div>
        <label className="check">
          <input type="checkbox" checked={f.activo} onChange={(e) => setF({ ...f, activo: e.target.checked })} /> Plan
          activo (se ofrece a clientes nuevos)
        </label>
        {errores.length > 0 && <div className="aviso error">{errores.join(' ')}</div>}
      </div>
    </Modal>
  );
}
