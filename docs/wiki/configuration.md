# Configuración (.env)

## Variables requeridas

### Sales Layer (API 2.0)

| Variable | Descripción |
|----------|-------------|
| `SL_BASE_URL` | URL base de la API (ej: `https://api2.saleslayer.com/rest`) |
| `SL_SECRET_KEY` | API Key de Sales Layer |

### Commercetools

| Variable | Descripción |
|----------|-------------|
| `CT_PROJECT_KEY` | Project key |
| `CT_CLIENT_ID` | Client ID |
| `CT_CLIENT_SECRET` | Client Secret |
| `CT_API_URL` | URL de API (según región, ej: `https://api.us-central1.gcp.commercetools.com`) |
| `CT_AUTH_URL` | URL de Auth (según región, ej: `https://auth.us-central1.gcp.commercetools.com`) |

## Variables recomendadas para estabilidad

Estas variables evitan problemas conocidos con la API de Sales Layer:

| Variable | Valor recomendado | Descripción |
|----------|-------------------|-------------|
| `SL_DISABLE_METADATA` | `true` | Evita llamadas al endpoint `$metadata` que puede colgar |
| `SL_B2B_FALLBACK_IF_MISSING` | `true` | Si `prod_canalesdesalida` no viene, sincroniza todos los visibles |
| `SL_HTTP_TIMEOUT_MS` | `30000` | Timeout por request HTTP (ms) |
| `SL_FETCH_HEARTBEAT_MS` | `15000` | Intervalo de logs de progreso durante fetches largos |

## Variables opcionales

| Variable | Default | Descripción |
|----------|---------|-------------|
| `SL_REQUIRE_B2B_CHANNEL` | `true` | Si es `false`, no filtra por canal B2B |
| `SL_DELTA_TOP` | - | Limita productos a obtener (útil para testing) |
| `SL_TIMEOUT` | `30000` | Timeout general del cliente axios |
| `SL_RETRIES` | `3` | Reintentos en caso de error |
| `LOG_LEVEL` | `info` | Nivel de logging (`debug`, `info`, `warn`, `error`) |
| `NODE_ENV` | `development` | Entorno (`development`, `production`) |

## SMTP (opcional)

Ver [notifications-smtp.md](./notifications-smtp.md).

## Archivo de ejemplo

Usar `.env.example` como plantilla:

```bash
cp .env.example .env
nano .env
```
