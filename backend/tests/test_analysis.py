from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.api.routes.analysis import AnalysisLimiter
from app.services.analysis import analyze
from app.services.feature_extractor import HOSTNAME_FEATURE_NAMES, extract_domain, extract_hostname_features
from app.services.prediction import PredictionService
from app.services.rules import analyze_rules
from app.utils.validators import URLValidationError, validate_url


@pytest.mark.parametrize("raw", [
    "", " ", "ftp://example.com", "javascript:alert(1)", "https://",
    "https://example.com:65536", "https://user@example.com\\@elsewhere.com",
    "https://example.com\n.other", "https://[::1]extra", "https://-bad.com",
    "https://example.com:0", "https://example.com/" + "a" * 2048,
])
def test_invalid_url(raw):
    with pytest.raises(URLValidationError):
        validate_url(raw)


@pytest.mark.parametrize("raw", [
    "HTTPS://example.com", "example.com", "https://bücher.de/a%20b",
    "http://[::1]:8080/?a=1", "http://127.0.0.1/", "http://localhost",
])
def test_valid_url(raw):
    assert validate_url(raw)


def test_hostname_features_and_offline_extraction():
    url = "https://www.portal.example.co.uk/a?token=value"
    with patch("requests.sessions.Session.request", side_effect=AssertionError("Network request")):
        features = extract_hostname_features(validate_url(url))
        assert extract_domain.suffix_list_urls == ()
    assert list(features) == HOSTNAME_FEATURE_NAMES
    assert features["host_length"] == len("portal.example.co.uk")
    assert features["host_tld"] == "co.uk"
    assert features["host_num_subdomains"] == 1
    assert features == extract_hostname_features("http://www.portal.example.co.uk/other")


def test_rules_score_and_https():
    assert analyze_rules("https://example.com") == (0, [])
    total, indicators = analyze_rules(
        "http://user@[::1]/verify?next=https%3A%2F%2Fexample.org"
    )
    assert {"ip_host", "redirect", "encoding", "userinfo", "unencrypted", "sensitive_keywords"} <= {
        item.id for item in indicators
    }
    assert total == min(100, sum(item.points for item in indicators))


def test_prediction_fallback_and_input(tmp_path):
    service = PredictionService(tmp_path / "missing.joblib")
    assert service.predict("https://a.example.com") is None
    with pytest.raises(URLValidationError):
        service.predict("file:///secret")


def test_trained_prediction_for_new_hostnames():
    service = PredictionService()
    assert service.metadata is not None
    first = service.predict("https://abc-7261.example.invalid/auth")
    assert first is not None and 0 <= first <= 1
    assert service.predict("http://abc-7261.example.invalid/other?x=3") == first
    with patch.object(service.pipeline, "predict_proba", side_effect=ValueError):
        assert service.predict("https://abc-7261.example.invalid") is None


def test_hybrid_blend_rule_floor_and_fallback():
    service = PredictionService()
    with patch.object(service, "predict", return_value=0.8):
        result = analyze("https://example.com", service)
        assert (result.risk_score, result.classification) == (48, "moderate")
    with patch.object(service, "predict", return_value=0.01):
        result = analyze("http://agent@127.0.0.1/login?next=https://example.org", service)
        assert result.risk_score == result.rule_score >= 60
    with patch.object(service, "predict", return_value=None):
        result = analyze("http://example.com", service)
        assert result.risk_score == result.rule_score == 8
        assert result.ml_phishing_probability is None


def test_endpoints_and_query_privacy():
    with TestClient(app) as client, patch("socket.create_connection", side_effect=AssertionError("Outbound call")):
        assert client.get("/api/health").json()["status"] == "ok"
        assert client.get("/api/model").json()["available"]
        assert "/api/analyze" in client.get("/openapi.json").json()["paths"]
        response = client.post("/api/analyze", json={"url": "https://public-case-872.example.test/path?token=private-8341"})
        assert response.status_code == 200
        assert response.json()["ml_phishing_probability"] is not None
        assert response.json()["technical"]["hostname"] == "public-case-872.example.test"
        assert "private-8341" not in response.text


def test_errors_rate_limit_and_cors():
    with TestClient(app) as client:
        bad = client.post("/api/analyze", json={"url": ["secret"]})
        assert bad.status_code == 422
        assert "secret" not in bad.text
        assert client.post("/api/analyze", json={"url": "file:///secret"}).status_code == 400
        app.state.analysis_limiter = AnalysisLimiter(1)
        assert client.post("/api/analyze", json={"url": "example.com"}).status_code == 200
        limited = client.post("/api/analyze", json={"url": "example.com"})
        assert limited.status_code == 429
        assert "Retry-After" in limited.headers
        heads = {"Access-Control-Request-Method": "POST"}
        assert client.options("/api/analyze", headers=heads | {"Origin": "https://other.example"}).status_code == 400
        assert client.options("/api/analyze", headers=heads | {"Origin": "http://localhost:5173"}).status_code == 200
