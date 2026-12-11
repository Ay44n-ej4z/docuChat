import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export const config = {
  port: Number(process.env.PORT ?? 3500),
  databaseUrl: required('DATABASE_URL', 'postgresql://postgres:postgres@localhost:5432/docuchat'),
  jwtSecret: required('JWT_SECRET', 'dev-secret-change-in-production'),
  geminiApiKey: process.env.GEMINI_API_KEY ?? '',
  uploadDir: path.resolve(process.env.UPLOAD_DIR ?? path.resolve(__dirname, '../../uploads')),
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:3201',
  similarityThreshold: Number(process.env.SIMILARITY_THRESHOLD ?? 0.42),
  maxFileSizeBytes: 25 * 1024 * 1024,
  smtpUser: process.env.SMTP_USER ?? '',
  smtpPass: process.env.SMTP_PASS ?? '',
  smtpFrom: process.env.SMTP_FROM ?? process.env.SMTP_USER ?? '',
};
