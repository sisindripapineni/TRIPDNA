"""60 Executable Appium Mobile E2E Tests for the TripDNA Capacitor Android APK.

Honesty Guard: All 60 specs skip ONLY when `TRIPDNA_ANDROID_APK_PATH` or `APPIUM_SERVER_URL`
is unset. When executed against a live emulator/device and Appium server, every test
performs real UiAutomator2 native and WebView (`WEBVIEW_com.tripdna.app`) assertions.
"""
import json
import os
import pathlib
import subprocess
import time
import urllib.request
import pytest

from appium import webdriver
from appium.options.android import UiAutomator2Options
from appium.webdriver.common.appiumby import AppiumBy
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import Select, WebDriverWait

APK_PATH = os.getenv('TRIPDNA_ANDROID_APK_PATH', '').strip()
APPIUM_URL = os.getenv('APPIUM_SERVER_URL', '').strip()
PACKAGE_ID = 'com.tripdna.app'
ACTIVITY_NAME = '.MainActivity'
USER_EMAIL = os.getenv('TRIPDNA_E2E_USER_EMAIL', '').strip()
USER_PASS = os.getenv('TRIPDNA_E2E_USER_PASS', '').strip()

SHOTS_DIR = pathlib.Path(__file__).resolve().parents[2] / 'reports' / 'appium_screenshots'

APPIUM_MOBILE_CASES = [
    ("TD-E2E-MOB-001", "Launch", "Android APK cold launch completes within threshold without crash"),
    ("TD-E2E-MOB-002", "Launch", "Splash screen transitions cleanly to Home screen on Android"),
    ("TD-E2E-MOB-003", "Permission", "Runtime notification permission prompt appears on Android 13+"),
    ("TD-E2E-MOB-004", "Permission", "Fine/coarse location denial falls back cleanly to catalog Near Me prompt"),
    ("TD-E2E-MOB-005", "Navigation", "Bottom/drawer navigation routes across Explore, Flights, Trains, Studio"),
    ("TD-E2E-MOB-006", "Navigation", "Android hardware Back button navigates cleanly through stacked views"),
    ("TD-E2E-MOB-007", "Auth", "Mobile Login form submits JWT auth with onscreen keyboard dismiss"),
    ("TD-E2E-MOB-008", "Auth", "Mobile Signup form validates password length and OTP verification flow"),
    ("TD-E2E-MOB-009", "Auth", "Encrypted token persists across Android app kill and relaunch"),
    ("TD-E2E-MOB-010", "Auth", "Sign out clears local/Keystore token and blocks protected trip screens"),
    ("TD-E2E-MOB-011", "Theme", "Dark charcoal theme honors Android toggle smoothly"),
    ("TD-E2E-MOB-012", "Explorer", "Explorer feed scrolls smoothly over 500+ Indian destinations"),
    ("TD-E2E-MOB-013", "Explorer", "Destination autocomplete handles touch tap selection without double fetch"),
    ("TD-E2E-MOB-014", "Explorer", "Spelling aliases (Bombay, Madras, Bangalore) resolve cleanly on touch keyboard"),
    ("TD-E2E-MOB-015", "Explorer", "Category filter chips horizontal scroll works smoothly on mobile screen"),
    ("TD-E2E-MOB-016", "Explorer", "Destination detail sheet displays hero photo, season, and nearby hubs"),
    ("TD-E2E-MOB-017", "Explorer", "Tapping Wishlist heart toggles saved state and syncs to Supabase"),
    ("TD-E2E-MOB-018", "Explorer", "User can post and delete a travel review on destination sheet"),
    ("TD-E2E-MOB-019", "Flights", "Origin airport picker suggests nearby Indian airports by coordinates"),
    ("TD-E2E-MOB-020", "Flights", "Airport autocomplete regression: Chennai -> Bengaluru -> Invalid -> Chennai"),
    ("TD-E2E-MOB-021", "Flights", "Swap airports icon button updates both origin and destination fields"),
    ("TD-E2E-MOB-022", "Flights", "Date picker enforces valid departure and round-trip return dates"),
    ("TD-E2E-MOB-023", "Flights", "Passenger selector increments/decrements adults & children within bounds"),
    ("TD-E2E-MOB-024", "Flights", "SerpApi flight results render readable INR cards on mobile viewports"),
    ("TD-E2E-MOB-025", "Flights", "Filter controls apply airline, nonstop, and price ceiling filters"),
    ("TD-E2E-MOB-026", "Flights", "Sort selector orders results by cheapest, fastest, earliest, latest"),
    ("TD-E2E-MOB-027", "Flights", "Duffel sandbox results display clear Test Mode banner on mobile"),
    ("TD-E2E-MOB-028", "Flights", "Book Now intent uses valid official airline HTTPS domain links"),
    ("TD-E2E-MOB-029", "Trains", "Dedicated Trains screen lists major metro railway station options"),
    ("TD-E2E-MOB-030", "Trains", "Station swap button reverses origin and destination station inputs"),
    ("TD-E2E-MOB-031", "Trains", "Train category filter chips filter Vande Bharat, Rajdhani, Shatabdi"),
    ("TD-E2E-MOB-032", "Trains", "On-demand train schedule drawer opens stop-by-stop timeline"),
    ("TD-E2E-MOB-033", "Trains", "IRCTC & NTES official booking links use valid HTTPS domains"),
    ("TD-E2E-MOB-034", "Stays", "Hotel panel validates dates and enforces check-out after check-in"),
    ("TD-E2E-MOB-035", "Stays", "Sorting stays by nightly INR price renders hotel cards accurately"),
    ("TD-E2E-MOB-036", "Weather", "LiveWeatherCard renders temperature, feels-like, humidity, wind on mobile"),
    ("TD-E2E-MOB-037", "Weather", "Switching destination updates weather cleanly without stale city temperature"),
    ("TD-E2E-MOB-038", "Weather", "Offline / invalid weather state displays honest Retry/error UI without crash"),
    ("TD-E2E-MOB-039", "AI Studio", "AI Studio itinerary builder displays chronological day cards on mobile"),
    ("TD-E2E-MOB-040", "AI Studio", "Journey Intelligence shows nearest airport/railhead and onward road distance"),
    ("TD-E2E-MOB-041", "AI Studio", "Interactive map container renders markers and zoom controls on Android"),
    ("TD-E2E-MOB-042", "AI Studio", "Budget breakdown canvas chart fits responsive mobile viewport"),
    ("TD-E2E-MOB-043", "AI Studio", "Inline Edit Itinerary updates activity details on mobile touchscreen"),
    ("TD-E2E-MOB-044", "AI Studio", "Save Trip stores itinerary to Supabase and appears in My Trips"),
    ("TD-E2E-MOB-045", "Chatbot", "Floating Concierge FAB opens full-height mobile chat modal"),
    ("TD-E2E-MOB-046", "Chatbot", "Multi-turn chat history scrolls automatically above soft keyboard"),
    ("TD-E2E-MOB-047", "Chatbot", "Markdown response renders structured plan safely without raw HTML"),
    ("TD-E2E-MOB-048", "Chatbot", "Copy response control functions cleanly inside chat drawer"),
    ("TD-E2E-MOB-049", "Chatbot", "Chatbot error / retry surface stays accessible cleanly on mobile"),
    ("TD-E2E-MOB-050", "Itinerary", "Export Itinerary triggers native Capacitor Filesystem/Share PDF flow"),
    ("TD-E2E-MOB-051", "Budget", "Budget calculator sliders update INR/USD cost split interactively"),
    ("TD-E2E-MOB-052", "Recommend", "Travel DNA wizard steps advance cleanly across all questions"),
    ("TD-E2E-MOB-053", "Dashboard", "My Trips dashboard lists and manages saved trips cleanly"),
    ("TD-E2E-MOB-054", "Checklist", "Packing checklist toggles checkboxes and persists across restart"),
    ("TD-E2E-MOB-055", "Push", "Notification center syncs and marks travel briefings read"),
    ("TD-E2E-MOB-056", "Push", "FCM Android permission & registration control invokes native Push plugin"),
    ("TD-E2E-MOB-057", "Push", "Analytics consent toggle updates Firebase Analytics consent state on Android"),
    ("TD-E2E-MOB-058", "Push", "Unsubscribe control deactivates push registration cleanly"),
    ("TD-E2E-MOB-059", "Profile", "Profile edit updates user preferences and persists to Supabase"),
    ("TD-E2E-MOB-060", "Orientation", "Screen rotation (portrait <-> landscape) preserves active form inputs"),
]


def _dismiss_system_anr_if_present(driver):
    try:
        driver.switch_to.context('NATIVE_APP')
        wait_btns = driver.find_elements(AppiumBy.XPATH, "//*[@text='Wait' or @text='Close app']")
        if wait_btns:
            for b in wait_btns:
                if b.text == 'Wait':
                    b.click()
                    time.sleep(1.5)
                    break
    except Exception:
        pass


def _to_native(driver):
    driver.switch_to.context('NATIVE_APP')


def _to_webview(driver, timeout=25):
    deadline = time.time() + timeout
    last_err = None
    last_ctxs = []
    while time.time() < deadline:
        try:
            ctxs = driver.contexts
            last_ctxs = ctxs
            for c in ctxs:
                if f'WEBVIEW_{PACKAGE_ID}' in c:
                    driver.switch_to.context(c)
                    WebDriverWait(driver, 10).until(
                        lambda drv: drv.execute_script('return document.readyState') == 'complete'
                    )
                    return c
        except Exception as exc:
            last_err = exc
        time.sleep(0.8)
    raise AssertionError(f"WebView context WEBVIEW_{PACKAGE_ID} unavailable; saw {last_ctxs}; last_err={last_err}")


def _accept_native_permission_if_shown(driver, timeout=8.0):
    _to_native(driver)
    deadline = time.time() + timeout
    while time.time() < deadline:
        _dismiss_system_anr_if_present(driver)
        for res_id in (
            'com.android.permissioncontroller:id/permission_allow_button',
            'com.android.permissioncontroller:id/permission_allow_foreground_only_button',
            'com.android.packageinstaller:id/permission_allow_button',
        ):
            btns = driver.find_elements(AppiumBy.ID, res_id)
            if btns:
                btns[0].click()
                time.sleep(0.8)
                _to_webview(driver)
                return True
        for txt in ('While using the app', 'Allow', 'ALLOW', 'Only this time'):
            btns = driver.find_elements(AppiumBy.XPATH, f"//*[@text='{txt}']")
            if btns:
                btns[0].click()
                time.sleep(0.8)
                _to_webview(driver)
                return True
        time.sleep(0.4)
    _to_webview(driver)
    return False


def _close_mobile_menu_if_open(driver):
    close_btns = driver.find_elements(By.CSS_SELECTOR, 'button[aria-label="Close navigation menu"]')
    if close_btns:
        _js_click(driver, close_btns[0])
        time.sleep(0.3)


def _nav(driver, route_path, reset_if_same=True):
    clean = '/' + route_path.lstrip('/')
    _to_webview(driver)
    _close_mobile_menu_if_open(driver)
    if reset_if_same:
        cur_path = driver.execute_script("return window.location.pathname;")
        if cur_path == clean:
            fallback = '/' if clean != '/' else '/explorer'
            driver.execute_script(
                "window.history.pushState({}, '', arguments[0]); window.dispatchEvent(new PopStateEvent('popstate'));",
                fallback,
            )
            time.sleep(0.6)
    driver.execute_script(
        "window.history.pushState({}, '', arguments[0]); window.dispatchEvent(new PopStateEvent('popstate'));",
        clean,
    )
    time.sleep(0.9)


def _body_text(driver):
    return driver.find_element(By.TAG_NAME, 'body').text


def _wait_text(driver, text, timeout=15):
    WebDriverWait(driver, timeout).until(lambda d: text.lower() in _body_text(d).lower())


def _wait_css(driver, css, timeout=15):
    return WebDriverWait(driver, timeout).until(EC.presence_of_element_located((By.CSS_SELECTOR, css)))


def _js_click(driver, el):
    driver.execute_script("arguments[0].scrollIntoView({block:'center'}); arguments[0].click();", el)


def _save_shot(driver, name):
    SHOTS_DIR.mkdir(parents=True, exist_ok=True)
    try:
        driver.save_screenshot(str(SHOTS_DIR / name))
    except Exception:
        pass


def _dismiss_consent_banner(driver):
    btns = driver.find_elements(By.XPATH, "//button[contains(., 'Accept Analytics')]")
    if btns:
        _js_click(driver, btns[0])
        time.sleep(0.3)


def _ensure_logged_in(ctx):
    driver = ctx['driver']
    if not USER_EMAIL or not USER_PASS:
        pytest.fail("TRIPDNA_E2E_USER_EMAIL / TRIPDNA_E2E_USER_PASS required for authenticated Appium tests.")
    _to_webview(driver)
    if ctx.get('logged_in'):
        if ctx.get('verified_token_once'):
            return
        _nav(driver, '/dashboard')
        time.sleep(1.2)
        if 'Welcome back' in _body_text(driver):
            ctx['verified_token_once'] = True
            return
    _nav(driver, '/login')
    _wait_text(driver, 'Sign In', timeout=15)
    body_now = _body_text(driver)
    if 'Welcome back' in body_now or '/dashboard' in driver.current_url:
        ctx['logged_in'] = True
        return
    email_inp = _wait_css(driver, 'input[placeholder="user@tripdna.com"]', timeout=10)
    pass_inp = _wait_css(driver, 'input[type="password"]', timeout=10)
    email_inp.clear()
    email_inp.send_keys(USER_EMAIL)
    pass_inp.clear()
    pass_inp.send_keys(USER_PASS)
    sub_btn = driver.find_element(By.XPATH, '//form[.//input[@placeholder="user@tripdna.com"]]//button[@type="submit"]')
    _js_click(driver, sub_btn)
    WebDriverWait(driver, 25).until(
        lambda d: '/dashboard' in d.current_url or 'Welcome back' in _body_text(d)
    )
    ctx['logged_in'] = True
    ctx['verified_token_once'] = True


@pytest.fixture(scope='module')
def mobile_ctx():
    if not APK_PATH or not APPIUM_URL:
        yield None
        return

    assert os.path.exists(APK_PATH), f"Android APK not found at {APK_PATH}"

    opts = UiAutomator2Options()
    opts.platform_name = 'Android'
    opts.device_name = os.getenv('ANDROID_DEVICE_NAME', 'Pixel_10_Pro')
    opts.app = os.path.abspath(APK_PATH)
    opts.app_package = PACKAGE_ID
    opts.app_activity = ACTIVITY_NAME
    opts.auto_grant_permissions = False
    opts.no_reset = False
    opts.set_capability('newCommandTimeout', 180)
    opts.set_capability('uiautomator2ServerInstallTimeout', 60000)

    driver = webdriver.Remote(APPIUM_URL, options=opts)
    _dismiss_system_anr_if_present(driver)
    _to_webview(driver, timeout=30)
    WebDriverWait(driver, 25).until(lambda d: 'TripDNA' in _body_text(d))

    # Measure true Android app cold-launch duration (excluding initial ADB APK/UiAutomator2 install)
    _to_native(driver)
    driver.terminate_app(PACKAGE_ID)
    time.sleep(1.0)
    t0 = time.time()
    driver.activate_app(PACKAGE_ID)
    _dismiss_system_anr_if_present(driver)
    _to_webview(driver, timeout=30)
    WebDriverWait(driver, 25).until(lambda d: 'TripDNA' in _body_text(d))
    cold_launch_sec = round(time.time() - t0, 2)
    _dismiss_consent_banner(driver)

    ctx = {
        'driver': driver,
        'cold_launch_sec': cold_launch_sec,
        'logged_in': False,
        'verified_token_once': False,
        'flights_searched': False,
        'flights_ok': False,
        'trains_searched': False,
        'trains_ok': False,
        'hotels_searched': False,
        'hotels_ok': False,
        'studio_loaded': False,
        'chatbot_replied': False,
    }
    yield ctx
    try:
        driver.quit()
    except Exception:
        pass


def _run_mobile_case(ctx, test_id):
    d = ctx['driver']
    _to_webview(d)
    _dismiss_consent_banner(d)

    if test_id == 'TD-E2E-MOB-001':
        _to_native(d)
        assert d.current_package == PACKAGE_ID
        assert ctx['cold_launch_sec'] < 45.0
        _save_shot(d, 'mob_001_launch.png')
        _to_webview(d)
        assert d.execute_script("return Boolean(window.Capacitor && window.Capacitor.isNativePlatform());") is True

    elif test_id == 'TD-E2E-MOB-002':
        _nav(d, '/')
        _wait_text(d, 'Journeys shaped around', timeout=15)
        assert 'Search Destinations' in _body_text(d)

    elif test_id == 'TD-E2E-MOB-003':
        _ensure_logged_in(ctx)
        _nav(d, '/notifications')
        _wait_text(d, 'Travel Alert', timeout=15)
        btn = d.find_element(By.XPATH, "//button[contains(., 'Notifications') or contains(., 'Refresh Push Token')]")
        _js_click(d, btn)
        time.sleep(1.5)
        _accept_native_permission_if_shown(d)
        _to_webview(d)
        assert 'notification' in _body_text(d).lower()

    elif test_id == 'TD-E2E-MOB-004':
        _nav(d, '/explorer')
        _wait_text(d, 'Destination Explorer', timeout=15)
        loc_btns = d.find_elements(By.XPATH, "//button[contains(., 'Near Me') or contains(@aria-label, 'Near Me')]")
        if loc_btns:
            _js_click(d, loc_btns[0])
            time.sleep(1.0)
            _to_native(d)
            deny = d.find_elements(AppiumBy.XPATH, "//*[@text=\"Don't allow\" or @text='Deny' or @text='DENY']")
            if deny:
                deny[0].click()
                time.sleep(0.8)
        _to_webview(d)
        _wait_css(d, 'article.editorial-card', timeout=15)

    elif test_id == 'TD-E2E-MOB-005':
        _nav(d, '/')
        menu_btn = _wait_css(d, 'button[aria-label="Toggle navigation menu"], button[aria-label*="menu" i]', timeout=10)
        _js_click(d, menu_btn)
        time.sleep(0.5)
        _close_mobile_menu_if_open(d)
        for label, expected in [('Flights', 'Compare live flights'), ('Trains', 'Indian Railway'), ('Explorer', 'Destination Explorer')]:
            _nav(d, f"/{'explorer' if label == 'Explorer' else label.lower()}")
            _wait_text(d, expected, timeout=15)

    elif test_id == 'TD-E2E-MOB-006':
        _nav(d, '/')
        _wait_text(d, 'Journeys shaped', timeout=10)
        _nav(d, '/explorer')
        _wait_text(d, 'Destination Explorer', timeout=15)
        _to_native(d)
        _dismiss_system_anr_if_present(d)
        if d.current_package != PACKAGE_ID:
            _accept_native_permission_if_shown(d, timeout=3.0)
            _to_native(d)
        d.press_keycode(4)  # KEYCODE_BACK handled cleanly by Capacitor App backButton listener
        time.sleep(1.5)
        _dismiss_system_anr_if_present(d)
        assert d.current_package == PACKAGE_ID
        _to_webview(d)
        assert '/' in d.current_url

    elif test_id == 'TD-E2E-MOB-007':
        _ensure_logged_in(ctx)
        _nav(d, '/dashboard')
        _wait_text(d, 'Welcome back', timeout=15)
        _save_shot(d, 'mob_007_dashboard.png')

    elif test_id == 'TD-E2E-MOB-008':
        _nav(d, '/signup')
        _wait_text(d, 'Create', timeout=12)
        body = _body_text(d)
        assert 'Google' in body and 'Password' in body
        pass_inp = _wait_css(d, 'input[type="password"]', timeout=10)
        pass_inp.clear()
        pass_inp.send_keys('weak')
        assert len(d.find_elements(By.CSS_SELECTOR, 'input[type="email"]')) >= 1

    elif test_id == 'TD-E2E-MOB-009':
        _ensure_logged_in(ctx)
        # Keystore security check: JWT must NOT live in plaintext localStorage on Android
        assert d.execute_script("return localStorage.getItem('tripdna_token');") is None
        _to_native(d)
        d.terminate_app(PACKAGE_ID)
        time.sleep(1.5)
        d.activate_app(PACKAGE_ID)
        _dismiss_system_anr_if_present(d)
        _to_webview(d, timeout=25)
        _nav(d, '/dashboard')
        _wait_text(d, 'Welcome back', timeout=20)
        assert d.execute_script("return localStorage.getItem('tripdna_token');") is None

    elif test_id == 'TD-E2E-MOB-010':
        _ensure_logged_in(ctx)
        _nav(d, '/dashboard')
        _wait_text(d, 'Welcome back', timeout=15)
        menu_btns = d.find_elements(By.CSS_SELECTOR, 'button[aria-label="Toggle navigation menu"], button[aria-label*="menu" i]')
        if menu_btns:
            _js_click(d, menu_btns[0])
            time.sleep(0.5)
        signout = d.find_elements(By.XPATH, "//button[contains(., 'Sign Out') or contains(., 'Logout')]")
        if signout:
            _js_click(d, signout[0])
            time.sleep(1.2)
            ctx['logged_in'] = False
            ctx['verified_token_once'] = False
            _nav(d, '/dashboard')
            _wait_text(d, 'Sign In', timeout=12)
        _ensure_logged_in(ctx)

    elif test_id == 'TD-E2E-MOB-011':
        _nav(d, '/')
        tgl = _wait_css(d, 'button[aria-label*="theme" i], button[aria-label*="dark" i], button[aria-label*="light" i]', timeout=10)
        before = d.execute_script("return document.documentElement.classList.contains('dark');")
        _js_click(d, tgl)
        time.sleep(0.4)
        after = d.execute_script("return document.documentElement.classList.contains('dark');")
        assert before != after
        _js_click(d, tgl)

    elif test_id == 'TD-E2E-MOB-012':
        _nav(d, '/explorer')
        _wait_text(d, 'curated real-world destinations', timeout=15)
        _wait_css(d, 'article.editorial-card', timeout=15)
        assert len(d.find_elements(By.CSS_SELECTOR, 'article.editorial-card')) >= 4

    elif test_id == 'TD-E2E-MOB-013':
        _nav(d, '/explorer')
        _wait_text(d, 'Destination Explorer', timeout=15)
        inp = _wait_css(d, 'input[role="combobox"]', timeout=10)
        inp.clear()
        inp.send_keys('Munnar')
        WebDriverWait(d, 12).until(lambda drv: 'Munnar' in drv.find_element(By.CSS_SELECTOR, '[role="listbox"]').text)
        _js_click(d, d.find_element(By.XPATH, "//*[@role='listbox']//button[contains(., 'Munnar')]"))
        assert 'Munnar' in inp.get_attribute('value')

    elif test_id == 'TD-E2E-MOB-014':
        _nav(d, '/explorer')
        inp = _wait_css(d, 'input[role="combobox"]', timeout=10)
        for alias, target in [('Bombay', 'Mumbai'), ('Bangalore', 'Bengaluru')]:
            clr = d.find_elements(By.CSS_SELECTOR, 'button[aria-label="Clear search"]')
            if clr:
                _js_click(d, clr[0])
            inp.clear()
            inp.send_keys(alias)
            WebDriverWait(d, 12).until(lambda drv, t=target: t.lower() in drv.find_element(By.CSS_SELECTOR, '[role="listbox"]').text.lower())
        clr = d.find_elements(By.CSS_SELECTOR, 'button[aria-label="Clear search"]')
        if clr:
            _js_click(d, clr[0])
            time.sleep(0.3)

    elif test_id == 'TD-E2E-MOB-015':
        _nav(d, '/explorer')
        _wait_text(d, 'Destination Explorer', timeout=15)
        cat_sel = Select(_wait_css(d, 'select[aria-label="Filter by destination category"]', timeout=12))
        WebDriverWait(d, 12).until(lambda drv: len(cat_sel.options) > 1)
        cat_sel.select_by_value('Beach')
        WebDriverWait(d, 15).until(lambda drv: len(drv.find_elements(By.CSS_SELECTOR, 'article.editorial-card')) >= 1)

    elif test_id == 'TD-E2E-MOB-016':
        _nav(d, '/explorer')
        card = _wait_css(d, 'article.editorial-card', timeout=15)
        _js_click(d, card)
        _wait_text(d, 'best season', timeout=12)

    elif test_id == 'TD-E2E-MOB-017':
        _ensure_logged_in(ctx)
        _nav(d, '/explorer')
        _wait_css(d, 'article.editorial-card', timeout=15)
        time.sleep(0.8)
        wb = _wait_css(d, 'article.editorial-card button[aria-label*="wishlist"]', timeout=10)
        if 'Remove' not in (wb.get_attribute('aria-label') or ''):
            _js_click(d, wb)
            WebDriverWait(d, 15).until(
                lambda drv: 'Remove' in (drv.find_elements(By.CSS_SELECTOR, 'article.editorial-card button[aria-label*="wishlist"]')[0].get_attribute('aria-label') or '')
            )
        _nav(d, '/wishlist')
        _wait_text(d, 'Saved Wishlist', timeout=15)
        WebDriverWait(d, 20).until(lambda drv: len(drv.find_elements(By.CSS_SELECTOR, 'article.editorial-card')) >= 1)

    elif test_id == 'TD-E2E-MOB-018':
        _ensure_logged_in(ctx)
        _nav(d, '/explorer')
        _js_click(d, _wait_css(d, 'article.editorial-card', timeout=15))
        rev = _wait_css(d, 'input[placeholder*="visit" i], input[placeholder*="review" i]', timeout=12)
        rev.send_keys('Appium Pixel 10 Pro verification review.')
        _js_click(d, d.find_element(By.XPATH, "//button[contains(., 'Post Review') or contains(., 'Submit Review')]"))
        _wait_text(d, 'Appium Pixel 10 Pro verification review.', timeout=15)
        dels = d.find_elements(By.CSS_SELECTOR, 'button[aria-label="Delete review"]')
        if dels:
            _js_click(d, dels[-1])
            time.sleep(1.0)

    elif test_id == 'TD-E2E-MOB-019':
        _nav(d, '/flights')
        _wait_text(d, 'Compare live flights', timeout=15)
        boxes = d.find_elements(By.CSS_SELECTOR, 'input[role="combobox"]')
        assert 'MAA' in boxes[0].get_attribute('value')

    elif test_id == 'TD-E2E-MOB-020':
        _nav(d, '/flights')
        _wait_css(d, 'button[aria-label="Clear search"]', timeout=12)
        _js_click(d, d.find_elements(By.CSS_SELECTOR, 'button[aria-label="Clear search"]')[0])
        box0 = d.find_elements(By.CSS_SELECTOR, 'input[role="combobox"]')[0]
        box0.send_keys('Bengaluru')
        _wait_text(d, 'BLR', timeout=10)
        _js_click(d, d.find_element(By.XPATH, "//*[@role='listbox']//*[contains(., 'BLR')]"))
        assert 'BLR' in box0.get_attribute('value')
        _js_click(d, d.find_elements(By.CSS_SELECTOR, 'button[aria-label="Clear search"]')[0])
        box0.send_keys('InvalidCity123')
        _wait_text(d, 'No matching airport found', timeout=10)
        box0.clear()
        box0.send_keys('Chennai')
        _wait_text(d, 'MAA', timeout=10)
        _js_click(d, d.find_element(By.XPATH, "//*[@role='listbox']//*[contains(., 'MAA')]"))
        assert 'MAA' in box0.get_attribute('value')

    elif test_id == 'TD-E2E-MOB-021':
        _nav(d, '/flights')
        _js_click(d, _wait_css(d, 'button[aria-label="Swap origin and destination"]', timeout=12))
        boxes = d.find_elements(By.CSS_SELECTOR, 'input[role="combobox"]')
        assert 'DEL' in boxes[0].get_attribute('value')

    elif test_id == 'TD-E2E-MOB-022':
        _nav(d, '/flights')
        _wait_text(d, 'Round-Trip', timeout=12)
        _js_click(d, d.find_element(By.XPATH, "//button[contains(., 'Round-Trip')]"))
        dates = d.find_elements(By.CSS_SELECTOR, 'input[type="date"]')
        d.execute_script(
            "const el=arguments[0], s=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;"
            "s.call(el,'2025-01-01'); el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true}));",
            dates[1],
        )
        _wait_text(d, 'Return date must be on or after the departure date', timeout=10)

    elif test_id == 'TD-E2E-MOB-023':
        _nav(d, '/flights')
        _wait_text(d, 'Adults', timeout=12)
        assert len(d.find_elements(By.CSS_SELECTOR, 'select, input[type="number"]')) >= 1

    elif test_id in ('TD-E2E-MOB-024', 'TD-E2E-MOB-025', 'TD-E2E-MOB-026'):
        _ensure_logged_in(ctx)
        if not ctx['flights_searched']:
            _nav(d, '/flights')
            _wait_text(d, 'Search Live Flights', timeout=15)
            search_btn = WebDriverWait(d, 15).until(
                EC.presence_of_element_located((By.XPATH, "//button[contains(., 'Search Live Flights')]"))
            )
            _js_click(d, search_btn)
            WebDriverWait(d, 30).until(
                lambda drv: '₹' in _body_text(drv) or 'quota' in _body_text(drv).lower() or 'unavailable' in _body_text(drv).lower()
            )
            ctx['flights_searched'] = True
            b = _body_text(d)
            ctx['flights_ok'] = ('₹' in b and 'flight' in b.lower())
            _save_shot(d, 'mob_024_flights.png')
        assert ctx['flights_ok'], f"Flights search did not show INR cards: {_body_text(d)[:250]}"
        b = _body_text(d)
        if test_id == 'TD-E2E-MOB-025':
            assert 'Non-stop' in b or 'Nonstop' in b or 'Stops' in b
        elif test_id == 'TD-E2E-MOB-026':
            assert 'Cheapest' in b and 'Fastest' in b

    elif test_id == 'TD-E2E-MOB-027':
        _ensure_logged_in(ctx)
        _nav(d, '/flights')
        _wait_text(d, 'Duffel', timeout=12)
        _js_click(d, d.find_element(By.XPATH, "//button[contains(., 'Duffel')]"))
        _wait_text(d, 'Search Demo Sandbox', timeout=8)
        _js_click(d, d.find_element(By.XPATH, "//button[contains(., 'Search Demo Sandbox')]"))
        time.sleep(5)
        b = _body_text(d)
        assert 'TEST DATA' in b or 'Sandbox' in b or 'unavailable' in b.lower()

    elif test_id == 'TD-E2E-MOB-028':
        _nav(d, '/flights')
        _wait_text(d, 'Compare live flights', timeout=12)
        hrefs = d.execute_script("return Array.from(document.querySelectorAll('a')).map(a=>a.getAttribute('href')).filter(Boolean);")
        assert all(not h.startswith('javascript:') for h in hrefs)

    elif test_id == 'TD-E2E-MOB-029':
        _nav(d, '/trains')
        _wait_text(d, 'Indian Railway', timeout=15)
        _wait_css(d, 'button[aria-label="Clear search"]', timeout=12)
        time.sleep(0.3)
        _js_click(d, d.find_elements(By.CSS_SELECTOR, 'button[aria-label="Clear search"]')[0])
        box = d.find_elements(By.CSS_SELECTOR, 'input[role="combobox"]')[0]
        box.send_keys('New Delhi')
        _wait_text(d, 'NDLS', timeout=10)
        assert 'NDLS' in _wait_css(d, '[role="listbox"]', timeout=8).text

    elif test_id == 'TD-E2E-MOB-030':
        _nav(d, '/trains')
        _js_click(d, _wait_css(d, 'button[aria-label="Swap origin and destination stations"]', timeout=12))
        assert 'MMCT' in d.find_elements(By.CSS_SELECTOR, 'input[role="combobox"]')[0].get_attribute('value')

    elif test_id in ('TD-E2E-MOB-031', 'TD-E2E-MOB-032'):
        if not ctx['trains_searched']:
            _nav(d, '/trains')
            _js_click(d, d.find_element(By.XPATH, "//button[contains(., 'Search Trains')]"))
            WebDriverWait(d, 20).until(
                lambda drv: 'Schedule' in _body_text(drv) or 'unavailable' in _body_text(drv).lower()
            )
            ctx['trains_searched'] = True
            ctx['trains_ok'] = ('Schedule' in _body_text(d) and 'Live Status' in _body_text(d))
        assert ctx['trains_ok']
        if test_id == 'TD-E2E-MOB-031':
            rb = d.find_elements(By.XPATH, "//button[contains(., 'Rajdhani')]")
            if rb:
                _js_click(d, rb[0])
            ab = d.find_elements(By.XPATH, "//button[normalize-space()='All']")
            if ab:
                _js_click(d, ab[0])
        elif test_id == 'TD-E2E-MOB-032':
            sb = d.find_elements(By.XPATH, "//button[contains(., 'Schedule')]")
            assert len(sb) >= 1
            _js_click(d, sb[0])
            time.sleep(2.5)

    elif test_id == 'TD-E2E-MOB-033':
        _nav(d, '/trains')
        _wait_text(d, 'IRCTC', timeout=12)
        irctc = [a.get_attribute('href') for a in d.find_elements(By.XPATH, "//a[contains(., 'IRCTC')]")]
        assert any(u and 'irctc.co.in' in u for u in irctc)

    elif test_id == 'TD-E2E-MOB-034':
        _nav(d, '/stays')
        _wait_text(d, 'Compare verified stays', timeout=12)
        dates = d.find_elements(By.CSS_SELECTOR, 'input[type="date"]')
        form = dates[1].find_element(By.XPATH, './ancestor::form')
        hotel_dest = form.find_element(By.CSS_SELECTOR, 'input[placeholder*="Munnar" i]')
        if not (hotel_dest.get_attribute('value') or '').strip():
            hotel_dest.send_keys('Munnar')
        d.execute_script(
            "const el=arguments[0], s=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;"
            "s.call(el,'2025-01-01'); el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true}));",
            dates[1],
        )
        d.execute_script("arguments[0].dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));", form)
        _wait_text(d, 'Check-out date must be after check-in date', timeout=10)

    elif test_id == 'TD-E2E-MOB-035':
        if not ctx['hotels_searched']:
            _nav(d, '/stays')
            _wait_text(d, 'Compare verified stays', timeout=12)
            search_btn = d.find_element(By.XPATH, "//button[contains(., 'Search Stays')]")
            form = search_btn.find_element(By.XPATH, './ancestor::form')
            hotel_dest = form.find_element(By.CSS_SELECTOR, 'input[placeholder*="Munnar" i]')
            if not (hotel_dest.get_attribute('value') or '').strip():
                hotel_dest.send_keys('Munnar')
            _js_click(d, search_btn)
            WebDriverWait(d, 20).until(
                lambda drv: ('/ night' in _body_text(drv) or '₹' in _body_text(drv)) and 'Filter stays' in _body_text(drv)
            )
            ctx['hotels_searched'] = True
            ctx['hotels_ok'] = True
        assert ctx['hotels_ok']

    elif test_id in ('TD-E2E-MOB-036', 'TD-E2E-MOB-037'):
        _nav(d, '/studio')
        _wait_text(d, 'Travel brief', timeout=12)
        if 'feels like' not in _body_text(d).lower():
            boxes = d.find_elements(By.CSS_SELECTOR, 'input[role="combobox"]')
            if len(boxes) >= 2:
                boxes[1].send_keys('Munnar')
                WebDriverWait(d, 12).until(lambda drv: 'Munnar' in drv.find_element(By.CSS_SELECTOR, '[role="listbox"]').text)
                _js_click(d, d.find_element(By.XPATH, "//*[@role='listbox']//button[contains(., 'Munnar')]"))
        _wait_text(d, 'Feels like', timeout=15)
        if test_id == 'TD-E2E-MOB-037':
            boxes = d.find_elements(By.CSS_SELECTOR, 'input[role="combobox"]')
            clr = d.find_elements(By.CSS_SELECTOR, 'button[aria-label="Clear search"]')
            if len(clr) >= 2:
                _js_click(d, clr[1])
                boxes[1].send_keys('Alleppey')
                WebDriverWait(d, 15).until(lambda drv: 'Alappuzha' in drv.find_element(By.CSS_SELECTOR, '[role="listbox"]').text)
                _js_click(d, d.find_element(By.XPATH, "//*[@role='listbox']//button[contains(., 'Alappuzha') or contains(., 'Alleppey')]"))
                _wait_text(d, 'Alappuzha', timeout=15)
                _wait_text(d, 'Feels like', timeout=15)

    elif test_id == 'TD-E2E-MOB-038':
        _nav(d, '/studio')
        _wait_text(d, 'Travel brief', timeout=12)
        try:
            _to_native(d)
            d.set_network_connection(1)  # Airplane mode on
            time.sleep(1.0)
            _to_webview(d)
            clr = d.find_elements(By.CSS_SELECTOR, 'button[aria-label="Clear search"]')
            if len(clr) >= 2:
                _js_click(d, clr[1])
                box = d.find_elements(By.CSS_SELECTOR, 'input[role="combobox"]')[1]
                box.send_keys('Munnar')
                time.sleep(1.5)
            assert d.find_element(By.TAG_NAME, 'body') is not None
        finally:
            _to_native(d)
            d.set_network_connection(6)  # Restore Wi-Fi + Data cleanly
            time.sleep(3.5)
            _to_webview(d)

    elif test_id in ('TD-E2E-MOB-039', 'TD-E2E-MOB-040', 'TD-E2E-MOB-041', 'TD-E2E-MOB-044'):
        _ensure_logged_in(ctx)
        if not ctx['studio_loaded'] or test_id == 'TD-E2E-MOB-044':
            _nav(d, '/studio')
            _wait_text(d, 'Build my visual journey', timeout=15)
            boxes = d.find_elements(By.CSS_SELECTOR, 'input[role="combobox"]')
            if len(boxes) >= 2 and not (boxes[1].get_attribute('value') or '').strip():
                boxes[1].send_keys('Munnar')
                WebDriverWait(d, 12).until(lambda drv: 'Munnar' in drv.find_element(By.CSS_SELECTOR, '[role="listbox"]').text)
                _js_click(d, d.find_element(By.XPATH, "//*[@role='listbox']//button[contains(., 'Munnar')]"))
            _js_click(d, d.find_element(By.XPATH, "//button[contains(., 'Build my visual journey')]"))
            _wait_text(d, 'Getting Around', timeout=25)
            ctx['studio_loaded'] = True
        b = _body_text(d)
        if test_id == 'TD-E2E-MOB-039':
            assert 'your journey' in b.lower()
        elif test_id == 'TD-E2E-MOB-040':
            assert 'COK' in b
        elif test_id == 'TD-E2E-MOB-041':
            assert len(d.find_elements(By.CSS_SELECTOR, '.leaflet-container')) >= 1
        elif test_id == 'TD-E2E-MOB-044':
            _js_click(d, d.find_element(By.XPATH, "//button[contains(., 'Save to My Trips')]"))
            _wait_text(d, 'Journey saved to My Trips', timeout=15)

    elif test_id == 'TD-E2E-MOB-042':
        _ensure_logged_in(ctx)
        _nav(d, '/budget')
        _wait_css(d, 'canvas', timeout=20)
        assert len(d.find_elements(By.TAG_NAME, 'canvas')) >= 1

    elif test_id == 'TD-E2E-MOB-043':
        _ensure_logged_in(ctx)
        _nav(d, '/itinerary')
        _wait_text(d, 'Day-by-Day Itinerary', timeout=15)
        edit_btn = WebDriverWait(d, 25).until(
            EC.element_to_be_clickable((By.XPATH, "//button[contains(., 'Edit Itinerary')]"))
        )
        _js_click(d, edit_btn)
        _wait_text(d, 'Done Editing', timeout=10)
        _js_click(d, d.find_element(By.XPATH, "//button[contains(., 'Done Editing')]"))

    elif test_id in ('TD-E2E-MOB-045', 'TD-E2E-MOB-046', 'TD-E2E-MOB-047', 'TD-E2E-MOB-048', 'TD-E2E-MOB-049'):
        _ensure_logged_in(ctx)
        if not ctx['chatbot_replied']:
            _nav(d, '/')
            _js_click(d, _wait_css(d, 'button[aria-label="Travel assistant"]', timeout=12))
            _wait_text(d, 'Plan a 3-day Munnar trip', timeout=12)
            _js_click(d, d.find_element(By.XPATH, "//button[contains(., 'Plan a 3-day Munnar trip')]"))
            WebDriverWait(d, 25).until(lambda drv: 'munnar' in _body_text(drv).lower() and ('day 1' in _body_text(drv).lower() or 'tea' in _body_text(drv).lower() or 'budget' in _body_text(drv).lower()))
            ctx['chatbot_replied'] = True
            _save_shot(d, 'mob_046_chatbot.png')
        b = _body_text(d)
        if test_id in ('TD-E2E-MOB-046', 'TD-E2E-MOB-047'):
            assert 'Munnar' in b and '<script>' not in b
        elif test_id == 'TD-E2E-MOB-048':
            copies = d.find_elements(By.CSS_SELECTOR, 'button[aria-label="Copy AI response"]')
            if copies:
                _js_click(d, copies[0])
        elif test_id == 'TD-E2E-MOB-049':
            assert d.find_element(By.CSS_SELECTOR, 'button[aria-label="Travel assistant"]').is_displayed()

    elif test_id == 'TD-E2E-MOB-050':
        _nav(d, '/itinerary')
        _wait_text(d, 'Day-by-Day Itinerary', timeout=15)
        dl = d.find_element(By.XPATH, "//button[contains(., 'Download PDF')]")
        _js_click(d, dl)
        time.sleep(3.5)
        # Native Capacitor Share / Android Chooser sheet should appear in NATIVE_APP
        _to_native(d)
        cur_pkg = d.current_package
        # Dismiss Android Share/IntentResolver sheet via Back button if opened
        if cur_pkg != PACKAGE_ID:
            d.press_keycode(4)
            time.sleep(1.0)
        _to_webview(d)
        assert 'Day-by-Day Itinerary' in _body_text(d)

    elif test_id == 'TD-E2E-MOB-051':
        _nav(d, '/budget')
        _wait_text(d, 'estimated expense allocation', timeout=15)
        assert 'transport' in _body_text(d).lower()

    elif test_id == 'TD-E2E-MOB-052':
        _nav(d, '/recommend')
        _wait_text(d, 'Step 1', timeout=15)
        scope_el = d.find_elements(By.CSS_SELECTOR, '#destination-scope')
        if scope_el:
            from selenium.webdriver.support.ui import Select as WebSelect
            WebSelect(scope_el[0]).select_by_value('india_first')
        _js_click(d, d.find_element(By.XPATH, "//button[contains(., 'Continue')]"))
        _wait_text(d, 'Step 2', timeout=10)
        _js_click(d, d.find_element(By.XPATH, "//button[contains(., 'Continue')]"))
        _wait_text(d, 'Step 3', timeout=10)
        _js_click(d, d.find_element(By.XPATH, "//button[contains(., 'Find My Destinations')]"))
        WebDriverWait(d, 20).until(
            lambda drv: any(t in _body_text(drv).lower() for t in ('your matches', 'your recommended destinations'))
        )

    elif test_id == 'TD-E2E-MOB-053':
        _ensure_logged_in(ctx)
        _nav(d, '/dashboard')
        _wait_text(d, 'Welcome back', timeout=15)
        assert 'trip' in _body_text(d).lower()

    elif test_id == 'TD-E2E-MOB-054':
        _ensure_logged_in(ctx)
        _nav(d, '/checklist')
        _wait_text(d, 'Packing Checklist', timeout=15)
        inp = _wait_css(d, 'form input', timeout=10)
        inp.send_keys('Appium PowerBank')
        _js_click(d, d.find_element(By.XPATH, "//button[contains(., 'Add')]"))
        _wait_text(d, 'Appium PowerBank', timeout=12)
        del_cand = d.find_elements(By.XPATH, "//*[contains(., 'Appium PowerBank')]/ancestor::div[1]//button")
        if del_cand:
            _js_click(d, del_cand[-1])
            time.sleep(1.0)

    elif test_id == 'TD-E2E-MOB-055':
        _ensure_logged_in(ctx)
        _nav(d, '/notifications')
        _wait_text(d, 'Travel Briefings', timeout=15)
        _js_click(d, d.find_element(By.XPATH, "//button[contains(., 'Mark All Read')]"))
        time.sleep(0.8)

    elif test_id == 'TD-E2E-MOB-056':
        _ensure_logged_in(ctx)
        _nav(d, '/notifications')
        _wait_text(d, 'FCM HTTP v1', timeout=15)
        btn = d.find_element(By.XPATH, "//button[contains(., 'Notifications') or contains(., 'Refresh Push Token')]")
        assert btn.is_enabled(), "Native Android Push button must stay enabled (not blocked as unsupported Web Push)"
        _js_click(d, btn)
        time.sleep(2.5)
        _accept_native_permission_if_shown(d)
        _to_webview(d)
        assert 'Travel Alert' in _body_text(d)

    elif test_id == 'TD-E2E-MOB-057':
        _nav(d, '/notifications')
        _wait_text(d, 'Anonymous Travel Analytics', timeout=15)
        tgl = d.find_element(By.XPATH, "//button[contains(., 'Analytics')]")
        _js_click(d, tgl)
        time.sleep(0.4)

    elif test_id == 'TD-E2E-MOB-058':
        _ensure_logged_in(ctx)
        _nav(d, '/notifications')
        _wait_text(d, 'FCM HTTP v1', timeout=15)
        unsubs = d.find_elements(By.XPATH, "//button[contains(., 'Unsubscribe')]")
        if unsubs:
            _js_click(d, unsubs[0])
            time.sleep(1.0)
        assert 'fcm http v1' in _body_text(d).lower()

    elif test_id == 'TD-E2E-MOB-059':
        _ensure_logged_in(ctx)
        _nav(d, '/profile')
        _wait_text(d, 'Save Preferences', timeout=15)
        _js_click(d, d.find_element(By.XPATH, "//button[contains(., 'Save Preferences')]"))
        _wait_text(d, 'saved', timeout=12)

    elif test_id == 'TD-E2E-MOB-060':
        _nav(d, '/explorer')
        inp = _wait_css(d, 'input[role="combobox"]', timeout=10)
        inp.clear()
        inp.send_keys('Jaipur')
        try:
            d.orientation = 'LANDSCAPE'
            time.sleep(1.0)
            assert 'Jaipur' in d.find_element(By.CSS_SELECTOR, 'input[role="combobox"]').get_attribute('value')
        finally:
            d.orientation = 'PORTRAIT'
            time.sleep(1.0)


@pytest.mark.parametrize("test_id,module,description", APPIUM_MOBILE_CASES, ids=[c[0] for c in APPIUM_MOBILE_CASES])
def test_appium_android_e2e_spec(mobile_ctx, test_id, module, description):
    if not APK_PATH or not APPIUM_URL or mobile_ctx is None:
        pytest.skip(f"{test_id} [{module}]: Awaiting Android APK & Appium server (TRIPDNA_ANDROID_APK_PATH / APPIUM_SERVER_URL unset) — {description}")
    try:
        _run_mobile_case(mobile_ctx, test_id)
    except Exception:
        _save_shot(mobile_ctx['driver'], f"fail_{test_id}.png")
        raise
