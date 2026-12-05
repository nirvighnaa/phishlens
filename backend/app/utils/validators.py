import ipaddress
import re
from urllib.parse import urlsplit


class URLValidationError(ValueError):
    """A submitted URL failed validation."""


MAX_URL_LENGTH = 2048
SCHEME = re.compile(r"^[a-z][a-z\d+.\-]*://", re.I | re.ASCII)
DNS_LABEL = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", re.I | re.ASCII)


def validate_url(raw_url: str) -> str:
    if not isinstance(raw_url, str) or not raw_url.strip():
        raise URLValidationError("URL cannot be empty.")
    if len(raw_url) > MAX_URL_LENGTH:
        raise URLValidationError(f"URL exceeds {MAX_URL_LENGTH} characters.")

    url = raw_url.strip()
    if any(char.isspace() or ord(char) < 32 or ord(char) == 127 for char in url) or "\\" in url:
        raise URLValidationError("URL contains spaces or unsupported characters.")
    if not SCHEME.match(url):
        url = "https://" + url
    try:
        parsed = urlsplit(url)
        host = parsed.hostname
        port = parsed.port
    except ValueError as exc:
        raise URLValidationError("URL has an invalid host or port.") from exc
    if parsed.scheme not in {"http", "https"}:
        raise URLValidationError("Only HTTP and HTTPS URLs are supported.")
    if not host or port == 0 or parsed.netloc.endswith(":"):
        raise URLValidationError("URL has an invalid host or port.")

    authority = parsed.netloc.rsplit("@", 1)[-1]
    if authority.startswith("["):
        if not re.fullmatch(r"\[[0-9A-Fa-f:.]+\](?::[0-9]+)?", authority):
            raise URLValidationError("URL has an invalid IPv6 authority.")
    else:
        try:
            ascii_host = host.removesuffix(".").encode("idna").decode("ascii")
        except UnicodeError as exc:
            raise URLValidationError("URL has an invalid hostname.") from exc
        if len(ascii_host) > 253 or not all(DNS_LABEL.fullmatch(label) for label in ascii_host.split(".")):
            raise URLValidationError("URL has an invalid hostname.")
    if not authority.startswith("[") and ":" in host:
        raise URLValidationError("IPv6 addresses require brackets.")
    if authority.startswith("["):
        try:
            ipaddress.IPv6Address(host)
        except ValueError as exc:
            raise URLValidationError("URL has an invalid IPv6 address.") from exc
    return url
