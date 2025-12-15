import client from './client.js';
import logger from '../../utils/logger.js';
import { handleError } from '../../utils/errorHandler.js';

class SalesLayerCategories {
  /**
   * Obtiene el árbol completo de categorías con jerarquía
   * @returns {Promise<Array>} Array de categorías con jerarquía (parent_id)
   */
  async getAll() {
    try {
      return await client.getCategories();
    } catch (error) {
      throw handleError(error, 'SalesLayerCategories.getAll');
    }
  }

  /**
   * Obtiene una categoría específica por ID
   * @param {string|number} categoryId - ID de la categoría
   * @returns {Promise<Object>} Datos de la categoría
   */
  async getById(categoryId) {
    try {
      logger.info(`Fetching category ${categoryId} from Sales Layer`);
      const categories = await client.getCategories();
      const category = categories.find(
        (cat) => cat.id === categoryId || cat.id === String(categoryId)
      );

      if (!category) {
        // Si no se encuentra en el árbol, intentar obtener directamente
        try {
          const response = await client.get(`/categories/${categoryId}`);
          return response.data || response;
        } catch (error) {
          throw new Error(`Category ${categoryId} not found`);
        }
      }

      return category;
    } catch (error) {
      throw handleError(error, 'SalesLayerCategories.getById');
    }
  }

  /**
   * Obtiene el árbol completo de categorías (alias de getAll)
   * @returns {Promise<Array>} Array de categorías con jerarquía
   */
  async getTree() {
    try {
      return await this.getAll();
    } catch (error) {
      throw handleError(error, 'SalesLayerCategories.getTree');
    }
  }
}

export default new SalesLayerCategories();
