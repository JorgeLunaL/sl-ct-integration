# Logs, reportes y estado

## Logs

- `logs/sync-YYYY-MM-DD.log`: logs combinados.
- `logs/error-YYYY-MM-DD.log`: errores.
- `logs/reports-YYYY-MM-DD.json`: eventos `sync_report` (JSON lines).

## Reportes

- `src/utils/logger.js` expone:
  - `startSyncReport(type, options)`
  - `endSyncReport(tracker, results)`

## Visor

- `node scripts/syncReports.js --last 10`
- `node scripts/syncReports.js --errors`
- `node scripts/syncReports.js --summary`
