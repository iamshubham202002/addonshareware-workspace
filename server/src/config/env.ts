import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const databaseUrl = new URL(
  process.env.DATABASE_URL ||
    'postgresql://postgres:postgres@localhost:5432/eventcraft'
);

if (
  (databaseUrl.protocol === 'postgresql:' || databaseUrl.protocol === 'postgres:') &&
  !databaseUrl.searchParams.has('connect_timeout')
) {
  databaseUrl.searchParams.set('connect_timeout', '30');
}

export const env = {
  port: Number(process.env.PORT || 5000),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  databaseUrl: databaseUrl.toString(),
  jwtSecret: process.env.JWT_SECRET || 'eventcraft-local-dev-jwt-secret-change-in-prod',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  adminEmail: process.env.ADMIN_EMAIL || 'admin@eventcraft.local',
  adminPassword: process.env.ADMIN_PASSWORD || 'Admin@12345',
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT || 587),
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  smtpFrom: process.env.SMTP_FROM || 'EventCraft <noreply@eventcraft.local>',
  uploadDir: path.resolve(__dirname, '../../', process.env.UPLOAD_DIR || 'uploads'),
  maxFileSizeBytes: Number(process.env.MAX_FILE_SIZE_MB || 5) * 1024 * 1024,
};
