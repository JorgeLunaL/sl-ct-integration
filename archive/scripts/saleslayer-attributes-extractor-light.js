/**
 * Sales Layer API 2.0 - Product Attributes Extractor (Light Version)
 * 
 * Versión simplificada que extrae atributos de producto y genera un CSV
 * con solo dos columnas: nombre en UI (label) y name code (code).
 * 
 * Uso: node saleslayer-attributes-extractor-light.js
 * 
 * Requiere archivo .env en la raíz del proyecto con SL_SECRET_KEY
 * 
 * @author CRITERIA Smart Cataloging
 * @version 1.0.0
 */

import 'dotenv/config';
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
    language: 'es',
    outputDir: path.join(__dirname, '../output'),
    outputFile: 'saleslayer_attributes_light.csv'
};

// ============================================================================
// SALES LAYER API CLIENT
// ============================================================================

class SalesLayerAPI {
    constructor(apiKey) {
        this.apiKey = apiKey;
    }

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

            console.log(`🔄 GET https://${CONFIG.baseUrl}${fullPath}`);

            const req = https.request(options, (res) => {
                let data = '';
                res.on('data', chunk => data += chunk);
                res.on('end', () => {
                    if (res.statusCode >= 400) {
                        reject(new Error(`API Error (${res.statusCode}): ${data.substring(0, 300)}`));
                        return;
                    }
                    
                    try {
                        const parsed = data ? JSON.parse(data) : {};
                        resolve({ status: res.statusCode, data: parsed });
                    } catch (e) {
                        resolve({ status: res.statusCode, data: null, raw: data });
                    }
                });
            });

            req.on('error', e => reject(new Error(`Request Error: ${e.message}`)));
            req.end();
        });
    }

    async getProductsMetadata() {
        return this.get('/Products/$metadata');
    }

    async getProductsSample() {
        return this.get('/Products?$top=1');
    }
}

// ============================================================================
// ATTRIBUTE EXTRACTOR (LIGHT)
// ============================================================================

class AttributeExtractorLight {
    constructor(api) {
        this.api = api;
        this.attributes = [];
    }

    async extract() {
        console.log('📋 Extrayendo atributos de productos...\n');
        
        try {
            // 1. Intentar obtener metadata
            try {
                const prodMeta = await this.api.getProductsMetadata();
                if (prodMeta.data?.value) {
                    this.processMetadata(prodMeta.data.value);
                    console.log(`✅ Metadata obtenido: ${this.attributes.length} atributos\n`);
                }
            } catch (e) {
                console.log(`⚠️ Metadata no disponible: ${e.message}`);
            }

            // 2. Si no hay metadata, inferir de sample
            if (this.attributes.length === 0) {
                console.log('🔄 Infiriendo atributos de sample...');
                const prodSample = await this.api.getProductsSample();
                if (prodSample.data?.value?.[0]) {
                    this.inferFromSample(prodSample.data.value[0]);
                    console.log(`✅ Inferidos ${this.attributes.length} atributos de sample\n`);
                }
            }

            return this.attributes;

        } catch (error) {
            console.error(`❌ Error: ${error.message}`);
            throw error;
        }
    }

    processMetadata(schemas) {
        if (!Array.isArray(schemas)) schemas = [schemas];

        for (const schema of schemas) {
            if (schema.properties) {
                for (const [code, definition] of Object.entries(schema.properties)) {
                    const label = definition.title || code;
                    this.addAttribute(code, label);
                }
            }
        }
    }

    inferFromSample(sample) {
        for (const key of Object.keys(sample)) {
            if (!key.startsWith('@')) {
                this.addAttribute(key, key);
            }
        }
    }

    addAttribute(code, label) {
        if (!this.attributes.find(a => a.code === code)) {
            this.attributes.push({ code, label });
        }
    }
}

// ============================================================================
// OUTPUT - CSV SIMPLE
// ============================================================================

function saveCSV(attributes) {
    if (!fs.existsSync(CONFIG.outputDir)) {
        fs.mkdirSync(CONFIG.outputDir, { recursive: true });
    }

    const csvContent = [
        'label,code',
        ...attributes.map(a => `"${a.label.replace(/"/g, '""')}","${a.code.replace(/"/g, '""')}"`)
    ].join('\n');

    const csvPath = path.join(CONFIG.outputDir, CONFIG.outputFile);
    fs.writeFileSync(csvPath, csvContent);
    
    return csvPath;
}

// ============================================================================
// MAIN
// ============================================================================

async function main() {
    console.log('╔══════════════════════════════════════════════════════════╗');
    console.log('║  SALES LAYER - EXTRACTOR DE ATRIBUTOS (LIGHT)           ║');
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
        const extractor = new AttributeExtractorLight(api);
        const attributes = await extractor.extract();
        
        if (attributes.length === 0) {
            console.log('⚠️ No se encontraron atributos');
            process.exit(1);
        }

        const csvPath = saveCSV(attributes);
        
        console.log('═'.repeat(50));
        console.log(`📊 Total atributos: ${attributes.length}`);
        console.log(`📄 CSV guardado: ${csvPath}`);
        console.log('═'.repeat(50));
        console.log('\n🎉 Completado!\n');
        
    } catch (error) {
        console.error(`\n❌ ${error.message}`);
        process.exit(1);
    }
}

main();
