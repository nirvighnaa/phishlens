import math
import re
from collections import Counter
from urllib.parse import urlparse

import tldextract

extract_domain = tldextract.TLDExtract(suffix_list_urls=(), cache_dir=None)

SUSPICIOUS_KEYWORDS = [
    "login", "signin", "verify", "account", "update", "secure",
    "banking", "confirm", "password", "webscr", "billing",
]

IP_PATTERN = re.compile(
    r"^(?:(?:25[0-5]|2[0-4]\d|[01]?\d?\d)\.){3}"
    r"(?:25[0-5]|2[0-4]\d|[01]?\d?\d)$"
)

# Features the ML model is trained on. Hostname-level only: the training
# dataset's legitimate URLs are all bare homepages, so path/query/HTTPS
# features would let the model "cheat" (see docs/methodology.md).
# Path-level and HTTPS signals are handled by the rule engine instead.
HOSTNAME_FEATURE_NAMES = [
    "host_length",
    "host_num_dots",
    "host_num_hyphens",
    "host_num_digits",
    "host_digit_ratio",
    "host_num_subdomains",
    "host_longest_label",
    "host_entropy",
    "host_is_ip",
    "host_has_suspicious_keyword",
    "host_tld",
]


def _shannon_entropy(text: str) -> float:
    """
    Measures randomness of a string. High entropy hostnames
    (e.g. 'x7f2k9q.com') are a common phishing/DGA indicator.
    """
    if not text:
        return 0.0
    counts = Counter(text)
    length = len(text)
    return -sum((c / length) * math.log2(c / length) for c in counts.values())


def normalized_hostname(url: str) -> str:
    """
    Lowercased hostname with a leading 'www.' removed. 'www' is a
    presentation prefix, not evidence either way, so we ignore it.
    """
    hostname = (urlparse(url).hostname or "").lower()
    return hostname[4:] if hostname.startswith("www.") else hostname


def extract_hostname_features(url: str) -> dict:
    """
    Hostname-level features used as ML model input.
    Assumes the URL has already passed validate_url().
    """
    host = normalized_hostname(url)
    extracted = extract_domain(url)

    subdomain_parts = [p for p in extracted.subdomain.split(".") if p]
    if subdomain_parts and subdomain_parts[0] == "www":
        subdomain_parts = subdomain_parts[1:]

    labels = [label for label in host.split(".") if label]
    digit_count = sum(c.isdigit() for c in host)

    return {
        "host_length": len(host),
        "host_num_dots": host.count("."),
        "host_num_hyphens": host.count("-"),
        "host_num_digits": digit_count,
        "host_digit_ratio": round(digit_count / len(host), 3) if host else 0.0,
        "host_num_subdomains": len(subdomain_parts),
        "host_longest_label": max((len(label) for label in labels), default=0),
        "host_entropy": round(_shannon_entropy(host), 3),
        "host_is_ip": bool(IP_PATTERN.match(host)),
        "host_has_suspicious_keyword": any(kw in host for kw in SUSPICIOUS_KEYWORDS),
        "host_tld": extracted.suffix or "no_tld",
    }


def extract_features(url: str) -> dict:
    """
    Full-URL lexical features (Phase 4). Not used as ML input; these feed
    the rule engine and the technical-analysis view.
    Assumes the URL has already passed validate_url().
    """
    parsed = urlparse(url)
    hostname = parsed.hostname or ""
    extracted = extract_domain(url)

    subdomain = extracted.subdomain
    subdomain_count = len(subdomain.split(".")) if subdomain else 0

    path = parsed.path or ""
    query = parsed.query or ""

    return {
        "url_length": len(url),
        "hostname_length": len(hostname),
        "path_length": len(path),
        "query_length": len(query),
        "has_fragment": bool(parsed.fragment),

        "num_dots": url.count("."),
        "num_hyphens": url.count("-"),
        "num_underscores": url.count("_"),
        "num_digits": sum(c.isdigit() for c in url),
        "num_special_chars": len(re.findall(r"[@%&=\$!\*]", url)),
        "num_query_params": query.count("&") + 1 if query else 0,

        "num_subdomains": subdomain_count,
        "is_ip_address": bool(IP_PATTERN.match(hostname)),
        "is_https": parsed.scheme == "https",

        "has_at_symbol": "@" in url,
        "has_double_slash_redirect": "//" in path,
        "has_encoded_chars": "%" in url,

        "has_suspicious_keyword": any(
            kw in url.lower() for kw in SUSPICIOUS_KEYWORDS
        ),

        "hostname_entropy": round(_shannon_entropy(hostname), 3),

        "tld": extracted.suffix,
    }