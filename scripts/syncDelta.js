/**
 * Delta Sync - Sincronización incremental con logging
 * 
 * Sincroniza solo los productos modificados desde la última ejecución.
 * Incluye logging estructurado y reportes.
 * 
 * Ejecutar: node scripts/syncDelta.js
 * 
 * Opciones:
 *   --since "2025-01-15T14:00:00"  : Forzar fecha de inicio
 *   --dry-run                      : Solo mostrar qué se sincronizaría
 *   --reset                        : Reiniciar timestamp (sincronizar todo)
 *   --verbose                      : Mostrar más detalles
 */

import 'dotenv/config';
import { createSalesLayerClient } from '../src/services/salesLayer/client.js';
import { createCommercetoolsClient } from '../src/services/commercetools/client.js';
import { initializeMappings, transformProducts } from '../src/transformers/productTransformer.js';
import logger, { 
  startSyncReport, 
  endSyncReport, 
  logConnection, 
  logProductError, 
  logProductSuccess,
  logProgress,
  createContextLogger 
} from '../src/utils/logger.js';
import { notifyFatalError, notifySyncReport } from '../src/utils/smtpNotifier.js';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { readFileSync, writeFileSync, existsSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = join(__dirname, '..');

// Archivo para guardar el timestamp de última sincronización
const SYNC_STATE_FILE = join(projectRoot, '.last-sync-state.json');
const PRODUCT_TYPE_KEY = 'coflex-product';

// Loggers con contexto
const slLog = createContextLogger('SalesLayer');
const ctLog = createContextLogger('Commercetools');
const syncLog = createContextLogger('DeltaSync');

/**
 * Obtiene timestamp en formato local para Sales Layer
 */
function getLocalTimestamp() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const localDate = new Date(now.getTime() - offset * 60 * 1000);
  return localDate.toISOString().slice(0, 19);
}

function withHeartbeat(label, fn) {
  const startedAt = Date.now();
  const intervalMs = Number(process.env.SL_FETCH_HEARTBEAT_MS || 15000);

  const timer = setInterval(() => {
    const elapsedSec = Math.round((Date.now() - startedAt) / 1000);
    console.log(`   ⏳ ${label}... ${elapsedSec}s`);
  }, intervalMs);

  const stop = () => clearInterval(timer);

  return Promise.resolve()
    .then(fn)
    .finally(stop);
}

/**
 * Lee el estado de la última sincronización
 */
function readSyncState() {
  if (existsSync(SYNC_STATE_FILE)) {
    try {
      const data = readFileSync(SYNC_STATE_FILE, 'utf-8');
      return JSON.parse(data);
    } catch (error) {
      syncLog.warn('Error leyendo estado de sync', { error: error.message });
    }
  }
  return null;
}

/**
 * Guarda el estado de sincronización
 */
function saveSyncState(state) {
  writeFileSync(SYNC_STATE_FILE, JSON.stringify(state, null, 2));
  syncLog.debug('Estado guardado', { file: SYNC_STATE_FILE });
}

/**
 * Parsea argumentos de línea de comandos
 */
function parseArgs() {
  const args = process.argv.slice(2);
  const options = {
    since: null,
    dryRun: false,
    reset: false,
    verbose: false
  };
  
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--since' && args[i + 1]) {
      options.since = args[i + 1];
      i++;
    } else if (args[i] === '--dry-run') {
      options.dryRun = true;
    } else if (args[i] === '--reset') {
      options.reset = true;
    } else if (args[i] === '--verbose') {
      options.verbose = true;
    }
  }
  
  return options;
}

async function main() {
  const options = parseArgs();
  const tracker = startSyncReport('delta', options);
  
  console.log('\n🔄 DELTA SYNC - Sales Layer → Commercetools');
  console.log('═'.repeat(60));
  
  if (options.dryRun) {
    console.log('🧪 MODO DRY-RUN: No se realizarán cambios');
    syncLog.info('Iniciando en modo dry-run');
  }
  
  // ========== PASO 1: Inicializar ==========
  console.log('\n📋 Paso 1: Inicializando...');
  
  let slClient, ctClient;
  
  try {
    await initializeMappings(
      join(projectRoot, 'mappings', 'attributes.csv'),
      join(projectRoot, 'mappings', 'categories_complete.csv')
    );
    
    slClient = createSalesLayerClient();
    ctClient = createCommercetoolsClient();
    
    const slTest = await slClient.testConnection();
    const ctTest = await ctClient.testConnection();
    
    console.log(`   Sales Layer: ${slTest.success ? '✅' : '❌'}`);
    console.log(`   Commercetools: ${ctTest.success ? '✅' : '❌'}`);
    
    logConnection('SalesLayer', slTest.success, { productCount: slTest.productCount });
    logConnection('Commercetools', ctTest.success, { productCount: ctTest.productCount });
    
    if (!slTest.success || !ctTest.success) {
      throw new Error('Error de conexión');
    }
  } catch (error) {
    syncLog.error('Error en inicialización', { error: error.message });
    console.error(`\n❌ Error en inicialización: ${error.message}`);
    
    endSyncReport(tracker, { errors: 1, errorDetails: [{ phase: 'init', error: error.message }] });
    process.exit(1);
  }
  
  // ========== PASO 2: Determinar fecha de inicio ==========
  console.log('\n📅 Paso 2: Determinando período de sincronización...');
  
  let syncSince;
  const syncStartTime = getLocalTimestamp();
  
  if (options.reset) {
    console.log('   🔄 Reset solicitado - sincronizando todos los productos');
    syncLog.info('Reset solicitado');
    syncSince = null;
  } else if (options.since) {
    syncSince = options.since;
    console.log(`   📆 Fecha forzada: ${syncSince}`);
    syncLog.info('Fecha forzada', { since: syncSince });
  } else {
    const lastState = readSyncState();
    if (lastState && lastState.lastSyncTime) {
      syncSince = lastState.lastSyncTime;
      console.log(`   📆 Última sincronización: ${syncSince}`);
      console.log(`   📊 Productos sincronizados en última ejecución: ${lastState.productsSynced || 'N/A'}`);
      syncLog.info('Usando última sincronización', { since: syncSince, lastStats: lastState });
    } else {
      console.log('   ⚠️ Primera ejecución - sincronizando todos los productos');
      syncLog.info('Primera ejecución');
      syncSince = null;
    }
  }
  
  // ========== PASO 3: Obtener productos modificados ==========
  console.log('\n📥 Paso 3: Obteniendo productos modificados...');
  
  let modifiedProducts;
  
  try {
    const deltaTopRaw = process.env.SL_DELTA_TOP;
    const deltaTop = deltaTopRaw ? Number(deltaTopRaw) : null;
    const slFetchOptions = deltaTop ? { top: deltaTop } : {};

    if (syncSince) {
      modifiedProducts = await withHeartbeat(
        'Leyendo productos modificados en Sales Layer',
        () => slClient.getModifiedProducts(syncSince, slFetchOptions)
      );
      console.log(`   🔍 Productos modificados desde ${syncSince}: ${modifiedProducts.length}`);
    } else {
      modifiedProducts = await withHeartbeat(
        'Leyendo productos sincronizables en Sales Layer',
        () => slClient.getSyncableProducts(slFetchOptions)
      );
      console.log(`   📦 Total productos (V+B2B): ${modifiedProducts.length}`);
    }
    
    slLog.info('Productos obtenidos', { 
      total: modifiedProducts.length, 
      since: syncSince 
    });
    
    if (modifiedProducts.length === 0) {
      console.log('\n✅ No hay productos modificados para sincronizar');
      syncLog.info('Sin productos modificados');
      
      if (!options.dryRun) {
        saveSyncState({
          lastSyncTime: syncStartTime,
          productsSynced: 0,
          status: 'no_changes'
        });
      }
      
      endSyncReport(tracker, { total: 0 });
      process.exit(0);
    }
    
    // Mostrar productos modificados
    if (options.verbose || modifiedProducts.length <= 10) {
      console.log('\n   Productos a sincronizar:');
      modifiedProducts.slice(0, 10).forEach((p, i) => {
        console.log(`   ${i + 1}. ${p.prod_ref}: ${p.prod_title?.substring(0, 45)}...`);
      });
      if (modifiedProducts.length > 10) {
        console.log(`   ... y ${modifiedProducts.length - 10} más`);
      }
    }
  } catch (error) {
    slLog.error('Error obteniendo productos', { error: error.message });
    console.error(`\n❌ Error obteniendo productos: ${error.message}`);
    
    endSyncReport(tracker, { errors: 1, errorDetails: [{ phase: 'fetch', error: error.message }] });
    process.exit(1);
  }
  
  // ========== PASO 4: Transformar ==========
  console.log('\n🔄 Paso 4: Transformando productos...');
  
  let transformResult;
  
  try {
    transformResult = transformProducts(modifiedProducts, PRODUCT_TYPE_KEY);
    
    console.log(`   ✅ Transformados: ${transformResult.stats.transformed}`);
    console.log(`   ⏭️ Omitidos: ${transformResult.stats.skipped}`);
    
    syncLog.info('Transformación completada', transformResult.stats);
  } catch (error) {
    syncLog.error('Error en transformación', { error: error.message });
    console.error(`\n❌ Error en transformación: ${error.message}`);
    
    endSyncReport(tracker, { errors: 1, errorDetails: [{ phase: 'transform', error: error.message }] });
    process.exit(1);
  }
  
  // ========== PASO 5: Sincronizar (si no es dry-run) ==========
  if (options.dryRun) {
    console.log('\n🧪 DRY-RUN: Los siguientes productos se sincronizarían:');
    transformResult.products.forEach(p => {
      console.log(`   - ${p.key} (SKU: ${p.masterVariant.sku})`);
    });
    console.log('\n✅ Dry-run completado. No se realizaron cambios.');
    
    endSyncReport(tracker, { 
      total: transformResult.products.length,
      dryRun: true 
    });
    process.exit(0);
  }
  
  console.log('\n📤 Paso 5: Sincronizando a Commercetools...');
  
  const results = {
    created: [],
    updated: [],
    unchanged: [],
    errors: []
  };
  
  const total = transformResult.products.length;
  let processed = 0;
  
  for (const ctProduct of transformResult.products) {
    const sku = ctProduct.masterVariant.sku;
    const key = ctProduct.key;
    
    try {
      process.stdout.write(`   ${key} (SKU: ${sku})... `);
      
      const result = await ctClient.upsertProduct(ctProduct);
      
      if (result.created) {
        console.log('✅ Creado');
        results.created.push(key);
        logProductSuccess(sku, 'create');
      } else if (result.updated) {
        console.log('🔄 Actualizado');
        results.updated.push(key);
        logProductSuccess(sku, 'update');
      } else {
        console.log('⏸️ Sin cambios');
        results.unchanged.push(key);
        logProductSuccess(sku, 'unchanged');
      }
    } catch (error) {
      console.log(`❌ Error: ${error.message}`);
      results.errors.push({ key, sku, error: error.message });
      logProductError(sku, 'upsert', error);
    }
    
    processed++;
    
    // Log de progreso cada 50 productos
    if (processed % 50 === 0 || processed === total) {
      logProgress(processed, total, {
        created: results.created.length,
        updated: results.updated.length,
        errors: results.errors.length
      });
    }
  }
  
  // ========== GUARDAR ESTADO ==========
  const totalSynced = results.created.length + results.updated.length + results.unchanged.length;
  
  const syncState = {
    lastSyncTime: syncStartTime,
    productsSynced: totalSynced,
    created: results.created.length,
    updated: results.updated.length,
    errors: results.errors.length,
    status: results.errors.length > 0 ? 'completed_with_errors' : 'success'
  };
  
  saveSyncState(syncState);
  
  // ========== RESUMEN FINAL ==========
  console.log('\n' + '═'.repeat(60));
  console.log('📊 RESUMEN - DELTA SYNC');
  console.log('═'.repeat(60));
  console.log(`   📅 Período: ${syncSince || 'Todos'} → ${syncStartTime}`);
  console.log(`   📦 Modificados: ${modifiedProducts.length}`);
  console.log(`   ✅ Creados:     ${results.created.length}`);
  console.log(`   🔄 Actualizados: ${results.updated.length}`);
  console.log(`   ⏸️ Sin cambios:  ${results.unchanged.length}`);
  console.log(`   ❌ Errores:      ${results.errors.length}`);
  console.log('═'.repeat(60));
  
  if (results.errors.length > 0) {
    console.log('\n❌ ERRORES:');
    results.errors.forEach(err => {
      console.log(`   - ${err.key}: ${err.error}`);
    });
  }
  
  // Generar reporte final
  const report = endSyncReport(tracker, {
    total: modifiedProducts.length,
    created: results.created.length,
    updated: results.updated.length,
    unchanged: results.unchanged.length,
    skipped: transformResult.stats.skipped,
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
  
  console.log(`\n💾 Estado guardado en: ${SYNC_STATE_FILE}`);
  console.log(`📋 Reporte ID: ${report.syncId}`);
  console.log('✅ Delta sync completado\n');
}

main().catch((error) => {
  logger.error('Error fatal', { error: error.message, stack: error.stack });
  console.error(`\n💥 Error fatal: ${error.message}`);
  notifyFatalError('syncDelta.js', error).catch((err) => {
    logger.error('SMTP fatal notification failed', {
      error: err.message,
      stack: err.stack,
    });
  });
  process.exit(1);
});
