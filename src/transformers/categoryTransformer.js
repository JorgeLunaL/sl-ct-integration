/**
 * Category Transformer - Sales Layer → Commercetools
 *
 * Transforma categorías del formato de Sales Layer API 2.0
 * al formato requerido por Commercetools.
 *
 * @module transformers/categoryTransformer
 */

import { loadCategoryMapping } from './mappingLoader.js';

// Cache para el mapeo de categorías
let categoryMapping = null;

/**
 * Inicializa el mapeo de categorías desde CSV
 *
 * @param {string} categoriesPath - Ruta al archivo CSV de categorías
 */
export async function initializeCategoryMapping(categoriesPath) {
  categoryMapping = await loadCategoryMapping(categoriesPath);
  console.log(
    `✅ Mapeo de categorías cargado: ${Object.keys(categoryMapping).length} categorías`
  );
}

/**
 * Genera un slug válido para Commercetools
 *
 * @param {string} title - Título de la categoría
 * @returns {string} Slug válido
 */
export function generateCategorySlug(title) {
  if (!title) return 'category';

  const normalized = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  return normalized
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .trim()
    .replace(/^-|-$/g, '')
    .substring(0, 256);
}

/**
 * Transforma una categoría de Sales Layer al formato de Commercetools
 *
 * @param {Object} slCategory - Categoría de Sales Layer
 * @returns {Object|null} Categoría en formato CT o null si no es válida
 */
export function transformCategory(slCategory) {
  // Validar que la categoría esté activa
  if (slCategory.cat_stat !== 'V') {
    console.log(
      `⏭️ Categoría ${slCategory.cat_ref} omitida: estado ${slCategory.cat_stat}`
    );
    return null;
  }

  // Obtener mapeo si existe
  const mapping = categoryMapping ? categoryMapping[slCategory.cat_ref] : null;

  // Usar el key del mapeo o generar uno
  const key =
    mapping?.ct_category_key || generateCategorySlug(slCategory.cat_title);
  const parentKey = mapping?.ct_parent_key || null;

  const ctCategory = {
    key: key,
    name: {
      'es-MX': slCategory.cat_title,
    },
    slug: {
      'es-MX': key, // Usar el key como slug
    },
    orderHint: String(slCategory.cat_id / 10000).substring(0, 10), // Generar orderHint basado en ID
  };

  // Agregar descripción si existe
  if (slCategory.cat_description) {
    ctCategory.description = {
      'es-MX': slCategory.cat_description,
    };
  }

  // Agregar referencia al padre si existe
  if (parentKey) {
    ctCategory.parent = {
      key: parentKey,
    };
  }

  // Agregar custom fields con referencia original de SL
  ctCategory.custom = {
    type: {
      key: 'category-metadata', // Debe existir este custom type en CT
    },
    fields: {
      slCategoryRef: slCategory.cat_ref,
      slCategoryId: String(slCategory.cat_id),
    },
  };

  return ctCategory;
}

/**
 * Transforma una categoría de Sales Layer al formato de Commercetools
 * Versión simplificada sin custom fields
 *
 * @param {Object} slCategory - Categoría de Sales Layer
 * @returns {Object|null} Categoría en formato CT o null si no es válida
 */
export function transformCategorySimple(slCategory) {
  if (slCategory.cat_stat !== 'V') {
    return null;
  }

  const mapping = categoryMapping ? categoryMapping[slCategory.cat_ref] : null;
  const key =
    mapping?.ct_category_key || generateCategorySlug(slCategory.cat_title);
  const parentKey = mapping?.ct_parent_key || null;

  // Buscar parent_ref si viene del API
  const parentRef = slCategory.cat_parent_ref;
  let finalParentKey = parentKey;

  if (!finalParentKey && parentRef && categoryMapping) {
    const parentMapping = categoryMapping[parentRef];
    if (parentMapping) {
      finalParentKey = parentMapping.ct_category_key;
    }
  }

  const ctCategory = {
    key: key,
    name: {
      'es-MX': slCategory.cat_title,
    },
    slug: {
      'es-MX': key,
    },
  };

  if (slCategory.cat_description) {
    ctCategory.description = {
      'es-MX': slCategory.cat_description,
    };
  }

  if (finalParentKey) {
    ctCategory.parent = {
      key: finalParentKey,
    };
  }

  return ctCategory;
}

/**
 * Ordena las categorías para sincronización
 * Las categorías padre deben crearse antes que las hijas
 *
 * @param {Array} slCategories - Array de categorías de Sales Layer
 * @returns {Array} Categorías ordenadas (nivel 1 primero, luego nivel 2)
 */
export function sortCategoriesForSync(slCategories) {
  // Separar por nivel
  const level1 = [];
  const level2 = [];

  for (const cat of slCategories) {
    if (cat.cat_stat !== 'V') continue;

    if (!cat.cat_parent_ref || cat.cat_parent_ref === '') {
      level1.push(cat);
    } else {
      level2.push(cat);
    }
  }

  // Ordenar cada nivel por ID
  level1.sort((a, b) => a.cat_id - b.cat_id);
  level2.sort((a, b) => a.cat_id - b.cat_id);

  return [...level1, ...level2];
}

/**
 * Transforma múltiples categorías de Sales Layer
 * Las ordena automáticamente para respetar dependencias
 *
 * @param {Array} slCategories - Array de categorías de Sales Layer
 * @returns {Object} { categories: Array, skipped: Array, stats: Object }
 */
export function transformCategories(slCategories) {
  const sorted = sortCategoriesForSync(slCategories);
  const categories = [];
  const skipped = [];

  for (const slCat of sorted) {
    const ctCategory = transformCategorySimple(slCat);

    if (ctCategory) {
      categories.push(ctCategory);
    } else {
      skipped.push({
        ref: slCat.cat_ref,
        title: slCat.cat_title,
        reason: `Estado: ${slCat.cat_stat}`,
      });
    }
  }

  return {
    categories,
    skipped,
    stats: {
      total: slCategories.length,
      transformed: categories.length,
      skipped: skipped.length,
      level1: categories.filter((c) => !c.parent).length,
      level2: categories.filter((c) => c.parent).length,
    },
  };
}

/**
 * Genera las acciones de actualización para una categoría existente en CT
 *
 * @param {Object} existingCtCategory - Categoría existente en CT
 * @param {Object} slCategory - Categoría de Sales Layer
 * @returns {Array} Array de acciones para CT Update API
 */
export function generateCategoryUpdateActions(existingCtCategory, slCategory) {
  const actions = [];

  // Comparar nombre
  const newName = slCategory.cat_title;
  const currentName = existingCtCategory.name?.['es-MX'];
  if (newName && newName !== currentName) {
    actions.push({
      action: 'changeName',
      name: { 'es-MX': newName },
    });
  }

  // Comparar descripción
  if (slCategory.cat_description) {
    const currentDesc = existingCtCategory.description?.['es-MX'];
    if (slCategory.cat_description !== currentDesc) {
      actions.push({
        action: 'setDescription',
        description: { 'es-MX': slCategory.cat_description },
      });
    }
  }

  return actions;
}

/**
 * Obtiene la jerarquía de una categoría (ruta desde la raíz)
 *
 * @param {string} catRef - Referencia de la categoría
 * @returns {Array} Array de keys de categorías desde la raíz
 */
export function getCategoryPath(catRef) {
  if (!categoryMapping) return [catRef];

  const path = [];
  let currentRef = catRef;

  while (currentRef) {
    const mapping = categoryMapping[currentRef];
    if (!mapping) break;

    path.unshift(mapping.ct_category_key);

    // Buscar el padre
    const parentKey = mapping.ct_parent_key;
    if (!parentKey) break;

    // Encontrar la ref del padre
    currentRef = Object.entries(categoryMapping).find(
      ([, m]) => m.ct_category_key === parentKey
    )?.[0];
  }

  return path;
}

// Export default
export default {
  initializeCategoryMapping,
  generateCategorySlug,
  transformCategory,
  transformCategorySimple,
  sortCategoriesForSync,
  transformCategories,
  generateCategoryUpdateActions,
  getCategoryPath,
};
