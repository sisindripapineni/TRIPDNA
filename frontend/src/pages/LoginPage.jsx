import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import PageTransition from '../components/PageTransition';
import { CURATED_DESTINATION_MEDIA } from '../services/mediaService';
import { checkGoogleRedirectResult, signInWithGoogle } from '../services/firebase';
import { GoogleSignInButton, OtpCodeField, useResendCountdown } from '../components/AuthUiComponents';
import { AlertCircle, Compass, Eye, EyeOff, KeyRound, Lock, LogIn, Mail, ShieldCheck } from 'lucide-react';

const LoginPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    login,
    requestLoginOtp,
    verifyLoginOtp,
    loginWithGoogle,
    requestGoogleLinkOtp,
    verifyGoogleLink,
  } = useAuth();
  const { addToast } = useNotification();

  const [mode, setMode] = useState('password'); // 'password' | 'otp'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  const [otpRequested, setOtpRequested] = useState(false);
  const [otp, setOtp] = useState('');
  const [cooldown, setCooldown] = useResendCountdown(0);

  const [linkChallenge, setLinkChallenge] = useState(() => location.state?.googleLinkPending || null);
  const [linkMethod, setLinkMethod] = useState('password');
  const [linkPassword, setLinkPassword] = useState('');
  const [linkOtpSent, setLinkOtpSent] = useState(false);
  const [linkOtp, setLinkOtp] = useState('');
  const [linkCooldown, setLinkCooldown] = useResendCountdown(0);

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const routeAuthenticatedUser = (userObj, toastMsg) => {
    addToast(toastMsg || `Welcome back, ${userObj.username}.`, 'success');
    if (userObj.role === 'admin') {
      navigate('/admin');
    } else {
      navigate('/dashboard');
    }
  };

  useEffect(() => {
    let active = true;
    checkGoogleRedirectResult().then(async (redirectRes) => {
      if (!active || !redirectRes?.ok) return;
      setGoogleLoading(true);
      const authRes = await loginWithGoogle(redirectRes.idToken, rememberMe);
      if (!active) return;
      setGoogleLoading(false);
      if (authRes.success) {
        routeAuthenticatedUser(authRes.user, 'Signed in with Google.');
      } else if (authRes.requiresLinkVerification) {
        setLinkChallenge(authRes);
      } else if (authRes.error) {
        setErrorMsg(authRes.error);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    const res = await login(email, password, rememberMe);
    setLoading(false);

    if (res.success) {
      routeAuthenticatedUser(res.user, `Welcome back, ${res.user.username}.`);
    } else {
      setErrorMsg(res.error);
      addToast(res.error, 'error');
    }
  };

  const handleRequestLoginOtp = async (e) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    const res = await requestLoginOtp(email.trim());
    setLoading(false);

    if (res.success) {
      setOtpRequested(true);
      setCooldown(res.cooldown_seconds || 60);
      addToast('If an account exists, a 6-digit sign-in code has been sent.', 'success');
    } else {
      if (res.retry_after_seconds) setCooldown(res.retry_after_seconds);
      setErrorMsg(res.error);
      addToast(res.error, 'error');
    }
  };

  const handleVerifyLoginOtp = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    const res = await verifyLoginOtp({ email: email.trim(), otp: otp.trim(), rememberMe });
    setLoading(false);

    if (res.success) {
      routeAuthenticatedUser(res.user, `Signed in securely as ${res.user.username}.`);
    } else {
      setErrorMsg(res.error);
      addToast(res.error, 'error');
    }
  };

  const handleGoogleLogin = async () => {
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

    const authRes = await loginWithGoogle(gRes.idToken, rememberMe);
    setGoogleLoading(false);

    if (authRes.success) {
      routeAuthenticatedUser(
        authRes.user,
        authRes.isNewUser ? 'Welcome to TripDNA! Google passport ready.' : `Welcome back, ${authRes.user.username}.`
      );
    } else if (authRes.requiresLinkVerification) {
      setLinkChallenge(authRes);
      setLinkMethod(authRes.linkMethods?.includes('password') ? 'password' : 'email_otp');
    } else {
      setErrorMsg(authRes.error);
      addToast(authRes.error, 'error');
    }
  };

  const handleSendLinkOtp = async () => {
    if (!linkChallenge?.linkChallengeToken) return;
    setErrorMsg('');
    setLoading(true);
    const res = await requestGoogleLinkOtp(linkChallenge.linkChallengeToken);
    setLoading(false);
    if (res.success) {
      setLinkOtpSent(true);
      setLinkCooldown(res.cooldown_seconds || 60);
      addToast('Ownership verification email sent.', 'success');
    } else {
      if (res.retry_after_seconds) setLinkCooldown(res.retry_after_seconds);
      setErrorMsg(res.error);
      addToast(res.error, 'error');
    }
  };

  const handleVerifyLinkOwnership = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    const res = await verifyGoogleLink({
      linkChallengeToken: linkChallenge.linkChallengeToken,
      method: linkMethod,
      password: linkPassword,
      otp: linkOtp,
      rememberMe,
    });
    setLoading(false);

    if (res.success) {
      setLinkChallenge(null);
      routeAuthenticatedUser(res.user, 'Google Sign-In verified & linked cleanly.');
    } else {
      setErrorMsg(res.error);
      addToast(res.error, 'error');
    }
  };

  return (
    <PageTransition className="min-h-[82vh] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-4xl editorial-panel rounded-3xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
        <div className="hidden md:flex md:col-span-5 relative bg-[#142D27] text-[#F6F3EB] p-8 flex-col justify-between overflow-hidden">
          <img
            src={CURATED_DESTINATION_MEDIA.amalfi.url}
            alt={CURATED_DESTINATION_MEDIA.amalfi.label}
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#142D27] via-[#142D27]/50 to-[#142D27]/40" />
          <div className="relative z-10 flex items-center gap-2">
            <Compass className="w-5 h-5 text-[#C7754E]" />
            <span className="font-editorial text-2xl font-semibold">TripDNA</span>
          </div>
          <div className="relative z-10 space-y-2">
            <p className="font-editorial text-3xl leading-snug">
              Return to your curated itineraries and saved destinations.
            </p>
            <p className="text-[11px] text-[#CBB89E]">{CURATED_DESTINATION_MEDIA.amalfi.label}</p>
          </div>
        </div>

        <div className="md:col-span-7 p-6 sm:p-10 space-y-5">
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C7754E]">
              Member Access
            </span>
            <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#171A18] dark:text-[#F6F3EB]">
              Sign In
            </h1>
            <p className="text-xs text-[#6C746F] dark:text-[#CBB89E]">
              Access your Travel DNA passport, wishlist, and saved itineraries.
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

          {linkChallenge ? (
            <form
              onSubmit={handleVerifyLinkOwnership}
              className="rounded-2xl border border-[#C7754E]/50 bg-[#EFEAE0]/70 dark:bg-[#142D27]/50 p-5 space-y-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#C7754E]">
                  <ShieldCheck className="w-4 h-4" /> Verify Account Ownership
                </div>
                <p className="text-xs text-[#48504B] dark:text-[#D9D2C5] leading-relaxed">
                  An existing TripDNA passport exists for <strong>{linkChallenge.emailMasked}</strong>. Confirm ownership to securely link Google Sign-In while preserving your saved trips and wishlist.
                </p>
              </div>

              <div className="flex gap-2">
                {linkChallenge.linkMethods?.includes('password') && (
                  <button
                    type="button"
                    onClick={() => setLinkMethod('password')}
                    className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                      linkMethod === 'password'
                        ? 'bg-[#142D27] text-white border-[#142D27]'
                        : 'border-[#CBB89E] text-[#48504B] dark:text-[#CBB89E]'
                    }`}
                  >
                    Existing Password
                  </button>
                )}
                {linkChallenge.emailOtpAvailable && (
                  <button
                    type="button"
                    onClick={() => setLinkMethod('email_otp')}
                    className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                      linkMethod === 'email_otp'
                        ? 'bg-[#142D27] text-white border-[#142D27]'
                        : 'border-[#CBB89E] text-[#48504B] dark:text-[#CBB89E]'
                    }`}
                  >
                    Email OTP Code
                  </button>
                )}
              </div>

              {linkMethod === 'password' ? (
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
                    Existing TripDNA Password
                  </label>
                  <input
                    type="password"
                    required
                    value={linkPassword}
                    onChange={(e) => setLinkPassword(e.target.value)}
                    placeholder="Enter existing password"
                    className="w-full px-4 py-2.5 rounded-xl editorial-input text-sm"
                  />
                </div>
              ) : !linkOtpSent ? (
                <button
                  type="button"
                  onClick={handleSendLinkOtp}
                  disabled={loading}
                  className="w-full py-2.5 rounded-xl bg-[#C7754E] text-white text-xs font-semibold"
                >
                  {loading ? 'Sending Code...' : 'Send 6-Digit Ownership Code'}
                </button>
              ) : (
                <OtpCodeField
                  otp={linkOtp}
                  onChange={setLinkOtp}
                  cooldown={linkCooldown}
                  resending={loading}
                  onResend={handleSendLinkOtp}
                  emailHint={linkChallenge.emailMasked}
                />
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setLinkChallenge(null);
                    setErrorMsg('');
                  }}
                  className="px-4 py-2.5 rounded-full border border-[#CBB89E] text-xs font-semibold"
                >
                  Cancel
                </button>
                {(linkMethod === 'password' || linkOtpSent) && (
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 py-2.5 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] text-xs font-semibold"
                  >
                    {loading ? 'Linking...' : 'Verify & Link Google Account'}
                  </button>
                )}
              </div>
            </form>
          ) : (
            <>
              <GoogleSignInButton onClick={handleGoogleLogin} loading={googleLoading} />

              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-[#CBB89E]/50 dark:border-[#CBB89E]/20" />
                <span className="px-3 text-[10px] uppercase tracking-[0.18em] text-[#6C746F] dark:text-[#CBB89E] font-semibold">
                  Or continue with email
                </span>
                <div className="flex-grow border-t border-[#CBB89E]/50 dark:border-[#CBB89E]/20" />
              </div>

              <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#EFEAE0] dark:bg-[#1D2421] text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setMode('password');
                    setErrorMsg('');
                  }}
                  className={`py-2 rounded-xl font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                    mode === 'password'
                      ? 'bg-[#142D27] text-[#F6F3EB] shadow-sm'
                      : 'text-[#48504B] dark:text-[#CBB89E]'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5" /> Password
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('otp');
                    setErrorMsg('');
                  }}
                  className={`py-2 rounded-xl font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                    mode === 'otp'
                      ? 'bg-[#142D27] text-[#F6F3EB] shadow-sm'
                      : 'text-[#48504B] dark:text-[#CBB89E]'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" /> Email OTP
                </button>
              </div>

              {mode === 'password' ? (
                <form onSubmit={handlePasswordSubmit} className="space-y-4">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
                      Email or Username
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#C7754E]" />
                      <input
                        type="text"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="user@tripdna.com"
                        className="w-full pl-10 pr-4 py-3 rounded-xl editorial-input text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#C7754E]" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full pl-10 pr-10 py-3 rounded-xl editorial-input text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6C746F]"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <label className="flex items-center gap-2 text-[#48504B] dark:text-[#CBB89E] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="accent-[#C7754E] rounded"
                      />
                      Keep me signed in
                    </label>
                    <Link to="/forgot-password" className="text-[#C7754E] font-semibold hover:underline">
                      Forgot password?
                    </Link>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3.5 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] font-semibold text-xs tracking-wide transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <LogIn className="w-4 h-4" /> {loading ? 'Signing in...' : 'Sign In'}
                  </button>
                </form>
              ) : !otpRequested ? (
                <form onSubmit={handleRequestLoginOtp} className="space-y-4">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
                      Registered Email Address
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

                  <label className="flex items-center gap-2 text-xs text-[#48504B] dark:text-[#CBB89E] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="accent-[#C7754E] rounded"
                    />
                    Keep me signed in
                  </label>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3.5 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] font-semibold text-xs tracking-wide transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <Mail className="w-4 h-4" />
                    {loading ? 'Sending One-Time Code...' : 'Send 6-Digit Sign-In Code'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyLoginOtp} className="space-y-4">
                  <OtpCodeField
                    otp={otp}
                    onChange={setOtp}
                    cooldown={cooldown}
                    resending={loading}
                    onResend={() => handleRequestLoginOtp()}
                    emailHint={email}
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setOtpRequested(false);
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
                      {loading ? 'Verifying Code...' : 'Verify & Sign In'}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}

          <p className="text-center text-xs text-[#6C746F] dark:text-[#CBB89E]">
            New to TripDNA?{' '}
            <Link to="/signup" className="text-[#C7754E] font-semibold hover:underline">
              Create your passport
            </Link>
          </p>
        </div>
      </div>
    </PageTransition>
  );
};

export default LoginPage;
