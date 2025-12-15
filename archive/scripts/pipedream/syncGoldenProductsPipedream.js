/**
 * Sync Golden Products para Pipedream
 * 
 * Este script está adaptado para ejecutarse en un workflow de Pipedream.
 * 
 * CONFIGURACIÓN EN PIPEDREAM:
 * 1. Crear un nuevo Workflow
 * 2. Agregar un Trigger (HTTP, Schedule, etc.)
 * 3. Agregar un step "Run Node.js code"
 * 4. Copiar este código
 * 5. Configurar las variables de entorno en Settings > Environment Variables:
 *    - SL_BASE_URL
 *    - SL_SECRET_KEY
 *    - CT_PROJECT_KEY
 *    - CT_CLIENT_ID
 *    - CT_CLIENT_SECRET
 *    - CT_API_URL
 *    - CT_AUTH_URL
 */

import axios from 'axios';
import fetch from 'node-fetch';

export default defineComponent({
  name: 'Sync Golden Products',
  
  props: {
    // Sales Layer
    sl_base_url: {
      type: 'string',
      label: 'Sales Layer Base URL',
      description: 'URL base de la API de Sales Layer',
    },
    sl_secret_key: {
      type: 'string',
      label: 'Sales Layer Secret Key',
      secret: true,
    },
    // Commercetools
    ct_project_key: {
      type: 'string',
      label: 'Commercetools Project Key',
    },
    ct_client_id: {
      type: 'string',
      label: 'Commercetools Client ID',
    },
    ct_client_secret: {
      type: 'string',
      label: 'Commercetools Client Secret',
      secret: true,
    },
    ct_api_url: {
      type: 'string',
      label: 'Commercetools API URL',
      default: 'https://api.us-central1.gcp.commercetools.com',
    },
    ct_auth_url: {
      type: 'string',
      label: 'Commercetools Auth URL',
      default: 'https://auth.us-central1.gcp.commercetools.com',
    },
    // Opciones
    golden_tag: {
      type: 'string',
      label: 'Golden Products Tag',
      default: 'golden_productos',
    },
    product_type_key: {
      type: 'string',
      label: 'Product Type Key',
      default: 'coflex-product',
    },
    dry_run: {
      type: 'boolean',
      label: 'Dry Run',
      description: 'Si es true, no realiza cambios en Commercetools',
      default: false,
    },
  },

  async run({ steps, $ }) {
    const config = {
      salesLayer: {
        baseUrl: this.sl_base_url,
        secretKey: this.sl_secret_key,
      },
      commercetools: {
        projectKey: this.ct_project_key,
        clientId: this.ct_client_id,
        clientSecret: this.ct_client_secret,
        apiUrl: this.ct_api_url,
        authUrl: this.ct_auth_url,
      },
      goldenTag: this.golden_tag,
      productTypeKey: this.product_type_key,
      dryRun: this.dry_run,
    };

    console.log('🌟 SYNC GOLDEN PRODUCTS - Pipedream');
    console.log('═'.repeat(50));
    console.log(`🏷️  Tag: "${config.goldenTag}"`);
    console.log(`🔧 Dry Run: ${config.dryRun}`);

    // ========== HELPERS ==========
    
    /**
     * Limpia el SKU eliminando el prefijo numérico
     * "1-UTB-4" → "UTB-4"
     */
    function cleanSku(rawSku) {
      if (!rawSku) return '';
      const prefixPattern = /^\d+-/;
      return prefixPattern.test(rawSku) ? rawSku.replace(prefixPattern, '') : rawSku;
    }

    /**
     * Genera slug válido para CT
     */
    function generateSlug(title, sku) {
      if (!title) return sku?.toLowerCase() || 'product';
      const normalized = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      let slug = normalized
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/[\s_]+/g, '-')
        .replace(/-+/g, '-')
        .trim()
        .replace(/^-|-$/g, '');
      const skuSlug = sku ? sku.toLowerCase().replace(/[^a-z0-9-]/g, '-') : '';
      return skuSlug ? `${slug}-${skuSlug}` : slug;
    }

    /**
     * Extrae URLs de imágenes
     */
    function extractImages(prodImage) {
      if (!prodImage?.information) return [];
      const images = [];
      for (const [filename, variants] of Object.entries(prodImage.information)) {
        if (typeof variants !== 'object') continue;
        const url = variants.SZ4 || variants.IMD || variants.THM || variants.TH;
        if (url) {
          images.push({
            url,
            dimensions: { w: 0, h: 0 },
            label: filename.replace(/\.[^/.]+$/, '')
          });
        }
      }
      return images;
    }

    /**
     * Valida si un producto cumple criterios
     */
    function validateProduct(slProduct) {
      if (!slProduct.prod_ref) return { valid: false, reason: 'SKU faltante' };
      if (!slProduct.prod_title) return { valid: false, reason: 'Título faltante' };
      if (slProduct.prod_stat !== 'V') return { valid: false, reason: `Estado: ${slProduct.prod_stat}` };
      const canales = slProduct.prod_canalesdesalida || '';
      if (!canales.includes('B2B')) return { valid: false, reason: 'Sin canal B2B' };
      return { valid: true };
    }

    /**
     * Transforma producto SL → CT
     */
    function transformProduct(slProduct) {
      const validation = validateProduct(slProduct);
      if (!validation.valid) {
        console.log(`⏭️ ${slProduct.prod_ref || 'SIN-SKU'}: ${validation.reason}`);
        return null;
      }

      const rawSku = slProduct.prod_ref;
      const sku = cleanSku(rawSku);
      const title = slProduct.prod_title;
      const slug = generateSlug(title, sku);
      const images = extractImages(slProduct.prod_image);

      const ctProduct = {
        key: rawSku,
        productType: { key: config.productTypeKey },
        name: { 'es-MX': title },
        slug: { 'es-MX': slug },
        masterVariant: {
          sku: sku,    // SKU limpio (sin prefijo)
          key: sku,    // Key limpio (sin prefijo)
          images: images.length > 0 ? images : undefined,
          attributes: []
        },
        publish: true
      };

      if (slProduct.prod_descripcioncomerc || slProduct.prod_description) {
        ctProduct.description = {
          'es-MX': slProduct.prod_descripcioncomerc || slProduct.prod_description
        };
      }

      return ctProduct;
    }

    // ========== SALES LAYER CLIENT ==========
    
    /**
     * Obtiene productos de Sales Layer API 2.0
     * Usa paginación automática y filtros OData
     */
    async function fetchSalesLayerProducts() {
      console.log('\n📥 Obteniendo productos de Sales Layer...');
      
      const PAGE_SIZE = 100;
      const allProducts = [];
      let currentSkip = 0;
      let hasMore = true;
      let pageNum = 1;
      
      // Campos a obtener
      const selectFields = [
        'prod_id', 'prod_ref', 'prod_title', 'prod_stat', 'prod_modify',
        'prod_description', 'prod_descripcioncomerc', 'prod_caracteristicastecni',
        'prod_canalesdesalida', 'prod_tags', 'prod_image', 'cat_ref'
      ].join(',');
      
      // Filtro OData: solo productos Visibles con canal B2B
      const filter = "prod_stat eq 'V' and prod_canalesdesalida eq 'B2B'";
      
      while (hasMore) {
        console.log(`   📥 Página ${pageNum} (skip: ${currentSkip})...`);
        
        const response = await axios.get(`${config.salesLayer.baseUrl}/Catalog/Products`, {
          headers: {
            'X-Api-Key': config.salesLayer.secretKey,
            'Content-Type': 'application/json'
          },
          params: {
            $top: PAGE_SIZE,
            $skip: currentSkip,
            $select: selectFields,
            $filter: filter
          },
          timeout: 30000,
        });

        const data = response.data;
        const products = data.value || [];
        
        allProducts.push(...products);
        
        // Verificar si hay más páginas
        hasMore = data['@nextLink'] !== undefined && products.length === PAGE_SIZE;
        currentSkip += PAGE_SIZE;
        pageNum++;
      }
      
      console.log(`   Total productos V+B2B: ${allProducts.length}`);
      
      // Filtrar por golden tag
      const golden = allProducts.filter(p => 
        p.prod_tags && p.prod_tags.includes(config.goldenTag)
      );
      
      console.log(`   🌟 Golden products: ${golden.length}`);
      
      return golden;
    }

    // ========== COMMERCETOOLS CLIENT ==========
    
    let ctAccessToken = null;

    async function getCtToken() {
      if (ctAccessToken) return ctAccessToken;
      
      const authUrl = config.commercetools.authUrl.replace(/\/$/, '');
      console.log(`   🔐 Obteniendo token de: ${authUrl}/oauth/token`);
      
      try {
        const response = await axios.post(
          `${authUrl}/oauth/token`,
          `grant_type=client_credentials&scope=manage_project:${config.commercetools.projectKey}`,
          {
            auth: {
              username: config.commercetools.clientId,
              password: config.commercetools.clientSecret,
            },
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          }
        );
        
        ctAccessToken = response.data.access_token;
        console.log(`   ✅ Token obtenido (${ctAccessToken.substring(0, 20)}...)`);
        return ctAccessToken;
      } catch (error) {
        console.error(`   ❌ Error obteniendo token: ${error.message}`);
        if (error.response) {
          console.error(`   Status: ${error.response.status}, Data: ${JSON.stringify(error.response.data)}`);
        }
        throw error;
      }
    }

    async function ctRequest(method, endpoint, data = null, params = null) {
      const token = await getCtToken();
      
      // Asegurar que apiUrl no tenga trailing slash
      const apiUrl = config.commercetools.apiUrl.replace(/\/$/, '');
      let url = `${apiUrl}/${config.commercetools.projectKey}${endpoint}`;
      
      // Agregar query params a la URL si existen
      if (params) {
        const queryString = new URLSearchParams(params).toString();
        url += `?${queryString}`;
      }
      
      console.log(`   🔗 CT Request: ${method} ${url}`);
      
      try {
        const options = {
          method,
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        };
        
        if (data) {
          options.body = JSON.stringify(data);
        }
        
        const response = await fetch(url, options);
        const responseData = await response.text();
        
        console.log(`   📊 Response status: ${response.status}`);
        
        // Intentar parsear como JSON
        let parsedData;
        try {
          parsedData = JSON.parse(responseData);
        } catch {
          parsedData = responseData;
        }
        
        return {
          status: response.status,
          data: parsedData,
          headers: response.headers,
        };
      } catch (error) {
        console.error(`   ❌ Request error: ${error.message}`);
        throw error;
      }
    }

    async function upsertProduct(ctProduct) {
      // Buscar producto existente por key usando el endpoint directo (como en el cliente original)
      const keyEndpoint = `/products/key=${ctProduct.key}`;
      const searchResult = await ctRequest('GET', keyEndpoint);
      
      if (searchResult.status === 200) {
        // Producto existe - Actualizar
        const current = searchResult.data;
        const actions = [];
        
        // Comparar nombre
        if (JSON.stringify(ctProduct.name) !== JSON.stringify(current.masterData.current.name)) {
          actions.push({ action: 'changeName', name: ctProduct.name });
        }
        
        // Comparar slug
        if (JSON.stringify(ctProduct.slug) !== JSON.stringify(current.masterData.current.slug)) {
          actions.push({ action: 'changeSlug', slug: ctProduct.slug });
        }
        
        if (actions.length === 0) {
          return { unchanged: true };
        }
        
        if (config.dryRun) {
          console.log(`   [DRY RUN] Actualizaría con ${actions.length} acciones`);
          return { updated: true, dryRun: true };
        }
        
        const updateResult = await ctRequest('POST', `/products/${current.id}`, {
          version: current.version,
          actions,
        });
        
        if (updateResult.status >= 400) {
          throw new Error(`CT Update Error: ${updateResult.status} - ${JSON.stringify(updateResult.data)}`);
        }
        
        return { updated: true };
      } else if (searchResult.status === 404) {
        // Producto no existe - Crear
        if (config.dryRun) {
          console.log(`   [DRY RUN] Crearía producto`);
          return { created: true, dryRun: true };
        }
        
        const createResult = await ctRequest('POST', '/products', ctProduct);
        
        if (createResult.status >= 400) {
          throw new Error(`CT Create Error: ${createResult.status} - ${JSON.stringify(createResult.data)}`);
        }
        
        return { created: true };
      } else {
        throw new Error(`CT Error: ${searchResult.status} - ${JSON.stringify(searchResult.data)}`);
      }
    }

    // ========== EJECUCIÓN PRINCIPAL ==========
    
    const results = {
      created: [],
      updated: [],
      unchanged: [],
      errors: [],
    };

    try {
      // 0. Test de conexión a Commercetools
      console.log('\n🔌 Verificando conexión a Commercetools...');
      const testResult = await ctRequest('GET', `/product-types`, null, { limit: 1 });
      if (testResult.status === 200) {
        console.log(`   ✅ Conexión exitosa a Commercetools`);
      } else {
        throw new Error(`Test de conexión falló: ${testResult.status} - ${JSON.stringify(testResult.data)}`);
      }
      
      // 1. Obtener golden products
      const goldenProducts = await fetchSalesLayerProducts();
      
      if (goldenProducts.length === 0) {
        return {
          success: true,
          message: `No se encontraron productos con tag "${config.goldenTag}"`,
          results,
        };
      }

      // 2. Transformar y sincronizar
      console.log('\n📤 Sincronizando a Commercetools...');
      
      for (const slProduct of goldenProducts) {
        const ctProduct = transformProduct(slProduct);
        if (!ctProduct) {
          results.errors.push({ 
            key: slProduct.prod_ref, 
            error: 'No pasó validación' 
          });
          continue;
        }

        const key = ctProduct.key;
        const sku = ctProduct.masterVariant.sku;
        const variantKey = ctProduct.masterVariant.key;
        
        try {
          console.log(`   ${key} → SKU: ${sku}, Variant Key: ${variantKey}`);
          
          const result = await upsertProduct(ctProduct);
          
          if (result.created) {
            console.log(`      ✅ Creado`);
            results.created.push(key);
          } else if (result.updated) {
            console.log(`      🔄 Actualizado`);
            results.updated.push(key);
          } else {
            console.log(`      ⏸️ Sin cambios`);
            results.unchanged.push(key);
          }
        } catch (error) {
          console.log(`      ❌ Error: ${error.message}`);
          results.errors.push({ key, sku, error: error.message });
        }
      }

      // 3. Resumen
      console.log('\n' + '═'.repeat(50));
      console.log('📊 RESUMEN');
      console.log('═'.repeat(50));
      console.log(`   🌟 Golden products: ${goldenProducts.length}`);
      console.log(`   ✅ Creados:        ${results.created.length}`);
      console.log(`   🔄 Actualizados:   ${results.updated.length}`);
      console.log(`   ⏸️ Sin cambios:    ${results.unchanged.length}`);
      console.log(`   ❌ Errores:        ${results.errors.length}`);

      return {
        success: true,
        dryRun: config.dryRun,
        stats: {
          total: goldenProducts.length,
          created: results.created.length,
          updated: results.updated.length,
          unchanged: results.unchanged.length,
          errors: results.errors.length,
        },
        results,
      };

    } catch (error) {
      console.error(`\n💥 Error: ${error.message}`);
      return {
        success: false,
        error: error.message,
        results,
      };
    }
  },
});
