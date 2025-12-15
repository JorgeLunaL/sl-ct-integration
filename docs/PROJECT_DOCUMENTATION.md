# Documentación técnica – Sales Layer → Commercetools Integration

Este archivo actúa como índice de la documentación técnica. La referencia principal es la **wiki técnica** en `docs/wiki/`.

## Índice de la wiki técnica

- `wiki/README.md` – Índice de la wiki técnica.
- `wiki/architecture.md` – Arquitectura y flujos principales.
- `wiki/configuration.md` – Variables de entorno y configuración.
- `wiki/mappings.md` – Mapeos CSV/XLSX y su uso.
- `wiki/execution.md` – Ejecución por scripts y modos.
- `wiki/observability.md` – Logs, reportes y estado.
- `wiki/notifications-smtp.md` – Notificaciones por SMTP.
- `wiki/testing.md` – Estrategia de testing.
- `wiki/beta-requirements.md` – Estado de requisitos beta.

## Resumen funcional

La integración extrae datos desde Sales Layer, los transforma según reglas y mapeos definidos, y los sincroniza con Commercetools usando su SDK oficial. El servicio está pensado para ejecutarse de forma periódica (cron/scheduler) y generar reportes y logs de cada ejecución.

Para una visión de alto nivel orientada a usuarios o stakeholders no técnicos, consulta el `README.md` en la raíz del repositorio.

