# Commercetools Client

Cliente completo para la API de Commercetools con autenticación OAuth2 y manejo robusto de errores.

## Características

- ✅ OAuth2 Client Credentials Flow
- ✅ Cacheo automático de tokens (48 horas)
- ✅ Renovación automática 5 minutos antes de expiración
- ✅ Manejo de errores: 409 Conflict, 429 Rate Limit, 503 Service Unavailable
- ✅ Reintentos automáticos con backoff exponencial
- ✅ Logging completo de requests/responses

## Autenticación

El cliente usa OAuth2 Client Credentials Flow:

- **Endpoint**: `{CT_AUTH_URL}/oauth/token`
- **Grant Type**: `client_credentials`
- **Scope**: `{PROJECT_KEY}:manage_products` (generado automáticamente)
- **Cache**: Token cacheado hasta expiración (típicamente 48 horas)
- **Renovación**: Automática 5 minutos antes de expiración

## Uso

### Importar el cliente

```javascript
import ctClient from './services/commercetools/client.js';
```

### Productos

```javascript
// Crear producto
const product = await ctClient.createProduct({
  key: 'product-123',
  name: { en: 'Product Name' },
  productType: { typeId: 'product-type', id: 'product-type-id' }
});

// Obtener producto por key
const product = await ctClient.getProductByKey('product-123');

// Actualizar producto
const updated = await ctClient.updateProduct('product-123', 1, [
  { action: 'changeName', name: { en: 'New Name' } }
]);

// Despublicar producto
const unpublished = await ctClient.unpublishProduct('product-123', 2);
```

### Categorías

```javascript
// Crear categoría
const category = await ctClient.createCategory({
  key: 'category-123',
  name: { en: 'Category Name' },
  slug: { en: 'category-slug' }
});

// Obtener categoría por key
const category = await ctClient.getCategoryByKey('category-123');
```

### Tipos de Producto

```javascript
// Obtener tipo de producto
const productType = await ctClient.getProductType('product-type-key');
```

## Manejo de Errores

El cliente maneja automáticamente:

### 409 Conflict (Version Conflict)
- Obtiene la versión actual del recurso
- Reintenta automáticamente con la versión correcta
- Hasta 3 reintentos

### 429 Rate Limit
- Espera el tiempo indicado en header `Retry-After`
- Reintenta automáticamente
- Hasta 3 reintentos

### 503 Service Unavailable
- Reintenta con backoff exponencial (1s, 2s, 4s, ...)
- Máximo 30 segundos de espera
- Hasta 3 reintentos

## Configuración

Variables de entorno requeridas en `.env`:

```env
CT_PROJECT_KEY=your_project_key
CT_CLIENT_ID=your_client_id
CT_CLIENT_SECRET=your_client_secret
CT_API_URL=https://api.commercetools.com
CT_AUTH_URL=https://auth.commercetools.com
COMMERCETOOLS_TIMEOUT=30000
```

**Nota**: El scope se genera automáticamente como `{PROJECT_KEY}:manage_products`, no es necesario configurarlo.

## Logging

Todos los requests y responses se registran:

- Nivel `debug`: Detalles de cada request/response
- Nivel `info`: Operaciones exitosas
- Nivel `warn`: Rate limits, timeouts, version conflicts
- Nivel `error`: Errores de autenticación y fallos

## Métodos Disponibles

### Productos
- `createProduct(productData)` - Crea un producto
- `updateProduct(key, version, actions)` - Actualiza un producto
- `getProductByKey(key)` - Obtiene producto por key
- `unpublishProduct(key, version)` - Despublica un producto

### Categorías
- `createCategory(categoryData)` - Crea una categoría
- `getCategoryByKey(key)` - Obtiene categoría por key

### Tipos de Producto
- `getProductType(key)` - Obtiene tipo de producto por key

