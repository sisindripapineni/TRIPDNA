"""Real zero-budget transactional HTML email delivery for TripDNA authentication.

Supported free-tier providers (in order of automatic selection when configured):
1. Brevo Transactional Email API (`BREVO_API_KEY`) — recommended (300 free emails/day,
   no credit card required, works over HTTPS on Render without SMTP port blocks).
2. Resend API (`RESEND_API_KEY`) — optional HTTPS REST adapter.
3. Standard SMTP (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`) — e.g., Gmail App Password.

Never logs, prints, or returns OTP codes or provider API secrets.
"""
from email.message import EmailMessage
from html import escape
import json
import os
import smtplib
import ssl
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email'
RESEND_API_URL = 'https://api.resend.com/emails'


def get_email_provider_status():
    """Inspect configured live email delivery readiness without exposing secrets."""
    explicit = (os.getenv('EMAIL_PROVIDER') or 'auto').strip().lower()
    brevo_key = (os.getenv('BREVO_API_KEY') or '').strip()
    resend_key = (os.getenv('RESEND_API_KEY') or '').strip()
    smtp_host = (os.getenv('SMTP_HOST') or '').strip()
    smtp_user = (os.getenv('SMTP_USER') or '').strip()
    smtp_pass = (os.getenv('SMTP_PASSWORD') or '').strip()
    sender_email = (os.getenv('EMAIL_FROM') or smtp_user or '').strip()

    has_brevo = bool(brevo_key and sender_email)
    has_resend = bool(resend_key and sender_email)
    has_smtp = bool(smtp_host and smtp_user and smtp_pass and sender_email)

    active = 'none'
    if explicit == 'brevo' and has_brevo:
        active = 'brevo'
    elif explicit == 'resend' and has_resend:
        active = 'resend'
    elif explicit == 'smtp' and has_smtp:
        active = 'smtp'
    elif explicit in ('auto', ''):
        if has_brevo:
            active = 'brevo'
        elif has_resend:
            active = 'resend'
        elif has_smtp:
            active = 'smtp'

    return {
        'configured': active != 'none',
        'provider': active,
        'sender_configured': bool(sender_email),
        'recommended_free_provider': 'Brevo Transactional API (300 free emails/day, HTTPS, no credit card)',
    }


def _purpose_copy(purpose):
    templates = {
        'register': {
            'subject': 'Confirm your TripDNA Travel Passport code',
            'eyebrow': 'Passport Verification',
            'heading': 'Verify your email address',
            'intro': 'Enter this six-digit confirmation code to finish creating your TripDNA account and unlock personalized itineraries.',
            'note': 'If you did not request a TripDNA account, you can safely ignore this email.',
        },
        'login_otp': {
            'subject': 'Your TripDNA one-time sign-in code',
            'eyebrow': 'Passwordless Sign-In',
            'heading': 'Sign in to TripDNA',
            'intro': 'Use the six-digit verification code below to access your TripDNA travel passport securely.',
            'note': 'If you did not try to sign in, change your password immediately or ignore this message.',
        },
        'password_reset': {
            'subject': 'Reset your TripDNA passport password',
            'eyebrow': 'Password Recovery',
            'heading': 'Password reset verification',
            'intro': 'Enter this six-digit verification code on TripDNA to set a new password. Existing active sessions will be signed out automatically.',
            'note': 'If you did not ask to reset your password, no changes have been made to your account.',
        },
        'link_google': {
            'subject': 'Confirm linking Google Sign-In to your TripDNA account',
            'eyebrow': 'Account Security',
            'heading': 'Verify account ownership',
            'intro': 'Enter this six-digit code to confirm linking your verified Google account to your existing TripDNA passport.',
            'note': 'Your saved wishlists, itineraries, and preferences remain intact. If you did not initiate this link, ignore this message.',
        },
    }
    return templates.get(purpose, templates['register'])


def build_otp_email(purpose, recipient_name, otp_code, expires_minutes=10):
    """Build branded TripDNA HTML email + plain-text fallback for 6-digit OTP."""
    copy = _purpose_copy(purpose)
    safe_name = escape((recipient_name or 'Traveler').strip()[:80])
    safe_code = escape(str(otp_code))
    safe_eyebrow = escape(copy['eyebrow'])
    safe_heading = escape(copy['heading'])
    safe_intro = escape(copy['intro'])
    safe_note = escape(copy['note'])

    html_body = f"""<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:24px;background-color:#F6F3EB;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#171A18;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#FCFBF8;border:1px solid #CBB89E;border-radius:18px;overflow:hidden;">
    <tr>
      <td style="background:#142D27;padding:26px 28px;">
        <div style="font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#CBB89E;font-weight:700;">TripDNA · {safe_eyebrow}</div>
        <h1 style="margin:8px 0 0;font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:600;color:#F6F3EB;">{safe_heading}</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        <p style="margin:0 0 14px;font-size:15px;line-height:1.6;">Hello {safe_name},</p>
        <p style="margin:0 0 22px;font-size:14px;line-height:1.65;color:#48504B;">{safe_intro}</p>
        <div style="margin:0 auto 22px;padding:18px 20px;background:#EFEAE0;border:1px dashed #C7754E;border-radius:14px;text-align:center;">
          <div style="font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#6C746F;font-weight:700;margin-bottom:6px;">One-Time Verification Code</div>
          <div style="font-family:'Courier New',Courier,monospace;font-size:34px;font-weight:700;letter-spacing:0.28em;color:#142D27;">{safe_code}</div>
        </div>
        <p style="margin:0 0 10px;font-size:13px;color:#48504B;">This single-use code expires in <strong>{int(expires_minutes)} minutes</strong>. Never share it with anyone, including anyone claiming to represent TripDNA support.</p>
        <p style="margin:0;font-size:12px;color:#6C746F;line-height:1.55;">{safe_note}</p>
      </td>
    </tr>
    <tr>
      <td style="padding:16px 28px;background:#EFEAE0;border-top:1px solid #CBB89E;font-size:11px;color:#6C746F;">
        TripDNA Travel Atelier · Automated Security Notice
      </td>
    </tr>
  </table>
</body>
</html>"""

    text_body = (
        f"TripDNA - {copy['heading']}\n\n"
        f"Hello {recipient_name or 'Traveler'},\n"
        f"{copy['intro']}\n\n"
        f"Your 6-digit verification code: {otp_code}\n"
        f"Expires in {int(expires_minutes)} minutes. Single-use only.\n\n"
        f"{copy['note']}\n"
    )
    return copy['subject'], html_body, text_body


def _send_via_brevo(to_email, recipient_name, subject, html_body, text_body):
    api_key = (os.getenv('BREVO_API_KEY') or '').strip()
    sender_email = (os.getenv('EMAIL_FROM') or os.getenv('SMTP_USER') or '').strip()
    sender_name = (os.getenv('EMAIL_FROM_NAME') or 'TripDNA').strip()
    payload = json.dumps({
        'sender': {'name': sender_name, 'email': sender_email},
        'to': [{'email': to_email, 'name': (recipient_name or to_email)[:80]}],
        'subject': subject,
        'htmlContent': html_body,
        'textContent': text_body,
    }).encode('utf-8')
    req = Request(
        BREVO_API_URL,
        data=payload,
        method='POST',
        headers={
            'accept': 'application/json',
            'content-type': 'application/json',
            'api-key': api_key,
        },
    )
    with urlopen(req, timeout=12) as resp:
        status_code = getattr(resp, 'status', 200)
        if 200 <= status_code < 300:
            return {'ok': True, 'provider': 'brevo', 'status': 'sent'}
        return {'ok': False, 'provider': 'brevo', 'status': 'provider_error', 'error': 'Email provider rejected delivery.'}


def _send_via_resend(to_email, subject, html_body, text_body):
    api_key = (os.getenv('RESEND_API_KEY') or '').strip()
    sender_email = (os.getenv('EMAIL_FROM') or '').strip()
    sender_name = (os.getenv('EMAIL_FROM_NAME') or 'TripDNA').strip()
    payload = json.dumps({
        'from': f'{sender_name} <{sender_email}>',
        'to': [to_email],
        'subject': subject,
        'html': html_body,
        'text': text_body,
    }).encode('utf-8')
    req = Request(
        RESEND_API_URL,
        data=payload,
        method='POST',
        headers={
            'Authorization': f'Bearer {api_key}',
            'Content-Type': 'application/json',
        },
    )
    with urlopen(req, timeout=12) as resp:
        status_code = getattr(resp, 'status', 200)
        if 200 <= status_code < 300:
            return {'ok': True, 'provider': 'resend', 'status': 'sent'}
        return {'ok': False, 'provider': 'resend', 'status': 'provider_error', 'error': 'Email provider rejected delivery.'}


def _send_via_smtp(to_email, subject, html_body, text_body):
    host = (os.getenv('SMTP_HOST') or '').strip()
    port = int(os.getenv('SMTP_PORT') or 587)
    user = (os.getenv('SMTP_USER') or '').strip()
    password = (os.getenv('SMTP_PASSWORD') or '').strip()
    sender_email = (os.getenv('EMAIL_FROM') or user).strip()
    sender_name = (os.getenv('EMAIL_FROM_NAME') or 'TripDNA').strip()

    msg = EmailMessage()
    msg['Subject'] = subject
    msg['From'] = f'{sender_name} <{sender_email}>'
    msg['To'] = to_email
    msg.set_content(text_body)
    msg.add_alternative(html_body, subtype='html')

    ctx = ssl.create_default_context()
    if port == 465:
        with smtplib.SMTP_SSL(host, port, context=ctx, timeout=12) as srv:
            srv.login(user, password)
            srv.send_message(msg)
    else:
        with smtplib.SMTP(host, port, timeout=12) as srv:
            srv.ehlo()
            srv.starttls(context=ctx)
            srv.ehlo()
            srv.login(user, password)
            srv.send_message(msg)
    return {'ok': True, 'provider': 'smtp', 'status': 'sent'}


def send_otp_email(to_email, purpose, otp_code, recipient_name='', expires_minutes=10):
    """Send a 6-digit TripDNA HTML OTP email via configured live free-tier provider.

    Returns `{ok, provider, status, error?}`. Never simulates delivery or logs OTPs.
    """
    status_info = get_email_provider_status()
    if not status_info['configured']:
        return {
            'ok': False,
            'provider': 'none',
            'status': 'not_configured',
            'error': (
                'Email verification delivery is not configured on the server yet. '
                'Configure free-tier Brevo (BREVO_API_KEY + EMAIL_FROM) or SMTP credentials to enable real email OTPs.'
            ),
            'recommended_free_provider': status_info['recommended_free_provider'],
        }

    subject, html_body, text_body = build_otp_email(
        purpose=purpose,
        recipient_name=recipient_name,
        otp_code=otp_code,
        expires_minutes=expires_minutes,
    )

    provider = status_info['provider']
    try:
        if provider == 'brevo':
            return _send_via_brevo(to_email, recipient_name, subject, html_body, text_body)
        if provider == 'resend':
            return _send_via_resend(to_email, subject, html_body, text_body)
        if provider == 'smtp':
            return _send_via_smtp(to_email, subject, html_body, text_body)
    except HTTPError as exc:
        code = getattr(exc, 'code', 502)
        if code in (401, 403):
            return {
                'ok': False,
                'provider': provider,
                'status': 'auth_error',
                'error': 'Email provider rejected server credentials.',
            }
        return {
            'ok': False,
            'provider': provider,
            'status': 'provider_error',
            'error': 'Unable to deliver verification email through email provider.',
        }
    except (URLError, smtplib.SMTPException, OSError):
        return {
            'ok': False,
            'provider': provider,
            'status': 'network_error',
            'error': 'Network timeout reaching the email delivery service. Please try again.',
        }

    return {'ok': False, 'provider': 'none', 'status': 'not_configured', 'error': 'No active email provider configured.'}
