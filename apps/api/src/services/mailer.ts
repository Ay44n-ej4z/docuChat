import nodemailer from 'nodemailer';
import { config } from '../config.js';

export type OtpPurpose = 'signup' | 'login' | 'reset_password';

let transporter: nodemailer.Transporter | null = null;

function getTransporter(): nodemailer.Transporter {
  if (!config.smtpUser || !config.smtpPass) {
    throw new Error('SMTP_USER and SMTP_PASS must be configured to send OTP emails');
  }
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: {
        user: config.smtpUser,
        pass: config.smtpPass,
      },
    });
  }
  return transporter;
}

const PURPOSE_LABELS: Record<OtpPurpose, string> = {
  signup: 'Verify your DocuChat account',
  login: 'Your DocuChat sign-in code',
  reset_password: 'Reset your DocuChat password',
};

export async function sendOtpEmail(
  to: string,
  code: string,
  purpose: OtpPurpose
): Promise<void> {
  const subject = PURPOSE_LABELS[purpose];
  const mailer = getTransporter();
  await mailer.sendMail({
    from: config.smtpFrom || config.smtpUser,
    to,
    subject,
    text: `Your DocuChat verification code is: ${code}\n\nThis code expires in 1 minute. If you did not request this, you can safely ignore this email.`,
    html: `
      <div style="font-family:system-ui,-apple-system,sans-serif;max-width:460px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
        <h2 style="margin:0 0 8px;color:#0f172a;font-size:18px;">${subject}</h2>
        <p style="margin:0 0 20px;color:#475569;font-size:14px;">Enter the 6-digit code below. It expires in <strong>1 minute</strong>.</p>
        <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:16px;text-align:center;font-size:28px;font-weight:700;letter-spacing:6px;color:#4f46e5;">
          ${code}
        </div>
        <p style="margin:20px 0 0;color:#64748b;font-size:12px;">If you did not request this code, you can ignore this email.</p>
      </div>
    `,
  });
}
