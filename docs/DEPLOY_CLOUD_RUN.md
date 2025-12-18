# Guía de Deploy en Google Cloud Run

Esta guía está diseñada para ser seguida paso a paso.

---

## 📋 Antes de empezar (Requisitos)

Tu cliente necesita tener:
- ✅ Una cuenta de Google (Gmail)
- ✅ Tarjeta de crédito/débito (GCP requiere método de pago, aunque hay $300 USD gratis)
- ✅ Las credenciales de Sales Layer y Commercetools (las proporcionas tú)

---

## PARTE 1: Crear cuenta y proyecto en Google Cloud (5-10 min)

### 1.1 Acceder a Google Cloud Console

> "Vamos a crear tu cuenta en Google Cloud. Abre tu navegador y ve a cloud.google.com"

**Acciones en pantalla:**
1. Ir a **https://cloud.google.com**
2. Click en **"Comenzar gratis"** o **"Get started for free"**
3. Iniciar sesión con cuenta de Google
4. Aceptar términos y condiciones
5. Ingresar información de facturación (tranquilo, hay $300 USD de crédito gratis por 90 días)

---

### 1.2: Crear un proyecto nuevo

> "Ahora vamos a crear un proyecto. Un proyecto es como una carpeta donde vivirá nuestra aplicación."

**Acciones en pantalla:**
1. En la consola de GCP (https://console.cloud.google.com)
2. Click en el selector de proyectos (arriba a la izquierda, junto al logo de Google Cloud)
3. Click en **"Nuevo Proyecto"** / **"New Project"**
4. Nombre del proyecto: `sl-ct-integration` (o el nombre que prefiera el cliente)
5. Click **"Crear"** / **"Create"**
6. **IMPORTANTE**: Esperar a que se cree y luego seleccionarlo en el menú desplegable

---

## PARTE 2: Habilitar APIs necesarias (2 min)

### 2.1: Habilitar Cloud Run y Artifact Registry

> "Google Cloud tiene muchos servicios. Necesitamos activar los que vamos a usar."

**Acciones en pantalla:**
1. En la barra de búsqueda superior, escribir: **"Cloud Run API"**
2. Click en el resultado **"Cloud Run API"**
3. Click en **"Habilitar"** / **"Enable"**
4. Esperar unos segundos

5. Repetir para **"Artifact Registry API"**:
   - Buscar: **"Artifact Registry API"**
   - Click en **"Habilitar"** / **"Enable"**

6. Repetir para **"Cloud Build API"**:
   - Buscar: **"Cloud Build API"**
   - Click en **"Habilitar"** / **"Enable"**

7. Repetir para **"Cloud Scheduler API"** (para programar ejecuciones):
   - Buscar: **"Cloud Scheduler API"**
   - Click en **"Habilitar"** / **"Enable"**

---

## PARTE 3: Subir el código usando Cloud Shell (10 min)

### 3.1: Abrir Cloud Shell

> "Cloud Shell es una terminal en la nube. No necesitas instalar nada en tu computadora."

**Acciones en pantalla:**
1. Click en el ícono de terminal **">_"** en la esquina superior derecha
2. Esperar a que se abra la terminal (puede tardar 30 segundos la primera vez)
3. Verás una terminal negra en la parte inferior de la pantalla

---

### Descargar el código del proyecto

> "Ahora vamos a descargar el código de la integración."

**Comandos a escribir en Cloud Shell:**

```bash
# Clonar el repositorio (reemplazar con la URL real)
git clone <URL_DEL_REPOSITORIO> sl-ct-integration

# Entrar a la carpeta del proyecto
cd sl-ct-integration

# Verificar que estamos en el lugar correcto
ls -la
```

**Nota para el video:** Deberías ver archivos como `package.json`, `Dockerfile`, carpeta `src/`, etc.

---

### Configurar las credenciales

**Narración:**
> "Ahora vamos a configurar las credenciales de Sales Layer y Commercetools. Esto es información sensible, así que la guardaremos de forma segura."

**Comandos:**

```bash
# Copiar el archivo de ejemplo
cp .env.example .env

# Abrir el editor de Cloud Shell
cloudshell edit .env
```

**Acciones en pantalla:**
1. Se abrirá un editor de texto
2. Reemplazar los valores con las credenciales reales:

```env
# Sales Layer
SL_BASE_URL=https://api2.saleslayer.com/rest
SL_SECRET_KEY=AQUI_VA_TU_SECRET_KEY

# Comportamiento recomendado
SL_DISABLE_METADATA=true
SL_B2B_FALLBACK_IF_MISSING=true
SL_HTTP_TIMEOUT_MS=30000

# Commercetools
CT_PROJECT_KEY=AQUI_VA_TU_PROJECT_KEY
CT_CLIENT_ID=AQUI_VA_TU_CLIENT_ID
CT_CLIENT_SECRET=AQUI_VA_TU_CLIENT_SECRET
CT_API_URL=https://api.us-central1.gcp.commercetools.com
CT_AUTH_URL=https://auth.us-central1.gcp.commercetools.com

# Aplicación
NODE_ENV=production
LOG_LEVEL=info
```

3. **Guardar**: `Ctrl+S` o `Cmd+S`

---

## Crear el repositorio de imágenes (3 min)

### 4.1: Crear Artifact Registry

> "Necesitamos un lugar donde guardar nuestra aplicación empaquetada. Esto se llama Artifact Registry."

**Comandos en Cloud Shell:**

```bash
# Configurar la región (us-central1 es económica y estable)
gcloud config set run/region us-central1

# Crear el repositorio de imágenes Docker
gcloud artifacts repositories create sl-ct-repo \
  --repository-format=docker \
  --location=us-central1 \
  --description="Repositorio para integración Sales Layer - Commercetools"
```

**Esperar mensaje de éxito:** `Created repository [sl-ct-repo].`

---

## Construir y subir la imagen (5-8 min)

### 5.1: Construir la imagen Docker

> "Ahora vamos a empaquetar nuestra aplicación en una imagen Docker. Esto puede tardar unos minutos."

**Comandos:**

```bash
# Obtener el ID del proyecto
PROJECT_ID=$(gcloud config get-value project)
echo "Tu proyecto es: $PROJECT_ID"

# Construir y subir la imagen (esto tarda 2-5 minutos)
gcloud builds submit --tag us-central1-docker.pkg.dev/$PROJECT_ID/sl-ct-repo/sl-ct-integration:latest
```

**Nota:** 

- Verás muchas líneas de texto mientras se construye
- Esperar hasta ver: `SUCCESS`
- Si hay errores, revisar que el Dockerfile esté correcto

---

## PARTE 6: Crear el Cloud Run Job (5 min)

### 6.1: Crear el Job con las variables de entorno

> "Ahora vamos a crear el 'Job' en Cloud Run. Un Job es una tarea que se ejecuta y termina, perfecta para sincronizaciones."

**Importante:** Primero, necesitamos leer las variables del archivo .env:

```bash
# Leer las variables del .env (esto las carga en la sesión actual)
export $(grep -v '^#' .env | xargs)

# Verificar que se cargaron (debería mostrar tu project key)
echo $CT_PROJECT_KEY
```

**Crear el Job:**

```bash
PROJECT_ID=$(gcloud config get-value project)

gcloud run jobs create sl-ct-sync \
  --image us-central1-docker.pkg.dev/$PROJECT_ID/sl-ct-repo/sl-ct-integration:latest \
  --region us-central1 \
  --memory 1Gi \
  --task-timeout 30m \
  --max-retries 1 \
  --set-env-vars "NODE_ENV=production,LOG_LEVEL=info" \
  --set-env-vars "SL_BASE_URL=$SL_BASE_URL" \
  --set-env-vars "SL_SECRET_KEY=$SL_SECRET_KEY" \
  --set-env-vars "SL_DISABLE_METADATA=$SL_DISABLE_METADATA" \
  --set-env-vars "SL_B2B_FALLBACK_IF_MISSING=$SL_B2B_FALLBACK_IF_MISSING" \
  --set-env-vars "SL_HTTP_TIMEOUT_MS=$SL_HTTP_TIMEOUT_MS" \
  --set-env-vars "CT_PROJECT_KEY=$CT_PROJECT_KEY" \
  --set-env-vars "CT_CLIENT_ID=$CT_CLIENT_ID" \
  --set-env-vars "CT_CLIENT_SECRET=$CT_CLIENT_SECRET" \
  --set-env-vars "CT_API_URL=$CT_API_URL" \
  --set-env-vars "CT_AUTH_URL=$CT_AUTH_URL"
```

**Esperar mensaje:** `Job [sl-ct-sync] has been successfully created.`

---

## PARTE 7: Probar la sincronización (3 min)

### 7.1: Ejecutar el Job manualmente

> "¡Vamos a probar! Ejecutaremos la sincronización manualmente para verificar que todo funciona."

**Comandos:**

```bash
# Ejecutar el job
gcloud run jobs execute sl-ct-sync --region us-central1

# Ver el estado de la ejecución
gcloud run jobs executions list --job sl-ct-sync --region us-central1
```

**Acciones en pantalla (alternativa visual):**
1. Ir al menú hamburguesa (☰) → **Cloud Run**
2. Click en la pestaña **"Jobs"**
3. Click en **"sl-ct-sync"**
4. Click en **"Execute"** (botón azul)
5. Ver los logs en tiempo real

---

### 7.2: Ver los logs

> "Podemos ver qué está haciendo la sincronización en los logs."

**Desde la consola web:**
1. En la página del Job, click en la ejecución más reciente
2. Click en **"Logs"**
3. Verás mensajes como:
   - `Starting delta sync...`
   - `Fetching products from Sales Layer...`
   - `Synced X products successfully`

**Desde Cloud Shell:**
```bash
# Ver logs de la última ejecución
gcloud run jobs executions describe $(gcloud run jobs executions list --job sl-ct-sync --region us-central1 --limit 1 --format="value(name)") --region us-central1
```

---

## PARTE 8: Programar ejecución automática (5 min)

### 8.1: Crear cuenta de servicio

> "Para que la sincronización se ejecute automáticamente, necesitamos crear una 'cuenta de servicio'. Es como un usuario robot."

**Comandos:**

```bash
PROJECT_ID=$(gcloud config get-value project)

# Crear cuenta de servicio
gcloud iam service-accounts create sl-ct-scheduler \
  --display-name="Scheduler para SL-CT Integration"

# Dar permisos para ejecutar Cloud Run Jobs
gcloud projects add-iam-policy-binding $PROJECT_ID \
  --member="serviceAccount:sl-ct-scheduler@$PROJECT_ID.iam.gserviceaccount.com" \
  --role="roles/run.invoker"
```

---

### 8.2: Crear el programador (Cloud Scheduler)

**Narración:**
> "Ahora vamos a programar que la sincronización se ejecute automáticamente cada hora."

**Comandos:**

```bash
PROJECT_ID=$(gcloud config get-value project)

# Crear el scheduler (ejecuta cada hora, minuto 0)
gcloud scheduler jobs create http sl-ct-sync-hourly \
  --location us-central1 \
  --schedule "0 * * * *" \
  --uri "https://us-central1-run.googleapis.com/apis/run.googleapis.com/v1/namespaces/$PROJECT_ID/jobs/sl-ct-sync:run" \
  --http-method POST \
  --oauth-service-account-email "sl-ct-scheduler@$PROJECT_ID.iam.gserviceaccount.com"
```

**Explicación del horario `"0 * * * *"`:**
- Minuto 0 de cada hora
- Todos los días
- Ejemplo: 00:00, 01:00, 02:00, etc.

**Otros horarios comunes:**
- `"0 */2 * * *"` - Cada 2 horas
- `"0 8,14,20 * * *"` - A las 8am, 2pm y 8pm
- `"0 6 * * *"` - Una vez al día a las 6am

---

### 8.3: Verificar el scheduler

**Acciones en pantalla:**
1. Menú hamburguesa (☰) → **Cloud Scheduler**
2. Verás el job `sl-ct-sync-hourly`
3. Puedes hacer click en **"Run now"** para probarlo

---

## PARTE 9: Crear Job para sincronizar categorías (opcional)

### Escena 9.1: Crear un segundo Job para categorías

> "Las categorías cambian menos frecuentemente. Vamos a crear un job separado que puedes ejecutar manualmente cuando sea necesario."

**Comandos:**

```bash
PROJECT_ID=$(gcloud config get-value project)

# Crear job para categorías (mismo imagen, diferente comando)
gcloud run jobs create sl-ct-sync-categories \
  --image us-central1-docker.pkg.dev/$PROJECT_ID/sl-ct-repo/sl-ct-integration:latest \
  --region us-central1 \
  --memory 512Mi \
  --task-timeout 15m \
  --max-retries 1 \
  --command "node" \
  --args "scripts/syncCategories.js" \
  --set-env-vars "NODE_ENV=production,LOG_LEVEL=info" \
  --set-env-vars "SL_BASE_URL=$SL_BASE_URL" \
  --set-env-vars "SL_SECRET_KEY=$SL_SECRET_KEY" \
  --set-env-vars "SL_DISABLE_METADATA=$SL_DISABLE_METADATA" \
  --set-env-vars "CT_PROJECT_KEY=$CT_PROJECT_KEY" \
  --set-env-vars "CT_CLIENT_ID=$CT_CLIENT_ID" \
  --set-env-vars "CT_CLIENT_SECRET=$CT_CLIENT_SECRET" \
  --set-env-vars "CT_API_URL=$CT_API_URL" \
  --set-env-vars "CT_AUTH_URL=$CT_AUTH_URL"
```

---

## PARTE 10: Resumen y cierre (2 min)

### 10.1: Mostrar el panel de Cloud Run

> "¡Listo! Ya tienes tu integración corriendo en la nube. Veamos un resumen de lo que creamos."

**Acciones en pantalla:**
1. Ir a **Cloud Run** → **Jobs**
2. Mostrar los dos jobs creados:
   - `sl-ct-sync` - Sincronización de productos (automática cada hora)
   - `sl-ct-sync-categories` - Sincronización de categorías (manual)

3. Ir a **Cloud Scheduler**
4. Mostrar el scheduler `sl-ct-sync-hourly`

---

### 10.2: Cómo ver si algo falla

> "Si algo falla, puedes verlo en los logs. También puedes configurar alertas por email."

**Acciones:**
1. En Cloud Run → Jobs → Click en el job
2. Click en una ejecución
3. Ver **Status**: `Succeeded` ✅ o `Failed` ❌
4. Click en **Logs** para ver detalles

---

## 💰 Costos estimados

| Recurso | Uso | Costo mensual aprox. |
|---------|-----|---------------------|
| Cloud Run Jobs | 24 ejecuciones/día × 5 min | ~$2-5 USD |
| Artifact Registry | 1 imagen (~200MB) | ~$0.10 USD |
| Cloud Scheduler | 1 job | Gratis (hasta 3 jobs) |
| **Total** | | **~$3-6 USD/mes** |

---

## 🔧 Comandos útiles para el día a día

```bash
# Ejecutar sincronización manualmente
gcloud run jobs execute sl-ct-sync --region us-central1

# Ejecutar sincronización de categorías
gcloud run jobs execute sl-ct-sync-categories --region us-central1

# Ver últimas ejecuciones
gcloud run jobs executions list --job sl-ct-sync --region us-central1 --limit 5

# Ver logs de una ejecución específica
gcloud logging read "resource.type=cloud_run_job AND resource.labels.job_name=sl-ct-sync" --limit 100

# Pausar el scheduler (si necesitas detener las sincronizaciones)
gcloud scheduler jobs pause sl-ct-sync-hourly --location us-central1

# Reanudar el scheduler
gcloud scheduler jobs resume sl-ct-sync-hourly --location us-central1

# Actualizar la imagen después de cambios en el código
gcloud builds submit --tag us-central1-docker.pkg.dev/$PROJECT_ID/sl-ct-repo/sl-ct-integration:latest
gcloud run jobs update sl-ct-sync --image us-central1-docker.pkg.dev/$PROJECT_ID/sl-ct-repo/sl-ct-integration:latest --region us-central1
```

---

## ❓ Preguntas frecuentes

### ¿Cómo cambio la frecuencia de sincronización?
```bash
# Cambiar a cada 2 horas
gcloud scheduler jobs update http sl-ct-sync-hourly \
  --location us-central1 \
  --schedule "0 */2 * * *"
```

### ¿Cómo actualizo las credenciales?
```bash
gcloud run jobs update sl-ct-sync \
  --region us-central1 \
  --set-env-vars "CT_CLIENT_SECRET=nuevo_secret"
```

### ¿Cómo veo si la sincronización está funcionando?
1. Ve a **Cloud Run** → **Jobs** → **sl-ct-sync**
2. Revisa el historial de ejecuciones
3. Status verde = OK, Status rojo = revisar logs

### ¿Cómo detengo todo temporalmente?
```bash
# Pausar el scheduler
gcloud scheduler jobs pause sl-ct-sync-hourly --location us-central1
```

---

## 📞 Soporte

Si tienes problemas:
1. Revisa los logs en Cloud Run
2. Verifica que las credenciales sean correctas
3. Contacta a mcutini@criteria.online

---

*Guía creada por CRITERIA Smart Cataloging*
