"""Package TripDNA v1.0.0 release assets and generate SHA256SUMS.txt."""
from __future__ import annotations

import hashlib
from pathlib import Path
import shutil
import zipfile

ROOT = Path(__file__).resolve().parent.parent
REPORTS_DIR = ROOT / 'reports'
OUT_DIR = ROOT / 'release-assets' / 'v1.0.0'


def _zip_files(zip_path: Path, items: list[tuple[Path, str]]) -> None:
    with zipfile.ZipFile(zip_path, 'w', compression=zipfile.ZIP_DEFLATED) as zf:
        for src, arcname in items:
            if src.is_file():
                zf.write(src, arcname=arcname)
            elif src.is_dir():
                for child in src.rglob('*'):
                    if child.is_file():
                        rel = child.relative_to(src).as_posix()
                        zf.write(child, arcname=f"{arcname}/{rel}")


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(65536), b''):
            h.update(chunk)
    return h.hexdigest()


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    apk_src = ROOT / 'frontend' / 'android' / 'app' / 'build' / 'outputs' / 'apk' / 'release' / 'app-release.apk'
    if not apk_src.exists():
        raise FileNotFoundError(f"Signed release APK missing: {apk_src}")

    shutil.copy2(apk_src, OUT_DIR / 'TripDNA-v1.0.0-release.apk')

    for name in ('TripDNA-QA-Report.xlsx', 'TripDNA-Test-Report.pdf'):
        src = REPORTS_DIR / name
        if not src.exists():
            raise FileNotFoundError(f"Required report asset missing: {src}")
        shutil.copy2(src, OUT_DIR / name)

    _zip_files(
        OUT_DIR / 'Selenium-Test-Results.zip',
        [
            (REPORTS_DIR / 'selenium-report.html', 'selenium-report.html'),
            (REPORTS_DIR / 'selenium-junit.xml', 'selenium-junit.xml'),
            (REPORTS_DIR / 'qa-live-diagnostics.json', 'qa-live-diagnostics.json'),
            (REPORTS_DIR / 'screenshots', 'screenshots'),
        ],
    )
    _zip_files(
        OUT_DIR / 'Appium-Test-Results.zip',
        [
            (REPORTS_DIR / 'appium-report.html', 'appium-report.html'),
            (REPORTS_DIR / 'appium-junit.xml', 'appium-junit.xml'),
            (REPORTS_DIR / 'appium_screenshots', 'appium_screenshots'),
        ],
    )
    _zip_files(
        OUT_DIR / 'Performance-Test-Results.zip',
        [
            (REPORTS_DIR / 'k6-performance-summary.json', 'k6-performance-summary.json'),
            (REPORTS_DIR / 'index.html', 'qa-dashboard-with-charts.html'),
            (REPORTS_DIR / 'test-summary.md', 'test-summary.md'),
        ],
    )
    _zip_files(
        OUT_DIR / 'Security-Test-Results.zip',
        [
            (REPORTS_DIR / 'security-report.html', 'security-report.html'),
            (REPORTS_DIR / 'security-junit.xml', 'security-junit.xml'),
            (REPORTS_DIR / 'semgrep-report.json', 'semgrep-report.json'),
            (REPORTS_DIR / 'gitleaks-report.json', 'gitleaks-report.json'),
            (REPORTS_DIR / 'trivy-report.json', 'trivy-report.json'),
            (REPORTS_DIR / 'pip-audit.json', 'pip-audit.json'),
            (REPORTS_DIR / 'npm-audit.json', 'npm-audit.json'),
            (REPORTS_DIR / 'passive-staging-security.json', 'passive-staging-security.json'),
            (REPORTS_DIR / 'zap-backend-report.json', 'zap-backend-report.json'),
            (REPORTS_DIR / 'zap-backend-report.html', 'zap-backend-report.html'),
        ],
    )
    _zip_files(
        OUT_DIR / 'Lighthouse-Reports.zip',
        [
            (REPORTS_DIR / 'lighthouse-desktop.report.html', 'lighthouse-desktop.report.html'),
            (REPORTS_DIR / 'lighthouse-desktop.report.json', 'lighthouse-desktop.report.json'),
            (REPORTS_DIR / 'lighthouse-mobile.report.html', 'lighthouse-mobile.report.html'),
            (REPORTS_DIR / 'lighthouse-mobile.report.json', 'lighthouse-mobile.report.json'),
        ],
    )

    sums = []
    for fpath in sorted(OUT_DIR.iterdir()):
        if fpath.is_file() and fpath.name != 'SHA256SUMS.txt':
            sums.append(f"{_sha256(fpath)}  {fpath.name}")
    (OUT_DIR / 'SHA256SUMS.txt').write_text('\n'.join(sums) + '\n', encoding='utf-8')
    print(f"Packaged {len(sums)} release assets + SHA256SUMS.txt in {OUT_DIR}")


if __name__ == '__main__':
    main()
