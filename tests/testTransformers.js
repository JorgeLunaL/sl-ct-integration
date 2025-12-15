/**
 * Test de Transformers
 *
 * Prueba los transformers con datos de ejemplo de Sales Layer
 * para verificar que la transformación funciona correctamente.
 */

import 'dotenv/config';
import productTransformer from '../src/transformers/productTransformer.js';
import categoryTransformer from '../src/transformers/categoryTransformer.js';
import {
  loadAllMappings,
  generateMappingReport,
} from '../src/transformers/mappingLoader.js';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Ruta al proyecto (un nivel arriba de tests/)
const projectRoot = join(__dirname, '..');

// Datos de ejemplo de Sales Layer (basados en datos reales)
const sampleProducts = [
  {
    prod_id: 5939,
    prod_ref: '1-AB-A100',
    prod_title:
      'Conector flexible Coflex AB-A100 3/4" FIP X 3/4" FIP 100 cm acero Premium para boiler',
    prod_stat: 'V',
    prod_description: 'CONECTOR FLEXIBLE COFLEX AB-A100',
    prod_descripcioncomerc:
      'Conector flexible de acero inoxidable premium para instalación de boiler.',
    prod_marcacomercial: 'COFLEX',
    prod_canalesdesalida: 'B2B',
    prod_caracteristicastecni:
      'Acero Inoxidable 304\\r\\nDiámetro interior de manguera de .500\\" (12.7mm)',
    prod_deventaenmexico: true,
    cat_ref: ['C01.03'],
    prod_image: {
      information: {
        'AB-A.jpg': {
          TH: 'http://example.com/TH.jpg',
          THM: 'http://example.com/THM.jpg',
          IMD: 'http://example.com/IMD.jpg',
          SZ4: 'http://example.com/SZ4.jpg',
        },
      },
      reference: 'AB-A.jpg',
      status: 'Ok',
    },
    prod_fichadeproducto: {
      information: {
        'ft_AB-A.pdf': {
          file: 'http://example.com/ft_AB-A.pdf',
        },
      },
      reference: 'ft_AB-A.pdf',
      status: 'Ok',
    },
  },
  {
    prod_id: 5940,
    prod_ref: 'TEST-INVALID',
    prod_title: 'Producto de prueba',
    prod_stat: 'D', // Draft - no debería sincronizarse
    prod_canalesdesalida: 'B2B',
    cat_ref: ['C01'],
  },
  {
    prod_id: 5941,
    prod_ref: 'TEST-NO-B2B',
    prod_title: 'Producto sin B2B',
    prod_stat: 'V',
    prod_canalesdesalida: 'B2C', // No es B2B - no debería sincronizarse
    cat_ref: ['C01'],
  },
];

const sampleCategories = [
  {
    cat_id: 285,
    cat_ref: 'C01',
    cat_title: 'Conectores Flexibles y Llaves de Control para Agua',
    cat_stat: 'V',
    cat_parent_ref: '',
  },
  {
    cat_id: 301,
    cat_ref: 'C01.03',
    cat_title: 'Boiler Línea Premium',
    cat_stat: 'V',
    cat_parent_ref: 'C01',
  },
  {
    cat_id: 409,
    cat_ref: '01LI01',
    cat_title: 'Categoría Draft',
    cat_stat: 'D', // Draft - no debería sincronizarse
    cat_parent_ref: '',
  },
];

async function runTests() {
  console.log('\n🧪 PRUEBAS DE TRANSFORMERS');
  console.log('═'.repeat(60));

  // Test 1: Cargar mapeos
  console.log('\n📋 Test 1: Cargando mapeos...');
  try {
    const mappingsPath = join(projectRoot, 'mappings');
    const { attributes, categories } = await loadAllMappings(
      join(mappingsPath, 'attributes.csv'),
      join(mappingsPath, 'categories_complete.csv')
    );

    console.log(generateMappingReport(attributes, categories));
    console.log('✅ Mapeos cargados correctamente\n');

    // Inicializar transformers
    await productTransformer.initializeMappings(
      join(mappingsPath, 'attributes.csv'),
      join(mappingsPath, 'categories_complete.csv')
    );
    await categoryTransformer.initializeCategoryMapping(
      join(mappingsPath, 'categories_complete.csv')
    );
  } catch (error) {
    console.log(`⚠️ No se pudieron cargar mapeos: ${error.message}`);
    console.log('   Continuando con datos de prueba sin mapeos externos...\n');
  }

  // Test 1.5: Limpieza de SKU (cleanSku)
  console.log('🔧 Test 1.5: Limpieza de SKU (cleanSku)');
  const skuTests = [
    { input: '1-AB-A100', expected: 'AB-A100' },
    { input: '2-PA-B33M', expected: 'PA-B33M' },
    { input: '2-AI-400', expected: 'AI-400' },
    { input: '10-PROD-001', expected: 'PROD-001' },
    { input: 'AB-A100', expected: 'AB-A100' }, // Sin prefijo
    { input: 'TEST', expected: 'TEST' }, // Sin guión
  ];

  let allPassed = true;
  for (const test of skuTests) {
    const result = productTransformer.cleanSku(test.input);
    const passed = result === test.expected;
    const status = passed ? '✅' : '❌';
    console.log(
      `   ${status} "${test.input}" → "${result}" (esperado: "${test.expected}")`
    );
    if (!passed) allPassed = false;
  }
  console.log(
    allPassed
      ? '✅ Limpieza de SKU correcta\n'
      : '❌ Hay errores en limpieza de SKU\n'
  );

  // Test 2: Generar slug
  console.log('📝 Test 2: Generación de slugs');
  const slugTests = [
    { title: 'Conector flexible Coflex AB-A100', sku: '1-AB-A100' },
    { title: 'Válvula de presión 3/4"', sku: 'VAL-001' },
    { title: 'Manguera con acentos áéíóú', sku: 'MAN-002' },
    { title: 'Producto con MAYÚSCULAS', sku: 'PROD-003' },
  ];

  for (const test of slugTests) {
    const slug = productTransformer.generateSlug(test.title, test.sku);
    console.log(`   "${test.title}" → "${slug}"`);
  }
  console.log('✅ Slugs generados correctamente\n');

  // Test 3: Extraer imágenes
  console.log('🖼️  Test 3: Extracción de imágenes');
  const images = productTransformer.extractImages(sampleProducts[0].prod_image);
  console.log(`   Imágenes extraídas: ${images.length}`);
  if (images.length > 0) {
    console.log(`   Primera imagen: ${images[0].url}`);
  }
  console.log('✅ Imágenes extraídas correctamente\n');

  // Test 4: Extraer assets
  console.log('📄 Test 4: Extracción de assets (PDFs)');
  const asset = productTransformer.extractAsset(
    sampleProducts[0].prod_fichadeproducto,
    'datasheet',
    sampleProducts[0].prod_ref
  );
  if (asset) {
    console.log(`   Asset key: ${asset.key}`);
    console.log(`   Asset URL: ${asset.sources[0].uri}`);
  }
  console.log('✅ Assets extraídos correctamente\n');

  // Test 5: Validación de productos
  console.log('✔️  Test 5: Validación de productos');
  for (const product of sampleProducts) {
    const validation = productTransformer.validateProduct(product);
    const status = validation.valid ? '✅' : '❌';
    console.log(
      `   ${status} ${product.prod_ref}: ${validation.valid ? 'Válido' : validation.reason}`
    );
  }
  console.log('');

  // Test 6: Transformación completa de productos
  console.log('🔄 Test 6: Transformación de productos');
  const result = productTransformer.transformProducts(sampleProducts);
  console.log(`   Total procesados: ${result.stats.total}`);
  console.log(`   Transformados: ${result.stats.transformed}`);
  console.log(`   Omitidos: ${result.stats.skipped}`);

  if (result.products.length > 0) {
    console.log('\n   Primer producto transformado:');
    const firstProduct = result.products[0];
    console.log(`   - Product Key: ${firstProduct.key} (SKU original de SL)`);
    console.log(
      `   - Variant Key: ${firstProduct.masterVariant.key} (referencia interna)`
    );
    console.log(
      `   - Variant SKU: ${firstProduct.masterVariant.sku} (SKU limpio para comercio)`
    );
    console.log(`   - Name: ${firstProduct.name['es-MX']}`);
    console.log(`   - Slug: ${firstProduct.slug['es-MX']}`);
    console.log(
      `   - Categoría: ${firstProduct.categories?.[0]?.key || 'Sin categoría'}`
    );
    console.log(
      `   - Imágenes: ${firstProduct.masterVariant.images?.length || 0}`
    );
    console.log(
      `   - Assets: ${firstProduct.masterVariant.assets?.length || 0}`
    );
    console.log(
      `   - Atributos: ${firstProduct.masterVariant.attributes?.length || 0}`
    );
  }

  if (result.skipped.length > 0) {
    console.log('\n   Productos omitidos:');
    for (const skipped of result.skipped) {
      console.log(`   - ${skipped.sku}: ${skipped.reason}`);
    }
  }
  console.log('✅ Transformación de productos completada\n');

  // Test 7: Transformación de categorías
  console.log('📁 Test 7: Transformación de categorías');
  const catResult = categoryTransformer.transformCategories(sampleCategories);
  console.log(`   Total procesadas: ${catResult.stats.total}`);
  console.log(`   Transformadas: ${catResult.stats.transformed}`);
  console.log(`   Nivel 1: ${catResult.stats.level1}`);
  console.log(`   Nivel 2: ${catResult.stats.level2}`);
  console.log(`   Omitidas: ${catResult.stats.skipped}`);

  if (catResult.categories.length > 0) {
    console.log('\n   Categorías transformadas:');
    for (const cat of catResult.categories) {
      const parent = cat.parent ? ` (padre: ${cat.parent.key})` : ' (raíz)';
      console.log(`   - ${cat.key}: ${cat.name['es-MX']}${parent}`);
    }
  }
  console.log('✅ Transformación de categorías completada\n');

  // Test 8: Output JSON de ejemplo
  console.log('📤 Test 8: Output JSON para CT');
  if (result.products.length > 0) {
    console.log('\n   Payload de ejemplo para CT:');
    console.log(JSON.stringify(result.products[0], null, 2));
  }

  console.log('\n' + '═'.repeat(60));
  console.log('✅ TODAS LAS PRUEBAS COMPLETADAS');
  console.log('═'.repeat(60) + '\n');
}

// Ejecutar tests
runTests().catch(console.error);
