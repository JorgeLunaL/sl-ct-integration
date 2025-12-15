# Operaciones

Este documento describe cómo operar el integrador en el día a día: comandos principales, uso de scripts y manejo de logs.

## Comandos npm

Desde la raíz del proyecto:

- `npm start` – Ejecuta la sincronización principal definida en `src/index.js`.
- `npm run dev` – Ejecuta la sincronización en modo watch (útil en desarrollo).
- `npm test` – Ejecuta los tests automatizados.
- `npm run test:watch` – Ejecuta tests en modo watch.
- `npm run test:coverage` – Genera reportes de cobertura.
- `npm run lint` / `npm run lint:fix` – Linter de código.
- `npm run format` / `npm run format:check` – Formateo y verificación de estilo.

## Scripts específicos (`scripts/`)

La carpeta `scripts/` contiene utilidades operativas para escenarios concretos (delta sync, pruebas, generación de reportes, etc.). Ejemplos típicos:

- `testConnection.js`: Verificación de conectividad y credenciales.
- `syncDelta.js`: Sincronización incremental (solo cambios desde la última ejecución registrada).
- `syncCategories.js`, `syncGoldenProducts.js`, `syncReports.js`, etc.: Variantes de sincronización y lectura de reportes.

Notas:

- `syncScheduler.js` ejecuta `syncDelta.js` en horarios (node-cron).
- Se generan reportes diarios en `logs/reports-YYYY-MM-DD.json`.
- El estado delta se guarda en `.last-sync-state.json`.
- Si está habilitado SMTP (`SMTP_ENABLED=true`), se envían emails cuando una ejecución termina con errores.

Consulta directamente cada archivo en `scripts/` para ver parámetros adicionales soportados (flags, filtros, opciones de verbose/dry-run, etc.).

## Scheduler / ejecución periódica

La integración está pensada para ejecutarse de forma periódica mediante un scheduler externo (por ejemplo, cron, PM2 o similar). La configuración concreta del scheduler puede variar por entorno y no está acoplada al código fuente.

Recomendaciones generales:

- Definir horarios de ejecución coherentes con las ventanas de actualización del PIM.
- Supervisar el tiempo medio de ejecución para ajustar la frecuencia.
- Asegurar que las variables de entorno y rutas de logs estén correctamente configuradas en el servicio/scheduler que ejecute los scripts.

## Logs y reportes

- La carpeta `logs/` almacena los archivos generados por Winston y, en su caso, reportes adicionales en formato JSON o texto.
- El nivel de log se configura mediante la variable de entorno `LOG_LEVEL` (por ejemplo: `error`, `warn`, `info`, `debug`).

Buenas prácticas:

- Rotar y depurar periódicamente los logs antiguos según las políticas del cliente.
- Monitorizar errores recurrentes y tratarlos como incidencias de integración.

## Ficheros de estado

El proyecto puede utilizar archivos de estado (por ejemplo, timestamps de última sincronización) para implementar sincronizaciones incrementales. Estos archivos deben tratarse como parte del estado operacional del integrador y, en general, no deberían versionarse en control de código.

Antes de cambiar la frecuencia, filtros o lógica de sincronización, conviene revisar estos archivos para evitar inconsistencias entre lo que el integrador considera "último estado" y la realidad de los datos en Sales Layer y Commercetools.
