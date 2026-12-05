# Hostname model methodology

PhishLens uses the [PhiUSIIL Phishing URL Dataset](https://archive.ics.uci.edu/dataset/967/phiusiil+phishing+url+dataset). The local preparation script removes malformed URLs and duplicates, discards hostnames with conflicting labels, and converts the source labels to 0 for legitimate and 1 for phishing. The training snapshot has 218,479 unique hostnames, including 134,792 legitimate and 83,687 phishing samples, with 11 features and zero missing values.

The source’s legitimate URLs are bare HTTPS homepages. Using protocol, path or query in ML would let the classifier learn the collection process. The model sees only engineered hostname features. The raw hostname is used to group rows by registrable domain, including private public-suffix entries. The model never receives the hostname string itself.

Seed 42 and a stratified group split allocate three folds to training, one to validation, and one to test, with 131,086, 43,697 and 43,696 rows respectively. Standard scaling and one-hot encoding are fitted on training rows only, with unseen suffixes ignored at inference. Each model uses a 0.5 prediction cutoff for classification metrics. Selection maximizes validation F1, with ROC-AUC and fewer features as tiebreakers. The selected fitted pipeline is evaluated once on the held-out test split.

| Model | Features | Accuracy | Precision | Recall | F1 | ROC-AUC |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Logistic regression | All | 86.31% | 93.82% | 68.80% | 79.38% | 0.8938 |
| Logistic regression | Without depth | 86.05% | 93.77% | 68.11% | 78.90% | 0.8927 |
| Random forest | All | 84.13% | 92.21% | 63.97% | 75.54% | 0.8648 |
| Random forest | Without depth | 81.10% | 89.94% | 57.04% | 69.81% | 0.8643 |

All-feature logistic regression had the highest validation F1 and ROC-AUC. Training phishing hostnames averaged 1.76 dots and 0.73 subdomains, compared with 1.16 dots and 0.03 subdomains for legitimate hostnames. Excluding these two direct features barely changed logistic regression F1 but reduced random forest F1 by 5.73 percentage points. Remaining features, including hostname length and suffix, can still encode collection bias and indirectly reflect depth. For example, .org accounted for 12.38% of legitimate training rows, while .app accounted for 7.25% of phishing training rows.

## Selected model on held-out data

| Accuracy | Precision | Recall | F1 | ROC-AUC |
| ---: | ---: | ---: | ---: | ---: |
| 86.55% | 94.05% | 69.26% | 79.77% | 0.8956 |

| Actual label | Predicted legitimate | Predicted phishing |
| --- | ---: | ---: |
| Legitimate | 26,225 | 734 |
| Phishing | 5,145 | 11,592 |

The held-out confusion matrix measures the hostname classifier. The rule engine, hybrid thresholds and safety recommendations were verified functionally and were not evaluated as a classifier on this dataset. The model missed roughly 31% of phishing hostnames at the default cutoff. One dataset with a domain holdout cannot establish current real-world performance. The result can drift over time, and legitimate and phishing pages on the same hostname look identical to the model. The ML probability is uncalibrated. Rules can flag legitimate links, such as authentication flows or internationalized names.

Reproduce with Python 3.14, the pinned backend dependencies, the hostname CSV and `python -m app.ml.train` from `backend`. The output includes a SHA-256 of the CSV, split counts, dependency metadata, confusion matrices and full-precision metrics. Regenerating the CSV with a different suffix snapshot or validation behavior can change the results.
