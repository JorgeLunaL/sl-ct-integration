/**
 * Sync Scheduler - Programador de sincronización automática
 * 
 * Ejecuta el Delta Sync cada 3 horas durante horario laboral:
 * - 9:00, 12:00, 15:00, 18:00
 * 
 * Este script se mantiene corriendo con PM2 y programa las ejecuciones.
 * 
 * Ejecutar directamente: node scripts/syncScheduler.js
 * Ejecutar con PM2: pm2 start ecosystem.config.cjs
 */

import 'dotenv/config';
import cron from 'node-cron';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { appendFileSync, existsSync, mkdirSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = join(__dirname, '..');

// Configuración
const SYNC_HOURS = [9, 12, 15, 18]; // Horas de ejecución
const TIMEZONE = 'America/Mexico_City';
const LOG_DIR = join(projectRoot, 'logs');

// Crear directorio de logs si no existe
if (!existsSync(LOG_DIR)) {
  mkdirSync(LOG_DIR, { recursive: true });
}

/**
 * Escribe en el log
 */
function log(message, level = 'INFO') {
  const timestamp = new Date().toISOString();
  const logMessage = `[${timestamp}] [${level}] ${message}`;
  
  console.log(logMessage);
  
  // También guardar en archivo
  const logFile = join(LOG_DIR, `sync-${new Date().toISOString().slice(0, 10)}.log`);
  appendFileSync(logFile, logMessage + '\n');
}

/**
 * Ejecuta el script de Delta Sync
 */
function runDeltaSync() {
  return new Promise((resolve, reject) => {
    log('🚀 Iniciando Delta Sync programado...');
    
    const startTime = Date.now();
    const syncScript = join(projectRoot, 'scripts', 'syncDelta.js');
    
    const child = spawn('node', [syncScript], {
      cwd: projectRoot,
      stdio: ['inherit', 'pipe', 'pipe'],
      env: { ...process.env }
    });
    
    let stdout = '';
    let stderr = '';
    
    child.stdout.on('data', (data) => {
      const output = data.toString();
      stdout += output;
      process.stdout.write(output);
    });
    
    child.stderr.on('data', (data) => {
      const output = data.toString();
      stderr += output;
      process.stderr.write(output);
    });
    
    child.on('close', (code) => {
      const duration = ((Date.now() - startTime) / 1000).toFixed(2);
      
      if (code === 0) {
        log(`✅ Delta Sync completado exitosamente en ${duration}s`);
        resolve({ success: true, duration, stdout });
      } else {
        log(`❌ Delta Sync falló con código ${code} después de ${duration}s`, 'ERROR');
        reject(new Error(`Exit code: ${code}\n${stderr}`));
      }
    });
    
    child.on('error', (error) => {
      log(`❌ Error ejecutando Delta Sync: ${error.message}`, 'ERROR');
      reject(error);
    });
  });
}

/**
 * Ejecuta el sync con manejo de errores
 */
async function executeSyncWithRetry(maxRetries = 3) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await runDeltaSync();
      return;
    } catch (error) {
      log(`⚠️ Intento ${attempt}/${maxRetries} falló: ${error.message}`, 'WARN');
      
      if (attempt < maxRetries) {
        const waitTime = attempt * 60000; // 1 min, 2 min, 3 min
        log(`⏳ Esperando ${waitTime / 1000}s antes de reintentar...`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
      } else {
        log(`❌ Todos los intentos fallaron`, 'ERROR');
      }
    }
  }
}

/**
 * Calcula la próxima ejecución programada
 */
function getNextScheduledRun() {
  const now = new Date();
  const currentHour = now.getHours();
  
  // Encontrar la próxima hora de ejecución
  let nextHour = SYNC_HOURS.find(h => h > currentHour);
  
  if (!nextHour) {
    // Si no hay más horas hoy, será mañana a las 9:00
    nextHour = SYNC_HOURS[0];
    now.setDate(now.getDate() + 1);
  }
  
  now.setHours(nextHour, 0, 0, 0);
  return now;
}

/**
 * Programa las ejecuciones con cron
 */
function scheduleSync() {
  // Crear expresión cron para las horas configuradas
  // Formato: minuto hora día mes díaSemana
  // Ejecutar a las 9:00, 12:00, 15:00, 18:00 de lunes a viernes
  const cronExpression = `0 ${SYNC_HOURS.join(',')} * * 1-5`;
  
  log('═'.repeat(60));
  log('🕐 SYNC SCHEDULER INICIADO');
  log('═'.repeat(60));
  log(`📅 Horarios de ejecución: ${SYNC_HOURS.map(h => `${h}:00`).join(', ')}`);
  log(`🌎 Zona horaria: ${TIMEZONE}`);
  log(`⏰ Expresión cron: ${cronExpression}`);
  log(`📍 Próxima ejecución: ${getNextScheduledRun().toLocaleString()}`);
  log('═'.repeat(60));
  
  // Programar con node-cron
  const task = cron.schedule(cronExpression, async () => {
    log('═'.repeat(60));
    log('⏰ Ejecución programada iniciada');
    log('═'.repeat(60));
    
    await executeSyncWithRetry();
    
    log(`📍 Próxima ejecución: ${getNextScheduledRun().toLocaleString()}`);
  }, {
    scheduled: true,
    timezone: TIMEZONE
  });
  
  log('✅ Scheduler activo y esperando...');
  log('   (Presiona Ctrl+C para detener)\n');
  
  // Manejar señales de terminación
  process.on('SIGINT', () => {
    log('🛑 Recibida señal SIGINT, deteniendo scheduler...');
    task.stop();
    process.exit(0);
  });
  
  process.on('SIGTERM', () => {
    log('🛑 Recibida señal SIGTERM, deteniendo scheduler...');
    task.stop();
    process.exit(0);
  });
}

/**
 * Ejecuta sync inmediatamente (para pruebas)
 */
async function runNow() {
  log('🚀 Ejecución manual iniciada');
  await executeSyncWithRetry();
}

// Verificar argumentos
const args = process.argv.slice(2);

if (args.includes('--run-now')) {
  // Ejecutar inmediatamente
  runNow().then(() => process.exit(0)).catch(() => process.exit(1));
} else {
  // Iniciar scheduler
  scheduleSync();
}
