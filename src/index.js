import { fileURLToPath } from 'url';
import path from 'path';
import logger from './utils/logger.js';
import { handleError } from './utils/errorHandler.js';
import salesLayerProducts from './services/salesLayer/products.js';
import salesLayerCategories from './services/salesLayer/categories.js';
import commercetoolsProducts from './services/commercetools/products.js';
import commercetoolsCategories from './services/commercetools/categories.js';
import productTransformer from './transformers/productTransformer.js';
import categoryTransformer from './transformers/categoryTransformer.js';

const __filename = fileURLToPath(import.meta.url);

class IntegrationService {
  async syncCategories() {
    try {
      logger.info('Starting category synchronization');
      const slCategories = await salesLayerCategories.getAll();
      const categories = Array.isArray(slCategories)
        ? slCategories
        : slCategories.data || [];

      for (const slCategory of categories) {
        try {
          const ctCategory = categoryTransformer.transform(slCategory);
          const existingCategory = await commercetoolsCategories
            .getByKey(ctCategory.key)
            .catch(() => null);

          if (existingCategory) {
            logger.info(`Updating category: ${ctCategory.key}`);
            await commercetoolsCategories.updateByKey(
              ctCategory.key,
              existingCategory.version,
              this.buildCategoryUpdateActions(ctCategory, existingCategory)
            );
          } else {
            logger.info(`Creating category: ${ctCategory.key}`);
            await commercetoolsCategories.create(ctCategory);
          }
        } catch (error) {
          logger.error(`Error processing category ${slCategory.id}:`, error);
        }
      }

      logger.info('Category synchronization completed');
    } catch (error) {
      throw handleError(error, 'IntegrationService.syncCategories');
    }
  }

  async syncProducts() {
    try {
      logger.info('Starting product synchronization');
      const slProducts = await salesLayerProducts.getAll();
      const products = Array.isArray(slProducts)
        ? slProducts
        : slProducts.data || [];

      for (const slProduct of products) {
        try {
          const ctProduct = productTransformer.transform(slProduct);
          const existingProduct = await commercetoolsProducts
            .getByKey(ctProduct.key)
            .catch(() => null);

          if (existingProduct) {
            logger.info(`Updating product: ${ctProduct.key}`);
            await commercetoolsProducts.updateByKey(
              ctProduct.key,
              existingProduct.version,
              this.buildProductUpdateActions(ctProduct, existingProduct)
            );
          } else {
            logger.info(`Creating product: ${ctProduct.key}`);
            await commercetoolsProducts.create(ctProduct);
          }
        } catch (error) {
          logger.error(`Error processing product ${slProduct.id}:`, error);
        }
      }

      logger.info('Product synchronization completed');
    } catch (error) {
      throw handleError(error, 'IntegrationService.syncProducts');
    }
  }

  buildCategoryUpdateActions(newCategory, existingCategory) {
    const actions = [];

    if (
      JSON.stringify(newCategory.name) !== JSON.stringify(existingCategory.name)
    ) {
      actions.push({
        action: 'changeName',
        name: newCategory.name,
      });
    }

    if (
      JSON.stringify(newCategory.slug) !== JSON.stringify(existingCategory.slug)
    ) {
      actions.push({
        action: 'changeSlug',
        slug: newCategory.slug,
      });
    }

    return actions;
  }

  buildProductUpdateActions(newProduct, existingProduct) {
    const actions = [];

    if (
      JSON.stringify(newProduct.name) !== JSON.stringify(existingProduct.name)
    ) {
      actions.push({
        action: 'changeName',
        name: newProduct.name,
      });
    }

    return actions;
  }

  async sync() {
    try {
      logger.info('Starting full synchronization');
      await this.syncCategories();
      await this.syncProducts();
      logger.info('Full synchronization completed');
    } catch (error) {
      throw handleError(error, 'IntegrationService.sync');
    }
  }
}

// Main execution
const main = async () => {
  try {
    logger.info('Sales Layer → Commercetools Integration Service Starting');
    const integration = new IntegrationService();
    await integration.sync();
    logger.info('Integration Service Completed Successfully');
    process.exit(0);
  } catch (error) {
    logger.error('Integration Service Failed:', error);
    process.exit(1);
  }
};

// Run if executed directly
const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isMainModule) {
  main();
}

export default IntegrationService;
