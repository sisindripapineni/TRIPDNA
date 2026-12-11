import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import PageTransition from '../components/PageTransition';
import { CURATED_DESTINATION_MEDIA } from '../services/mediaService';
import { signInWithGoogle } from '../services/firebase';
import {
  evaluatePasswordStrength,
  GoogleSignInButton,
  OtpCodeField,
  PasswordStrengthMeter,
  useResendCountdown,
} from '../components/AuthUiComponents';
import { AlertCircle, ArrowLeft, Compass, Eye, EyeOff, Lock, Mail, ShieldCheck, User, UserPlus } from 'lucide-react';

const SignupPage = () => {
  const navigate = useNavigate();
  const { requestRegisterOtp, verifyRegisterOtp, loginWithGoogle } = useAuth();
  const { addToast } = useNotification();

  const [step, setStep] = useState('details'); // 'details' | 'otp'
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [country, setCountry] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone === 'Asia/Kolkata' || navigator.language.endsWith('-IN')
      ? 'India'
      : 'United States'
  );
  const [budgetPref, setBudgetPref] = useState('Moderate');
  const [travelStyle, setTravelStyle] = useState('Solo Traveler');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [cooldown, setCooldown] = useResendCountdown(0);

  const pwMeta = evaluatePasswordStrength(password);

  const handleRequestOtp = async (e) => {
    if (e) e.preventDefault();
    setErrorMsg('');

    if (fullName.trim().length < 2) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (!pwMeta.isStrongEnough) {
      setErrorMsg('Please create a stronger password (8+ characters with at least 3 character types).');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Password and confirm password do not match.');
      return;
    }
    if (!acceptedTerms) {
      setErrorMsg('Please review and accept the Terms of Service and Privacy Policy.');
      return;
    }

    setLoading(true);
    const res = await requestRegisterOtp({
      full_name: fullName.trim(),
      email: email.trim(),
      password,
      confirm_password: confirmPassword,
      terms_accepted: true,
      privacy_accepted: true,
      country,
      budget_pref: budgetPref,
      travel_style: travelStyle,
    });
    setLoading(false);

    if (res.success) {
      setCooldown(res.cooldown_seconds || 60);
      setStep('otp');
      addToast('Check your inbox for your 6-digit verification code.', 'success');
    } else {
      if (res.retry_after_seconds) setCooldown(res.retry_after_seconds);
      setErrorMsg(res.error);
      addToast(res.error, 'error');
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (otp.trim().length !== 6) {
      setErrorMsg('Enter the 6-digit verification code sent to your email.');
      return;
    }

    setLoading(true);
    const res = await verifyRegisterOtp({
      email: email.trim(),
      otp: otp.trim(),
      rememberMe: true,
    });
    setLoading(false);

    if (res.success) {
      addToast('Email verified. Travel passport created!', 'success');
      navigate('/dashboard');
    } else {
      setErrorMsg(res.error);
      addToast(res.error, 'error');
    }
  };

  const handleGoogleContinue = async () => {
    setErrorMsg('');
    setGoogleLoading(true);
    const gRes = await signInWithGoogle();
    if (!gRes.ok) {
      setGoogleLoading(false);
      if (gRes.status !== 'cancelled' && gRes.status !== 'redirecting') {
        setErrorMsg(gRes.error);
        addToast(gRes.error, 'error');
      }
      return;
    }
    const authRes = await loginWithGoogle(gRes.idToken, true);
    setGoogleLoading(false);
    if (authRes.success) {
      addToast('Welcome to TripDNA! Google passport connected.', 'success');
      navigate('/dashboard');
    } else if (authRes.requiresLinkVerification) {
      addToast('Existing TripDNA account detected. Verify ownership on Sign In.', 'info');
      navigate('/login', { state: { googleLinkPending: authRes } });
    } else {
      setErrorMsg(authRes.error);
      addToast(authRes.error, 'error');
    }
  };

  return (
    <PageTransition className="min-h-[85vh] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-4xl editorial-panel rounded-3xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
        <div className="hidden md:flex md:col-span-5 relative bg-[#142D27] text-[#F6F3EB] p-8 flex-col justify-between overflow-hidden">
          <img
            src={CURATED_DESTINATION_MEDIA.kyoto.url}
            alt={CURATED_DESTINATION_MEDIA.kyoto.label}
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#142D27] via-[#142D27]/55 to-[#142D27]/40" />
          <div className="relative z-10 flex items-center gap-2">
            <Compass className="w-5 h-5 text-[#C7754E]" />
            <span className="font-editorial text-2xl font-semibold">TripDNA</span>
          </div>
          <div className="relative z-10 space-y-2">
            <p className="font-editorial text-3xl leading-snug">
              Establish your verified travel signature for personalized curation.
            </p>
            <p className="text-[11px] text-[#CBB89E]">{CURATED_DESTINATION_MEDIA.kyoto.label}</p>
          </div>
        </div>

        <div className="md:col-span-7 p-6 sm:p-10 space-y-5">
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C7754E]">
              {step === 'otp' ? 'Step 2 · Email Verification' : 'Create Verified Passport'}
            </span>
            <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#171A18] dark:text-[#F6F3EB]">
              {step === 'otp' ? 'Verify Your Email' : 'Join TripDNA'}
            </h1>
            <p className="text-xs text-[#6C746F] dark:text-[#CBB89E]">
              {step === 'otp'
                ? 'Confirm your email address with the single-use code to activate your account.'
                : 'Verify via real email OTP or connect seamlessly with Google.'}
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

          {step === 'details' ? (
            <>
              <GoogleSignInButton onClick={handleGoogleContinue} loading={googleLoading} />

              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-[#CBB89E]/50 dark:border-[#CBB89E]/20" />
                <span className="px-3 text-[10px] uppercase tracking-[0.18em] text-[#6C746F] dark:text-[#CBB89E] font-semibold">
                  Or register with email
                </span>
                <div className="flex-grow border-t border-[#CBB89E]/50 dark:border-[#CBB89E]/20" />
              </div>

              <form onSubmit={handleRequestOtp} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1">
                      Full Name
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#C7754E]" />
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Aarav Sharma"
                        className="w-full pl-10 pr-3 py-2.5 rounded-xl editorial-input text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#C7754E]" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="aarav@example.com"
                        className="w-full pl-10 pr-3 py-2.5 rounded-xl editorial-input text-sm"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#C7754E]" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl editorial-input text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6C746F]"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <PasswordStrengthMeter password={password} />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#C7754E]" />
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl editorial-input text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6C746F]"
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {confirmPassword && confirmPassword !== password && (
                    <p className="text-[11px] text-[#C7754E] mt-1 font-medium">Passwords do not match.</p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1">
                      Country
                    </label>
                    <input
                      type="text"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl editorial-input text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1">
                      Budget Tier
                    </label>
                    <select
                      value={budgetPref}
                      onChange={(e) => setBudgetPref(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl editorial-input text-xs"
                    >
                      <option value="Budget">Budget</option>
                      <option value="Moderate">Moderate</option>
                      <option value="Luxury">Luxury</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1">
                      Travel Style
                    </label>
                    <select
                      value={travelStyle}
                      onChange={(e) => setTravelStyle(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl editorial-input text-xs"
                    >
                      <option value="Solo Traveler">Solo</option>
                      <option value="Couple">Couple</option>
                      <option value="Family">Family</option>
                      <option value="Friends">Friends</option>
                    </select>
                  </div>
                </div>

                <label className="flex items-start gap-2.5 text-xs text-[#48504B] dark:text-[#D9D2C5] cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="mt-0.5 accent-[#C7754E] rounded shrink-0"
                  />
                  <span>
                    I accept the TripDNA Terms of Service and Privacy Policy for email verification and personalized travel planning.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] font-semibold text-xs tracking-wide transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <UserPlus className="w-4 h-4" />
                  {loading ? 'Sending Verification Code...' : 'Send Verification Code & Continue'}
                </button>
              </form>
            </>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <OtpCodeField
                otp={otp}
                onChange={setOtp}
                cooldown={cooldown}
                resending={loading}
                onResend={() => handleRequestOtp()}
                emailHint={email}
              />

              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setStep('details');
                    setOtp('');
                    setErrorMsg('');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-3 rounded-full border border-[#CBB89E] text-xs font-semibold"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Edit Details
                </button>
                <button
                  type="submit"
                  disabled={loading || otp.length !== 6}
                  className="flex-1 py-3 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] font-semibold text-xs tracking-wide transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {loading ? 'Verifying Code...' : 'Verify & Create Passport'}
                </button>
              </div>
            </form>
          )}

          <p className="text-center text-xs text-[#6C746F] dark:text-[#CBB89E]">
            Already registered?{' '}
            <Link to="/login" className="text-[#C7754E] font-semibold hover:underline">
              Sign In
            </Link>
          </p>
        </div>
      </div>
    </PageTransition>
  );
};

export default SignupPage;
