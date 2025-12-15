# Ejecución (scripts y modos)

## Orden recomendado de ejecución

1. **Verificar conectividad**: `npm run test:connection`
2. **Sincronizar categorías**: `node scripts/syncCategories.js`
3. **Sincronizar productos**: `node scripts/syncDelta.js`

## Scripts principales

| Script | Descripción |
|--------|-------------|
| `npm run test:connection` | Prueba conectividad con Sales Layer y Commercetools |
| `node scripts/syncCategories.js` | Sincroniza categorías de SL a CT |
| `node scripts/syncDelta.js` | Sincronización incremental de productos |
| `node scripts/syncScheduler.js` | Scheduler (node-cron) para sync periódico |
| `node scripts/syncReports.js` | Visor de reportes de sincronización |
| `node scripts/exportAttributes.js` | Exporta atributos de SL a CSV |

## Opciones de `syncDelta.js`

```bash
node scripts/syncDelta.js [opciones]
```

| Opción | Descripción |
|--------|-------------|
| `--dry-run` | Solo muestra qué se sincronizaría, sin ejecutar cambios |
| `--since "YYYY-MM-DDTHH:mm:ss"` | Forzar fecha de inicio (ignora estado guardado) |
| `--reset` | Reiniciar timestamp (sincronizar todo desde cero) |
| `--verbose` | Mostrar más detalles en consola |

### Ejemplos

```bash
# Dry-run para verificar qué se sincronizaría
node scripts/syncDelta.js --dry-run

# Sincronizar solo cambios desde una fecha específica
node scripts/syncDelta.js --since "2025-01-15T14:00:00"

# Sincronización completa (reset)
node scripts/syncDelta.js --reset

# Limitar a 10 productos (para testing)
SL_DELTA_TOP=10 node scripts/syncDelta.js --dry-run
```

## Estado de sync

- **`.last-sync-state.json`**: timestamp y estadísticas de la última ejecución delta.
- Se actualiza automáticamente después de cada sync exitoso.
- Eliminar este archivo equivale a `--reset`.

## Scheduler (`syncScheduler.js`)

Ejecuta `syncDelta.js` automáticamente según un cron schedule.

```bash
# Ejecutar scheduler (por defecto: cada hora)
node scripts/syncScheduler.js

# Con PM2 (recomendado para producción)
pm2 start scripts/syncScheduler.js --name sl-ct-sync
```

Para modificar el schedule, editar `scripts/syncScheduler.js`.
