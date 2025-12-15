/**
 * Sales Layer API 2.0 - DEBUG VERSION
 * Muestra la estructura raw de la respuesta
 */

import https from 'https';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CONFIG = {
    baseUrl: 'api2.saleslayer.com',
    secretKey: process.env.SL_SECRET_KEY || 'TU_SECRET_KEY',
    outputDir: path.join(__dirname, '../output'),
};

async function apiGet(endpoint) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: CONFIG.baseUrl,
            port: 443,
            path: `/rest${endpoint}`,
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${CONFIG.secretKey}`,
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            }
        };

        console.log(`\n🔄 GET ${options.hostname}${options.path}`);

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                console.log(`   Status: ${res.statusCode}`);
                resolve({ status: res.statusCode, data, headers: res.headers });
            });
        });
        req.on('error', e => reject(e));
        req.end();
    });
}

async function main() {
    console.log('╔══════════════════════════════════════════════════════════╗');
    console.log('║  SALES LAYER API 2.0 - DEBUG MODE                        ║');
    console.log('╚══════════════════════════════════════════════════════════╝');

    if (CONFIG.secretKey === 'TU_SECRET_KEY') {
        console.error('❌ Configura SL_SECRET_KEY');
        process.exit(1);
    }

    // Crear directorio de salida
    if (!fs.existsSync(CONFIG.outputDir)) {
        fs.mkdirSync(CONFIG.outputDir, { recursive: true });
    }

    const endpoints = [
        '/info',
        '/schema', 
        '/fields',
        '/fields/products',
        '/fields/categories',
        '/fields/product_formats',
        '/lists',
        '/products',           // Probar obtener productos directamente
        '/categories',         // Probar obtener categorías
    ];

    const results = {};

    for (const endpoint of endpoints) {
        try {
            const response = await apiGet(endpoint);
            
            let parsed = null;
            try {
                parsed = JSON.parse(response.data);
            } catch (e) {
                parsed = response.data;
            }

            results[endpoint] = {
                status: response.status,
                dataType: typeof parsed,
                isArray: Array.isArray(parsed),
                keys: typeof parsed === 'object' && parsed !== null ? Object.keys(parsed) : null,
                sampleData: parsed
            };

            console.log(`   Type: ${typeof parsed}${Array.isArray(parsed) ? ' (array)' : ''}`);
            
            if (typeof parsed === 'object' && parsed !== null) {
                const keys = Object.keys(parsed);
                console.log(`   Keys: ${keys.slice(0, 10).join(', ')}${keys.length > 10 ? '...' : ''}`);
                
                // Si es array, mostrar longitud y primer elemento
                if (Array.isArray(parsed)) {
                    console.log(`   Length: ${parsed.length}`);
                    if (parsed.length > 0) {
                        console.log(`   First item keys: ${Object.keys(parsed[0]).join(', ')}`);
                    }
                }
            }

        } catch (error) {
            results[endpoint] = { error: error.message };
            console.log(`   ❌ Error: ${error.message}`);
        }
    }

    // Guardar resultados completos
    const outputPath = path.join(CONFIG.outputDir, 'saleslayer_debug.json');
    fs.writeFileSync(outputPath, JSON.stringify(results, null, 2));
    console.log(`\n✅ Debug completo guardado en: ${outputPath}`);
    
    // Mostrar resumen
    console.log('\n' + '═'.repeat(60));
    console.log('📋 RESUMEN DE ENDPOINTS');
    console.log('═'.repeat(60));
    
    for (const [endpoint, result] of Object.entries(results)) {
        if (result.error) {
            console.log(`${endpoint}: ❌ ${result.error}`);
        } else {
            const info = result.isArray 
                ? `array[${result.sampleData.length}]` 
                : `object{${result.keys?.length || 0} keys}`;
            console.log(`${endpoint}: ✅ ${result.status} - ${info}`);
        }
    }
}

main().catch(console.error);
