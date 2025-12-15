import 'dotenv/config';
import axios from 'axios';
import { createClient } from '@commercetools/sdk-client';
import { createAuthMiddlewareForClientCredentialsFlow } from '@commercetools/sdk-middleware-auth';
import { createHttpMiddleware } from '@commercetools/sdk-middleware-http';
import fetch from 'node-fetch';

// Colores para la consola
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

const log = {
  success: (msg) => console.log(`${colors.green}✅${colors.reset} ${msg}`),
  error: (msg) => console.log(`${colors.red}❌${colors.reset} ${msg}`),
  info: (msg) => console.log(`${colors.blue}ℹ️${colors.reset} ${msg}`),
  test: (msg) => console.log(`${colors.cyan}🔄${colors.reset} ${msg}`),
};

// Resultados de las pruebas
const results = {
  salesLayer: { ok: false, error: null, productCount: null },
  commercetools: { ok: false, error: null, productTypeCount: null },
};

/**
 * Prueba la conexión a Sales Layer
 */
async function testSalesLayer() {
  console.log('\n' + '='.repeat(60));
  log.test('Probando conexión a Sales Layer...');
  console.log(`   Base URL: ${process.env.SL_BASE_URL || 'NO CONFIGURADA'}`);
  console.log(
    `   Secret Key: ${
      process.env.SL_SECRET_KEY
        ? `${process.env.SL_SECRET_KEY.substring(0, 8)}...`
        : 'NO CONFIGURADA'
    }`
  );

  try {
    if (!process.env.SL_BASE_URL) {
      throw new Error('SL_BASE_URL no está configurada');
    }
    if (!process.env.SL_SECRET_KEY) {
      throw new Error('SL_SECRET_KEY no está configurada');
    }

    const baseURL = process.env.SL_BASE_URL;
    const secretKey = process.env.SL_SECRET_KEY;

    // Sales Layer API 2.0 usa X-Api-Key header y requiere $select
    const response = await axios.get(`${baseURL}/Catalog/Products`, {
      headers: {
        'X-Api-Key': secretKey,
        'Content-Type': 'application/json',
      },
      params: {
        '$top': 1,
        '$select': 'prod_id,prod_ref,prod_title'
      },
      timeout: 15000,
    });

    if (response.status === 200) {
      log.success('Sales Layer: Conexión exitosa');
      
      const totalProducts = response.data['@count'] || response.data.value?.length || 'N/A';
      results.salesLayer.productCount = totalProducts;
      
      console.log(`   📦 Total de productos: ${totalProducts}`);
      
      if (response.data.value && response.data.value.length > 0) {
        const firstProduct = response.data.value[0];
        console.log(`   📋 Primer producto: ${firstProduct.prod_ref} - ${firstProduct.prod_title}`);
      }
      
      results.salesLayer.ok = true;
    } else {
      throw new Error(`Respuesta inesperada: ${response.status}`);
    }

  } catch (error) {
    results.salesLayer.error = error.message;

    if (error.response) {
      const status = error.response.status;
      if (status === 401) {
        log.error('Sales Layer: API Key inválida');
        console.log('   💡 Verifica que SL_SECRET_KEY sea correcta');
      } else if (status === 400) {
        log.error('Sales Layer: Error en la petición');
        console.log(`   Detalle: ${JSON.stringify(error.response.data)}`);
      } else {
        log.error(`Sales Layer: Error ${status}`);
        console.log(`   Detalle: ${JSON.stringify(error.response.data) || error.message}`);
      }
    } else {
      log.error(`Sales Layer: ${error.message}`);
    }
  }
}

/**
 * Prueba la conexión a Commercetools usando el SDK oficial
 */
async function testCommercetools() {
  console.log('\n' + '='.repeat(60));
  log.test('Probando conexión a Commercetools (SDK oficial)...');
  console.log(`   Project: ${process.env.CT_PROJECT_KEY || 'NO CONFIGURADO'}`);
  console.log(`   Client ID: ${
    process.env.CT_CLIENT_ID
      ? `${process.env.CT_CLIENT_ID.substring(0, 8)}...`
      : 'NO CONFIGURADO'
  }`);

  try {
    if (!process.env.CT_PROJECT_KEY) {
      throw new Error('CT_PROJECT_KEY no está configurada');
    }
    if (!process.env.CT_CLIENT_ID) {
      throw new Error('CT_CLIENT_ID no está configurada');
    }
    if (!process.env.CT_CLIENT_SECRET) {
      throw new Error('CT_CLIENT_SECRET no está configurada');
    }

    const projectKey = process.env.CT_PROJECT_KEY;
    const authUrl = process.env.CT_AUTH_URL || 'https://auth.us-central1.gcp.commercetools.com';
    const apiUrl = process.env.CT_API_URL || 'https://api.us-central1.gcp.commercetools.com';
    const scopes = process.env.CT_SCOPES?.split(' ') || [`manage_project:${projectKey}`];

    log.info('Configurando SDK de Commercetools...');

    // Crear el cliente usando el SDK oficial
    const authMiddleware = createAuthMiddlewareForClientCredentialsFlow({
      host: authUrl,
      projectKey,
      credentials: {
        clientId: process.env.CT_CLIENT_ID,
        clientSecret: process.env.CT_CLIENT_SECRET,
      },
      scopes,
      fetch,
    });

    const httpMiddleware = createHttpMiddleware({
      host: apiUrl,
      fetch,
    });

    const client = createClient({
      middlewares: [authMiddleware, httpMiddleware],
    });

    log.info('Obteniendo información del proyecto...');

    // Hacer una petición de prueba para obtener product-types
    const response = await client.execute({
      uri: `/${projectKey}/product-types?limit=10`,
      method: 'GET',
    });

    if (response.statusCode === 200) {
      log.success('Commercetools: Conexión exitosa');
      
      const productTypes = response.body.results || [];
      results.commercetools.productTypeCount = response.body.total || productTypes.length;
      
      console.log(`   📦 Total de Product Types: ${results.commercetools.productTypeCount}`);
      
      if (productTypes.length > 0) {
        console.log(`   📋 Product Types encontrados:`);
        productTypes.slice(0, 5).forEach((pt, i) => {
          console.log(`      ${i + 1}. ${pt.key || pt.name} (${pt.attributes?.length || 0} atributos)`);
        });
      }

      // También probar productos
      try {
        const productsResponse = await client.execute({
          uri: `/${projectKey}/products?limit=1`,
          method: 'GET',
        });
        console.log(`   📦 Total de Productos: ${productsResponse.body.total || 0}`);
      } catch (e) {
        console.log(`   ⚠️  No se pudo obtener conteo de productos`);
      }

      results.commercetools.ok = true;
    } else {
      throw new Error(`Respuesta inesperada: ${response.statusCode}`);
    }

  } catch (error) {
    results.commercetools.error = error.message;

    if (error.statusCode === 401 || error.message?.includes('401')) {
      log.error('Commercetools: Credenciales inválidas');
      console.log('   💡 Verifica CT_CLIENT_ID y CT_CLIENT_SECRET');
    } else if (error.statusCode === 403 || error.message?.includes('403')) {
      log.error('Commercetools: Permisos insuficientes');
      console.log('   💡 El API Client no tiene los scopes necesarios');
    } else if (error.statusCode === 404 || error.message?.includes('404')) {
      log.error('Commercetools: Proyecto no encontrado');
      console.log('   💡 Verifica que CT_PROJECT_KEY sea correcto');
    } else {
      log.error(`Commercetools: ${error.message}`);
      if (error.body) {
        console.log(`   Detalle: ${JSON.stringify(error.body)}`);
      }
    }
  }
}

/**
 * Muestra el resumen final
 */
function showSummary() {
  console.log('\n' + '='.repeat(60));
  console.log(`${colors.cyan}📋 RESUMEN:${colors.reset}\n`);

  const slStatus = results.salesLayer.ok
    ? `${colors.green}OK${colors.reset}`
    : `${colors.red}ERROR${colors.reset}`;
  const ctStatus = results.commercetools.ok
    ? `${colors.green}OK${colors.reset}`
    : `${colors.red}ERROR${colors.reset}`;

  console.log(`   Sales Layer: ${slStatus}`);
  if (results.salesLayer.error) {
    console.log(`      Error: ${results.salesLayer.error}`);
  }

  console.log(`   Commercetools: ${ctStatus}`);
  if (results.commercetools.error) {
    console.log(`      Error: ${results.commercetools.error}`);
  }
  if (results.commercetools.productTypeCount !== null) {
    console.log(`      Product Types: ${results.commercetools.productTypeCount}`);
  }

  const allOk = results.salesLayer.ok && results.commercetools.ok;
  const ready = allOk
    ? `${colors.green}SÍ${colors.reset}`
    : `${colors.red}NO${colors.reset}`;

  console.log(`\n   Listo para sincronización: ${ready}`);

  if (allOk) {
    console.log(`\n${colors.green}✨ ¡Todo listo! Puedes ejecutar la sincronización.${colors.reset}`);
  } else {
    console.log(`\n${colors.yellow}⚠️  Corrige los errores antes de continuar.${colors.reset}`);
  }

  console.log('='.repeat(60) + '\n');
}

/**
 * Función principal
 */
async function main() {
  console.log('\n' + colors.cyan + '🧪 TEST DE CONEXIÓN - Sales Layer → Commercetools' + colors.reset);
  console.log(colors.cyan + '='.repeat(60) + colors.reset);

  await testSalesLayer();
  await testCommercetools();
  showSummary();

  process.exit(results.salesLayer.ok && results.commercetools.ok ? 0 : 1);
}

main().catch((error) => {
  console.error('Error fatal:', error);
  process.exit(1);
});