# Deploy en Google Cloud Run

Guía técnica para desplegar la integración Sales Layer → Commercetools en Google Cloud Run Jobs.

## ¿Por qué Cloud Run Jobs?

- **Serverless**: No hay servidores que mantener
- **Pago por uso**: Solo pagas cuando se ejecuta (~$3-6 USD/mes)
- **Escalable**: Maneja automáticamente la carga
- **Programable**: Ejecución automática con Cloud Scheduler

## Arquitectura

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│ Cloud Scheduler │────▶│  Cloud Run Job   │────▶│  Sales Layer    │
│  (cada hora)    │     │  (sl-ct-sync)    │     │      API        │
└─────────────────┘     └────────┬─────────┘     └─────────────────┘
                                 │
                                 ▼
                        ┌─────────────────┐
                        │  Commercetools  │
                        │      API        │
                        └─────────────────┘
```

## Requisitos previos

- Cuenta de Google Cloud con facturación habilitada
- Credenciales de Sales Layer (Secret Key)
- Credenciales de Commercetools (Project Key, Client ID, Client Secret)

## Guía rápida

### 1. Habilitar APIs

```bash
gcloud services enable run.googleapis.com artifactregistry.googleapis.com cloudbuild.googleapis.com cloudscheduler.googleapis.com
```

### 2. Crear repositorio de imágenes

```bash
gcloud artifacts repositories create sl-ct-repo \
  --repository-format=docker \
  --location=us-central1
```

### 3. Construir y subir imagen

```bash
PROJECT_ID=$(gcloud config get-value project)

gcloud builds submit \
  --tag us-central1-docker.pkg.dev/$PROJECT_ID/sl-ct-repo/sl-ct-integration:latest
```

### 4. Crear el Job

```bash
# Primero, configurar variables de entorno
export SL_SECRET_KEY="tu_secret_key"
export CT_PROJECT_KEY="tu_project_key"
export CT_CLIENT_ID="tu_client_id"
export CT_CLIENT_SECRET="tu_client_secret"
export CT_API_URL="https://api.us-central1.gcp.commercetools.com"
export CT_AUTH_URL="https://auth.us-central1.gcp.commercetools.com"

# Crear el job
gcloud run jobs create sl-ct-sync \
  --image us-central1-docker.pkg.dev/$PROJECT_ID/sl-ct-repo/sl-ct-integration:latest \
  --region us-central1 \
  --memory 1Gi \
  --task-timeout 30m \
  --set-env-vars "NODE_ENV=production" \
  --set-env-vars "SL_BASE_URL=https://api2.saleslayer.com/rest" \
  --set-env-vars "SL_SECRET_KEY=$SL_SECRET_KEY" \
  --set-env-vars "SL_DISABLE_METADATA=true" \
  --set-env-vars "SL_B2B_FALLBACK_IF_MISSING=true" \
  --set-env-vars "SL_HTTP_TIMEOUT_MS=30000" \
  --set-env-vars "CT_PROJECT_KEY=$CT_PROJECT_KEY" \
  --set-env-vars "CT_CLIENT_ID=$CT_CLIENT_ID" \
  --set-env-vars "CT_CLIENT_SECRET=$CT_CLIENT_SECRET" \
  --set-env-vars "CT_API_URL=$CT_API_URL" \
  --set-env-vars "CT_AUTH_URL=$CT_AUTH_URL"
```

### 5. Ejecutar manualmente (prueba)

```bash
gcloud run jobs execute sl-ct-sync --region us-central1
```

### 6. Programar ejecución automática

```bash
# Crear cuenta de servicio
gcloud iam service-accounts create sl-ct-scheduler \
  --display-name="Scheduler para SL-CT Integration"

# Dar permisos
gcloud projects add-iam-policy-binding $PROJECT_ID \
  --member="serviceAccount:sl-ct-scheduler@$PROJECT_ID.iam.gserviceaccount.com" \
  --role="roles/run.invoker"

# Crear scheduler (cada hora)
gcloud scheduler jobs create http sl-ct-sync-hourly \
  --location us-central1 \
  --schedule "0 * * * *" \
  --uri "https://us-central1-run.googleapis.com/apis/run.googleapis.com/v1/namespaces/$PROJECT_ID/jobs/sl-ct-sync:run" \
  --http-method POST \
  --oauth-service-account-email "sl-ct-scheduler@$PROJECT_ID.iam.gserviceaccount.com"
```

## Jobs disponibles

| Job | Descripción | Comando |
|-----|-------------|---------|
| `sl-ct-sync` | Sincronización delta de productos | `node scripts/syncDelta.js` |
| `sl-ct-sync-categories` | Sincronización de categorías | `node scripts/syncCategories.js` |

### Crear job de categorías

```bash
gcloud run jobs create sl-ct-sync-categories \
  --image us-central1-docker.pkg.dev/$PROJECT_ID/sl-ct-repo/sl-ct-integration:latest \
  --region us-central1 \
  --memory 512Mi \
  --task-timeout 15m \
  --command "node" \
  --args "scripts/syncCategories.js" \
  --set-env-vars "..." # mismas variables que sl-ct-sync
```

## Operaciones comunes

### Ejecutar sincronización manual

```bash
# Productos
gcloud run jobs execute sl-ct-sync --region us-central1

# Categorías
gcloud run jobs execute sl-ct-sync-categories --region us-central1
```

### Ver estado de ejecuciones

```bash
gcloud run jobs executions list --job sl-ct-sync --region us-central1 --limit 10
```

### Ver logs

```bash
gcloud logging read "resource.type=cloud_run_job AND resource.labels.job_name=sl-ct-sync" --limit 100
```

### Actualizar imagen después de cambios

```bash
# Reconstruir imagen
gcloud builds submit --tag us-central1-docker.pkg.dev/$PROJECT_ID/sl-ct-repo/sl-ct-integration:latest

# Actualizar job
gcloud run jobs update sl-ct-sync \
  --image us-central1-docker.pkg.dev/$PROJECT_ID/sl-ct-repo/sl-ct-integration:latest \
  --region us-central1
```

### Actualizar variables de entorno

```bash
gcloud run jobs update sl-ct-sync \
  --region us-central1 \
  --set-env-vars "CT_CLIENT_SECRET=nuevo_valor"
```

### Pausar/reanudar scheduler

```bash
# Pausar
gcloud scheduler jobs pause sl-ct-sync-hourly --location us-central1

# Reanudar
gcloud scheduler jobs resume sl-ct-sync-hourly --location us-central1
```

### Cambiar frecuencia de ejecución

```bash
# Cada 2 horas
gcloud scheduler jobs update http sl-ct-sync-hourly \
  --location us-central1 \
  --schedule "0 */2 * * *"

# 3 veces al día (8am, 2pm, 8pm)
gcloud scheduler jobs update http sl-ct-sync-hourly \
  --location us-central1 \
  --schedule "0 8,14,20 * * *"
```

## Costos estimados

| Recurso | Uso típico | Costo/mes |
|---------|-----------|-----------|
| Cloud Run Jobs | 24 ejecuciones/día × 5 min | ~$2-5 USD |
| Artifact Registry | 1 imagen (~200MB) | ~$0.10 USD |
| Cloud Scheduler | 1 job | Gratis |
| Cloud Build | Builds ocasionales | ~$0.50 USD |
| **Total** | | **~$3-6 USD** |

## Troubleshooting

### Error: "Permission denied"
```bash
# Verificar que las APIs estén habilitadas
gcloud services list --enabled | grep -E "(run|artifact|build|scheduler)"
```

### Error: "Image not found"
```bash
# Verificar que la imagen existe
gcloud artifacts docker images list us-central1-docker.pkg.dev/$PROJECT_ID/sl-ct-repo
```

### Job falla con timeout
```bash
# Aumentar timeout (máximo 24h)
gcloud run jobs update sl-ct-sync --task-timeout 60m --region us-central1
```

### Job falla con memoria insuficiente
```bash
# Aumentar memoria (máximo 32Gi)
gcloud run jobs update sl-ct-sync --memory 2Gi --region us-central1
```

## Monitoreo

### Desde la consola web
1. Ir a **Cloud Run** → **Jobs**
2. Click en el job para ver historial de ejecuciones
3. Click en una ejecución para ver logs

### Configurar alertas (opcional)
1. Ir a **Cloud Monitoring** → **Alerting**
2. Crear política de alerta para `cloud_run_job/job/completed_execution_count` con filtro `status=FAILED`

## Seguridad

Las credenciales se almacenan como variables de entorno en el Job. Para mayor seguridad, considera usar **Secret Manager**:

```bash
# Crear secreto
echo -n "tu_secret_key" | gcloud secrets create sl-secret-key --data-file=-

# Usar en el job
gcloud run jobs update sl-ct-sync \
  --set-secrets "SL_SECRET_KEY=sl-secret-key:latest" \
  --region us-central1
```

---

## Documentación relacionada

- [Guía paso a paso para video](./DEPLOY_CLOUD_RUN.md) - Tutorial detallado con capturas
- [Deploy en VM (alternativa)](./DEPLOY_GCP.md) - Si prefieres una VM tradicional

---

*CRITERIA Smart Cataloging*
