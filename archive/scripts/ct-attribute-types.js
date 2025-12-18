/**
 * Commercetools Attribute Types Extractor
 * 
 * Lee un CSV con nombres de atributos y consulta Commercetools para obtener
 * el tipo de cada atributo. Genera un CSV de salida con nombre y tipo.
 * 
 * Uso: node ct-attribute-types.js
 * 
 * Input: listado_atributos_ct.csv (en el mismo directorio)
 * Output: listado_atributos_ct_con_tipos.csv
 * 
 * @author CRITERIA Smart Cataloging
 * @version 1.0.0
 */

import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createCommercetoolsClient } from '../../src/services/commercetools/client.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ============================================================================
// CONFIGURACIÓN
// ============================================================================

const CONFIG = {
    inputFile: path.join(__dirname, 'listado_atributos_ct.csv'),
    outputFile: path.join(__dirname, 'listado_atributos_ct_con_tipos.csv'),
    locale: process.env.CT_LOCALE || 'es-MX'
};

// ============================================================================
// TIPOS DE CAMPOS DEL SISTEMA DE COMMERCETOOLS
// ============================================================================

const SYSTEM_FIELD_TYPES = {
    // Campos raíz del producto
    'key': 'String (system)',
    'id': 'String (system)',
    'createdAt': 'DateTime (system)',
    'lastModifiedAt': 'DateTime (system)',
    'published': 'Boolean (system)',
    'hasStagedChanges': 'Boolean (system)',
    'priceMode': 'Enum (system)',
    
    // Nombre y descripción (LocalizedString)
    'name.es-MX': 'LocalizedString (system)',
    'name.en': 'LocalizedString (system)',
    'description.es-MX': 'LocalizedString (system)',
    'slug.es-MX': 'LocalizedString (system)',
    'metaTitle.es-MX': 'LocalizedString (system)',
    'metaDescription.es-MX': 'LocalizedString (system)',
    'metaKeywords.es-MX': 'LocalizedString (system)',
    'searchKeywords.es-MX': 'SearchKeywords (system)',
    
    // Referencias
    'productType.key': 'Reference<ProductType> (system)',
    'productType.typeId': 'String (system)',
    'taxCategory.key': 'Reference<TaxCategory> (system)',
    'taxCategory.typeId': 'String (system)',
    'state.key': 'Reference<State> (system)',
    'state.typeId': 'String (system)',
    
    // Categorías
    'categories': 'Array<Reference<Category>> (system)',
    'categoryOrderHints': 'CategoryOrderHints (system)',
    
    // Variantes
    'variants.key': 'String (variant)',
    'variants.sku': 'String (variant)',
    'variants.id': 'Number (variant)',
    'variants.images.url': 'String (variant.image)',
    'variants.images.label': 'String (variant.image)',
    'variants.images.dimensions.w': 'Number (variant.image)',
    'variants.images.dimensions.h': 'Number (variant.image)',
    
    // Assets
    'variants.assets.key': 'String (variant.asset)',
    'variants.assets.name.es-MX': 'LocalizedString (variant.asset)',
    'variants.assets.description.es-MX': 'LocalizedString (variant.asset)',
    'variants.assets.sources.key': 'String (variant.asset.source)',
    'variants.assets.sources.uri': 'String (variant.asset.source)',
    'variants.assets.sources.dimensions.w': 'Number (variant.asset.source)',
    'variants.assets.sources.dimensions.h': 'Number (variant.asset.source)',
    'variants.assets.tags': 'Array<String> (variant.asset)'
};

// ============================================================================
// FUNCIONES
// ============================================================================

function parseCSV(content) {
    const lines = content.trim().split('\n');
    const header = lines[0];
    return lines.slice(1).map(line => line.trim()).filter(Boolean);
}

function csvEscape(value) {
    if (value === null || value === undefined) return '';
    const str = String(value);
    if (/[",\n\r]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

async function fetchProductTypes(ctClient) {
    console.log('📥 Obteniendo product-types de Commercetools...');
    
    const limit = 100;
    let offset = 0;
    let total = null;
    const productTypes = [];

    while (total === null || offset < total) {
        const res = await ctClient.get('/product-types', {
            limit,
            offset,
            withTotal: true
        });
        const results = res?.results || [];
        productTypes.push(...results);
        total = typeof res?.total === 'number' ? res.total : results.length;
        offset += limit;
        if (results.length === 0) break;
    }

    console.log(`✅ ${productTypes.length} product-types obtenidos`);
    return productTypes;
}

function buildAttributeMap(productTypes) {
    const attrMap = new Map();
    
    for (const pt of productTypes) {
        const ptKey = pt?.key || '';
        const attrs = pt?.attributes || [];
        
        for (const attr of attrs) {
            const name = attr?.name;
            if (!name) continue;
            
            const typeInfo = formatAttributeType(attr.type);
            const label = attr?.label?.[CONFIG.locale] || attr?.label?.['es-MX'] || attr?.label?.['en'] || name;
            
            // Si ya existe, agregar info del product-type
            if (attrMap.has(name)) {
                const existing = attrMap.get(name);
                if (!existing.productTypes.includes(ptKey)) {
                    existing.productTypes.push(ptKey);
                }
            } else {
                attrMap.set(name, {
                    name,
                    label,
                    type: typeInfo,
                    productTypes: [ptKey],
                    required: attr?.isRequired || false,
                    constraint: attr?.attributeConstraint || ''
                });
            }
        }
    }
    
    return attrMap;
}

function formatAttributeType(typeObj) {
    if (!typeObj) return 'Unknown';
    
    const typeName = typeObj.name;
    
    switch (typeName) {
        case 'text':
            return 'Text';
        case 'ltext':
            return 'LocalizedText';
        case 'enum':
            return `Enum (${(typeObj.values || []).length} values)`;
        case 'lenum':
            return `LocalizedEnum (${(typeObj.values || []).length} values)`;
        case 'number':
            return 'Number';
        case 'money':
            return 'Money';
        case 'date':
            return 'Date';
        case 'time':
            return 'Time';
        case 'datetime':
            return 'DateTime';
        case 'boolean':
            return 'Boolean';
        case 'reference':
            return `Reference<${typeObj.referenceTypeId || 'unknown'}>`;
        case 'set':
            return `Set<${formatAttributeType(typeObj.elementType)}>`;
        case 'nested':
            return `Nested<${typeObj.typeReference?.id || 'unknown'}>`;
        default:
            return typeName || 'Unknown';
    }
}

function getAttributeType(fieldName, attrMap) {
    // 1. Verificar si es un campo del sistema
    if (SYSTEM_FIELD_TYPES[fieldName]) {
        return { type: SYSTEM_FIELD_TYPES[fieldName], source: 'system' };
    }
    
    // 2. Si empieza con "attributes.", buscar en el mapa de atributos
    if (fieldName.startsWith('attributes.')) {
        let attrName = fieldName.replace('attributes.', '');
        
        // Manejar campos anidados como "sustitutos.*.key" -> "sustitutos"
        if (attrName.includes('.')) {
            const parts = attrName.split('.');
            attrName = parts[0];
            const subField = parts.slice(1).join('.');
            
            const attrInfo = attrMap.get(attrName);
            if (attrInfo) {
                return { 
                    type: `${attrInfo.type} → ${subField}`, 
                    source: 'attribute',
                    label: attrInfo.label,
                    productTypes: attrInfo.productTypes
                };
            }
        }
        
        const attrInfo = attrMap.get(attrName);
        if (attrInfo) {
            return { 
                type: attrInfo.type, 
                source: 'attribute',
                label: attrInfo.label,
                productTypes: attrInfo.productTypes
            };
        }
        
        return { type: 'Unknown (attribute not found)', source: 'attribute' };
    }
    
    // 3. Campo no reconocido
    return { type: 'Unknown', source: 'unknown' };
}

async function main() {
    console.log('╔══════════════════════════════════════════════════════════╗');
    console.log('║  COMMERCETOOLS - EXTRACTOR DE TIPOS DE ATRIBUTOS        ║');
    console.log('╚══════════════════════════════════════════════════════════╝\n');

    // Verificar archivo de entrada
    if (!fs.existsSync(CONFIG.inputFile)) {
        console.error(`❌ Archivo no encontrado: ${CONFIG.inputFile}`);
        process.exit(1);
    }

    // Leer CSV de entrada
    const csvContent = fs.readFileSync(CONFIG.inputFile, 'utf-8');
    const fields = parseCSV(csvContent);
    console.log(`📄 ${fields.length} campos leídos de ${path.basename(CONFIG.inputFile)}\n`);

    // Conectar a Commercetools y obtener product-types
    const ctClient = createCommercetoolsClient();
    const productTypes = await fetchProductTypes(ctClient);
    const attrMap = buildAttributeMap(productTypes);
    console.log(`📊 ${attrMap.size} atributos únicos encontrados en product-types\n`);

    // Procesar cada campo
    const results = [];
    for (const field of fields) {
        const typeInfo = getAttributeType(field, attrMap);
        results.push({
            field,
            type: typeInfo.type,
            source: typeInfo.source,
            label: typeInfo.label || '',
            productTypes: typeInfo.productTypes?.join(', ') || ''
        });
    }

    // Generar CSV de salida
    const headers = ['Atributo', 'Tipo', 'Fuente', 'Label_UI', 'ProductTypes'];
    const csvLines = [
        headers.join(','),
        ...results.map(r => [
            csvEscape(r.field),
            csvEscape(r.type),
            csvEscape(r.source),
            csvEscape(r.label),
            csvEscape(r.productTypes)
        ].join(','))
    ];

    fs.writeFileSync(CONFIG.outputFile, csvLines.join('\n'));

    // Resumen
    console.log('═'.repeat(60));
    console.log('📊 RESUMEN');
    console.log('═'.repeat(60));
    
    const bySource = {};
    for (const r of results) {
        bySource[r.source] = (bySource[r.source] || 0) + 1;
    }
    
    for (const [source, count] of Object.entries(bySource)) {
        console.log(`   ${source.padEnd(15)} ${count}`);
    }
    
    console.log('─'.repeat(60));
    console.log(`📄 Output: ${CONFIG.outputFile}`);
    console.log('═'.repeat(60));
    console.log('\n🎉 Completado!\n');
}

main().catch(error => {
    console.error(`\n❌ Error: ${error.message}`);
    process.exit(1);
});
