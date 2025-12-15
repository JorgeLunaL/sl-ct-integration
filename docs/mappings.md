# Mapeos de datos

Este documento describe cómo se mapean los datos desde Sales Layer hacia Commercetools y cómo se usan los archivos de la carpeta `mappings/`.

## Archivos de mapeo

La carpeta `mappings/` contiene archivos CSV/XLSX que definen la relación entre campos/atributos y categorías en ambos sistemas:

- `attributes.csv` / `attributes*.xlsx`: mapeo de atributos de producto.
- `categories_complete.csv` (y variantes históricas): mapeo de categorías.

El código en `src/transformers/` y helpers asociados se encarga de:

- Leer estos archivos (normalmente con `csv-parse` u otras utilidades).
- Aplicar el mapeo en el momento de construir los objetos de producto/categoría para Commercetools.

## Mapeo de atributos de producto

A nivel conceptual, el integrador:

1. Carga el esquema de atributos desde `mappings/attributes.csv`.
2. Usa esa definición para convertir campos de Sales Layer en atributos de producto/variant en Commercetools.
3. Distingue, cuando es necesario, entre atributos a nivel de **product** y a nivel de **variant**.

Ejemplos habituales de mapeo (a nivel conceptual):

- Campos de texto y descripciones localizadas (por ejemplo: nombre, descripción comercial).
- Atributos técnicos (peso, dimensiones, características técnicas).
- Campos para clasificación interna o metadatos.

La lógica concreta (nombres de columnas, formatos y reglas de negocio) está implementada en los transformadores del código fuente y se apoya en los valores presentes en los CSV.

## Mapeo de categorías

El mapeo de categorías conecta identificadores/jerarquías de Sales Layer con claves de categorías existentes en Commercetools.

- El integrador lee las filas de `categories_complete.csv`.
- Para cada producto, determina la categoría o categorías de destino en Commercetools en función del valor de categoría en Sales Layer.
- El integrador puede crear/actualizar categorías en Commercetools usando el mapeo como punto de partida.
- El detalle de comportamiento y el estado respecto a requisitos beta se documentan en `docs/wiki/beta-requirements.md`.

## Buenas prácticas para editar los mapeos

- Mantener un **control de versiones** de los archivos de mapeo (copias fechadas, control en Git si procede).
- Validar siempre el formato CSV (delimitadores, codificación, presencia de BOM) antes de subir cambios a producción.
- Probar los cambios en un entorno de pruebas con un subconjunto de productos antes de aplicarlos a todo el catálogo.

Cualquier cambio en estos archivos impacta directamente en cómo se construyen los productos y categorías en Commercetools.
