import ipaddress
import re
from urllib.parse import parse_qsl, unquote, urlsplit

from app.schemas.analysis import Indicator
from app.services.feature_extractor import SUSPICIOUS_KEYWORDS, extract_domain, extract_features

PERCENT_ESCAPE = re.compile(r"%[0-9a-f]{2}", re.I)
REDIRECT_KEYS = {"redirect", "redirect_uri", "redirect_url", "next", "url", "return", "return_to", "continue", "dest"}


def analyze_rules(url: str):
    parsed = urlsplit(url)
    hostname = parsed.hostname or ""
    features = extract_features(url)
    domain = extract_domain(hostname)
    subdomains = [part for part in domain.subdomain.lower().split(".") if part and part != "www"]
    decoded_path = unquote(parsed.path)
    query = parse_qsl(parsed.query)
    keywords = sorted({kw for kw in SUSPICIOUS_KEYWORDS
                       if kw in unquote(f"{hostname}{parsed.path}?{parsed.query}").lower()})
    external_redirect = any(
        key.lower() in REDIRECT_KEYS and value.strip().lower().startswith(("http://", "https://", "//"))
        for key, value in query
    )
    try:
        ipaddress.ip_address(hostname)
        is_ip = True
    except ValueError:
        is_ip = False

    checks = [
        (keywords, "sensitive_keywords", 12, "Sensitive terms", "The URL contains terms such as " + ", ".join(keywords) + "."),
        (is_ip, "ip_host", 24, "IP address host", "The address uses a numeric IP address in place of a domain name."),
        (len(subdomains) >= 3, "subdomains", 17, "Deep subdomain structure", "The hostname has three or more leading subdomain labels."),
        (features["url_length"] >= 120, "long_url", 10, "Long URL", "The URL is at least 120 characters long, making it harder to inspect."),
        (len(PERCENT_ESCAPE.findall(url)) >= 3, "encoding", 10, "Repeated percent encoding", "Three or more characters are represented using percent escapes."),
        (external_redirect or decoded_path.startswith("//") or bool(re.search(r"https?://", decoded_path, re.I)),
         "redirect", 20, "Embedded destination", "A redirect parameter or path contains another URL-like destination."),
        (parsed.username is not None, "userinfo", 25, "User information in authority", "Text before @ can obscure the actual destination."),
        (features["num_special_chars"] >= 12, "special_characters", 8, "Many special characters", "The URL contains a high number of punctuation characters."),
        (len(hostname) >= 20 and features["hostname_entropy"] >= 4.1, "entropy", 9, "High hostname entropy", "The hostname has a relatively varied character distribution."),
        (any(ord(char) > 127 for char in hostname) or "xn--" in hostname, "internationalized", 8,
         "Internationalized hostname", "Check the spelling closely because some characters can look alike."),
        (parsed.scheme == "http", "unencrypted", 8, "No HTTPS", "The URL specifies an unencrypted HTTP connection."),
    ]
    indicators = [
        Indicator(id=key, points=points, title=title, explanation=explanation)
        for triggered, key, points, title, explanation in checks if triggered
    ]
    return min(100, sum(rule.points for rule in indicators)), indicators
