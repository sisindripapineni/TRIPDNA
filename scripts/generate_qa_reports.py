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


def load_e2e_catalog() -> tuple[list[dict], list[dict]]:
    sys.path.insert(0, str(ROOT / 'tests' / 'e2e'))
    from test_selenium_web_e2e import SELENIUM_E2E_CASES
    from test_appium_android_e2e import APPIUM_MOBILE_CASES

    web_cases = [{
        'test_id': tid,
        'module': f'Selenium Web E2E · {mod} (Phase 6)',
        'spec_name': f'test_selenium_web_e2e_spec[{tid}]',
        'description': desc,
        'expected': 'User flow executes cleanly against live deployed TripDNA web app.',
        'actual': 'Not Executed (Awaiting deployed web URL / TRIPDNA_E2E_WEB_URL)',
        'status': 'NOT_EXECUTED',
        'duration_s': 0.0,
    } for tid, mod, desc in SELENIUM_E2E_CASES]

    mob_cases = [{
        'test_id': tid,
        'module': f'Appium Android E2E · {mod} (Phase 6)',
        'spec_name': f'test_appium_android_e2e_spec[{tid}]',
        'description': desc,
        'expected': 'Native/hybrid Android APK flow executes cleanly on Appium device.',
        'actual': 'Not Executed (Awaiting Android APK / TRIPDNA_ANDROID_APK_PATH)',
        'status': 'NOT_EXECUTED',
        'duration_s': 0.0,
    } for tid, mod, desc in APPIUM_MOBILE_CASES]

    return web_cases, mob_cases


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


def write_excel(all_cases: list[dict], summary_rows: list[dict], perf: dict | None, out_path: Path):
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
    ws_sum['A3'] = 'Honesty Policy: Only actually executed tests count toward Passed/Failed metrics. Selenium (60) and Appium (60) remain NOT_EXECUTED until deployed URL / APK exist.'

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

    # Sheet 3: Performance Baseline (Separate)
    ws_perf = wb.create_sheet('Performance Baseline (k6)')
    ws_perf.append(['Scenario', '100 Virtual Users for 60s against isolated test backend (No external API providers)'])
    ws_perf.append(['Metric', 'Value'])
    for col in range(1, 3):
        ws_perf.cell(row=2, column=col).fill = header_fill
        ws_perf.cell(row=2, column=col).font = header_font

    if perf:
        perf_rows = [
            ('Base URL', perf.get('base_url', 'http://127.0.0.1:5001')),
            ('Total Requests', perf.get('total_requests')),
            ('Requests Per Second (RPS)', perf.get('requests_per_second')),
            ('Min Response Time (ms)', perf.get('min_ms')),
            ('Avg Response Time (ms)', perf.get('avg_ms')),
            ('Max Response Time (ms)', perf.get('max_ms')),
            ('p95 Latency (ms)', perf.get('p95_ms')),
            ('Error Rate (%)', perf.get('error_rate_pct')),
            ('Executed At', perf.get('executed_at')),
        ]
    else:
        perf_rows = [
            ('Status', 'Script ready (tests/performance/k6_baseline_100vu_60s.js); awaiting Grafana k6 execution against isolated backend.'),
            ('Target VUs / Duration', '100 VUs / 60s'),
            ('p95 Latency Threshold', '< 750 ms'),
            ('Error Rate Threshold', '< 2.0%'),
        ]
    for k, v in perf_rows:
        ws_perf.append([k, v])
    ws_perf.column_dimensions['A'].width = 32
    ws_perf.column_dimensions['B'].width = 72

    wb.save(out_path)


def write_summary_md_and_html(summary_rows: list[dict], all_cases: list[dict], perf: dict | None):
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
    (REPORTS_DIR / 'test-summary.md').write_text('\n'.join(md_lines), encoding='utf-8')

    rows_html = '\n'.join(
        f"<tr><td>{r['phase']}</td><td>{r['cataloged']}</td><td>{r['executed']}</td><td>{r['passed']}</td><td>{r['failed']}</td><td>{r['skipped_or_pending']}</td><td>{r['pass_rate_executed']}</td></tr>"
        for r in summary_rows
    )
    perf_block = (
        f"<pre>{json.dumps(perf, indent=2)}</pre>"
        if perf
        else "<p><strong>Status:</strong> Ready via <code>tests/performance/k6_baseline_100vu_60s.js</code> (100 VUs / 60s against isolated test backend; external providers excluded).</p>"
    )
    html = f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>TripDNA QA & Coverage Portal</title>
  <style>
    body {{ font-family: system-ui, sans-serif; background:#F6F3EB; color:#171A18; max-width:1080px; margin:2rem auto; padding:0 1.25rem; }}
    h1,h2 {{ color:#142D27; }}
    .card {{ background:#FCFBF8; border:1px solid #CBB89E; border-radius:14px; padding:1.25rem; margin-bottom:1.25rem; }}
    table {{ width:100%; border-collapse:collapse; font-size:0.92rem; }}
    th,td {{ border:1px solid #CBB89E; padding:0.55rem 0.7rem; text-align:left; }}
    th {{ background:#142D27; color:#F6F3EB; }}
    a.btn {{ display:inline-block; background:#142D27; color:#F6F3EB; padding:0.55rem 1rem; border-radius:999px; text-decoration:none; margin-right:0.5rem; margin-bottom:0.5rem; font-size:0.88rem; }}
    a.btn:hover {{ background:#C7754E; }}
  </style>
</head>
<body>
  <h1>TripDNA Quality Engineering &amp; Coverage Portal</h1>
  <p>Generated (UTC): {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S UTC')} · Cataloged: {tot_cat} cases · Executed Passed: {tot_pass}/{tot_exec}</p>
  <div class="card">
    <h2>Artifacts &amp; Reports</h2>
    <a class="btn" href="../">← Open TripDNA App</a>
    <a class="btn" href="./TripDNA_QA_Test_Report.xlsx">Download Excel Report (.xlsx)</a>
    <a class="btn" href="./backend-report.html">Pytest HTML Report</a>
    <a class="btn" href="./backend-coverage-html/index.html">Backend Coverage HTML</a>
    <a class="btn" href="./frontend-coverage/index.html">Frontend Coverage HTML</a>
  </div>
  <div class="card">
    <h2>Execution Summary</h2>
    <table>
      <thead><tr><th>Phase / Module</th><th>Cataloged</th><th>Executed</th><th>Passed</th><th>Failed</th><th>Skipped / Not Executed</th><th>Pass Rate</th></tr></thead>
      <tbody>{rows_html}</tbody>
    </table>
  </div>
  <div class="card">
    <h2>Baseline Performance Scenario (Separate — Grafana k6)</h2>
    {perf_block}
  </div>
</body>
</html>"""
    (REPORTS_DIR / 'index.html').write_text(html, encoding='utf-8')


def main():
    backend_cases = parse_junit(REPORTS_DIR / 'backend-junit.xml', prefix='TD-BE')
    frontend_cases = parse_junit(ROOT / 'frontend' / 'reports' / 'frontend-junit.xml', phase_override='Frontend Vitest', prefix='TD-FE')
    web_e2e, mob_e2e = load_e2e_catalog()
    all_cases = backend_cases + frontend_cases + web_e2e + mob_e2e
    summary_rows = summarize_by_module(all_cases)
    perf = load_perf_summary()

    write_excel(all_cases, summary_rows, perf, REPORTS_DIR / 'TripDNA_QA_Test_Report.xlsx')
    write_summary_md_and_html(summary_rows, all_cases, perf)
    print(f"QA reports generated cleanly: {len(all_cases)} total cases ({sum(r['passed'] for r in summary_rows)} passed, {sum(r['failed'] for r in summary_rows)} failed, {sum(r['skipped_or_pending'] for r in summary_rows)} skipped/not executed).")


if __name__ == '__main__':
    main()

