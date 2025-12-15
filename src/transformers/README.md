# Product Transformer

Transformer completo para convertir productos de Sales Layer al formato de Commercetools.

## Características

- ✅ Validación de productos (status='active' y canal_b2b=true)
- ✅ Carga de mapeos desde CSV (atributos y categorías)
- ✅ Generación de slugs válidos (sin acentos, lowercase, con SKU)
- ✅ Ordenamiento de imágenes por position
- ✅ Procesamiento de archivos como assets
- ✅ Generación de acciones de actualización

## Uso

### Transformar un producto

```javascript
import { transformProduct } from './transformers/productTransformer.js';

const slProduct = {
  id: "123",
  sku: "SKU-001",
  nombre_producto: "Refrigerador Samsung",
  descripcion: "Descripción larga...",
  descripcion_corta: "Descripción corta",
  marca: "Samsung",
  peso: 75.5,
  categoria_id: "3",
  status: "active",
  canal_b2b: true,
  images: [
    { url: "https://cdn.saleslayer.com/foto1.jpg", position: 1 },
    { url: "https://cdn.saleslayer.com/foto2.jpg", position: 2 }
  ],
  files: [
    { url: "https://cdn.saleslayer.com/ficha.pdf", type: "datasheet" }
  ]
};

const ctProduct = transformProduct(slProduct);
// Retorna null si el producto no es válido (no activo o no B2B)
```

### Transformar múltiples productos

```javascript
import { transformProducts } from './transformers/productTransformer.js';

const slProducts = [/* array de productos */];
const ctProducts = transformProducts(slProducts);
// Filtra automáticamente los productos null
```

### Generar acciones de actualización

```javascript
import { generateUpdateActions } from './transformers/productTransformer.js';

const existingProduct = await ctClient.getProductByKey('SKU-001');
const newData = transformProduct(slProduct);

const actions = generateUpdateActions(existingProduct, newData);
// Retorna array de acciones para actualizar el producto

await ctClient.updateProduct('SKU-001', existingProduct.version, actions);
```

## Mapeo de Campos

### Campos Directos

| Sales Layer | Commercetools | Notas |
|------------|---------------|-------|
| `sku` | `key`, `masterVariant.sku` | Requerido |
| `nombre_producto` | `name.es-MX` | Requerido |
| `descripcion` | `description.es-MX` | |
| `descripcion_corta` | `metaDescription.es-MX` | |
| `categoria_id` | `categories[].key` | Mapeado desde CSV |
| `marca` | `masterVariant.attributes[].name=brand` | Mapeado desde CSV |
| `peso` | `masterVariant.attributes[].name=weight` | Mapeado desde CSV |

### Mapeo de Atributos

Los atributos se mapean desde `mappings/attributes.csv`:

```csv
sales_layer_attribute,commercetools_attribute,data_type,description
marca,brand,text,Brand name (Spanish)
peso,weight,number,Product weight in grams (Spanish)
```

### Mapeo de Categorías

Las categorías se mapean desde `mappings/categories.csv`:

```csv
sales_layer_category_id,commercetools_category_key,description
3,refrigeradores,Refrigerators category
```

## Validación

El transformer valida que:

1. ✅ `sku` esté presente
2. ✅ `nombre_producto` esté presente
3. ✅ `status === 'active'`
4. ✅ `canal_b2b === true`

Si alguna validación falla, retorna `null`.

## Generación de Slugs

Los slugs se generan con las siguientes reglas:

1. Remover acentos
2. Convertir a lowercase
3. Reemplazar espacios con guiones
4. Remover caracteres especiales
5. Agregar SKU al final para unicidad

Ejemplo:
- `nombre_producto`: "Refrigerador Samsung"
- `sku`: "SKU-001"
- `slug`: "refrigerador-samsung-sku-001"

## Procesamiento de Imágenes

- Las imágenes se ordenan por `position` (ascendente)
- Si no hay `position`, se usa el índice del array
- Cada imagen incluye `url` y `dimensions: { w: 0, h: 0 }`

## Procesamiento de Assets

Los archivos se convierten en assets:

- `key`: `{sku}-{type}`
- `sources[].uri`: URL del archivo
- `name`: Nombre según tipo (datasheet → "Ficha técnica")

Tipos soportados:
- `datasheet` → "Ficha técnica"
- `manual` → "Manual"
- `catalog` → "Catálogo"
- `warranty` → "Garantía"
- Otros → "Documento"

## Acciones de Actualización

`generateUpdateActions()` genera acciones para:

- `changeName` - Actualizar nombre
- `changeSlug` - Actualizar slug
- `setDescription` - Actualizar descripción
- `setMetaDescription` - Actualizar meta descripción
- `addToCategory` / `removeFromCategory` - Actualizar categorías
- `setAttribute` - Actualizar atributos del variant
- `addImage` / `removeImage` - Actualizar imágenes
- `addAsset` / `removeAsset` - Actualizar assets

## Configuración

Variables de entorno:

- `DEFAULT_LOCALE`: Locale por defecto (default: `es-MX`)
- `COMMERCETOOLS_PRODUCT_TYPE_KEY`: Key del tipo de producto (default: `standard-product`)

