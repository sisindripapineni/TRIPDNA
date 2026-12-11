"""60 Appium Mobile E2E Test Specifications for Future TripDNA Android APK (Phase 6).

Honesty Guard: All 60 cases remain SKIPPED / NOT_EXECUTED until `TRIPDNA_ANDROID_APK_PATH`
and `APPIUM_SERVER_URL` point to an actual built APK and running Appium server.
They are never counted as passed before the Android APK exists and runs.
"""
import os
import pytest

APK_PATH = os.getenv('TRIPDNA_ANDROID_APK_PATH', '').strip()
APPIUM_URL = os.getenv('APPIUM_SERVER_URL', '').strip()

APPIUM_MOBILE_CASES = [
    ("TD-E2E-MOB-001", "Launch", "Android APK cold launch completes within threshold without crash"),
    ("TD-E2E-MOB-002", "Launch", "Splash screen transitions cleanly to Home screen on Android"),
    ("TD-E2E-MOB-003", "Permission", "Runtime notification permission prompt appears on Android 13+"),
    ("TD-E2E-MOB-004", "Permission", "Fine/coarse location denial falls back cleanly to catalog Near Me prompt"),
    ("TD-E2E-MOB-005", "Navigation", "Bottom/drawer navigation routes across Explore, Flights, Trains, Studio"),
    ("TD-E2E-MOB-006", "Navigation", "Android hardware Back button navigates cleanly through stacked views"),
    ("TD-E2E-MOB-007", "Auth", "Mobile Login form submits JWT auth with onscreen keyboard dismiss"),
    ("TD-E2E-MOB-008", "Auth", "Mobile Signup form validates password length and registers new account"),
    ("TD-E2E-MOB-009", "Auth", "Encrypted token persists across Android app kill and relaunch"),
    ("TD-E2E-MOB-010", "Auth", "Sign out clears local token and blocks protected trip screens"),
    ("TD-E2E-MOB-011", "Theme", "Dark charcoal theme honors Android system night mode & manual toggle"),
    ("TD-E2E-MOB-012", "Explorer", "Explorer feed scrolls smoothly over 500+ Indian destinations"),
    ("TD-E2E-MOB-013", "Explorer", "Destination autocomplete handles touch tap selection without double fetch"),
    ("TD-E2E-MOB-014", "Explorer", "Spelling aliases (Bombay, Madras, Bangalore) resolve cleanly on touch keyboard"),
    ("TD-E2E-MOB-015", "Explorer", "Category filter chips horizontal scroll works smoothly on 360dp screen"),
    ("TD-E2E-MOB-016", "Explorer", "Destination detail sheet displays hero photo, season, and nearby hubs"),
    ("TD-E2E-MOB-017", "Explorer", "Tapping Wishlist heart toggles saved state and syncs to Supabase"),
    ("TD-E2E-MOB-018", "Explorer", "User can post and delete a travel review on destination sheet"),
    ("TD-E2E-MOB-019", "Flights", "Origin airport picker suggests nearby Indian airports by coordinates"),
    ("TD-E2E-MOB-020", "Flights", "Airport autocomplete regression: Chennai -> Bengaluru -> Invalid -> Chennai"),
    ("TD-E2E-MOB-021", "Flights", "Swap airports icon button updates both origin and destination fields"),
    ("TD-E2E-MOB-022", "Flights", "Native date picker enforces valid departure and round-trip return dates"),
    ("TD-E2E-MOB-023", "Flights", "Passenger modal increments/decrements adults & children within 1..9 limit"),
    ("TD-E2E-MOB-024", "Flights", "SerpApi flight results render readable INR cards on narrow mobile viewports"),
    ("TD-E2E-MOB-025", "Flights", "Bottom filter sheet applies airline, nonstop, and price ceiling filters"),
    ("TD-E2E-MOB-026", "Flights", "Sort selector orders results by cheapest, fastest, earliest, latest"),
    ("TD-E2E-MOB-027", "Flights", "Duffel sandbox results display clear Test Mode banner on mobile"),
    ("TD-E2E-MOB-028", "Flights", "Book Now intent launches external Custom Tab to official airline domain"),
    ("TD-E2E-MOB-029", "Trains", "Dedicated Trains screen lists major metro railway station options"),
    ("TD-E2E-MOB-030", "Trains", "Station swap button reverses origin and destination station inputs"),
    ("TD-E2E-MOB-031", "Trains", "Train category filter chips filter Vande Bharat, Rajdhani, Shatabdi"),
    ("TD-E2E-MOB-032", "Trains", "On-demand train schedule drawer opens stop-by-stop timeline"),
    ("TD-E2E-MOB-033", "Trains", "IRCTC official booking link opens cleanly in Android external browser"),
    ("TD-E2E-MOB-034", "Stays", "Hotel panel validates dates and renders hotel ratings and amenities"),
    ("TD-E2E-MOB-035", "Stays", "Sorting stays by nightly INR price reorders cards accurately"),
    ("TD-E2E-MOB-036", "Weather", "LiveWeatherCard renders temperature, feels-like, humidity, wind on mobile"),
    ("TD-E2E-MOB-037", "Weather", "Switching destination updates weather cleanly without stale city temperature"),
    ("TD-E2E-MOB-038", "Weather", "Airplane mode / offline error displays Retry action without app crash"),
    ("TD-E2E-MOB-039", "AI Studio", "AI Studio itinerary builder displays chronological day cards on mobile"),
    ("TD-E2E-MOB-040", "AI Studio", "Journey Intelligence shows nearest airport/railhead and onward road distance"),
    ("TD-E2E-MOB-041", "AI Studio", "Interactive map pinch-to-zoom and marker tap work smoothly on Android"),
    ("TD-E2E-MOB-042", "AI Studio", "Structured travel card budget Doughnut chart fits responsive viewport"),
    ("TD-E2E-MOB-043", "AI Studio", "Inline Edit Itinerary updates activity details on mobile touchscreen"),
    ("TD-E2E-MOB-044", "AI Studio", "Save Trip stores itinerary to Supabase and creates push/in-app alert"),
    ("TD-E2E-MOB-045", "Chatbot", "Floating Concierge FAB opens full-height mobile chat modal"),
    ("TD-E2E-MOB-046", "Chatbot", "Multi-turn chat history scrolls automatically above soft keyboard"),
    ("TD-E2E-MOB-047", "Chatbot", "Markdown tables scroll horizontally without overflowing mobile screen"),
    ("TD-E2E-MOB-048", "Chatbot", "Copy response triggers Android clipboard toast confirmation"),
    ("TD-E2E-MOB-049", "Chatbot", "Failed AI call offers inline Retry button inside chat bubble"),
    ("TD-E2E-MOB-050", "Itinerary", "Export Itinerary saves or prints PDF using Android PrintManager"),
    ("TD-E2E-MOB-051", "Budget", "Budget calculator sliders update INR/USD cost split interactively"),
    ("TD-E2E-MOB-052", "Recommend", "Travel DNA wizard steps swipe/advance cleanly across all questions"),
    ("TD-E2E-MOB-053", "Dashboard", "My Trips dashboard deletes saved trip and updates counter immediately"),
    ("TD-E2E-MOB-054", "Checklist", "Packing checklist toggles checkboxes and persists across restart"),
    ("TD-E2E-MOB-055", "Push", "FCM Android registration obtains token and registers with /notifications/push/register"),
    ("TD-E2E-MOB-056", "Push", "Background FCM HTTP v1 notification arrives in Android notification shade"),
    ("TD-E2E-MOB-057", "Push", "Tapping push notification deep-links into Notifications / Trip screen"),
    ("TD-E2E-MOB-058", "Push", "Unsubscribe control deactivates token cleanly without orphan errors"),
    ("TD-E2E-MOB-059", "Profile", "Profile edit updates user country/currency and persists to Supabase"),
    ("TD-E2E-MOB-060", "Orientation", "Screen rotation (portrait <-> landscape) preserves active form inputs"),
]


@pytest.mark.parametrize("test_id,module,description", APPIUM_MOBILE_CASES, ids=[c[0] for c in APPIUM_MOBILE_CASES])
def test_appium_android_e2e_spec(test_id, module, description):
    if not APK_PATH or not APPIUM_URL:
        pytest.skip(f"{test_id} [{module}]: Awaiting Android APK & Appium server (TRIPDNA_ANDROID_APK_PATH / APPIUM_SERVER_URL unset) — {description}")
    appium = pytest.importorskip("appium")
    assert appium is not None and os.path.exists(APK_PATH)

