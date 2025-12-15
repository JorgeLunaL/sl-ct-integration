import nodemailer from 'nodemailer';

function parseBoolean(value, defaultValue = false) {
  if (value === undefined || value === null || value === '')
    return defaultValue;
  return String(value).toLowerCase() === 'true' || String(value) === '1';
}

function getSmtpConfigFromEnv() {
  const enabled = parseBoolean(process.env.SMTP_ENABLED, false);

  const host = process.env.SMTP_HOST;
  const portRaw = process.env.SMTP_PORT;
  const port = portRaw ? Number(portRaw) : 587;
  const secure = parseBoolean(process.env.SMTP_SECURE, port === 465);

  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  const from = process.env.SMTP_FROM;
  const to = process.env.SMTP_TO;
  const subjectPrefix =
    process.env.SMTP_SUBJECT_PREFIX || '[sl-ct-integration]';

  return {
    enabled,
    host,
    port,
    secure,
    user,
    pass,
    from,
    to,
    subjectPrefix,
  };
}

function validateSmtpConfig(cfg) {
  if (!cfg.enabled) return { ok: false, reason: 'SMTP not enabled' };

  const missing = [];
  if (!cfg.host) missing.push('SMTP_HOST');
  if (!cfg.port) missing.push('SMTP_PORT');
  if (!cfg.from) missing.push('SMTP_FROM');
  if (!cfg.to) missing.push('SMTP_TO');

  const hasAuth = Boolean(cfg.user) || Boolean(cfg.pass);
  if (hasAuth) {
    if (!cfg.user) missing.push('SMTP_USER');
    if (!cfg.pass) missing.push('SMTP_PASS');
  }

  if (missing.length > 0) {
    return { ok: false, reason: `Missing env vars: ${missing.join(', ')}` };
  }

  return { ok: true };
}

function createTransport(cfg) {
  const auth =
    cfg.user && cfg.pass ? { user: cfg.user, pass: cfg.pass } : undefined;

  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth,
  });
}

function buildSyncReportEmail({ report, subjectPrefix }) {
  const results = report?.results || {};
  const errors = report?.errorDetails || [];

  const subject = `${subjectPrefix} Sync ${report?.type || 'unknown'} ${
    report?.success ? 'OK' : 'ERROR'
  } (${report?.syncId || 'no-sync-id'})`;

  const lines = [];
  lines.push(`Sync ID: ${report?.syncId || 'N/A'}`);
  lines.push(`Type: ${report?.type || 'N/A'}`);
  lines.push(`Start: ${report?.startTime || 'N/A'}`);
  lines.push(`End: ${report?.endTime || 'N/A'}`);
  lines.push(`Duration: ${report?.duration || 'N/A'}`);
  lines.push('');
  lines.push('Results:');
  lines.push(`- total: ${results.total ?? 0}`);
  lines.push(`- created: ${results.created ?? 0}`);
  lines.push(`- updated: ${results.updated ?? 0}`);
  lines.push(`- unchanged: ${results.unchanged ?? 0}`);
  lines.push(`- skipped: ${results.skipped ?? 0}`);
  lines.push(`- errors: ${results.errors ?? 0}`);

  if (errors.length > 0) {
    lines.push('');
    lines.push(`Errors (showing up to 50 of ${errors.length}):`);
    errors.slice(0, 50).forEach((e, idx) => {
      const key = e.key || e.sku || e.phase || 'unknown';
      lines.push(
        `${idx + 1}. ${key}: ${e.error || e.message || JSON.stringify(e)}`
      );
    });
  }

  return { subject, text: lines.join('\n') };
}

function buildFatalEmail({ title, error, subjectPrefix }) {
  const subject = `${subjectPrefix} FATAL: ${title}`;
  const text = [
    `Title: ${title}`,
    '',
    `Message: ${error?.message || String(error)}`,
    '',
    `Stack:`,
    error?.stack || 'N/A',
  ].join('\n');

  return { subject, text };
}

export async function sendMail({ subject, text }) {
  const cfg = getSmtpConfigFromEnv();
  const validation = validateSmtpConfig(cfg);
  if (!validation.ok) {
    return { sent: false, reason: validation.reason };
  }

  const transport = createTransport(cfg);

  const info = await transport.sendMail({
    from: cfg.from,
    to: cfg.to,
    subject,
    text,
  });

  return { sent: true, messageId: info.messageId };
}

export async function notifySyncReport(report) {
  const cfg = getSmtpConfigFromEnv();
  const validation = validateSmtpConfig(cfg);
  if (!validation.ok) {
    return { sent: false, reason: validation.reason };
  }

  const { subject, text } = buildSyncReportEmail({
    report,
    subjectPrefix: cfg.subjectPrefix,
  });
  return sendMail({ subject, text });
}

export async function notifyFatalError(title, error) {
  const cfg = getSmtpConfigFromEnv();
  const validation = validateSmtpConfig(cfg);
  if (!validation.ok) {
    return { sent: false, reason: validation.reason };
  }

  const { subject, text } = buildFatalEmail({
    title,
    error,
    subjectPrefix: cfg.subjectPrefix,
  });
  return sendMail({ subject, text });
}
