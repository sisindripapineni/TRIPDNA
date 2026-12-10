import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import API from '../services/api';
import { useAuth } from './AuthContext';

const LocalizationContext = createContext();

export const REGION_PRESETS = [
  { code: 'IN', country: 'India', currency: 'INR', locale: 'en-IN', timezone: 'Asia/Kolkata', language: 'English (India)' },
  { code: 'US', country: 'United States', currency: 'USD', locale: 'en-US', timezone: 'America/New_York', language: 'English (US)' },
  { code: 'AE', country: 'United Arab Emirates', currency: 'AED', locale: 'en-AE', timezone: 'Asia/Dubai', language: 'English (UAE)' },
  { code: 'GB', country: 'United Kingdom', currency: 'GBP', locale: 'en-GB', timezone: 'Europe/London', language: 'English (UK)' },
  { code: 'EU', country: 'Eurozone', currency: 'EUR', locale: 'en-IE', timezone: 'Europe/Paris', language: 'English (EU)' },
  { code: 'JP', country: 'Japan', currency: 'JPY', locale: 'ja-JP', timezone: 'Asia/Tokyo', language: 'English / 日本' },
  { code: 'SG', country: 'Singapore', currency: 'SGD', locale: 'en-SG', timezone: 'Asia/Singapore', language: 'English (SG)' },
  { code: 'AU', country: 'Australia', currency: 'AUD', locale: 'en-AU', timezone: 'Australia/Sydney', language: 'English (AU)' },
  { code: 'CA', country: 'Canada', currency: 'CAD', locale: 'en-CA', timezone: 'America/Toronto', language: 'English (CA)' },
];

export const SUPPORTED_LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'en-IN', label: 'English (India)' },
  { code: 'en-GB', label: 'English (UK)' },
];

function detectDefaultRegion(userCountry) {
  const c = (userCountry || '').toLowerCase();
  if (c.includes('india')) return REGION_PRESETS[0];
  if (c.includes('united states') || c === 'usa' || c === 'us') return REGION_PRESETS[1];
  if (c.includes('uae') || c.includes('emirates') || c.includes('dubai')) return REGION_PRESETS[2];
  if (c.includes('united kingdom') || c === 'uk') return REGION_PRESETS[3];
  if (c.includes('japan')) return REGION_PRESETS[5];
  if (c.includes('singapore')) return REGION_PRESETS[6];
  if (c.includes('australia')) return REGION_PRESETS[7];
  if (c.includes('canada')) return REGION_PRESETS[8];

  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const lang = (navigator.language || '').toLowerCase();
    if (tz.includes('Kolkata') || tz.includes('Calcutta') || lang.endsWith('-in')) return REGION_PRESETS[0];
    if (tz.includes('Dubai') || lang.endsWith('-ae')) return REGION_PRESETS[2];
    if (tz.includes('London') || lang.endsWith('-gb')) return REGION_PRESETS[3];
    if (tz.includes('Tokyo') || lang.startsWith('ja')) return REGION_PRESETS[5];
    if (tz.includes('Singapore') || lang.endsWith('-sg')) return REGION_PRESETS[6];
    if (tz.includes('Sydney') || tz.includes('Melbourne') || lang.endsWith('-au')) return REGION_PRESETS[7];
    if (tz.includes('Toronto') || lang.endsWith('-ca')) return REGION_PRESETS[8];
    if (tz.startsWith('Europe/')) return REGION_PRESETS[4];
  } catch {
    // ignore Intl fallback
  }
  return REGION_PRESETS[1]; // Default USD
}

export const LocalizationProvider = ({ children }) => {
  const { user } = useAuth();

  const [prefs, setPrefs] = useState(() => {
    try {
      const saved = localStorage.getItem('tripdna_locale_prefs');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage errors
    }
    const detected = detectDefaultRegion(null);
    return {
      countryCode: detected.code,
      country: detected.country,
      currency: detected.currency,
      locale: detected.locale,
      timezone: detected.timezone,
      language: 'en',
      manualOverride: false,
    };
  });

  const [ratesData, setRatesData] = useState({
    base: 'USD',
    rates: { USD: 1.0 },
    effective_date: null,
    source: 'Loading exchange rates...',
    aed_reference: null,
    status: 'cached',
  });

  // Re-detect default when user logs in if user has not manually chosen a region
  useEffect(() => {
    if (!prefs.manualOverride && user?.country && user.country !== 'Global Explorer' && user.country !== 'Global') {
      const matched = detectDefaultRegion(user.country);
      setPrefs((prev) => ({
        ...prev,
        countryCode: matched.code,
        country: matched.country,
        currency: matched.currency,
        locale: matched.locale,
        timezone: matched.timezone,
      }));
    }
  }, [user?.country, prefs.manualOverride]);

  const fetchRates = useCallback(async () => {
    try {
      const res = await API.get('/currency/rates?base=USD');
      if (res.data?.rates) {
        setRatesData(res.data);
      }
    } catch {
      setRatesData((prev) => ({
        ...prev,
        status: 'unavailable',
        source: 'Exchange rate service unavailable',
      }));
    }
  }, []);

  useEffect(() => {
    fetchRates();
  }, [fetchRates]);

  const updateRegion = (regionCode) => {
    const preset = REGION_PRESETS.find((r) => r.code === regionCode) || REGION_PRESETS[1];
    const next = {
      ...prefs,
      countryCode: preset.code,
      country: preset.country,
      currency: preset.currency,
      locale: preset.locale,
      timezone: preset.timezone,
      manualOverride: true,
    };
    setPrefs(next);
    try {
      localStorage.setItem('tripdna_locale_prefs', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const updateCurrency = (currencyCode) => {
    const matchingRegion = REGION_PRESETS.find((r) => r.currency === currencyCode);
    const next = {
      ...prefs,
      currency: currencyCode,
      locale: matchingRegion?.locale || prefs.locale,
      countryCode: matchingRegion?.code || prefs.countryCode,
      country: matchingRegion?.country || prefs.country,
      manualOverride: true,
    };
    setPrefs(next);
    try {
      localStorage.setItem('tripdna_locale_prefs', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const updateLanguage = (langCode) => {
    const next = { ...prefs, language: langCode, manualOverride: true };
    setPrefs(next);
    try {
      localStorage.setItem('tripdna_locale_prefs', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  /**
   * Convert an amount from `fromCurrency` (default 'USD') into the user's active currency.
   * Never replaces the symbol without applying an actual rate; if unavailable, keeps `fromCurrency`.
   */
  const convertAmount = useCallback(
    (amount, fromCurrency = 'USD') => {
      const numeric = Number(amount);
      if (amount === null || amount === undefined || Number.isNaN(numeric)) {
        return { value: null, currency: prefs.currency, converted: false, unavailable: true };
      }

      const target = prefs.currency;
      if (target === fromCurrency) {
        return {
          value: numeric,
          currency: target,
          rate: 1,
          converted: true,
          unavailable: false,
          source: 'Original Currency',
          effectiveDate: ratesData.effective_date,
        };
      }

      const rates = ratesData.rates || {};
      const fromRate = fromCurrency === 'USD' ? 1.0 : rates[fromCurrency];
      const toRate = target === 'USD' ? 1.0 : rates[target];

      if (!fromRate || !toRate || ratesData.status === 'unavailable') {
        // Honest fallback: return original currency & amount without swapping symbols
        return {
          value: numeric,
          currency: fromCurrency,
          rate: 1,
          converted: false,
          unavailable: true,
          source: ratesData.source,
          effectiveDate: ratesData.effective_date,
        };
      }

      const convertedValue = (numeric / fromRate) * toRate;
      const sourceLabel =
        target === 'AED' || fromCurrency === 'AED'
          ? ratesData.aed_reference?.source || 'CBUAE Fixed USD Peg (3.6725)'
          : ratesData.source;

      return {
        value: convertedValue,
        currency: target,
        rate: toRate / fromRate,
        converted: true,
        unavailable: false,
        source: sourceLabel,
        effectiveDate: ratesData.effective_date,
      };
    },
    [prefs.currency, ratesData]
  );

  const formatMoney = useCallback(
    (amount, fromCurrency = 'USD', { decimals } = {}) => {
      const res = convertAmount(amount, fromCurrency);
      if (res.value === null) return 'N/A';

      const displayLocale =
        res.currency === 'INR'
          ? 'en-IN'
          : REGION_PRESETS.find((r) => r.currency === res.currency)?.locale || prefs.locale || 'en-US';

      const maxDigits =
        typeof decimals === 'number'
          ? decimals
          : res.currency === 'JPY' || res.currency === 'INR'
          ? 0
          : 0;

      try {
        const formatted = new Intl.NumberFormat(displayLocale, {
          style: 'currency',
          currency: res.currency,
          minimumFractionDigits: maxDigits,
          maximumFractionDigits: maxDigits,
        }).format(res.value);
        return res.unavailable && res.currency !== prefs.currency
          ? `${formatted} (${res.currency})`
          : formatted;
      } catch {
        return `${res.currency} ${Math.round(res.value)}`;
      }
    },
    [convertAmount, prefs.currency, prefs.locale]
  );

  return (
    <LocalizationContext.Provider
      value={{
        prefs,
        ratesData,
        updateRegion,
        updateCurrency,
        updateLanguage,
        convertAmount,
        formatMoney,
        refreshRates: fetchRates,
      }}
    >
      {children}
    </LocalizationContext.Provider>
  );
};

export const useLocalization = () => useContext(LocalizationContext);
