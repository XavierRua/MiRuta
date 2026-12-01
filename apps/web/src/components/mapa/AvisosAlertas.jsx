import { FiAlertTriangle, FiBell, FiBellOff, FiMapPin, FiX } from 'react-icons/fi';

// Sonido corto del aviso (sin archivos: lo genera el navegador)
export function sonarAviso() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [880, 660].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.18);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + i * 0.18 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.18 + 0.16);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.18);
      o.stop(ctx.currentTime + i * 0.18 + 0.17);
    });
    setTimeout(() => ctx.close(), 600);
  } catch {
    // sin sonido
  }
}

// Avisos emergentes de alertas nuevas mientras se mira el mapa (esquina inferior derecha)
export default function AvisosAlertas({ avisos, sonido, onSonido, onVer, onCerrar, onVerTodas }) {
  if (!avisos.length) return null;
  return (
    <div className="avisos-emergentes">
      <div className="avisos-cab">
        <span>
          {avisos.length} {avisos.length === 1 ? 'alerta nueva' : 'alertas nuevas'}
        </span>
        <button className="icono" onClick={onSonido} title={sonido ? 'Silenciar' : 'Activar sonido'}>
          {sonido ? <FiBell /> : <FiBellOff />}
        </button>
      </div>
      {avisos.slice(0, 3).map((a) => (
        <div key={a.id} className="aviso-emergente">
          <FiAlertTriangle className="ic" />
          <div>
            <strong>{a.titulo}</strong>
            <p>{a.mensaje}</p>
            <small>
              {a.trabajador} · {a.hora}
            </small>
            <div className="acciones">
              {a.trabajadorId && (
                <button className="btn peq" onClick={() => onVer(a)}>
                  <FiMapPin /> Ver en el mapa
                </button>
              )}
              <button className="btn peq" onClick={onVerTodas}>
                Ir a Alertas
              </button>
            </div>
          </div>
          <button className="icono" onClick={() => onCerrar(a.id)} title="Cerrar">
            <FiX />
          </button>
        </div>
      ))}
      {avisos.length > 3 && <small className="nota">y {avisos.length - 3} más en Alertas</small>}
    </div>
  );
}
