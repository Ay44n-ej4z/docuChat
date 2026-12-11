import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { pool } from '../db/index.js';
import { requireAuth, signToken } from '../middleware/auth.js';

export const authRouter = Router();

const emailSchema = z.string().trim().toLowerCase().email('Valid email is required');
const passwordSchema = z.string().min(8, 'Password must be at least 8 characters').max(128);
const otpSchema = z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit code');

const credentialsSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  otp: otpSchema.optional(),
});

async function createOtp(email: string, purpose: 'signup' | 'reset'): Promise<string> {
  const code = String(crypto.randomInt(100000, 1000000));
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
  await pool.query('DELETE FROM otp_codes WHERE email = $1 AND purpose = $2', [email, purpose]);
  await pool.query(
    'INSERT INTO otp_codes (email, code, purpose, expires_at) VALUES ($1, $2, $3, $4)',
    [email, code, purpose, expiresAt]
  );
  console.log(`[OTP:${purpose}] ${email} -> ${code}`);
  return code;
}

async function verifyAndConsumeOtp(
  email: string,
  purpose: 'signup' | 'reset',
  code: string
): Promise<boolean> {
  const res = await pool.query<{ id: string }>(
    `SELECT id FROM otp_codes
     WHERE email = $1 AND purpose = $2 AND code = $3 AND expires_at > NOW()
     ORDER BY created_at DESC LIMIT 1`,
    [email, purpose, code]
  );
  if (!res.rowCount || res.rowCount === 0) return false;
  await pool.query('DELETE FROM otp_codes WHERE email = $1 AND purpose = $2', [email, purpose]);
  return true;
}

authRouter.post('/send-signup-otp', async (req, res, next) => {
  try {
    const parsed = z.object({ email: emailSchema }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Valid email is required' });
      return;
    }
    const { email } = parsed.data;
    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rowCount && existing.rowCount > 0) {
      res.status(409).json({ error: 'An account with this email already exists' });
      return;
    }

    const code = await createOtp(email, 'signup');
    res.json({
      ok: true,
      message: 'Verification code sent to your email',
      ...(process.env.NODE_ENV !== 'production' ? { devOtp: code } : {}),
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/signup', async (req, res, next) => {
  try {
    const parsed = credentialsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' });
      return;
    }

    const { email, password, otp } = parsed.data;
    if (otp) {
      const validOtp = await verifyAndConsumeOtp(email, 'signup', otp);
      if (!validOtp) {
        res.status(400).json({ error: 'Invalid or expired OTP code' });
        return;
      }
    }

    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rowCount && existing.rowCount > 0) {
      res.status(409).json({ error: 'An account with this email already exists' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const result = await pool.query<{ id: string; email: string }>(
      'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email',
      [email, passwordHash]
    );

    const user = result.rows[0];
    const token = signToken(user);
    res.status(201).json({ token, user });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', async (req, res, next) => {
  try {
    const parsed = credentialsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' });
      return;
    }

    const { email, password } = parsed.data;
    const result = await pool.query<{ id: string; email: string; password_hash: string }>(
      'SELECT id, email, password_hash FROM users WHERE email = $1',
      [email]
    );

    const user = result.rows[0];
    if (!user) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const token = signToken({ id: user.id, email: user.email });
    res.json({ token, user: { id: user.id, email: user.email } });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/forgot-password', async (req, res, next) => {
  try {
    const parsed = z.object({ email: emailSchema }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Valid email is required' });
      return;
    }

    const { email } = parsed.data;
    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    let devOtp: string | undefined;
    if (existing.rowCount && existing.rowCount > 0) {
      const code = await createOtp(email, 'reset');
      if (process.env.NODE_ENV !== 'production') {
        devOtp = code;
      }
    }

    res.json({
      ok: true,
      message: 'If an account exists for that email, a 6-digit OTP has been sent.',
      ...(devOtp ? { devOtp } : {}),
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/reset-password', async (req, res, next) => {
  try {
    const parsed = z
      .object({
        email: emailSchema,
        otp: otpSchema,
        newPassword: passwordSchema,
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' });
      return;
    }

    const { email, otp, newPassword } = parsed.data;
    const validOtp = await verifyAndConsumeOtp(email, 'reset', otp);
    if (!validOtp) {
      res.status(400).json({ error: 'Invalid or expired OTP code' });
      return;
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    const updated = await pool.query(
      'UPDATE users SET password_hash = $1 WHERE email = $2 RETURNING id',
      [passwordHash, email]
    );
    if (!updated.rowCount || updated.rowCount === 0) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }

    res.json({ ok: true, message: 'Password updated. You can now sign in.' });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});
