"""
Builds the hostname-level training set from the raw PhiUSIIL dataset.

Why hostname-only: the dataset's legitimate URLs are all bare HTTPS
homepages (no path, no query), so path/query/HTTPS features would leak
the label. See docs/methodology.md.

Run from backend/ with the venv active:
    python app/ml/prepare_dataset.py
"""

import sys
from pathlib import Path

import pandas as pd

# Allow running this script directly (adds backend/ to the import path)
sys.path.append(str(Path(__file__).resolve().parents[2]))

from app.services.feature_extractor import (
    HOSTNAME_FEATURE_NAMES,
    extract_hostname_features,
    normalized_hostname,
)
from app.utils.validators import URLValidationError, validate_url

ROOT = Path(__file__).resolve().parents[3]
RAW_PATH = ROOT / "data" / "raw" / "PhiUSIIL_Phishing_URL_Dataset.csv"
OUT_PATH = ROOT / "data" / "processed" / "hostname_features.csv"


def main():
    df = pd.read_csv(RAW_PATH, usecols=["URL", "label"])
    print(f"Raw rows: {len(df)}")

    before = len(df)
    df = df.dropna(subset=["URL", "label"]).drop_duplicates(subset=["URL"])
    print(f"Dropped {before - len(df)} rows (missing values or duplicate URLs)")

    # Source convention (UCI dataset page): 1 = legitimate, 0 = phishing.
    # Our convention everywhere else: 1 = phishing, 0 = legitimate.
    df["label"] = (df["label"] == 0).astype(int)

    # Check the hypothesis from the EDA: do legitimate URLs mostly start with www.?
    had_www = df["URL"].str.contains(r"^https?://www\.", case=False, regex=True)
    print("\nShare of URLs starting with 'www.' (0=legitimate, 1=phishing):")
    print(had_www.groupby(df["label"]).mean().round(3))

    rows = []
    skipped = 0
    for n, (url, label) in enumerate(zip(df["URL"], df["label"]), start=1):
        try:
            clean = validate_url(str(url))
            feats = extract_hostname_features(clean)
            feats["hostname"] = normalized_hostname(clean)
            feats["label"] = int(label)
            rows.append(feats)
        except (URLValidationError, ValueError):
            skipped += 1
        if n % 50000 == 0:
            print(f"  processed {n} rows...")

    out = pd.DataFrame(rows)
    print(f"\nExtracted {len(out)} rows, skipped {skipped} that failed validation")

    # Hostnames that appear under BOTH labels are ambiguous at hostname level.
    before = len(out)
    label_counts = out.groupby("hostname")["label"].nunique()
    conflicting = label_counts[label_counts > 1].index
    out = out[~out["hostname"].isin(conflicting)]
    print(
        f"Dropped {before - len(out)} rows whose hostname appears under both "
        f"labels ({len(conflicting)} hostnames)"
    )

    # One row per hostname, so the same host can't end up in train AND test.
    before = len(out)
    out = out.drop_duplicates(subset=["hostname"])
    print(f"Dropped {before - len(out)} duplicate-hostname rows")

    print("\nFinal shape:", out.shape)
    print("Label distribution (1=phishing, 0=legitimate):")
    print(out["label"].value_counts())

    print("\nFeature means by label:")
    print(out.drop(columns=["hostname", "host_tld"]).groupby("label").mean().T)

    for lbl, name in [(0, "legitimate"), (1, "phishing")]:
        print(f"\nTop TLDs - {name}:")
        print(out.loc[out["label"] == lbl, "host_tld"].value_counts(normalize=True).head(5).round(3))

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    out[["hostname"] + HOSTNAME_FEATURE_NAMES + ["label"]].to_csv(OUT_PATH, index=False)
    print(f"\nSaved to: {OUT_PATH}")


if __name__ == "__main__":
    main()