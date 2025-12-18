# Sales Layer → Commercetools Integration

**Versión 1.0** — Integración en Node.js para sincronizar productos y categorías desde Sales Layer PIM hacia Commercetools.

## Índice

- [Introducción](#introducción)
- [Requisitos](#requisitos)
- [Instalación](#instalación)
- [Configuración (.env)](#configuración-env)
- [Variables de entorno recomendadas](#variables-de-entorno-recomendadas)
- [Uso rápido](#uso-rápido)
- [Scripts operativos](#scripts-operativos)
- [Estructura del proyecto](#estructura-del-proyecto)
- [Documentación técnica](#documentación-técnica-wiki)
- [Deploy en GCP](#deploy-en-gcp)

## Introducción

Este servicio ejecuta sincronizaciones desde Sales Layer PIM hacia Commercetools:

- Obtiene productos y categorías desde Sales Layer.
- Aplica transformaciones y mapeos definidos en archivos CSV.
- Crea o actualiza recursos en Commercetools mediante su SDK oficial.

La lógica de negocio está implementada en JavaScript (ES Modules) sobre Node.js.

## Requisitos

- Node.js **18+**
- npm (v9+) u otro gestor compatible

## Instalación

```bash
git clone <repository-url>
cd sl-ct-integration
npm install
```

## Configuración (.env)

Copiar `.env.example` a `.env` y completar con los valores reales:

```bash
cp .env.example .env
```

### Variables requeridas

| Variable | Descripción |
|----------|-------------|
| `SL_BASE_URL` | URL base de Sales Layer API (ej: `https://api2.saleslayer.com/rest`) |
| `SL_SECRET_KEY` | API Key de Sales Layer |
| `CT_PROJECT_KEY` | Project key de Commercetools |
| `CT_CLIENT_ID` | Client ID de Commercetools |
| `CT_CLIENT_SECRET` | Client Secret de Commercetools |
| `CT_API_URL` | URL de API de CT (ej: `https://api.us-central1.gcp.commercetools.com`) |
| `CT_AUTH_URL` | URL de Auth de CT (ej: `https://auth.us-central1.gcp.commercetools.com`) |

## Variables de entorno recomendadas

Para operación estable en producción, se recomienda configurar:

```env
# Evita cuelgues por endpoint $metadata de Sales Layer
SL_DISABLE_METADATA=true

# Si el campo B2B no está disponible en SL, sincroniza todos los productos visibles
SL_B2B_FALLBACK_IF_MISSING=true

# Timeout por request HTTP (ms)
SL_HTTP_TIMEOUT_MS=30000
```

### Variables opcionales

| Variable | Default | Descripción |
|----------|---------|-------------|
| `SL_REQUIRE_B2B_CHANNEL` | `true` | Si es `false`, sincroniza todos los productos visibles sin filtrar por canal B2B |
| `SL_DELTA_TOP` | - | Limita cantidad de productos a obtener (útil para testing) |
| `SL_FETCH_HEARTBEAT_MS` | `15000` | Intervalo de logs de progreso durante fetches largos |
| `LOG_LEVEL` | `info` | Nivel de logging (`debug`, `info`, `warn`, `error`) |
| `NODE_ENV` | `development` | Entorno (`development`, `production`) |

## Uso rápido

### 1. Verificar conectividad

```bash
npm run test:connection
```

### 2. Sincronización de categorías (ejecutar primero)

```bash
node scripts/syncCategories.js
```

### 3. Sincronización de productos (delta)

```bash
# Dry-run (solo muestra qué se sincronizaría)
node scripts/syncDelta.js --dry-run

# Ejecución real
node scripts/syncDelta.js
```

### 4. Sincronización programada

```bash
node scripts/syncScheduler.js
```

## Scripts operativos

| Script | Descripción |
|--------|-------------|
| `npm run test:connection` | Prueba conectividad con Sales Layer y Commercetools |
| `node scripts/syncCategories.js` | Sincroniza categorías de SL a CT |
| `node scripts/syncDelta.js` | Sincronización incremental de productos |
| `node scripts/syncScheduler.js` | Ejecuta sync delta en horarios programados (cron) |
| `node scripts/syncReports.js` | Visor de reportes de sincronización |
| `node scripts/exportAttributes.js` | Exporta atributos de SL a CSV |

### Opciones de `syncDelta.js`

```bash
--dry-run                    # Solo muestra qué se sincronizaría
--since "2025-01-15T14:00:00" # Forzar fecha de inicio
--reset                      # Reiniciar timestamp (sincronizar todo)
--verbose                    # Mostrar más detalles
```

## Estructura del proyecto

```text
sl-ct-integration/
├── src/
│   ├── config/           # Configuración de clientes
│   ├── services/         # Clientes de Sales Layer y Commercetools
│   ├── transformers/     # Transformación y mapeo de datos
│   ├── utils/            # Logger, notificaciones SMTP
│   └── index.js          # Punto de entrada principal
├── scripts/              # Scripts operativos
├── mappings/             # CSV con mapeos de atributos y categorías
├── tests/                # Tests automatizados (Jest)
├── docs/                 # Documentación técnica
├── logs/                 # Logs generados en runtime
├── archive/              # Scripts obsoletos (referencia)
└── .env.example          # Plantilla de configuración
```

## Scripts npm

| Comando | Descripción |
|---------|-------------|
| `npm start` | Ejecuta sincronización principal |
| `npm test` | Ejecuta tests (Jest) |
| `npm run test:coverage` | Tests con reporte de cobertura |
| `npm run lint` | Linter (ESLint) |
| `npm run format` | Formateo (Prettier) |

## Documentación técnica (wiki)

La documentación detallada está en `docs/wiki/`:

- [Visión general](docs/wiki/overview.md)
- [Arquitectura](docs/wiki/architecture.md)
- [Configuración](docs/wiki/configuration.md)
- [Mapeos CSV](docs/wiki/mappings.md)
- [Ejecución](docs/wiki/execution.md)
- [Logs y reportes](docs/wiki/observability.md)
- [Notificaciones SMTP](docs/wiki/notifications-smtp.md)
- [Testing](docs/wiki/testing.md)
- [Troubleshooting](docs/wiki/troubleshooting.md)

## Notificaciones SMTP (opcional)

Para recibir alertas por email cuando ocurran errores:

```env
SMTP_ENABLED=true
SMTP_HOST=smtp.mailersend.net
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=MS_xxxxxx@tu-dominio.com
SMTP_PASS=tu_password
SMTP_FROM=notificaciones@tu-dominio.com
SMTP_TO=alertas@tu-empresa.com
SMTP_SUBJECT_PREFIX=[sl-ct-integration]
```

## Deploy en GCP

### Opción 1: Cloud Run Jobs (Recomendado) ⭐

Serverless, pago por uso (~$3-6 USD/mes). Ideal para sincronizaciones programadas.

- **[Guía paso a paso para video](docs/DEPLOY_CLOUD_RUN.md)** - Tutorial "for dummies" con guión detallado
- **[README técnico Cloud Run](docs/README_CLOUD_RUN.md)** - Referencia rápida de comandos

```bash
# Resumen: construir imagen y crear job
gcloud builds submit --tag us-central1-docker.pkg.dev/$PROJECT_ID/sl-ct-repo/sl-ct-integration
gcloud run jobs create sl-ct-sync --image ... --set-env-vars "..."
gcloud scheduler jobs create http sl-ct-sync-hourly --schedule "0 * * * *" ...
```

### Opción 2: Compute Engine (VM)

VM tradicional con PM2. Ver [docs/DEPLOY_GCP.md](docs/DEPLOY_GCP.md).

```bash
# Con PM2:
npm install -g pm2
pm2 start scripts/syncScheduler.js --name sl-ct-sync
pm2 save
pm2 startup
```

## Versión 1.0 - Funcionalidades

✅ Sincronización de productos (delta/full) con filtros de visibilidad y canal B2B  
✅ Sincronización de categorías  
✅ Mapeo de atributos configurable (CSV)  
✅ Logging estructurado con rotación diaria  
✅ Reportes de sincronización  
✅ Notificaciones por SMTP ante errores  
✅ Scheduler para ejecución programada  
✅ Manejo robusto de timeouts y errores de API  

## Licencia

ISC © CRITERIA Smart Cataloging

