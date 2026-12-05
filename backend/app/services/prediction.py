from pathlib import Path

import joblib
import pandas as pd
import sklearn

from app.services.feature_extractor import HOSTNAME_FEATURE_NAMES, extract_hostname_features
from app.utils.validators import validate_url

DEFAULT_MODEL_PATH = Path(__file__).resolve().parents[1] / "ml/model/phishlens.joblib"


class PredictionService:
    def __init__(self, path: Path = DEFAULT_MODEL_PATH):
        self.pipeline = None
        self.metadata = None
        self.features = []
        try:
            artifact = joblib.load(path)
            metadata = artifact["metadata"]
            features = metadata["selected"]["features"]
            pipeline = artifact["pipeline"]
            if (
                metadata["scikit_learn"] != sklearn.__version__
                or not features
                or not set(features).issubset(HOSTNAME_FEATURE_NAMES)
                or list(pipeline.classes_) != [0, 1]
                or list(pipeline.feature_names_in_) != features
            ):
                return
            self.pipeline, self.metadata, self.features = pipeline, metadata, features
        except Exception:
            # Load only the operator-managed artifact. Serving rules still works without it.
            return

    def predict(self, url: str) -> float | None:
        clean = validate_url(url)
        if self.pipeline is None:
            return None
        try:
            row = pd.DataFrame([extract_hostname_features(clean)], columns=self.features)
            probability = float(self.pipeline.predict_proba(row)[0, 1])
        except Exception:
            return None
        return probability if 0 <= probability <= 1 else None
