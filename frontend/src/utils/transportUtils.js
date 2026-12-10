/**
 * Shared pure helpers for Flights & Trains filtering, sorting, formatting,
 * and verified booking redirect URL generation.
 */

export const INDIAN_AIRLINES_PRESET = [
  'IndiGo',
  'Air India',
  'Air India Express',
  'Akasa Air',
];

export const TRAIN_CATEGORIES_PRESET = [
  'Vande Bharat',
  'Shatabdi',
  'Rajdhani',
  'Duronto',
  'Express',
  'Other',
];

export function formatDurationMinutes(totalMins) {
  const mins = Number(totalMins);
  if (!Number.isFinite(mins) || mins <= 0) return 'Duration unavailable';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatIsoTime(isoString) {
  if (!isoString) return '—';
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return String(isoString);
  return dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function formatIsoDateShort(isoString) {
  if (!isoString) return '';
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function getTimeWindow(isoOrTime) {
  if (!isoOrTime) return 'any';
  let hour = null;
  if (/^\d{2}:\d{2}/.test(String(isoOrTime))) {
    hour = parseInt(String(isoOrTime).slice(0, 2), 10);
  } else {
    const dt = new Date(isoOrTime);
    if (!Number.isNaN(dt.getTime())) hour = dt.getHours();
  }
  if (hour === null || Number.isNaN(hour)) return 'any';
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

export function getOfferPriceInr(offer) {
  if (!offer) return Number.POSITIVE_INFINITY;
  if (offer.amount_inr != null && Number.isFinite(Number(offer.amount_inr))) {
    return Number(offer.amount_inr);
  }
  const amt = Number(offer.amount);
  return Number.isFinite(amt) ? amt : Number.POSITIVE_INFINITY;
}

export function filterAndSortFlights(offers = [], filters = {}) {
  const {
    airlineQuery = '',
    airlines = [],
    stops = 'any',
    cabinClass = 'all',
    maxPriceInr = null,
    departureWindow = 'any',
    arrivalWindow = 'any',
    sortBy = 'cheapest',
  } = filters;

  const qLower = String(airlineQuery || '').trim().toLowerCase();

  const filtered = offers.filter((o) => {
    const carrierNames = [o.airline, ...(Array.isArray(o.airlines) ? o.airlines : [])]
      .filter(Boolean)
      .map((s) => String(s).toLowerCase());
    if (qLower && !carrierNames.some((n) => n.includes(qLower))) {
      return false;
    }
    if (airlines.length > 0) {
      if (!airlines.some((a) => carrierNames.some((n) => n.includes(a.toLowerCase())))) {
        return false;
      }
    }
    if (stops === 'nonstop' && Number(o.stops) !== 0) return false;
    if (stops === 'one' && Number(o.stops) !== 1) return false;
    if (stops === 'two_plus' && Number(o.stops) < 2) return false;
    if (cabinClass && cabinClass !== 'all' && (o.cabin_class || 'economy') !== cabinClass) {
      return false;
    }
    if (maxPriceInr && Number(maxPriceInr) > 0) {
      const p = getOfferPriceInr(o);
      if (Number.isFinite(p) && p > Number(maxPriceInr)) return false;
    }
    if (departureWindow && departureWindow !== 'any') {
      const firstLegDep = o.legs?.[0]?.departing_at;
      if (getTimeWindow(firstLegDep) !== departureWindow) return false;
    }
    if (arrivalWindow && arrivalWindow !== 'any') {
      const legs = o.legs || [];
      const arrAt = legs[legs.length - 1]?.arriving_at || legs[0]?.arriving_at;
      if (getTimeWindow(arrAt) !== arrivalWindow) return false;
    }
    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    if (sortBy === 'fastest') {
      return (Number(a.duration_minutes) || 99999) - (Number(b.duration_minutes) || 99999);
    }
    if (sortBy === 'earliest') {
      const ta = new Date(a.legs?.[0]?.departing_at || 0).getTime() || 0;
      const tb = new Date(b.legs?.[0]?.departing_at || 0).getTime() || 0;
      return ta - tb;
    }
    if (sortBy === 'latest') {
      const ta = new Date(a.legs?.[0]?.departing_at || 0).getTime() || 0;
      const tb = new Date(b.legs?.[0]?.departing_at || 0).getTime() || 0;
      return tb - ta;
    }
    return getOfferPriceInr(a) - getOfferPriceInr(b);
  });

  return sorted;
}

export function filterAndSortHotels(hotels = [], filters = {}) {
  const {
    maxNightlyInr = null,
    minRating = 0,
    accommodationType = 'all',
    amenities = [],
    sortBy = 'recommended',
  } = filters;

  const filtered = hotels.filter((h) => {
    if (maxNightlyInr && Number(maxNightlyInr) > 0 && h.nightly_inr != null) {
      if (Number(h.nightly_inr) > Number(maxNightlyInr)) return false;
    }
    if (minRating && Number(minRating) > 0) {
      if (h.rating == null || Number(h.rating) < Number(minRating)) return false;
    }
    if (accommodationType && accommodationType !== 'all') {
      const t = String(h.accommodation_type || 'Hotel').toLowerCase();
      if (!t.includes(accommodationType.toLowerCase())) return false;
    }
    if (Array.isArray(amenities) && amenities.length > 0) {
      const hAm = (h.amenities || []).map((a) => String(a).toLowerCase());
      if (!amenities.every((reqAm) => hAm.some((a) => a.includes(reqAm.toLowerCase())))) {
        return false;
      }
    }
    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    if (sortBy === 'cheapest') {
      const pa = a.nightly_inr != null ? Number(a.nightly_inr) : Number.POSITIVE_INFINITY;
      const pb = b.nightly_inr != null ? Number(b.nightly_inr) : Number.POSITIVE_INFINITY;
      return pa - pb;
    }
    if (sortBy === 'highest_rated') {
      return (Number(b.rating) || 0) - (Number(a.rating) || 0);
    }
    if (sortBy === 'most_reviewed') {
      return (Number(b.reviews) || 0) - (Number(a.reviews) || 0);
    }
    return 0;
  });
  return sorted;
}

export function getTrainCategoryLabel(train) {
  if (!train) return 'Other';
  const cat = String(train.category || '').trim();
  const catLower = cat.toLowerCase();
  const typeUpper = String(train.train_type || '').toUpperCase().trim();
  const nameLower = String(train.train_name || '').toLowerCase();

  if (catLower.includes('vande bharat') || typeUpper === 'VB' || nameLower.includes('vande bharat')) {
    return 'Vande Bharat';
  }
  if (catLower.includes('shatabdi') || typeUpper.includes('SHATABDI') || nameLower.includes('shatabdi')) {
    return 'Shatabdi';
  }
  if (catLower.includes('rajdhani') || typeUpper.includes('RAJ') || nameLower.includes('rajdhani')) {
    return 'Rajdhani';
  }
  if (catLower.includes('duronto') || typeUpper.includes('DUR') || nameLower.includes('duronto')) {
    return 'Duronto';
  }
  if (
    catLower.includes('express') ||
    ['SF', 'EXP', 'EXPRESS', 'MAIL', 'HUMSAFAR', 'GARIB_RATH', 'TEJAS', 'SUPERFAST'].includes(typeUpper) ||
    ['express', 'exp', 'mail', 'superfast', 'sf ', 'humsafar', 'tejas', 'sampark'].some((k) => nameLower.includes(k))
  ) {
    return 'Express';
  }
  return 'Other';
}

export function filterAndSortTrains(trains = [], filters = {}) {
  const {
    category = 'All',
    travelClass = 'All',
    sortBy = 'departure',
  } = filters;

  const filtered = trains.filter((t) => {
    if (category && category !== 'All') {
      const normalized = getTrainCategoryLabel(t);
      if (normalized !== category) return false;
    }
    if (travelClass && travelClass !== 'All') {
      if (!Array.isArray(t.classes) || !t.classes.includes(travelClass)) return false;
    }
    return true;
  });

  const cheapestTrainFare = (t) => {
    const fares = Object.values(t.fares_by_class || {}).map(Number).filter(Number.isFinite);
    return fares.length ? Math.min(...fares) : Number.POSITIVE_INFINITY;
  };

  const timeMins = (hhmm) => {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || '').trim());
    return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : 9999;
  };

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    if (sortBy === 'cheapest') {
      const diff = cheapestTrainFare(a) - cheapestTrainFare(b);
      if (diff !== 0) return diff;
    }
    if (sortBy === 'fastest') {
      const da = Number(a.duration_minutes) > 0 ? Number(a.duration_minutes) : 99999;
      const db = Number(b.duration_minutes) > 0 ? Number(b.duration_minutes) : 99999;
      if (da !== db) return da - db;
    }
    if (sortBy === 'arrival') {
      return timeMins(a.arrival_time) - timeMins(b.arrival_time);
    }
    return timeMins(a.departure_time) - timeMins(b.departure_time);
  });
  return sorted;
}

export function buildFlightBookingFallbackUrl(origin, destination, departure) {
  const q = `Flights from ${origin || ''} to ${destination || ''} on ${departure || ''}`.trim();
  return `https://www.google.com/travel/flights?q=${encodeURIComponent(q)}`;
}

export function buildIrctcBookingUrl() {
  return 'https://www.irctc.co.in/nget/train-search';
}

export function buildNtesEnquiryUrl() {
  return 'https://enquiry.indianrail.gov.in/mntes/';
}
