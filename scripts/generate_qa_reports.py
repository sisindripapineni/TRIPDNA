"""Generate TripDNA QA Excel workbook (Openpyxl), Markdown summary, and HTML dashboard.

Aggregates:
- Backend + Security JUnit XML (`reports/backend-junit.xml`)
- Frontend Vitest JUnit XML (`frontend/reports/frontend-junit.xml`)
- Staged Selenium Web E2E catalog (`tests/e2e/test_selenium_web_e2e.py`)
- Staged Appium Android E2E catalog (`tests/e2e/test_appium_android_e2e.py`)
- Optional Grafana k6 performance JSON (`reports/k6-performance-summary.json`, reported separately)
"""
from __future__ import annotations

from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import sys
import xml.etree.ElementTree as ET

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill, Border, Side

ROOT = Path(__file__).resolve().parent.parent
REPORTS_DIR = ROOT / 'reports'
REPORTS_DIR.mkdir(parents=True, exist_ok=True)


def _sanitize_public_text(val: str) -> str:
    text = str(val or '')
    text = re.sub(r'postgres(?:ql)?://[^\s"\']+', 'postgresql://[REDACTED]', text)
    text = re.sub(r'AIza[0-9A-Za-z\-_]{20,}', '[REDACTED_KEY]', text)
    text = re.sub(r'Bearer\s+[A-Za-z0-9\-_\.]+', 'Bearer [REDACTED]', text)
    text = re.sub(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[REDACTED_EMAIL]', text)
    text = re.sub(r'[A-Za-z]:\\Users\\[^\\\s]+', '[LOCAL_USER_DIR]', text)
    text = re.sub(r'/Users/[^/\s]+', '[LOCAL_USER_DIR]', text)
    return text


def _derive_description_and_expected(test_name: str, classname: str) -> tuple[str, str]:
    clean = test_name.split('[')[0].replace('test_', '').replace('_', ' ').strip()
    param = ''
    if '[' in test_name and test_name.endswith(']'):
        param = f" ({test_name[test_name.index('[') + 1:-1]})"
    desc = f"{clean.capitalize()}{param}"
    if 'sec' in classname.lower() or 'security' in classname.lower():
        expected = 'Unauthorized, cross-user, injection, or secret-exposure vector blocked deterministically.'
    elif 'regression' in classname.lower():
        expected = 'Regression condition remains fixed with zero regression on repeat sequences.'
    else:
        expected = 'Endpoint / UI behavior returns valid status, schema, and state cleanly.'
    return desc, expected


def parse_junit(xml_path: Path, phase_override: str | None = None, prefix: str = 'TD') -> list[dict]:
    if not xml_path.exists():
        return []
    tree = ET.parse(xml_path)
    root = tree.getroot()
    cases = []
    idx = 0
    sec_idx = 0
    for tc in root.iter('testcase'):
        name = tc.attrib.get('name', 'unnamed')
        classname = tc.attrib.get('classname', '')
        dur = float(tc.attrib.get('time', '0') or 0)

        failure = tc.find('failure')
        error = tc.find('error')
        skipped = tc.find('skipped')

        if failure is not None or error is not None:
            status = 'FAILED'
            node = failure if failure is not None else error
            actual = (node.attrib.get('message') or node.text or 'Assertion failure').strip()[:220]
        elif skipped is not None:
            status = 'SKIPPED'
            actual = (skipped.attrib.get('message') or 'Skipped').strip()[:220]
        else:
            status = 'PASSED'
            actual = f'Passed cleanly in {dur:.3f}s'

        if 'test_security_regression' in classname:
            sec_idx += 1
            test_id = f'TD-SEC-{sec_idx:03d}'
            module = 'Security & Regression (Phase 4)'
        elif phase_override == 'Frontend Vitest':
            idx += 1
            # Preserve explicit FE-XX prefix if present
            if name.startswith('FE-') and ':' in name:
                code = name.split(':', 1)[0].strip()
                num = ''.join(ch for ch in code if ch.isdigit())
                test_id = f'TD-FE-{int(num):03d}' if num else f'TD-FE-{idx:03d}'
                desc_part = name.split(':', 1)[1].strip()
                desc = desc_part
                expected = 'Rendered component/hook satisfies DOM assertions cleanly under Vitest + RTL.'
                cases.append({
                    'test_id': test_id,
                    'module': 'Frontend Vitest + RTL (Phase 3)',
                    'spec_name': name,
                    'description': desc,
                    'expected': expected,
                    'actual': actual,
                    'status': status,
                    'duration_s': round(dur, 4),
                })
                continue
            test_id = f'TD-FE-{idx:03d}'
            module = 'Frontend Vitest + RTL (Phase 3)'
        else:
            idx += 1
            test_id = f'{prefix}-{idx:03d}'
            module = phase_override or 'Backend Pytest (Phase 2)'

        desc, expected = _derive_description_and_expected(name, classname)
        cases.append({
            'test_id': test_id,
            'module': module,
            'spec_name': f'{classname}.{name}' if classname else name,
            'description': desc,
            'expected': expected,
            'actual': actual,
            'status': status,
            'duration_s': round(dur, 4),
        })
    return cases


def _extract_id_bracket(name: str) -> str | None:
    if '[' in name and name.endswith(']'):
        return name[name.index('[') + 1:-1].strip()
    return None


def _parse_e2e_junit_map(xml_path: Path) -> dict[str, dict]:
    if not xml_path.exists():
        return {}
    tree = ET.parse(xml_path)
    out = {}
    for tc in tree.getroot().iter('testcase'):
        name = tc.attrib.get('name', '')
        tid = _extract_id_bracket(name)
        if not tid:
            continue
        dur = float(tc.attrib.get('time', '0') or 0)
        failure = tc.find('failure')
        error = tc.find('error')
        skipped = tc.find('skipped')
        if failure is not None or error is not None:
            node = failure if failure is not None else error
            msg = (node.attrib.get('message') or node.text or 'Assertion failure').strip().splitlines()[0][:240]
            out[tid] = {'status': 'FAILED', 'actual': _sanitize_public_text(msg), 'duration_s': round(dur, 4)}
        elif skipped is not None:
            msg = (skipped.attrib.get('message') or 'Skipped').strip()[:220]
            out[tid] = {'status': 'NOT_EXECUTED', 'actual': _sanitize_public_text(msg), 'duration_s': round(dur, 4)}
        else:
            out[tid] = {'status': 'PASSED', 'actual': f'Executed & passed live in {dur:.2f}s', 'duration_s': round(dur, 4)}
    return out


def load_e2e_catalog() -> tuple[list[dict], list[dict]]:
    sys.path.insert(0, str(ROOT / 'tests' / 'e2e'))
    from test_selenium_web_e2e import SELENIUM_E2E_CASES
    from test_appium_android_e2e import APPIUM_MOBILE_CASES

    selenium_results = _parse_e2e_junit_map(REPORTS_DIR / 'selenium-junit.xml')
    appium_results = _parse_e2e_junit_map(REPORTS_DIR / 'appium-junit.xml')

    web_cases = []
    for tid, mod, desc in SELENIUM_E2E_CASES:
        res = selenium_results.get(tid)
        web_cases.append({
            'test_id': tid,
            'module': f'Selenium Web E2E · {mod} (Phase 6)',
            'spec_name': f'test_selenium_web_e2e_spec[{tid}]',
            'description': desc,
            'expected': 'User flow executes cleanly against live deployed TripDNA web app.',
            'actual': res['actual'] if res else 'Not Executed (Run manual selenium-e2e workflow with target URL)',
            'status': res['status'] if res else 'NOT_EXECUTED',
            'duration_s': res['duration_s'] if res else 0.0,
        })

    mob_cases = []
    for tid, mod, desc in APPIUM_MOBILE_CASES:
        res = appium_results.get(tid)
        mob_cases.append({
            'test_id': tid,
            'module': f'Appium Android E2E · {mod} (Phase 6)',
            'spec_name': f'test_appium_android_e2e_spec[{tid}]',
            'description': desc,
            'expected': 'Native/hybrid Android APK flow executes cleanly on Appium device.',
            'actual': res['actual'] if res else 'Not Executed (Awaiting Android APK / TRIPDNA_ANDROID_APK_PATH)',
            'status': res['status'] if res else 'NOT_EXECUTED',
            'duration_s': res['duration_s'] if res else 0.0,
        })

    return web_cases, mob_cases


def load_lighthouse_summary() -> dict:
    lh = {}
    targets = (
        ('desktop', 'lighthouse-desktop.report.json'),
        ('mobile', 'lighthouse-mobile.report.json'),
        ('post_desktop', 'lighthouse-post-desktop.report.json'),
        ('post_mobile', 'lighthouse-post-mobile.report.json'),
    )
    for key, fname in targets:
        fp = REPORTS_DIR / fname
        if not fp.exists():
            continue
        try:
            raw = json.loads(fp.read_text(encoding='utf-8'))
            cats = raw.get('categories', {})
            auds = raw.get('audits', {})
            lh[key] = {
                'scores': {k: round((v.get('score') or 0) * 100) for k, v in cats.items()},
                'metrics': {
                    m: auds.get(m, {}).get('displayValue', 'N/A')
                    for m in ('first-contentful-paint', 'largest-contentful-paint', 'total-blocking-time', 'cumulative-layout-shift', 'speed-index')
                },
                'finalUrl': raw.get('finalUrl', ''),
            }
        except Exception:
            continue
    return lh


def load_live_diagnostics() -> dict | None:
    diag = REPORTS_DIR / 'qa-live-diagnostics.json'
    if not diag.exists():
        return None
    try:
        return json.loads(diag.read_text(encoding='utf-8'))
    except Exception:
        return None


def build_verified_bug_rows(all_cases: list[dict], diag: dict | None) -> list[dict]:
    bugs = []
    # Dynamic Selenium failures (sanitized)
    selenium_fails = [c for c in all_cases if c['test_id'].startswith('TD-E2E-WEB-') and c['status'] == 'FAILED']
    if diag and diag.get('broken_images'):
        broken_names = ', '.join(sorted({b.get('alt', 'Unknown') for b in diag['broken_images']}))
        bugs.append({
            'id': 'BUG-001',
            'severity': 'High',
            'area': 'Home / Curated Media',
            'title': 'Broken Unsplash image URLs on HomePage cards',
            'repro': f"Open deployed HomePage; inspect image naturalWidth across destination cards ({len(diag['broken_images'])} failed: {broken_names}).",
            'expected': 'All destination cards load crisp landscape images (naturalWidth > 0).',
            'actual': f"{len(diag['broken_images'])} images returned broken / zero naturalWidth.",
        })
    for c in selenium_fails:
        if c['test_id'] == 'TD-E2E-WEB-001' and bugs:
            continue
        bugs.append({
            'id': f"BUG-E2E-{c['test_id'].split('-')[-1]}",
            'severity': 'Medium',
            'area': c['module'].replace('Selenium Web E2E · ', '').replace(' (Phase 6)', ''),
            'title': c['description'],
            'repro': f"Execute Selenium case {c['test_id']} against live deployed TripDNA URL.",
            'expected': c['expected'],
            'actual': _sanitize_public_text(c['actual']),
        })
    if diag:
        bugs.extend([
            {
                'id': 'BUG-UX-001',
                'severity': 'Medium',
                'area': 'Consent Banner / Responsive UI',
                'title': 'AnalyticsConsentBanner overlaps bottom-left hero search controls before consent choice',
                'repro': 'Open deployed HomePage cleanly with empty localStorage at 1440x900 desktop and 375x812 mobile.',
                'expected': 'Consent banner avoids covering interactive hero search fields.',
                'actual': 'Fixed bottom-4 left-4 overlay covers hero search bar on mobile 375px and bottom-left hero area on desktop.',
            },
            {
                'id': 'BUG-UX-002',
                'severity': 'Low',
                'area': 'Curated Photography Metadata',
                'title': 'Munnar destination modal displays Kerala houseboat photo; Travel DNA Photography interest tile appears blank/neutral',
                'repro': 'Open Munnar detail modal on Explorer/AI Studio; inspect Step 3 Photography & Wildlife tiles on Travel DNA.',
                'expected': 'Munnar shows tea plantations; Photography and Wildlife show distinct thematic imagery.',
                'actual': 'Munnar renders houseboat imagery; Travel DNA Photography card renders near-blank grey gradient.',
            },
            {
                'id': 'BUG-INFRA-001',
                'severity': 'Info',
                'area': 'GitHub Pages SPA Routing',
                'title': 'Direct subroute GETs return HTTP 404 from GitHub Pages before 404.html React hydration',
                'repro': 'Navigate directly or hard-refresh https://sisindripapineni.github.io/TRIPDNA/explorer in Chrome DevTools.',
                'expected': 'Route loads cleanly (inherent static GitHub Pages 404.html SPA fallback behavior logs 404 resource error).',
                'actual': 'React renders target route visually, while browser logs HTTP 404 status on initial document request.',
            },
        ])
    return bugs


def load_perf_summary() -> dict | None:
    perf_file = REPORTS_DIR / 'k6-performance-summary.json'
    if not perf_file.exists():
        return None
    try:
        return json.loads(perf_file.read_text(encoding='utf-8'))
    except Exception:
        return None


def summarize_by_module(all_cases: list[dict]) -> list[dict]:
    buckets = [
        ('Backend Pytest (Phase 2)', lambda c: c['test_id'].startswith('TD-BE-')),
        ('Security & Regression (Phase 4)', lambda c: c['test_id'].startswith('TD-SEC-')),
        ('Frontend Vitest + RTL (Phase 3)', lambda c: c['test_id'].startswith('TD-FE-')),
        ('Selenium Web E2E (Phase 6)', lambda c: c['test_id'].startswith('TD-E2E-WEB-')),
        ('Appium Android E2E (Phase 6)', lambda c: c['test_id'].startswith('TD-E2E-MOB-')),
    ]
    rows = []
    for label, pred in buckets:
        items = [c for c in all_cases if pred(c)]
        passed = sum(1 for c in items if c['status'] == 'PASSED')
        failed = sum(1 for c in items if c['status'] == 'FAILED')
        skipped = sum(1 for c in items if c['status'] in ('SKIPPED', 'NOT_EXECUTED'))
        executed = passed + failed
        rate = f"{(passed / executed * 100):.1f}%" if executed else 'N/A (Not Executed)'
        rows.append({
            'phase': label,
            'cataloged': len(items),
            'executed': executed,
            'passed': passed,
            'failed': failed,
            'skipped_or_pending': skipped,
            'pass_rate_executed': rate,
        })
    return rows


def write_excel(
    all_cases: list[dict],
    summary_rows: list[dict],
    perf: dict | None,
    lh: dict,
    bugs: list[dict],
    out_path: Path,
):
    wb = Workbook()
    header_fill = PatternFill('solid', fgColor='142D27')
    header_font = Font(color='F6F3EB', bold=True, size=11)
    accent_fill = PatternFill('solid', fgColor='EFEAE0')
    thin_border = Border(
        left=Side(style='thin', color='CBB89E'),
        right=Side(style='thin', color='CBB89E'),
        top=Side(style='thin', color='CBB89E'),
        bottom=Side(style='thin', color='CBB89E'),
    )
    status_fills = {
        'PASSED': PatternFill('solid', fgColor='D1FAE5'),
        'FAILED': PatternFill('solid', fgColor='FEE2E2'),
        'SKIPPED': PatternFill('solid', fgColor='FEF3C7'),
        'NOT_EXECUTED': PatternFill('solid', fgColor='F3F4F6'),
    }

    # Sheet 1: Executive Summary
    ws_sum = wb.active
    ws_sum.title = 'Executive Summary'
    ws_sum['A1'] = 'TripDNA Automated QA Execution Report'
    ws_sum['A1'].font = Font(size=16, bold=True, color='142D27')
    ws_sum['A2'] = f"Generated (UTC): {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S UTC')}"
    ws_sum['A3'] = 'Honesty Policy: Only actually executed tests count toward Passed/Failed metrics. Unexecuted Selenium or pending Appium APK suites remain NOT_EXECUTED.'

    sum_headers = ['Module / Phase', 'Cataloged Cases', 'Executed', 'Passed', 'Failed', 'Skipped / Not Executed', 'Pass Rate (Executed)']
    ws_sum.append([])
    ws_sum.append(sum_headers)
    for col in range(1, len(sum_headers) + 1):
        cell = ws_sum.cell(row=5, column=col)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal='center', vertical='center')

    for r in summary_rows:
        ws_sum.append([r['phase'], r['cataloged'], r['executed'], r['passed'], r['failed'], r['skipped_or_pending'], r['pass_rate_executed']])

    tot_cat = sum(r['cataloged'] for r in summary_rows)
    tot_exec = sum(r['executed'] for r in summary_rows)
    tot_pass = sum(r['passed'] for r in summary_rows)
    tot_fail = sum(r['failed'] for r in summary_rows)
    tot_skip = sum(r['skipped_or_pending'] for r in summary_rows)
    tot_rate = f"{(tot_pass / tot_exec * 100):.1f}%" if tot_exec else 'N/A'
    ws_sum.append(['TOTAL', tot_cat, tot_exec, tot_pass, tot_fail, tot_skip, tot_rate])
    for col in range(1, len(sum_headers) + 1):
        c = ws_sum.cell(row=ws_sum.max_row, column=col)
        c.fill = accent_fill
        c.font = Font(bold=True, color='142D27')

    for idx, width in enumerate([36, 16, 12, 12, 12, 22, 22], start=1):
        ws_sum.column_dimensions[chr(64 + idx)].width = width

    # Sheet 2: Test Case Ledger
    ws_all = wb.create_sheet('Test Case Ledger')
    all_headers = ['Test ID', 'Module / Phase', 'Test Spec', 'Description', 'Expected Result', 'Actual Result', 'Execution Status', 'Duration (s)']
    ws_all.append(all_headers)
    for col in range(1, len(all_headers) + 1):
        cell = ws_all.cell(row=1, column=col)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal='center', vertical='center')

    for c in all_cases:
        ws_all.append([
            c['test_id'],
            _sanitize_public_text(c['module']),
            _sanitize_public_text(c['spec_name']),
            _sanitize_public_text(c['description']),
            _sanitize_public_text(c['expected']),
            _sanitize_public_text(c['actual']),
            c['status'],
            c['duration_s'],
        ])
        row_idx = ws_all.max_row
        st_cell = ws_all.cell(row=row_idx, column=7)
        if c['status'] in status_fills:
            st_cell.fill = status_fills[c['status']]
            st_cell.font = Font(bold=True)
        for col in range(1, 9):
            ws_all.cell(row=row_idx, column=col).border = thin_border

    for idx, width in enumerate([16, 30, 42, 46, 46, 46, 16, 13], start=1):
        ws_all.column_dimensions[chr(64 + idx)].width = width

    # Sheet 3: Issues & Bug Reports
    ws_bugs = wb.create_sheet('Issues & Bug Reports')
    bug_headers = ['Bug ID', 'Severity', 'Component / Area', 'Issue Summary', 'Reproduction Steps', 'Expected Behavior', 'Actual Observed Behavior']
    ws_bugs.append(bug_headers)
    for col in range(1, len(bug_headers) + 1):
        cell = ws_bugs.cell(row=1, column=col)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal='center', vertical='center')

    for b in bugs:
        ws_bugs.append([
            b['id'],
            b['severity'],
            b['area'],
            b['title'],
            b['repro'],
            b['expected'],
            b['actual'],
        ])
        row_idx = ws_bugs.max_row
        for col in range(1, 8):
            ws_bugs.cell(row=row_idx, column=col).border = thin_border
    if not bugs:
        ws_bugs.append(['NONE', 'Info', 'QA Suite', 'No live bug reports recorded in this run (offline CI build)', '-', '-', '-'])
    for idx, width in enumerate([16, 12, 26, 44, 48, 42, 46], start=1):
        ws_bugs.column_dimensions[chr(64 + idx)].width = width

    # Sheet 4: Performance Baseline (k6 & Lighthouse)
    ws_perf = wb.create_sheet('Performance & Lighthouse')
    ws_perf.append(['Source', 'Metric', 'Value'])
    for col in range(1, 4):
        ws_perf.cell(row=1, column=col).fill = header_fill
        ws_perf.cell(row=1, column=col).font = header_font

    if perf:
        perf_rows = [
            ('Grafana k6 (Isolated Backend)', 'Base URL', perf.get('base_url', 'http://127.0.0.1:5001')),
            ('Grafana k6 (Isolated Backend)', 'Total Requests', perf.get('total_requests')),
            ('Grafana k6 (Isolated Backend)', 'Requests Per Second (RPS)', perf.get('requests_per_second')),
            ('Grafana k6 (Isolated Backend)', 'Min / Avg / Max Latency (ms)', f"{perf.get('min_ms')} / {perf.get('avg_ms')} / {perf.get('max_ms')}"),
            ('Grafana k6 (Isolated Backend)', 'p95 Latency (ms)', perf.get('p95_ms')),
            ('Grafana k6 (Isolated Backend)', 'Error Rate (%)', perf.get('error_rate_pct')),
            ('Grafana k6 (Isolated Backend)', 'Executed At', perf.get('executed_at')),
        ]
    else:
        perf_rows = [
            ('Grafana k6 (Isolated Backend)', 'Status', 'Configured via .github/workflows/performance-lighthouse-k6.yml (100 VUs / 60s strictly against isolated local backend — never production Render).'),
            ('Grafana k6 (Isolated Backend)', 'p95 Threshold / Error Threshold', '< 750 ms / < 2.0%'),
        ]
    lh_labels = (
        ('desktop', 'Lighthouse Live Deployed (Desktop)'),
        ('mobile', 'Lighthouse Live Deployed (Mobile)'),
        ('post_desktop', 'Lighthouse Local Preview (Desktop)'),
        ('post_mobile', 'Lighthouse Local Preview (Mobile)'),
    )
    for mode, label in lh_labels:
        if mode in lh:
            sc = lh[mode]['scores']
            mt = lh[mode]['metrics']
            perf_rows.extend([
                (label, 'Performance / Accessibility / Best Practices / SEO', f"{sc.get('performance')} / {sc.get('accessibility')} / {sc.get('best-practices')} / {sc.get('seo')}"),
                (label, 'FCP / LCP / TBT / CLS / Speed Index', f"{mt.get('first-contentful-paint')} / {mt.get('largest-contentful-paint')} / {mt.get('total-blocking-time')} / {mt.get('cumulative-layout-shift')} / {mt.get('speed-index')}"),
            ])
    for src, k, v in perf_rows:
        ws_perf.append([src, k, v])
    ws_perf.column_dimensions['A'].width = 30
    ws_perf.column_dimensions['B'].width = 46
    ws_perf.column_dimensions['C'].width = 64

    wb.save(out_path)


def write_summary_md_and_html(summary_rows: list[dict], all_cases: list[dict], perf: dict | None, lh: dict, bugs: list[dict]):
    from html import escape

    tot_cat = sum(r['cataloged'] for r in summary_rows)
    tot_exec = sum(r['executed'] for r in summary_rows)
    tot_pass = sum(r['passed'] for r in summary_rows)
    tot_fail = sum(r['failed'] for r in summary_rows)
    tot_skip = sum(r['skipped_or_pending'] for r in summary_rows)

    md_lines = [
        '# TripDNA Automated QA Execution Summary',
        '',
        f"- **Cataloged Test Cases**: {tot_cat} (Target: >= 300)",
        f"- **Executed Tests**: {tot_exec} | **Passed**: {tot_pass} | **Failed**: {tot_fail} | **Skipped / Not Executed**: {tot_skip}",
        '',
        '| Phase / Module | Cataloged | Executed | Passed | Failed | Skipped / Pending | Pass Rate (Executed) |',
        '|---|---:|---:|---:|---:|---:|---:|',
    ]
    for r in summary_rows:
        md_lines.append(
            f"| {r['phase']} | {r['cataloged']} | {r['executed']} | {r['passed']} | {r['failed']} | {r['skipped_or_pending']} | {r['pass_rate_executed']} |"
        )
    md_lines.append(f"| **TOTAL** | **{tot_cat}** | **{tot_exec}** | **{tot_pass}** | **{tot_fail}** | **{tot_skip}** | **{(tot_pass / tot_exec * 100):.1f}%** |" if tot_exec else '| **TOTAL** | **0** | **0** | **0** | **0** | **0** | N/A |')
    lh_labels = (
        ('desktop', 'Live Deployed · Desktop'),
        ('mobile', 'Live Deployed · Mobile'),
        ('post_desktop', 'Local Preview · Desktop'),
        ('post_mobile', 'Local Preview · Mobile'),
    )
    if lh:
        md_lines.extend(['', '## Lighthouse Audit Scores'])
        for mode, label in lh_labels:
            if mode in lh:
                sc = lh[mode]['scores']
                mt = lh[mode]['metrics']
                md_lines.append(
                    f"- **{label}**: Performance `{sc.get('performance')}` · Accessibility `{sc.get('accessibility')}` · Best Practices `{sc.get('best-practices')}` · SEO `{sc.get('seo')}` | FCP `{mt.get('first-contentful-paint')}`, LCP `{mt.get('largest-contentful-paint')}`, TBT `{mt.get('total-blocking-time')}`, CLS `{mt.get('cumulative-layout-shift')}`"
                )
    if bugs:
        md_lines.extend(['', '## Verified Live Bugs & Observations'])
        for b in bugs:
            md_lines.append(f"- **[{b['severity']}] {b['id']} ({b['area']})**: {b['title']} — _{b['actual']}_")
    (REPORTS_DIR / 'test-summary.md').write_text('\n'.join(md_lines), encoding='utf-8')

    rows_html = '\n'.join(
        f"<tr><td>{escape(str(r['phase']))}</td><td>{r['cataloged']}</td><td>{r['executed']}</td><td>{r['passed']}</td><td>{r['failed']}</td><td>{r['skipped_or_pending']}</td><td>{escape(str(r['pass_rate_executed']))}</td></tr>"
        for r in summary_rows
    )
    perf_block = (
        f"<pre>{escape(json.dumps(perf, indent=2))}</pre>"
        if perf
        else "<p><strong>Grafana k6 (Isolated Test Backend Only):</strong> Ready via <code>tests/performance/k6_baseline_100vu_60s.js</code> and <code>.github/workflows/performance-lighthouse-k6.yml</code> (100 VUs / 60s; never run against live Render server).</p>"
    )
    lh_rows = ''
    for mode, label in lh_labels:
        if mode in lh:
            sc = lh[mode]['scores']
            mt = lh[mode]['metrics']
            lh_rows += (
                f"<tr><td>{label}</td><td>{sc.get('performance')}</td><td>{sc.get('accessibility')}</td>"
                f"<td>{sc.get('best-practices')}</td><td>{sc.get('seo')}</td>"
                f"<td>{escape(str(mt.get('first-contentful-paint')))}</td><td>{escape(str(mt.get('largest-contentful-paint')))}</td>"
                f"<td>{escape(str(mt.get('total-blocking-time')))}</td><td>{escape(str(mt.get('cumulative-layout-shift')))}</td></tr>"
            )
    lh_block = (
        f"<table><thead><tr><th>Profile</th><th>Perf</th><th>A11y</th><th>Best Practices</th><th>SEO</th><th>FCP</th><th>LCP</th><th>TBT</th><th>CLS</th></tr></thead><tbody>{lh_rows}</tbody></table>"
        if lh_rows
        else "<p>Run <code>performance-lighthouse-k6.yml</code> to populate live Lighthouse reports.</p>"
    )
    bugs_rows = '\n'.join(
        f"<tr><td>{escape(b['id'])}</td><td>{escape(b['severity'])}</td><td>{escape(b['area'])}</td><td>{escape(b['title'])}</td><td>{escape(b['actual'])}</td></tr>"
        for b in bugs
    )
    bugs_block = (
        f"<table><thead><tr><th>Bug ID</th><th>Severity</th><th>Area</th><th>Summary</th><th>Observed Behavior</th></tr></thead><tbody>{bugs_rows}</tbody></table>"
        if bugs
        else "<p>No verified live bugs recorded in this standalone offline CI run.</p>"
    )
    opt_links = []
    if (REPORTS_DIR / 'selenium-report.html').exists():
        opt_links.append('<a class="btn" href="./selenium-report.html">Selenium E2E HTML Report</a>')
    if (REPORTS_DIR / 'lighthouse-desktop.report.html').exists():
        opt_links.append('<a class="btn" href="./lighthouse-desktop.report.html">Lighthouse Desktop HTML</a>')
    if (REPORTS_DIR / 'lighthouse-mobile.report.html').exists():
        opt_links.append('<a class="btn" href="./lighthouse-mobile.report.html">Lighthouse Mobile HTML</a>')
    extra_btns = '\n    '.join(opt_links)

    html = f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>TripDNA QA &amp; Coverage Portal</title>
  <style>
    body {{ font-family: system-ui, sans-serif; background:#F6F3EB; color:#171A18; max-width:1120px; margin:2rem auto; padding:0 1.25rem; }}
    h1,h2 {{ color:#142D27; }}
    .card {{ background:#FCFBF8; border:1px solid #CBB89E; border-radius:14px; padding:1.25rem; margin-bottom:1.25rem; }}
    table {{ width:100%; border-collapse:collapse; font-size:0.9rem; }}
    th,td {{ border:1px solid #CBB89E; padding:0.5rem 0.65rem; text-align:left; vertical-align:top; }}
    th {{ background:#142D27; color:#F6F3EB; }}
    a.btn {{ display:inline-block; background:#142D27; color:#F6F3EB; padding:0.55rem 1rem; border-radius:999px; text-decoration:none; margin-right:0.5rem; margin-bottom:0.5rem; font-size:0.86rem; }}
    a.btn:hover {{ background:#C7754E; }}
  </style>
</head>
<body>
  <h1>TripDNA Quality Engineering &amp; Coverage Portal</h1>
  <p>Generated (UTC): {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S UTC')} · Cataloged: {tot_cat} cases · Executed Passed: {tot_pass}/{tot_exec} (Failed: {tot_fail}, Pending/Skipped: {tot_skip})</p>
  <div class="card">
    <h2>Artifacts &amp; Reports</h2>
    <a class="btn" href="../">← Open TripDNA App</a>
    <a class="btn" href="./TripDNA_QA_Test_Report.xlsx">Download Excel Report (.xlsx)</a>
    <a class="btn" href="./backend-report.html">Pytest HTML Report</a>
    <a class="btn" href="./backend-coverage-html/index.html">Backend Coverage HTML</a>
    <a class="btn" href="./frontend-coverage/index.html">Frontend Coverage HTML</a>
    {extra_btns}
  </div>
  <div class="card">
    <h2>Execution Summary</h2>
    <table>
      <thead><tr><th>Phase / Module</th><th>Cataloged</th><th>Executed</th><th>Passed</th><th>Failed</th><th>Skipped / Not Executed</th><th>Pass Rate</th></tr></thead>
      <tbody>{rows_html}</tbody>
    </table>
  </div>
  <div class="card">
    <h2>Verified Bugs &amp; UI/UX Observations</h2>
    {bugs_block}
  </div>
  <div class="card">
    <h2>Performance Baseline (Grafana k6 &amp; Lighthouse)</h2>
    {perf_block}
    <h3>Lighthouse Live Web Audit</h3>
    {lh_block}
  </div>
</body>
</html>"""
    (REPORTS_DIR / 'index.html').write_text(html, encoding='utf-8')


def main():
    combined_be = REPORTS_DIR / 'backend-junit.xml'
    if combined_be.exists():
        backend_cases = parse_junit(combined_be, prefix='TD-BE')
    else:
        backend_cases = (
            parse_junit(REPORTS_DIR / 'backend-only-junit.xml', prefix='TD-BE')
            + parse_junit(REPORTS_DIR / 'security-junit.xml', prefix='TD-SEC')
        )
    frontend_cases = parse_junit(ROOT / 'frontend' / 'reports' / 'frontend-junit.xml', phase_override='Frontend Vitest', prefix='TD-FE')
    web_e2e, mob_e2e = load_e2e_catalog()
    all_cases = backend_cases + frontend_cases + web_e2e + mob_e2e
    summary_rows = summarize_by_module(all_cases)
    perf = load_perf_summary()
    lh = load_lighthouse_summary()
    diag = load_live_diagnostics()
    bugs = build_verified_bug_rows(all_cases, diag)

    write_excel(all_cases, summary_rows, perf, lh, bugs, REPORTS_DIR / 'TripDNA_QA_Test_Report.xlsx')
    write_summary_md_and_html(summary_rows, all_cases, perf, lh, bugs)
    print(f"QA reports generated cleanly: {len(all_cases)} total cases ({sum(r['passed'] for r in summary_rows)} passed, {sum(r['failed'] for r in summary_rows)} failed, {sum(r['skipped_or_pending'] for r in summary_rows)} skipped/not executed).")


if __name__ == '__main__':
    main()

