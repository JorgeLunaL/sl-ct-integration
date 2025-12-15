# Resumen Ejecutivo - Deployment Sales Layer → Commercetools

## 📋 Descripción del Proyecto

Aplicación Node.js que sincroniza automáticamente productos y categorías desde **Sales Layer PIM** hacia **Commercetools**, ejecutándose de forma continua con sincronizaciones programadas cada 3 horas durante horario laboral.

---

## 🎯 Requerimientos Mínimos

### Credenciales Necesarias

#### Sales Layer
- URL de API (Sales Layer API 2.0): `https://api2.saleslayer.com/rest`
- Secret Key (API Key)

#### Commercetools
- Project Key
- Client ID
- Client Secret
- API URL (según región)
- Auth URL (según región)

### Infraestructura Cloud

**Especificaciones mínimas:**
- **CPU**: 1-2 vCPUs
- **RAM**: 1-2 GB
- **Disco**: 20 GB
- **Sistema Operativo**: Linux (Ubuntu 22.04 o Amazon Linux 2023)
- **Runtime**: Node.js 18+

---

## 💰 Comparativa de Costos Mensuales

| Plataforma | Opción | Costo Estimado | Complejidad | Recomendado |
|------------|--------|----------------|-------------|-------------|
| **AWS** | EC2 t3.small + PM2 | $19-23/mes | Media | ⭐⭐⭐⭐⭐ |
| **AWS** | ECS Fargate | $18-20/mes | Alta | ⭐⭐⭐⭐ |
| **Azure** | App Service B1 | $15-17/mes | Baja | ⭐⭐⭐⭐⭐ |
| **Azure** | Container Instances | $30-32/mes | Media | ⭐⭐⭐ |
| **GCP** | Compute Engine e2-small | $18-22/mes | Media | ⭐⭐⭐⭐ |
| **GCP** | Cloud Run | $25-27/mes | Media | ⭐⭐⭐ |

**✅ Recomendación**: Azure App Service (más económico y simple) o AWS EC2 (mejor balance precio/control)

---

## 🚀 Opciones de Deployment

### Opción 1: AWS EC2 + PM2 (Recomendado)

**Ventajas:**
- ✅ Control total del servidor
- ✅ Fácil acceso por SSH
- ✅ PM2 para gestión de procesos
- ✅ Costo predecible

**Pasos resumidos:**
1. Crear instancia EC2 (t3.small)
2. Instalar Node.js 18 y PM2
3. Clonar código y configurar `.env`
4. Iniciar con `pm2 start ecosystem.config.cjs`
5. Configurar CloudWatch para monitoreo

**Tiempo estimado**: 30-45 minutos

---

### Opción 2: Azure App Service (Más Simple)

**Ventajas:**
- ✅ Deployment más simple
- ✅ Gestión automática de infraestructura
- ✅ Integración con Application Insights
- ✅ Costo más bajo

**Pasos resumidos:**
1. Crear App Service Plan (B1)
2. Crear Web App con Node.js 18
3. Configurar variables de entorno
4. Deploy desde Git o CLI
5. Habilitar Always On

**Tiempo estimado**: 20-30 minutos

---

### Opción 3: GCP Compute Engine + PM2

**Ventajas:**
- ✅ Similar a AWS EC2
- ✅ Integración con Google Cloud Logging
- ✅ Buen rendimiento

**Pasos resumidos:**
1. Crear VM (e2-small)
2. Instalar Node.js 18 y PM2
3. Configurar aplicación
4. Iniciar con PM2
5. Configurar Cloud Monitoring

**Tiempo estimado**: 30-45 minutos

---

## 📦 Archivos Necesarios para Deployment

### 1. Variables de Entorno (`.env`)

```env
# Sales Layer
SL_BASE_URL=https://api2.saleslayer.com/rest
SL_SECRET_KEY=tu_secret_key_aqui
SL_TIMEOUT=30000
SL_RETRIES=3

# Commercetools
CT_PROJECT_KEY=tu_project_key
CT_CLIENT_ID=tu_client_id
CT_CLIENT_SECRET=tu_client_secret
CT_API_URL=https://api.commercetools.com
CT_AUTH_URL=https://auth.commercetools.com

# Application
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

### 2. Archivos de Mapeo (carpeta `mappings/`)

- `attributes.csv` o `attributes.xlsx` - Mapeo de atributos
- `categories.xlsx` o `categories_complete.csv` - Mapeo de categorías

### 3. Código Fuente

- Todo el contenido del proyecto `sl-ct-integration/`

---

## ⚙️ Configuración del Scheduler

La aplicación incluye un scheduler automático que ejecuta sincronizaciones en los siguientes horarios:

- **9:00 AM**
- **12:00 PM**
- **3:00 PM**
- **6:00 PM**

**Días**: Lunes a Viernes  
**Zona horaria**: Configurable (por defecto: America/Mexico_City)

Para modificar horarios, editar `scripts/syncScheduler.js`:

```javascript
const SYNC_HOURS = [9, 12, 15, 18]; // Modificar según necesidad
const TIMEZONE = 'America/Mexico_City'; // Ajustar zona horaria
```

---

## 🔍 Verificación Post-Deployment

### 1. Test de Conectividad

```bash
node scripts/testConnection.js
```

**Salida esperada:**
```
✅ Sales Layer connection: OK
✅ Commercetools connection: OK
```

### 2. Sincronización Manual de Prueba

```bash
# Sincronización completa
npm start

# O sincronización incremental
node scripts/syncDelta.js
```

### 3. Verificar Scheduler

```bash
pm2 logs sl-ct-integration
```

**Salida esperada:**
```
🕐 SYNC SCHEDULER INICIADO
📅 Horarios de ejecución: 9:00, 12:00, 15:00, 18:00
✅ Scheduler activo y esperando...
```

### 4. Verificar Logs

```bash
tail -f logs/combined-*.log
```

Debe mostrar actividad de sincronización sin errores críticos.

---

## 📊 Monitoreo y Alertas

### Logs Importantes

| Archivo | Descripción |
|---------|-------------|
| `logs/combined-*.log` | Todos los logs de la aplicación |
| `logs/error-*.log` | Solo errores |
| `.last-sync-state.json` | Estado de última sincronización |

### Métricas a Monitorear

- ✅ **Sincronizaciones exitosas/fallidas**
- ✅ **Tiempo de ejecución** (debe ser < 10 minutos)
- ✅ **Uso de memoria** (debe ser < 500 MB)
- ✅ **Errores de API** (Sales Layer o Commercetools)
- ✅ **Disponibilidad del servicio** (uptime > 99%)

### Configurar Alertas

**AWS CloudWatch:**
- Alerta si errores > 5 en 5 minutos
- Alerta si uso de memoria > 80%

**Azure Application Insights:**
- Alerta si tasa de errores > 5%
- Alerta si tiempo de respuesta > 30s

**GCP Cloud Monitoring:**
- Alerta si log entries con severity ERROR > 5
- Alerta si CPU > 80%

---

## 🛠️ Mantenimiento

### Tareas Diarias
- ✅ Verificar que sincronizaciones se ejecutan correctamente
- ✅ Revisar logs de errores

### Tareas Semanales
- ✅ Verificar uso de disco (logs)
- ✅ Validar datos en Commercetools

### Tareas Mensuales
- ✅ Limpiar logs antiguos (>30 días)
- ✅ Actualizar dependencias si hay parches de seguridad
- ✅ Revisar costos de infraestructura

### Comandos Útiles

```bash
# Ver estado
pm2 status

# Ver logs en tiempo real
pm2 logs sl-ct-integration --lines 100

# Reiniciar aplicación
pm2 restart sl-ct-integration

# Ver uso de recursos
pm2 monit

# Buscar errores en logs
grep -i error logs/combined-*.log

# Ver última sincronización
cat .last-sync-state.json
```

---

## 🚨 Troubleshooting Rápido

### Problema: Aplicación no inicia

```bash
# Reinstalar dependencias
rm -rf node_modules
npm install
pm2 restart sl-ct-integration
```

### Problema: Error de conexión a Sales Layer

```bash
# Verificar credenciales
node scripts/testConnection.js
echo $SL_SECRET_KEY
```

### Problema: Error de conexión a Commercetools

```bash
# Verificar credenciales y scopes
node scripts/testConnection.js
echo $CT_CLIENT_ID
echo $CT_CLIENT_SECRET
```

### Problema: Scheduler no ejecuta

```bash
# Verificar proceso
pm2 status

# Ejecutar manualmente
node scripts/syncScheduler.js --run-now

# Ver logs del scheduler
pm2 logs sl-ct-integration | grep "Ejecución programada"
```

### Problema: Uso alto de memoria

```bash
# Aumentar límite en ecosystem.config.cjs
max_memory_restart: '1G'

# Reiniciar
pm2 delete sl-ct-integration
pm2 start ecosystem.config.cjs
```

---

## 📞 Soporte

### Documentación Completa

Para instrucciones detalladas paso a paso, consultar:
- **`DEPLOYMENT_GUIDE.md`** - Guía completa de deployment
- **`docs/architecture.md`** - Arquitectura del sistema
- **`docs/operations.md`** - Operaciones y mantenimiento
- **`README.md`** - Documentación general

### Scripts Disponibles

```bash
npm start                      # Sincronización completa
npm run dev                    # Modo desarrollo (watch)
npm test                       # Ejecutar tests
node scripts/syncDelta.js      # Sincronización incremental
node scripts/testConnection.js # Test de conectividad
node scripts/syncScheduler.js  # Iniciar scheduler
```

---

## ✅ Checklist de Deployment

### Pre-Deployment
- [ ] Credenciales de Sales Layer verificadas
- [ ] Credenciales de Commercetools verificadas
- [ ] Cuenta cloud creada
- [ ] Archivos de mapeo preparados

### Durante Deployment
- [ ] Servidor creado
- [ ] Node.js 18+ instalado
- [ ] Código desplegado
- [ ] Variables de entorno configuradas
- [ ] Test de conexión exitoso

### Post-Deployment
- [ ] Scheduler corriendo
- [ ] Logs generándose
- [ ] Monitoreo configurado
- [ ] Primera sincronización exitosa
- [ ] Alertas configuradas

---

## 📈 Próximos Pasos

1. **Elegir plataforma cloud** (AWS, Azure o GCP)
2. **Preparar credenciales** (Sales Layer + Commercetools)
3. **Seguir guía de deployment** según plataforma elegida
4. **Ejecutar checklist de verificación**
5. **Configurar monitoreo y alertas**
6. **Documentar accesos** para el equipo

---

**Tiempo total estimado de deployment**: 30-60 minutos  
**Nivel de dificultad**: Medio  
**Conocimientos requeridos**: Básicos de Linux, Node.js y cloud computing

---

**Para deployment detallado paso a paso, consultar `DEPLOYMENT_GUIDE.md`**
