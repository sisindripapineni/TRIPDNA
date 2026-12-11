import React, { useEffect } from 'react';
import { Check, Circle, KeyRound, Loader2, RefreshCw } from 'lucide-react';

export function evaluatePasswordStrength(password = '') {
  const val = String(password || '');
  const checks = {
    minLength: val.length >= 8,
    hasLower: /[a-z]/.test(val),
    hasUpper: /[A-Z]/.test(val),
    hasNumber: /[0-9]/.test(val),
    hasSymbol: /[^A-Za-z0-9]/.test(val),
  };
  const classCount = [checks.hasLower, checks.hasUpper, checks.hasNumber, checks.hasSymbol].filter(Boolean).length;

  let score = 0;
  if (val.length >= 8) score += 1;
  if (val.length >= 12) score += 1;
  if (classCount >= 3) score += 1;
  if (classCount === 4 && val.length >= 10) score += 1;

  const isStrongEnough = checks.minLength && classCount >= 3;
  const labels = ['Very weak', 'Weak', 'Fair', 'Strong', 'Very strong'];
  const colors = [
    'bg-red-500',
    'bg-[#C7754E]',
    'bg-amber-500',
    'bg-emerald-600',
    'bg-[#142D27] dark:bg-emerald-500',
  ];

  return {
    score,
    label: val ? labels[score] : 'Enter password',
    barColor: val ? colors[score] : 'bg-[#CBB89E]/40',
    checks,
    isStrongEnough,
  };
}

export function PasswordStrengthMeter({ password }) {
  const meta = evaluatePasswordStrength(password);
  const rules = [
    { key: 'minLength', label: '8+ characters' },
    { key: 'hasUpper', label: 'Uppercase' },
    { key: 'hasLower', label: 'Lowercase' },
    { key: 'hasNumber', label: 'Number' },
    { key: 'hasSymbol', label: 'Symbol' },
  ];

  return (
    <div className="space-y-2 pt-1" aria-live="polite">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-[#6C746F] dark:text-[#CBB89E] font-medium">Password strength</span>
        <span
          className={`font-semibold ${
            meta.isStrongEnough ? 'text-emerald-700 dark:text-emerald-400' : 'text-[#C7754E]'
          }`}
        >
          {meta.label}
        </span>
      </div>
      <div className="grid grid-cols-4 gap-1.5" role="progressbar" aria-valuenow={meta.score} aria-valuemin={0} aria-valuemax={4}>
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className={`h-1.5 rounded-full transition-colors duration-200 ${
              password && meta.score > idx ? meta.barColor : 'bg-[#CBB89E]/35 dark:bg-[#CBB89E]/15'
            }`}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {rules.map((r) => {
          const ok = meta.checks[r.key];
          return (
            <span
              key={r.key}
              className={`inline-flex items-center gap-1 text-[10px] ${
                ok ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-[#6C746F] dark:text-[#CBB89E]/75'
              }`}
            >
              {ok ? <Check className="w-3 h-3" /> : <Circle className="w-2.5 h-2.5 opacity-60" />}
              {r.label}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export function GoogleSignInButton({ onClick, loading = false, disabled = false, label = 'Continue with Google' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading || disabled}
      className="w-full py-3 px-4 rounded-full border border-[#CBB89E] dark:border-[#CBB89E]/30 bg-[#FCFBF8] dark:bg-[#1D2421] hover:bg-[#EFEAE0] dark:hover:bg-[#142D27] text-[#171A18] dark:text-[#F6F3EB] font-semibold text-xs tracking-wide transition-colors flex items-center justify-center gap-2.5 disabled:opacity-50"
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin text-[#C7754E]" />
      ) : (
        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
          />
        </svg>
      )}
      <span>{loading ? 'Connecting with Google...' : label}</span>
    </button>
  );
}

export function useResendCountdown(initialSeconds = 0) {
  const [secondsLeft, setSecondsLeft] = React.useState(initialSeconds);

  useEffect(() => {
    if (secondsLeft <= 0) return undefined;
    const id = setInterval(() => {
      setSecondsLeft((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [secondsLeft]);

  return [secondsLeft, setSecondsLeft];
}

export function OtpCodeField({
  otp,
  onChange,
  cooldown,
  onResend,
  resending = false,
  emailHint = '',
}) {
  return (
    <div className="space-y-3">
      {emailHint && (
        <p className="text-xs text-[#48504B] dark:text-[#CBB89E] bg-[#EFEAE0]/80 dark:bg-[#142D27]/60 border border-[#CBB89E]/50 dark:border-[#CBB89E]/20 rounded-xl px-3.5 py-2.5 leading-relaxed">
          Enter the 6-digit single-use verification code sent to <strong className="text-[#142D27] dark:text-[#F6F3EB]">{emailHint}</strong>. It expires in 10 minutes.
        </p>
      )}
      <div>
        <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
          6-Digit Verification Code
        </label>
        <div className="relative">
          <KeyRound className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#C7754E]" />
          <input
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            value={otp}
            onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="000000"
            className="w-full pl-10 pr-4 py-3 rounded-xl editorial-input text-center font-mono text-lg tracking-[0.4em] font-bold"
          />
        </div>
      </div>

      <div className="flex items-center justify-between text-xs">
        <span className="text-[#6C746F] dark:text-[#CBB89E]">Didn&apos;t receive an email? Check spam folder.</span>
        <button
          type="button"
          onClick={onResend}
          disabled={cooldown > 0 || resending}
          className="inline-flex items-center gap-1.5 font-semibold text-[#C7754E] hover:underline disabled:opacity-50 disabled:no-underline"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
          {cooldown > 0 ? `Resend in ${cooldown}s` : resending ? 'Sending...' : 'Resend code'}
        </button>
      </div>
    </div>
  );
}
