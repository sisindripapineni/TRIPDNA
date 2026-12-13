#!/usr/bin/env bash
set -euo pipefail

mkdir -p reports/appium_screenshots
nohup appium --address 127.0.0.1 --port 4723 --allow-insecure uiautomator2:chromedriver_autodownload > reports/appium-server.log 2>&1 &

READY=0
for i in $(seq 1 30); do
  if curl -sf http://127.0.0.1:4723/status | grep -q '"ready":true'; then
    echo "Appium ready on attempt $i."
    READY=1
    break
  fi
  sleep 1
done

if [ "$READY" != "1" ]; then
  echo "::error::Appium server did not become ready in 30s."
  cat reports/appium-server.log || true
  exit 1
fi

export TRIPDNA_ANDROID_APK_PATH="$(pwd)/downloaded_apk/app-debug.apk"
export APPIUM_SERVER_URL="http://127.0.0.1:4723"
export ANDROID_DEVICE_NAME="emulator-5554"

pytest tests/e2e/test_appium_android_e2e.py -v --tb=short \
  --junitxml=reports/appium-junit.xml \
  --html=reports/appium-report.html \
  --self-contained-html \
  -o cache_dir=reports/.e2e_cache
