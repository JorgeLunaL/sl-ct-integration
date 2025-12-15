# Visión general

## Objetivo

Servicio Node.js que sincroniza de forma unidireccional datos desde **Sales Layer (PIM)** hacia **Commercetools**.

## Versión 1.0 - Funcionalidades

✅ **Productos**: Sincronización delta/full con filtros de visibilidad y canal B2B  
✅ **Categorías**: Sincronización completa  
✅ **Mapeo de atributos**: Configurable via CSV  
✅ **Logging**: Estructurado con rotación diaria  
✅ **Reportes**: Visor de reportes de sincronización  
✅ **Notificaciones**: Alertas por SMTP ante errores  
✅ **Scheduler**: Ejecución programada (cron)  
✅ **Robustez**: Manejo de timeouts, fallbacks y errores de API  

## Arquitectura

```
Sales Layer (PIM)  →  sl-ct-integration  →  Commercetools
       │                    │                      │
   API REST            Transformers           SDK/API
   (OData)             + Mapeos CSV
```

## Scripts principales

| Script | Descripción |
|--------|-------------|
| `syncDelta.js` | Sincronización incremental de productos |
| `syncCategories.js` | Sincronización de categorías |
| `syncScheduler.js` | Scheduler para ejecución periódica |
| `testConnection.js` | Verificación de conectividad |

## Roadmap (futuras versiones)

Ver [beta-requirements.md](./beta-requirements.md) para funcionalidades pendientes:

- Move de categorías (cambio de padre)
- Sync de Product Types (familias/sets)
- Definiciones de atributos dinámicas
- Estrategia completa de assets
