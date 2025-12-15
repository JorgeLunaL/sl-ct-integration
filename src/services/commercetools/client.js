/**
 * Commercetools Client
 *
 * Cliente para interactuar con la API de Commercetools.
 * Usa el SDK oficial para autenticación y requests.
 *
 * @module services/commercetools/client
 */

import '../../config/index.js';
import { createClient } from '@commercetools/sdk-client';
import { createAuthMiddlewareForClientCredentialsFlow } from '@commercetools/sdk-middleware-auth';
import { createHttpMiddleware } from '@commercetools/sdk-middleware-http';
import fetch from 'node-fetch';

/**
 * Clase cliente para Commercetools API
 */
export class CommercetoolsClient {
  /**
   * @param {Object} config - Configuración del cliente
   * @param {string} config.projectKey - Key del proyecto
   * @param {string} config.clientId - Client ID
   * @param {string} config.clientSecret - Client Secret
   * @param {string} config.authUrl - URL de autenticación
   * @param {string} config.apiUrl - URL de la API
   * @param {string} [config.scopes] - Scopes (opcional)
   */
  constructor(config) {
    this.projectKey = config.projectKey || process.env.CT_PROJECT_KEY;
    this.clientId = config.clientId || process.env.CT_CLIENT_ID;
    this.clientSecret = config.clientSecret || process.env.CT_CLIENT_SECRET;
    this.authUrl = config.authUrl || process.env.CT_AUTH_URL;
    this.apiUrl = config.apiUrl || process.env.CT_API_URL;

    const scopesRaw =
      config.scopes ||
      process.env.COMMERCETOOLS_SCOPES ||
      process.env.CT_SCOPES ||
      '';
    const scopesFromEnv = scopesRaw
      .split(' ')
      .map((s) => s.trim())
      .filter(Boolean);
    this.scopes =
      scopesFromEnv.length > 0
        ? scopesFromEnv
        : [`manage_project:${this.projectKey}`];

    if (!this.projectKey || !this.clientId || !this.clientSecret) {
      throw new Error(
        'Commercetools: projectKey, clientId y clientSecret son requeridos'
      );
    }

    // Crear cliente SDK
    this.client = this.createSDKClient();
  }

  /**
   * Crea el cliente SDK con middlewares de auth y http
   */
  createSDKClient() {
    const authMiddleware = createAuthMiddlewareForClientCredentialsFlow({
      host: this.authUrl,
      projectKey: this.projectKey,
      credentials: {
        clientId: this.clientId,
        clientSecret: this.clientSecret,
      },
      scopes: this.scopes,
      fetch,
    });

    const httpMiddleware = createHttpMiddleware({
      host: this.apiUrl,
      fetch,
    });

    return createClient({
      middlewares: [authMiddleware, httpMiddleware],
    });
  }

  /**
   * Ejecuta una request a la API
   *
   * @param {Object} request - Objeto de request
   * @returns {Promise<Object>} Respuesta de la API
   */
  async execute(request) {
    try {
      const response = await this.client.execute(request);
      return response.body;
    } catch (error) {
      if (error.body) {
        const ctError = error.body;
        throw new Error(
          `Commercetools: ${ctError.message || JSON.stringify(ctError)}`
        );
      }
      throw error;
    }
  }

  buildProjectUri(path) {
    if (!path) return `/${this.projectKey}`;

    // Si ya viene con /{projectKey}/..., no tocar.
    const normalized = path.startsWith('/') ? path : `/${path}`;
    if (normalized.startsWith(`/${this.projectKey}/`)) {
      return normalized;
    }

    return `/${this.projectKey}${normalized}`;
  }

  async get(path, params = {}) {
    const uri = this.buildProjectUri(path);
    let uriWithQuery = uri;

    if (params && Object.keys(params).length > 0) {
      const query = new URLSearchParams();
      for (const [key, value] of Object.entries(params)) {
        if (value === undefined || value === null) continue;
        query.append(key, String(value));
      }
      const queryString = query.toString();
      if (queryString) {
        uriWithQuery = `${uri}?${queryString}`;
      }
    }

    return this.execute({
      uri: uriWithQuery,
      method: 'GET',
    });
  }

  async post(path, body) {
    const uri = this.buildProjectUri(path);
    return this.execute({
      uri,
      method: 'POST',
      body,
    });
  }

  async delete(path, options = {}) {
    const uri = this.buildProjectUri(path);
    const params = options.params || {};

    let uriWithQuery = uri;
    if (params && Object.keys(params).length > 0) {
      const query = new URLSearchParams();
      for (const [key, value] of Object.entries(params)) {
        if (value === undefined || value === null) continue;
        query.append(key, String(value));
      }
      const queryString = query.toString();
      if (queryString) {
        uriWithQuery = `${uri}?${queryString}`;
      }
    }

    return this.execute({
      uri: uriWithQuery,
      method: 'DELETE',
    });
  }

  // ==================== PRODUCTOS ====================

  /**
   * Obtiene productos con paginación
   *
   * @param {Object} options - Opciones de consulta
   * @param {number} [options.limit=100] - Límite por página
   * @param {number} [options.offset=0] - Offset
   * @param {string} [options.where] - Filtro where
   * @param {string} [options.sort] - Ordenamiento
   * @param {boolean} [options.withTotal=true] - Incluir total
   * @returns {Promise<Object>} Respuesta con results y total
   */
  async getProducts(options = {}) {
    const { limit = 100, offset = 0, where, sort, withTotal = true } = options;

    let uri = `/${this.projectKey}/products?limit=${limit}&offset=${offset}&withTotal=${withTotal}`;

    if (where) {
      uri += `&where=${encodeURIComponent(where)}`;
    }
    if (sort) {
      uri += `&sort=${encodeURIComponent(sort)}`;
    }

    return this.execute({
      uri,
      method: 'GET',
    });
  }

  /**
   * Obtiene todos los productos con paginación automática
   *
   * @param {Object} options - Opciones
   * @param {Function} [options.onPage] - Callback por página
   * @returns {Promise<Array>} Todos los productos
   */
  async getAllProducts(options = {}) {
    const { onPage } = options;
    const allProducts = [];
    let offset = 0;
    const limit = 100;
    let hasMore = true;
    let pageNum = 1;

    while (hasMore) {
      console.log(`📥 CT: Obteniendo productos página ${pageNum}...`);

      const response = await this.getProducts({ limit, offset });
      allProducts.push(...response.results);

      if (onPage) {
        await onPage(response.results, pageNum, response.total);
      }

      hasMore = offset + limit < response.total;
      offset += limit;
      pageNum++;
    }

    console.log(`✅ CT: Total productos obtenidos: ${allProducts.length}`);
    return allProducts;
  }

  /**
   * Obtiene un producto por key
   *
   * @param {string} key - Key del producto
   * @returns {Promise<Object|null>} Producto o null
   */
  async getProductByKey(key) {
    try {
      return await this.execute({
        uri: `/${this.projectKey}/products/key=${key}`,
        method: 'GET',
      });
    } catch (error) {
      if (error.message.includes('was not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Obtiene un producto por SKU de variante
   *
   * @param {string} sku - SKU de la variante
   * @returns {Promise<Object|null>} Producto o null
   */
  async getProductBySku(sku) {
    const response = await this.getProducts({
      where: `masterVariant(sku="${sku}") or variants(sku="${sku}")`,
      limit: 1,
    });

    return response.results[0] || null;
  }

  /**
   * Crea un producto
   *
   * @param {Object} productDraft - Draft del producto
   * @returns {Promise<Object>} Producto creado
   */
  async createProduct(productDraft) {
    // Preparar el draft para enviar a CT
    const draftToSend = { ...productDraft };

    // Si hay atributos de nivel Product, agregarlos a masterVariant.attributes
    // En la CREACIÓN, todos los atributos van en masterVariant.attributes
    if (
      draftToSend._productLevelAttributes &&
      draftToSend._productLevelAttributes.length > 0
    ) {
      draftToSend.masterVariant = {
        ...draftToSend.masterVariant,
        attributes: [
          ...(draftToSend.masterVariant.attributes || []),
          ...draftToSend._productLevelAttributes,
        ],
      };
    }

    // Remover campo interno antes de enviar
    delete draftToSend._productLevelAttributes;

    return this.execute({
      uri: `/${this.projectKey}/products`,
      method: 'POST',
      body: draftToSend,
    });
  }

  /**
   * Actualiza un producto
   *
   * @param {string} id - ID del producto
   * @param {number} version - Versión actual
   * @param {Array} actions - Acciones de actualización
   * @returns {Promise<Object>} Producto actualizado
   */
  async updateProduct(id, version, actions) {
    return this.execute({
      uri: `/${this.projectKey}/products/${id}`,
      method: 'POST',
      body: {
        version,
        actions,
      },
    });
  }

  /**
   * Actualiza un producto por key
   *
   * @param {string} key - Key del producto
   * @param {number} version - Versión actual
   * @param {Array} actions - Acciones de actualización
   * @returns {Promise<Object>} Producto actualizado
   */
  async updateProductByKey(key, version, actions) {
    return this.execute({
      uri: `/${this.projectKey}/products/key=${key}`,
      method: 'POST',
      body: {
        version,
        actions,
      },
    });
  }

  /**
   * Publica un producto
   *
   * @param {string} id - ID del producto
   * @param {number} version - Versión actual
   * @returns {Promise<Object>} Producto publicado
   */
  async publishProduct(id, version) {
    return this.updateProduct(id, version, [{ action: 'publish' }]);
  }

  /**
   * Despublica un producto
   *
   * @param {string} id - ID del producto
   * @param {number} version - Versión actual
   * @returns {Promise<Object>} Producto despublicado
   */
  async unpublishProduct(id, version) {
    return this.updateProduct(id, version, [{ action: 'unpublish' }]);
  }

  /**
   * Elimina un producto
   *
   * @param {string} id - ID del producto
   * @param {number} version - Versión actual
   * @returns {Promise<Object>} Producto eliminado
   */
  async deleteProduct(id, version) {
    return this.execute({
      uri: `/${this.projectKey}/products/${id}?version=${version}`,
      method: 'DELETE',
    });
  }

  /**
   * Crea o actualiza un producto (upsert)
   *
   * @param {Object} productDraft - Draft del producto
   * @returns {Promise<Object>} Resultado { product, created, updated }
   */
  async upsertProduct(productDraft) {
    const key = productDraft.key;

    // Buscar si existe
    const existing = await this.getProductByKey(key);

    if (existing) {
      // Actualizar - generar acciones de update
      const actions = this.generateProductUpdateActions(existing, productDraft);

      if (actions.length > 0) {
        const updated = await this.updateProduct(
          existing.id,
          existing.version,
          actions
        );
        return { product: updated, created: false, updated: true };
      }

      return { product: existing, created: false, updated: false };
    } else {
      // Crear
      const created = await this.createProduct(productDraft);
      return { product: created, created: true, updated: false };
    }
  }

  /**
   * Genera acciones de actualización comparando producto existente con draft
   *
   * @param {Object} existing - Producto existente en CT
   * @param {Object} draft - Nuevo draft
   * @returns {Array} Acciones de actualización
   */
  generateProductUpdateActions(existing, draft) {
    const actions = [];

    // Comparar nombre
    if (
      JSON.stringify(existing.masterData.current.name) !==
      JSON.stringify(draft.name)
    ) {
      actions.push({
        action: 'changeName',
        name: draft.name,
      });
    }

    // Comparar slug
    if (
      JSON.stringify(existing.masterData.current.slug) !==
      JSON.stringify(draft.slug)
    ) {
      actions.push({
        action: 'changeSlug',
        slug: draft.slug,
      });
    }

    // Comparar descripción
    if (
      draft.description &&
      JSON.stringify(existing.masterData.current.description) !==
        JSON.stringify(draft.description)
    ) {
      actions.push({
        action: 'setDescription',
        description: draft.description,
      });
    }

    // Actualizar atributos de nivel VARIANT (van en masterVariant.attributes)
    const currentVariant = existing.masterData.current.masterVariant;
    const draftVariant = draft.masterVariant;

    if (draftVariant.attributes) {
      for (const attr of draftVariant.attributes) {
        actions.push({
          action: 'setAttribute',
          sku: currentVariant.sku,
          name: attr.name,
          value: attr.value,
        });
      }
    }

    // Actualizar atributos de nivel PRODUCT (van en _productLevelAttributes)
    if (draft._productLevelAttributes) {
      for (const attr of draft._productLevelAttributes) {
        actions.push({
          action: 'setAttributeInAllVariants',
          name: attr.name,
          value: attr.value,
        });
      }
    }

    // Publicar si el draft indica publish
    if (draft.publish && !existing.masterData.published) {
      actions.push({ action: 'publish' });
    }

    return actions;
  }

  // ==================== CATEGORÍAS ====================

  /**
   * Obtiene categorías con paginación
   *
   * @param {Object} options - Opciones de consulta
   * @returns {Promise<Object>} Respuesta con results y total
   */
  async getCategories(options = {}) {
    const { limit = 100, offset = 0, where, sort } = options;

    let uri = `/${this.projectKey}/categories?limit=${limit}&offset=${offset}`;

    if (where) {
      uri += `&where=${encodeURIComponent(where)}`;
    }
    if (sort) {
      uri += `&sort=${encodeURIComponent(sort)}`;
    }

    return this.execute({
      uri,
      method: 'GET',
    });
  }

  /**
   * Obtiene todas las categorías
   *
   * @returns {Promise<Array>} Todas las categorías
   */
  async getAllCategories() {
    const allCategories = [];
    let offset = 0;
    const limit = 100;
    let hasMore = true;

    while (hasMore) {
      const response = await this.getCategories({ limit, offset });
      allCategories.push(...response.results);
      hasMore = offset + limit < response.total;
      offset += limit;
    }

    return allCategories;
  }

  /**
   * Obtiene una categoría por key
   *
   * @param {string} key - Key de la categoría
   * @returns {Promise<Object|null>} Categoría o null
   */
  async getCategoryByKey(key) {
    try {
      return await this.execute({
        uri: `/${this.projectKey}/categories/key=${key}`,
        method: 'GET',
      });
    } catch (error) {
      if (error.message.includes('was not found')) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Crea una categoría
   *
   * @param {Object} categoryDraft - Draft de la categoría
   * @returns {Promise<Object>} Categoría creada
   */
  async createCategory(categoryDraft) {
    return this.execute({
      uri: `/${this.projectKey}/categories`,
      method: 'POST',
      body: categoryDraft,
    });
  }

  /**
   * Actualiza una categoría
   *
   * @param {string} id - ID de la categoría
   * @param {number} version - Versión actual
   * @param {Array} actions - Acciones de actualización
   * @returns {Promise<Object>} Categoría actualizada
   */
  async updateCategory(id, version, actions) {
    return this.execute({
      uri: `/${this.projectKey}/categories/${id}`,
      method: 'POST',
      body: {
        version,
        actions,
      },
    });
  }

  /**
   * Crea o actualiza una categoría (upsert)
   *
   * @param {Object} categoryDraft - Draft de la categoría
   * @returns {Promise<Object>} Resultado { category, created, updated }
   */
  async upsertCategory(categoryDraft) {
    const key = categoryDraft.key;
    const existing = await this.getCategoryByKey(key);

    if (existing) {
      // Verificar si necesita actualización
      const actions = [];

      if (
        JSON.stringify(existing.name) !== JSON.stringify(categoryDraft.name)
      ) {
        actions.push({ action: 'changeName', name: categoryDraft.name });
      }

      if (actions.length > 0) {
        const updated = await this.updateCategory(
          existing.id,
          existing.version,
          actions
        );
        return { category: updated, created: false, updated: true };
      }

      return { category: existing, created: false, updated: false };
    } else {
      const created = await this.createCategory(categoryDraft);
      return { category: created, created: true, updated: false };
    }
  }

  // ==================== PRODUCT TYPES ====================

  /**
   * Obtiene tipos de producto
   *
   * @returns {Promise<Object>} Respuesta con results
   */
  async getProductTypes() {
    return this.execute({
      uri: `/${this.projectKey}/product-types`,
      method: 'GET',
    });
  }

  /**
   * Obtiene un tipo de producto por key
   *
   * @param {string} key - Key del product type
   * @returns {Promise<Object|null>} Product type o null
   */
  async getProductTypeByKey(key) {
    try {
      return await this.execute({
        uri: `/${this.projectKey}/product-types/key=${key}`,
        method: 'GET',
      });
    } catch (error) {
      if (error.message.includes('was not found')) {
        return null;
      }
      throw error;
    }
  }

  // ==================== UTILIDADES ====================

  /**
   * Test de conexión
   *
   * @returns {Promise<Object>} Resultado del test
   */
  async testConnection() {
    try {
      const response = await this.getProducts({ limit: 1 });
      return {
        success: true,
        message: 'Conexión exitosa',
        productCount: response.total,
      };
    } catch (error) {
      return {
        success: false,
        message: error.message,
        productCount: 0,
      };
    }
  }

  /**
   * Obtiene estadísticas del proyecto
   *
   * @returns {Promise<Object>} Estadísticas
   */
  async getStats() {
    const [products, categories, productTypes] = await Promise.all([
      this.getProducts({ limit: 1 }),
      this.getCategories({ limit: 1 }),
      this.getProductTypes(),
    ]);

    return {
      products: products.total,
      categories: categories.total,
      productTypes: productTypes.total,
    };
  }
}

/**
 * Crea una instancia del cliente usando variables de entorno
 *
 * @returns {CommercetoolsClient} Cliente configurado
 */
export function createCommercetoolsClient() {
  const scopesRaw =
    process.env.COMMERCETOOLS_SCOPES || process.env.CT_SCOPES || '';
  return new CommercetoolsClient({
    projectKey: process.env.CT_PROJECT_KEY,
    clientId: process.env.CT_CLIENT_ID,
    clientSecret: process.env.CT_CLIENT_SECRET,
    authUrl: process.env.CT_AUTH_URL,
    apiUrl: process.env.CT_API_URL,
    scopes: scopesRaw,
  });
}

const defaultClient = createCommercetoolsClient();

export default defaultClient;
