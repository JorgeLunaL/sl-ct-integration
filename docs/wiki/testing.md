# Testing

## Unit tests

- Framework: Jest.
- El proyecto usa ES Modules (`type: module`).
- Los scripts de test están configurados con `NODE_OPTIONS=--experimental-vm-modules`.

Comandos:

- `npm test`
- `npm run test:watch`
- `npm run test:coverage`

## Tests operativos (manual/integración)

- `node scripts/testConnection.js`
- `node scripts/syncDelta.js --dry-run`
- `node scripts/syncCategories.js`

## Nota

`tests/testTransformers.js` no se ejecuta por defecto si no cumple el patrón `*.test.js` (ver `jest.config.js`).
