import crypto from 'node:crypto';
import { pool } from '../db/index.js';
import { sendOtpEmail, type OtpPurpose } from './mailer.js';

const OTP_TTL_SECONDS = 60;
const RESEND_COOLDOWN_SECONDS = 60;
const MAX_ATTEMPTS = 5;

function hashCode(code: string): string {
  return crypto.createHash('sha256').update(code).digest('hex');
}

export class OtpError extends Error {
  status: number;
  retryAfterSeconds?: number;

  constructor(message: string, status: number, retryAfterSeconds?: number) {
    super(message);
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export async function issueAndSendOtp(
  email: string,
  purpose: OtpPurpose
): Promise<{ expiresInSeconds: number; resendAfterSeconds: number }> {
  const recent = await pool.query<{ seconds_elapsed: number }>(
    `SELECT EXTRACT(EPOCH FROM (NOW() - created_at))::float AS seconds_elapsed
     FROM otp_codes
     WHERE email = $1 AND purpose = $2
     ORDER BY created_at DESC
     LIMIT 1`,
    [email, purpose]
  );

  if (recent.rows[0]) {
    const elapsed = recent.rows[0].seconds_elapsed;
    if (elapsed < RESEND_COOLDOWN_SECONDS) {
      const retryAfter = Math.ceil(RESEND_COOLDOWN_SECONDS - elapsed);
      throw new OtpError(
        `Please wait ${retryAfter}s before requesting a new code`,
        429,
        retryAfter
      );
    }
  }

  const code = crypto.randomInt(100000, 1000000).toString();
  const codeHash = hashCode(code);

  const inserted = await pool.query<{ id: string }>(
    `INSERT INTO otp_codes (email, purpose, code_hash, expires_at)
     VALUES ($1, $2, $3, NOW() + INTERVAL '60 seconds')
     RETURNING id`,
    [email, purpose, codeHash]
  );

  try {
    await sendOtpEmail(email, code, purpose);
  } catch (err) {
    // Roll back the OTP row so failed SMTP config doesn't lock out the 60s resend timer
    await pool.query('DELETE FROM otp_codes WHERE id = $1', [inserted.rows[0].id]);
    throw err;
  }

  return {
    expiresInSeconds: OTP_TTL_SECONDS,
    resendAfterSeconds: RESEND_COOLDOWN_SECONDS,
  };
}

export async function verifyOtpCode(
  email: string,
  purpose: OtpPurpose,
  code: string
): Promise<string> {
  const result = await pool.query<{
    id: string;
    code_hash: string;
    attempts: number;
    expired: boolean;
  }>(
    `SELECT id, code_hash, attempts, (expires_at < NOW()) AS expired
     FROM otp_codes
     WHERE email = $1 AND purpose = $2 AND used_at IS NULL
     ORDER BY created_at DESC
     LIMIT 1`,
    [email, purpose]
  );

  const row = result.rows[0];
  if (!row) {
    throw new OtpError('No active verification code found. Please request a new one.', 400);
  }
  if (row.attempts >= MAX_ATTEMPTS) {
    throw new OtpError('Too many failed attempts. Please request a new code.', 429);
  }
  if (row.expired) {
    throw new OtpError('Verification code has expired. Please request a new one.', 400);
  }

  const incomingBuf = Buffer.from(hashCode(code), 'hex');
  const storedBuf = Buffer.from(row.code_hash, 'hex');
  const matches =
    incomingBuf.length === storedBuf.length && crypto.timingSafeEqual(incomingBuf, storedBuf);

  if (!matches) {
    await pool.query('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = $1', [row.id]);
    throw new OtpError('Invalid verification code', 400);
  }

  return row.id;
}
