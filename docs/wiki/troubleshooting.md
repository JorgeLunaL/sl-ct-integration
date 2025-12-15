# Troubleshooting

## Conectividad

```bash
node scripts/testConnection.js
```

Si falla:
- Verificar que las credenciales en `.env` sean correctas
- Verificar conectividad de red hacia Sales Layer y Commercetools
- Revisar que `CT_API_URL` y `CT_AUTH_URL` correspondan a la región correcta

## Sync se cuelga o tarda mucho

### Problema: El script se queda colgado sin mostrar progreso

**Solución**: Agregar estas variables a `.env`:

```env
SL_DISABLE_METADATA=true
SL_HTTP_TIMEOUT_MS=30000
SL_FETCH_HEARTBEAT_MS=15000
```

### Problema: Timeout en requests a Sales Layer

La API de Sales Layer puede ser lenta. Aumentar el timeout:

```env
SL_HTTP_TIMEOUT_MS=60000
```

## Productos no se sincronizan

### Problema: "0 productos a sincronizar" pero hay productos en Sales Layer

**Causa probable**: El campo `prod_canalesdesalida` no está disponible en la API de Sales Layer.

**Solución**: Habilitar el fallback:

```env
SL_B2B_FALLBACK_IF_MISSING=true
```

Esto sincronizará todos los productos visibles (`prod_stat=V`) aunque no tengan el campo B2B.

### Problema: Productos omitidos por "Canal B2B no encontrado"

Si el producto debe sincronizarse pero no tiene el campo B2B:

```env
# Opción 1: Habilitar fallback
SL_B2B_FALLBACK_IF_MISSING=true

# Opción 2: Deshabilitar filtro B2B completamente
SL_REQUIRE_B2B_CHANNEL=false
```

## Jest / ES Modules

Si aparece `Cannot use 'import.meta' outside a module`:

```bash
# Usar los scripts npm que ya incluyen la configuración correcta
npm test
```

No ejecutar jest directamente sin `NODE_OPTIONS=--experimental-vm-modules`.

## SMTP

### Problema: Emails no se envían

1. Verificar `SMTP_ENABLED=true`
2. Verificar credenciales (`SMTP_USER`, `SMTP_PASS`)
3. Verificar conectividad hacia `SMTP_HOST:SMTP_PORT`
4. Revisar logs: `logs/error-YYYY-MM-DD.log`

### Problema: Error de autenticación con MailerSend

- Verificar que el dominio esté verificado en MailerSend
- Verificar que `SMTP_FROM` use el dominio verificado
- Regenerar credenciales SMTP en el dashboard de MailerSend

## Logs

### Ver logs en tiempo real

```bash
tail -f logs/sync-$(date +%Y-%m-%d).log
```

### Ver solo errores

```bash
tail -f logs/error-$(date +%Y-%m-%d).log
```

### Ver reportes de sync

```bash
node scripts/syncReports.js --last 10
node scripts/syncReports.js --errors
```

## PM2

### El proceso no inicia después de reiniciar la VM

```bash
pm2 resurrect
```

### Ver logs de PM2

```bash
pm2 logs sl-ct-sync
pm2 logs sl-ct-sync --lines 100
```

### Reiniciar proceso

```bash
pm2 restart sl-ct-sync
```
