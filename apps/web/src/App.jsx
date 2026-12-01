import { useSesion } from './context/SesionContext';
import { usePermisos } from './context/PermisosContext';
import { avisosEmpresa, estadoEmpresa, usePlataforma } from './context/PlataformaContext';
import Sidebar from './components/Sidebar';
import AppNavigator from './navigation/AppNavigator';
import { menu } from './navigation/menu';
import LoginScreen from './screens/LoginScreen';

export default function App() {
  const { usuario, pantalla, empresaId } = useSesion();
  const { empresas } = usePlataforma();
  const { esAdministrador } = usePermisos();

  if (!usuario) return <LoginScreen />;

  const titulo = menu.find((m) => m.id === pantalla)?.texto;
  const empresa = empresas.find((e) => e.id === empresaId);
  const estado = empresa ? estadoEmpresa(empresa) : null;
  const avisos = empresa ? avisosEmpresa(empresa) : [];
  const fecha = (t) => new Date(`${t}T00:00`).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' });

  return (
    <div className="app">
      <Sidebar />
      <main className="contenido">
        <header className="topbar">
          <h1>{titulo}</h1>
          <span className="demo">Datos de ejemplo</span>
        </header>
        {/* Estado del plan de la empresa: prueba gratis, aviso de pago, días adicionales y suspensión.
            Avisos de fin (prueba y días adicionales): 3 días antes, el último día y al suspender. */}
        {estado?.clave === 'suspendida' && (
          <div className="aviso error banda-plan">
            <strong>
              {estado.motivo === 'prueba'
                ? 'Terminó la prueba gratis.'
                : estado.motivo === 'manual'
                  ? 'Cuenta suspendida por MiRuta.'
                  : 'Empresa suspendida por falta de pago.'}
            </strong>{' '}
            {estado.motivo === 'manual' && empresa.suspension?.motivo && <>Motivo: {empresa.suspension.motivo}. </>}
            La web queda solo para consultar y descargar informes, y la app no registra. Los datos se conservan.
            Comunícate con MiRuta para {estado.motivo === 'prueba' ? 'contratar un plan' : 'reactivarla'}.
          </div>
        )}
        {estado?.clave !== 'suspendida' &&
          esAdministrador &&
          avisos.map((a, i) => (
            <div key={i} className={`aviso banda-plan ${a.nivel}`}>
              {a.texto}
            </div>
          ))}
        {estado?.clave === 'prueba' && esAdministrador && !avisos.length && (
          <div className="aviso banda-plan info">
            Estás en la prueba gratis de MiRuta hasta el {fecha(estado.hasta)}.
          </div>
        )}
        <AppNavigator />
      </main>
    </div>
  );
}
