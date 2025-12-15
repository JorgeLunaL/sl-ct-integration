# Arquitectura

## Componentes

- **Sales Layer Client**: `src/services/salesLayer/client.js` (API 2.0 REST/OData, paginación automática, rate limit).
- **Commercetools Client**: `src/services/commercetools/client.js` (SDK oficial + helpers `get/post/delete` para compatibilidad).
- **Transformers**: `src/transformers/*` (construyen drafts de CT desde entidades de SL + mapeos).
- **Scripts operativos**: `scripts/*` (delta sync, categorías, scheduler, report viewer, test connection).
- **Observabilidad**: `src/utils/logger.js` (winston + rotación diaria + reportes JSON).

## Flujos principales

### Delta Sync de productos

`scripts/syncDelta.js`:

1. Inicializa mapeos (`mappings/attributes.csv` y `mappings/categories_complete.csv`).
2. Determina el período a sincronizar (por `--since`, por `.last-sync-state.json`, o full).
3. Obtiene productos filtrados desde Sales Layer.
4. Transforma a drafts de CT.
5. Upsert en Commercetools.
6. Escribe reporte `sync_report` y actualiza `.last-sync-state.json`.

### Sync de categorías

`scripts/syncCategories.js`:

1. Carga mapeo de categorías.
2. Obtiene categorías activas desde Sales Layer.
3. Transforma a drafts de CT.
4. Upsert en Commercetools.
5. Escribe reporte `sync_report`.

## Dependencias entre entidades (para beta)

- Categorías deben sincronizarse antes de productos (productos referencian categorías).
- Product Types (familias/sets) y definiciones de atributos deben existir antes de sincronizar productos con atributos.
