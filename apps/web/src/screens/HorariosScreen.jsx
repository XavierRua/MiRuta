import { FiPlus } from 'react-icons/fi';
import { api } from '../services/api';
import { usePlataforma } from '../context/PlataformaContext';
import { useSesion } from '../context/SesionContext';

const hora = (t) => t.replace(/^0/, '');
// Horario base de la configuración inicial, como fila de la tabla
function filaBase(h) {
  const partes = [
    h.semana.activo && `L–V ${hora(h.semana.inicio)}–${hora(h.semana.fin)}`,
    h.sabado.activo && `S ${hora(h.sabado.inicio)}–${hora(h.sabado.fin)}`,
    h.domingo.activo && `D ${hora(h.domingo.inicio)}–${hora(h.domingo.fin)}`,
  ].filter(Boolean);
  return {
    nombre: h.nombre ?? 'Horario base',
    franjas: partes.join(' · '),
    aplicaA: 'Toda la empresa',
    festivos: 'No trabaja',
  };
}

// Horarios de la empresa abierta. En la demo: Andina tiene los de ejemplo; una empresa creada con la configuración
// inicial arranca con su horario base. Con Supabase: tablas horarios, horario_franjas y horario_asignaciones.
export default function HorariosScreen() {
  const { empresaId } = useSesion();
  const { empresas } = usePlataforma();
  const empresa = empresas.find((e) => e.id === empresaId);
  const horarios =
    empresaId === 'e1'
      ? api.getHorarios()
      : [
          filaBase(
            empresa?.configInicial?.horario ?? {
              semana: { activo: true, inicio: '07:00', fin: '17:00' },
              sabado: { activo: true, inicio: '07:00', fin: '12:00' },
              domingo: { activo: false },
            },
          ),
        ];
  return (
    <div className="pagina">
      <div className="aviso">
        El rastreo se <strong>enciende y apaga automáticamente</strong> según estos horarios. Fuera de ellos la app no
        recoge ubicación (Ley 2191 de 2022, desconexión laboral). Las horas extra se autorizan como extensión de
        jornada.
      </div>
      <div className="barra">
        <button className="btn primario">
          <FiPlus /> Nuevo horario
        </button>
        <button className="btn">Autorizar horas extra</button>
        <button className="btn">Festivos de Colombia 2026</button>
      </div>
      <section className="panel">
        <table>
          <thead>
            <tr>
              <th>Horario</th>
              <th>Franjas</th>
              <th>Aplica a</th>
              <th>Festivos</th>
            </tr>
          </thead>
          <tbody>
            {horarios.map((h) => (
              <tr key={h.nombre}>
                <td>
                  <strong>{h.nombre}</strong>
                </td>
                <td>{h.franjas}</td>
                <td>{h.aplicaA}</td>
                <td>{h.festivos}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
