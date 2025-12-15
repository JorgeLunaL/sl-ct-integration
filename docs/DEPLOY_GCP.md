# Deploy en Google Cloud Platform (GCP)

Guía paso a paso para desplegar la integración Sales Layer → Commercetools en un entorno GCP provisorio.

## Opción recomendada: Compute Engine (VM)

Para un deploy simple y económico, una VM pequeña es suficiente.

### Requisitos previos

- Cuenta de GCP con proyecto activo
- `gcloud` CLI instalado y configurado (opcional, se puede hacer desde consola web)
- Credenciales de Sales Layer y Commercetools

---

## Paso 1: Crear la VM

### Desde la consola web de GCP:

1. Ir a **Compute Engine** → **VM instances** → **Create Instance**

2. Configuración recomendada:
   - **Name**: `sl-ct-integration`
   - **Region**: elegir la más cercana al cliente
   - **Machine type**: `e2-micro` (suficiente para sync periódico) o `e2-small` si hay volumen alto
   - **Boot disk**: 
     - OS: **Ubuntu 22.04 LTS**
     - Size: **10 GB** (SSD estándar)
   - **Firewall**: NO es necesario habilitar HTTP/HTTPS (la app no expone puertos)

3. Click **Create**

### Desde gcloud CLI:

```bash
gcloud compute instances create sl-ct-integration \
  --zone=us-central1-a \
  --machine-type=e2-micro \
  --image-family=ubuntu-2204-lts \
  --image-project=ubuntu-os-cloud \
  --boot-disk-size=10GB \
  --boot-disk-type=pd-standard
```

---

## Paso 2: Conectarse a la VM

### Desde consola web:
Click en **SSH** en la lista de instancias.

### Desde terminal:
```bash
gcloud compute ssh sl-ct-integration --zone=us-central1-a
```

---

## Paso 3: Instalar Node.js 18+

```bash
# Actualizar sistema
sudo apt update && sudo apt upgrade -y

# Instalar Node.js 18 via NodeSource
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt install -y nodejs

# Verificar instalación
node --version  # Debe mostrar v18.x.x o superior
npm --version
```

---

## Paso 4: Instalar Git y clonar el repositorio

```bash
# Instalar git (si no está)
sudo apt install -y git

# Clonar repositorio (reemplazar con URL real)
cd ~
git clone <URL_DEL_REPOSITORIO> sl-ct-integration
cd sl-ct-integration

# Instalar dependencias
npm install
```

---

## Paso 5: Configurar variables de entorno

```bash
# Copiar plantilla
cp .env.example .env

# Editar con nano o vim
nano .env
```

### Contenido mínimo del `.env`:

```env
# Sales Layer
SL_BASE_URL=https://api2.saleslayer.com/rest
SL_SECRET_KEY=<tu_secret_key>

# Sales Layer - Comportamiento (IMPORTANTE para estabilidad)
SL_DISABLE_METADATA=true
SL_B2B_FALLBACK_IF_MISSING=true
SL_HTTP_TIMEOUT_MS=30000

# Commercetools
CT_PROJECT_KEY=<tu_project_key>
CT_CLIENT_ID=<tu_client_id>
CT_CLIENT_SECRET=<tu_client_secret>
CT_API_URL=https://api.us-central1.gcp.commercetools.com
CT_AUTH_URL=https://auth.us-central1.gcp.commercetools.com

# Aplicación
NODE_ENV=production
LOG_LEVEL=info

# SMTP (opcional pero recomendado)
SMTP_ENABLED=true
SMTP_HOST=smtp.mailersend.net
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=<tu_usuario_smtp>
SMTP_PASS=<tu_password_smtp>
SMTP_FROM=notificaciones@tu-dominio.com
SMTP_TO=alertas@tu-empresa.com
SMTP_SUBJECT_PREFIX=[sl-ct-integration]
```

Guardar: `Ctrl+O`, `Enter`, `Ctrl+X`

---

## Paso 6: Verificar conectividad

```bash
npm run test:connection
```

Debe mostrar conexión exitosa a Sales Layer y Commercetools.

---

## Paso 7: Ejecutar sincronización inicial

```bash
# Primero: sincronizar categorías
node scripts/syncCategories.js

# Segundo: sincronizar productos (dry-run primero)
node scripts/syncDelta.js --dry-run

# Si todo OK, ejecutar sync real
node scripts/syncDelta.js
```

---

## Paso 8: Configurar ejecución automática con PM2

PM2 es un process manager que mantiene la aplicación corriendo y la reinicia si falla.

```bash
# Instalar PM2 globalmente
sudo npm install -g pm2

# Iniciar el scheduler (ejecuta sync cada hora por defecto)
pm2 start scripts/syncScheduler.js --name sl-ct-sync

# Ver estado
pm2 status

# Ver logs en tiempo real
pm2 logs sl-ct-sync

# Guardar configuración para que sobreviva reinicios
pm2 save

# Configurar inicio automático con el sistema
pm2 startup
# Ejecutar el comando que muestra (sudo env PATH=...)
```

### Comandos útiles de PM2:

```bash
pm2 status              # Ver estado de procesos
pm2 logs sl-ct-sync     # Ver logs
pm2 restart sl-ct-sync  # Reiniciar
pm2 stop sl-ct-sync     # Detener
pm2 delete sl-ct-sync   # Eliminar proceso
```

---

## Paso 9: Configurar rotación de logs (opcional)

Los logs se guardan en `~/sl-ct-integration/logs/`. Para evitar que crezcan indefinidamente:

```bash
# Instalar logrotate config
sudo nano /etc/logrotate.d/sl-ct-integration
```

Contenido:
```
/home/<tu_usuario>/sl-ct-integration/logs/*.log {
    daily
    rotate 14
    compress
    delaycompress
    missingok
    notifempty
}
```

---

## Alternativa: Cloud Run Jobs (serverless)

Si prefieres no mantener una VM, puedes usar Cloud Run Jobs para ejecutar la sincronización de forma programada.

### 1. Crear Dockerfile

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
CMD ["node", "scripts/syncDelta.js"]
```

### 2. Build y push a Artifact Registry

```bash
# Crear repositorio (una vez)
gcloud artifacts repositories create sl-ct-repo \
  --repository-format=docker \
  --location=us-central1

# Build y push
gcloud builds submit --tag us-central1-docker.pkg.dev/<PROJECT_ID>/sl-ct-repo/sl-ct-integration
```

### 3. Crear Cloud Run Job

```bash
gcloud run jobs create sl-ct-sync \
  --image us-central1-docker.pkg.dev/<PROJECT_ID>/sl-ct-repo/sl-ct-integration \
  --region us-central1 \
  --set-env-vars "SL_BASE_URL=...,SL_SECRET_KEY=...,CT_PROJECT_KEY=..." \
  --memory 512Mi \
  --task-timeout 30m
```

### 4. Programar con Cloud Scheduler

```bash
gcloud scheduler jobs create http sl-ct-sync-schedule \
  --location us-central1 \
  --schedule "0 * * * *" \
  --uri "https://us-central1-run.googleapis.com/apis/run.googleapis.com/v1/namespaces/<PROJECT_ID>/jobs/sl-ct-sync:run" \
  --http-method POST \
  --oauth-service-account-email <SERVICE_ACCOUNT>@<PROJECT_ID>.iam.gserviceaccount.com
```

---

## Monitoreo y alertas

### Opción 1: Logs en Cloud Logging

Si usas Cloud Run o configuras el agente de logging en la VM:

```bash
# Instalar agente de logging (en VM)
curl -sSO https://dl.google.com/cloudagents/add-logging-agent-repo.sh
sudo bash add-logging-agent-repo.sh
sudo apt update && sudo apt install -y google-fluentd
sudo service google-fluentd start
```

### Opción 2: Alertas por SMTP

Ya configurado en la aplicación. Recibirás emails cuando:
- Una sincronización termine con errores
- Ocurra un error fatal

### Opción 3: Uptime checks (Cloud Monitoring)

No aplica directamente ya que la app no expone endpoints HTTP, pero puedes crear alertas basadas en logs.

---

## Costos estimados (GCP)

| Recurso | Especificación | Costo mensual aprox. |
|---------|---------------|---------------------|
| VM e2-micro | 24/7 | ~$6-8 USD |
| VM e2-small | 24/7 | ~$13-15 USD |
| Cloud Run Job | 1 ejecución/hora, 5 min cada una | ~$1-3 USD |
| Disco 10GB | SSD estándar | ~$1 USD |

**Nota**: e2-micro está incluido en el free tier de GCP (1 instancia por mes en regiones elegibles).

---

## Troubleshooting

### La VM no tiene acceso a internet
Verificar que la VPC tenga una ruta a internet gateway o que la VM tenga IP externa.

### Error de permisos en npm install
```bash
sudo chown -R $USER:$USER ~/.npm
sudo chown -R $USER:$USER ~/sl-ct-integration
```

### PM2 no inicia después de reiniciar la VM
```bash
pm2 resurrect
```

### Logs muy grandes
Verificar que logrotate esté configurado o limpiar manualmente:
```bash
rm ~/sl-ct-integration/logs/*.log
pm2 flush
```

---

## Checklist de deploy

- [ ] VM creada y accesible por SSH
- [ ] Node.js 18+ instalado
- [ ] Repositorio clonado
- [ ] `.env` configurado con credenciales reales
- [ ] `npm run test:connection` exitoso
- [ ] Categorías sincronizadas (`syncCategories.js`)
- [ ] Productos sincronizados (`syncDelta.js`)
- [ ] PM2 configurado y corriendo
- [ ] `pm2 startup` ejecutado
- [ ] SMTP configurado y probado (opcional)
- [ ] Logs rotando correctamente
