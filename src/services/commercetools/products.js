import client from './client.js';
import logger from '../../utils/logger.js';
import { handleError } from '../../utils/errorHandler.js';

class CommercetoolsProducts {
  async getAll(params = {}) {
    try {
      logger.info('Fetching all products from Commercetools');
      const response = await client.get('/products', params);
      return response.results || response;
    } catch (error) {
      throw handleError(error, 'CommercetoolsProducts.getAll');
    }
  }

  async getById(productId) {
    try {
      logger.info(`Fetching product ${productId} from Commercetools`);
      const response = await client.get(`/products/${productId}`);
      return response;
    } catch (error) {
      throw handleError(error, 'CommercetoolsProducts.getById');
    }
  }

  async getByKey(productKey) {
    try {
      return await client.getProductByKey(productKey);
    } catch (error) {
      throw handleError(error, 'CommercetoolsProducts.getByKey');
    }
  }

  async create(productData) {
    try {
      return await client.createProduct(productData);
    } catch (error) {
      throw handleError(error, 'CommercetoolsProducts.create');
    }
  }

  async update(productId, version, actions) {
    try {
      // Primero obtener el producto para obtener su key
      const product = await this.getById(productId);
      return await client.updateProduct(product.key, version, actions);
    } catch (error) {
      throw handleError(error, 'CommercetoolsProducts.update');
    }
  }

  async updateByKey(productKey, version, actions) {
    try {
      return await client.updateProduct(productKey, version, actions);
    } catch (error) {
      throw handleError(error, 'CommercetoolsProducts.updateByKey');
    }
  }

  async unpublish(productKey, version) {
    try {
      return await client.unpublishProduct(productKey, version);
    } catch (error) {
      throw handleError(error, 'CommercetoolsProducts.unpublish');
    }
  }

  async delete(productId, version) {
    try {
      logger.info(`Deleting product ${productId} from Commercetools`);
      const response = await client.delete(`/products/${productId}`, {
        params: { version },
      });
      return response;
    } catch (error) {
      throw handleError(error, 'CommercetoolsProducts.delete');
    }
  }
}

export default new CommercetoolsProducts();
