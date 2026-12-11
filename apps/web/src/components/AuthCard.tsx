'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { api, setStoredToken, type User } from '@/lib/api';
import { ThreeBotScene, type AuthSceneMode } from '@/components/ThreeBotScene';
import { ThemeToggle } from '@/components/ThemeToggle';

interface AuthCardProps {
  onSuccess: (user: User) => void;
}

type AuthView = 'login' | 'signup' | 'signup-otp' | 'forgot' | 'forgot-otp';

const INPUT_CLASS =
  'w-full rounded-xl border border-neutral-300 bg-white py-2.5 pl-10 pr-3 text-sm text-black placeholder-neutral-400 shadow-sm outline-none transition-all duration-150 hover:border-neutral-400 hover:shadow focus:border-black focus:shadow-md focus:ring-2 focus:ring-black/10 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:placeholder-neutral-500 dark:hover:border-neutral-500 dark:focus:border-white dark:focus:ring-white/15';

const PRIMARY_BTN_CLASS =
  'flex w-full items-center justify-center gap-2 rounded-xl bg-black py-2.5 text-sm font-medium text-white shadow-md shadow-black/15 transition-all duration-150 hover:-translate-y-0.5 hover:bg-neutral-800 hover:shadow-lg hover:shadow-black/20 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 dark:bg-white dark:text-black dark:shadow-white/10 dark:hover:bg-neutral-200 dark:hover:shadow-white/15';

function OtpBoxes({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? '');

  function updateAt(index: number, char: string) {
    const clean = char.replace(/\D/g, '');
    if (!clean) {
      const next = digits.map((d, i) => (i === index ? '' : d)).join('');
      onChange(next);
      return;
    }
    const chars = clean.slice(0, 6 - index).split('');
    const nextDigits = [...digits];
    chars.forEach((c, offset) => {
      nextDigits[index + offset] = c;
    });
    onChange(nextDigits.join(''));
    const focusIndex = Math.min(index + chars.length, 5);
    inputsRef.current[focusIndex]?.focus();
  }

  return (
    <div className="grid grid-cols-6 gap-2">
      {digits.map((digit, idx) => (
        <input
          key={idx}
          ref={(el) => {
            inputsRef.current[idx] = el;
          }}
          type="text"
          inputMode="numeric"
          maxLength={6}
          value={digit}
          onChange={(e) => updateAt(idx, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && !digit && idx > 0) {
              inputsRef.current[idx - 1]?.focus();
            }
          }}
          className="h-12 w-full rounded-xl border border-neutral-300 bg-white text-center font-mono text-lg font-semibold text-black shadow-sm outline-none transition-all duration-150 hover:border-neutral-400 hover:shadow focus:border-black focus:shadow-md focus:ring-2 focus:ring-black/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:hover:border-neutral-500 dark:focus:border-white dark:focus:ring-white/15"
        />
      ))}
    </div>
  );
}

export function AuthCard({ onSuccess }: AuthCardProps) {
  const [view, setView] = useState<AuthView>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [resendSeconds, setResendSeconds] = useState(0);
  const [isTypingPassword, setIsTypingPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = setTimeout(() => setResendSeconds((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendSeconds]);

  const sceneMode: AuthSceneMode =
    view === 'signup'
      ? 'signup'
      : view === 'forgot'
        ? 'forgot'
        : view === 'signup-otp' || view === 'forgot-otp'
          ? 'otp'
          : 'login';

  function switchView(next: AuthView) {
    setView(next);
    setError(null);
    setNotice(null);
    setDevOtpHint(null);
    setOtp('');
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.login(email, password);
      setStoredToken(res.token);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleSendSignupOtp(e?: React.FormEvent) {
    e?.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const res = await api.sendSignupOtp(email);
      setDevOtpHint(res.devOtp ?? null);
      setResendSeconds(45);
      setView('signup-otp');
      setNotice('Enter the 6-digit verification code sent to your email.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send OTP');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifySignup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.signup(email, password, otp);
      setStoredToken(res.token);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleSendForgotOtp(e?: React.FormEvent) {
    e?.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const res = await api.forgotPassword(email);
      setDevOtpHint(res.devOtp ?? null);
      setResendSeconds(45);
      setView('forgot-otp');
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send reset code');
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.resetPassword(email, otp, newPassword);
      setPassword('');
      setNewPassword('');
      setOtp('');
      setDevOtpHint(null);
      setView('login');
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen grid-cols-1 bg-white transition-colors duration-200 dark:bg-neutral-950 lg:grid-cols-2">
      {/* Left: Three.js 3D Bot Panel */}
      <div className="relative hidden overflow-hidden border-r border-neutral-200 bg-black text-white dark:border-neutral-800 lg:flex lg:flex-col lg:justify-between">
        <div className="relative z-10 flex items-center gap-3 p-8">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-black shadow-lg shadow-white/10">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-white">DocuChat</h1>
            <p className="text-xs text-neutral-400">AI Document Intelligence</p>
          </div>
        </div>

        <div className="absolute inset-0">
          <ThreeBotScene mode={sceneMode} isTypingPassword={isTypingPassword} />
        </div>

        <div className="relative z-10 p-8">
          <div className="max-w-sm rounded-2xl border border-neutral-800 bg-neutral-950/80 p-4 shadow-xl shadow-black/40 backdrop-blur-md transition-all duration-200 hover:border-neutral-700">
            <p className="text-xs font-medium text-white">
              {sceneMode === 'login' && 'Welcome back — ready to search your PDFs.'}
              {sceneMode === 'signup' && 'Create your isolated workspace in seconds.'}
              {sceneMode === 'forgot' && 'Recover your account securely with a 6-digit OTP.'}
              {sceneMode === 'otp' && 'Verifying your one-time security code.'}
            </p>
            <p className="mt-1 text-[11px] text-neutral-400">
              Move your cursor around — our 3D assistant tracks your interaction in real time.
            </p>
          </div>
        </div>
      </div>

      {/* Right: Auth Forms */}
      <div className="relative flex items-center justify-center bg-neutral-50 px-6 py-10 transition-colors duration-200 dark:bg-neutral-950">
        <div className="absolute right-6 top-6 z-20">
          <ThemeToggle />
        </div>

        <div
          key={view}
          className="w-full max-w-md animate-fade-slide-up rounded-2xl border border-neutral-200 bg-white p-8 shadow-[0_18px_50px_-15px_rgba(0,0,0,0.12)] transition-all duration-200 hover:shadow-[0_22px_60px_-15px_rgba(0,0,0,0.16)] dark:border-neutral-800 dark:bg-neutral-900 dark:shadow-[0_20px_55px_-15px_rgba(0,0,0,0.75)]"
        >
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-black text-white shadow-sm dark:bg-white dark:text-black">
                <FileText className="h-4 w-4" />
              </div>
              <span className="text-base font-semibold text-black dark:text-white">DocuChat</span>
            </div>
          </div>

          {(view === 'login' || view === 'signup') && (
            <div className="mb-6 grid grid-cols-2 rounded-xl bg-neutral-100 p-1 shadow-inner ring-1 ring-neutral-200 dark:bg-neutral-950 dark:ring-neutral-800">
              <button
                type="button"
                onClick={() => switchView('login')}
                className={`rounded-lg py-2 text-sm font-medium transition-all duration-150 ${
                  view === 'login'
                    ? 'bg-black text-white shadow-sm dark:bg-white dark:text-black'
                    : 'text-neutral-600 hover:bg-neutral-200/70 hover:text-black dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchView('signup')}
                className={`rounded-lg py-2 text-sm font-medium transition-all duration-150 ${
                  view === 'signup'
                    ? 'bg-black text-white shadow-sm dark:bg-white dark:text-black'
                    : 'text-neutral-600 hover:bg-neutral-200/70 hover:text-black dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {(view === 'forgot' || view === 'forgot-otp' || view === 'signup-otp') && (
            <button
              type="button"
              onClick={() =>
                switchView(
                  view === 'signup-otp' ? 'signup' : view === 'forgot-otp' ? 'forgot' : 'login'
                )
              }
              className="mb-4 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-neutral-600 transition-all duration-150 hover:bg-neutral-100 hover:text-black dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>
          )}

          {notice && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-neutral-300 bg-neutral-100 px-3.5 py-2.5 text-xs text-neutral-900 shadow-sm dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-black dark:text-white" />
              <span>{notice}</span>
            </div>
          )}

          {devOtpHint && (
            <div className="mb-4 rounded-xl border border-neutral-900 bg-black px-3.5 py-2.5 text-xs text-white shadow-sm dark:border-neutral-200 dark:bg-white dark:text-black">
              Dev Mode OTP:{' '}
              <span className="font-mono font-semibold tracking-widest">{devOtpHint}</span>
            </div>
          )}

          {view === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <h2 className="text-xl font-semibold text-black dark:text-white">
                  Sign in to your account
                </h2>
                <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                  Access your documents and citations.
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-neutral-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => switchView('forgot')}
                    className="rounded px-1 py-0.5 text-xs font-medium text-neutral-600 underline-offset-2 transition hover:bg-neutral-100 hover:text-black hover:underline dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-neutral-400" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onFocus={() => setIsTypingPassword(true)}
                    onBlur={() => setIsTypingPassword(false)}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              {error && <ErrorBanner message={error} />}

              <button type="submit" disabled={loading} className={PRIMARY_BTN_CLASS}>
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Sign In
              </button>
            </form>
          )}

          {view === 'signup' && (
            <form onSubmit={handleSendSignupOtp} className="space-y-4">
              <div>
                <h2 className="text-xl font-semibold text-black dark:text-white">
                  Create your account
                </h2>
                <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                  We&apos;ll send a 6-digit OTP to verify your email.
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-neutral-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-neutral-400" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onFocus={() => setIsTypingPassword(true)}
                    onBlur={() => setIsTypingPassword(false)}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              {error && <ErrorBanner message={error} />}

              <button type="submit" disabled={loading} className={PRIMARY_BTN_CLASS}>
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Send OTP
              </button>
            </form>
          )}

          {view === 'signup-otp' && (
            <form onSubmit={handleVerifySignup} className="space-y-4">
              <div>
                <h2 className="text-xl font-semibold text-black dark:text-white">
                  Verify your email
                </h2>
                <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                  Enter the 6-digit code sent to{' '}
                  <span className="font-medium text-black dark:text-white">{email}</span>.
                </p>
              </div>

              <OtpBoxes value={otp} onChange={setOtp} />

              {error && <ErrorBanner message={error} />}

              <button
                type="submit"
                disabled={loading || otp.length !== 6}
                className={PRIMARY_BTN_CLASS}
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Verify &amp; Create Account
              </button>

              <div className="text-center text-xs text-neutral-500 dark:text-neutral-400">
                {resendSeconds > 0 ? (
                  <span>Resend code in {resendSeconds}s</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSendSignupOtp()}
                    className="rounded px-2 py-1 font-medium text-black underline-offset-2 transition hover:bg-neutral-100 hover:underline dark:text-white dark:hover:bg-neutral-800"
                  >
                    Resend OTP
                  </button>
                )}
              </div>
            </form>
          )}

          {view === 'forgot' && (
            <form onSubmit={handleSendForgotOtp} className="space-y-4">
              <div>
                <h2 className="text-xl font-semibold text-black dark:text-white">
                  Reset your password
                </h2>
                <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                  Enter your account email and we&apos;ll send a 6-digit OTP.
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-neutral-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              {error && <ErrorBanner message={error} />}

              <button type="submit" disabled={loading} className={PRIMARY_BTN_CLASS}>
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Send Reset OTP
              </button>
            </form>
          )}

          {view === 'forgot-otp' && (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <h2 className="text-xl font-semibold text-black dark:text-white">
                  Enter OTP &amp; new password
                </h2>
                <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                  Verify the code sent to{' '}
                  <span className="font-medium text-black dark:text-white">{email}</span>.
                </p>
              </div>

              <OtpBoxes value={otp} onChange={setOtp} />

              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  New Password
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-neutral-400" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onFocus={() => setIsTypingPassword(true)}
                    onBlur={() => setIsTypingPassword(false)}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              {error && <ErrorBanner message={error} />}

              <button
                type="submit"
                disabled={loading || otp.length !== 6}
                className={PRIMARY_BTN_CLASS}
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Reset Password
              </button>

              <div className="text-center text-xs text-neutral-500 dark:text-neutral-400">
                {resendSeconds > 0 ? (
                  <span>Resend code in {resendSeconds}s</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSendForgotOtp()}
                    className="rounded px-2 py-1 font-medium text-black underline-offset-2 transition hover:bg-neutral-100 hover:underline dark:text-white dark:hover:bg-neutral-800"
                  >
                    Resend OTP
                  </button>
                )}
              </div>
            </form>
          )}

          <div className="mt-6 flex items-center gap-2 border-t border-neutral-200 pt-4 text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
            <ShieldCheck className="h-4 w-4 shrink-0 text-black dark:text-white" />
            <span>Your documents and embeddings are strictly scoped to your account.</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-neutral-900 bg-neutral-100 px-3.5 py-2.5 text-xs font-medium text-neutral-900 shadow-sm dark:border-neutral-200 dark:bg-neutral-800 dark:text-white">
      {message}
    </div>
  );
}
