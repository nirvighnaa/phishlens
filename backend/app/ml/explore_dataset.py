"""
Exploratory Data Analysis (EDA) on the processed feature dataset.
Purpose: understand feature distributions and label balance BEFORE training,
so we can catch broken/uninformative features early.

Run from backend/ with the venv active:
    python app/ml/explore_dataset.py
"""

from pathlib import Path

import pandas as pd

DATA_PATH = Path(__file__).resolve().parents[3] / "data" / "processed" / "hostname_features.csv"


def main():
    df = pd.read_csv(DATA_PATH, keep_default_na=False)

    print("=" * 60)
    print("SHAPE")
    print("=" * 60)
    print(df.shape)

    print("\n" + "=" * 60)
    print("COLUMN TYPES")
    print("=" * 60)
    print(df.dtypes)

    print("\n" + "=" * 60)
    print("LABEL BALANCE (0=legitimate, 1=phishing)")
    print("=" * 60)
    print(df["label"].value_counts())
    print(df["label"].value_counts(normalize=True).round(3))

    print("\n" + "=" * 60)
    print("MISSING VALUES PER COLUMN")
    print("=" * 60)
    print(df.isnull().sum())

    print("\n" + "=" * 60)
    print("NUMERIC FEATURE SUMMARY STATISTICS")
    print("=" * 60)
    numeric_cols = df.select_dtypes(include=["number", "bool"]).columns
    print(df[numeric_cols].describe().T)

    print("\n" + "=" * 60)
    print("CHECK FOR CONSTANT/USELESS COLUMNS (same value in >99% of rows)")
    print("=" * 60)
    for col in df.columns:
        top_freq = df[col].value_counts(normalize=True).iloc[0]
        if top_freq > 0.99:
            print(f"  WARNING: '{col}' is {top_freq:.1%} the same value — likely uninformative")

    print("\n" + "=" * 60)
    print("CATEGORICAL COLUMN: 'host_tld' — top 10 values")
    print("=" * 60)
    print(df["host_tld"].value_counts().head(10))

    print("\n" + "=" * 60)
    print("FEATURE MEANS SPLIT BY LABEL (phishing vs legitimate)")
    print("=" * 60)
    print(df.groupby("label")[numeric_cols.drop("label")].mean().T)


if __name__ == "__main__":
    main()