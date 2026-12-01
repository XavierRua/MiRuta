import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { PlataformaProvider } from './context/PlataformaContext';
import { SesionProvider } from './context/SesionContext';
import { BitacoraProvider } from './context/BitacoraContext';
import { ConfigProvider } from './context/ConfigContext';
import { ProgramacionProvider } from './context/ProgramacionContext';
import { NovedadesProvider } from './context/NovedadesContext';
import { PermisosProvider } from './context/PermisosContext';
import './theme/styles.css';

// Orden: empresas → sesión → bitácora → configuración → perfiles y permisos → visitas → novedades
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <PlataformaProvider>
      <SesionProvider>
        <BitacoraProvider>
          <ConfigProvider>
            <PermisosProvider>
              <ProgramacionProvider>
                <NovedadesProvider>
                  <App />
                </NovedadesProvider>
              </ProgramacionProvider>
            </PermisosProvider>
          </ConfigProvider>
        </BitacoraProvider>
      </SesionProvider>
    </PlataformaProvider>
  </StrictMode>,
);
