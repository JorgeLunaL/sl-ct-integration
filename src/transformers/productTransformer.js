/**
 * Product Transformer - Sales Layer → Commercetools
 *
 * Transforma productos del formato de Sales Layer API 2.0
 * al formato requerido por Commercetools.
 *
 * @module transformers/productTransformer
 */

import { loadAttributeMapping, loadCategoryMapping } from './mappingLoader.js';

// Cache para los mapeos (se cargan una sola vez)
let attributeMapping = null;
let categoryMapping = null;

/**
 * Inicializa los mapeos desde los archivos CSV
 * Debe llamarse antes de usar las funciones de transformación
 */
export async function initializeMappings(attributesPath, categoriesPath) {
  attributeMapping = await loadAttributeMapping(attributesPath);
  categoryMapping = await loadCategoryMapping(categoriesPath);

  console.log(
    `✅ Mapeos cargados: ${Object.keys(attributeMapping).length} atributos, ${Object.keys(categoryMapping).length} categorías`
  );
}

/**
 * Limpia el SKU eliminando el prefijo numérico de Sales Layer
 *
 * Sales Layer usa prefijos como "1-", "2-" para clasificación interna.
 * Commercetools necesita el SKU limpio para el campo `sku` de la variante.
 *
 * Ejemplos:
 *   "1-AB-A100"  → "AB-A100"
 *   "2-PA-B33M"  → "PA-B33M"
 *   "2-AI-400"   → "AI-400"
 *   "AB-A100"    → "AB-A100" (sin cambio si no tiene prefijo)
 *
 * @param {string} rawSku - SKU original de Sales Layer (prod_ref)
 * @returns {string} SKU limpio sin prefijo
 */
export function cleanSku(rawSku) {
  if (!rawSku) return '';

  // Patrón: número seguido de guión al inicio (ej: "1-", "2-", "10-")
  const prefixPattern = /^\d+-/;

  if (prefixPattern.test(rawSku)) {
    return rawSku.replace(prefixPattern, '');
  }

  return rawSku;
}

/**
 * Genera un slug válido para Commercetools
 * - Sin acentos
 * - Lowercase
 * - Espacios convertidos a guiones
 * - Solo caracteres alfanuméricos y guiones
 * - Incluye SKU para garantizar unicidad
 *
 * @param {string} title - Título del producto
 * @param {string} sku - SKU del producto
 * @returns {string} Slug válido
 */
export function generateSlug(title, sku) {
  if (!title) return sku?.toLowerCase() || 'product';

  // Normalizar y remover acentos
  const normalized = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  // Convertir a lowercase y limpiar
  let slug = normalized
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '') // Solo alfanuméricos, espacios y guiones
    .replace(/[\s_]+/g, '-') // Espacios a guiones
    .replace(/-+/g, '-') // Múltiples guiones a uno
    .trim()
    .replace(/^-|-$/g, ''); // Remover guiones al inicio/fin

  // Agregar SKU para unicidad
  const skuSlug = sku ? sku.toLowerCase().replace(/[^a-z0-9-]/g, '-') : '';

  // Limitar longitud (CT permite max 256)
  const maxSlugLength = 200;
  if (slug.length > maxSlugLength) {
    slug = slug.substring(0, maxSlugLength);
  }

  return skuSlug ? `${slug}-${skuSlug}` : slug;
}

/**
 * Extrae las URLs de imágenes del objeto prod_image de Sales Layer
 * Prioriza la variante SZ4 (imagen grande)
 *
 * @param {Object} prodImage - Objeto prod_image de SL
 * @returns {Array} Array de objetos de imagen para CT
 */
export function extractImages(prodImage) {
  if (!prodImage || !prodImage.information) {
    return [];
  }

  const images = [];
  const imageInfo = prodImage.information;

  // Iterar sobre cada imagen en el objeto
  for (const [filename, variants] of Object.entries(imageInfo)) {
    if (typeof variants !== 'object') continue;

    // Prioridad: SZ4 > IMD > THM > TH
    const url = variants.SZ4 || variants.IMD || variants.THM || variants.TH;

    if (url) {
      images.push({
        url: url,
        dimensions: { w: 0, h: 0 }, // CT requiere dimensiones, 0 = desconocido
        label: filename.replace(/\.[^/.]+$/, ''), // Nombre sin extensión
      });
    }
  }

  return images;
}

/**
 * Extrae los assets (PDFs) de los campos de archivo de Sales Layer
 *
 * @param {Object} fileField - Objeto de archivo (prod_fichadeproducto, prod_instructivo)
 * @param {string} assetType - Tipo de asset ('datasheet', 'manual', etc.)
 * @param {string} sku - SKU del producto para generar key único
 * @returns {Object|null} Objeto asset para CT o null si no hay archivo
 */
export function extractAsset(fileField, assetType, sku) {
  if (!fileField || !fileField.information) {
    return null;
  }

  const fileInfo = fileField.information;

  // Obtener el primer archivo disponible
  for (const [filename, data] of Object.entries(fileInfo)) {
    if (typeof data !== 'object' || !data.file) continue;

    return {
      key: `${sku}-${assetType}`.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
      sources: [{ uri: data.file }],
      name: { 'es-MX': getAssetName(assetType) },
      description: { 'es-MX': filename },
      tags: [assetType],
    };
  }

  return null;
}

/**
 * Obtiene el nombre legible para un tipo de asset
 */
function getAssetName(assetType) {
  const names = {
    datasheet: 'Ficha técnica',
    manual: 'Manual de instrucciones',
    certificate: 'Certificación',
    brochure: 'Folleto',
  };
  return names[assetType] || 'Documento';
}

/**
 * Mapea la referencia de categoría de SL al key de CT
 *
 * @param {string|Array} catRef - Referencia de categoría de SL (puede ser string o array)
 * @returns {string|null} Key de categoría en CT o null si no se encuentra
 */
export function mapCategory(catRef) {
  if (!categoryMapping) {
    console.warn('⚠️ Category mapping not initialized');
    return null;
  }

  // cat_ref puede venir como array o string
  const ref = Array.isArray(catRef) ? catRef[0] : catRef;

  if (!ref || ref === '') {
    return null;
  }

  const mapping = categoryMapping[ref];
  return mapping ? mapping.ct_category_key : null;
}

/**
 * Transforma un valor según el tipo de destino en CT
 *
 * @param {*} value - Valor original
 * @param {string} ctType - Tipo de CT (text, ltext, number, boolean)
 * @returns {*} Valor transformado
 */
function transformValue(value, ctType) {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  switch (ctType) {
    case 'ltext':
      // Texto localizado
      return { 'es-MX': String(value) };

    case 'text':
      return String(value);

    case 'number': {
      const num = parseFloat(value);
      return isNaN(num) ? null : num;
    }

    case 'boolean':
      if (typeof value === 'boolean') return value;
      if (typeof value === 'string') {
        return value.toLowerCase() === 'true' || value === '1';
      }
      return Boolean(value);

    default:
      return value;
  }
}

/**
 * Atributos que van a nivel de PRODUCTO (no de variante)
 * Estos se configuran con level: "Product" en el Product Type de CT
 */
const PRODUCT_LEVEL_ATTRIBUTES = [
  'poster',
  'recommendations',
  'technical_characteristics',
];

/**
 * Transforma los atributos del producto de SL a CT
 * Separa los atributos por nivel (Product vs Variant)
 *
 * @param {Object} slProduct - Producto de Sales Layer
 * @returns {Object} { variantAttributes: Array, productAttributes: Array }
 */
export function transformAttributes(slProduct) {
  if (!attributeMapping) {
    console.warn('⚠️ Attribute mapping not initialized');
    return { variantAttributes: [], productAttributes: [] };
  }

  const variantAttributes = [];
  const productAttributes = [];

  // Campos que NO son atributos del Product Type (son campos nativos de CT)
  const nativeCtFields = [
    'sku',
    'name',
    'description',
    'slug',
    'metaDescription',
  ];

  // Campos de SL que se manejan de forma especial (imágenes, assets, categorías)
  const specialFields = ['prod_ref', 'prod_title', 'prod_image', 'cat_ref'];

  for (const [slAttr, mapping] of Object.entries(attributeMapping)) {
    // Saltar campos nativos y especiales
    if (
      nativeCtFields.includes(mapping.ct_attribute) ||
      specialFields.includes(slAttr)
    ) {
      continue;
    }

    const value = slProduct[slAttr];

    // Saltar valores vacíos
    if (
      value === null ||
      value === undefined ||
      value === '' ||
      value === 'N/A'
    ) {
      continue;
    }

    // Para campos de archivo/imagen, extraer la URL
    let processedValue = value;

    // Si es un objeto, intentar extraer URL o convertir a string
    if (typeof value === 'object' && value !== null) {
      // Estructura de archivo SL con information
      if (value.information) {
        const url = extractFileUrl(value);
        if (!url) continue;
        processedValue = url;
      }
      // Estructura de archivo SL alternativa (array o con reference)
      else if (value.reference || Array.isArray(value)) {
        const url = extractFileUrlAlternative(value);
        if (!url) continue;
        processedValue = url;
      }
      // Objeto genérico - convertir a JSON string solo si el tipo destino es text
      else if (mapping.ct_type === 'text' || mapping.ct_type === 'ltext') {
        processedValue = JSON.stringify(value);
      }
      // Si no es text, saltar este atributo
      else {
        continue;
      }
    }

    const transformedValue = transformValue(processedValue, mapping.ct_type);

    if (transformedValue !== null) {
      const attribute = {
        name: mapping.ct_attribute,
        value: transformedValue,
      };

      // Separar por nivel (Product vs Variant)
      if (PRODUCT_LEVEL_ATTRIBUTES.includes(mapping.ct_attribute)) {
        productAttributes.push(attribute);
      } else {
        variantAttributes.push(attribute);
      }
    }
  }

  return { variantAttributes, productAttributes };
}

/**
 * Extrae la URL de un campo de archivo de Sales Layer
 *
 * @param {Object} fileField - Campo de archivo de SL
 * @returns {string|null} URL del archivo o null
 */
function extractFileUrl(fileField) {
  if (!fileField || !fileField.information) {
    return null;
  }

  const fileInfo = fileField.information;

  for (const [, data] of Object.entries(fileInfo)) {
    if (typeof data === 'object' && data !== null) {
      // Para archivos (PDFs)
      if (data.file) {
        return data.file;
      }
      // Para imágenes
      if (data.SZ4 || data.IMD || data.THM || data.TH) {
        return data.SZ4 || data.IMD || data.THM || data.TH;
      }
    }
  }

  return null;
}

/**
 * Extrae URL de estructuras alternativas de archivo
 *
 * @param {*} value - Valor que puede contener URL
 * @returns {string|null} URL o null
 */
function extractFileUrlAlternative(value) {
  // Si es un array, tomar el primer elemento
  if (Array.isArray(value)) {
    if (value.length === 0) return null;
    const first = value[0];
    if (typeof first === 'string') return first;
    if (typeof first === 'object' && first.url) return first.url;
    if (typeof first === 'object' && first.file) return first.file;
    return null;
  }

  // Si tiene url directamente
  if (value.url) return value.url;
  if (value.file) return value.file;

  return null;
}

/**
 * Valida si un producto cumple los criterios de sincronización
 *
 * Criterios:
 * - prod_stat = 'V' (Visible)
 * - prod_canalesdesalida contiene 'B2B'
 * - prod_ref (SKU) existe
 * - prod_title existe
 *
 * @param {Object} slProduct - Producto de Sales Layer
 * @returns {Object} { valid: boolean, reason: string }
 */
export function validateProduct(slProduct) {
  const requireB2B = String(process.env.SL_REQUIRE_B2B_CHANNEL || 'true').toLowerCase() !== 'false';
  const fallbackIfMissing =
    String(process.env.SL_B2B_FALLBACK_IF_MISSING || 'false').toLowerCase() === 'true';

  // Verificar SKU
  if (!slProduct.prod_ref) {
    return { valid: false, reason: 'SKU (prod_ref) faltante' };
  }

  // Verificar título
  if (!slProduct.prod_title) {
    return { valid: false, reason: 'Título (prod_title) faltante' };
  }

  // Verificar estado
  if (slProduct.prod_stat !== 'V') {
    return {
      valid: false,
      reason: `Estado no válido: ${slProduct.prod_stat} (requiere V)`,
    };
  }

  // Verificar canal B2B
  if (!requireB2B) {
    return { valid: true, reason: null };
  }

  const rawCanales = slProduct.prod_canalesdesalida;
  if (fallbackIfMissing && (rawCanales === null || rawCanales === undefined || rawCanales === '')) {
    return { valid: true, reason: null };
  }
  const hasB2B = (() => {
    if (!rawCanales) return false;
    if (Array.isArray(rawCanales)) return rawCanales.includes('B2B');
    return String(rawCanales).includes('B2B');
  })();
  if (!hasB2B) {
    return {
      valid: false,
      reason: `Canal B2B no encontrado: ${rawCanales || ''}`,
    };
  }

  return { valid: true, reason: null };
}

/**
 * Transforma un producto de Sales Layer al formato de Commercetools
 *
 * @param {Object} slProduct - Producto de Sales Layer
 * @param {string} productTypeKey - Key del Product Type en CT (default: 'coflex-product')
 * @returns {Object|null} Producto en formato CT o null si no cumple criterios
 */
export function transformProduct(slProduct, productTypeKey = 'coflex-product') {
  // Validar producto
  const validation = validateProduct(slProduct);
  if (!validation.valid) {
    console.log(
      `⏭️ Producto ${slProduct.prod_ref || 'SIN-SKU'} omitido: ${validation.reason}`
    );
    return null;
  }

  const rawSku = slProduct.prod_ref; // SKU original con prefijo (ej: "1-AB-A100")
  const sku = cleanSku(rawSku); // SKU limpio sin prefijo (ej: "AB-A100")
  const title = slProduct.prod_title;

  // Generar slug usando SKU limpio
  const slug = generateSlug(title, sku);

  // Extraer imágenes
  const images = extractImages(slProduct.prod_image);

  // Extraer assets (usar SKU limpio para keys)
  const assets = [];

  const datasheet = extractAsset(
    slProduct.prod_fichadeproducto,
    'datasheet',
    sku
  );
  if (datasheet) assets.push(datasheet);

  const manual = extractAsset(slProduct.prod_instructivo, 'manual', sku);
  if (manual) assets.push(manual);

  // Mapear categoría
  const categoryKey = mapCategory(slProduct.cat_ref);

  // Transformar atributos (separados por nivel)
  const { variantAttributes, productAttributes } =
    transformAttributes(slProduct);

  // Construir producto CT
  // NOTA:
  //   - product.key = rawSku (con prefijo) para trazabilidad con SL
  //   - masterVariant.key = sku (sin prefijo) para consistencia con el SKU comercial
  //   - masterVariant.sku = sku (sin prefijo) para uso comercial
  const ctProduct = {
    key: rawSku, // Key del producto = SKU original de SL
    productType: {
      key: productTypeKey,
    },
    name: {
      'es-MX': title,
    },
    slug: {
      'es-MX': slug,
    },
    masterVariant: {
      sku: sku, // SKU limpio (sin prefijo "1-", "2-", etc.)
      key: sku, // Key de variante = SKU limpio (sin prefijo)
      attributes: variantAttributes, // SOLO atributos de nivel Variant
    },
    publish: true,
  };

  // Guardar atributos de nivel Product en campo separado para el cliente CT
  // Estos NO van en masterVariant.attributes, se manejan diferente
  if (productAttributes.length > 0) {
    ctProduct._productLevelAttributes = productAttributes;
  }

  // Agregar descripción si existe
  if (slProduct.prod_descripcioncomerc) {
    ctProduct.description = {
      'es-MX': slProduct.prod_descripcioncomerc,
    };
  } else if (slProduct.prod_description) {
    ctProduct.description = {
      'es-MX': slProduct.prod_description,
    };
  }

  // Agregar metaDescription si existe
  if (slProduct.prod_narrativacomerc1) {
    ctProduct.metaDescription = {
      'es-MX': slProduct.prod_narrativacomerc1.substring(0, 255), // CT limita a 255
    };
  }

  // Agregar categoría si existe
  if (categoryKey) {
    ctProduct.categories = [{ key: categoryKey }];
  }

  // Agregar imágenes si existen
  if (images.length > 0) {
    ctProduct.masterVariant.images = images;
  }

  // Agregar assets si existen
  if (assets.length > 0) {
    ctProduct.masterVariant.assets = assets;
  }

  return ctProduct;
}

/**
 * Transforma múltiples productos de Sales Layer
 * Filtra automáticamente los que no cumplen criterios
 *
 * @param {Array} slProducts - Array de productos de Sales Layer
 * @param {string} productTypeKey - Key del Product Type en CT
 * @returns {Object} { products: Array, skipped: Array, stats: Object }
 */
export function transformProducts(
  slProducts,
  productTypeKey = 'coflex-product'
) {
  const products = [];
  const skipped = [];

  for (const slProduct of slProducts) {
    const ctProduct = transformProduct(slProduct, productTypeKey);

    if (ctProduct) {
      products.push(ctProduct);
    } else {
      skipped.push({
        sku: slProduct.prod_ref || 'SIN-SKU',
        title: slProduct.prod_title || 'SIN-TITULO',
        reason: validateProduct(slProduct).reason,
      });
    }
  }

  return {
    products,
    skipped,
    stats: {
      total: slProducts.length,
      transformed: products.length,
      skipped: skipped.length,
    },
  };
}

/**
 * Genera las acciones de actualización para un producto existente en CT
 * Compara el producto de SL con el existente en CT y genera solo los cambios
 *
 * @param {Object} existingCtProduct - Producto existente en CT
 * @param {Object} slProduct - Producto de Sales Layer
 * @returns {Array} Array de acciones para CT Update API
 */
export function generateUpdateActions(existingCtProduct, slProduct) {
  const actions = [];
  const sku = slProduct.prod_ref;

  // Validar producto
  const validation = validateProduct(slProduct);
  if (!validation.valid) {
    // Si ya no cumple criterios, despublicar
    if (existingCtProduct.published) {
      return [{ action: 'unpublish' }];
    }
    return [];
  }

  // Comparar y actualizar nombre
  const newName = slProduct.prod_title;
  const currentName = existingCtProduct.name?.['es-MX'];
  if (newName && newName !== currentName) {
    actions.push({
      action: 'changeName',
      name: { 'es-MX': newName },
    });
  }

  // Comparar y actualizar slug
  const newSlug = generateSlug(newName, sku);
  const currentSlug = existingCtProduct.slug?.['es-MX'];
  if (newSlug !== currentSlug) {
    actions.push({
      action: 'changeSlug',
      slug: { 'es-MX': newSlug },
    });
  }

  // Comparar y actualizar descripción
  const newDesc =
    slProduct.prod_descripcioncomerc || slProduct.prod_description;
  const currentDesc = existingCtProduct.description?.['es-MX'];
  if (newDesc && newDesc !== currentDesc) {
    actions.push({
      action: 'setDescription',
      description: { 'es-MX': newDesc },
    });
  }

  // Actualizar atributos (separados por nivel)
  const { variantAttributes, productAttributes } =
    transformAttributes(slProduct);
  const rawSku = slProduct.prod_ref;
  const cleanedSku = cleanSku(rawSku);

  // Atributos de nivel Variant - usar setAttribute con SKU
  for (const attr of variantAttributes) {
    actions.push({
      action: 'setAttribute',
      sku: cleanedSku,
      name: attr.name,
      value: attr.value,
    });
  }

  // Atributos de nivel Product - usar setAttributeInAllVariants
  for (const attr of productAttributes) {
    actions.push({
      action: 'setAttributeInAllVariants',
      name: attr.name,
      value: attr.value,
    });
  }

  // Actualizar imágenes
  const newImages = extractImages(slProduct.prod_image);
  if (newImages.length > 0) {
    // Primero remover imágenes existentes
    const currentImages = existingCtProduct.masterVariant?.images || [];
    for (const img of currentImages) {
      actions.push({
        action: 'removeImage',
        sku: sku,
        imageUrl: img.url,
      });
    }

    // Luego agregar las nuevas
    for (const img of newImages) {
      actions.push({
        action: 'addExternalImage',
        sku: sku,
        image: img,
      });
    }
  }

  // Actualizar categoría
  const newCategoryKey = mapCategory(slProduct.cat_ref);
  if (newCategoryKey) {
    // Remover categorías existentes
    const currentCategories = existingCtProduct.categories || [];
    for (const cat of currentCategories) {
      actions.push({
        action: 'removeFromCategory',
        category: { id: cat.id },
      });
    }

    // Agregar nueva categoría
    actions.push({
      action: 'addToCategory',
      category: { key: newCategoryKey },
    });
  }

  // Publicar si hay cambios y no está publicado
  if (actions.length > 0 && !existingCtProduct.published) {
    actions.push({ action: 'publish' });
  }

  return actions;
}

/**
 * Crea el payload para despublicar un producto
 * Se usa cuando un producto ya no cumple los criterios de sincronización
 *
 * @param {string} sku - SKU del producto
 * @param {number} version - Versión actual del producto en CT
 * @returns {Object} Payload para la API de CT
 */
export function createUnpublishPayload(sku, version) {
  return {
    version: version,
    actions: [{ action: 'unpublish' }],
  };
}

// Export default con todas las funciones
export default {
  initializeMappings,
  cleanSku,
  generateSlug,
  extractImages,
  extractAsset,
  mapCategory,
  transformAttributes,
  validateProduct,
  transformProduct,
  transformProducts,
  generateUpdateActions,
  createUnpublishPayload,
};
