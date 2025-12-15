# Mapeos (CSV/XLSX)

## Carpeta `mappings/`

- `attributes.csv`: mapeo de atributos de producto.
- `categories_complete.csv`: mapeo de categorías (equivalencias SL↔CT).

## Uso en código

- Lectura/validación: `src/transformers/mappingLoader.js`.
- Productos: `src/transformers/productTransformer.js`.
- Categorías: `src/transformers/categoryTransformer.js`.

## Recomendación beta

Para beta, mantener control de cambios de estos CSV (versionado en Git) y validar siempre en entorno test antes de pasar a prod.
