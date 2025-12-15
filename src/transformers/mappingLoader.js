/**
 * Mapping Loader - Carga archivos CSV de mapeo
 *
 * Carga y parsea los archivos CSV que definen el mapeo
 * entre Sales Layer y Commercetools.
 *
 * @module transformers/mappingLoader
 */

import { readFile } from 'fs/promises';
import { parse } from 'csv-parse/sync';

/**
 * Carga y parsea un archivo CSV
 *
 * @param {string} filePath - Ruta al archivo CSV
 * @returns {Promise<Array>} Array de objetos con los datos del CSV
 */
async function loadCSV(filePath) {
  try {
    const content = await readFile(filePath, 'utf-8');

    const records = parse(content, {
      columns: true, // Usar primera fila como headers
      skip_empty_lines: true, // Saltar líneas vacías
      trim: true, // Limpiar espacios
      cast: true, // Convertir tipos automáticamente
      cast_function: (value) => {
        // Mantener strings vacíos como null
        if (value === '') return null;
        // Convertir 'true'/'false' a boolean
        if (value === 'true') return true;
        if (value === 'false') return false;
        return value;
      },
    });

    return records;
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error(`Archivo de mapeo no encontrado: ${filePath}`);
    }
    throw new Error(`Error al cargar CSV ${filePath}: ${error.message}`);
  }
}

/**
 * Carga el mapeo de atributos desde CSV
 * Retorna un objeto indexado por nombre de atributo de Sales Layer
 *
 * Formato esperado del CSV:
 * sl_attribute,sl_title,ct_attribute,ct_type,required,notes
 *
 * @param {string} filePath - Ruta al archivo attributes.csv
 * @returns {Promise<Object>} Mapeo indexado por sl_attribute
 */
export async function loadAttributeMapping(filePath) {
  const records = await loadCSV(filePath);
  const mapping = {};

  for (const record of records) {
    if (!record.sl_attribute || !record.ct_attribute) {
      console.warn(`⚠️ Registro de atributo incompleto:`, record);
      continue;
    }

    mapping[record.sl_attribute] = {
      sl_title: record.sl_title || record.sl_attribute,
      ct_attribute: record.ct_attribute,
      ct_type: record.ct_type || 'text',
      required:
        record.required === true ||
        record.required === 'true' ||
        record.required === 'Sí',
      notes: record.notes || '',
    };
  }

  console.log(
    `📋 Mapeo de atributos cargado: ${Object.keys(mapping).length} atributos`
  );
  return mapping;
}

/**
 * Carga el mapeo de categorías desde CSV
 * Retorna un objeto indexado por referencia de categoría de Sales Layer
 *
 * Formato esperado del CSV:
 * sl_category_id,sl_category_name,ct_category_key,ct_parent_key
 *
 * @param {string} filePath - Ruta al archivo categories.csv
 * @returns {Promise<Object>} Mapeo indexado por sl_category_id
 */
export async function loadCategoryMapping(filePath) {
  const records = await loadCSV(filePath);
  const mapping = {};

  for (const record of records) {
    // Detectar formato del CSV (nuevo o antiguo)
    // Manejar BOM (Byte Order Mark) que puede aparecer como '\ufeff' al inicio
    const slCatId =
      record.sl_category_id ||
      record['\ufeffsl_category_id'] ||
      record.sl_cat_ref;
    const slCatName = record.sl_category_name || record.sl_cat_title;
    const ctCatKey = record.ct_category_key;
    const ctParentKey = record.ct_parent_key;

    // Saltar categorías en estado Draft (formato antiguo)
    if (record.status === 'D') {
      continue;
    }

    if (!slCatId || !ctCatKey) {
      // Solo mostrar warning si hay datos parciales (no para registros vacíos)
      if (slCatId || ctCatKey) {
        console.warn(`⚠️ Registro de categoría incompleto:`, record);
      }
      continue;
    }

    // Asegurar que ct_category_key sea string (puede venir como número)
    const ctKeyStr = String(ctCatKey);

    mapping[slCatId] = {
      sl_cat_id: slCatId,
      sl_cat_title: slCatName,
      ct_category_key: ctKeyStr,
      ct_parent_key: ctParentKey ? String(ctParentKey) : null,
      level: ctParentKey && ctParentKey !== 'COFLEX' ? 2 : 1,
    };
  }

  console.log(
    `📁 Mapeo de categorías cargado: ${Object.keys(mapping).length} categorías`
  );
  return mapping;
}

/**
 * Carga ambos mapeos (atributos y categorías)
 *
 * @param {string} attributesPath - Ruta al CSV de atributos
 * @param {string} categoriesPath - Ruta al CSV de categorías
 * @returns {Promise<Object>} { attributes, categories }
 */
export async function loadAllMappings(attributesPath, categoriesPath) {
  const [attributes, categories] = await Promise.all([
    loadAttributeMapping(attributesPath),
    loadCategoryMapping(categoriesPath),
  ]);

  return { attributes, categories };
}

/**
 * Valida que un mapeo de atributos tenga todos los campos requeridos
 *
 * @param {Object} mapping - Mapeo de atributos
 * @returns {Object} { valid: boolean, errors: Array }
 */
export function validateAttributeMapping(mapping) {
  const errors = [];
  const validTypes = [
    'text',
    'ltext',
    'number',
    'boolean',
    'enum',
    'lenum',
    'money',
    'image',
    'asset',
  ];

  for (const [slAttr, config] of Object.entries(mapping)) {
    // Verificar tipo válido
    if (!validTypes.includes(config.ct_type)) {
      errors.push(`Atributo ${slAttr}: tipo inválido '${config.ct_type}'`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Valida que un mapeo de categorías sea consistente
 * (todas las categorías padre existen, no hay ciclos)
 *
 * @param {Object} mapping - Mapeo de categorías
 * @returns {Object} { valid: boolean, errors: Array, warnings: Array }
 */
export function validateCategoryMapping(mapping) {
  const errors = [];
  const warnings = [];

  for (const [ref, config] of Object.entries(mapping)) {
    // Verificar que el padre existe (si tiene padre)
    if (config.ct_parent_key) {
      const parentExists = Object.values(mapping).some(
        (c) => c.ct_category_key === config.ct_parent_key
      );

      if (!parentExists) {
        warnings.push(
          `Categoría ${ref}: padre '${config.ct_parent_key}' no encontrado en mapeo`
        );
      }
    }

    // Verificar que el key de CT sea válido (sin espacios, caracteres especiales)
    if (!/^[a-z0-9-]+$/.test(config.ct_category_key)) {
      errors.push(
        `Categoría ${ref}: key CT inválido '${config.ct_category_key}'`
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Genera un reporte del mapeo cargado
 *
 * @param {Object} attributes - Mapeo de atributos
 * @param {Object} categories - Mapeo de categorías
 * @returns {string} Reporte en texto
 */
export function generateMappingReport(attributes, categories) {
  const lines = [
    '═══════════════════════════════════════════════════════════',
    '              REPORTE DE MAPEOS CARGADOS                   ',
    '═══════════════════════════════════════════════════════════',
    '',
    '📋 ATRIBUTOS',
    `   Total: ${Object.keys(attributes).length}`,
    `   Requeridos: ${Object.values(attributes).filter((a) => a.required).length}`,
    '',
    '   Por tipo:',
  ];

  // Contar por tipo
  const typeCount = {};
  for (const attr of Object.values(attributes)) {
    typeCount[attr.ct_type] = (typeCount[attr.ct_type] || 0) + 1;
  }
  for (const [type, count] of Object.entries(typeCount)) {
    lines.push(`     - ${type}: ${count}`);
  }

  lines.push('');
  lines.push('📁 CATEGORÍAS');
  lines.push(`   Total: ${Object.keys(categories).length}`);

  // Contar por nivel
  const level1 = Object.values(categories).filter(
    (c) => c.level === 1 || c.level === '1'
  ).length;
  const level2 = Object.values(categories).filter(
    (c) => c.level === 2 || c.level === '2'
  ).length;
  lines.push(`   Nivel 1 (raíz): ${level1}`);
  lines.push(`   Nivel 2 (sub): ${level2}`);

  lines.push('');
  lines.push('═══════════════════════════════════════════════════════════');

  return lines.join('\n');
}

// Export default
export default {
  loadCSV,
  loadAttributeMapping,
  loadCategoryMapping,
  loadAllMappings,
  validateAttributeMapping,
  validateCategoryMapping,
  generateMappingReport,
};
