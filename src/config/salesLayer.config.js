const config = {
  baseUrl: process.env.SL_BASE_URL,
  secretKey: process.env.SL_SECRET_KEY,

  // Headers por defecto para todas las peticiones
  getHeaders() {
    return {
      Authorization: `Bearer ${this.secretKey}`,
      'Content-Type': 'application/json',
    };
  },

  // Endpoints principales
  endpoints: {
    products: '/products',
    categories: '/categories',
    attributes: '/attributes',
  },

  // Configuración de paginación
  pagination: {
    defaultLimit: 100,
    maxLimit: 100,
  },

  // Configuración adicional
  timeout: parseInt(process.env.SL_TIMEOUT || '30000', 10),
  retries: parseInt(process.env.SL_RETRIES || '3', 10),
};

export default config;
