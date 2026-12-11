"""Cryptographic 6-digit OTP generation, salted HMAC-SHA256 hashing, cooldowns & validation."""
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import json
import re
import secrets

from models import db, User, EmailOtpChallenge

EMAIL_REGEX = re.compile(r'^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$')
ALLOWED_OTP_PURPOSES = frozenset({'register', 'login_otp', 'password_reset', 'link_google'})

OTP_LENGTH = 6
OTP_TTL_SECONDS = 600          # 10 minutes
OTP_COOLDOWN_SECONDS = 60      # 1 minute between resends
OTP_MAX_ATTEMPTS = 5           # 5 wrong guesses locks challenge
OTP_MAX_PER_HOUR = 5           # Max 5 requests per email/purpose per hour


class OtpRateLimitError(Exception):
    def __init__(self, message, retry_after_seconds=60):
        super().__init__(message)
        self.message = message
        self.retry_after_seconds = int(max(1, retry_after_seconds))


def _utc_now():
    return datetime.now(timezone.utc)


def _as_utc(dt):
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def normalize_email(raw):
    if not isinstance(raw, str):
        return ''
    cleaned = raw.strip().lower()
    if any(ch in cleaned for ch in ('\r', '\n', '\x00')) or len(cleaned) > 120:
        return ''
    if not EMAIL_REGEX.match(cleaned):
        return ''
    return cleaned


def validate_password_strength(password):
    """Enforce production password strength (8..128 chars, mixed classes) and return structured feedback."""
    if not isinstance(password, str):
        return False, 0, ['Password must be text.']
    issues = []
    if len(password) < 8:
        issues.append('Password must be at least 8 characters.')
    if len(password) > 128:
        issues.append('Password must not exceed 128 characters.')
    has_lower = any('a' <= c <= 'z' for c in password)
    has_upper = any('A' <= c <= 'Z' for c in password)
    has_digit = any('0' <= c <= '9' for c in password)
    has_symbol = any(not c.isalnum() for c in password)
    classes = sum((has_lower, has_upper, has_digit, has_symbol))
    if classes < 3:
        issues.append('Use at least 3 of: uppercase letter, lowercase letter, number, symbol.')
    score = 0
    if len(password) >= 8:
        score += 1
    if len(password) >= 12:
        score += 1
    if classes >= 3:
        score += 1
    if classes == 4 and len(password) >= 10:
        score += 1
    return len(issues) == 0, score, issues


def generate_unique_username(full_name, email):
    """Derive a clean unique username from full_name or email prefix."""
    base_src = (full_name or '').strip() or email.split('@')[0]
    slug = re.sub(r'[^a-zA-Z0-9_]+', '_', base_src).strip('_').lower()
    if len(slug) < 3:
        slug = f'traveler_{slug or "dna"}'
    slug = slug[:64]
    if not User.query.filter_by(username=slug).first():
        return slug
    for _ in range(12):
        candidate = f'{slug[:58]}_{secrets.token_hex(2)}'
        if not User.query.filter_by(username=candidate).first():
            return candidate
    return f'traveler_{secrets.token_hex(5)}'


def generate_otp_code():
    """Generate a cryptographically random 6-digit numeric OTP string."""
    return f'{secrets.randbelow(1_000_000):06d}'


def hash_otp_code(secret_key, email, purpose, nonce, otp_code):
    """Compute keyed HMAC-SHA256 digest over challenge context + OTP."""
    key_bytes = str(secret_key or 'tripdna-otp-fallback').encode('utf-8')
    msg_bytes = f'{email}|{purpose}|{nonce}|{otp_code}'.encode('utf-8')
    return hmac.new(key_bytes, msg_bytes, hashlib.sha256).hexdigest()


def check_otp_rate_limits(email, purpose):
    """Verify resend cooldown (60s) and hourly quota (5/hr) without creating a challenge yet."""
    now = _utc_now()
    latest = (
        EmailOtpChallenge.query
        .filter_by(email=email, purpose=purpose)
        .order_by(EmailOtpChallenge.created_at.desc(), EmailOtpChallenge.id.desc())
        .first()
    )
    if latest and latest.created_at:
        elapsed = (now - _as_utc(latest.created_at)).total_seconds()
        if elapsed < OTP_COOLDOWN_SECONDS:
            wait_s = int(OTP_COOLDOWN_SECONDS - elapsed) + 1
            raise OtpRateLimitError(
                f'Please wait {wait_s} seconds before requesting another verification code.',
                retry_after_seconds=wait_s,
            )

    hour_cutoff = now - timedelta(hours=1)
    recent_rows = (
        EmailOtpChallenge.query
        .filter(
            EmailOtpChallenge.email == email,
            EmailOtpChallenge.purpose == purpose,
            EmailOtpChallenge.created_at >= hour_cutoff.replace(tzinfo=None),
        )
        .count()
    )
    if recent_rows >= OTP_MAX_PER_HOUR:
        raise OtpRateLimitError(
            'Too many verification code requests for this email. Please wait before trying again.',
            retry_after_seconds=600,
        )


def issue_otp_challenge(secret_key, email, purpose, payload_dict=None, request_ip=None, ttl_seconds=OTP_TTL_SECONDS):
    """Create hashed single-use OTP challenge and invalidate earlier unused challenges."""
    if purpose not in ALLOWED_OTP_PURPOSES:
        raise ValueError(f'Unsupported OTP purpose: {purpose}')

    check_otp_rate_limits(email, purpose)

    # Invalidate older active challenges for the same email & purpose
    EmailOtpChallenge.query.filter_by(
        email=email,
        purpose=purpose,
        invalidated=False,
    ).update({'invalidated': True})

    now = _utc_now()
    nonce = secrets.token_hex(16)
    otp_code = generate_otp_code()
    digest = hash_otp_code(secret_key, email, purpose, nonce, otp_code)

    challenge = EmailOtpChallenge(
        email=email,
        purpose=purpose,
        nonce=nonce,
        code_hash=digest,
        payload_json=json.dumps(payload_dict) if payload_dict is not None else None,
        attempts=0,
        max_attempts=OTP_MAX_ATTEMPTS,
        expires_at=now + timedelta(seconds=int(ttl_seconds)),
        used_at=None,
        invalidated=False,
        request_ip=(request_ip or '')[:64] or None,
    )
    db.session.add(challenge)
    db.session.commit()
    return challenge, otp_code


def rollback_failed_delivery_challenge(challenge):
    """Remove un-delivered challenge if upstream email provider failed so cooldown does not punish user."""
    if not challenge:
        return
    try:
        db.session.delete(challenge)
        db.session.commit()
    except Exception:
        db.session.rollback()


def verify_otp_challenge(secret_key, email, purpose, raw_otp):
    """Verify 6-digit OTP safely with attempt limits, expiry & single-use invalidation.

    Returns `(ok: bool, data_or_error_msg, http_status: int)`.
    """
    otp_str = str(raw_otp or '').strip()
    if len(otp_str) != OTP_LENGTH or not otp_str.isdigit():
        return False, 'Enter the 6-digit verification code sent to your email.', 400

    challenge = (
        EmailOtpChallenge.query
        .filter_by(email=email, purpose=purpose, invalidated=False)
        .order_by(EmailOtpChallenge.created_at.desc(), EmailOtpChallenge.id.desc())
        .first()
    )
    if not challenge or challenge.used_at is not None:
        return False, 'Invalid or expired verification code.', 400

    now = _utc_now()
    if _as_utc(challenge.expires_at) < now:
        challenge.invalidated = True
        db.session.commit()
        return False, 'Verification code has expired. Request a new code.', 400

    if challenge.attempts >= challenge.max_attempts:
        challenge.invalidated = True
        db.session.commit()
        return False, 'Maximum verification attempts exceeded. Request a new code.', 429

    expected_hash = hash_otp_code(secret_key, email, purpose, challenge.nonce, otp_str)
    if not hmac.compare_digest(expected_hash, challenge.code_hash):
        challenge.attempts += 1
        locked = challenge.attempts >= challenge.max_attempts
        if locked:
            challenge.invalidated = True
        db.session.commit()
        if locked:
            return False, 'Maximum verification attempts exceeded. Request a new code.', 429
        return False, 'Invalid or expired verification code.', 400

    # Mark challenge single-use atomically
    challenge.used_at = now
    challenge.invalidated = True
    db.session.commit()

    payload = {}
    if challenge.payload_json:
        try:
            payload = json.loads(challenge.payload_json)
        except Exception:
            payload = {}
    return True, payload, 200
