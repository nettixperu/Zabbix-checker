# Zabbix Support Alerts

Extensión de navegador para que un equipo de soporte vea y atienda problemas de una instancia Zabbix desde Chrome o Firefox.

## Alcance del MVP

- Una instancia Zabbix configurada por instalación de la extensión.
- Inicio de sesión individual en Zabbix.
- Indicador por color, lista de problemas activos y notificaciones de escritorio.
- Lista compacta con iconos de categoría (disco, espacio, RAM, red, CPU, base de datos, servicio u host), priorizando severidad alta.
- Tooltip del icono del navegador con el conteo y el resumen de las tres alertas de mayor severidad.
- Aviso sonoro opcional de tono bajo único, con resonancia breve y sintética, inspirado en la señal de cinturón de una cabina. El sonido puede variar entre aeronaves. Las alertas críticas resaltan en rojo en la lista y en el contador del icono.
- Acción **Tomar caso**, registrada como reconocimiento de Zabbix.
- Comentarios breves visibles para todos los operadores, guardados en las actualizaciones del evento de Zabbix.
- Enlace al problema en la interfaz de Zabbix.

Los comentarios usan `event.acknowledge` con la acción de agregar mensaje. Tomar un caso agrega el reconocimiento de Zabbix; la identidad del operador queda registrada en el historial del evento. Los comentarios escritos quedan registrados con usuario, hora y texto. No hay servidor adicional ni base de datos propia.

La extensión usa el estado de reconocimiento de Zabbix como marca de “tomado”. Si otro operador ya reconoció el problema desde Zabbix, aparecerá como atendido; el MVP no crea un campo de asignación independiente ni ofrece “liberar caso”.

## Requisitos y límites conocidos

- La cuenta de cada operador necesita permiso para consultar problemas y actualizar eventos.
- El inicio de sesión admite usuario y contraseña. Si la organización requiere MFA, el operador debe confirmar con el administrador qué método de acceso permite la instancia para esta extensión.
- La extensión guarda el token de sesión en el almacenamiento local del navegador para mantener la sesión; no guarda la contraseña. Cerrar sesión llama a `user.logout` y elimina el token local.
- La extensión solo puede avisar mientras el navegador está abierto. No sustituye un canal de guardia que deba funcionar con el navegador cerrado.
- La actualización consulta problemas cada 30 segundos; las relaciones de host y los nombres de operadores ya consultados se guardan localmente para evitar repetir esas búsquedas en cada sondeo. La extensión solo sintetiza audio cuando la campanita está activada y aparece una alerta nueva.
- Zabbix devuelve el conjunto completo de problemas recientes; con volúmenes excepcionalmente altos puede aumentar el uso de memoria y ralentizar búsquedas. El popup dibuja 50 filas por tanda, pero aún procesa la lista completa para filtrar y ordenar.
- La instancia debe usar HTTPS; solo se admite HTTP en `localhost` para pruebas.
- El token de sesión se guarda en el almacenamiento local del navegador, que no es un almacén cifrado. Usa una cuenta individual y cierra sesión al dejar de usar el navegador compartido.
- Si el rol de Zabbix no permite consultar el directorio de usuarios, los comentarios siguen visibles, pero algunos autores se muestran con su ID de usuario.
- Zabbix limita las notas a los tipos de eventos que admite `event.acknowledge` (problemas de trigger). No es un chat independiente ni permite editar o borrar mensajes.
- Los permisos de red se solicitan para el origen que el operador configure.

## Empaquetado

El repositorio contiene dos manifiestos, con la misma interfaz y lógica compartida:

- `manifest.chrome.json` para Chrome (Manifest V3, service worker).
- `manifest.firefox.json` para Firefox (Manifest V3, background script).

Ejecuta `node scripts/package.mjs` (requiere Node.js y `zip`) para preparar `dist/chrome`, `dist/firefox` y sus archivos ZIP. Carga la carpeta correspondiente desde la página de extensiones del navegador en modo de desarrollo. Para compartir la extensión con un equipo, sube cada ZIP a Chrome Web Store y Firefox Add-ons, de forma privada/no listada si corresponde.

## Descargas

Paquetes de la versión 0.2.0:

- [Chrome](downloads/zabbix-support-chrome-v0.2.0.zip)
- [Firefox](downloads/zabbix-support-firefox-v0.2.0.zip)

## Estructura

- `background.js`: conexión API, autenticación, consulta periódica, avisos, tooltip del icono, sonido opcional, toma de casos y comentarios.
- `popup.html` / `popup.js`: bandeja de alertas y acciones de soporte.
- `options.html` / `options.js`: configuración de la URL y acceso individual.
- `offscreen.html` / `offscreen.js`: sonido breve en Chrome sin mantener una página visible.
- `styles.css`: estilos compartidos.
