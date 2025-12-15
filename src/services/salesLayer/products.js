import client from './client.js';
import logger from '../../utils/logger.js';
import { handleError } from '../../utils/errorHandler.js';

class SalesLayerProducts {
  /**
   * Obtiene todos los productos con paginación automática
   * @param {Object} options - Opciones de paginación y filtrado
   * @returns {Promise<Array>} Array completo de productos
   */
  async getAll(options = {}) {
    try {
      return await client.getProducts(options);
    } catch (error) {
      throw handleError(error, 'SalesLayerProducts.getAll');
    }
  }

  /**
   * Obtiene un producto específico por ID
   * @param {string|number} productId - ID del producto
   * @returns {Promise<Object>} Datos del producto
   */
  async getById(productId) {
    try {
      return await client.getProduct(productId);
    } catch (error) {
      throw handleError(error, 'SalesLayerProducts.getById');
    }
  }

  /**
   * Obtiene productos modificados desde una fecha específica
   * Aplica filtros: status = 'active' AND canal_b2b = true
   * @param {string} isoDate - Fecha en formato ISO 8601
   * @returns {Promise<Array>} Array de productos modificados
   */
  async getModifiedSince(isoDate) {
    try {
      return await client.getModifiedProducts(isoDate);
    } catch (error) {
      throw handleError(error, 'SalesLayerProducts.getModifiedSince');
    }
  }

  /**
   * Obtiene productos por categoría
   * @param {string|number} categoryId - ID de la categoría
   * @param {Object} options - Opciones adicionales
   * @returns {Promise<Array>} Array de productos de la categoría
   */
  async getByCategory(categoryId, options = {}) {
    try {
      logger.info(
        `Fetching products for category ${categoryId} from Sales Layer`
      );
      // Usar el método genérico con filtro de categoría si está disponible
      // Si la API no soporta filtro por categoría, obtener todos y filtrar
      const allProducts = await client.getProducts(options);
      return allProducts.filter(
        (product) =>
          product.category_id === categoryId ||
          product.categories?.includes(categoryId) ||
          product.categories?.some((cat) => cat.id === categoryId)
      );
    } catch (error) {
      throw handleError(error, 'SalesLayerProducts.getByCategory');
    }
  }

  /**
   * Busca productos por query
   * @param {string} query - Término de búsqueda
   * @param {Object} options - Opciones adicionales
   * @returns {Promise<Array>} Array de productos encontrados
   */
  async search(query, options = {}) {
    try {
      logger.info(`Searching products with query: ${query}`);
      // Si la API soporta búsqueda, usar endpoint específico
      // De lo contrario, obtener todos y filtrar
      const allProducts = await client.getProducts(options);
      const searchLower = query.toLowerCase();
      return allProducts.filter(
        (product) =>
          product.name?.toLowerCase().includes(searchLower) ||
          product.sku?.toLowerCase().includes(searchLower) ||
          product.description?.toLowerCase().includes(searchLower)
      );
    } catch (error) {
      throw handleError(error, 'SalesLayerProducts.search');
    }
  }
}

export default new SalesLayerProducts();
