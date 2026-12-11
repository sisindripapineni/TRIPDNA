import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import PageTransition from '../components/PageTransition';
import { CURATED_DESTINATION_MEDIA } from '../services/mediaService';
import {
  evaluatePasswordStrength,
  OtpCodeField,
  PasswordStrengthMeter,
  useResendCountdown,
} from '../components/AuthUiComponents';
import { ArrowLeft, CheckCircle2, Compass, Eye, EyeOff, Lock, Mail, ShieldCheck, AlertCircle } from 'lucide-react';

const ForgotPasswordPage = () => {
  const { forgotPassword, resetPassword } = useAuth();
  const { addToast } = useNotification();

  const [step, setStep] = useState('request'); // 'request' | 'verify' | 'done'
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [cooldown, setCooldown] = useResendCountdown(0);

  const pwMeta = evaluatePasswordStrength(newPassword);

  const handleRequestOtp = async (e) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    const res = await forgotPassword(email.trim());
    setLoading(false);

    if (res.success) {
      setCooldown(res.cooldown_seconds || 60);
      setStep('verify');
      addToast('If an account exists for this email, a reset code has been sent.', 'success');
    } else {
      if (res.retry_after_seconds) setCooldown(res.retry_after_seconds);
      setErrorMsg(res.error);
      addToast(res.error, 'error');
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!pwMeta.isStrongEnough) {
      setErrorMsg('Please choose a stronger password (8+ chars, at least 3 of upper, lower, digit, symbol).');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('New password and confirm password do not match.');
      return;
    }
    setLoading(true);
    const res = await resetPassword({
      email: email.trim(),
      otp: otp.trim(),
      newPassword,
      confirmPassword,
    });
    setLoading(false);

    if (res.success) {
      setStep('done');
      addToast(res.message || 'Password updated successfully.', 'success');
    } else {
      setErrorMsg(res.error);
      addToast(res.error, 'error');
    }
  };

  return (
    <PageTransition className="min-h-[82vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-4xl editorial-panel rounded-3xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
        <div className="hidden md:flex md:col-span-5 relative bg-[#142D27] text-[#F6F3EB] p-8 flex-col justify-between overflow-hidden">
          <img
            src={CURATED_DESTINATION_MEDIA.amalfi.url}
            alt={CURATED_DESTINATION_MEDIA.amalfi.label}
            className="absolute inset-0 w-full h-full object-cover opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#142D27] via-[#142D27]/65 to-[#142D27]/45" />
          <div className="relative z-10 flex items-center gap-2">
            <Compass className="w-5 h-5 text-[#C7754E]" />
            <span className="font-editorial text-2xl font-semibold">TripDNA</span>
          </div>
          <div className="relative z-10 space-y-2">
            <p className="font-editorial text-3xl leading-snug">
              Restore secure access to your passport and saved itineraries.
            </p>
            <p className="text-[11px] text-[#CBB89E]">
              Single-use encrypted 6-digit recovery code · Automatic session revocation
            </p>
          </div>
        </div>

        <div className="md:col-span-7 p-8 sm:p-10 space-y-6">
          <div className="space-y-1.5">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C7754E] hover:underline mb-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
            </Link>
            <span className="block text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C7754E]">
              Account Recovery
            </span>
            <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#171A18] dark:text-[#F6F3EB]">
              Reset Password
            </h1>
            <p className="text-xs text-[#6C746F] dark:text-[#CBB89E]">
              Verify your email with a single-use 6-digit code and set a strong new password.
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-[#C7754E]/60 bg-[#C7754E]/10 px-4 py-3 text-xs text-[#171A18] dark:text-[#F6F3EB] flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-[#C7754E] shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {step === 'request' && (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
                  Account Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#C7754E]" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="traveler@example.com"
                    className="w-full pl-10 pr-4 py-3 rounded-xl editorial-input text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] font-semibold text-xs tracking-wide transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4" />
                {loading ? 'Sending Verification Code...' : 'Send 6-Digit Reset Code'}
              </button>
            </form>
          )}

          {step === 'verify' && (
            <form onSubmit={handleReset} className="space-y-4">
              <OtpCodeField
                otp={otp}
                onChange={setOtp}
                cooldown={cooldown}
                resending={loading}
                onResend={() => handleRequestOtp()}
                emailHint={email}
              />

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
                  New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#C7754E]" />
                  <input
                    type={showNew ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Create strong password"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl editorial-input text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNew((p) => !p)}
                    aria-label={showNew ? 'Hide new password' : 'Show new password'}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6C746F]"
                  >
                    {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <PasswordStrengthMeter password={newPassword} />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#C7754E]" />
                  <input
                    type={showConfirm ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat new password"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl editorial-input text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((p) => !p)}
                    aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6C746F]"
                  >
                    {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setStep('request');
                    setOtp('');
                    setErrorMsg('');
                  }}
                  className="px-4 py-3 rounded-full border border-[#CBB89E] text-xs font-semibold"
                >
                  Change Email
                </button>
                <button
                  type="submit"
                  disabled={loading || otp.length !== 6}
                  className="flex-1 py-3 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] font-semibold text-xs tracking-wide transition-colors disabled:opacity-50"
                >
                  {loading ? 'Updating Password...' : 'Verify Code & Reset Password'}
                </button>
              </div>
            </form>
          )}

          {step === 'done' && (
            <div className="rounded-2xl border border-emerald-600/30 bg-emerald-500/10 p-6 space-y-4 text-center">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mx-auto" />
              <div className="space-y-1">
                <h2 className="font-editorial text-2xl font-semibold text-[#171A18] dark:text-[#F6F3EB]">
                  Password Restored
                </h2>
                <p className="text-xs text-[#48504B] dark:text-[#CBB89E]">
                  Your password has been updated and prior active sessions were signed out for safety.
                </p>
              </div>
              <Link
                to="/login"
                className="inline-flex items-center justify-center px-6 py-3 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] text-xs font-semibold transition-colors"
              >
                Continue to Sign In
              </Link>
            </div>
          )}
        </div>
      </div>
    </PageTransition>
  );
};

export default ForgotPasswordPage;
