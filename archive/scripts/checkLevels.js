import 'dotenv/config';
import { createCommercetoolsClient } from '../src/services/commercetools/client.js';
const client = createCommercetoolsClient();

const response = await client.execute({
  uri: '/coflex-sandbox/product-types/key=coflex-product',
  method: 'GET'
});

console.log('Atributos nivel PRODUCT:');
response.attributes.filter(a => a.level === 'Product').forEach(a => console.log('  -', a.name));

console.log('\nAtributos nivel VARIANT:');
response.attributes.filter(a => a.level === 'Variant').forEach(a => console.log('  -', a.name));
