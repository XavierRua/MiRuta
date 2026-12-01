import { useEffect } from 'react';
import { useSesion } from './context/SesionContext';
import { usePermisos } from './context/PermisosContext';
import { accesoEmpresa, avisosEmpresa, estadoEmpresa, usePlataforma } from './context/PlataformaContext';
import SinAccesoPantalla from './components/SinAccesoPantalla';
import Sidebar from './components/Sidebar';
import AppNavigator from './navigation/AppNavigator';
import { menu } from './navigation/menu';
import LoginScreen from './screens/LoginScreen';

export default function App() {
  const { usuario, pantalla, empresaId } = useSesion();
  const { empresas, marcarAccesoAdmin } = usePlataforma();
  const { esAdministrador } = usePermisos();

  // Demo: cuando el administrador de una empresa entra a la web, queda su último ingreso (para medir el uso)
  useEffect(() => {
    if (usuario?.tipo === 'admin' && empresaId) marcarAccesoAdmin(empresaId);
  }, [usuario?.tipo, empresaId]);

  if (!usuario) return <LoginScreen />;

  const titulo = menu.find((m) => m.id === pantalla)?.texto;
  const empresa = empresas.find((e) => e.id === empresaId);
  const estado = empresa ? estadoEmpresa(empresa) : null;
  const avisos = empresa ? avisosEmpresa(empresa) : [];
  // Quién entra según el estado de la cuenta (histórico: nadie; suspendida: solo el administrador, a consultar)
  const acceso = accesoEmpresa(empresa, usuario.tipo);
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
        {acceso.nivel !== 'ninguno' && estado?.clave === 'historico' && (
          <div className="aviso error banda-plan">
            <strong>Empresa en histórico.</strong> Ya no tiene servicio activo con MiRuta; los datos se conservan solo
            para consulta.
          </div>
        )}
        {estado?.clave === 'revision' && (
          <div className={`aviso banda-plan ${estado.conAcceso ? 'advertencia' : 'error'}`}>
            <strong>Cuenta en revisión por MiRuta{estado.conAcceso ? '' : ' (sin acceso)'}.</strong>{' '}
            {empresa.revision?.motivo}{' '}
            {estado.conAcceso
              ? 'Puedes seguir usando MiRuta mientras lo completas (en Mi empresa → Documentos).'
              : 'Mientras tanto, la web queda solo para consultar y la app no registra. Comunícate con MiRuta.'}
          </div>
        )}
        {acceso.nivel !== 'ninguno' && estado?.clave === 'suspendida' && (
          <div className="aviso error banda-plan">
            <strong>
              {estado.motivo === 'prueba'
                ? 'Terminó la prueba gratis.'
                : estado.motivo === 'manual'
                  ? 'Cuenta suspendida por MiRuta.'
                  : 'Empresa suspendida por falta de pago.'}
            </strong>{' '}
            {estado.motivo === 'manual' && empresa.suspension?.motivo && <>Motivo: {empresa.suspension.motivo}. </>}
            La web queda solo para consultar y la app de los trabajadores no se puede usar. Los datos se conservan.
            Comunícate con MiRuta para {estado.motivo === 'prueba' ? 'contratar un plan' : 'reactivarla'}.
            {acceso.nivel === 'consulta' && acceso.hasta && (
              <>
                {' '}
                <strong>
                  Tienes hasta el{' '}
                  {new Date(`${acceso.hasta}T00:00`).toLocaleDateString('es-CO', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}{' '}
                  para descargar tus reportes e informes. Después ya no podrás entrar.
                </strong>
              </>
            )}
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
        {acceso.nivel === 'ninguno' ? (
          <SinAccesoPantalla acceso={acceso} empresa={empresa} />
        ) : (
          <AppNavigator key={empresaId} />
        )}
      </main>
    </div>
  );
}
