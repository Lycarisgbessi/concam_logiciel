import nodemailer from 'nodemailer';
import { eq } from 'drizzle-orm';
import { getDb } from '../db/index.ts';
import { systemSettingsTable } from '../db/schema.ts';

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

/** Configuration par défaut depuis l'environnement (fallback si non configurée en base). */
export function smtpFromEnv(): SmtpConfig | null {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  if (!host || !user || !pass) return null;
  return {
    host,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    user,
    pass,
    from: process.env.SMTP_FROM?.trim() || user,
  };
}

/** Lit la configuration SMTP stockée en base (clé smtp_config de system_settings). */
export async function smtpFromSettings(): Promise<SmtpConfig | null> {
  const db = getDb();
  if (!db) return null;
  const rows = await db.select().from(systemSettingsTable).where(eq(systemSettingsTable.key, 'smtp_config')).limit(1);
  const raw = rows[0]?.valueJson as Partial<SmtpConfig> | undefined;
  if (!raw || !raw.host || !raw.user || !raw.pass) return null;
  return {
    host: String(raw.host),
    port: Number(raw.port || 587),
    secure: Boolean(raw.secure),
    user: String(raw.user),
    pass: String(raw.pass),
    from: String(raw.from || raw.user),
  };
}

export async function getSmtpConfig(): Promise<SmtpConfig | null> {
  const fromSettings = await smtpFromSettings();
  return fromSettings ?? smtpFromEnv();
}

export async function saveSmtpConfig(config: SmtpConfig): Promise<void> {
  const db = getDb();
  if (!db) throw new Error('Base de données indisponible.');
  await db
    .insert(systemSettingsTable)
    .values({ key: 'smtp_config', valueJson: config })
    .onConflictDoUpdate({ target: systemSettingsTable.key, set: { valueJson: config, updatedAt: new Date() } });
}

export function masquerConfig(config: SmtpConfig) {
  return { host: config.host, port: config.port, secure: config.secure, user: config.user, from: config.from, motDePasseEnregistre: true };
}

/** Envoie un email avec pièce jointe PDF (base64) via SMTP. */
export async function envoyerEmailAvecPieceJointe(
  config: SmtpConfig,
  options: { to: string; subject: string; body: string; filename: string; base64: string }
): Promise<{ messageId: string }> {
  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: { user: config.user, pass: config.pass },
    connectionTimeout: 15000,
  });
  const info = await transporter.sendMail({
    from: `"CONCAM SARL" <${config.from}>`,
    to: options.to,
    subject: options.subject,
    text: options.body,
    attachments: [
      {
        filename: options.filename,
        content: Buffer.from(options.base64, 'base64'),
        contentType: 'application/pdf',
      },
    ],
  });
  return { messageId: info.messageId };
}
