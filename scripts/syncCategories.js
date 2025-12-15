/**
 * Sync Categories - Sincronización de categorías SL → CT
 * 
 * Este script:
 * 1. Obtiene todas las categorías de Sales Layer
 * 2. Las transforma al formato de Commercetools
 * 3. Las crea/actualiza en CT respetando jerarquía (nivel 1 primero, luego nivel 2)
 * 
 * Ejecutar: node scripts/syncCategories.js
 */

import 'dotenv/config';
import { createSalesLayerClient } from '../src/services/salesLayer/client.js';
import { createCommercetoolsClient } from '../src/services/commercetools/client.js';
import {
  initializeCategoryMapping,
  transformCategories,
  sortCategoriesForSync,
} from '../src/transformers/categoryTransformer.js';
import logger, { endSyncReport, startSyncReport } from '../src/utils/logger.js';
import { notifyFatalError, notifySyncReport } from '../src/utils/smtpNotifier.js';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = join(__dirname, '..');

async function main() {
  const tracker = startSyncReport('categories', {});
  console.log('\n🗂️  SYNC CATEGORIES - Sales Layer → Commercetools');
  console.log('═'.repeat(60));
  
  // ========== PASO 1: Inicializar clientes ==========
  console.log('\n📋 Paso 1: Inicializando...');
  
  let slClient, ctClient;
  
  try {
    // Inicializar mapeo de categorías
    await initializeCategoryMapping(
      join(projectRoot, 'mappings', 'categories_complete.csv')
    );
    
    // Crear clientes
    slClient = createSalesLayerClient();
    ctClient = createCommercetoolsClient();
    
    // Test de conexión
    console.log('\n🔌 Verificando conexiones...');
    
    const slTest = await slClient.testConnection();
    console.log(`   Sales Layer: ${slTest.success ? '✅' : '❌'} ${slTest.message}`);
    
    const ctTest = await ctClient.testConnection();
    console.log(`   Commercetools: ${ctTest.success ? '✅' : '❌'} ${ctTest.message}`);
    
    if (!slTest.success || !ctTest.success) {
      throw new Error('Error de conexión. Verifica las credenciales en .env');
    }
  } catch (error) {
    console.error(`\n❌ Error en inicialización: ${error.message}`);
    process.exit(1);
  }
  
  // ========== PASO 2: Obtener categorías de Sales Layer ==========
  console.log('\n📥 Paso 2: Obteniendo categorías de Sales Layer...');
  
  let slCategories;
  
  try {
    slCategories = await slClient.getActiveCategories();
    console.log(`   ✅ Obtenidas ${slCategories.length} categorías activas`);
    
    if (slCategories.length === 0) {
      console.log('\n⚠️ No hay categorías para sincronizar');
      process.exit(0);
    }
    
    // Contar por nivel
    const level1 = slCategories.filter(c => !c.cat_parent_ref || c.cat_parent_ref === '');
    const level2 = slCategories.filter(c => c.cat_parent_ref && c.cat_parent_ref !== '');
    console.log(`   📁 Nivel 1 (raíz): ${level1.length}`);
    console.log(`   📂 Nivel 2 (sub): ${level2.length}`);
  } catch (error) {
    console.error(`\n❌ Error obteniendo categorías de SL: ${error.message}`);
    process.exit(1);
  }
  
  // ========== PASO 3: Transformar categorías ==========
  console.log('\n🔄 Paso 3: Transformando categorías...');
  
  let transformResult;
  
  try {
    transformResult = transformCategories(slCategories);
    
    console.log(`   ✅ Transformadas: ${transformResult.stats.transformed}`);
    console.log(`   📁 Nivel 1: ${transformResult.stats.level1}`);
    console.log(`   📂 Nivel 2: ${transformResult.stats.level2}`);
    console.log(`   ⏭️ Omitidas: ${transformResult.stats.skipped}`);
  } catch (error) {
    console.error(`\n❌ Error en transformación: ${error.message}`);
    process.exit(1);
  }
  
  // ========== PASO 4: Verificar categorías existentes en CT ==========
  console.log('\n🔍 Paso 4: Verificando categorías existentes en CT...');
  
  let existingCategories;
  
  try {
    existingCategories = await ctClient.getAllCategories();
    console.log(`   📁 Categorías existentes en CT: ${existingCategories.length}`);
    
    // Crear mapa de keys existentes
    const existingKeys = new Set(existingCategories.map(c => c.key));
    const toCreate = transformResult.categories.filter(c => !existingKeys.has(c.key));
    const toUpdate = transformResult.categories.filter(c => existingKeys.has(c.key));
    
    console.log(`   ➕ Por crear: ${toCreate.length}`);
    console.log(`   🔄 Por actualizar: ${toUpdate.length}`);
  } catch (error) {
    console.error(`\n❌ Error verificando categorías: ${error.message}`);
    process.exit(1);
  }
  
  // ========== PASO 5: Sincronizar a Commercetools ==========
  console.log('\n📤 Paso 5: Sincronizando a Commercetools...');
  console.log('   (Primero nivel 1, luego nivel 2 para respetar jerarquía)\n');
  
  const results = {
    created: [],
    updated: [],
    unchanged: [],
    errors: []
  };
  
  // Separar por nivel
  const level1Categories = transformResult.categories.filter(c => !c.parent);
  const level2Categories = transformResult.categories.filter(c => c.parent);
  
  // Procesar nivel 1 primero
  console.log('   📁 Procesando categorías nivel 1...');
  for (const ctCategory of level1Categories) {
    await syncCategory(ctClient, ctCategory, results);
  }
  
  // Luego nivel 2
  console.log('\n   📂 Procesando categorías nivel 2...');
  for (const ctCategory of level2Categories) {
    await syncCategory(ctClient, ctCategory, results);
  }
  
  // ========== RESUMEN FINAL ==========
  console.log('\n' + '═'.repeat(60));
  console.log('📊 RESUMEN DE SINCRONIZACIÓN DE CATEGORÍAS');
  console.log('═'.repeat(60));
  console.log(`   ✅ Creadas:      ${results.created.length}`);
  console.log(`   🔄 Actualizadas: ${results.updated.length}`);
  console.log(`   ⏸️ Sin cambios:  ${results.unchanged.length}`);
  console.log(`   ❌ Errores:      ${results.errors.length}`);
  console.log('═'.repeat(60));
  
  if (results.errors.length > 0) {
    console.log('\n❌ ERRORES:');
    for (const err of results.errors) {
      console.log(`   - ${err.key}: ${err.error}`);
    }
  }
  
  if (results.created.length > 0 && results.created.length <= 20) {
    console.log('\n✅ CATEGORÍAS CREADAS:');
    for (const key of results.created) {
      console.log(`   - ${key}`);
    }
  }

  const report = endSyncReport(tracker, {
    total: transformResult.categories.length,
    created: results.created.length,
    updated: results.updated.length,
    unchanged: results.unchanged.length,
    errors: results.errors.length,
    errorDetails: results.errors,
  });

  if (!report.success) {
    try {
      await notifySyncReport(report);
    } catch (error) {
      logger.error('SMTP notification failed', {
        error: error.message,
        stack: error.stack,
      });
    }
  }
  
  console.log('\n✅ Sincronización de categorías completada\n');
}

/**
 * Sincroniza una categoría individual
 */
async function syncCategory(ctClient, ctCategory, results) {
  const key = ctCategory.key;
  
  try {
    process.stdout.write(`   ${key}... `);
    
    const result = await ctClient.upsertCategory(ctCategory);
    
    if (result.created) {
      console.log('✅ Creada');
      results.created.push(key);
    } else if (result.updated) {
      console.log('🔄 Actualizada');
      results.updated.push(key);
    } else {
      console.log('⏸️ Sin cambios');
      results.unchanged.push(key);
    }
  } catch (error) {
    console.log(`❌ Error: ${error.message}`);
    results.errors.push({ key, error: error.message });
  }
}

// Ejecutar
main().catch((error) => {
  logger.error('Error fatal', { error: error.message, stack: error.stack });
  console.error(`\n💥 Error fatal: ${error.message}`);
  console.error(error.stack);
  notifyFatalError('syncCategories.js', error).catch((err) => {
    logger.error('SMTP fatal notification failed', {
      error: err.message,
      stack: err.stack,
    });
  });
  process.exit(1);
});
