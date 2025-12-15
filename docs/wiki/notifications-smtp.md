# Notificaciones por SMTP

## Objetivo

Enviar una notificación por email cuando una ejecución termine con errores o cuando ocurra un error fatal.

## Implementación

- Módulo: `src/utils/smtpNotifier.js`
- Integración:
  - `scripts/syncDelta.js`: envía email si `report.success` es `false`.
  - `scripts/syncCategories.js`: envía email si `report.success` es `false`.
  - Ambos scripts intentan notificar también ante errores fatales.

## Variables de entorno

- `SMTP_ENABLED` (`true|false`)
- `SMTP_HOST`
- `SMTP_PORT` (ej: `587`)
- `SMTP_SECURE` (`true` para 465, `false` para STARTTLS/587)
- `SMTP_USER` (opcional si el servidor no requiere auth)
- `SMTP_PASS` (opcional si el servidor no requiere auth)
- `SMTP_FROM`
- `SMTP_TO` (puede ser lista separada por comas)
- `SMTP_SUBJECT_PREFIX` (opcional)

## Prueba recomendada

1. Configurar SMTP en `.env`.
2. Forzar un error controlado en entorno test (por ejemplo un scope inválido) y ejecutar `node scripts/syncDelta.js --dry-run` o `node scripts/syncCategories.js`.
