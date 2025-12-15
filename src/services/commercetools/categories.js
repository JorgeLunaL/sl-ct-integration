import client from './client.js';
import logger from '../../utils/logger.js';
import { handleError } from '../../utils/errorHandler.js';

class CommercetoolsCategories {
  async getAll(params = {}) {
    try {
      logger.info('Fetching all categories from Commercetools');
      const response = await client.get('/categories', params);
      return response.results || response;
    } catch (error) {
      throw handleError(error, 'CommercetoolsCategories.getAll');
    }
  }

  async getById(categoryId) {
    try {
      logger.info(`Fetching category ${categoryId} from Commercetools`);
      const response = await client.get(`/categories/${categoryId}`);
      return response;
    } catch (error) {
      throw handleError(error, 'CommercetoolsCategories.getById');
    }
  }

  async getByKey(categoryKey) {
    try {
      return await client.getCategoryByKey(categoryKey);
    } catch (error) {
      throw handleError(error, 'CommercetoolsCategories.getByKey');
    }
  }

  async create(categoryData) {
    try {
      return await client.createCategory(categoryData);
    } catch (error) {
      throw handleError(error, 'CommercetoolsCategories.create');
    }
  }

  async update(categoryId, version, actions) {
    try {
      logger.info(`Updating category ${categoryId} in Commercetools`);
      const response = await client.post(`/categories/${categoryId}`, {
        version,
        actions,
      });
      return response;
    } catch (error) {
      throw handleError(error, 'CommercetoolsCategories.update');
    }
  }

  async updateByKey(categoryKey, version, actions) {
    try {
      logger.info(`Updating category by key ${categoryKey} in Commercetools`);
      const response = await client.post(`/categories/key=${categoryKey}`, {
        version,
        actions,
      });
      return response;
    } catch (error) {
      throw handleError(error, 'CommercetoolsCategories.updateByKey');
    }
  }

  async delete(categoryId, version) {
    try {
      logger.info(`Deleting category ${categoryId} from Commercetools`);
      const response = await client.delete(`/categories/${categoryId}`, {
        params: { version },
      });
      return response;
    } catch (error) {
      throw handleError(error, 'CommercetoolsCategories.delete');
    }
  }
}

export default new CommercetoolsCategories();
