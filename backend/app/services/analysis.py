from urllib.parse import urlsplit

from app.schemas.analysis import AnalysisResponse, TechnicalAnalysis
from app.services.feature_extractor import extract_features
from app.services.prediction import PredictionService
from app.services.rules import analyze_rules
from app.utils.validators import validate_url


def analyze(raw_url: str, predictor: PredictionService) -> AnalysisResponse:
    url = validate_url(raw_url)
    probability = predictor.predict(url)
    rule_score, indicators = analyze_rules(url)
    score = rule_score
    if probability is not None:
        score = round(0.60 * probability * 100 + 0.40 * rule_score)
        # Keep strong lexical evidence visible even when the hostname looks routine.
        score = max(score, rule_score)
    if score >= 60:
        classification = "high"
        action = "Avoid opening the link or entering credentials. Report it if it was sent to you."
    elif score >= 30:
        classification = "moderate"
        action = "Verify the sender and destination through an independent channel before opening."
    else:
        classification = "low"
        action = "Check the address independently before sharing personal information."
    parsed = urlsplit(url)
    features = extract_features(url)
    return AnalysisResponse(
        risk_score=score,
        ml_phishing_probability=probability,
        rule_score=rule_score,
        classification=classification,
        indicators=indicators,
        technical=TechnicalAnalysis(
            scheme=parsed.scheme, hostname=parsed.hostname or "", port=parsed.port,
            url_length=features["url_length"], path_length=features["path_length"],
            query_parameter_count=features["num_query_params"], suffix=features["tld"],
            has_fragment=features["has_fragment"],
        ),
        recommendations=[action, "For sensitive tasks, open the service from a trusted bookmark or type its known address."],
    )
