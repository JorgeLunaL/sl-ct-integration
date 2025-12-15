/**
 * Logger - Sistema de logging estructurado
 *
 * Usa Winston para logging con:
 * - Rotación diaria de archivos
 * - Diferentes niveles (error, warn, info, debug)
 * - Formato JSON para análisis
 * - Consola colorizada para desarrollo
 *
 * @module utils/logger
 */

import winston from 'winston';
import 'winston-daily-rotate-file';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { existsSync, mkdirSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = join(__dirname, '..');
const LOG_DIR = join(projectRoot, 'logs');

// Crear directorio de logs si no existe
if (!existsSync(LOG_DIR)) {
  mkdirSync(LOG_DIR, { recursive: true });
}

// Formato personalizado para consola
const consoleFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.colorize(),
  winston.format.printf(({ timestamp, level, message, ...meta }) => {
    let msg = `${timestamp} [${level}]: ${message}`;
    if (Object.keys(meta).length > 0) {
      msg += ` ${JSON.stringify(meta)}`;
    }
    return msg;
  })
);

// Formato JSON para archivos
const fileFormat = winston.format.combine(
  winston.format.timestamp(),
  winston.format.errors({ stack: true }),
  winston.format.json()
);

// Transporte para archivo de errores
const errorFileTransport = new winston.transports.DailyRotateFile({
  filename: join(LOG_DIR, 'error-%DATE%.log'),
  datePattern: 'YYYY-MM-DD',
  level: 'error',
  maxSize: '20m',
  maxFiles: '30d',
  format: fileFormat,
});

// Transporte para todos los logs
const combinedFileTransport = new winston.transports.DailyRotateFile({
  filename: join(LOG_DIR, 'sync-%DATE%.log'),
  datePattern: 'YYYY-MM-DD',
  maxSize: '20m',
  maxFiles: '30d',
  format: fileFormat,
});

// Transporte para sync reports (JSON estructurado)
const reportFileTransport = new winston.transports.DailyRotateFile({
  filename: join(LOG_DIR, 'reports-%DATE%.json'),
  datePattern: 'YYYY-MM-DD',
  maxSize: '20m',
  maxFiles: '90d',
  format: fileFormat,
});

// Crear logger
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  defaultMeta: { service: 'sl-ct-sync' },
  transports: [errorFileTransport, combinedFileTransport],
});

// Agregar consola en desarrollo
if (process.env.NODE_ENV !== 'production') {
  logger.add(
    new winston.transports.Console({
      format: consoleFormat,
    })
  );
}

// Logger específico para reportes
const reportLogger = winston.createLogger({
  level: 'info',
  format: fileFormat,
  transports: [reportFileTransport],
});

/**
 * Crea un logger con contexto específico
 *
 * @param {string} context - Nombre del contexto (ej: 'SalesLayer', 'Commercetools')
 * @returns {Object} Logger con contexto
 */
export function createContextLogger(context) {
  return {
    info: (message, meta = {}) => logger.info(message, { context, ...meta }),
    warn: (message, meta = {}) => logger.warn(message, { context, ...meta }),
    error: (message, meta = {}) => logger.error(message, { context, ...meta }),
    debug: (message, meta = {}) => logger.debug(message, { context, ...meta }),
  };
}

/**
 * Registra el inicio de una sincronización
 *
 * @param {string} type - Tipo de sync (delta, full, golden)
 * @param {Object} options - Opciones del sync
 * @returns {Object} Objeto de tracking para finalizar el reporte
 */
export function startSyncReport(type, options = {}) {
  const syncId = `sync-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  const startTime = new Date();

  logger.info('Sincronización iniciada', {
    syncId,
    type,
    options,
    startTime: startTime.toISOString(),
  });

  return {
    syncId,
    type,
    startTime,
    options,
  };
}

/**
 * Registra el fin de una sincronización
 *
 * @param {Object} tracker - Objeto retornado por startSyncReport
 * @param {Object} results - Resultados de la sincronización
 */
export function endSyncReport(tracker, results) {
  const endTime = new Date();
  const duration = (endTime - tracker.startTime) / 1000;

  const report = {
    syncId: tracker.syncId,
    type: tracker.type,
    startTime: tracker.startTime.toISOString(),
    endTime: endTime.toISOString(),
    duration: `${duration.toFixed(2)}s`,
    durationMs: endTime - tracker.startTime,
    options: tracker.options,
    results: {
      total: results.total || 0,
      created: results.created || 0,
      updated: results.updated || 0,
      unchanged: results.unchanged || 0,
      skipped: results.skipped || 0,
      errors: results.errors || 0,
    },
    success: (results.errors || 0) === 0,
    errorDetails: results.errorDetails || [],
  };

  // Log principal
  const level = report.success ? 'info' : 'warn';
  logger[level]('Sincronización completada', report);

  // Log al archivo de reportes
  reportLogger.info('sync_report', report);

  return report;
}

/**
 * Registra un error de producto específico
 *
 * @param {string} sku - SKU del producto
 * @param {string} operation - Operación (create, update)
 * @param {Error|string} error - Error ocurrido
 */
export function logProductError(sku, operation, error) {
  logger.error('Error en producto', {
    sku,
    operation,
    error: error.message || error,
    stack: error.stack,
  });
}

/**
 * Registra una operación exitosa de producto
 *
 * @param {string} sku - SKU del producto
 * @param {string} operation - Operación (create, update, unchanged)
 */
export function logProductSuccess(sku, operation) {
  logger.debug('Producto procesado', {
    sku,
    operation,
  });
}

/**
 * Registra métricas de conexión
 *
 * @param {string} service - Servicio (SalesLayer, Commercetools)
 * @param {boolean} success - Si la conexión fue exitosa
 * @param {Object} meta - Metadata adicional
 */
export function logConnection(service, success, meta = {}) {
  const level = success ? 'info' : 'error';
  logger[level](`Conexión ${service}`, {
    service,
    success,
    ...meta,
  });
}

/**
 * Registra el progreso de la sincronización
 *
 * @param {number} current - Productos procesados
 * @param {number} total - Total de productos
 * @param {Object} stats - Estadísticas parciales
 */
export function logProgress(current, total, stats = {}) {
  const percent = ((current / total) * 100).toFixed(1);
  logger.info(`Progreso: ${current}/${total} (${percent}%)`, {
    current,
    total,
    percent,
    ...stats,
  });
}

// Exportar logger por defecto
export default logger;
