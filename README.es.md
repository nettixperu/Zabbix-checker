<div align="center">
  <img src="assets/nettix-wordmark.svg" alt="Nettix" width="190">
  <h1>Zabbix Support Alerts</h1>
  <p><strong>Consulta las incidencias de Zabbix y coordina la primera respuesta desde el navegador.</strong></p>
  <p>Extensión ligera para Chrome y Firefox · Interfaz en español · Sin backend adicional</p>
  <p><sub>v0.2.1 · Corrección de compatibilidad con Firefox</sub></p>
  <p>
    <a href="downloads/zabbix-support-chrome-v0.2.1.zip"><strong>Descargar para Chrome</strong></a>
    &nbsp;·&nbsp;
    <a href="downloads/zabbix-support-firefox-v0.2.1.zip"><strong>Descargar para Firefox</strong></a>
  </p>
  <p><a href="README.md">Read in English</a></p>
  <img src="docs/screenshots/popup-demo.png" width="350" alt="Popup de Zabbix Support Alerts con incidencias de ejemplo, severidad, operador asignado y comentarios">
  <p><sub>Captura realizada en Chromium. Las incidencias, los hosts y los operadores que aparecen son datos ficticios.</sub></p>
</div>

## ¿Para qué sirve?

Mantiene a la vista las incidencias activas sin salir de la pestaña ni esperar un correo. Zabbix Support Alerts muestra los problemas prioritarios en un popup compacto y permite que el equipo reconozca una incidencia y comparta una actualización breve.

## Funciones

- **Prioriza de un vistazo:** colores por severidad, iconos por tipo de recurso, antigüedad, host y estado de atención.
- **Encuentra lo urgente:** contador de incidencias críticas, resumen en el icono del navegador y búsqueda por host o problema.
- **Coordina en contexto:** tomar un caso lo reconoce en Zabbix; los comentarios cortos quedan visibles para los demás operadores en el evento.
- **Abre el origen:** un clic lleva al problema correspondiente en Zabbix.
- **Elige cómo recibir avisos:** sonido suave opcional y notificaciones del navegador; la campanita se activa o desactiva desde el popup.
- **Mantente al día:** actualiza manualmente y consulta Zabbix cada 30 segundos mientras el navegador está abierto.
- **Configuración sencilla:** una instancia Zabbix por perfil de navegador. La extensión se conecta directamente con Zabbix; no usa un servicio ni una base de datos adicionales.

Los comentarios se guardan como reconocimientos del evento en Zabbix, junto con el operador, la hora y el mensaje. No se crea un chat ni un sistema de asignación independiente.

## Instalación y conexión

### Chrome

1. [Descarga el paquete de Chrome](downloads/zabbix-support-chrome-v0.2.1.zip) y descomprímelo.
2. Abre `chrome://extensions`, activa **Modo de desarrollador** y pulsa **Cargar descomprimida**.
3. Selecciona la carpeta extraída.
4. Abre la extensión, ingresa la URL de Zabbix y tu usuario y contraseña individuales; permite el acceso a ese origen.

Consulta la guía de Google para [cargar una extensión descomprimida](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked).

### Firefox

1. [Descarga el paquete de Firefox](downloads/zabbix-support-firefox-v0.2.1.zip) y descomprímelo.
2. Abre `about:debugging#/runtime/this-firefox`, pulsa **Cargar complemento temporal** y selecciona el `manifest.json` de la carpeta extraída.
3. Abre la extensión e inicia sesión con tu cuenta individual de Zabbix.

Esta instalación es temporal y Firefox la quita al reiniciar el navegador. Las versiones regulares de Firefox requieren complementos firmados por Mozilla; este paquete todavía no se ha enviado a firma ni publicado en AMO. Consulta la guía de Mozilla sobre [instalación temporal](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/) y [firma de complementos](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/).

### Requisitos

- Una cuenta de Zabbix con permiso para ver problemas y reconocer eventos.
- Una URL HTTPS de Zabbix. Solo se admite HTTP para pruebas en localhost.
- Los grupos de Zabbix con MFA pueden bloquear el inicio por API con usuario y contraseña. Confirma con el administrador qué método de acceso está permitido.

## Seguridad y privacidad

- La contraseña se envía a Zabbix para iniciar sesión; la extensión no la guarda.
- El token de sesión de Zabbix se guarda en el almacenamiento local de la extensión para mantener la sesión. Este almacenamiento **no está cifrado**; protege el perfil del navegador y cierra sesión en equipos compartidos.
- Usa una cuenta de Zabbix distinta para cada operador. No compartas credenciales.
- La extensión solicita acceso solo al origen de Zabbix configurado y se comunica directamente con esa instancia.
- Las incidencias y los comentarios permanecen en Zabbix. Ningún backend de Nettix los recibe.

## Alcance y límites actuales

- Una instancia Zabbix por perfil del navegador; el navegador debe permanecer abierto para recibir actualizaciones.
- Tomar un caso usa el estado de reconocimiento de Zabbix. No es un sistema independiente de asignación y no incluye una acción para liberar el caso.
- Los comentarios usan `event.acknowledge` y están disponibles para problemas de trigger. No son un chat general ni se pueden editar o borrar desde la extensión.
- El popup muestra hasta 50 filas por tanda. Los resultados de Zabbix aún se procesan como una lista completa, así que volúmenes excepcionalmente grandes pueden aumentar el uso de memoria y ralentizar la búsqueda.
- Si el rol de Zabbix no permite consultar usuarios, los comentarios siguen visibles, pero algunos autores pueden aparecer como ID de usuario.

## Compilar localmente

La interfaz y la lógica son compartidas; cada navegador usa su manifiesto:

- Chrome: service worker de Manifest V3 (`manifest.chrome.json`).
- Firefox: script de fondo de Manifest V3 (`manifest.firefox.json`).

Con Node.js y `zip` instalados, ejecuta:

```sh
node scripts/package.mjs
```

Esto genera las carpetas `dist/chrome` y `dist/firefox`, además de sus ZIP. Las descargas publicadas están en [`downloads/`](downloads/).

## Proyecto

Desarrollado por [Nettix](https://www.nettix.com.pe/) para equipos de soporte que trabajan con Zabbix. Las sugerencias y los errores son bienvenidos en [GitHub Issues](https://github.com/nettixperu/Zabbix-checker/issues).
