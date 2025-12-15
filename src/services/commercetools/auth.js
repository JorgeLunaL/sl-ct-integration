import axios from 'axios';
import config from '../../config/commercetools.config.js';
import logger from '../../utils/logger.js';
import { handleError } from '../../utils/errorHandler.js';

class CommercetoolsAuth {
  constructor() {
    this.authUrl = config.authUrl;
    this.clientId = config.clientId;
    this.clientSecret = config.clientSecret;
    this.projectKey = config.projectKey;
    this.accessToken = null;
    this.tokenExpiry = null;
    this.refreshPromise = null; // Para evitar múltiples requests simultáneos
  }

  /**
   * Obtiene el scope para el proyecto
   * @returns {string} Scope en formato {projectKey}:manage_products
   */
  getScope() {
    return `${this.projectKey}:manage_products`;
  }

  /**
   * Verifica si el token es válido y no necesita renovación
   * Renueva automáticamente 5 minutos antes de expiración
   * @returns {boolean} true si el token es válido
   */
  isTokenValid() {
    if (!this.accessToken || !this.tokenExpiry) {
      return false;
    }

    // Renovar 5 minutos (300000 ms) antes de expiración
    const refreshThreshold = 5 * 60 * 1000; // 5 minutos
    const timeUntilExpiry = this.tokenExpiry - Date.now();

    return timeUntilExpiry > refreshThreshold;
  }

  /**
   * Autentica con Commercetools usando OAuth2 client credentials flow
   * @returns {Promise<string>} Access token
   */
  async authenticate() {
    // Si ya hay un refresh en progreso, esperar a que termine
    if (this.refreshPromise) {
      logger.debug('Waiting for ongoing authentication...');
      return this.refreshPromise;
    }

    // Si el token es válido, retornarlo
    if (this.isTokenValid()) {
      logger.debug('Using cached Commercetools access token');
      return this.accessToken;
    }

    // Crear promise para evitar múltiples requests simultáneos
    this.refreshPromise = this._doAuthenticate();

    try {
      const token = await this.refreshPromise;
      return token;
    } finally {
      this.refreshPromise = null;
    }
  }

  /**
   * Realiza la autenticación real
   * @private
   */
  async _doAuthenticate() {
    try {
      logger.info('Authenticating with Commercetools OAuth2');

      const scope = this.getScope();
      const authData = new URLSearchParams();
      authData.append('grant_type', 'client_credentials');
      authData.append('scope', scope);

      const response = await axios.post(
        `${this.authUrl}/oauth/token`,
        authData,
        {
          auth: {
            username: this.clientId,
            password: this.clientSecret,
          },
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
        }
      );

      this.accessToken = response.data.access_token;
      const expiresIn = response.data.expires_in || 172800; // Default 48 horas (172800 segundos)

      // Calcular expiración: tiempo actual + expiresIn - 5 minutos de margen
      const refreshMargin = 5 * 60 * 1000; // 5 minutos en ms
      this.tokenExpiry = Date.now() + expiresIn * 1000 - refreshMargin;

      const expiresAt = new Date(this.tokenExpiry + refreshMargin);
      logger.info('Successfully authenticated with Commercetools', {
        expiresIn: `${expiresIn}s`,
        expiresAt: expiresAt.toISOString(),
        scope,
      });

      return this.accessToken;
    } catch (error) {
      logger.error('Commercetools authentication failed:', error);
      this.clearToken();
      throw handleError(error, 'CommercetoolsAuth.authenticate');
    }
  }

  /**
   * Obtiene un access token válido (renueva automáticamente si es necesario)
   * @returns {Promise<string>} Access token válido
   */
  async getAccessToken() {
    return this.authenticate();
  }

  /**
   * Limpia el token cacheado
   */
  clearToken() {
    logger.debug('Clearing Commercetools token cache');
    this.accessToken = null;
    this.tokenExpiry = null;
    this.refreshPromise = null;
  }

  /**
   * Obtiene información del token actual (para debugging)
   * @returns {Object} Información del token
   */
  getTokenInfo() {
    return {
      hasToken: !!this.accessToken,
      expiresAt: this.tokenExpiry
        ? new Date(this.tokenExpiry + 5 * 60 * 1000).toISOString()
        : null,
      isValid: this.isTokenValid(),
      timeUntilExpiry: this.tokenExpiry
        ? Math.max(0, this.tokenExpiry - Date.now())
        : null,
    };
  }
}

export default new CommercetoolsAuth();
