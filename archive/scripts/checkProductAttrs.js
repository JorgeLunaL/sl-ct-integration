import 'dotenv/config';
import { createCommercetoolsClient } from '../src/services/commercetools/client.js';

async function check() {
  const ctClient = createCommercetoolsClient();
  
  const product = await ctClient.getProductByKey('1-AB-A100');
  
  console.log('=== PRODUCTO 1-AB-A100 ===');
  console.log('ID:', product.id);
  console.log('Version:', product.version);
  
  console.log('\n=== masterData.staged.masterVariant.attributes ===');
  console.log(JSON.stringify(product.masterData.staged.masterVariant.attributes, null, 2));
  
  console.log('\n=== masterData.current.masterVariant.attributes ===');
  console.log(JSON.stringify(product.masterData.current.masterVariant.attributes, null, 2));
  
  // Verificar si technical_characteristics existe en los atributos
  const stagedAttrs = product.masterData.staged.masterVariant.attributes || [];
  const hasTechInStaged = stagedAttrs.some(a => a.name === 'technical_characteristics');
  console.log('\n¿technical_characteristics en staged?', hasTechInStaged);
  
  const currentAttrs = product.masterData.current.masterVariant.attributes || [];
  const hasTechInCurrent = currentAttrs.some(a => a.name === 'technical_characteristics');
  console.log('¿technical_characteristics en current?', hasTechInCurrent);
}

check().catch(console.error);
