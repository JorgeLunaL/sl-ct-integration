import 'dotenv/config';
import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

import { createSalesLayerClient } from '../src/services/salesLayer/client.js';
import { createCommercetoolsClient } from '../src/services/commercetools/client.js';

function csvEscape(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(headers, rows) {
  const lines = [];
  lines.push(headers.map(csvEscape).join(','));
  for (const row of rows) {
    lines.push(headers.map((h) => csvEscape(row[h])).join(','));
  }
  return `${lines.join('\n')}\n`;
}

async function fetchSalesLayerAttributes() {
  console.log('📥 Leyendo atributos de Sales Layer...');
  const metadataJsonPath = process.env.SL_METADATA_JSON_PATH;
  if (metadataJsonPath) {
    const raw = readFileSync(metadataJsonPath, 'utf-8');
    const parsed = JSON.parse(raw);

    const entities = [
      { key: 'products', entity: 'product' },
      { key: 'categories', entity: 'category' },
      { key: 'variants', entity: 'variant' },
    ];

    const rows = [];
    for (const { key } of entities) {
      const list = Array.isArray(parsed?.[key]) ? parsed[key] : [];
      for (const item of list) {
        const code = item?.code;
        if (!code) continue;
        rows.push({
          source: 'saleslayer',
          entity: item?.entityType || key,
          code,
          ui_name: item?.label || code,
        });
      }
    }

    const dedup = new Map();
    for (const r of rows) {
      const k = `${r.entity}::${r.code}`;
      if (!dedup.has(k)) dedup.set(k, r);
    }

    const out = Array.from(dedup.values()).sort((a, b) => {
      const e = String(a.entity).localeCompare(String(b.entity));
      if (e !== 0) return e;
      return String(a.code).localeCompare(String(b.code));
    });

    console.log(`✅ Sales Layer: ${out.length} campos detectados (desde JSON)`);
    return out;
  }

  const slClient = createSalesLayerClient();
  // En este entorno, /Catalog/$metadata puede colgarse. Para evitarlo, inferimos
  // los campos desde /Catalog/Products (payload real). Si el entorno expone más
  // campos, podés aumentar el select o escanear más páginas.
  const safeSelect = ['prod_id', 'prod_ref', 'prod_title', 'prod_stat', 'prod_modify'].join(',');
  const scanPages = Number(process.env.SL_EXPORT_SCAN_PAGES || 1);

  const keys = new Set();
  let processedPages = 0;

  await slClient.getProducts({
    select: safeSelect,
    onPage: async (products) => {
      processedPages++;
      for (const p of products || []) {
        if (p && typeof p === 'object') {
          for (const k of Object.keys(p)) keys.add(k);
        }
      }

      if (processedPages % 5 === 0 || processedPages === scanPages) {
        console.log(`   ... páginas SL procesadas: ${processedPages}`);
      }

      if (processedPages >= scanPages) {
        // Detener paginación: forzamos que no siga pidiendo más.
        throw new Error('__STOP_PAGINATION__');
      }
    },
  }).catch((err) => {
    if (err?.message !== '__STOP_PAGINATION__') throw err;
  });

  const properties = Array.from(keys).sort((a, b) => a.localeCompare(b));

  console.log(`✅ Sales Layer: ${properties.length} campos detectados`);

  return properties.map((code) => ({
    source: 'saleslayer',
    code,
    ui_name: code,
    entity: 'Products',
  }));
}

async function fetchCommercetoolsAttributes() {
  console.log('📥 Leyendo atributos de Commercetools (product-types)...');
  const ctClient = createCommercetoolsClient();
  const locale = process.env.CT_ATTR_LOCALE || process.env.CT_LOCALE || 'es-MX';

  const limit = 100;
  let offset = 0;
  let total = null;
  const productTypes = [];

  while (total === null || offset < total) {
    const res = await ctClient.get('/product-types', {
      limit,
      offset,
      withTotal: true,
    });
    const results = res?.results || [];
    productTypes.push(...results);
    total = typeof res?.total === 'number' ? res.total : results.length;
    offset += limit;
    if (results.length === 0) break;
  }

  console.log(`✅ Commercetools: ${productTypes.length} product types leídos`);

  const rows = [];
  for (const pt of productTypes) {
    const ptKey = pt?.key || '';
    const ptName = pt?.name || '';
    const attrs = pt?.attributes || [];

    for (const attr of attrs) {
      const labelObj = attr?.label || {};
      const uiName =
        labelObj[locale] ||
        labelObj['es-MX'] ||
        labelObj['es'] ||
        labelObj['en'] ||
        attr?.name ||
        '';

      rows.push({
        source: 'commercetools',
        code: attr?.name || '',
        ui_name: uiName,
        locale,
        product_type_key: ptKey,
        product_type_name: ptName,
        attribute_type: attr?.type?.name || '',
        required: Boolean(attr?.isRequired),
      });
    }
  }

  console.log(`✅ Commercetools: ${rows.length} atributos exportados`);

  return rows;
}

function uniqueRows(rows) {
  const seen = new Set();
  const out = [];
  for (const row of rows) {
    const key = `${row.source}::${row.code}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}

async function main() {
  const watchdogMs = Number(process.env.EXPORT_ATTRS_TIMEOUT_MS || 120000);
  const watchdog = setTimeout(() => {
    console.error(
      `❌ Timeout: exportAttributes tardó más de ${watchdogMs}ms. ` +
        'Revisar conectividad/credenciales de SL/CT.'
    );
    process.exit(1);
  }, watchdogMs);

  const __filename = fileURLToPath(import.meta.url);
  const __dirname = dirname(__filename);
  const outDir = join(__dirname, '..', 'exports');
  mkdirSync(outDir, { recursive: true });

  console.log('📁 Output:', outDir);

  const slRows = await fetchSalesLayerAttributes();
  const ctRows = await fetchCommercetoolsAttributes();

  const slCsv = toCsv(['source', 'entity', 'code', 'ui_name'], slRows);
  writeFileSync(join(outDir, 'saleslayer_attributes.csv'), slCsv);

  const ctCsv = toCsv(
    [
      'source',
      'code',
      'ui_name',
      'locale',
      'product_type_key',
      'product_type_name',
      'attribute_type',
      'required',
    ],
    ctRows
  );
  writeFileSync(join(outDir, 'commercetools_attributes.csv'), ctCsv);

  const combined = uniqueRows([
    ...slRows.map(({ source, code, ui_name }) => ({ source, code, ui_name })),
    ...ctRows.map(({ source, code, ui_name }) => ({ source, code, ui_name })),
  ]).sort((a, b) => {
    const s = a.source.localeCompare(b.source);
    if (s !== 0) return s;
    return a.code.localeCompare(b.code);
  });

  const combinedCsv = toCsv(['source', 'code', 'ui_name'], combined);
  writeFileSync(join(outDir, 'attributes_combined.csv'), combinedCsv);

  console.log('✅ CSV generados en:', outDir);
  console.log(' - saleslayer_attributes.csv');
  console.log(' - commercetools_attributes.csv');
  console.log(' - attributes_combined.csv');

  clearTimeout(watchdog);
  process.exit(0);
}

main().catch((error) => {
  console.error('❌ Error exportando atributos:', error.message);
  process.exit(1);
});
