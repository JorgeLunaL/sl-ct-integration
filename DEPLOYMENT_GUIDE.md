# Guía de Deployment - Sales Layer → Commercetools Integration

## Tabla de Contenidos

1. [Resumen Ejecutivo](#resumen-ejecutivo)
2. [Arquitectura del Sistema](#arquitectura-del-sistema)
3. [Requerimientos Previos](#requerimientos-previos)
4. [Opciones de Deployment](#opciones-de-deployment)
   - [AWS (Amazon Web Services)](#opción-1-aws-amazon-web-services)
   - [Azure (Microsoft Azure)](#opción-2-azure-microsoft-azure)
   - [Google Cloud Platform](#opción-3-google-cloud-platform)
5. [Configuración Post-Deployment](#configuración-post-deployment)
6. [Monitoreo y Mantenimiento](#monitoreo-y-mantenimiento)
7. [Troubleshooting](#troubleshooting)
8. [Costos Estimados](#costos-estimados)

---

## Resumen Ejecutivo

Este documento proporciona instrucciones detalladas para desplegar la integración **Sales Layer → Commercetools** en entornos cloud (AWS, Azure o Google Cloud).

### ¿Qué hace esta aplicación?

- **Sincroniza productos y categorías** desde Sales Layer PIM hacia Commercetools
- **Ejecuta sincronizaciones periódicas** programadas (cada 3 horas en horario laboral)
- **Procesa transformaciones de datos** usando mapeos configurables
- **Genera logs estructurados** para auditoría y troubleshooting
- **Soporta sincronización incremental (delta)** para optimizar rendimiento

### Características Técnicas

- **Runtime**: Node.js 18+
- **Tipo**: Aplicación backend de larga duración (long-running process)
- **Dependencias externas**: Sales Layer API, Commercetools API
- **Almacenamiento**: Archivos de logs, archivos de estado, mapeos CSV/XLSX
- **Ejecución**: Proceso continuo con scheduler interno (node-cron)

---

## Arquitectura del Sistema

```
┌─────────────────┐
│  Sales Layer    │
│      PIM        │
└────────┬────────┘
         │ API REST
         │
    ┌────▼─────────────────────────────┐
    │  Integration Service (Node.js)   │
    │  ┌──────────────────────────┐   │
    │  │  Scheduler (node-cron)   │   │
    │  └──────────────────────────┘   │
    │  ┌──────────────────────────┐   │
    │  │  Data Transformers       │   │
    │  └──────────────────────────┘   │
    │  ┌──────────────────────────┐   │
    │  │  Logger (Winston)        │   │
    │  └──────────────────────────┘   │
    └────────┬─────────────────────────┘
             │ API REST
             │
    ┌────────▼────────┐
    │ Commercetools   │
    │   Platform      │
    └─────────────────┘
```

### Componentes Principales

1. **Servicio de Integración** (`src/index.js`, `scripts/syncScheduler.js`)
2. **Capa de Servicios** (Sales Layer + Commercetools clients)
3. **Transformadores de Datos** (mapeos y conversiones)
4. **Sistema de Logging** (Winston con rotación diaria)
5. **Archivos de Mapeo** (CSV/XLSX en carpeta `mappings/`)

---

## Requerimientos Previos

### Credenciales y Accesos Necesarios

#### 1. Sales Layer
- ✅ URL base de la API (Sales Layer API 2.0) (ej: `https://api2.saleslayer.com/rest`)
- ✅ Secret Key (API Key) con permisos de lectura
- ✅ Acceso a productos y categorías

#### 2. Commercetools
- ✅ Project Key
- ✅ Client ID
- ✅ Client Secret
- ✅ Scopes: `manage_products:{project_key}` o `manage_project:{project_key}`
- ✅ URLs de API y Auth (región específica)

#### 3. Cuenta Cloud (una de las siguientes)
- ✅ **AWS**: Cuenta activa con permisos para crear EC2, ECS, o Lambda
- ✅ **Azure**: Suscripción activa con permisos para App Service o Container Instances
- ✅ **GCP**: Proyecto activo con permisos para Compute Engine o Cloud Run

### Archivos de Configuración Requeridos

Antes del deployment, asegúrese de tener:

1. **Variables de entorno** (`.env` file)
2. **Archivos de mapeo** (carpeta `mappings/`)
   - `attributes.csv` o `attributes.xlsx`
   - `categories.xlsx` o `categories_complete.csv`
3. **Código fuente** del proyecto

---

## Opciones de Deployment

## Opción 1: AWS (Amazon Web Services)

### Arquitectura Recomendada

**Opción A: EC2 con PM2 (Recomendado para simplicidad)**

```
EC2 Instance (t3.small o superior)
├── Node.js 18+
├── PM2 Process Manager
├── Application Code
└── EBS Volume (logs y estado)
```

**Opción B: ECS Fargate (Recomendado para escalabilidad)**

```
ECS Cluster
└── Fargate Task
    ├── Container (Node.js)
    ├── EFS Volume (logs y mapeos)
    └── CloudWatch Logs
```

### Deployment Paso a Paso - EC2 + PM2

#### 1. Crear Instancia EC2

```bash
# Especificaciones mínimas:
# - Tipo: t3.small (2 vCPU, 2 GB RAM)
# - AMI: Amazon Linux 2023 o Ubuntu 22.04 LTS
# - Storage: 20 GB EBS (gp3)
# - Security Group: Permitir SSH (22) desde tu IP
```

**Desde AWS Console:**
1. Ir a EC2 → Launch Instance
2. Seleccionar AMI: "Amazon Linux 2023" o "Ubuntu 22.04"
3. Instance type: `t3.small`
4. Key pair: Crear o seleccionar existente
5. Network: VPC default
6. Security Group: Crear con regla SSH (puerto 22)
7. Storage: 20 GB gp3
8. Launch Instance

#### 2. Conectar y Configurar Servidor

```bash
# Conectar por SSH
ssh -i "tu-key.pem" ec2-user@<IP-PUBLICA>

# Actualizar sistema
sudo yum update -y  # Amazon Linux
# o
sudo apt update && sudo apt upgrade -y  # Ubuntu

# Instalar Node.js 18+
curl -fsSL https://rpm.nodesource.com/setup_18.x | sudo bash -
sudo yum install -y nodejs  # Amazon Linux
# o
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt install -y nodejs  # Ubuntu

# Verificar instalación
node --version  # Debe ser >= 18.0.0
npm --version

# Instalar PM2 globalmente
sudo npm install -g pm2

# Instalar Git
sudo yum install -y git  # Amazon Linux
# o
sudo apt install -y git  # Ubuntu
```

#### 3. Desplegar Aplicación

```bash
# Crear directorio para la aplicación
sudo mkdir -p /opt/sl-ct-integration
sudo chown $USER:$USER /opt/sl-ct-integration
cd /opt/sl-ct-integration

# Clonar repositorio (o subir código via SCP/SFTP)
git clone <URL-REPOSITORIO> .
# o transferir archivos:
# scp -i "tu-key.pem" -r ./sl-ct-integration/* ec2-user@<IP>:/opt/sl-ct-integration/

# Instalar dependencias
npm install --production

# Crear archivo .env
nano .env
```

**Contenido del archivo `.env`:**

```env
# Sales Layer Configuration
SL_BASE_URL=https://api2.saleslayer.com/rest
SL_SECRET_KEY=tu_secret_key_aqui
SL_TIMEOUT=30000
SL_RETRIES=3

# Commercetools Configuration
CT_PROJECT_KEY=tu_project_key
CT_CLIENT_ID=tu_client_id
CT_CLIENT_SECRET=tu_client_secret
CT_API_URL=https://api.commercetools.com
CT_AUTH_URL=https://auth.commercetools.com

# Application Configuration
NODE_ENV=production
LOG_LEVEL=info

# SMTP Notifications (optional)
SMTP_ENABLED=false
SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
SMTP_FROM=
SMTP_TO=
SMTP_SUBJECT_PREFIX=[sl-ct-integration]
```

```bash
# Guardar y cerrar (Ctrl+X, Y, Enter)

# Crear carpeta de logs
mkdir -p logs

# Verificar archivos de mapeo
ls -la mappings/
# Debe contener: attributes.csv, categories.xlsx, etc.
```

#### 4. Configurar PM2

```bash
# Crear archivo de configuración PM2
nano ecosystem.config.cjs
```

**Contenido de `ecosystem.config.cjs`:**

```javascript
module.exports = {
  apps: [{
    name: 'sl-ct-integration',
    script: './scripts/syncScheduler.js',
    instances: 1,
    exec_mode: 'fork',
    autorestart: true,
    watch: false,
    max_memory_restart: '500M',
    env: {
      NODE_ENV: 'production'
    },
    error_file: './logs/pm2-error.log',
    out_file: './logs/pm2-out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    merge_logs: true
  }]
};
```

```bash
# Iniciar aplicación con PM2
pm2 start ecosystem.config.cjs

# Verificar estado
pm2 status
pm2 logs sl-ct-integration

# Configurar PM2 para inicio automático
pm2 startup
# Copiar y ejecutar el comando que aparece

pm2 save

# Verificar logs en tiempo real
pm2 logs --lines 100
```

#### 5. Configurar Rotación de Logs

```bash
# PM2 ya incluye rotación básica, pero para logs de la app:
sudo nano /etc/logrotate.d/sl-ct-integration
```

**Contenido:**

```
/opt/sl-ct-integration/logs/*.log {
    daily
    rotate 30
    compress
    delaycompress
    notifempty
    missingok
    create 0644 ec2-user ec2-user
}
```

#### 6. Configurar Firewall (Opcional)

```bash
# Si necesitas acceso HTTP/HTTPS para healthchecks
sudo firewall-cmd --permanent --add-port=3000/tcp  # Amazon Linux
sudo ufw allow 3000/tcp  # Ubuntu
```

#### 7. Configurar Monitoreo con CloudWatch

```bash
# Instalar CloudWatch Agent
wget https://s3.amazonaws.com/amazoncloudwatch-agent/amazon_linux/amd64/latest/amazon-cloudwatch-agent.rpm
sudo rpm -U ./amazon-cloudwatch-agent.rpm

# Configurar agente (seguir wizard)
sudo /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-config-wizard

# Iniciar agente
sudo /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl \
  -a fetch-config \
  -m ec2 \
  -s \
  -c file:/opt/aws/amazon-cloudwatch-agent/bin/config.json
```

### Deployment Paso a Paso - ECS Fargate

#### 1. Crear Dockerfile

```bash
# En la raíz del proyecto, crear Dockerfile
nano Dockerfile
```

**Contenido:**

```dockerfile
FROM node:18-alpine

# Instalar dependencias del sistema
RUN apk add --no-cache tini

# Crear directorio de aplicación
WORKDIR /app

# Copiar package files
COPY package*.json ./

# Instalar dependencias de producción
RUN npm ci --only=production

# Copiar código fuente
COPY . .

# Crear directorio de logs
RUN mkdir -p logs

# Usuario no-root
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001 && \
    chown -R nodejs:nodejs /app

USER nodejs

# Exponer puerto (opcional, para healthchecks)
EXPOSE 3000

# Usar tini para manejo de señales
ENTRYPOINT ["/sbin/tini", "--"]

# Comando de inicio
CMD ["node", "scripts/syncScheduler.js"]
```

```bash
# Crear .dockerignore
nano .dockerignore
```

**Contenido:**

```
node_modules
npm-debug.log
.env
.env.*
logs
.git
.gitignore
*.md
tests
.eslintrc.json
.prettierrc
jest.config.js
babel.config.js
```

#### 2. Build y Push a ECR

```bash
# Instalar AWS CLI si no está instalado
curl "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o "awscliv2.zip"
unzip awscliv2.zip
sudo ./aws/install

# Configurar credenciales
aws configure

# Crear repositorio ECR
aws ecr create-repository --repository-name sl-ct-integration --region us-east-1

# Obtener URI del repositorio (guardar este valor)
ECR_URI=$(aws ecr describe-repositories --repository-names sl-ct-integration --query 'repositories[0].repositoryUri' --output text)
echo $ECR_URI

# Login a ECR
aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin $ECR_URI

# Build imagen
docker build -t sl-ct-integration:latest .

# Tag imagen
docker tag sl-ct-integration:latest $ECR_URI:latest

# Push a ECR
docker push $ECR_URI:latest
```

#### 3. Crear EFS para Persistencia (Opcional)

```bash
# Crear EFS file system
aws efs create-file-system \
  --performance-mode generalPurpose \
  --throughput-mode bursting \
  --encrypted \
  --tags Key=Name,Value=sl-ct-integration-efs \
  --region us-east-1

# Guardar FileSystemId
```

#### 4. Crear Task Definition

```bash
# Crear archivo task-definition.json
nano task-definition.json
```

**Contenido:**

```json
{
  "family": "sl-ct-integration",
  "networkMode": "awsvpc",
  "requiresCompatibilities": ["FARGATE"],
  "cpu": "512",
  "memory": "1024",
  "executionRoleArn": "arn:aws:iam::TU-ACCOUNT-ID:role/ecsTaskExecutionRole",
  "taskRoleArn": "arn:aws:iam::TU-ACCOUNT-ID:role/ecsTaskRole",
  "containerDefinitions": [
    {
      "name": "sl-ct-integration",
      "image": "TU-ECR-URI:latest",
      "essential": true,
      "environment": [
        {"name": "NODE_ENV", "value": "production"},
        {"name": "LOG_LEVEL", "value": "info"}
      ],
      "secrets": [
        {
          "name": "SL_BASE_URL",
          "valueFrom": "arn:aws:secretsmanager:us-east-1:ACCOUNT:secret:sl-ct/SL_BASE_URL"
        },
        {
          "name": "SL_SECRET_KEY",
          "valueFrom": "arn:aws:secretsmanager:us-east-1:ACCOUNT:secret:sl-ct/SL_SECRET_KEY"
        },
        {
          "name": "CT_PROJECT_KEY",
          "valueFrom": "arn:aws:secretsmanager:us-east-1:ACCOUNT:secret:sl-ct/CT_PROJECT_KEY"
        },
        {
          "name": "CT_CLIENT_ID",
          "valueFrom": "arn:aws:secretsmanager:us-east-1:ACCOUNT:secret:sl-ct/CT_CLIENT_ID"
        },
        {
          "name": "CT_CLIENT_SECRET",
          "valueFrom": "arn:aws:secretsmanager:us-east-1:ACCOUNT:secret:sl-ct/CT_CLIENT_SECRET"
        }
      ],
      "logConfiguration": {
        "logDriver": "awslogs",
        "options": {
          "awslogs-group": "/ecs/sl-ct-integration",
          "awslogs-region": "us-east-1",
          "awslogs-stream-prefix": "ecs"
        }
      }
    }
  ]
}
```

```bash
# Crear log group
aws logs create-log-group --log-group-name /ecs/sl-ct-integration --region us-east-1

# Registrar task definition
aws ecs register-task-definition --cli-input-json file://task-definition.json
```

#### 5. Crear y Configurar Secrets Manager

```bash
# Crear secrets
aws secretsmanager create-secret \
  --name sl-ct/SL_BASE_URL \
  --secret-string "https://tu-cuenta.saleslayer.com/api/v1" \
  --region us-east-1

aws secretsmanager create-secret \
  --name sl-ct/SL_SECRET_KEY \
  --secret-string "tu_secret_key" \
  --region us-east-1

aws secretsmanager create-secret \
  --name sl-ct/CT_PROJECT_KEY \
  --secret-string "tu_project_key" \
  --region us-east-1

aws secretsmanager create-secret \
  --name sl-ct/CT_CLIENT_ID \
  --secret-string "tu_client_id" \
  --region us-east-1

aws secretsmanager create-secret \
  --name sl-ct/CT_CLIENT_SECRET \
  --secret-string "tu_client_secret" \
  --region us-east-1
```

#### 6. Crear ECS Cluster y Service

```bash
# Crear cluster
aws ecs create-cluster --cluster-name sl-ct-integration-cluster --region us-east-1

# Crear service
aws ecs create-service \
  --cluster sl-ct-integration-cluster \
  --service-name sl-ct-integration-service \
  --task-definition sl-ct-integration:1 \
  --desired-count 1 \
  --launch-type FARGATE \
  --network-configuration "awsvpcConfiguration={subnets=[subnet-xxxxx],securityGroups=[sg-xxxxx],assignPublicIp=ENABLED}" \
  --region us-east-1
```

---

## Opción 2: Azure (Microsoft Azure)

### Arquitectura Recomendada

**Opción A: Azure App Service (Recomendado para simplicidad)**

```
App Service Plan (B1 o superior)
└── Web App (Node.js 18)
    ├── Application Code
    ├── Application Settings (env vars)
    └── Azure Files (logs y mapeos)
```

**Opción B: Azure Container Instances**

```
Container Instance
├── Docker Container
├── Azure Files Mount
└── Application Insights
```

### Deployment Paso a Paso - App Service

#### 1. Crear Recursos en Azure Portal

```bash
# Instalar Azure CLI
curl -sL https://aka.ms/InstallAzureCLIDeb | sudo bash

# Login
az login

# Crear Resource Group
az group create \
  --name sl-ct-integration-rg \
  --location eastus

# Crear App Service Plan
az appservice plan create \
  --name sl-ct-integration-plan \
  --resource-group sl-ct-integration-rg \
  --sku B1 \
  --is-linux

# Crear Web App
az webapp create \
  --resource-group sl-ct-integration-rg \
  --plan sl-ct-integration-plan \
  --name sl-ct-integration-app \
  --runtime "NODE:18-lts"
```

#### 2. Configurar Variables de Entorno

```bash
# Configurar Application Settings
az webapp config appsettings set \
  --resource-group sl-ct-integration-rg \
  --name sl-ct-integration-app \
  --settings \
    NODE_ENV=production \
    LOG_LEVEL=info \
    SL_BASE_URL="https://tu-cuenta.saleslayer.com/api/v1" \
    SL_SECRET_KEY="tu_secret_key" \
    SL_TIMEOUT=30000 \
    SL_RETRIES=3 \
    CT_PROJECT_KEY="tu_project_key" \
    CT_CLIENT_ID="tu_client_id" \
    CT_CLIENT_SECRET="tu_client_secret" \
    CT_API_URL="https://api.commercetools.com" \
    CT_AUTH_URL="https://auth.commercetools.com"
```

#### 3. Configurar Deployment

```bash
# Configurar deployment desde Git
az webapp deployment source config \
  --name sl-ct-integration-app \
  --resource-group sl-ct-integration-rg \
  --repo-url <URL-REPOSITORIO> \
  --branch main \
  --manual-integration

# O deployment desde local
cd /ruta/al/proyecto
az webapp up \
  --name sl-ct-integration-app \
  --resource-group sl-ct-integration-rg \
  --runtime "NODE:18-lts"
```

#### 4. Configurar Startup Command

```bash
# Configurar comando de inicio
az webapp config set \
  --resource-group sl-ct-integration-rg \
  --name sl-ct-integration-app \
  --startup-file "node scripts/syncScheduler.js"
```

#### 5. Configurar Always On

```bash
# Habilitar Always On (requiere plan B1 o superior)
az webapp config set \
  --resource-group sl-ct-integration-rg \
  --name sl-ct-integration-app \
  --always-on true
```

#### 6. Configurar Application Insights

```bash
# Crear Application Insights
az monitor app-insights component create \
  --app sl-ct-integration-insights \
  --location eastus \
  --resource-group sl-ct-integration-rg \
  --application-type Node.JS

# Obtener Instrumentation Key
INSTRUMENTATION_KEY=$(az monitor app-insights component show \
  --app sl-ct-integration-insights \
  --resource-group sl-ct-integration-rg \
  --query instrumentationKey \
  --output tsv)

# Configurar en Web App
az webapp config appsettings set \
  --resource-group sl-ct-integration-rg \
  --name sl-ct-integration-app \
  --settings APPINSIGHTS_INSTRUMENTATIONKEY=$INSTRUMENTATION_KEY
```

#### 7. Configurar Azure Files para Logs

```bash
# Crear Storage Account
az storage account create \
  --name slctintegrationst \
  --resource-group sl-ct-integration-rg \
  --location eastus \
  --sku Standard_LRS

# Crear File Share
az storage share create \
  --name logs \
  --account-name slctintegrationst

# Montar en Web App
az webapp config storage-account add \
  --resource-group sl-ct-integration-rg \
  --name sl-ct-integration-app \
  --custom-id logs \
  --storage-type AzureFiles \
  --share-name logs \
  --account-name slctintegrationst \
  --mount-path /app/logs \
  --access-key $(az storage account keys list \
    --resource-group sl-ct-integration-rg \
    --account-name slctintegrationst \
    --query '[0].value' \
    --output tsv)
```

### Deployment Paso a Paso - Container Instances

#### 1. Build y Push a Azure Container Registry

```bash
# Crear Container Registry
az acr create \
  --resource-group sl-ct-integration-rg \
  --name slctintegrationacr \
  --sku Basic

# Login a ACR
az acr login --name slctintegrationacr

# Build y push imagen
az acr build \
  --registry slctintegrationacr \
  --image sl-ct-integration:latest \
  --file Dockerfile \
  .
```

#### 2. Crear Container Instance

```bash
# Crear Container Instance
az container create \
  --resource-group sl-ct-integration-rg \
  --name sl-ct-integration-container \
  --image slctintegrationacr.azurecr.io/sl-ct-integration:latest \
  --cpu 1 \
  --memory 1 \
  --registry-login-server slctintegrationacr.azurecr.io \
  --registry-username $(az acr credential show --name slctintegrationacr --query username -o tsv) \
  --registry-password $(az acr credential show --name slctintegrationacr --query passwords[0].value -o tsv) \
  --environment-variables \
    NODE_ENV=production \
    LOG_LEVEL=info \
  --secure-environment-variables \
    SL_BASE_URL="https://tu-cuenta.saleslayer.com/api/v1" \
    SL_SECRET_KEY="tu_secret_key" \
    CT_PROJECT_KEY="tu_project_key" \
    CT_CLIENT_ID="tu_client_id" \
    CT_CLIENT_SECRET="tu_client_secret" \
  --restart-policy Always
```

---

## Opción 3: Google Cloud Platform

### Arquitectura Recomendada

**Opción A: Compute Engine con PM2 (Similar a EC2)**

```
Compute Engine VM (e2-small o superior)
├── Node.js 18+
├── PM2 Process Manager
└── Persistent Disk (logs)
```

**Opción B: Cloud Run (Recomendado para serverless)**

```
Cloud Run Service
├── Container (Node.js)
├── Cloud Storage (logs y mapeos)
└── Cloud Logging
```

### Deployment Paso a Paso - Compute Engine

#### 1. Crear VM Instance

```bash
# Instalar gcloud CLI
curl https://sdk.cloud.google.com | bash
exec -l $SHELL
gcloud init

# Crear VM
gcloud compute instances create sl-ct-integration-vm \
  --zone=us-central1-a \
  --machine-type=e2-small \
  --image-family=ubuntu-2204-lts \
  --image-project=ubuntu-os-cloud \
  --boot-disk-size=20GB \
  --boot-disk-type=pd-standard \
  --tags=sl-ct-integration

# Conectar por SSH
gcloud compute ssh sl-ct-integration-vm --zone=us-central1-a
```

#### 2. Configurar VM (Similar a EC2)

```bash
# Actualizar sistema
sudo apt update && sudo apt upgrade -y

# Instalar Node.js 18
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt install -y nodejs

# Instalar PM2
sudo npm install -g pm2

# Clonar proyecto
cd /opt
sudo mkdir sl-ct-integration
sudo chown $USER:$USER sl-ct-integration
cd sl-ct-integration
git clone <URL-REPOSITORIO> .

# Instalar dependencias
npm install --production

# Configurar .env (igual que en AWS)
nano .env

# Iniciar con PM2
pm2 start ecosystem.config.cjs
pm2 startup
pm2 save
```

### Deployment Paso a Paso - Cloud Run

#### 1. Build y Push a Artifact Registry

```bash
# Habilitar APIs
gcloud services enable run.googleapis.com
gcloud services enable artifactregistry.googleapis.com

# Crear repositorio
gcloud artifacts repositories create sl-ct-integration \
  --repository-format=docker \
  --location=us-central1 \
  --description="Sales Layer Commercetools Integration"

# Configurar Docker auth
gcloud auth configure-docker us-central1-docker.pkg.dev

# Build imagen
docker build -t us-central1-docker.pkg.dev/TU-PROJECT-ID/sl-ct-integration/app:latest .

# Push imagen
docker push us-central1-docker.pkg.dev/TU-PROJECT-ID/sl-ct-integration/app:latest
```

#### 2. Crear Secret Manager Secrets

```bash
# Crear secrets
echo -n "https://tu-cuenta.saleslayer.com/api/v1" | \
  gcloud secrets create SL_BASE_URL --data-file=-

echo -n "tu_secret_key" | \
  gcloud secrets create SL_SECRET_KEY --data-file=-

echo -n "tu_project_key" | \
  gcloud secrets create CT_PROJECT_KEY --data-file=-

echo -n "tu_client_id" | \
  gcloud secrets create CT_CLIENT_ID --data-file=-

echo -n "tu_client_secret" | \
  gcloud secrets create CT_CLIENT_SECRET --data-file=-
```

#### 3. Deploy a Cloud Run

```bash
# Deploy service
gcloud run deploy sl-ct-integration \
  --image=us-central1-docker.pkg.dev/TU-PROJECT-ID/sl-ct-integration/app:latest \
  --platform=managed \
  --region=us-central1 \
  --cpu=1 \
  --memory=1Gi \
  --min-instances=1 \
  --max-instances=1 \
  --no-allow-unauthenticated \
  --set-env-vars="NODE_ENV=production,LOG_LEVEL=info" \
  --set-secrets="SL_BASE_URL=SL_BASE_URL:latest,SL_SECRET_KEY=SL_SECRET_KEY:latest,CT_PROJECT_KEY=CT_PROJECT_KEY:latest,CT_CLIENT_ID=CT_CLIENT_ID:latest,CT_CLIENT_SECRET=CT_CLIENT_SECRET:latest"
```

**Nota**: Cloud Run está optimizado para servicios HTTP. Para procesos long-running como este scheduler, **Compute Engine con PM2 es más apropiado**.

---

## Configuración Post-Deployment

### 1. Verificar Conectividad

```bash
# Ejecutar script de test de conexión
node scripts/testConnection.js

# Debe mostrar:
# ✅ Sales Layer connection: OK
# ✅ Commercetools connection: OK
```

### 2. Verificar Archivos de Mapeo

```bash
# Verificar que existen los archivos
ls -la mappings/

# Debe contener:
# - attributes.csv o attributes.xlsx
# - categories.xlsx o categories_complete.csv
```

### 3. Ejecutar Primera Sincronización Manual

```bash
# Sincronización completa inicial
npm start

# O sincronización delta
node scripts/syncDelta.js

# Verificar logs
tail -f logs/combined-*.log
```

### 4. Verificar Scheduler

```bash
# Verificar que el scheduler está corriendo
pm2 status  # Si usas PM2
pm2 logs sl-ct-integration

# Debe mostrar:
# 🕐 SYNC SCHEDULER INICIADO
# 📅 Horarios de ejecución: 9:00, 12:00, 15:00, 18:00
```

### 5. Configurar Alertas

#### AWS CloudWatch

```bash
# Crear alarma para errores
aws cloudwatch put-metric-alarm \
  --alarm-name sl-ct-integration-errors \
  --alarm-description "Alert on integration errors" \
  --metric-name Errors \
  --namespace AWS/Logs \
  --statistic Sum \
  --period 300 \
  --threshold 5 \
  --comparison-operator GreaterThanThreshold \
  --evaluation-periods 1
```

#### Azure Monitor

```bash
# Crear alert rule
az monitor metrics alert create \
  --name sl-ct-integration-errors \
  --resource-group sl-ct-integration-rg \
  --scopes /subscriptions/SUBSCRIPTION-ID/resourceGroups/sl-ct-integration-rg/providers/Microsoft.Web/sites/sl-ct-integration-app \
  --condition "count requests > 100" \
  --window-size 5m \
  --evaluation-frequency 1m
```

#### GCP Monitoring

```bash
# Crear alerta en Cloud Console
# Monitoring → Alerting → Create Policy
# Metric: logging.googleapis.com/log_entry_count
# Filter: severity >= ERROR
# Threshold: > 5 en 5 minutos
```

---

## Monitoreo y Mantenimiento

### Logs a Monitorear

1. **Application Logs** (`logs/combined-*.log`)
   - Sincronizaciones exitosas/fallidas
   - Errores de transformación
   - Problemas de conectividad

2. **PM2 Logs** (si aplica)
   - Reinicios automáticos
   - Uso de memoria
   - Crashes

3. **Cloud Provider Logs**
   - CloudWatch / Application Insights / Cloud Logging
   - Métricas de CPU y memoria
   - Network errors

### Comandos Útiles de Monitoreo

```bash
# Ver logs en tiempo real
pm2 logs sl-ct-integration --lines 100

# Ver estado de la aplicación
pm2 status

# Ver uso de recursos
pm2 monit

# Ver logs de sincronización
tail -f logs/combined-$(date +%Y-%m-%d).log

# Buscar errores en logs
grep -i error logs/combined-*.log

# Ver última sincronización
cat .last-sync-state.json
```

### Mantenimiento Regular

#### Diario
- ✅ Verificar que las sincronizaciones se ejecutan correctamente
- ✅ Revisar logs de errores

#### Semanal
- ✅ Verificar uso de disco (logs)
- ✅ Revisar métricas de rendimiento
- ✅ Validar datos sincronizados en Commercetools

#### Mensual
- ✅ Limpiar logs antiguos (>30 días)
- ✅ Revisar y actualizar dependencias
- ✅ Verificar costos de infraestructura

### Rotación de Logs

Los logs se rotan automáticamente por día gracias a `winston-daily-rotate-file`. Configuración recomendada:

```javascript
// Ya configurado en src/utils/logger.js
{
  datePattern: 'YYYY-MM-DD',
  maxSize: '20m',
  maxFiles: '30d'  // Mantener 30 días
}
```

### Backup de Estado

```bash
# Backup del archivo de estado
cp .last-sync-state.json .last-sync-state.json.backup

# Backup de archivos de mapeo
tar -czf mappings-backup-$(date +%Y%m%d).tar.gz mappings/

# Subir a cloud storage (ejemplo AWS S3)
aws s3 cp mappings-backup-*.tar.gz s3://tu-bucket/backups/
```

---

## Troubleshooting

### Problema: La aplicación no inicia

**Síntomas:**
```
Error: Cannot find module 'dotenv'
```

**Solución:**
```bash
# Reinstalar dependencias
rm -rf node_modules package-lock.json
npm install
```

---

### Problema: Errores de conexión a Sales Layer

**Síntomas:**
```
Error: Request failed with status code 401
```

**Solución:**
```bash
# Verificar credenciales
node scripts/testConnection.js

# Verificar variables de entorno
echo $SL_SECRET_KEY
cat .env | grep SL_

# Regenerar API Key en Sales Layer si es necesario
```

---

### Problema: Errores de conexión a Commercetools

**Síntomas:**
```
Error: invalid_client
```

**Solución:**
```bash
# Verificar credenciales
node scripts/testConnection.js

# Verificar scopes
echo $COMMERCETOOLS_SCOPES
# Debe ser: manage_project:tu_project_key

# Verificar región (URL correcta)
echo $CT_API_URL
echo $CT_AUTH_URL
```

---

### Problema: Scheduler no ejecuta sincronizaciones

**Síntomas:**
- No hay logs de sincronización en los horarios esperados

**Solución:**
```bash
# Verificar que el proceso está corriendo
pm2 status

# Verificar logs del scheduler
pm2 logs sl-ct-integration | grep "Ejecución programada"

# Verificar zona horaria
date
# Debe coincidir con TIMEZONE en syncScheduler.js

# Ejecutar manualmente para probar
node scripts/syncScheduler.js --run-now
```

---

### Problema: Uso alto de memoria

**Síntomas:**
```
PM2: Process killed - max memory restart
```

**Solución:**
```bash
# Aumentar límite de memoria en PM2
pm2 delete sl-ct-integration
# Editar ecosystem.config.cjs
max_memory_restart: '1G'  # Aumentar de 500M a 1G
pm2 start ecosystem.config.cjs

# O aumentar recursos del servidor
# AWS: Cambiar a t3.medium
# Azure: Escalar a B2
# GCP: Cambiar a e2-medium
```

---

### Problema: Archivos de mapeo no encontrados

**Síntomas:**
```
Error: ENOENT: no such file or directory, open 'mappings/attributes.csv'
```

**Solución:**
```bash
# Verificar que existen los archivos
ls -la mappings/

# Si faltan, subirlos desde local
scp -i key.pem mappings/* user@server:/opt/sl-ct-integration/mappings/

# Verificar permisos
chmod 644 mappings/*
```

---

### Problema: Logs no se generan

**Síntomas:**
- Carpeta `logs/` vacía

**Solución:**
```bash
# Verificar que existe la carpeta
mkdir -p logs

# Verificar permisos
chmod 755 logs

# Verificar configuración de LOG_LEVEL
echo $LOG_LEVEL
# Debe ser: info, debug, warn o error

# Ejecutar con verbose
LOG_LEVEL=debug node scripts/syncDelta.js
```

---

## Costos Estimados

### AWS

#### Opción EC2 + PM2
- **EC2 t3.small** (2 vCPU, 2GB RAM): ~$15/mes
- **EBS 20GB gp3**: ~$2/mes
- **Data Transfer**: ~$1-5/mes
- **CloudWatch Logs**: ~$1/mes
- **Total estimado**: **$19-23/mes**

#### Opción ECS Fargate
- **Fargate Task** (0.5 vCPU, 1GB RAM, 24/7): ~$15/mes
- **EFS Storage** (5GB): ~$1.50/mes
- **CloudWatch Logs**: ~$1/mes
- **ECR Storage**: ~$0.50/mes
- **Total estimado**: **$18-20/mes**

### Azure

#### Opción App Service
- **App Service Plan B1** (1 Core, 1.75GB RAM): ~$13/mes
- **Storage Account** (5GB): ~$0.10/mes
- **Application Insights**: ~$2/mes (primeros 5GB gratis)
- **Total estimado**: **$15-17/mes**

#### Opción Container Instances
- **Container Instance** (1 vCPU, 1GB RAM, 24/7): ~$30/mes
- **Azure Files** (5GB): ~$0.10/mes
- **Total estimado**: **$30-32/mes**

### Google Cloud Platform

#### Opción Compute Engine
- **e2-small** (2 vCPU, 2GB RAM): ~$14/mes
- **Persistent Disk** (20GB): ~$2/mes
- **Network Egress**: ~$1-5/mes
- **Cloud Logging**: ~$1/mes
- **Total estimado**: **$18-22/mes**

#### Opción Cloud Run
- **Cloud Run** (1 vCPU, 1GB RAM, always-on): ~$25/mes
- **Artifact Registry**: ~$0.50/mes
- **Secret Manager**: ~$0.10/mes
- **Total estimado**: **$25-27/mes**

### Recomendación de Costos

**Más económico**: Azure App Service (~$15/mes)
**Mejor balance**: AWS EC2 + PM2 (~$20/mes)
**Más escalable**: AWS ECS Fargate (~$18/mes)

---

## Checklist Final de Deployment

### Pre-Deployment
- [ ] Credenciales de Sales Layer obtenidas y verificadas
- [ ] Credenciales de Commercetools obtenidas y verificadas
- [ ] Cuenta cloud creada (AWS/Azure/GCP)
- [ ] Archivos de mapeo preparados
- [ ] Código fuente disponible (Git o ZIP)

### Durante Deployment
- [ ] Servidor/contenedor creado
- [ ] Node.js 18+ instalado
- [ ] Dependencias instaladas (`npm install`)
- [ ] Variables de entorno configuradas
- [ ] Archivos de mapeo subidos
- [ ] Test de conexión exitoso
- [ ] Primera sincronización manual exitosa

### Post-Deployment
- [ ] Scheduler configurado y corriendo
- [ ] Logs generándose correctamente
- [ ] Monitoreo configurado (CloudWatch/Insights/Logging)
- [ ] Alertas configuradas
- [ ] Backup de estado configurado
- [ ] Documentación entregada al equipo

### Validación Final
- [ ] Sincronización automática ejecutándose en horarios programados
- [ ] Productos sincronizándose correctamente en Commercetools
- [ ] Categorías sincronizándose correctamente
- [ ] Logs sin errores críticos
- [ ] Métricas de rendimiento aceptables

---

## Soporte y Contacto

### Documentación Adicional

- **Arquitectura**: `docs/architecture.md`
- **Operaciones**: `docs/operations.md`
- **Mapeos**: `docs/mappings.md`
- **Testing**: `docs/testing.md`

### Scripts Útiles

- `npm start` - Sincronización completa
- `node scripts/syncDelta.js` - Sincronización incremental
- `node scripts/testConnection.js` - Test de conectividad
- `node scripts/syncScheduler.js` - Iniciar scheduler

### Logs Importantes

- `logs/combined-*.log` - Logs de aplicación
- `logs/error-*.log` - Solo errores
- `.last-sync-state.json` - Estado de última sincronización

---

## Apéndice: Comandos Rápidos por Plataforma

### AWS EC2
```bash
# Conectar
ssh -i key.pem ec2-user@IP

# Ver logs
pm2 logs sl-ct-integration

# Reiniciar
pm2 restart sl-ct-integration

# Ver estado
pm2 status
```

### Azure App Service
```bash
# Ver logs
az webapp log tail --name sl-ct-integration-app --resource-group sl-ct-integration-rg

# Reiniciar
az webapp restart --name sl-ct-integration-app --resource-group sl-ct-integration-rg

# SSH
az webapp ssh --name sl-ct-integration-app --resource-group sl-ct-integration-rg
```

### GCP Compute Engine
```bash
# Conectar
gcloud compute ssh sl-ct-integration-vm --zone=us-central1-a

# Ver logs
pm2 logs sl-ct-integration

# Reiniciar
pm2 restart sl-ct-integration
```

---

**Versión del documento**: 1.0  
**Última actualización**: Diciembre 2024  
**Autor**: CRITERIA Smart Cataloging
