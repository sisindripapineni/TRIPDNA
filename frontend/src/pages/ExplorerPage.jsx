import React, { useState, useEffect, Suspense, lazy } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import { useLocalization } from '../context/LocalizationContext';
import DestinationCard from '../components/DestinationCard';
import DestinationImage from '../components/DestinationImage';
import DestinationAutocomplete from '../components/DestinationAutocomplete';
import SkeletonCard from '../components/SkeletonCard';
import Modal from '../components/Modal';
import DataStateBadge, { DataStatePanel } from '../components/DataStateBadge';
import LiveWeatherCard from '../components/LiveWeatherCard';
import PageTransition from '../components/PageTransition';
import { trackDestinationSearch } from '../services/firebase';
import {
  Search, ChevronLeft, ChevronRight, Star,
  Thermometer, Wind, Droplets, MessageSquare, Trash2, Calendar
} from 'lucide-react';

const MapComponent = lazy(() => import('../components/MapComponent'));

const ExplorerPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { addToast } = useNotification();
  const { formatMoney } = useLocalization();

  const [destinations, setDestinations] = useState([]);
  const [wishlistIds, setWishlistIds] = useState(new Set());
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState(false);

  const [searchQuery, setSearchQuery] = useState(location.state?.initialQuery || '');
  const [stateFilter, setStateFilter] = useState(location.state?.initialState || '');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [budgetFilter, setBudgetFilter] = useState(location.state?.initialBudget || '');
  const [climateFilter, setClimateFilter] = useState(location.state?.initialClimate || '');
  const [travelTypeFilter, setTravelTypeFilter] = useState('');
  const [sortBy, setSortBy] = useState('india_first');
  const [meta, setMeta] = useState({ states: [], categories: [], total: 0, india_total: 0 });
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [selectedDest, setSelectedDest] = useState(null);

  const [reviews, setReviews] = useState([]);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [newRating, setNewRating] = useState(5);
  const [newComment, setNewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    if (user) {
      API.get('/wishlist')
        .then((res) => {
          const ids = new Set((res.data.wishlist || []).map((d) => d.id));
          setWishlistIds(ids);
        })
        .catch(() => {});
    }
  }, [user]);

  useEffect(() => {
    API.get('/destinations/meta')
      .then((res) => setMeta(res.data || { states: [], categories: [] }))
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetchDestinations();
  }, [searchQuery, stateFilter, categoryFilter, budgetFilter, climateFilter, travelTypeFilter, sortBy, page]);

  useEffect(() => {
    if (selectedDest?.id) {
      fetchReviews(selectedDest.id);
    } else {
      setReviews([]);
    }
  }, [selectedDest]);

  const fetchDestinations = async () => {
    setLoading(true);
    setErrorState(false);
    try {
      const params = new URLSearchParams({
        q: searchQuery,
        state: stateFilter,
        category: categoryFilter,
        budget: budgetFilter,
        climate: climateFilter,
        travel_type: travelTypeFilter,
        sort_by: sortBy,
        page: page.toString(),
        limit: '12',
      });

      const res = await API.get(`/destinations?${params.toString()}`);
      const rawDests = res.data.destinations || [];
      setTotalCount(res.data.total || 0);
      setTotalPages(res.data.pages || 1);
      if (searchQuery.trim()) {
        trackDestinationSearch({
          queryLength: searchQuery.trim().length,
          scope: sortBy,
          resultCount: rawDests.length,
        });
      }

      const enrichedDests = await Promise.all(
        rawDests.map(async (d) => {
          try {
            const hasCoords =
              d.latitude != null &&
              d.longitude != null &&
              Number.isFinite(Number(d.latitude)) &&
              Number.isFinite(Number(d.longitude));
            const params = hasCoords
              ? { city: d.name, lat: d.latitude, lon: d.longitude }
              : { city: d.name };
            const wRes = await API.get('/weather', { params });
            return { ...d, weather: wRes.data };
          } catch (e) {
            return {
              ...d,
              weather: e?.response?.data || {
                status: 'unavailable',
                error_type: 'network_error',
                error: 'Weather lookup failed.',
              },
            };
          }
        })
      );

      setDestinations(enrichedDests);
    } catch (err) {
      console.error(err);
      setErrorState(true);
    } finally {
      setLoading(false);
    }
  };

  const fetchReviews = async (destId) => {
    setLoadingReviews(true);
    try {
      const res = await API.get(`/reviews/${destId}`);
      setReviews(res.data.reviews || []);
    } catch {
      setReviews([]);
    } finally {
      setLoadingReviews(false);
    }
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!user) {
      addToast('Sign in to share your destination review.', 'info');
      return;
    }
    if (!newComment.trim()) return;
    setSubmittingReview(true);
    try {
      const res = await API.post('/reviews', {
        destination_id: selectedDest.id,
        rating: newRating,
        comment: newComment.trim(),
      });
      if (res.data?.review) {
        setReviews((prev) => [res.data.review, ...prev]);
        setNewComment('');
        addToast('Review published.', 'success');
      }
    } catch {
      addToast('Could not submit review.', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleDeleteReview = async (reviewId) => {
    try {
      await API.delete(`/reviews/${reviewId}`);
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
      addToast('Review removed.', 'info');
    } catch {
      addToast('Unable to delete review.', 'error');
    }
  };

  const clearFilters = () => {
    setSearchQuery('');
    setStateFilter('');
    setCategoryFilter('');
    setBudgetFilter('');
    setClimateFilter('');
    setTravelTypeFilter('');
    setPage(1);
  };

  return (
    <PageTransition className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#CBB89E]/45 dark:border-[#CBB89E]/15 pb-5">
        <div className="space-y-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C7754E]">
            Global Destinations
          </span>
          <h1 className="font-editorial text-4xl sm:text-5xl font-semibold leading-tight text-[#171A18] dark:text-[#F6F3EB]">
            Destination Explorer
          </h1>
          <p className="text-xs sm:text-sm text-[#48504B] dark:text-[#CBB89E]">
            {totalCount > 0
              ? `Showing ${destinations.length} of ${totalCount} curated real-world destinations`
              : 'Browse destinations by climate, daily budget tier, and travel experience.'}
          </p>
        </div>

        <DataStateBadge state={errorState ? 'unavailable' : 'cached'} label={errorState ? 'Unavailable' : 'Curated Catalog'} />
      </div>

      {/* Search & Controls */}
      <div className="editorial-panel rounded-3xl p-5 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_200px_200px_190px] gap-3">
          <DestinationAutocomplete
            value={searchQuery}
            onChange={(raw) => {
              setSearchQuery(raw);
              setPage(1);
            }}
            onSelect={(item) => {
              setSearchQuery(item.name);
              setPage(1);
            }}
            placeholder="Search 500+ Indian & global destinations, states, attractions (e.g. Munnar, Bombay, Sikkim)..."
            inputClassName="w-full pl-10 pr-9 py-3 rounded-2xl editorial-input text-xs sm:text-sm"
          />

          <select
            value={stateFilter}
            onChange={(e) => {
              setStateFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by Indian State or Union Territory"
            className="px-3 py-3 rounded-2xl editorial-input text-xs font-semibold"
          >
            <option value="">All States & UTs ({meta.states?.length || 36})</option>
            {(meta.states || []).map((s) => (
              <option key={s.name} value={s.name}>
                {s.name} ({s.count})
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by destination category"
            className="px-3 py-3 rounded-2xl editorial-input text-xs font-semibold"
          >
            <option value="">All Categories</option>
            {(meta.categories || []).map((c) => (
              <option key={c.name} value={c.name}>
                {c.name} ({c.count})
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort destinations"
            className="px-4 py-3 rounded-2xl editorial-input text-xs font-semibold"
          >
            <option value="india_first">India-First Curated</option>
            <option value="popular">Featured Order</option>
            <option value="name">Alphabetical (A–Z)</option>
            <option value="cost_low">Daily Budget: Low to High</option>
            <option value="cost_high">Daily Budget: High to Low</option>
            <option value="rating">Traveler Reviews</option>
          </select>
        </div>

        {/* Filter Groups */}
        <div className="flex flex-wrap gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1.5 bg-[#EFEAE0] dark:bg-[#142D27]/70 p-1.5 rounded-2xl text-xs">
            <span className="text-[#6C746F] dark:text-[#CBB89E] font-semibold px-2">Budget:</span>
            {['', 'Budget', 'Mid-Range', 'Luxury'].map((b) => (
              <button
                key={b || 'all'}
                type="button"
                onClick={() => {
                  setBudgetFilter(b);
                  setPage(1);
                }}
                className={`px-3 py-1 rounded-xl text-xs font-semibold transition-colors ${
                  budgetFilter === b
                    ? 'bg-[#142D27] text-[#F6F3EB] dark:bg-[#C7754E]'
                    : 'text-[#48504B] dark:text-[#D9D2C5] hover:bg-[#FCFBF8] dark:hover:bg-[#1D2421]'
                }`}
              >
                {b === '' ? 'All' : b}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 bg-[#EFEAE0] dark:bg-[#142D27]/70 p-1.5 rounded-2xl text-xs">
            <span className="text-[#6C746F] dark:text-[#CBB89E] font-semibold px-2">Climate:</span>
            {['', 'Tropical', 'Cold', 'Temperate', 'Mediterranean', 'Desert'].map((c) => (
              <button
                key={c || 'all'}
                type="button"
                onClick={() => {
                  setClimateFilter(c);
                  setPage(1);
                }}
                className={`px-3 py-1 rounded-xl text-xs font-semibold transition-colors ${
                  climateFilter === c
                    ? 'bg-[#142D27] text-[#F6F3EB] dark:bg-[#C7754E]'
                    : 'text-[#48504B] dark:text-[#D9D2C5] hover:bg-[#FCFBF8] dark:hover:bg-[#1D2421]'
                }`}
              >
                {c === '' ? 'All' : c}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 bg-[#EFEAE0] dark:bg-[#142D27]/70 p-1.5 rounded-2xl text-xs">
            <span className="text-[#6C746F] dark:text-[#CBB89E] font-semibold px-2">Mood:</span>
            {['', 'Beach', 'Mountain', 'Cultural', 'Adventure', 'Family'].map((t) => (
              <button
                key={t || 'all'}
                type="button"
                onClick={() => {
                  setTravelTypeFilter(t);
                  setPage(1);
                }}
                className={`px-3 py-1 rounded-xl text-xs font-semibold transition-colors ${
                  travelTypeFilter === t
                    ? 'bg-[#142D27] text-[#F6F3EB] dark:bg-[#C7754E]'
                    : 'text-[#48504B] dark:text-[#D9D2C5] hover:bg-[#FCFBF8] dark:hover:bg-[#1D2421]'
                }`}
              >
                {t === '' ? 'All' : t}
              </button>
            ))}
          </div>

          {(searchQuery || stateFilter || categoryFilter || budgetFilter || climateFilter || travelTypeFilter) && (
            <button
              type="button"
              onClick={clearFilters}
              className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-[#C7754E] hover:underline"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {/* Results Grid */}
      {errorState ? (
        <DataStatePanel
          state="unavailable"
          title="Unable to load destinations"
          message="The destination service did not respond. Please verify the backend server is running."
          action={
            <button
              type="button"
              onClick={fetchDestinations}
              className="px-5 py-2.5 rounded-full bg-[#142D27] text-[#F6F3EB] text-xs font-semibold"
            >
              Retry
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {loading ? (
            Array(8).fill(0).map((_, i) => <SkeletonCard key={i} />)
          ) : destinations.length === 0 ? (
            <div className="col-span-full">
              <DataStatePanel
                state="cached"
                title="No matching destinations"
                message="Try broadening your search or clearing active climate and budget filters."
                action={
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="px-5 py-2.5 rounded-full bg-[#142D27] text-[#F6F3EB] text-xs font-semibold"
                  >
                    Clear Filters
                  </button>
                }
              />
            </div>
          ) : (
            destinations.map((dest) => (
              <DestinationCard
                key={dest.id}
                destination={dest}
                initialSaved={wishlistIds.has(dest.id)}
                onWishlistChange={(id, saved) => {
                  setWishlistIds((prev) => {
                    const next = new Set(prev);
                    saved ? next.add(id) : next.delete(id);
                    return next;
                  });
                }}
                onSelect={(d) => setSelectedDest(d)}
              />
            ))
          )}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex justify-center items-center gap-4 pt-4">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            aria-label="Previous page"
            className="p-2.5 rounded-full editorial-card text-[#171A18] dark:text-[#F6F3EB] disabled:opacity-35"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-semibold text-[#48504B] dark:text-[#CBB89E]">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            aria-label="Next page"
            className="p-2.5 rounded-full editorial-card text-[#171A18] dark:text-[#F6F3EB] disabled:opacity-35"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Destination Detail Modal */}
      {selectedDest && (
        <Modal
          isOpen={!!selectedDest}
          onClose={() => setSelectedDest(null)}
          title={selectedDest.name}
          subtitle={`${selectedDest.state ? `${selectedDest.state}, ` : ''}${selectedDest.country}`}
          maxWidth="max-w-4xl"
        >
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="h-64 rounded-2xl overflow-hidden">
                <DestinationImage
                  name={selectedDest.name}
                  country={selectedDest.country}
                  climate={selectedDest.climate}
                  src={selectedDest.image_url}
                />
              </div>
              <div className="space-y-4">
                <p className="text-xs sm:text-sm text-[#48504B] dark:text-[#D9D2C5] leading-relaxed">
                  {selectedDest.description}
                </p>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="p-3 rounded-xl bg-[#EFEAE0] dark:bg-[#142D27]">
                    <span className="text-[10px] uppercase text-[#6C746F] dark:text-[#CBB89E] block">Best Season</span>
                    <span className="font-semibold">{selectedDest.best_season}</span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#EFEAE0] dark:bg-[#142D27]">
                    <span className="text-[10px] uppercase text-[#6C746F] dark:text-[#CBB89E] block">Est. Cost / Day</span>
                    <span className="font-semibold text-[#C7754E]">
                      {formatMoney(selectedDest.avg_cost, selectedDest.base_currency || 'USD')}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#EFEAE0] dark:bg-[#142D27]">
                    <span className="text-[10px] uppercase text-[#6C746F] dark:text-[#CBB89E] block">Traveler Rating</span>
                    <span className="font-semibold flex items-center gap-1">
                      {selectedDest.avg_rating != null ? (
                        <>
                          <Star className="w-3.5 h-3.5 text-[#C7754E] fill-[#C7754E]" />
                          {selectedDest.avg_rating} ({selectedDest.review_count})
                        </>
                      ) : (
                        'No reviews yet'
                      )}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#EFEAE0] dark:bg-[#142D27]">
                    <span className="text-[10px] uppercase text-[#6C746F] dark:text-[#CBB89E] block">Climate</span>
                    <span className="font-semibold">{selectedDest.climate}</span>
                  </div>
                  {selectedDest.district && (
                    <div className="p-3 rounded-xl bg-[#EFEAE0] dark:bg-[#142D27]">
                      <span className="text-[10px] uppercase text-[#6C746F] dark:text-[#CBB89E] block">District & Category</span>
                      <span className="font-semibold">{selectedDest.district} · {selectedDest.category}</span>
                    </div>
                  )}
                  {selectedDest.nearest_airport && (
                    <div className="p-3 rounded-xl bg-[#EFEAE0] dark:bg-[#142D27]">
                      <span className="text-[10px] uppercase text-[#6C746F] dark:text-[#CBB89E] block">Nearest Airport</span>
                      <span className="font-semibold">{selectedDest.nearest_airport}</span>
                    </div>
                  )}
                </div>

                {Array.isArray(selectedDest.nearby_railway_stations) && selectedDest.nearby_railway_stations.length > 0 && (
                  <div className="p-3 rounded-xl bg-[#EFEAE0]/70 dark:bg-[#142D27]/60 text-xs">
                    <span className="text-[10px] uppercase text-[#6C746F] dark:text-[#CBB89E] block mb-1">Nearby Railway Stations</span>
                    <span className="font-medium">{selectedDest.nearby_railway_stations.join(' · ')}</span>
                  </div>
                )}
                {selectedDest.source_reference && (
                  <p className="text-[11px] text-[#6C746F] dark:text-[#CBB89E]">
                    Reference: {selectedDest.source_reference}
                  </p>
                )}

                <LiveWeatherCard
                  weather={selectedDest.weather}
                  cityLabel={selectedDest.name}
                  onRetry={async () => {
                    try {
                      const hasCoords =
                        selectedDest.latitude != null &&
                        selectedDest.longitude != null &&
                        Number.isFinite(Number(selectedDest.latitude)) &&
                        Number.isFinite(Number(selectedDest.longitude));
                      const params = hasCoords
                        ? { city: selectedDest.name, lat: selectedDest.latitude, lon: selectedDest.longitude }
                        : { city: selectedDest.name };
                      const wRes = await API.get('/weather', { params });
                      setSelectedDest((prev) => (prev ? { ...prev, weather: wRes.data } : prev));
                      setDestinations((prev) =>
                        prev.map((item) =>
                          item.id === selectedDest.id ? { ...item, weather: wRes.data } : item
                        )
                      );
                    } catch (e) {
                      setSelectedDest((prev) =>
                        prev
                          ? {
                              ...prev,
                              weather: e?.response?.data || {
                                status: 'unavailable',
                                error_type: 'network_error',
                                error: 'Unable to refresh weather.',
                              },
                            }
                          : prev
                      );
                    }
                  }}
                />
              </div>
            </div>

            <Suspense fallback={<div className="h-[220px] rounded-2xl bg-[#EFEAE0] dark:bg-[#1D2421] animate-pulse" />}>
              <MapComponent
                center={[selectedDest.latitude || 0, selectedDest.longitude || 0]}
                zoom={10}
                height="220px"
                markers={[
                  {
                    lat: selectedDest.latitude || 0,
                    lng: selectedDest.longitude || 0,
                    title: selectedDest.name,
                    subtitle: `${selectedDest.country} • ${selectedDest.climate}`,
                    image: selectedDest.image_url,
                  },
                ]}
              />
            </Suspense>

            {/* Traveler Reviews */}
            <div className="space-y-4 pt-2 border-t border-[#CBB89E]/40 dark:border-[#CBB89E]/15">
              <div className="flex items-center justify-between">
                <h4 className="font-editorial text-xl font-semibold flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#C7754E]" /> Traveler Reviews
                </h4>
                <DataStateBadge state="live" label={`${reviews.length} Reviews`} />
              </div>

              <form onSubmit={handleReviewSubmit} className="flex flex-col sm:flex-row gap-2.5">
                <select
                  value={newRating}
                  onChange={(e) => setNewRating(Number(e.target.value))}
                  aria-label="Review rating"
                  className="px-3 py-2 rounded-xl editorial-input text-xs font-semibold"
                >
                  {[5, 4, 3, 2, 1].map((r) => (
                    <option key={r} value={r}>{r} ★</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder={user ? 'Share notes from your visit...' : 'Sign in to leave a review...'}
                  className="flex-1 px-3.5 py-2 rounded-xl editorial-input text-xs"
                />
                <button
                  type="submit"
                  disabled={submittingReview || !newComment.trim()}
                  className="px-5 py-2 rounded-xl bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] text-xs font-semibold disabled:opacity-40 transition-colors"
                >
                  Post Review
                </button>
              </form>

              {loadingReviews ? (
                <p className="text-xs text-[#6C746F]">Loading reviews...</p>
              ) : reviews.length === 0 ? (
                <p className="text-xs text-[#6C746F] dark:text-[#CBB89E]">
                  No traveler reviews submitted yet for {selectedDest.name}.
                </p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {reviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="p-3 rounded-xl bg-[#EFEAE0]/70 dark:bg-[#142D27]/50 border border-[#CBB89E]/40 dark:border-[#CBB89E]/15 flex justify-between items-start gap-3 text-xs"
                    >
                      <div>
                        <div className="font-semibold flex items-center gap-2">
                          <span>{rev.username}</span>
                          <span className="text-[#C7754E]">{rev.rating} ★</span>
                          <span className="text-[10px] text-[#6C746F] dark:text-[#CBB89E]">{rev.created_at}</span>
                        </div>
                        <p className="text-[#48504B] dark:text-[#D9D2C5] mt-1">{rev.comment}</p>
                      </div>
                      {user && (user.id === rev.user_id || user.role === 'admin') && (
                        <button
                          type="button"
                          onClick={() => handleDeleteReview(rev.id)}
                          aria-label="Delete review"
                          className="p-1 text-[#6C746F] hover:text-[#C7754E]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-3 pt-3 border-t border-[#CBB89E]/40 dark:border-[#CBB89E]/15">
              <button
                type="button"
                onClick={() => {
                  const name = selectedDest.name;
                  setSelectedDest(null);
                  navigate('/itinerary', { state: { destination_name: name } });
                }}
                className="px-6 py-2.5 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] font-semibold text-xs flex items-center gap-1.5 transition-colors"
              >
                <Calendar className="w-3.5 h-3.5" /> Plan Itinerary for {selectedDest.name}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </PageTransition>
  );
};

export default ExplorerPage;
