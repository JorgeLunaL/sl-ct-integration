# Arquitectura

Nota: La referencia principal de documentación es la wiki en `docs/wiki/`.

## Visión general

La integración está implementada en Node.js (ES Modules) y se compone de los siguientes bloques principales:

- **Sales Layer**: Fuente de datos de productos y categorías.
- **Servicio de integración** (`src/index.js` y `scripts/`): Orquesta los procesos de sincronización.
- **Capa de servicios** (`src/services/`): Encapsula el acceso a Sales Layer y Commercetools.
- **Transformadores** (`src/transformers/`): Adaptan el modelo de Sales Layer al modelo de Commercetools.
- **Capa de utilidades** (`src/utils/`): Logging, manejo de errores y helpers compartidos.
- **Mapeos externos** (`mappings/`): Definen la relación entre campos/atributos y categorías de ambos sistemas.

## Componentes principales

- `src/config/`: Configuración de clientes, opciones de conexión y parámetros reutilizables.
- `src/services/salesLayer/*`: Clientes y funciones específicas para comunicarse con la API de Sales Layer.
- `src/services/commercetools/*`: Clientes y funciones específicas para la API/SDK de Commercetools.
- `src/transformers/*`: Lógica de transformación (productos, categorías, carga de mapeos, etc.).
- `src/utils/logger.js`: Configuración de Winston y rotación de logs.
- `src/utils/errorHandler.js` (u otros): Normalización y trazabilidad de errores.
- `scripts/*.js`: Scripts operativos de sincronización, depuración y generación/lectura de reportes.

## Flujo de sincronización

A alto nivel, el flujo típico de sincronización es:

1. Lectura de configuración y variables de entorno.
2. Obtención de datos desde Sales Layer (productos y/o categorías).
3. Aplicación de filtros de negocio (estado, canales, fechas, etc.).
4. Transformación de los datos al modelo esperado por Commercetools.
5. Upsert en Commercetools (creación o actualización según corresponda).
6. Registro de resultados en logs y, cuando aplique, en archivos de reporte.

La implementación concreta de cada paso (paginación, filtros, acciones de actualización) se encuentra en los servicios y scripts del proyecto.

## Dependencias externas relevantes

- **@commercetools/sdk-client** y middlewares asociados: comunicación con Commercetools.
- **axios**: cliente HTTP genérico para Sales Layer.
- **csv-parse**: lectura de archivos CSV de mapeo.
- **dotenv**: carga de configuración desde `.env`.
- **nodemailer**: notificaciones opcionales por SMTP.
- **winston** y **winston-daily-rotate-file**: logging estructurado y rotación de archivos.

Para detalles de operación (comandos concretos, scheduler, logs), ver `operations.md`.
