import React, { createContext, useState, useEffect, useContext } from 'react';
import API, { clearStoredToken, getStoredToken, setStoredToken } from '../services/api';
import { signOutFirebaseAuth } from '../services/firebase';
import { isNativePlatform, restoreNativeAuthSession } from '../services/nativeAndroid';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => getStoredToken());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    if (token) {
      fetchProfile();
    } else if (isNativePlatform()) {
      restoreNativeAuthSession()
        .then((restored) => {
          if (!active) return;
          if (restored?.token) {
            setStoredToken(restored.token, restored.rememberMe !== false, { skipNativePersist: true });
            setToken(restored.token);
          } else {
            setLoading(false);
          }
        })
        .catch(() => {
          if (active) setLoading(false);
        });
    } else {
      setLoading(false);
    }
    return () => {
      active = false;
    };
  }, [token]);

  const applyAuthenticatedSession = (newToken, userObj, rememberMe = true) => {
    setStoredToken(newToken, rememberMe);
    setToken(newToken);
    setUser(userObj);
  };

  const fetchProfile = async () => {
    try {
      const res = await API.get('/profile');
      if (res.data.user) {
        setUser(res.data.user);
      }
    } catch (err) {
      console.error('Failed to fetch profile:', err);
      await logout();
    } finally {
      setLoading(false);
    }
  };

  const login = async (email, password, rememberMe = true) => {
    try {
      const payload = rememberMe === false ? { email, password, remember_me: false } : { email, password };
      const res = await API.post('/login', payload);
      const { token: newToken, user: userObj } = res.data;
      applyAuthenticatedSession(newToken, userObj, rememberMe !== false);
      return { success: true, user: userObj };
    } catch (err) {
      return {
        success: false,
        error: err.response?.data?.error || 'Login failed. Check credentials.',
      };
    }
  };

  const register = async () => ({
    success: false,
    error: 'Direct signup is disabled. Please verify your email with the 6-digit code first.',
    error_code: 'email_verification_required',
  });

  const requestRegisterOtp = async (payload) => {
    try {
      const res = await API.post('/auth/register/request-otp', payload);
      return { success: true, ...res.data };
    } catch (err) {
      return {
        success: false,
        error: err.response?.data?.error || 'Unable to send verification code.',
        error_code: err.response?.data?.error_code,
        retry_after_seconds: err.response?.data?.retry_after_seconds,
        recommended_free_provider: err.response?.data?.recommended_free_provider,
      };
    }
  };

  const verifyRegisterOtp = async ({ email, otp, rememberMe = true }) => {
    try {
      const res = await API.post('/auth/register/verify-otp', {
        email,
        otp,
        remember_me: rememberMe,
      });
      applyAuthenticatedSession(res.data.token, res.data.user, rememberMe);
      return { success: true, user: res.data.user };
    } catch (err) {
      return {
        success: false,
        error: err.response?.data?.error || 'Invalid or expired verification code.',
      };
    }
  };

  const requestLoginOtp = async (email) => {
    try {
      const res = await API.post('/auth/login/request-otp', { email });
      return { success: true, ...res.data };
    } catch (err) {
      return {
        success: false,
        error: err.response?.data?.error || 'Unable to send sign-in code.',
        error_code: err.response?.data?.error_code,
        retry_after_seconds: err.response?.data?.retry_after_seconds,
      };
    }
  };

  const verifyLoginOtp = async ({ email, otp, rememberMe = true }) => {
    try {
      const res = await API.post('/auth/login/verify-otp', {
        email,
        otp,
        remember_me: rememberMe,
      });
      applyAuthenticatedSession(res.data.token, res.data.user, rememberMe);
      return { success: true, user: res.data.user };
    } catch (err) {
      return {
        success: false,
        error: err.response?.data?.error || 'Invalid or expired verification code.',
      };
    }
  };

  const forgotPassword = async (email) => {
    try {
      const res = await API.post('/auth/forgot-password', { email });
      return { success: true, ...res.data };
    } catch (err) {
      return {
        success: false,
        error: err.response?.data?.error || 'Unable to start password recovery.',
        error_code: err.response?.data?.error_code,
        retry_after_seconds: err.response?.data?.retry_after_seconds,
      };
    }
  };

  const resetPassword = async ({ email, otp, newPassword, confirmPassword }) => {
    try {
      const res = await API.post('/auth/reset-password', {
        email,
        otp,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      return { success: true, message: res.data.message };
    } catch (err) {
      return {
        success: false,
        error: err.response?.data?.error || 'Unable to reset password.',
      };
    }
  };

  const loginWithGoogle = async (idToken, rememberMe = true) => {
    try {
      const res = await API.post('/auth/google', { id_token: idToken, remember_me: rememberMe });
      applyAuthenticatedSession(res.data.token, res.data.user, rememberMe);
      return { success: true, user: res.data.user, isNewUser: Boolean(res.data.is_new_user) };
    } catch (err) {
      const data = err.response?.data || {};
      if (err.response?.status === 409 && data.requires_account_link_verification) {
        return {
          success: false,
          requiresLinkVerification: true,
          linkChallengeToken: data.link_challenge_token,
          emailMasked: data.email_masked,
          linkMethods: data.link_methods || ['password'],
          emailOtpAvailable: Boolean(data.email_otp_available),
          error: data.message,
        };
      }
      return {
        success: false,
        error: data.error || 'Google authentication failed.',
      };
    }
  };

  const requestGoogleLinkOtp = async (linkChallengeToken) => {
    try {
      const res = await API.post('/auth/google/request-link-otp', {
        link_challenge_token: linkChallengeToken,
      });
      return { success: true, ...res.data };
    } catch (err) {
      return {
        success: false,
        error: err.response?.data?.error || 'Unable to send link confirmation email.',
        retry_after_seconds: err.response?.data?.retry_after_seconds,
      };
    }
  };

  const verifyGoogleLink = async ({ linkChallengeToken, method, password, otp, rememberMe = true }) => {
    try {
      const res = await API.post('/auth/google/link-verify', {
        link_challenge_token: linkChallengeToken,
        method,
        password,
        otp,
        remember_me: rememberMe,
      });
      applyAuthenticatedSession(res.data.token, res.data.user, rememberMe);
      return { success: true, user: res.data.user, accountLinked: true };
    } catch (err) {
      return {
        success: false,
        error: err.response?.data?.error || 'Ownership verification failed.',
      };
    }
  };

  const linkGoogleToCurrentUser = async (idToken) => {
    try {
      const res = await API.post('/auth/google/link', { id_token: idToken });
      setUser(res.data.user);
      return { success: true, user: res.data.user, message: res.data.message };
    } catch (err) {
      return { success: false, error: err.response?.data?.error || 'Unable to link Google account.' };
    }
  };

  const unlinkGoogleFromCurrentUser = async () => {
    try {
      const res = await API.post('/auth/google/unlink');
      setUser(res.data.user);
      return { success: true, user: res.data.user, message: res.data.message };
    } catch (err) {
      return { success: false, error: err.response?.data?.error || 'Unable to unlink Google account.' };
    }
  };

  const logout = async () => {
    try {
      await API.post('/logout');
    } catch {
      // ignore error
    }
    await signOutFirebaseAuth();
    clearStoredToken();
    setToken(null);
    setUser(null);
  };

  const logoutAllDevices = async () => {
    try {
      await API.post('/auth/logout-all');
    } catch {
      // ignore if token already expired
    }
    await signOutFirebaseAuth();
    clearStoredToken();
    setToken(null);
    setUser(null);
  };

  const updateProfile = async (updatedData) => {
    try {
      const res = await API.put('/profile', updatedData);
      setUser(res.data.user);
      return { success: true, user: res.data.user };
    } catch (err) {
      return { success: false, error: err.response?.data?.error || 'Failed to update profile.' };
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        login,
        register,
        requestRegisterOtp,
        verifyRegisterOtp,
        requestLoginOtp,
        verifyLoginOtp,
        forgotPassword,
        resetPassword,
        loginWithGoogle,
        requestGoogleLinkOtp,
        verifyGoogleLink,
        linkGoogleToCurrentUser,
        unlinkGoogleFromCurrentUser,
        logout,
        logoutAllDevices,
        updateProfile,
        fetchProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
