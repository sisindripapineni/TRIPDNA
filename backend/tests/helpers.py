"""Shared test helpers for creating OTP-verified / seeded users without legacy bypass endpoints."""
from datetime import datetime, timezone
from werkzeug.security import generate_password_hash

from models import User, db


def create_verified_user(
    client,
    username='tester1',
    email='tester1@example.com',
    password='Password!123',
    *,
    role='user',
    country='India',
    budget_pref='Moderate',
    travel_style='Solo Traveler',
    remember_me=True,
    full_name=None,
):
    """Seed an email-verified user in the isolated test DB and sign in via /api/login."""
    now = datetime.now(timezone.utc)
    clean_email = email.strip().lower()
    with client.application.app_context():
        user = User.query.filter_by(email=clean_email).first()
        if not user:
            user = User(
                username=username,
                full_name=full_name or username,
                email=clean_email,
                password_hash=generate_password_hash(password),
                role=role,
                email_verified=True,
                auth_provider='password',
                country=country,
                budget_pref=budget_pref,
                travel_style=travel_style,
                terms_accepted_at=now,
                privacy_accepted_at=now,
                token_version=1,
            )
            db.session.add(user)
            db.session.commit()

    res = client.post(
        '/api/login',
        json={'email': clean_email, 'password': password, 'remember_me': remember_me},
    )
    return res, res.get_json()


def auth_headers_for(client, username='tester1', email='tester1@example.com', password='Password!123', **kwargs):
    """Return Bearer Authorization headers for a verified test user."""
    res, data = create_verified_user(client, username=username, email=email, password=password, **kwargs)
    assert res.status_code == 200, f"Verified login failed in test helper: {data}"
    return {'Authorization': f"Bearer {data['token']}"}
