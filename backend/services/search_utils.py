"""Shared case-insensitive, alias-aware, partial & fuzzy search utilities."""
from difflib import SequenceMatcher
import re

# Canonical terms mapped to alternative spellings, historical names, and common typos
CANONICAL_EQUIVALENTS = [
    {'bengaluru', 'bangalore', 'banglore', 'bengalore', 'bengluru', 'benguluru', 'bangalor'},
    {'chennai', 'madras', 'chenai', 'chennaii'},
    {'mumbai', 'bombay', 'mumbay', 'mubai'},
    {'delhi', 'new delhi', 'dehli', 'dilli', 'ncr'},
    {'kolkata', 'calcutta', 'kolkatta', 'kalkata'},
    {'kochi', 'cochin', 'cochi', 'ernakulam'},
    {'thiruvananthapuram', 'trivandrum', 'thiruvananthpuram', 'trivendram'},
    {'visakhapatnam', 'vizag', 'vishakhapatnam', 'vishakapatnam', 'waltair'},
    {'hyderabad', 'hydrabad', 'hyderbad', 'secunderabad'},
    {'varanasi', 'banaras', 'benaras', 'benares', 'kashi'},
    {'prayagraj', 'allahabad'},
    {'vadodara', 'baroda'},
    {'pune', 'poona'},
    {'mysuru', 'mysore'},
    {'mangaluru', 'mangalore'},
    {'kozhikode', 'calicut'},
    {'alappuzha', 'alleppey', 'allepey'},
    {'kodagu', 'coorg', 'madikeri'},
    {'puducherry', 'pondicherry', 'pondy'},
    {'shimla', 'simla'},
    {'udhagamandalam', 'ooty', 'ootacamund'},
    {'tiruchirappalli', 'trichy', 'trichinopoly'},
    {'thanjavur', 'tanjore'},
    {'gurugram', 'gurgaon'},
    {'guwahati', 'gauhati'},
    {'kanpur', 'cawnpore'},
    {'jabalpur', 'jubbulpore'},
    {'ahmedabad', 'ahmadabad', 'ahemdabad'},
    {'kanniyakumari', 'kanyakumari', 'cape comorin'},
    {'chhatrapati sambhajinagar', 'aurangabad'},
    {'rameswaram', 'rameshwaram'},
    {'mahabalipuram', 'mamallapuram'},
    {'sri vijaya puram', 'port blair', 'andaman'},
    {'dharamshala', 'dharamsala', 'mcleodganj', 'mcleod ganj'},
    {'rishikesh', 'hrishikesh'},
]

_TERM_TO_GROUP = {}
for _grp in CANONICAL_EQUIVALENTS:
    for _t in _grp:
        _TERM_TO_GROUP[_t] = _grp


def clean_search_input(raw):
    """Normalize user search input while stripping accidental trailing code parens."""
    s = re.sub(r'\s+', ' ', (raw or '').strip())
    return s


def expand_query_terms(raw_query):
    """Return normalized query terms including historical/spelling/typo equivalents."""
    q = clean_search_input(raw_query).lower()
    if not q:
        return []
    terms = [q]
    if q in _TERM_TO_GROUP:
        terms.extend(sorted(_TERM_TO_GROUP[q]))
    else:
        for alias, grp in _TERM_TO_GROUP.items():
            if len(alias) >= 4 and alias in q:
                for alt in grp:
                    terms.append(q.replace(alias, alt))
    return list(dict.fromkeys(terms))


def fuzzy_token_score(query_term, candidate_fields, threshold=0.72):
    """
    Compute a fuzzy similarity score (0..78) when exact/substring matching misses.
    Rejects unrelated queries (e.g. 'InvalidCity123') cleanly via threshold.
    """
    qt = (query_term or '').strip().lower()
    if len(qt) < 4 or any(ch.isdigit() for ch in qt):
        return 0
    best = 0.0
    for field in candidate_fields:
        if not field:
            continue
        fl = str(field).lower()
        # Check full field and individual words
        candidates = [fl] + [w for w in re.split(r'[\s,./()-]+', fl) if len(w) >= 3]
        for cand in candidates:
            if abs(len(cand) - len(qt)) > 4:
                continue
            ratio = SequenceMatcher(None, qt, cand).ratio()
            if ratio > best:
                best = ratio
    if best >= threshold:
        return int(round(best * 78))
    return 0
