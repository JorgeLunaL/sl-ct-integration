# Roadmap - Funcionalidades futuras

Este documento lista las funcionalidades pendientes para versiones futuras.

## Versión 1.0 (actual) 

| Funcionalidad | Estado |
|---------------|--------|
| Sincronización de productos (delta/full) | Implementado |
| Filtros de visibilidad y canal B2B | Implementado |
| Sincronización de categorías (crear/actualizar) | Implementado |
| Mapeo de atributos via CSV | Implementado |
| Logging estructurado + rotación | Implementado |
| Reportes de sincronización | Implementado |
| Notificaciones SMTP | Implementado |
| Scheduler (cron) | Implementado |
| Manejo de timeouts y fallbacks | Implementado |

## Versión 1.1 (pendiente)

### Categorías

- [ ] **Mover categorías (cambio de padre)**: Detectar cambios de `parent` y aplicar acción `changeParent` en CT.

### Assets

- [ ] **Sync de assets**: Definir estrategia (URLs externas vs assets nativos CT) e implementar.

## Versión 2.0 (pendiente)

### Product Types

- [ ] **Crear/modificar Product Types**: Sincronizar familias/sets de atributos de SL como Product Types en CT.
- [ ] **Definiciones de atributos dinámicas**: Crear/actualizar atributos en el schema del Product Type según mapeo.

### Mejoras

- [ ] **Sync bidireccional**: Detectar cambios en CT y reflejarlos en SL (si aplica).
- [ ] **Webhooks**: Recibir notificaciones de cambios en SL en tiempo real.

## Notas técnicas

### Product Types

Actualmente se asume un `PRODUCT_TYPE_KEY` fijo (ej: `coflex-product`). El Product Type debe existir en CT antes de sincronizar productos.

### Assets

La extracción de URLs de imágenes existe en los transformers, pero no hay sync activo de assets a CT. Las imágenes se referencian como URLs externas.
