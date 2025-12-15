export default {
  projectKey: process.env.CT_PROJECT_KEY,
  clientId: process.env.CT_CLIENT_ID,
  clientSecret: process.env.CT_CLIENT_SECRET,
  apiUrl: process.env.CT_API_URL || 'https://api.commercetools.com',
  authUrl: process.env.CT_AUTH_URL || 'https://auth.commercetools.com',
  scopes: process.env.COMMERCETOOLS_SCOPES || '',
  timeout: parseInt(process.env.COMMERCETOOLS_TIMEOUT || '30000', 10),
};
