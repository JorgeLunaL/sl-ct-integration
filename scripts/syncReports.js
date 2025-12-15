/**
 * Sync Reports - Visor de reportes de sincronización
 * 
 * Muestra estadísticas y reportes de las sincronizaciones realizadas.
 * 
 * Uso:
 *   node scripts/syncReports.js                  - Resumen de hoy
 *   node scripts/syncReports.js --date 2025-01-15  - Reportes de fecha específica
 *   node scripts/syncReports.js --last 10        - Últimos 10 reportes
 *   node scripts/syncReports.js --errors         - Solo errores
 *   node scripts/syncReports.js --summary        - Resumen semanal
 */

import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { readFileSync, readdirSync, existsSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = join(__dirname, '..');
const LOG_DIR = join(projectRoot, 'logs');

/**
 * Parsea argumentos
 */
function parseArgs() {
  const args = process.argv.slice(2);
  const options = {
    date: new Date().toISOString().slice(0, 10),
    last: null,
    errors: false,
    summary: false
  };
  
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--date' && args[i + 1]) {
      options.date = args[i + 1];
      i++;
    } else if (args[i] === '--last' && args[i + 1]) {
      options.last = parseInt(args[i + 1]);
      i++;
    } else if (args[i] === '--errors') {
      options.errors = true;
    } else if (args[i] === '--summary') {
      options.summary = true;
    }
  }
  
  return options;
}

/**
 * Lee reportes de un archivo
 */
function readReports(date) {
  const reportFile = join(LOG_DIR, `reports-${date}.json`);
  
  if (!existsSync(reportFile)) {
    return [];
  }
  
  const content = readFileSync(reportFile, 'utf-8');
  const lines = content.trim().split('\n');
  
  return lines.map(line => {
    try {
      return JSON.parse(line);
    } catch {
      return null;
    }
  }).filter(Boolean);
}

/**
 * Obtiene todos los archivos de reportes
 */
function getAllReportFiles() {
  if (!existsSync(LOG_DIR)) {
    return [];
  }
  
  return readdirSync(LOG_DIR)
    .filter(f => f.startsWith('reports-') && f.endsWith('.json'))
    .sort()
    .reverse();
}

/**
 * Muestra resumen de un día
 */
function showDayReport(date) {
  const reports = readReports(date);
  
  console.log('\n📊 REPORTES DE SINCRONIZACIÓN');
  console.log('═'.repeat(60));
  console.log(`📅 Fecha: ${date}`);
  console.log(`📋 Total de sincronizaciones: ${reports.length}`);
  console.log('═'.repeat(60));
  
  if (reports.length === 0) {
    console.log('\n⚠️ No hay reportes para esta fecha\n');
    return;
  }
  
  // Estadísticas agregadas
  let totalCreated = 0;
  let totalUpdated = 0;
  let totalErrors = 0;
  let totalDuration = 0;
  
  reports.forEach((report, i) => {
    if (report.message === 'sync_report') {
      const r = report;
      totalCreated += r.results?.created || 0;
      totalUpdated += r.results?.updated || 0;
      totalErrors += r.results?.errors || 0;
      totalDuration += r.durationMs || 0;
    }
  });
  
  console.log('\n📈 ESTADÍSTICAS DEL DÍA');
  console.log('─'.repeat(40));
  console.log(`   ✅ Total creados:     ${totalCreated}`);
  console.log(`   🔄 Total actualizados: ${totalUpdated}`);
  console.log(`   ❌ Total errores:      ${totalErrors}`);
  console.log(`   ⏱️  Tiempo total:       ${(totalDuration / 1000).toFixed(1)}s`);
  
  console.log('\n📋 DETALLE DE SINCRONIZACIONES');
  console.log('─'.repeat(40));
  
  reports.forEach((report, i) => {
    if (report.message === 'sync_report') {
      const time = new Date(report.timestamp).toLocaleTimeString();
      const status = report.success ? '✅' : '❌';
      const results = report.results || {};
      
      console.log(`\n   ${i + 1}. ${status} ${time} (${report.duration})`);
      console.log(`      Tipo: ${report.type}`);
      console.log(`      Creados: ${results.created || 0} | Actualizados: ${results.updated || 0} | Errores: ${results.errors || 0}`);
      
      if (report.errorDetails && report.errorDetails.length > 0) {
        console.log('      Errores:');
        report.errorDetails.slice(0, 3).forEach(err => {
          console.log(`        - ${err.key || err.sku}: ${err.error?.substring(0, 50)}`);
        });
        if (report.errorDetails.length > 3) {
          console.log(`        ... y ${report.errorDetails.length - 3} más`);
        }
      }
    }
  });
  
  console.log('\n');
}

/**
 * Muestra últimos N reportes
 */
function showLastReports(n) {
  console.log('\n📊 ÚLTIMOS REPORTES DE SINCRONIZACIÓN');
  console.log('═'.repeat(60));
  
  const files = getAllReportFiles();
  let count = 0;
  
  for (const file of files) {
    if (count >= n) break;
    
    const date = file.replace('reports-', '').replace('.json', '');
    const reports = readReports(date);
    
    for (const report of reports.reverse()) {
      if (count >= n) break;
      
      if (report.message === 'sync_report') {
        const datetime = new Date(report.timestamp).toLocaleString();
        const status = report.success ? '✅' : '❌';
        const results = report.results || {};
        
        console.log(`\n${status} ${datetime}`);
        console.log(`   Tipo: ${report.type} | Duración: ${report.duration}`);
        console.log(`   Creados: ${results.created || 0} | Actualizados: ${results.updated || 0} | Errores: ${results.errors || 0}`);
        
        count++;
      }
    }
  }
  
  if (count === 0) {
    console.log('\n⚠️ No hay reportes disponibles\n');
  } else {
    console.log('\n');
  }
}

/**
 * Muestra solo errores
 */
function showErrors() {
  console.log('\n❌ ERRORES DE SINCRONIZACIÓN');
  console.log('═'.repeat(60));
  
  const files = getAllReportFiles().slice(0, 7); // Última semana
  let errorCount = 0;
  
  for (const file of files) {
    const date = file.replace('reports-', '').replace('.json', '');
    const reports = readReports(date);
    
    for (const report of reports) {
      if (report.message === 'sync_report' && report.errorDetails?.length > 0) {
        const datetime = new Date(report.timestamp).toLocaleString();
        
        console.log(`\n📅 ${datetime}`);
        console.log(`   Sync ID: ${report.syncId}`);
        
        report.errorDetails.forEach(err => {
          console.log(`   ❌ ${err.key || err.sku}: ${err.error}`);
          errorCount++;
        });
      }
    }
  }
  
  if (errorCount === 0) {
    console.log('\n✅ No hay errores en la última semana\n');
  } else {
    console.log(`\n📊 Total de errores: ${errorCount}\n`);
  }
}

/**
 * Muestra resumen semanal
 */
function showWeeklySummary() {
  console.log('\n📊 RESUMEN SEMANAL');
  console.log('═'.repeat(60));
  
  const files = getAllReportFiles().slice(0, 7);
  
  let totalSyncs = 0;
  let totalCreated = 0;
  let totalUpdated = 0;
  let totalErrors = 0;
  let successfulSyncs = 0;
  
  const dailyStats = {};
  
  for (const file of files) {
    const date = file.replace('reports-', '').replace('.json', '');
    const reports = readReports(date);
    
    dailyStats[date] = { syncs: 0, created: 0, updated: 0, errors: 0 };
    
    for (const report of reports) {
      if (report.message === 'sync_report') {
        const results = report.results || {};
        
        totalSyncs++;
        totalCreated += results.created || 0;
        totalUpdated += results.updated || 0;
        totalErrors += results.errors || 0;
        
        if (report.success) successfulSyncs++;
        
        dailyStats[date].syncs++;
        dailyStats[date].created += results.created || 0;
        dailyStats[date].updated += results.updated || 0;
        dailyStats[date].errors += results.errors || 0;
      }
    }
  }
  
  console.log('\n📈 TOTALES DE LA SEMANA');
  console.log('─'.repeat(40));
  console.log(`   📋 Sincronizaciones: ${totalSyncs} (${successfulSyncs} exitosas)`);
  console.log(`   ✅ Creados:          ${totalCreated}`);
  console.log(`   🔄 Actualizados:     ${totalUpdated}`);
  console.log(`   ❌ Errores:          ${totalErrors}`);
  console.log(`   📊 Tasa de éxito:    ${totalSyncs > 0 ? ((successfulSyncs / totalSyncs) * 100).toFixed(1) : 0}%`);
  
  console.log('\n📅 POR DÍA');
  console.log('─'.repeat(40));
  
  Object.entries(dailyStats).sort().reverse().forEach(([date, stats]) => {
    if (stats.syncs > 0) {
      console.log(`   ${date}: ${stats.syncs} syncs | +${stats.created} | ~${stats.updated} | ❌${stats.errors}`);
    }
  });
  
  console.log('\n');
}

// Main
const options = parseArgs();

if (options.summary) {
  showWeeklySummary();
} else if (options.errors) {
  showErrors();
} else if (options.last) {
  showLastReports(options.last);
} else {
  showDayReport(options.date);
}
