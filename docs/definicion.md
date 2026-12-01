# MiRuta – Definición del proyecto (resumen)

## Decisiones
- Plataforma **multiempresa** (superadministrador, administrador de empresa, supervisor, trabajador). Por ahora se desarrolla; la comercialización es una etapa posterior.
- El rastreo GPS se **enciende y apaga automáticamente** según el horario laboral de cada trabajador. No hay botón de iniciar/terminar. Fuera del horario no se recoge ubicación (Ley 2191 de 2022).
- **Geocercas** desde el MVP: zonas permitidas (alerta al salir) y puntos de visita, con hora de entrada, hora de salida y permanencia.
- **Alertas:** salida de geocerca, teléfono apagado (por la persona o por batería, como inferencia), reinicio, sin reporte, rastreo no iniciado, GPS desactivado, batería baja, detenido, exceso de velocidad, ubicación falsa y documentos por vencer.
- Vehículos con documentos (SOAT, técnico-mecánica, tarjeta de propiedad, licencia) y vencimientos; moto propia → reporte de km para auxilio de rodamiento.
- Funcionamiento sin señal (cola local) y consentimiento registrado por versión (Ley 1581 de 2012).

## Tecnologías
- App móvil: Expo (React Native) + expo-location + expo-task-manager + módulo nativo para horario y eventos de apagado (development build).
- Panel web: React + Vite + Leaflet/MapLibre, alojado en Cloudflare Pages.
- Backend: Supabase (Auth, Postgres + PostGIS, Realtime, Storage, Edge Functions, pg_cron) con RLS por empresa.
- Mapas: OpenStreetMap en desarrollo; Protomaps (PMTiles en Cloudflare R2) en producción.

## Plan
0. Definición (1 semana)
1. MVP Android (6–8 semanas): empresas y roles, registro con fotos, consentimiento, rastreo automático por horario, cola sin señal, mapa en vivo, km por jornada, geocercas, alertas de salida y apagado. Piloto con 3–5 trabajadores.
2. Operación (3–4 semanas): historial semana/mes, reportes Excel y PDF, documentos con vencimientos, supervisores, horas extra, ubicación falsa, limpieza de puntos.
3. Alertas avanzadas e iOS (3–4 semanas).
4. Comercialización: alta de empresas, planes y cobro, planes pagos de los servicios, map-matching.

## Reportes de actividad cada hora
- Cada hora del horario es una franja. El trabajador envía: descripción, 1–3 fotos de la tarea (cámara), selfie (cámara frontal, nunca galería) y GPS; fecha y hora las pone el servidor.
- **Solo dentro de su hora:** el reporte de 9:00 se acepta entre 9:00 y 9:59 según la **hora del servidor** (no la del celular). Pasada la hora se rechaza y queda **"No reportó"**.
- La app calcula la hora oficial con el encabezado HTTP `Date` del servidor y avisa si el reloj del celular está corrido. Sin conexión no se puede enviar (no hay forma de verificar la hora).
- En la base de datos, un trigger vuelve a validar con `now()` y guarda la hora del servidor (0004). Los reportes no se pueden editar.
- Notificaciones locales con sonido y vibración (también con la app cerrada): al abrir cada hora, 10 min antes de cerrar, al cerrar sin reporte ("No reportaste") y al enviar ("Reporte enviado"). Se programan para hoy y mañana (máx. 60 por límite de iPhone).
- Fotos comprimidas en el celular: tarea 1024 px / JPEG 50 % (~100–180 KB), selfie 480 px (~25–45 KB).

### Almacenamiento (planes gratuitos)
- Un reporte típico (2 fotos + selfie) pesa ~300 KB. 10 reportes/día ≈ 3 MB por trabajador al día.
- 20 trabajadores × 26 días ≈ 1,5 GB al mes → supera el 1 GB gratis de Supabase Storage en menos de un mes.
- Decisión recomendada: guardar las fotos en **Cloudflare R2** (10 GB gratis) y conservar las fotos 90 días (`fotos_para_borrar`), dejando para siempre el texto, la hora y el GPS de cada reporte.

## Ingreso del trabajador: celular vinculado + PIN
- **Primera vez:** el administrador genera en la web un código de activación (6 dígitos, un solo uso, vence en 24 h). El trabajador escribe código de empresa, cédula y código → su cuenta queda vinculada a ese celular → crea un PIN de 4 dígitos (se rechazan 1111, 1234, 4321…).
- **Cada ingreso:** solo el PIN. Tras 5 minutos en segundo plano, la app vuelve a pedirlo.
- **Otro celular:** si alguien intenta activar la cuenta en otro equipo, se rechaza y se crea la alerta "Intento desde otro celular".
- **5 PIN incorrectos:** la app se bloquea y se avisa al administrador; se reactiva con un código nuevo.
- En el servidor, solo el celular vinculado puede enviar ubicación y reportes (`celular_valido()` en 0003).
- El PIN nunca se guarda: solo su huella SHA-256 con sal, cifrada en el celular (Keychain/Keystore).

### Reconocimiento facial (pendiente)
- Es un **dato biométrico sensible** (Ley 1581 de 2012). La SIC exige autorización previa, expresa e informada y **un mecanismo alternativo** para quien no la dé.
- Decisión: será **opcional**; quien no lo autorice sigue entrando con celular vinculado + PIN.
- Técnica prevista: prueba de vida (parpadeo/giro) con Google ML Kit y comparación facial dentro del celular. Requiere *development build* (no funciona en Expo Go).

## Indicadores de desempeño
- **Por jornada:** km recorridos, velocidad promedio (km ÷ horas en movimiento, sin contar paradas), velocidad máxima, excesos de velocidad y eficiencia de reportes.
- **Exceso de velocidad:** el administrador configura el límite (por defecto 60 km/h). Cada punto GPS por encima del límite crea un registro con hora, ubicación y velocidad, y una alerta. Si sigue por encima durante 5 minutos, cuenta como el mismo exceso y se guarda la velocidad más alta.
- **Eficiencia:** reportes enviados a tiempo ÷ reportes esperados. Verde ≥ 90 %, naranja ≥ 70 %, rojo por debajo; los rangos los ajusta el administrador.
- **Web:** *Historial y km* (un trabajador; día, semana, mes o rango), *Desempeño* (comparativo de todos + registro de excesos) y *Configuración* (límite y rangos).
- **El trabajador ve su eficiencia:** en *Jornada* ("Mi eficiencia de hoy", calculada con las horas ya cerradas), en *Historial* (por jornada y del periodo) y en el detalle de cada día. El administrador la ve en el mapa (eficiencia de hoy), en *Historial y km* y en *Desempeño*.
- La app del trabajador no muestra último envío, puntos sin enviar ni batería: solo el administrador los ve en el mapa.

### Indicadores en la app del trabajador
- *Jornada* muestra 4 tarjetas con el mismo diseño (círculo con ícono, valor, título y detalle): recorrido, visitas, **eficiencia del día** y **velocidad actual** (solo km/h, sin velocímetro).
- Eficiencia: reportes enviados ÷ horas que ya cerraron o ya se reportaron; se actualiza al enviar y cuando una hora queda "No reportó".
- Velocidad: GPS del celular cada ~2 s, solo con la pantalla abierta; por debajo de 3 km/h cuenta como detenido. Verde dentro del límite, naranja a 10 km/h o menos del límite, rojo por encima.
- Los rangos son los mismos de la Configuración del administrador (en la demo, `config/indicadores.js`).
- Al cerrar la jornada (`cerrar_jornadas_terminadas`, 0006) se guardan eficiencia, velocidad promedio y máxima; el trabajador las ve en *Historial* y el administrador en el mapa, *Historial y km* y *Desempeño*.
- Cada exceso de velocidad se registra (hora oficial, ubicación y velocidad máxima del episodio; un episodio dura mientras siga por encima del límite con pausas menores a 5 min) y aparece en el *Historial* del trabajador. En el servidor lo registra el trigger de 0005 y el administrador lo ve en *Desempeño* y en las alertas.
- Seguridad vial: el indicador de velocidad no emite sonidos ni avisos para no invitar a mirar el celular mientras se conduce.

## Horas extras
- En *Jornada*, botones **Iniciar horas extras** y **Finalizar horas extras** (tarjeta morada). Solo se pueden iniciar cuando terminó la jornada normal de hoy (`fin_horario_hoy`); en la demo también se permite en días sin jornada.
- Inicio y fin con la **hora del servidor**; sin conexión no se puede iniciar ni finalizar. La sesión activa se guarda cifrada en el celular para no perderse si se cierra la app.
- Al iniciar, el reporte de actividad se activa para ese periodo: franjas de una hora contadas desde el inicio (si empezó a las 17:23 → 17:23–18:23, 18:23–19:23…), mismas reglas (solo dentro de su hora, "No reportó") y los mismos recordatorios con sonido. Al finalizar se cancelan los recordatorios y se detiene el rastreo extra; la hora que quedó a medias no cuenta si no se reportó.
- Se guarda por sesión: inicio, fin, total de horas, km y reportes (esperados / enviados).
- Se muestran en **morado** para diferenciarlas de la jornada normal: tarjeta en Jornada, etiqueta "EXTRA" en los reportes, bloque en el Historial del trabajador; en la web, pantalla *Horas extras*, columna en *Historial y km* y fila en la ficha del mapa.
- El administrador recibe una alerta al iniciar y al finalizar (0007).
- Máximo diario configurable (`config/horasExtra.js`, 2 h por defecto): al superarlo se muestra un aviso. Ajustarlo a la norma laboral vigente y a la política de la empresa; normalmente las horas extras requieren autorización del empleador.

## Programación de visitas

- El administrador crea **rutas** (varios puntos en orden), **obras** (un lugar con radio, por defecto 100 m) y **zonas** (un área dibujada en el mapa). La ubicación se marca con clic en el mapa, buscando la dirección (Nominatim/OpenStreetMap, gratis, solo cuando el administrador busca) o usando una geocerca existente.
- Cada programación tiene uno o varios trabajadores, fecha, hora estimada de llegada, descripción y repetición: una vez, diaria (lunes a sábado), lunes a viernes o semanal con días elegidos, con fecha final opcional. Se puede editar, cancelar, reactivar y reasignar.
- Cada día se genera una **visita** por trabajador. El servidor la marca con los puntos GPS (no el celular, para que no se pueda falsear):
  - Obra: cumplida al estar a menos del radio. Zona: al entrar al área. Ruta: puntos en orden; *En curso* desde el primero y cumplida al llegar al último.
  - La salida se registra al alejarse el radio + 30 m durante 2 lecturas seguidas (evita el "temblor" del GPS). Permanencia = salida − llegada.
  - Si termina la jornada sin llegar queda **No cumplida** y el administrador recibe una alerta.
- El trabajador recibe una **notificación push con sonido** (Expo Push, gratis) cuando le asignan, cambian, cancelan o quitan una visita.
- El cumplimiento (programadas, cumplidas, no cumplidas, permanencia promedio) aparece en la web y en el historial del trabajador.

### Registro automático por geocerca (obra y zona)

- La geocerca la configura el administrador: radio de la obra o área de la zona en Programación.
- **Entrada:** se registra al entrar. **Salida:** al salir, pero solo se confirma si sigue fuera más que la **tolerancia** (Configuración, 1 a 15 min, por defecto 3); la hora registrada es la del momento en que salió. Si vuelve antes, se toma como un salto del GPS y el periodo sigue.
- Cada entrada y salida es un periodo aparte; el **tiempo dentro** del día es la suma de los periodos. Se guarda el recorrido para verlo en el mapa.
- **Salida del área asignada:** si es su única visita del día y sale durante la jornada, el trabajador recibe una notificación con sonido y el administrador una alerta con nombre, hora y ubicación. Con más visitas ese día no hay alerta (se entiende que va a la siguiente). Al terminar la jornada tampoco.
- Lo escribe solo el servidor con los puntos GPS (0009): el trabajador no tiene cómo crear, editar ni borrar estos registros.

## Documentos del trabajador y rol SST

- **Vehículo** (SOAT, licencia, matrícula, técnico-mecánica): el trabajador toma la foto de cada uno al registrarse (paso obligatorio después de los permisos) y la actualiza al renovarlo. Cada renovación es una versión nueva; las anteriores se conservan.
- **Adicionales** (ARL, planilla de seguridad social, alturas, espacios confinados, exámenes médicos): los sube y actualiza solo el rol **SST** desde la web; el trabajador solo los ve.
- **Privacidad**: los exámenes médicos solo los ven el trabajador, SST y el administrador (los supervisores no). SST solo accede a documentos y a sus alertas, no al GPS.
- **Avisos**: 15 días antes y al vencer, al trabajador (notificación con sonido), al administrador y a SST (alertas en la web).
- **Eliminación del perfil**: el trabajador la solicita y el administrador la aprueba. Se borran los datos personales y los documentos del vehículo; se conservan los registros que la ley exige (documentos de SST, Decreto 1072 de 2015: 20 años).
- **Tamaño de las fotos**: lado mayor 1400 px, JPEG al 55 % → unos 120–220 KB por documento. Cuatro documentos ≈ 0,8 MB por trabajador; con una renovación al año, unos 1,6 MB. El plan gratuito de Supabase (1 GB de archivos) alcanza para unos 500 trabajadores con dos años de historial, junto con las fotos de los reportes (ver el cálculo de reportes arriba).
- **Pendiente (web)**: pantallas del rol SST para subir y actualizar documentos por trabajador, y la aprobación de eliminaciones para el administrador.

## Permisos por rol

- Cada función de la app tiene su propio permiso ("interruptor") con una clave, por ejemplo `reportes.enviar` o `visitas.comoLlegar`. El catálogo está en `apps/mobile/src/config/permisos.js` y en la tabla `permisos_catalogo` (0012).
- La app solo muestra o permite una función si el rol del usuario tiene el permiso encendido. Hoy el trabajador los tiene todos.
- El administrador de cada empresa los enciende o apaga por rol desde la web (tabla `permisos_rol`), sin cambiar el código.
- No son permisos (siempre están): la autorización de datos (Ley 1581), cerrar sesión, el estado del rastreo y el registro de documentos del vehículo.
- Regla para cada función nueva: agregar su clave al catálogo (app y 0012) y envolverla con `<Permiso clave="…">` o `puede('…')`.

## A pie, en vehículo o quieto

- La app combina los **pasos del podómetro** (sensor del celular, gratis y de muy bajo consumo; `expo-sensors`) con la **velocidad del GPS**: 40 pasos/min o más y menos de 9 km/h = a pie; 12 km/h o más = vehículo; sin pasos y menos de 2 km/h = quieto.
- **Sin cambios falsos**: un cambio solo se acepta si se sostiene (a pie 40 s, vehículo 20 s, quieto 60 s). Un vehículo detenido sin pasos (semáforo, trancón) sigue siendo "vehículo" hasta 3 minutos.
- **Batería**: el podómetro solo se escucha mientras hay GPS y se apaga 60 s después de la última lectura; no pide puntos de GPS adicionales. Los tiempos dentro de las geocercas se guardan en el celular cada 30 s, no en cada lectura.
- **Mapa**: 🚶 a pie, 🏍️/🚗 según el vehículo asignado, ⏸️ quieto; la línea del recorrido va verde punteada a pie y azul en vehículo, con leyenda.
- **Registro**: por jornada, km y tiempo a pie y en vehículo; por geocerca de visita, minutos a pie / en vehículo / quieto y cómo entró y salió (también si salió a pie).
- **Permiso**: `desplazamiento.ver`.
- **Pendiente con la app instalable (Día 5)**: el reconocimiento de actividad del sistema (Activity Recognition de Android y Core Motion de iPhone) necesita un módulo nativo; se sumará al clasificador como una señal más. Mientras tanto, el podómetro + GPS ya distinguen los tres casos.

## Inicio de jornada, pausas, incidentes y ausentismo

> "Supervisor" = Jefe de servicio técnico (el nombre final se define con los perfiles de la web).

- **Inicio obligatorio**: al abrir la app el trabajador llena el **estado de salud** y luego el **preoperacional** (vehículo propio, de la empresa o ninguno). Hasta terminar no ve tareas ni visitas, pero el **GPS arranca igual** a la hora de inicio del horario. Si a los 30 min (configurable) no los ha llenado: alerta al administrador, supervisor y SST.
- **Estado de salud** al inicio y al final (desde 30 min antes del fin). Preguntas configurables en la web. "No apto" → alerta con sonido a administrador, supervisor y SST, que pueden apagarle el GPS. Ver las respuestas es un permiso aparte (`web.salud.verRespuestas`): son datos sensibles (Ley 1581), se necesita la autorización del trabajador y revisión legal antes de producción.
- **Preoperacional**: lista configurable por tipo de vehículo (moto, carro, camión); un ítem "Mal" exige observación y alerta al supervisor y administrador. **Pico y placa**: los días se configuran en Mi perfil (vehículo propio) o en la web (vehículos de la empresa); ese día el vehículo no puede salir. El vehículo elegido define el ícono y los km del recorrido.
- **Pausas**: desayuno, almuerzo, pausa activa y otras (capacitaciones, reuniones). Se cierran solas al cumplir el tiempo configurado, con alarma. Recordatorio de pausa activa cada 2 horas (configurable). Quedan en el historial y en los informes de la web. **Se configuran en la web** (Configuración → Pausas y descansos del trabajador): nombre, ícono, grupo (tarjeta propia o dentro de "Otras"), duración en minutos u horas, activa o no, y cada cuánto se recuerda la pausa activa. Lo puede hacer el administrador y los perfiles a los que les encienda el permiso `web.pausas.configurar` (por defecto SST).
- **Incidentes**: tarjeta debajo de horas extras. Descripción, fotos opcionales, si puede continuar; fecha, hora y GPS automáticos. Alerta con sonido.
- **Apagado manual del GPS**: solo perfiles con `web.gps.apagar`; comentario obligatorio (mínimo 15 caracteres); queda quién, cuándo y por qué. Cierra la jornada del trabajador y detiene los recordatorios de reportes.
- **Horas excluidas**: desde Reportes, los perfiles con `web.reportes.excluirHoras` excluyen un rango (p. ej. capacitación); esas horas no se piden ni afectan la eficiencia.
- **Ausentismo**: menú "Novedades y ausentismo" de la web, por trabajador y período, descargable en Excel o PDF.
- **Permisos** (cada uno se enciende por rol): app `salud.reportar`, `preoperacional.diligenciar`, `perfil.picoPlaca.editar`, `pausas.usar`, `incidentes.reportar`; web `web.configuracion.general`, `web.pausas.configurar`, `web.salud.verRespuestas`, `web.preoperacional.ver`, `web.pausas.ver`, `web.incidentes.ver`, `web.gps.apagar`, `web.ausentismo.ver`, `web.reportes.excluirHoras`, `web.formularios.configurar`.
- **Servidor**: migración 0014.

## Encabezado de la app: logo, notificaciones y menú

- **Encabezado igual en todas las pestañas**: menú (☰) a la izquierda, logo de la empresa y campana de notificaciones a la derecha.
- **Logo de la empresa**: lo sube o cambia el administrador en la web (Configuración → Logo de la empresa; permiso `web.empresa.logo`). PNG, JPG, WEBP o SVG de máximo 1 MB. Si la empresa no tiene logo, la app muestra el de MiRuta.
- **Campana**: contador de notificaciones sin leer; la lista va de la más reciente a la más antigua, con filtro "Sin leer" y "Marcar todas como leídas". Llegan todas: recordatorios y estado de los reportes, excesos de velocidad, visitas asignadas/modificadas/canceladas, documentos por vencer o vencidos, salida del área de la única visita del día, pausas y cierre de la jornada. Los avisos programados en el celular (p. ej. "Te quedan 10 minutos") entran a la lista cuando llega su hora; si se cancelan (envió el reporte), no aparecen.
- **Constancia de lectura**: al marcarla como leída se guarda la hora en el servidor (la pone el servidor, no el celular, y no se puede cambiar). En la web: Novedades y ausentismo → Notificaciones (enviadas, leídas, sin leer, % de lectura y tiempo para leerlas), con descarga en Excel o PDF. Permiso `web.notificaciones.ver`.
- **Menú lateral (☰)**: arriba "Seguridad" (cambiar contraseña = PIN, y eliminar la cuenta, que salió de Mi perfil); abajo Política de privacidad, Términos y condiciones, Tratamiento de datos personales y Cerrar sesión (también salió de Mi perfil). Pie: Xavier Rúa Domínguez · Medellín, Colombia · xavier.rua@gmail.com · © Todos los derechos reservados · Versión (se toma sola de `app.json`).
- **Permisos de la app**: `notificaciones.ver`, `seguridad.cambiarPin`, `perfil.solicitarEliminacion`.
- **Servidor**: migración 0015.

## Pausas, actividades autorizadas y extensión de la ventana de reporte

- **Tiempos por empresa** (web → Configuración → Pausas de descanso; permiso `web.pausas.configurar`): duración del desayuno y del almuerzo y cuántas veces por jornada (1 por defecto: no se pueden repetir). La **pausa activa es una bolsa de minutos del día** (por defecto 30) que el trabajador reparte como quiera (por ejemplo 6 pausas de 5 min), con un máximo por pausa (por defecto 10); si termina antes, lo que no usó queda en la bolsa.
- **Pausas de descanso**: el trabajador marca el inicio; se cierran solas al cumplir el tiempo, con alarma. Durante la pausa el botón "Enviar reporte" se desactiva y no suenan recordatorios de reporte.
- **Extensión**: las ventanas siguen fijas en pantalla (8:00–9:00, 9:00–10:00…). La pausa solo extiende la ventana en la que cae, exactamente por los minutos que cayeron dentro de ella:
  - desayuno 8:00–8:15 → la ventana de 8:00 cierra a las 9:15; la de 9:00 sigue igual;
  - desayuno 8:50–9:05 → ventana 8:00 hasta 9:10 y ventana 9:00 hasta 10:05;
  - varias pausas en una ventana: se suman;
  - pausa que cubre toda la ventana (almuerzo de 12:00 a 13:00): "En pausa – Almuerzo", no se pide ni cuenta en la eficiencia;
  - última ventana: la extensión se suma a su cierre (fin + hora de más) y la jornada cierra al vencer;
  - si vence la extensión sin reporte: "No reportó" (sí afecta la eficiencia).
- **Mensajes** en la tarjeta de reportes: durante la pausa "Desayuno en curso. Tienes +15 min para enviar el reporte." (o "Estás en capacitación. Tienes +30 min…"); al terminar, "Ventana 8:00 extendida hasta las 9:15 por desayuno"; si cae entre dos ventanas, la extensión de cada una.
- **Actividades autorizadas** (capacitación, reunión, cita médica, diligencia autorizada y las que se agreguen): solo aparecen en la app cuando un perfil con el permiso `web.actividades.autorizar` las habilita en la web (menú Actividades autorizadas) a un trabajador para una fecha, con **tiempo libre** (cronómetro, la termina el trabajador) o **tiempo asignado** (alarma y cierre automático). El trabajador recibe una notificación con sonido. Funcionan con la misma extensión de las pausas.
- **Dos registros separados**: (a) el reporte de actividad con su nota ("Reporte 8:00–9:00 · Enviado a las 9:10 · Extendido +15 min por desayuno") y (b) el registro de pausas y actividades (tipo, inicio, fin, duración y quién autorizó). Los dos se ven en el historial de la app y en la web (Reportes de actividad; Novedades → Pausas y actividades, con resumen por trabajador —tiempo total de descanso, almuerzo promedio, quién excede el almuerzo— y descarga en Excel o PDF; Historial y km).
- **Permisos independientes**: `web.pausas.configurar` y `web.actividades.autorizar` en la web; `pausas.usar` y `actividades.usar` en la app.
- **Servidor**: migración 0016 (todas las validaciones con `now()` y hora de Colombia).

## Ingresos a la app y batería

- **Cada ingreso con PIN** queda registrado con la hora oficial (servidor), la batería (%), si estaba cargando y la ubicación. También quedan los **PIN incorrectos**, el **bloqueo** y los **avisos de batería baja**. Sirve para el control de llegada y como respaldo ante reclamos ("se me descargó el celular").
- **Llegada tarde**: el primer ingreso del día más de 10 min (tolerancia configurable por el administrador en la web) después del inicio del horario. Crea una alerta.
- **Batería** también en cada **reporte de actividad**, en el **estado de salud**, en el **preoperacional** y al **iniciar la jornada** (con el rastreo en segundo plano se tomará en el momento exacto en que arranca el GPS).
- **Batería baja**: durante el horario, si baja del nivel configurado (20 %) y no está cargando, se le avisa al trabajador una vez al día ("Carga tu celular") y queda registrado con alerta.
- **Dónde se ve**: app → Historial (Ingresos y batería de cada día; batería en cada reporte). Web → Novedades → Ingresos y batería (detalle, resumen por trabajador con llegadas tarde y batería promedio, Excel/PDF), Reportes de actividad (columna Batería), Historial y km, y Alertas.
- **Alertas por permiso**: quién recibe la alerta de llegada tarde o de batería baja lo decide el administrador de la empresa con los permisos `web.alertas.llegadaTarde` y `web.alertas.bateriaBaja` (no el nombre del perfil). Ver los ingresos: `web.ingresos.ver`. App: `historial.ingresos`.
- **Librería**: `expo-battery` (gratis, funciona en Expo Go).
- **Servidor**: migración 0017.

## Cimientos (decisiones del 26 de noviembre de 2026)

Antes de conectar Supabase se dejan definidas cuatro cosas que serían caras de cambiar con datos reales.

### 1. Perfiles por empresa
- **Administrador de la aplicación** (dueño de MiRuta): crea las empresas y su administrador, maneja planes y pagos, y **tiene acceso a los datos de las empresas** para soporte. Cada vez que entra a una empresa queda en la bitácora. En el contrato con cada empresa figura como **encargado del tratamiento** de los datos (Ley 1581; lo revisa el abogado).
- **Administrador de la empresa**: siempre existe (no es una plantilla). Crea los perfiles que necesite, les elige permisos del catálogo y asigna a cada persona su perfil.
- **Cada persona tiene un solo perfil.** Un perfil puede tener permisos de la app y de la web a la vez (por ejemplo, un SG-SST que trabaja en campo y revisa novedades en la web).
- **Plantillas iniciales**: **SG-SST** y **Trabajador**. La empresa las copia, cambia o borra, y crea las suyas (por ejemplo "Técnico con moto", "Auxiliar sin vehículo", "Coordinador de obra").
- El perfil decide qué ve y qué hace cada persona: en el celular (permisos de la app) y en la web (permisos de la web). Las alertas también son permisos ("Recibir la alerta de…").

### 2. Sin señal
- El celular guarda todo en una **fila de envío** (puntos GPS, ingresos, batería, pausas, formularios, incidentes, geocercas y reportes) y lo envía en orden cuando vuelve la señal. Cada registro lleva un **código único**: si llega dos veces, el servidor no lo duplica. Reintenta solo.
- **El reporte de actividad se puede hacer sin señal, dentro de su hora** (opción B). Queda con la hora en que se hizo (hora del servidor calculada en el celular) y se envía después; en la web se marca **"Reportó (sin conexión)"**. Las ventanas, los recordatorios y las pausas funcionan igual sin señal; estar sin señal no da más tiempo.
- En la web, las horas que cerraron después del último contacto del celular quedan **"Pendiente – sin conexión"** (no cuentan todavía en la eficiencia). Cuando llegan los datos pasan a "Reportó (sin conexión)" o "No reportó".
- **Plazo para esperar los datos**: lo configura cada empresa (el mismo día —por defecto—, 24, 48 o 72 horas). Vencido el plazo, las pendientes quedan "No reportó"; lo que llegue después se guarda como **"Llegó fuera de plazo"** y un perfil con permiso decide si lo acepta.
- **Alerta "sin conexión"**: si dentro del horario el celular pasa más de 60 min (configurable) sin enviar nada. La reciben los perfiles con ese permiso.
- Límite conocido: en Expo Go la hora se protege con la diferencia frente al servidor; con el *development build* se usará el reloj interno del sistema (no se puede cambiar) para que mover la hora del teléfono no afecte.

### 3. Bitácora (registro de cambios)
- Todo cambio importante en la web queda con **quién, cuándo, qué cambió y cómo estaba antes**: horarios, configuración, perfiles y permisos, visitas, actividades autorizadas, GPS apagados, horas excluidas, empresas, planes y cada entrada del administrador de la aplicación a una empresa.
- **Nadie la puede borrar ni editar.** La ven el administrador de la empresa, el administrador de la aplicación y los perfiles con el permiso `web.bitacora.ver`.
- Se guarda **5 años** (por confirmar con el abogado).

### 4. Empresas y planes
- **Solo el administrador de la aplicación crea empresas** (el autorregistro con prueba gratis queda para después).
- **Todos los planes tienen todas las funciones; solo cambia el número de trabajadores activos.** Al llegar al límite no se pueden activar más trabajadores hasta subir de plan.
- **Cobro manual** al principio: el administrador de la aplicación marca "pagado hasta". Más adelante, pasarela colombiana (Wompi, Mercado Pago).
- **Si no paga**: aviso antes del vencimiento, **5 días de gracia** y luego **suspensión**: la web queda solo para consultar y descargar, la app deja de registrar y **los datos no se borran**.

### Orden de trabajo
1. Cimientos (este punto).
2. Conectar Supabase.
3. GPS en segundo plano (*development build*).
4. Piloto con 3 a 5 trabajadores reales.
5. Revisión del abogado antes de vender.

## Empresas, planes y clientes (decisiones del 1 de diciembre de 2026)

Revisión de la pestaña **Empresas y planes** de la web. Todo esto lo maneja **solo el administrador de la aplicación**, salvo donde se dice otra cosa.

### 1. Registro del cliente
- **Tipo de cliente**: persona jurídica (empresa) o persona natural. Según el tipo se pide **NIT con dígito de verificación** (la web lo calcula y avisa si no coincide) o **cédula**.
- Datos: nombre o razón social, **nombre corto** (acrónimo, campo aparte), NIT o cédula, **logo**, dirección con departamento y municipio y **ubicación en el mapa**, **representante legal** (nombre y cédula; en persona natural es el mismo cliente), **correo de facturación**, **teléfono principal** y **dos contactos adicionales con nombre, cargo y teléfono**.
- **Por ahora solo el administrador de la aplicación crea y edita** los datos de la empresa (también el logo: sale de Configuración). Cada cambio queda en la bitácora.

### 2. Documentos del cliente
- Predefinidos según el tipo: **empresa** → contrato, RUT, cámara de comercio y cédula del representante legal; **persona natural** → contrato, RUT y cédula. Además, **otros documentos con nombre libre**.
- Cada documento guarda **versiones**: fecha en que se subió y quién lo subió. Al actualizarlo, la versión anterior queda en el historial. Fecha de vencimiento opcional (p. ej., cámara de comercio) con aviso.
- **El administrador de la empresa también sube y actualiza** sus documentos (pantalla **Mi empresa**). Cada vez llega una notificación al administrador de la aplicación y queda en la bitácora. **Solo el administrador de la aplicación borra** documentos o versiones.
- Son datos personales: los ven solo el administrador de la aplicación y el de esa empresa.

### 3. Administrador responsable de la empresa
- Se registran nombre, cédula, cargo, teléfono y correo de quien maneja la plataforma como administrador de la empresa.
- **El cambio de administrador no se aplica directo**: se crea una **solicitud** (la hace el administrador actual, o el de la aplicación a nombre del cliente si el administrador ya no está) con los datos del nuevo, el motivo y un **soporte obligatorio**: **carta firmada por el representante legal** o **correo**. El correo solo vale si viene **del correo registrado del representante legal o de la empresa**; si viene de otro, se pide la carta. El soporte se adjunta (PDF o captura).
- El administrador de la aplicación **aprueba o rechaza** (con motivo). Al aprobar, el anterior **pierde el acceso en ese momento** y el nuevo recibe su invitación.
- Queda registrado quién lo pidió, cuándo, quién aprobó o rechazó, quién era el anterior y quién es el nuevo. Se guarda **5 años** (bitácora).

### 4. Planes de suscripción
- Los planes se **crean y editan** desde la web: nombre, número de trabajadores (**solo pares**), valor mensual y, opcional, valor anual con descuento. Se pueden desactivar.
- Precios iniciales (COP, IVA aparte; se ajustan con los gastos reales del piloto):

| Plan | Trabajadores | Mensual | Por trabajador | Anual (paga 10 meses) |
|---|---|---|---|---|
| Inicio | 2 | $49.900 | $24.950 | $499.000 |
| Básico | 4 | $89.900 | $22.475 | $899.000 |
| Pyme 6 | 6 | $124.900 | $20.817 | $1.249.000 |
| Pyme 10 | 10 | $189.900 | $18.990 | $1.899.000 |
| Crecimiento 16 | 16 | $279.900 | $17.494 | $2.799.000 |
| Crecimiento 20 | 20 | $329.900 | $16.495 | $3.299.000 |
| Empresa 30 | 30 | $449.900 | $14.997 | $4.499.000 |
| Empresa 50 | 50 | $690.000 | $13.800 | $6.900.000 |
| Corporativo 100 | 100 | $1.190.000 | $11.900 | $11.900.000 |
| Más de 100 | — | Cotización | — | — |

- Al cambiar el precio de un plan, **los clientes actuales conservan su precio hasta que renuevan**. El cambio queda en la bitácora.
- **Subir de plan**:
  - **Mensual**: los trabajadores adicionales se usan **de inmediato** y el valor nuevo se cobra **desde el siguiente mes**.
  - **Anual**: se paga **la diferencia** entre los dos anuales por los meses que faltan, **en un solo pago**; el plan nuevo se activa **cuando se registra ese pago**. Al renovar se paga el anual del plan nuevo.
- **Bajar de plan**: se aplica en la siguiente renovación.

### 5. Prueba gratis y días adicionales
- Se configuran **al crear la empresa** (sugeridos: **15 días de prueba** y **5 días adicionales** después de vencer el pago) y se pueden cambiar después (p. ej., extender una prueba como gancho comercial). Cada cambio queda en la bitácora.
- **Avisos** al cliente y al administrador de la aplicación: **3 días antes**, **el último día** y **al suspender**, tanto de la prueba como de los días adicionales. Además se mantiene el aviso de pago **7 días antes** del vencimiento.
- Al terminar sin pago: suspensión (la web solo consulta, la app no registra, los datos no se borran).

### 6. Gastos de la plataforma
- Registro de gastos (solo el administrador de la aplicación): concepto, proveedor, valor, moneda (dólares o pesos; en dólares se registra la TRM del día), frecuencia (mensual, anual o única), fecha y nota. Los anuales se reparten por mes.
- **Resumen mensual**: ingresos (pagos registrados), gastos, lo que queda y costo por trabajador activo, con gráfica y descarga en Excel.

### 7. Control de pruebas repetidas
- **Una sola prueba por NIT o cédula, para siempre** (el historial se conserva aunque la empresa se desactive).
- Al crear una empresa, la web busca **coincidencias** con empresas anteriores: NIT o cédula, cédula del administrador o del representante, teléfonos, correos, dirección y, después, cédulas y celulares de los trabajadores. Si hay, avisa: "Posible prueba repetida".
- Cuando exista el registro propio: la prueba la aprueba el administrador de la aplicación, prueba con límite de trabajadores y, más adelante, verificación del teléfono por código.

### 8. Suspensión manual
- Además de la suspensión automática (fin de la prueba o de los días adicionales sin pago), el administrador de la aplicación puede **suspender a mano**: incumplimiento del contrato, pausa pedida por el cliente, terminación del contrato, pago reversado o seguridad.
- Pide **confirmación** y **motivo obligatorio**; al **reactivar**, una nota. Todo queda en la bitácora y en el historial de la empresa (Plan y pagos).
- El cliente ve arriba en su web: "Cuenta suspendida por MiRuta. Motivo: …". Efectos iguales a la automática: la web solo consulta, la app no registra y los datos no se borran.

### 9. Tarjetas de empresas: Activas, En revisión, Suspendidas e Histórico
- En **Empresas y planes → Empresas**, cuatro tarjetas filtran la lista. Activas incluye prueba, al día, por vencer y días adicionales.
- **En revisión**: documentación incompleta, cuenta que vuelve del histórico u otro ajuste. Al ponerla en revisión se elige **con acceso** (la empresa sigue trabajando y ve el aviso) o **sin acceso** (web solo consulta, app no registra). Se muestra qué documentos faltan. Se sale con **Aprobar**.
- **Histórico**: clientes que ya no están. **Solo una empresa suspendida** pasa a histórico, de forma **manual**. Sale del selector de empresa; los datos se conservan. **Restablecer** la pasa a **En revisión sin acceso**.
- En Suspendidas se ve **cuánto tiempo lleva suspendida** y se puede ordenar por eso.
- Todo pide motivo y queda en el historial de la cuenta y en la bitácora.
- **Historial de cada empresa** en su ficha (filtros por tipo, fechas y texto; Excel y PDF). En la Bitácora, el administrador de la aplicación filtra por empresa (también de histórico), "Solo plataforma", tipo y "Todo".
- En el menú, **Empresas y planes** se ve en **morado** con la etiqueta "Solo tú".

### 10. Quién entra cuando la cuenta está suspendida o en histórico
- **Histórico**: nadie de la empresa entra desde el primer día (ni la web ni la app). Solo el administrador de la aplicación ve la empresa.
- **Suspendida**: los **trabajadores** (app) y los **perfiles** distintos al administrador quedan **sin acceso desde el primer día**. El **administrador de la empresa** entra **solo a consultar y descargar** durante los **días de consulta**: **30 por defecto**, cambiables en cada empresa por el administrador de la aplicación (ficha → Plan y pagos). El aviso le dice la fecha límite. Vencido el plazo, nadie de la empresa entra, aunque siga en Suspendidas ("Acceso de consulta vencido").
- **En revisión sin acceso**: todos solo consultan. Al reactivar o aprobar, todo vuelve a la normalidad.
- Con Supabase: `acceso_usuario()` y `mi_empresa()` (0022) aplican la regla en el servidor; la app muestra "Cuenta suspendida" o "Sin servicio".

### 11. Resumen del negocio, uso de cada empresa y configuración inicial
- **Resumen** (primera pestaña de Empresas y planes): ingresos del mes, ingreso mensual recurrente, clientes activos y en prueba, nuevos y cancelaciones del mes, clientes en riesgo, pruebas que terminan en 7 días, por cobrar y pendientes, con ingresos de 6 meses.
- **Uso de cada empresa** (columna en Activas y pestaña **Uso** de la ficha): último ingreso del administrador a la web, trabajadores que usaron la app en 7 días, reportes enviados contra esperados. **En riesgo** si: ningún trabajador activó la app, menos de la mitad la usaron en 7 días, envían menos del 60 % de los reportes o el administrador no entra hace más de 14 días. Objetivo: llamar antes de que cancele.
- **Configuración inicial** (paquete base): horario base, indicadores y alertas, y qué formularios y pausas se copian (salud, preoperacional, pausas y tipos de actividad) a cada empresa **nueva**. No cambia las existentes; cada empresa lo ajusta después.
- Pendientes para cuando se empiece a cobrar: comprobante de pago y cuenta de cobro en PDF, y aceptación de términos y del tratamiento de datos.
- Después de creada, **cada empresa personaliza su configuración** (Horarios y Configuración): indicadores, formularios, pausas y horarios son de cada empresa; cambiar la configuración inicial no afecta a las que ya existen. En la demo también: cada empresa guarda la suya.

## Empleados y perfiles (decisión del 1 de diciembre de 2026)

1. El administrador de la empresa crea a **todo** empleado en **Trabajadores** (mensajero, auxiliar SG-SST, jefe…).
2. Queda **sin perfil**: no puede entrar a la app ni a la web hasta que le asignen uno.
3. En **Perfiles y permisos** escoge el perfil y lo agrega con "Agregar persona a este perfil". Si ningún perfil le sirve, crea uno nuevo con sus permisos.
4. El perfil decide qué usa la persona: permisos de la app → usa la app y el GPS la sigue (sale en el mapa); permisos de la web → entra a la web y puede tener zonas a cargo; ambos → las dos cosas.
5. Quien entra a la web y tiene zonas a cargo solo ve a los trabajadores de esas zonas; sin zonas ve a todos.
6. Vehículo al crear el trabajador: sin vehículo, uno de la empresa (se escoge de Vehículos) o propio. Del propio la empresa **solo registra la placa**; el trabajador completa en la app los datos (tipo, marca, línea, modelo, color, cilindraje) y sube SOAT, licencia, tarjeta de propiedad y técnico-mecánica al registrarse.
