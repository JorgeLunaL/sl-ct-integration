import logger from './logger.js';

export class IntegrationError extends Error {
  constructor(message, code, originalError = null) {
    super(message);
    this.name = 'IntegrationError';
    this.code = code;
    this.originalError = originalError;
    Error.captureStackTrace(this, this.constructor);
  }
}

export const handleError = (error, context = '') => {
  const errorContext = context ? `[${context}]` : '';
  logger.error(`${errorContext} ${error.message}`, {
    error: error.stack,
    code: error.code,
    originalError: error.originalError,
  });

  if (error instanceof IntegrationError) {
    return error;
  }

  return new IntegrationError(
    error.message || 'An unexpected error occurred',
    'UNKNOWN_ERROR',
    error
  );
};

export default {
  IntegrationError,
  handleError,
};
