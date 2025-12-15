/**
 * Sync Golden Products - Sincronización de productos de prueba
 * 
 * Sincroniza solo los productos etiquetados con "golden_productos" en Sales Layer
 * 
 * Ejecutar: node scripts/syncGoldenProducts.js
 */

import 'dotenv/config';
import { createSalesLayerClient } from '../src/services/salesLayer/client.js';
import { createCommercetoolsClient } from '../src/services/commercetools/client.js';
import { initializeMappings, transformProducts } from '../src/transformers/productTransformer.js';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = join(__dirname, '..');

const GOLDEN_TAG = 'golden_productos';
const PRODUCT_TYPE_KEY = 'coflex-product';

async function main() {
  console.log('\n🌟 SYNC GOLDEN PRODUCTS - Sales Layer → Commercetools');
  console.log('═'.repeat(60));
  console.log(`🏷️  Tag de filtro: "${GOLDEN_TAG}"`);
  console.log('═'.repeat(60));
  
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
    
    console.log('\n🔌 Verificando conexiones...');
    
    const slTest = await slClient.testConnection();
    console.log(`   Sales Layer: ${slTest.success ? '✅' : '❌'} ${slTest.message}`);
    
    const ctTest = await ctClient.testConnection();
    console.log(`   Commercetools: ${ctTest.success ? '✅' : '❌'} ${ctTest.message}`);
    
    if (!slTest.success || !ctTest.success) {
      throw new Error('Error de conexión');
    }
  } catch (error) {
    console.error(`\n❌ Error en inicialización: ${error.message}`);
    process.exit(1);
  }
  
  // ========== PASO 2: Obtener Golden Products de SL ==========
  console.log('\n📥 Paso 2: Obteniendo golden products de Sales Layer...');
  
  let goldenProducts;
  
  try {
    // Obtener todos los productos sincronizables y filtrar por tag
    const allProducts = await slClient.getSyncableProducts();
    
    // Filtrar solo los que tienen el tag golden_productos
    goldenProducts = allProducts.filter(p => 
      p.prod_tags && p.prod_tags.includes(GOLDEN_TAG)
    );
    
    console.log(`   📦 Total productos V+B2B: ${allProducts.length}`);
    console.log(`   🌟 Golden products encontrados: ${goldenProducts.length}`);
    
    if (goldenProducts.length === 0) {
      console.log(`\n⚠️ No se encontraron productos con tag "${GOLDEN_TAG}"`);
      process.exit(0);
    }
    
    // Mostrar lista de golden products
    console.log('\n   Golden products:');
    goldenProducts.forEach((p, i) => {
      console.log(`   ${i + 1}. ${p.prod_ref}: ${p.prod_title?.substring(0, 50)}...`);
    });
  } catch (error) {
    console.error(`\n❌ Error obteniendo productos: ${error.message}`);
    process.exit(1);
  }
  
  // ========== PASO 3: Transformar ==========
  console.log('\n🔄 Paso 3: Transformando productos...');
  
  let transformResult;
  
  try {
    transformResult = transformProducts(goldenProducts, PRODUCT_TYPE_KEY);
    
    console.log(`   ✅ Transformados: ${transformResult.stats.transformed}`);
    console.log(`   ⏭️ Omitidos: ${transformResult.stats.skipped}`);
    
    if (transformResult.skipped.length > 0) {
      console.log('\n   Productos omitidos:');
      transformResult.skipped.forEach(s => {
        console.log(`   - ${s.sku}: ${s.reason}`);
      });
    }
  } catch (error) {
    console.error(`\n❌ Error en transformación: ${error.message}`);
    process.exit(1);
  }
  
  // ========== PASO 4: Sincronizar a CT ==========
  console.log('\n📤 Paso 4: Sincronizando a Commercetools...');
  
  const results = {
    created: [],
    updated: [],
    unchanged: [],
    errors: []
  };
  
  for (const ctProduct of transformResult.products) {
    const sku = ctProduct.masterVariant.sku;
    const key = ctProduct.key;
    
    try {
      process.stdout.write(`   ${key} (SKU: ${sku})... `);
      
      const result = await ctClient.upsertProduct(ctProduct);
      
      if (result.created) {
        console.log('✅ Creado');
        results.created.push(key);
      } else if (result.updated) {
        console.log('🔄 Actualizado');
        results.updated.push(key);
      } else {
        console.log('⏸️ Sin cambios');
        results.unchanged.push(key);
      }
    } catch (error) {
      console.log(`❌ Error: ${error.message}`);
      results.errors.push({ key, sku, error: error.message });
    }
  }
  
  // ========== RESUMEN FINAL ==========
  console.log('\n' + '═'.repeat(60));
  console.log('📊 RESUMEN - GOLDEN PRODUCTS SYNC');
  console.log('═'.repeat(60));
  console.log(`   🌟 Golden products: ${goldenProducts.length}`);
  console.log(`   ✅ Creados:        ${results.created.length}`);
  console.log(`   🔄 Actualizados:   ${results.updated.length}`);
  console.log(`   ⏸️ Sin cambios:    ${results.unchanged.length}`);
  console.log(`   ❌ Errores:        ${results.errors.length}`);
  console.log('═'.repeat(60));
  
  if (results.errors.length > 0) {
    console.log('\n❌ ERRORES:');
    results.errors.forEach(err => {
      console.log(`   - ${err.key}: ${err.error}`);
    });
  }
  
  if (results.created.length > 0) {
    console.log('\n✅ CREADOS:');
    results.created.forEach(key => console.log(`   - ${key}`));
  }
  
  if (results.updated.length > 0) {
    console.log('\n🔄 ACTUALIZADOS:');
    results.updated.forEach(key => console.log(`   - ${key}`));
  }
  
  console.log('\n✅ Sincronización de golden products completada\n');
}

main().catch(error => {
  console.error(`\n💥 Error fatal: ${error.message}`);
  process.exit(1);
});
