# Sales Layer Client

Cliente completo para la nueva API de Sales Layer con autenticación Bearer token.

## Características

- ✅ Autenticación con Bearer token (SECRET_KEY)
- ✅ Paginación automática
- ✅ Manejo de rate limits (429) con reintentos
- ✅ Manejo de timeouts con reintentos
- ✅ Logging completo de requests/responses
- ✅ Sincronización delta con filtros de negocio

## Uso

### Importar el cliente

```javascript
import slClient from './services/salesLayer/client.js';
```

### Obtener todos los productos

```javascript
// Obtener todos los productos (paginación automática)
const products = await slClient.getProducts();

// Con opciones de paginación
const products = await slClient.getProducts({
  limit: 50,
  offset: 0
});

// Con filtros
const products = await slClient.getProducts({
  status: 'active',
  canal_b2b: true
});
```

### Sincronización delta (productos modificados)

```javascript
// Obtener productos modificados desde una fecha
// Aplica filtros automáticos: status='active' AND canal_b2b=true
const modifiedProducts = await slClient.getProductsModifiedSince('2024-12-01T00:00:00Z');
```

### Obtener categorías

```javascript
// Obtener árbol completo de categorías con jerarquía
const categories = await slClient.getCategories();
```

### Obtener un producto específico

```javascript
// Obtener producto por ID
const product = await slClient.getProduct('12345');
```

## Configuración

Variables de entorno requeridas en `.env`:

```env
SL_BASE_URL=https://mi-cuenta.saleslayer.com/api/v1
SL_SECRET_KEY=your_secret_key
SL_TIMEOUT=30000
SL_RETRIES=3
```

## Manejo de Errores

El cliente maneja automáticamente:

- **Rate Limit (429)**: Espera el tiempo indicado en `Retry-After` y reintenta
- **Timeout**: Reintenta hasta 3 veces (configurable)
- **401 Unauthorized**: Log de error para verificar SECRET_KEY

## Logging

Todos los requests y responses se registran en los logs:

- Nivel `debug`: Detalles de cada request/response
- Nivel `info`: Resumen de operaciones
- Nivel `warn`: Rate limits y timeouts
- Nivel `error`: Errores de autenticación y fallos

