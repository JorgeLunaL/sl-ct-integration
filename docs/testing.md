# Testing

Este documento resume la estrategia de pruebas y los comandos principales disponibles para validar el comportamiento del integrador.

## Herramientas de testing

- **Jest**: framework de testing utilizado para pruebas unitarias y, en algunos casos, de integración.
- **babel-jest**: permite ejecutar pruebas sobre código JavaScript moderno (ES Modules) utilizando la configuración de Babel.

La configuración se encuentra en `jest.config.js` y `babel.config.js`.

## Ubicación de los tests

- Carpeta principal de tests: `tests/`
- Pueden existir subcarpetas, por ejemplo `tests/unit/`, para agrupar casos de prueba por tipo o dominio.

## Comandos de testing

Desde la raíz del proyecto:

```bash
npm test           # Ejecuta la suite de tests
npm run test:watch # Ejecuta tests en modo watch
npm run test:coverage # Genera reporte de cobertura
```

Nota: el repositorio utiliza ES Modules (`"type": "module"`). Por eso los scripts de test están configurados con `NODE_OPTIONS=--experimental-vm-modules`.

## Alcance esperado de las pruebas

Aunque el detalle concreto depende de los tests implementados en el repositorio, la intención es cubrir al menos:

- Transformadores de datos (ejemplo: mapeo correcto desde Sales Layer a Commercetools para productos/categorías).
- Funciones auxiliares críticas (formateos de identificadores, limpieza de datos, etc.).
- Comportamiento básico de scripts de sincronización cuando se simulan respuestas de las APIs externas.

## Pruebas operativas (entorno test)

Además de los unit tests, el repo incluye scripts de verificación:

```bash
npm run test:connection
node scripts/syncDelta.js --dry-run
node scripts/syncCategories.js
```

## Buenas prácticas

- Mantener las pruebas unitarias cercanas a la lógica que validan (por ejemplo, tests específicos para cada transformer o helper).
- Usar datos de prueba representativos pero limitados en tamaño para mantener las ejecuciones rápidas.
- Incluir casos de error (respuestas inesperadas de APIs, datos incompletos, formatos no válidos) para asegurar que la integración falla de forma controlada.

Antes de desplegar cambios en entornos productivos, es recomendable ejecutar al menos la suite de tests estándar (`npm test`) y revisar los resultados de cobertura cuando se realizan cambios significativos en la lógica de negocio.
