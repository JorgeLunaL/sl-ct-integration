/**
 * Sales Layer API 2.0 Client
 *
 * Cliente para interactuar con la API REST de Sales Layer.
 * Soporta paginación automática, rate limiting y filtros OData.
 *
 * @module services/salesLayer/client
 */

import '../../config/index.js';
import axios from 'axios';

/**
 * Clase cliente para Sales Layer API 2.0
 */
export class SalesLayerClient {
  /**
   * @param {Object} config - Configuración del cliente
   * @param {string} config.baseUrl - URL base de la API (https://api2.saleslayer.com/rest)
   * @param {string} config.secretKey - Secret Key de la API
   * @param {number} [config.pageSize=100] - Tamaño de página por defecto
   * @param {number} [config.rateLimitDelay=200] - Delay entre requests en ms
   */
  constructor(config) {
    this.baseUrl = config.baseUrl || process.env.SL_BASE_URL;
    this.secretKey = config.secretKey || process.env.SL_SECRET_KEY;
    this.pageSize = config.pageSize || 100;
    this.rateLimitDelay = config.rateLimitDelay || 200; // 50 req/10s = 200ms entre requests

    if (!this.baseUrl || !this.secretKey) {
      throw new Error('Sales Layer: baseUrl y secretKey son requeridos');
    }

    // Crear instancia de axios con configuración base
    this.client = axios.create({
      baseURL: this.baseUrl,
      headers: {
        'X-Api-Key': this.secretKey,
        'Content-Type': 'application/json',
      },
      timeout: 30000,
    });

    // Contador para rate limiting
    this.lastRequestTime = 0;
  }

  /**
   * Aplica rate limiting entre requests
   */
  async applyRateLimit() {
    const now = Date.now();
    const elapsed = now - this.lastRequestTime;

    if (elapsed < this.rateLimitDelay) {
      await new Promise((resolve) =>
        setTimeout(resolve, this.rateLimitDelay - elapsed)
      );
    }

    this.lastRequestTime = Date.now();
  }

  /**
   * Realiza una request GET a la API
   *
   * @param {string} endpoint - Endpoint (ej: /Catalog/Products)
   * @param {Object} params - Parámetros OData ($top, $skip, $filter, $select)
   * @returns {Promise<Object>} Respuesta de la API
   */
  async get(endpoint, params = {}) {
    await this.applyRateLimit();

    const normalizedEndpoint =
      typeof endpoint === 'string' && endpoint.startsWith('/')
        ? endpoint.slice(1)
        : endpoint;

    try {
      const cleanedParams = (() => {
        if (!params || typeof params !== 'object') return params;
        const out = {};
        for (const [key, value] of Object.entries(params)) {
          if (value === null || value === undefined) continue;
          out[key] = value;
        }
        return out;
      })();

      const httpTimeoutMs = Number(process.env.SL_HTTP_TIMEOUT_MS || 30000);
      const controller = new AbortController();
      const timeout = setTimeout(() => {
        try {
          controller.abort();
        } catch {
          // ignore
        }
      }, httpTimeoutMs);

      let response;
      try {
        response = await this.client.get(normalizedEndpoint, {
          params: cleanedParams,
          signal: controller.signal,
          timeout: httpTimeoutMs,
        });
      } finally {
        clearTimeout(timeout);
      }
      return response.data;
    } catch (error) {
      // axios puede lanzar por abort como CanceledError/AbortError dependiendo de la versión
      const aborted =
        error?.name === 'CanceledError' ||
        error?.name === 'AbortError' ||
        error?.code === 'ERR_CANCELED';
      if (aborted) {
        throw new Error(
          `Sales Layer: request timeout/aborted (${process.env.SL_HTTP_TIMEOUT_MS || 30000}ms) - ${normalizedEndpoint}`
        );
      }

      if (error.response) {
        const status = error.response.status;
        const data = error.response.data;

        const baseURL = error.config?.baseURL || this.baseUrl;
        const url = error.config?.url || normalizedEndpoint;
        const requestUrl = baseURL ? `${baseURL.replace(/\/+$/, '')}/${String(url).replace(/^\/+/, '')}` : String(url);
        const requestParams = error.config?.params;

        if (status === 401) {
          throw new Error('Sales Layer: API Key inválida');
        }
        if (status === 429) {
          throw new Error(
            'Sales Layer: Rate limit excedido. Espera antes de reintentar.'
          );
        }
        if (data?.validationFailures) {
          throw new Error(
            `Sales Layer: Error de validación - ${JSON.stringify(data.validationFailures)}`
          );
        }

        throw new Error(
          `Sales Layer: Error ${status} - ${JSON.stringify(data)} (url: ${requestUrl}, params: ${JSON.stringify(requestParams)})`
        );
      }
      throw error;
    }
  }

  /**
   * Obtiene el conteo total de registros
   *
   * @param {string} entity - Entidad (Products, Categories, Variants)
   * @param {string} [filter] - Filtro OData opcional
   * @returns {Promise<number>} Cantidad de registros
   */
  async getCount(entity, filter = null) {
    const params = {
      $top: 1,
      $select: entity === 'Products' ? 'prod_id' : 'cat_id',
    };

    if (filter) {
      params.$filter = filter;
    }

    const response = await this.get(`/Catalog/${entity}`, params);
    return response['@count'] || 0;
  }

  async getProductPropertyNames() {
    if (this._productPropertyNames) return this._productPropertyNames;

    const names = new Set();
    const metadataTimeoutMs = Number(process.env.SL_METADATA_TIMEOUT_MS || 15000);

    const disableMetadata = String(process.env.SL_DISABLE_METADATA || 'false').toLowerCase() === 'true';
    if (disableMetadata) {
      try {
        const safeSelect = ['prod_id', 'prod_ref', 'prod_title', 'prod_stat', 'prod_modify'].join(',');
        const response = await this.get('/Catalog/Products', {
          $top: 1,
          $skip: 0,
          $select: safeSelect,
        });
        const sample = Array.isArray(response?.value) ? response.value[0] : null;
        if (sample && typeof sample === 'object') {
          for (const k of Object.keys(sample)) {
            names.add(k);
          }
        }
      } catch {
        // ignore
      }

      this._productPropertyNames = names;
      return names;
    }

    let metadata;
    try {
      metadata = await Promise.race([
        this.get('/Catalog/$metadata'),
        new Promise((_, reject) =>
          setTimeout(
            () => reject(new Error(`Sales Layer: /Catalog/$metadata timeout (${metadataTimeoutMs}ms)`)),
            metadataTimeoutMs
          )
        ),
      ]);
    } catch (error) {
      // Si el metadata es lento/no disponible en este entorno, usar fallback.
      try {
        const safeSelect = ['prod_id', 'prod_ref', 'prod_title', 'prod_stat', 'prod_modify'].join(',');
        const response = await this.get('/Catalog/Products', {
          $top: 1,
          $skip: 0,
          $select: safeSelect,
        });
        const sample = Array.isArray(response?.value) ? response.value[0] : null;
        if (sample && typeof sample === 'object') {
          for (const k of Object.keys(sample)) {
            names.add(k);
          }
        }
      } catch {
        // ignore
      }

      this._productPropertyNames = names;
      return names;
    }

    const metadataText = (() => {
      if (typeof metadata === 'string') return metadata;
      // axios puede devolver Buffer/Uint8Array dependiendo del responseType
      if (metadata && typeof metadata === 'object') {
        if (Buffer.isBuffer(metadata)) return metadata.toString('utf-8');
        if (metadata instanceof Uint8Array) {
          try {
            return new TextDecoder('utf-8').decode(metadata);
          } catch {
            return '';
          }
        }
        // En algunos casos response.data puede ser un objeto; intentamos serializar
        // para no perder completamente el contenido.
        try {
          return JSON.stringify(metadata);
        } catch {
          return '';
        }
      }
      return '';
    })();
    // Encontrar el EntityType correcto para productos.
    // Dependiendo del entorno puede llamarse "Products", "Product" u otra variación.
    const entityTypeRegex = /<EntityType[^>]*Name="([^"]+)"[\s\S]*?<\/EntityType>/g;
    const entityCandidates = [];
    let entityMatch;
    while ((entityMatch = entityTypeRegex.exec(metadataText))) {
      entityCandidates.push({
        name: entityMatch[1],
        xml: entityMatch[0],
      });
    }

    const productEntity =
      entityCandidates.find((e) => /^products?$/i.test(e.name)) ||
      entityCandidates.find((e) => /products?/i.test(e.name)) ||
      null;

    const entityXml = productEntity?.xml || entityCandidates[0]?.xml || '';
    if (entityXml) {
      const propRegex = /<Property[^>]*Name="([^"]+)"/g;
      let match;
      while ((match = propRegex.exec(entityXml))) {
        names.add(match[1]);
      }
    }

    // Fallback 1: Si no encontramos el EntityType, extraer todas las propiedades del documento.
    // Esto es menos preciso, pero evita devolver vacío cuando el metadata no contiene el bloque esperado.
    if (names.size === 0 && metadataText) {
      const propRegex = /<Property[^>]*Name="([^"]+)"/g;
      let match;
      while ((match = propRegex.exec(metadataText))) {
        names.add(match[1]);
      }
    }

    // Fallback 2: si aún no hay propiedades, inferir keys desde un producto sample.
    if (names.size === 0) {
      try {
        const safeSelect = ['prod_id', 'prod_ref', 'prod_title', 'prod_stat', 'prod_modify'].join(',');
        const response = await this.get('/Catalog/Products', {
          $top: 1,
          $skip: 0,
          $select: safeSelect,
        });
        const sample = Array.isArray(response?.value) ? response.value[0] : null;
        if (sample && typeof sample === 'object') {
          for (const k of Object.keys(sample)) {
            names.add(k);
          }
        }
      } catch {
        // ignore
      }
    }

    this._productPropertyNames = names;
    return names;
  }

  /**
   * Obtiene productos con paginación automática
   *
   * @param {Object} options - Opciones de consulta
   * @param {string} [options.filter] - Filtro OData (ej: "prod_stat eq 'V'")
   * @param {string} [options.select] - Campos a seleccionar
   * @param {number} [options.top] - Límite de registros (null = todos)
   * @param {number} [options.skip] - Registros a saltar
   * @param {Function} [options.onPage] - Callback por cada página
   * @returns {Promise<Array>} Array de productos
   */
  async getProducts(options = {}) {
    const {
      filter = null,
      select = null,
      top = null,
      skip = 0,
      onPage = null,
    } = options;

    // Campos por defecto si no se especifican
    const desiredDefaultSelect = [
      'prod_id',
      'prod_ref',
      'prod_title',
      'prod_stat',
      'prod_modify',
      'prod_description',
      'prod_descripcioncomerc',
      'prod_caracteristicastecni',
      'prod_usosyrecomendacio',
      'prod_narrativacomerc1',
      'prod_narrativaparausuariofi',
      'prod_marcacomercial',
      'prod_codigosat',
      'prod_uomsat',
      'prod_codigodebarrase',
      'prod_codigodebarrasmas',
      'prod_paisdeorigen',
      'prod_unidaddemedida',
      'prod_garantia',
      'prod_multiplodecompra',
      'prod_canalesdesalida',
      'prod_deventaenmexico',
      'prod_pesokgempaqueindivid',
      'prod_largoempaquemas',
      'prod_anchoempaquemas',
      'prod_alturaindividual',
      'prod_pesomasterkg',
      'prod_largomaster',
      'prod_anchomaster',
      'prod_alturaempaquemas',
      'prod_clase',
      'prod_subclase',
      'prod_tags',
      'prod_image',
      'prod_fichadeproducto',
      'prod_instructivo',
      'prod_certificaciones',
      'prod_fotografiaaltaresolpar',
      'prod_folleto',
      'cat_ref',
    ];

    const availableProductProperties = await this.getProductPropertyNames();

    const safeSelect = [
      'prod_id',
      'prod_ref',
      'prod_title',
      'prod_stat',
      'prod_modify',
    ].join(',');

    const defaultSelect =
      availableProductProperties && availableProductProperties.size > 0
        ? desiredDefaultSelect
            .filter((field) => availableProductProperties.has(field))
            .join(',')
        : safeSelect;

    const effectiveDefaultSelect = defaultSelect || safeSelect;

    const allProducts = [];
    let currentSkip = skip;
    let hasMore = true;
    let pageNum = 1;

    while (hasMore) {
      const remaining = top ? top - allProducts.length : null;
      if (remaining !== null && remaining <= 0) {
        hasMore = false;
        break;
      }

      const requestTop = remaining !== null ? Math.min(this.pageSize, remaining) : this.pageSize;
      const params = {
        $top: requestTop,
        $skip: currentSkip,
      };

      if (select !== null) {
        params.$select = select || effectiveDefaultSelect;
      }

      if (filter) {
        params.$filter = filter;
      }

      console.log(`📥 Obteniendo página ${pageNum} (skip: ${currentSkip})...`);

      const response = await this.get('/Catalog/Products', params);
      const products = response.value || [];

      allProducts.push(...products);

      // Callback por página
      if (onPage) {
        await onPage(products, pageNum, response['@count']);
      }

      // Verificar si hay más páginas
      hasMore =
        response['@nextLink'] !== undefined &&
        products.length === requestTop;

      // Verificar límite si se especificó
      if (top && allProducts.length >= top) {
        hasMore = false;
        allProducts.splice(top); // Truncar al límite
      }

      currentSkip += this.pageSize;
      pageNum++;
    }

    console.log(`✅ Total productos obtenidos: ${allProducts.length}`);
    return allProducts;
  }

  /**
   * Obtiene productos listos para sincronizar (Visibles + B2B)
   *
   * @param {Object} options - Opciones adicionales
   * @returns {Promise<Array>} Productos filtrados
   */
  async getSyncableProducts(options = {}) {
    const availableProductProperties = await this.getProductPropertyNames();
    let requireB2B = String(process.env.SL_REQUIRE_B2B_CHANNEL || 'true').toLowerCase() !== 'false';
    const fallbackIfMissing =
      String(process.env.SL_B2B_FALLBACK_IF_MISSING || 'false').toLowerCase() === 'true';

    // NOTE:
    // In some Sales Layer environments, using $filter against /Catalog/Products can return 404.
    // To keep the integration robust, we fetch without $filter and filter in memory.
    const desiredSelect = [
      'prod_id',
      'prod_ref',
      'prod_title',
      'prod_stat',
      'prod_modify',
      'prod_canalesdesalida',
    ];

    const select =
      availableProductProperties && availableProductProperties.size > 0
        ? desiredSelect
            .filter((field) => availableProductProperties.has(field))
            .join(',')
        : desiredSelect
            .filter((field) => field !== 'prod_canalesdesalida')
            .join(',');

    let allProducts;
    try {
      allProducts = await this.getProducts({
        ...options,
        filter: null,
        select,
      });
    } catch (error) {
      const fallbackSelect = desiredSelect
        .filter((field) => field !== 'prod_canalesdesalida')
        .join(',');

      allProducts = await this.getProducts({
        ...options,
        filter: null,
        select: fallbackSelect,
      });
    }

    // Si el campo no vino (por $select/$metadata), reintentar SIN $select
    // para intentar detectar cómo expone Sales Layer el dato.
    const anyHasCanales = allProducts.some((p) => p.prod_canalesdesalida);
    if (!anyHasCanales) {
      try {
        allProducts = await this.getProducts({
          ...options,
          filter: null,
          select: null,
        });
      } catch (error) {
        // Si falla, mantenemos el resultado original.
      }
    }

    const anyHasCanalesAfterRetry = allProducts.some(
      (p) => p && p.prod_canalesdesalida
    );
    if (!anyHasCanalesAfterRetry && allProducts.length > 0) {
      const sample =
        allProducts.find((p) => p && p.prod_ref) ||
        allProducts[0];
      const keys = sample && typeof sample === 'object' ? Object.keys(sample) : [];
      const candidateKeys = keys.filter((k) => {
        const lk = String(k).toLowerCase();
        return (
          lk.includes('canal') ||
          lk.includes('channel') ||
          lk.includes('b2b') ||
          lk.includes('salida')
        );
      });
      const candidates = {};
      for (const k of candidateKeys) {
        candidates[k] = sample[k];
      }
      console.log('⚠️ Diagnóstico SL: prod_canalesdesalida no viene en el payload', {
        sampleRef: sample?.prod_ref,
        totalKeys: keys.length,
        sampleKeys: keys.slice(0, 40),
        candidateKeys,
        candidates,
      });

      if (requireB2B && fallbackIfMissing) {
        console.log(
          '⚠️ Fallback SL: deshabilitando filtro B2B porque prod_canalesdesalida no está disponible (SL_B2B_FALLBACK_IF_MISSING=true)'
        );
        requireB2B = false;
      }
    }

    return allProducts.filter((p) => {
      const isVisible = p.prod_stat ? p.prod_stat === 'V' : true;
      const isB2B = requireB2B
        ? (() => {
            const raw = p.prod_canalesdesalida;
            if (!raw) return false;
            if (Array.isArray(raw)) return raw.includes('B2B');
            return String(raw).includes('B2B');
          })()
        : true;

      return isVisible && isB2B;
    });
  }

  /**
   * Obtiene productos modificados desde una fecha
   * Para sincronización delta
   *
   * @param {Date|string} since - Fecha desde la cual buscar modificaciones
   * @param {Object} options - Opciones adicionales
   * @returns {Promise<Array>} Productos modificados
   */
  async getModifiedProducts(since, options = {}) {
    // Sales Layer API 2.0 no soporta filtros de fecha en OData
    // Obtenemos todos los productos V+B2B y filtramos en memoria

    const sinceDate =
      since instanceof Date
        ? since.toISOString().slice(0, 19) // Formato: 2025-12-07T19:15:00
        : since.replace('Z', '').replace(/\.\d+/, '').slice(0, 19);

    console.log(
      `   🔍 Buscando productos modificados después de: ${sinceDate}`
    );

    // Obtener todos los productos sincronizables
    const allProducts = await this.getSyncableProducts(options);

    // Filtrar por fecha de modificación
    const modifiedProducts = allProducts.filter((p) => {
      if (!p.prod_modify) return false;
      return p.prod_modify > sinceDate;
    });

    console.log(
      `   📊 Total V+B2B: ${allProducts.length}, Modificados: ${modifiedProducts.length}`
    );

    return modifiedProducts;
  }

  /**
   * Obtiene un producto específico por referencia (SKU)
   *
   * @param {string} ref - Referencia del producto (prod_ref)
   * @returns {Promise<Object|null>} Producto o null si no existe
   */
  async getProductByRef(ref) {
    const products = await this.getProducts({
      filter: `prod_ref eq '${ref}'`,
      top: 1,
    });

    return products[0] || null;
  }

  /**
   * Obtiene categorías con paginación automática
   *
   * @param {Object} options - Opciones de consulta
   * @returns {Promise<Array>} Array de categorías
   */
  async getCategories(options = {}) {
    const {
      filter = null,
      select = 'cat_id,cat_ref,cat_title,cat_parent_ref,cat_stat,cat_description,cat_image',
      onPage = null,
    } = options;

    const allCategories = [];
    let currentSkip = 0;
    let hasMore = true;
    let pageNum = 1;

    while (hasMore) {
      const params = {
        $top: this.pageSize,
        $skip: currentSkip,
        $select: select,
      };

      if (filter) {
        params.$filter = filter;
      }

      console.log(`📥 Obteniendo categorías página ${pageNum}...`);

      const response = await this.get('/Catalog/Categories', params);
      const categories = response.value || [];

      allCategories.push(...categories);

      if (onPage) {
        await onPage(categories, pageNum, response['@count']);
      }

      hasMore =
        response['@nextLink'] !== undefined &&
        categories.length === this.pageSize;
      currentSkip += this.pageSize;
      pageNum++;
    }

    console.log(`✅ Total categorías obtenidas: ${allCategories.length}`);
    return allCategories;
  }

  /**
   * Obtiene categorías activas (Visibles)
   *
   * @returns {Promise<Array>} Categorías visibles
   */
  async getActiveCategories() {
    return this.getCategories({
      filter: "cat_stat eq 'V'",
    });
  }

  /**
   * Obtiene metadata del catálogo
   *
   * @returns {Promise<Object>} Metadata de la API
   */
  async getMetadata() {
    const response = await this.get('/Catalog/$metadata');
    return response;
  }

  /**
   * Test de conexión
   *
   * @returns {Promise<Object>} Resultado del test
   */
  async testConnection() {
    try {
      const count = await this.getCount('Products');
      return {
        success: true,
        message: 'Conexión exitosa',
        productCount: count,
      };
    } catch (error) {
      return {
        success: false,
        message: error.message,
        productCount: 0,
      };
    }
  }
}

/**
 * Crea una instancia del cliente usando variables de entorno
 *
 * @returns {SalesLayerClient} Cliente configurado
 */
export function createSalesLayerClient() {
  return new SalesLayerClient({
    baseUrl: process.env.SL_BASE_URL,
    secretKey: process.env.SL_SECRET_KEY,
  });
}

const defaultClient = createSalesLayerClient();

export default defaultClient;
