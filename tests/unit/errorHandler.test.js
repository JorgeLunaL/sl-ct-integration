import { IntegrationError, handleError } from '../../src/utils/errorHandler.js';

describe('ErrorHandler', () => {
  describe('IntegrationError', () => {
    it('should create an IntegrationError with message and code', () => {
      const error = new IntegrationError('Test error', 'TEST_CODE');
      expect(error.message).toBe('Test error');
      expect(error.code).toBe('TEST_CODE');
      expect(error.name).toBe('IntegrationError');
    });

    it('should include original error', () => {
      const originalError = new Error('Original error');
      const error = new IntegrationError(
        'Test error',
        'TEST_CODE',
        originalError
      );
      expect(error.originalError).toBe(originalError);
    });
  });

  describe('handleError', () => {
    it('should return IntegrationError as is', () => {
      const error = new IntegrationError('Test error', 'TEST_CODE');
      const handled = handleError(error, 'TestContext');
      expect(handled).toBe(error);
    });

    it('should wrap regular errors in IntegrationError', () => {
      const error = new Error('Regular error');
      const handled = handleError(error, 'TestContext');
      expect(handled).toBeInstanceOf(IntegrationError);
      expect(handled.message).toBe('Regular error');
      expect(handled.code).toBe('UNKNOWN_ERROR');
    });
  });
});
