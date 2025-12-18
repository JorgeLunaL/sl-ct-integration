FROM node:18-alpine

WORKDIR /app

# Copiar archivos de dependencias primero (mejor cache de Docker)
COPY package*.json ./

# Instalar solo dependencias de producción
RUN npm ci --only=production

# Copiar el resto del código
COPY . .

# Variables de entorno por defecto
ENV NODE_ENV=production
ENV LOG_LEVEL=info

# El puerto que Cloud Run espera (aunque esta app no lo usa directamente)
ENV PORT=8080

# Comando por defecto: ejecutar sincronización delta
# Puede cambiarse al crear el Job en Cloud Run
CMD ["node", "scripts/syncDelta.js"]
