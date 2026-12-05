"""Train from backend with python -m app.ml.train."""
import hashlib
import json
import platform
from pathlib import Path

import joblib
import pandas as pd
import sklearn
import tldextract
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, precision_score, recall_score, roc_auc_score
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from app.services.feature_extractor import HOSTNAME_FEATURE_NAMES

DATA_PATH = Path(__file__).resolve().parents[3] / "data/processed/hostname_features.csv"
MODEL_DIR = Path(__file__).resolve().parent / "model"
SEED = 42
DEPTH_FEATURES = {"host_num_dots", "host_num_subdomains"}


def load_dataset():
    data = pd.read_csv(DATA_PATH, keep_default_na=False)
    if data["hostname"].duplicated().any() or set(data["label"]) != {0, 1}:
        raise ValueError("Expected unique hostnames and both binary labels.")
    if (data == "").any().any() or data.isna().any().any():
        raise ValueError("Expected complete rows.")
    return data


def split_dataset(data):
    extractor = tldextract.TLDExtract(suffix_list_urls=(), cache_dir=None, include_psl_private_domains=True)
    groups = data["hostname"].map(lambda host: extractor(host).top_domain_under_public_suffix or host)
    splitter = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=SEED)
    folds = [holdout for _, holdout in splitter.split(data, data["label"], groups)]
    indices = {"train": sorted([i for fold in folds[2:] for i in fold]),
               "validation": folds[1], "test": folds[0]}
    return {name: data.iloc[idx] for name, idx in indices.items()}, groups


def build_pipeline(features, estimator):
    numeric = [name for name in features if name != "host_tld"]
    preprocess = ColumnTransformer([
        ("numeric", StandardScaler(), numeric),
        ("suffix", OneHotEncoder(handle_unknown="ignore"), ["host_tld"]),
    ])
    return Pipeline([("preprocess", preprocess), ("classifier", estimator)])


def evaluate(pipeline, rows, features):
    truth = rows["label"]
    predictions = pipeline.predict(rows[features])
    probabilities = pipeline.predict_proba(rows[features])[:, 1]
    return {
        "accuracy": accuracy_score(truth, predictions),
        "precision": precision_score(truth, predictions, zero_division=0),
        "recall": recall_score(truth, predictions, zero_division=0),
        "f1": f1_score(truth, predictions, zero_division=0),
        "roc_auc": roc_auc_score(truth, probabilities),
        "confusion_matrix": confusion_matrix(truth, predictions, labels=[0, 1]).tolist(),
    }


def main():
    data = load_dataset()
    splits, groups = split_dataset(data)
    train, validation, test = (splits[name] for name in ("train", "validation", "test"))
    candidates = []
    winner = None
    for variant, excluded in (("all_hostname_features", set()), ("without_depth", DEPTH_FEATURES)):
        features = [name for name in HOSTNAME_FEATURE_NAMES if name not in excluded]
        estimators = {
            "logistic_regression": LogisticRegression(max_iter=1000, random_state=SEED),
            "random_forest": RandomForestClassifier(
                n_estimators=100, max_depth=18, min_samples_leaf=8, random_state=SEED, n_jobs=4
            ),
        }
        for name, estimator in estimators.items():
            pipeline = build_pipeline(features, estimator)
            pipeline.fit(train[features], train["label"])
            result = {"model": name, "variant": variant, "features": features,
                      "validation": evaluate(pipeline, validation, features)}
            print(json.dumps(result), flush=True)
            candidates.append(result)
            rank = (result["validation"]["f1"], result["validation"]["roc_auc"], variant == "without_depth")
            if winner is None or rank > winner[0]:
                winner = (rank, result, pipeline)

    _, selected, pipeline = winner
    metrics = {
        "dataset_sha256": hashlib.sha256(DATA_PATH.read_bytes()).hexdigest(),
        "python": platform.python_version(),
        "scikit_learn": sklearn.__version__,
        "seed": SEED,
        "split": "StratifiedGroupKFold, grouped by registrable domain (private suffixes included)",
        "splits": {name: {"rows": len(rows), "phishing": int(rows["label"].sum()),
                          "groups": int(groups.loc[rows.index].nunique())}
                   for name, rows in splits.items()},
        "selection": "Highest validation F1, then ROC-AUC, then fewer features",
        "training_bias": {
            "mean_dots_by_label": train.groupby("label")["host_num_dots"].mean().to_dict(),
            "mean_subdomains_by_label": train.groupby("label")["host_num_subdomains"].mean().to_dict(),
            "top_suffix_shares_by_label": {
                str(label): rows["host_tld"].value_counts(normalize=True).head(5).to_dict()
                for label, rows in train.groupby("label")
            },
        },
        "candidates": candidates,
        "selected": selected,
        "test": evaluate(pipeline, test, selected["features"]),
    }
    MODEL_DIR.mkdir(exist_ok=True)
    joblib.dump({"pipeline": pipeline, "metadata": metrics}, MODEL_DIR / "phishlens.joblib", compress=3)
    (MODEL_DIR / "metrics.json").write_text(json.dumps(metrics, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(metrics["test"]), flush=True)


if __name__ == "__main__":
    main()
