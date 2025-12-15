# Arquitectura y Diagramas de Deployment

## 📐 Arquitectura General del Sistema

```
┌─────────────────────────────────────────────────────────────────┐
│                         SALES LAYER PIM                         │
│                    (Fuente de Datos Maestra)                    │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             │ HTTPS/REST API
                             │ (Polling cada 3 horas)
                             │
┌────────────────────────────▼────────────────────────────────────┐
│                    INTEGRATION SERVICE                          │
│                      (Node.js 18+ App)                          │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐  │
│  │              SCHEDULER (node-cron)                      │  │
│  │  Horarios: 9:00, 12:00, 15:00, 18:00 (L-V)            │  │
│  └─────────────────────────────────────────────────────────┘  │
│                             │                                   │
│  ┌─────────────────────────▼───────────────────────────────┐  │
│  │         SALES LAYER CLIENT (axios)                      │  │
│  │  • Obtener productos                                    │  │
│  │  • Obtener categorías                                   │  │
│  │  • Filtrar por fecha (delta sync)                       │  │
│  └─────────────────────────┬───────────────────────────────┘  │
│                             │                                   │
│  ┌─────────────────────────▼───────────────────────────────┐  │
│  │         DATA TRANSFORMERS                               │  │
│  │  • Cargar mapeos (CSV/XLSX)                            │  │
│  │  • Transformar estructura de datos                      │  │
│  │  • Aplicar reglas de negocio                           │  │
│  │  • Validar datos                                        │  │
│  └─────────────────────────┬───────────────────────────────┘  │
│                             │                                   │
│  ┌─────────────────────────▼───────────────────────────────┐  │
│  │      COMMERCETOOLS CLIENT (SDK oficial)                 │  │
│  │  • Crear/actualizar productos                           │  │
│  │  • Crear/actualizar categorías                          │  │
│  │  • Gestionar versiones                                  │  │
│  └─────────────────────────┬───────────────────────────────┘  │
│                             │                                   │
│  ┌─────────────────────────▼───────────────────────────────┐  │
│  │         LOGGER (Winston)                                │  │
│  │  • Logs estructurados                                   │  │
│  │  • Rotación diaria                                      │  │
│  │  • Niveles: error, warn, info, debug                   │  │
│  └─────────────────────────────────────────────────────────┘  │
│                                                                 │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             │ HTTPS/REST API
                             │ (OAuth2 + SDK)
                             │
┌────────────────────────────▼────────────────────────────────────┐
│                    COMMERCETOOLS PLATFORM                       │
│                  (Destino - eCommerce Backend)                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🏗️ Arquitecturas de Deployment por Plataforma

### AWS - Opción 1: EC2 + PM2

```
┌─────────────────────────────────────────────────────────────────┐
│                          AWS CLOUD                              │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │                    VPC (Virtual Private Cloud)           │  │
│  │                                                          │  │
│  │  ┌────────────────────────────────────────────────────┐ │  │
│  │  │              Availability Zone A                   │ │  │
│  │  │                                                    │ │  │
│  │  │  ┌──────────────────────────────────────────────┐ │ │  │
│  │  │  │         EC2 Instance (t3.small)              │ │ │  │
│  │  │  │  ┌────────────────────────────────────────┐  │ │ │  │
│  │  │  │  │  OS: Amazon Linux 2023 / Ubuntu 22.04 │  │ │ │  │
│  │  │  │  │  Node.js: 18+                         │  │ │ │  │
│  │  │  │  │  PM2: Process Manager                 │  │ │ │  │
│  │  │  │  └────────────────────────────────────────┘  │ │ │  │
│  │  │  │  ┌────────────────────────────────────────┐  │ │ │  │
│  │  │  │  │  Application Files                     │  │ │ │  │
│  │  │  │  │  • src/                                │  │ │ │  │
│  │  │  │  │  • scripts/                            │  │ │ │  │
│  │  │  │  │  • mappings/                           │  │ │ │  │
│  │  │  │  │  • .env                                │  │ │ │  │
│  │  │  │  └────────────────────────────────────────┘  │ │ │  │
│  │  │  │  ┌────────────────────────────────────────┐  │ │ │  │
│  │  │  │  │  EBS Volume (20 GB gp3)                │  │ │ │  │
│  │  │  │  │  • logs/ (rotación diaria)             │  │ │ │  │
│  │  │  │  │  • .last-sync-state.json               │  │ │ │  │
│  │  │  │  └────────────────────────────────────────┘  │ │ │  │
│  │  │  └──────────────────────────────────────────────┘ │ │  │
│  │  │                                                    │ │  │
│  │  │  ┌──────────────────────────────────────────────┐ │ │  │
│  │  │  │      Security Group                          │ │ │  │
│  │  │  │  • Inbound: SSH (22) desde IP específica     │ │ │  │
│  │  │  │  • Outbound: HTTPS (443) hacia internet      │ │ │  │
│  │  │  └──────────────────────────────────────────────┘ │ │  │
│  │  └────────────────────────────────────────────────────┘ │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              CloudWatch (Monitoreo)                      │  │
│  │  • Logs: /var/log/messages, application logs            │  │
│  │  • Métricas: CPU, Memory, Disk, Network                 │  │
│  │  • Alarmas: Errores, uso de recursos                    │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              Elastic IP (Opcional)                       │  │
│  │  IP pública fija para acceso SSH                         │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

**Flujo de Datos:**
1. Scheduler ejecuta cada 3 horas
2. Aplicación consulta Sales Layer API
3. Transforma datos según mapeos
4. Sincroniza con Commercetools API
5. Logs almacenados en EBS
6. CloudWatch monitorea métricas

---

### AWS - Opción 2: ECS Fargate

```
┌─────────────────────────────────────────────────────────────────┐
│                          AWS CLOUD                              │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │                    ECS Cluster                           │  │
│  │                                                          │  │
│  │  ┌────────────────────────────────────────────────────┐ │  │
│  │  │         Fargate Task (Serverless)                  │ │  │
│  │  │  CPU: 0.5 vCPU | Memory: 1 GB                     │ │  │
│  │  │                                                    │ │  │
│  │  │  ┌──────────────────────────────────────────────┐ │ │  │
│  │  │  │  Docker Container                            │ │ │  │
│  │  │  │  Image: ECR/sl-ct-integration:latest         │ │ │  │
│  │  │  │  ┌────────────────────────────────────────┐  │ │ │  │
│  │  │  │  │  Node.js 18 Alpine                     │  │ │ │  │
│  │  │  │  │  • Application Code                    │  │ │ │  │
│  │  │  │  │  • Scheduler (node-cron)               │  │ │ │  │
│  │  │  │  └────────────────────────────────────────┘  │ │ │  │
│  │  │  └──────────────────────────────────────────────┘ │ │  │
│  │  │                                                    │ │  │
│  │  │  ┌──────────────────────────────────────────────┐ │ │  │
│  │  │  │  Environment Variables                       │ │ │  │
│  │  │  │  • NODE_ENV=production                       │ │ │  │
│  │  │  │  • LOG_LEVEL=info                            │ │ │  │
│  │  │  └──────────────────────────────────────────────┘ │ │  │
│  │  │                                                    │ │  │
│  │  │  ┌──────────────────────────────────────────────┐ │ │  │
│  │  │  │  Secrets (from Secrets Manager)              │ │ │  │
│  │  │  │  • SL_SECRET_KEY                             │ │ │  │
│  │  │  │  • CT_CLIENT_SECRET                          │ │ │  │
│  │  │  └──────────────────────────────────────────────┘ │ │  │
│  │  └────────────────────────────────────────────────────┘ │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              ECR (Container Registry)                    │  │
│  │  Repository: sl-ct-integration                           │  │
│  │  Images: latest, v1.0.0, etc.                            │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              EFS (Elastic File System)                   │  │
│  │  Mount: /app/logs                                        │  │
│  │  Mount: /app/mappings                                    │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              CloudWatch Logs                             │  │
│  │  Log Group: /ecs/sl-ct-integration                       │  │
│  │  Retention: 30 días                                      │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              Secrets Manager                             │  │
│  │  • sl-ct/SL_SECRET_KEY                                   │  │
│  │  • sl-ct/CT_CLIENT_SECRET                                │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

**Ventajas:**
- Serverless (sin gestión de servidores)
- Escalado automático
- Alta disponibilidad
- Integración nativa con AWS

---

### Azure - App Service

```
┌─────────────────────────────────────────────────────────────────┐
│                        AZURE CLOUD                              │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              Resource Group: sl-ct-integration-rg        │  │
│  │                                                          │  │
│  │  ┌────────────────────────────────────────────────────┐ │  │
│  │  │         App Service Plan (B1)                      │ │  │
│  │  │  1 Core | 1.75 GB RAM | Linux                     │ │  │
│  │  │                                                    │ │  │
│  │  │  ┌──────────────────────────────────────────────┐ │ │  │
│  │  │  │  Web App: sl-ct-integration-app              │ │ │  │
│  │  │  │  Runtime: Node.js 18 LTS                     │ │ │  │
│  │  │  │  ┌────────────────────────────────────────┐  │ │ │  │
│  │  │  │  │  Application Code                      │  │ │ │  │
│  │  │  │  │  • Deployed from Git/ZIP               │  │ │ │  │
│  │  │  │  │  • Startup: node scripts/syncScheduler │  │ │ │  │
│  │  │  │  └────────────────────────────────────────┘  │ │ │  │
│  │  │  │  ┌────────────────────────────────────────┐  │ │ │  │
│  │  │  │  │  Application Settings (env vars)       │  │ │ │  │
│  │  │  │  │  • NODE_ENV=production                 │  │ │ │  │
│  │  │  │  │  • SL_SECRET_KEY=***                   │  │ │ │  │
│  │  │  │  │  • CT_CLIENT_SECRET=***                │  │ │ │  │
│  │  │  │  └────────────────────────────────────────┘  │ │ │  │
│  │  │  │  ┌────────────────────────────────────────┐  │ │ │  │
│  │  │  │  │  Configuration                         │  │ │ │  │
│  │  │  │  │  • Always On: Enabled                  │  │ │ │  │
│  │  │  │  │  • HTTP 2.0: Enabled                   │  │ │ │  │
│  │  │  │  └────────────────────────────────────────┘  │ │ │  │
│  │  │  └──────────────────────────────────────────────┘ │ │  │
│  │  └────────────────────────────────────────────────────┘ │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              Storage Account: slctintegrationst          │  │
│  │  ┌────────────────────────────────────────────────────┐  │  │
│  │  │  File Share: logs                                  │  │  │
│  │  │  Mounted at: /app/logs                             │  │  │
│  │  │  • combined-*.log                                  │  │  │
│  │  │  • error-*.log                                     │  │  │
│  │  └────────────────────────────────────────────────────┘  │  │
│  │  ┌────────────────────────────────────────────────────┐  │  │
│  │  │  File Share: mappings                              │  │  │
│  │  │  Mounted at: /app/mappings                         │  │  │
│  │  │  • attributes.csv                                  │  │  │
│  │  │  • categories.xlsx                                 │  │  │
│  │  └────────────────────────────────────────────────────┘  │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │         Application Insights: sl-ct-integration-insights │  │
│  │  • Performance monitoring                                │  │
│  │  • Error tracking                                        │  │
│  │  • Custom metrics                                        │  │
│  │  • Alertas configurables                                 │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

**Ventajas:**
- Deployment más simple
- Gestión automática de infraestructura
- Integración nativa con Azure Files
- Monitoreo con Application Insights

---

### GCP - Compute Engine

```
┌─────────────────────────────────────────────────────────────────┐
│                    GOOGLE CLOUD PLATFORM                        │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │                    VPC Network                           │  │
│  │                                                          │  │
│  │  ┌────────────────────────────────────────────────────┐ │  │
│  │  │         Compute Engine VM                          │ │  │
│  │  │  Name: sl-ct-integration-vm                        │ │  │
│  │  │  Machine Type: e2-small (2 vCPU, 2 GB)            │ │  │
│  │  │  Zone: us-central1-a                               │ │  │
│  │  │                                                    │ │  │
│  │  │  ┌──────────────────────────────────────────────┐ │ │  │
│  │  │  │  OS: Ubuntu 22.04 LTS                        │ │ │  │
│  │  │  │  Node.js: 18+                                │ │ │  │
│  │  │  │  PM2: Process Manager                        │ │ │  │
│  │  │  └──────────────────────────────────────────────┘ │ │  │
│  │  │  ┌──────────────────────────────────────────────┐ │ │  │
│  │  │  │  Application Files                           │ │ │  │
│  │  │  │  Path: /opt/sl-ct-integration                │ │ │  │
│  │  │  │  • src/                                      │ │ │  │
│  │  │  │  • scripts/                                  │ │ │  │
│  │  │  │  • mappings/                                 │ │ │  │
│  │  │  │  • .env                                      │ │ │  │
│  │  │  └──────────────────────────────────────────────┘ │ │  │
│  │  │  ┌──────────────────────────────────────────────┐ │ │  │
│  │  │  │  Persistent Disk (20 GB SSD)                 │ │ │  │
│  │  │  │  • logs/ (rotación diaria)                   │ │ │  │
│  │  │  │  • .last-sync-state.json                     │ │ │  │
│  │  │  └──────────────────────────────────────────────┘ │ │  │
│  │  │                                                    │ │  │
│  │  │  ┌──────────────────────────────────────────────┐ │ │  │
│  │  │  │      Firewall Rules                          │ │ │  │
│  │  │  │  • Ingress: SSH (22) desde IP específica     │ │ │  │
│  │  │  │  • Egress: HTTPS (443) hacia internet        │ │ │  │
│  │  │  └──────────────────────────────────────────────┘ │ │  │
│  │  └────────────────────────────────────────────────────┘ │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              Cloud Logging                               │  │
│  │  • System logs                                           │  │
│  │  • Application logs                                      │  │
│  │  • Filtros y búsquedas avanzadas                         │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              Cloud Monitoring                            │  │
│  │  • CPU, Memory, Disk, Network                            │  │
│  │  • Uptime checks                                         │  │
│  │  • Alertas configurables                                 │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              Secret Manager (Opcional)                   │  │
│  │  • SL_SECRET_KEY                                         │  │
│  │  • CT_CLIENT_SECRET                                      │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🔄 Flujo de Sincronización Detallado

```
┌─────────────────────────────────────────────────────────────────┐
│                    FLUJO DE SINCRONIZACIÓN                      │
└─────────────────────────────────────────────────────────────────┘

1. INICIO (Scheduler o Manual)
   │
   ├─→ [9:00, 12:00, 15:00, 18:00] ← Horarios programados
   │
   ▼
2. LEER ESTADO ANTERIOR
   │
   ├─→ Leer .last-sync-state.json
   ├─→ Obtener timestamp de última sincronización
   │
   ▼
3. CONSULTAR SALES LAYER
   │
   ├─→ GET /api/v1/products?modified_since={timestamp}
   ├─→ GET /api/v1/categories?modified_since={timestamp}
   ├─→ Paginación automática si hay muchos resultados
   │
   ▼
4. CARGAR MAPEOS
   │
   ├─→ Leer mappings/attributes.csv
   ├─→ Leer mappings/categories.xlsx
   ├─→ Construir diccionarios de mapeo en memoria
   │
   ▼
5. TRANSFORMAR DATOS
   │
   ├─→ Para cada producto de Sales Layer:
   │   ├─→ Aplicar mapeo de atributos
   │   ├─→ Transformar estructura a formato Commercetools
   │   ├─→ Validar datos requeridos
   │   └─→ Generar objeto ProductDraft
   │
   ├─→ Para cada categoría de Sales Layer:
   │   ├─→ Aplicar mapeo de categorías
   │   ├─→ Transformar estructura
   │   └─→ Generar objeto CategoryDraft
   │
   ▼
6. SINCRONIZAR CON COMMERCETOOLS
   │
   ├─→ Para cada categoría:
   │   ├─→ Buscar si existe (por key)
   │   ├─→ Si existe: Actualizar (con version control)
   │   └─→ Si no existe: Crear nueva
   │
   ├─→ Para cada producto:
   │   ├─→ Buscar si existe (por key)
   │   ├─→ Si existe: Actualizar (con version control)
   │   └─→ Si no existe: Crear nuevo
   │
   ▼
7. REGISTRAR RESULTADOS
   │
   ├─→ Logs estructurados (Winston):
   │   ├─→ INFO: Productos/categorías sincronizados
   │   ├─→ WARN: Datos omitidos o transformaciones parciales
   │   └─→ ERROR: Fallos de API o validación
   │
   ├─→ Actualizar .last-sync-state.json:
   │   ├─→ timestamp: fecha/hora actual
   │   ├─→ productsProcessed: cantidad
   │   └─→ categoriesProcessed: cantidad
   │
   ▼
8. FIN
   │
   └─→ Esperar próxima ejecución programada


┌─────────────────────────────────────────────────────────────────┐
│                    MANEJO DE ERRORES                            │
└─────────────────────────────────────────────────────────────────┘

Error en Sales Layer API
├─→ Retry automático (3 intentos)
├─→ Backoff exponencial
└─→ Si falla: Log error y continuar con siguiente item

Error en Commercetools API
├─→ Retry automático (según SDK)
├─→ Si es error de versión: Refetch y reintentar
└─→ Si falla: Log error y continuar con siguiente item

Error en Transformación
├─→ Log warning con detalles del item
├─→ Omitir item problemático
└─→ Continuar con siguiente item

Error Crítico (sin conexión, credenciales inválidas)
├─→ Log error crítico
├─→ Enviar alerta (si está configurada)
└─→ Terminar ejecución con exit code 1
```

---

## 📊 Modelo de Datos

### Sales Layer → Commercetools Mapping

```
┌─────────────────────────────────────────────────────────────────┐
│                    PRODUCTO (Sales Layer)                       │
└─────────────────────────────────────────────────────────────────┘
{
  "id": "12345",
  "sku": "PROD-001",
  "name": "Producto Ejemplo",
  "description": "Descripción del producto",
  "price": 99.99,
  "category_id": "CAT-001",
  "attributes": {
    "color": "Rojo",
    "size": "M",
    "material": "Algodón"
  }
}
                            │
                            │ TRANSFORMACIÓN
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│                  PRODUCTO (Commercetools)                       │
└─────────────────────────────────────────────────────────────────┘
{
  "key": "prod-001",
  "productType": {
    "typeId": "product-type",
    "key": "coflex-product"
  },
  "name": {
    "es-MX": "Producto Ejemplo",
    "en-US": "Example Product"
  },
  "slug": {
    "es-MX": "producto-ejemplo",
    "en-US": "example-product"
  },
  "masterVariant": {
    "sku": "PROD-001",
    "prices": [{
      "value": {
        "centAmount": 9999,
        "currencyCode": "MXN"
      }
    }],
    "attributes": [
      {"name": "color", "value": "Rojo"},
      {"name": "size", "value": "M"},
      {"name": "material", "value": "Algodón"}
    ]
  },
  "categories": [{
    "typeId": "category",
    "key": "cat-001"
  }]
}
```

---

## 🔐 Seguridad y Credenciales

### Gestión de Secrets por Plataforma

```
┌─────────────────────────────────────────────────────────────────┐
│                    AWS - Secrets Manager                        │
└─────────────────────────────────────────────────────────────────┘

Secrets:
├─→ sl-ct/SL_BASE_URL
├─→ sl-ct/SL_SECRET_KEY
├─→ sl-ct/CT_PROJECT_KEY
├─→ sl-ct/CT_CLIENT_ID
└─→ sl-ct/CT_CLIENT_SECRET

Acceso:
├─→ IAM Role: ecsTaskExecutionRole
├─→ Policy: secretsmanager:GetSecretValue
└─→ Inyección automática en Task Definition


┌─────────────────────────────────────────────────────────────────┐
│                Azure - Application Settings                     │
└─────────────────────────────────────────────────────────────────┘

Configuration:
├─→ Application Settings (variables públicas)
│   ├─→ NODE_ENV=production
│   └─→ LOG_LEVEL=info
│
└─→ Connection Strings / Secrets (encriptadas)
    ├─→ SL_SECRET_KEY
    └─→ CT_CLIENT_SECRET

Acceso:
├─→ Managed Identity (opcional)
└─→ Inyección automática como env vars


┌─────────────────────────────────────────────────────────────────┐
│                    GCP - Secret Manager                         │
└─────────────────────────────────────────────────────────────────┘

Secrets:
├─→ SL_SECRET_KEY
├─→ CT_CLIENT_SECRET
└─→ (otros secrets sensibles)

Acceso:
├─→ Service Account con rol secretmanager.secretAccessor
├─→ Inyección en Cloud Run o lectura desde VM
└─→ Versioning automático de secrets
```

---

## 📈 Escalabilidad y Alta Disponibilidad

### Escenarios de Crecimiento

```
┌─────────────────────────────────────────────────────────────────┐
│              ESCENARIO 1: Pocos Productos (<1000)               │
└─────────────────────────────────────────────────────────────────┘

Configuración Actual (Suficiente):
├─→ 1 instancia / container
├─→ 1-2 vCPU, 1-2 GB RAM
├─→ Sincronización cada 3 horas
└─→ Tiempo de sync: < 5 minutos


┌─────────────────────────────────────────────────────────────────┐
│            ESCENARIO 2: Productos Medianos (1K-10K)             │
└─────────────────────────────────────────────────────────────────┘

Optimizaciones Recomendadas:
├─→ Aumentar recursos: 2 vCPU, 2-4 GB RAM
├─→ Implementar procesamiento paralelo (batches)
├─→ Optimizar queries a Commercetools (bulk operations)
└─→ Tiempo de sync esperado: 10-20 minutos


┌─────────────────────────────────────────────────────────────────┐
│            ESCENARIO 3: Muchos Productos (>10K)                 │
└─────────────────────────────────────────────────────────────────┘

Arquitectura Escalada:
├─→ Múltiples workers (queue-based)
├─→ AWS SQS / Azure Queue / GCP Pub/Sub
├─→ Procesamiento paralelo con límites de rate
├─→ Cache de datos frecuentes (Redis)
└─→ Monitoreo avanzado y alertas


┌─────────────────────────────────────────────────────────────────┐
│                  ALTA DISPONIBILIDAD                            │
└─────────────────────────────────────────────────────────────────┘

Estrategias:
├─→ Multi-AZ deployment (AWS/Azure/GCP)
├─→ Health checks y auto-restart (PM2 / container orchestration)
├─→ Backup automático de estado (.last-sync-state.json)
├─→ Alertas en caso de fallos consecutivos
└─→ Documentación de procedimientos de recuperación
```

---

## 🎯 Recomendaciones Finales

### Matriz de Decisión

| Criterio | AWS EC2 | AWS ECS | Azure App Service | GCP Compute |
|----------|---------|---------|-------------------|-------------|
| **Costo** | ⭐⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ |
| **Simplicidad** | ⭐⭐⭐ | ⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐ |
| **Control** | ⭐⭐⭐⭐⭐ | ⭐⭐⭐ | ⭐⭐⭐ | ⭐⭐⭐⭐⭐ |
| **Escalabilidad** | ⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐ |
| **Mantenimiento** | ⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐ |

### Recomendación por Perfil

**Equipo pequeño, presupuesto limitado:**
→ **Azure App Service** (más simple y económico)

**Equipo técnico, necesita control:**
→ **AWS EC2 + PM2** (balance ideal)

**Necesita alta escalabilidad futura:**
→ **AWS ECS Fargate** (serverless y escalable)

**Ya usa Google Cloud:**
→ **GCP Compute Engine** (integración nativa)

---

**Documento complementario a `DEPLOYMENT_GUIDE.md`**
