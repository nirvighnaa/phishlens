# PhishLens

PhishLens inspects the text of a URL for phishing signals. A hostname classifier estimates phishing likelihood and a lexical rule engine explains structural indicators. The React interface explains URL anatomy, shows risk and safety actions, and summarizes scans from the current browser tab.

## Run locally on Windows

Install Python 3.14 and Node.js 24. From the repository root, start the API in PowerShell.

```powershell
cd backend
py -3.14 -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\venv\Scripts\python.exe -m uvicorn app.main:app --no-access-log
```

In a second PowerShell window at the repository root, start the frontend.

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

Open [PhishLens](http://localhost:5173) and select **Try an example**. The frontend uses FastAPI through the development proxy by default. For the standalone example, run `npm.cmd run dev -- --mode demo`. The [FastAPI documentation](http://127.0.0.1:8000/docs) describes the API. A small, first-party release model is bundled. Local development and inference require no dataset downloads.

## Architecture

```mermaid
flowchart LR
    UI["React / TypeScript"] -->|"POST /api/analyze"| API["FastAPI validation + rate limit"]
    API --> ML["Hostname features + joblib pipeline"]
    API --> Rules["Full URL lexical rules"]
    ML --> Hybrid["Heuristic risk score"]
    Rules --> Hybrid
    Hybrid --> UI
```

If ML is available, risk is the greater of the rule score and the rounded weighted blend (60% model estimate and 40% rule score). If ML is unavailable, risk equals the rule score. Rule points sum to a maximum of 100. Risk bands are low (0–29), moderate (30–59) and high (60–100). The overall score is heuristic. The model estimate is uncalibrated.

## Model and data

The selected model is logistic regression using all 11 hostname features. On 43,696 held-out samples, it achieved **86.55% accuracy, 94.05% phishing precision, 69.26% phishing recall, 79.77% F1 and 0.8956 ROC-AUC**. The test confusion matrix was 26,225 true negatives, 734 false positives, 5,145 false negatives and 11,592 true positives. These figures cover the hostname classifier on PhiUSIIL. See the [methodology](docs/methodology.md) for split strategy, bias analysis, candidate comparisons and limitations.

Keep CSV files under the ignored `data/raw` and `data/processed` directories. Download PhiUSIIL from [UCI](https://archive.ics.uci.edu/dataset/967/phiusiil+phishing+url+dataset) if you need to regenerate the data. Place the raw file at `data/raw/PhiUSIIL_Phishing_URL_Dataset.csv`. Use the verified `data/processed/hostname_features.csv` directly when reproducing these exact results.

```powershell
cd backend
# Run prepare_dataset.py only if you need to regenerate the processed CSV.
.\venv\Scripts\python.exe -m app.ml.prepare_dataset
.\venv\Scripts\python.exe -m app.ml.explore_dataset
.\venv\Scripts\python.exe -m app.ml.train
```

Training writes `backend/app/ml/model/phishlens.joblib` and `metrics.json`. Only load trusted joblib artifacts since deserialization runs Python code. Keep the artifact, package versions and metadata in sync.

## API

| Method | Path | Response |
| --- | --- | --- |
| POST | `/api/analyze` | Risk, model estimate, rule score, explanations, technical fields and safety actions |
| GET | `/api/health` | Process liveness |
| GET | `/api/model` | Model availability, validation comparisons and held-out metrics |
| GET | `/docs` | Interactive OpenAPI documentation |

```powershell
Invoke-RestMethod -Uri 'http://127.0.0.1:8000/api/analyze' -Method Post -ContentType 'application/json' -Body '{"url":"https://example.com"}'
```

Analysis accepts HTTP(S) URLs up to 2,048 characters and prepends HTTPS when the scheme is omitted. Invalid URLs return 400. Invalid request shapes return 422. Excessive analysis requests return 429 with `Retry-After`. Errors use a `detail` field. A missing or failed model produces a null ML estimate and a rule-based result.

## Security and limitations

The service does not resolve, fetch, follow, or execute submitted URLs. Public-suffix extraction uses the bundled offline snapshot. In live mode, full URLs are submitted in the request body. Responses omit user information, path contents, and query values. The supplied Uvicorn command disables access logging. Keep upstream body logging disabled as well. CORS uses exact origins. The process-local rate limiter defaults to 30 analyses per minute per peer and resets across restarts. Configure forwarding only from infrastructure you trust. The frontend keeps live history in tab-scoped session storage and saves labeled demonstration records in local storage, redacts live query values and fragments, and provides a **Clear history** button.

A low score cannot certify safety. The system cannot see website content, redirect chains, registration history, compromised pages, or current threat intelligence. The hostname classifier may learn dataset-specific patterns, and legitimate authentication and internationalized links can trigger rules.

## Tests

```powershell
# From backend/
.\venv\Scripts\python.exe -m pytest -q

# From frontend/
npm.cmd run build
npm.cmd test
```

The Playwright suite uses installed Microsoft Edge and exercises the demo at 1440px and 390px. Leave `VITE_API_URL` unset for this suite. The test runner starts its own demo on port 5178.

## Deployment

The Vercel configuration builds the static Vite frontend. The FastAPI service runs in a separate container. Render Free is suitable for a portfolio demonstration, subject to its quotas, cold starts and usage terms. [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite) · [Render Free](https://render.com/docs/free)

1. Create a Vercel Vite project from this repository with `frontend` as its Root Directory. Select Node.js 24. The checked-in configuration uses `npm ci`, `npm run build` and `dist`.
2. On Render, import the repository as a Blueprint using `render.yaml`. Set `CORS_ORIGINS` to a JSON array containing the exact HTTPS Vercel production origin. The backend container includes the trained joblib artifact and honors the provider’s `PORT`.
3. Set Vercel’s production `VITE_API_URL` to the HTTPS Render origin and redeploy. The variable is public and baked into the frontend build.
4. Verify `/api/health`, check that `/api/model` reports `available: true`, then submit a novel URL through the deployed UI and check for both ML and rule output.

To exercise the backend container locally, run `docker build -t phishlens-api ./backend` and `docker run --rm -p 8000:8000 phishlens-api` from the root.
