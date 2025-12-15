/**
 * Sales Layer API 2.0 (OData v4) - Product Attributes Extractor
 * 
 * Extrae todos los atributos de producto de una instancia Sales Layer
 * usando la API REST 2.0 basada en OData v4.01
 * 
 * Documentación: https://docs.api.saleslayer.com/
 * 
 * Headers requeridos:
 * - X-API-KEY: Tu API key de Sales Layer
 * - Accept-Language: Idioma preferido (opcional)
 * 
 * Uso: SL_SECRET_KEY="tu-api-key" node saleslayer-attributes-extractor.js
 * 
 * @author CRITERIA Smart Cataloging
 * @version 2.2.0
 */

import https from 'https';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ============================================================================
// CONFIGURACIÓN
// ============================================================================

const CONFIG = {
    baseUrl: 'api2.saleslayer.com',
    basePath: '/rest/Catalog',
    apiKey: process.env.SL_SECRET_KEY || 'TU_API_KEY',
    language: 'es',  // Idioma para campos multilingües
    outputDir: path.join(__dirname, '../output'),
    outputFile: 'saleslayer_attributes.json',
    verbose: true
};

// ============================================================================
// SALES LAYER API 2.0 CLIENT
// ============================================================================

class SalesLayerAPI {
    constructor(apiKey) {
        this.apiKey = apiKey;
    }

    /**
     * Headers según documentación oficial:
     * https://docs.api.saleslayer.com/articles/headers
     */
    getHeaders() {
        return {
            'X-API-KEY': this.apiKey,
            'Accept-Language': CONFIG.language,
            'Accept': 'application/json',
            'Content-Type': 'application/json'
        };
    }

    async get(endpoint) {
        return new Promise((resolve, reject) => {
            const fullPath = `${CONFIG.basePath}${endpoint}`;
            
            const options = {
                hostname: CONFIG.baseUrl,
                port: 443,
                path: fullPath,
                method: 'GET',
                headers: this.getHeaders()
            };

            if (CONFIG.verbose) {
                console.log(`🔄 GET https://${CONFIG.baseUrl}${fullPath}`);
            }

            const req = https.request(options, (res) => {
                let data = '';
                res.on('data', chunk => data += chunk);
                res.on('end', () => {
                    if (CONFIG.verbose) {
                        console.log(`   Status: ${res.statusCode}`);
                    }
                    
                    if (res.statusCode >= 400) {
                        reject(new Error(`API Error (${res.statusCode}): ${data.substring(0, 300)}`));
                        return;
                    }
                    
                    try {
                        const parsed = data ? JSON.parse(data) : {};
                        resolve({ status: res.statusCode, data: parsed, raw: data });
                    } catch (e) {
                        // Puede ser XML (metadata OData) u otro formato
                        resolve({ status: res.statusCode, data: null, raw: data });
                    }
                });
            });

            req.on('error', e => reject(new Error(`Request Error: ${e.message}`)));
            req.end();
        });
    }

    // Endpoints según documentación
    async getProductsMetadata() {
        return this.get('/Products/$metadata');
    }

    async getCategoriesMetadata() {
        return this.get('/Categories/$metadata');
    }

    async getVariantsMetadata() {
        return this.get('/Variants/$metadata');
    }

    async getCustomEntitiesMetadata() {
        return this.get('/CustomEntities/$metadata');
    }

    async getProductsSample() {
        return this.get('/Products?$top=1');
    }

    async getCategoriesSample() {
        return this.get('/Categories?$top=1');
    }

    async getVariantsSample() {
        return this.get('/Variants?$top=1');
    }
}

// ============================================================================
// ATTRIBUTE EXTRACTOR
// ============================================================================

class AttributeExtractor {
    constructor(api) {
        this.api = api;
        this.attributes = {
            products: [],
            categories: [],
            variants: [],
            customEntities: [],
            rawMetadata: {},
            metadata: {}
        };
    }

    log(message, type = 'info') {
        if (!CONFIG.verbose) return;
        const prefix = { info: '📋', success: '✅', warning: '⚠️', error: '❌', fetch: '🔄' }[type] || '📋';
        console.log(`${prefix} ${message}`);
    }

    async extract() {
        this.log('Iniciando extracción de atributos de Sales Layer API 2.0...');
        
        try {
            // 1. Metadata de Productos
            this.log('Obteniendo metadata de Products...', 'fetch');
            try {
                const prodMeta = await this.api.getProductsMetadata();
                this.attributes.rawMetadata.products = prodMeta.raw;
                if (prodMeta.data?.value) {
                    this.processJsonSchemaMetadata(prodMeta.data.value, 'product');
                }
                this.log(`Products metadata obtenido`, 'success');
            } catch (e) {
                this.log(`Products metadata: ${e.message}`, 'warning');
            }

            // 2. Metadata de Categorías
            this.log('Obteniendo metadata de Categories...', 'fetch');
            try {
                const catMeta = await this.api.getCategoriesMetadata();
                this.attributes.rawMetadata.categories = catMeta.raw;
                if (catMeta.data?.value) {
                    this.processJsonSchemaMetadata(catMeta.data.value, 'category');
                }
                this.log(`Categories metadata obtenido`, 'success');
            } catch (e) {
                this.log(`Categories metadata: ${e.message}`, 'warning');
            }

            // 3. Metadata de Variantes
            this.log('Obteniendo metadata de Variants...', 'fetch');
            try {
                const varMeta = await this.api.getVariantsMetadata();
                this.attributes.rawMetadata.variants = varMeta.raw;
                if (varMeta.data?.value) {
                    this.processJsonSchemaMetadata(varMeta.data.value, 'variant');
                }
                this.log(`Variants metadata obtenido`, 'success');
            } catch (e) {
                this.log(`Variants metadata: ${e.message}`, 'warning');
            }

            // 4. Metadata de Custom Entities
            this.log('Obteniendo metadata de CustomEntities...', 'fetch');
            try {
                const customMeta = await this.api.getCustomEntitiesMetadata();
                this.attributes.rawMetadata.customEntities = customMeta.raw;
                if (customMeta.data?.value) {
                    this.processJsonSchemaMetadata(customMeta.data.value, 'customEntity');
                }
                this.log(`CustomEntities metadata obtenido`, 'success');
            } catch (e) {
                this.log(`CustomEntities metadata: ${e.message}`, 'warning');
            }

            // 5. Si no hay metadata JSON, inferir de samples
            if (this.getTotalAttributes() === 0) {
                this.log('No se obtuvo metadata estructurado, infiriendo de samples...', 'warning');
                await this.inferFromSamples();
            }

            // Metadata del proceso
            this.attributes.metadata = {
                extractionDate: new Date().toISOString(),
                apiVersion: '2.0 (OData v4.01)',
                baseUrl: `https://${CONFIG.baseUrl}${CONFIG.basePath}`,
                language: CONFIG.language
            };

            this.log(`Extracción completada: ${this.getTotalAttributes()} atributos`, 'success');
            return this.attributes;

        } catch (error) {
            this.log(`Error: ${error.message}`, 'error');
            throw error;
        }
    }

    processJsonSchemaMetadata(schemas, entityType) {
        if (!Array.isArray(schemas)) schemas = [schemas];

        for (const schema of schemas) {
            if (schema.properties) {
                for (const [propName, propDef] of Object.entries(schema.properties)) {
                    const field = this.parseJsonSchemaProperty(propName, propDef, entityType);
                    if (field) this.addField(field, entityType);
                }
            }
        }
    }

    parseJsonSchemaProperty(name, definition, entityType) {
        if (!definition) return null;

        let dataType = 'string';
        if (definition.type) {
            const typeVal = Array.isArray(definition.type) 
                ? definition.type.find(t => t !== 'null') || 'string'
                : definition.type;
            dataType = this.mapJsonSchemaType(typeVal, definition);
        }

        const isSystemField = name.endsWith('_id') || 
                             name.endsWith('_stat') ||
                             name === 'ID' ||
                             name.startsWith('__');

        return {
            code: name,
            label: definition.title || name,
            description: definition.description || null,
            dataType: dataType,
            entityType: entityType,
            isSystemField: isSystemField,
            config: {
                required: definition.required || false,
                nullable: Array.isArray(definition.type) && definition.type.includes('null'),
                enum: definition.enum || null,
                default: definition.default || null,
                format: definition.format || null,
                customType: definition['x-custom-type'] || null
            },
            raw: definition
        };
    }

    mapJsonSchemaType(jsonType, definition) {
        if (definition['x-custom-type']) {
            const customType = definition['x-custom-type'];
            if (customType === 'reference') return 'reference';
            if (customType === 'image' || customType === 'file') return customType;
            if (customType === 'gallery') return 'image_gallery';
        }

        if (jsonType === 'object' && definition.properties) {
            if (definition.properties.reference && definition.properties.status) {
                return 'media';
            }
            return 'object';
        }

        if (definition.enum) return 'list';

        const typeMap = {
            'string': 'string',
            'integer': 'integer',
            'number': 'decimal',
            'boolean': 'boolean',
            'array': 'array',
            'object': 'object'
        };

        if (definition.format) {
            if (definition.format === 'date-time') return 'datetime';
            if (definition.format === 'date') return 'date';
            if (definition.format === 'uri') return 'url';
        }

        return typeMap[jsonType] || 'string';
    }

    async inferFromSamples() {
        // Productos
        try {
            const prodSample = await this.api.getProductsSample();
            if (prodSample.data?.value?.[0]) {
                this.inferFieldsFromSample(prodSample.data.value[0], 'product');
                this.log(`Inferidos ${this.attributes.products.length} campos de producto`, 'success');
            }
        } catch (e) {
            this.log(`No se pudo obtener sample de productos: ${e.message}`, 'warning');
        }

        // Categorías
        try {
            const catSample = await this.api.getCategoriesSample();
            if (catSample.data?.value?.[0]) {
                this.inferFieldsFromSample(catSample.data.value[0], 'category');
                this.log(`Inferidos ${this.attributes.categories.length} campos de categoría`, 'success');
            }
        } catch (e) {
            this.log(`No se pudo obtener sample de categorías: ${e.message}`, 'warning');
        }

        // Variantes
        try {
            const varSample = await this.api.getVariantsSample();
            if (varSample.data?.value?.[0]) {
                this.inferFieldsFromSample(varSample.data.value[0], 'variant');
                this.log(`Inferidos ${this.attributes.variants.length} campos de variante`, 'success');
            }
        } catch (e) {
            this.log(`No se pudo obtener sample de variantes: ${e.message}`, 'warning');
        }
    }

    inferFieldsFromSample(sample, entityType) {
        for (const [key, value] of Object.entries(sample)) {
            if (key.startsWith('@')) continue;

            const field = {
                code: key,
                label: key,
                dataType: this.inferTypeFromValue(value),
                entityType: entityType,
                isSystemField: key.endsWith('_id') || key.endsWith('_stat'),
                config: { inferredFrom: 'sample' },
                sampleValue: typeof value === 'object' 
                    ? JSON.stringify(value).substring(0, 100) 
                    : String(value).substring(0, 100)
            };

            this.addField(field, entityType);
        }
    }

    inferTypeFromValue(value) {
        if (value === null) return 'string';
        if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'decimal';
        if (typeof value === 'boolean') return 'boolean';
        if (typeof value === 'object') {
            if (Array.isArray(value)) return 'array';
            if (value.en || value.es || value.fr || value.de) return 'multilingual';
            if (value.reference && value.status) return 'media';
            return 'object';
        }
        if (typeof value === 'string') {
            if (/^\d{4}-\d{2}-\d{2}T/.test(value)) return 'datetime';
            if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'date';
            if (/^https?:\/\//.test(value)) return 'url';
        }
        return 'string';
    }

    addField(field, entityType) {
        if (!field) return;
        
        const targetArray = entityType === 'product' ? this.attributes.products :
                           entityType === 'category' ? this.attributes.categories :
                           entityType === 'variant' ? this.attributes.variants :
                           this.attributes.customEntities;
        
        if (!targetArray.find(f => f.code === field.code)) {
            targetArray.push(field);
        }
    }

    getTotalAttributes() {
        return this.attributes.products.length + 
               this.attributes.categories.length + 
               this.attributes.variants.length +
               this.attributes.customEntities.length;
    }
}

// ============================================================================
// OUTPUT HANDLER
// ============================================================================

class OutputHandler {
    async save(attributes) {
        if (!fs.existsSync(CONFIG.outputDir)) {
            fs.mkdirSync(CONFIG.outputDir, { recursive: true });
        }

        // JSON principal
        const jsonPath = path.join(CONFIG.outputDir, CONFIG.outputFile);
        fs.writeFileSync(jsonPath, JSON.stringify(attributes, null, 2));
        console.log(`\n✅ JSON guardado: ${jsonPath}`);

        // CSV
        await this.saveCSV(attributes);

        // Raw metadata
        if (Object.keys(attributes.rawMetadata).length > 0) {
            const rawPath = path.join(CONFIG.outputDir, 'saleslayer_raw_metadata.json');
            fs.writeFileSync(rawPath, JSON.stringify(attributes.rawMetadata, null, 2));
            console.log(`✅ Raw metadata: ${rawPath}`);
        }

        this.printSummary(attributes);
    }

    async saveCSV(attributes) {
        const allFields = [
            ...attributes.products.map(f => ({ ...f, entity: 'product' })),
            ...attributes.categories.map(f => ({ ...f, entity: 'category' })),
            ...attributes.variants.map(f => ({ ...f, entity: 'variant' })),
            ...attributes.customEntities.map(f => ({ ...f, entity: 'customEntity' }))
        ];

        if (allFields.length === 0) return;

        const headers = ['entity', 'code', 'label', 'dataType', 'isSystemField', 'nullable', 'hasEnum', 'customType'];
        const rows = allFields.map(f => [
            f.entity,
            f.code,
            f.label || '',
            f.dataType || '',
            f.isSystemField ? 'YES' : 'NO',
            f.config?.nullable ? 'YES' : 'NO',
            f.config?.enum ? 'YES' : 'NO',
            f.config?.customType || ''
        ]);

        const csvContent = [
            headers.join(','),
            ...rows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        ].join('\n');

        const csvPath = path.join(CONFIG.outputDir, 'saleslayer_attributes.csv');
        fs.writeFileSync(csvPath, csvContent);
        console.log(`✅ CSV guardado: ${csvPath}`);
    }

    printSummary(attributes) {
        console.log('\n' + '═'.repeat(60));
        console.log('📊 RESUMEN - SALES LAYER API 2.0');
        console.log('═'.repeat(60));
        console.log(`📅 ${attributes.metadata.extractionDate}`);
        console.log(`🔗 ${attributes.metadata.baseUrl}`);
        console.log(`🌐 Idioma: ${attributes.metadata.language}`);
        console.log('─'.repeat(60));
        console.log(`📦 Productos:        ${attributes.products.length}`);
        console.log(`📂 Categorías:       ${attributes.categories.length}`);
        console.log(`🔄 Variantes:        ${attributes.variants.length}`);
        console.log(`📋 Custom Entities:  ${attributes.customEntities.length}`);
        console.log('─'.repeat(60));
        const total = attributes.products.length + attributes.categories.length + 
                     attributes.variants.length + attributes.customEntities.length;
        console.log(`📊 TOTAL:            ${total}`);
        console.log('═'.repeat(60));

        const allFields = [...attributes.products, ...attributes.categories, 
                          ...attributes.variants, ...attributes.customEntities];
        if (allFields.length > 0) {
            const typeCount = {};
            allFields.forEach(f => {
                typeCount[f.dataType] = (typeCount[f.dataType] || 0) + 1;
            });
            console.log('\n📈 Por tipo de dato:');
            Object.entries(typeCount)
                .sort((a, b) => b[1] - a[1])
                .forEach(([type, count]) => {
                    console.log(`   ${type.padEnd(15)} ${count}`);
                });
        }
        console.log('');
    }
}

// ============================================================================
// MAIN
// ============================================================================

async function main() {
    console.log('╔══════════════════════════════════════════════════════════╗');
    console.log('║  SALES LAYER API 2.0 - EXTRACTOR DE ATRIBUTOS           ║');
    console.log('║  CRITERIA Smart Cataloging                               ║');
    console.log('╚══════════════════════════════════════════════════════════╝\n');

    if (CONFIG.apiKey === 'TU_API_KEY') {
        console.error('❌ Configura tu API Key:');
        console.error('   export SL_SECRET_KEY="tu-api-key"');
        process.exit(1);
    }

    console.log(`🔑 API Key: ${CONFIG.apiKey.substring(0, 30)}...`);
    console.log(`🌐 Idioma: ${CONFIG.language}\n`);

    try {
        const api = new SalesLayerAPI(CONFIG.apiKey);
        const extractor = new AttributeExtractor(api);
        const attributes = await extractor.extract();
        
        const output = new OutputHandler();
        await output.save(attributes);
        
        console.log('🎉 Completado!\n');
    } catch (error) {
        console.error(`\n❌ ${error.message}`);
        process.exit(1);
    }
}

main();
