import { useRef, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { analyze, request, type Analysis, type ModelInfo } from "./api";
import "./style.css";

const HISTORY_KEY = "phishlens-history-v1";
const MODEL_NAMES: Record<string, string> = {
  logistic_regression: "Logistic regression",
  random_forest: "Random forest",
};
type HistoryEntry = { hostname: string; score: number; time: string };

function readHistory(): HistoryEntry[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((item) =>
      item && typeof item.hostname === "string" && typeof item.score === "number"
      && typeof item.time === "string").slice(0, 10) : [];
  } catch {
    return [];
  }
}

const percent = (value: number) => (value * 100).toFixed(1) + "%";

function modelPercent(value: number) {
  if (value > 0.999) return ">99.9%";
  if (value < 0.001) return "<0.1%";
  return percent(value);
}

function Results({ result }: { result: Analysis }) {
  const [copyStatus, setCopyStatus] = useState("");
  const technical = result.technical;
  async function copyReport() {
    try {
      await navigator.clipboard.writeText([
        "PhishLens analysis for " + technical.hostname,
        "Heuristic risk: " + result.risk_score + "/100 (" + result.classification + ")",
        "ML phishing probability: " + (result.ml_phishing_probability === null
          ? "Unavailable" : modelPercent(result.ml_phishing_probability) + " (uncalibrated)"),
        "Rule score: " + result.rule_score + "/100",
        ...result.indicators.map((item) => "+" + item.points + " " + item.title + ". " + item.explanation),
        ...result.recommendations,
        "Lexical analysis cannot guarantee website safety.",
      ].join("\n"));
      setCopyStatus("Report copied.");
    } catch {
      setCopyStatus("Clipboard access is unavailable.");
    }
  }
  return <section className="results section" id="results" aria-labelledby="result-heading">
    <div className="section-heading">
      <div><p className="kicker">Analysis results</p><h2 id="result-heading">{technical.hostname}</h2></div>
      <div><button className="secondary" onClick={copyReport}>Copy report</button><span role="status">{copyStatus}</span></div>
    </div>
    <div className="score-grid">
      <article className={"panel score " + result.classification}>
        <h3>Overall risk</h3><strong>{result.risk_score}<small> / 100</small></strong>
        <meter min={0} max={100} value={result.risk_score} aria-label="Overall risk score" />
        <p>{result.classification} risk · heuristic score</p>
      </article>
      <article className="panel score">
        <h3>ML phishing probability</h3>
        <strong>{result.ml_phishing_probability === null ? "Unavailable" : modelPercent(result.ml_phishing_probability)}</strong>
        <p>{result.ml_phishing_probability === null
          ? "The overall score uses lexical rules only." : "Uncalibrated estimate from the hostname model."}</p>
      </article>
      <article className="panel score">
        <h3>Rule score</h3><strong>{result.rule_score}<small> / 100</small></strong>
        <p>{result.indicators.length} indicators triggered</p>
      </article>
    </div>
    <div className="result-details">
      <article className="panel"><h3>Suspicious indicators</h3>
        {result.indicators.length === 0 ? <p>No configured rules triggered.</p> :
          <ul className="indicators">{result.indicators.map((item) => <li key={item.id}>
            <span className="points">+{item.points}</span>
            <div><strong>{item.title}</strong><p>{item.explanation}</p></div>
          </li>)}</ul>}
      </article>
      <article className="panel"><h3>Technical breakdown</h3>
        <dl>
          <div><dt>Scheme</dt><dd>{technical.scheme.toUpperCase()}</dd></div>
          <div><dt>Port</dt><dd>{technical.port ?? "Default"}</dd></div>
          <div><dt>Public suffix</dt><dd>{technical.suffix || "None recognized"}</dd></div>
          <div><dt>URL length</dt><dd>{technical.url_length} characters</dd></div>
          <div><dt>Path length</dt><dd>{technical.path_length} characters</dd></div>
          <div><dt>Query parameters</dt><dd>{technical.query_parameter_count}</dd></div>
          <div><dt>Fragment</dt><dd>{technical.has_fragment ? "Present" : "None"}</dd></div>
        </dl>
      </article>
      <article className="panel safety"><h3>Recommended actions</h3>
        <ul>{result.recommendations.map((action) => <li key={action}>{action}</li>)}</ul>
        <p>Lexical analysis cannot guarantee that a site is safe.</p>
      </article>
    </div>
  </section>;
}

function App() {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Analysis | null>(null);
  const [saveHistory, setSaveHistory] = useState(false);
  const [history, setHistory] = useState(readHistory);
  const [historyStatus, setHistoryStatus] = useState("");
  const [model, setModel] = useState<ModelInfo | null>(null);
  const [modelStatus, setModelStatus] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);

  function storeHistory(entries: HistoryEntry[]) {
    try {
      if (entries.length) localStorage.setItem(HISTORY_KEY, JSON.stringify(entries));
      else localStorage.removeItem(HISTORY_KEY);
      setHistory(entries);
      setHistoryStatus(entries.length ? "" : "History cleared.");
    } catch {
      setHistoryStatus("Browser storage is unavailable.");
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const value = url.trim();
    if (!value || value.length > 2048 || /\s/.test(value)) {
      setError("Enter an HTTP or HTTPS URL without spaces, up to 2048 characters.");
      input.current?.focus();
      return;
    }
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const analysis = await analyze(value);
      setResult(analysis);
      if (saveHistory) storeHistory([
        { hostname: analysis.technical.hostname, score: analysis.risk_score, time: new Date().toISOString() },
        ...history,
      ].slice(0, 10));
    } catch (failure) {
      setError(failure instanceof TypeError ? "Cannot reach the analysis service. Try again."
        : failure instanceof Error && failure.name === "TimeoutError" ? "The request timed out. Try again."
        : failure instanceof Error ? failure.message : "Analysis failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function loadModel() {
    setModelStatus("Loading model information…");
    try {
      const info = await request<ModelInfo>("/api/model");
      setModel(info);
      setModelStatus(info.available ? "" : "No model is currently loaded. URL analysis uses lexical rules.");
    } catch {
      setModelStatus("Model information is unavailable. Try again.");
    }
  }

  return <>
    <header className="site-header">
      <a className="brand" href="#home"><span className="lens" aria-hidden="true" />PhishLens</a>
      <nav aria-label="Main"><a href="#method">Methodology</a><a href="#privacy">Privacy</a></nav>
    </header>
    <main id="home">
      <div className="hero">
        <div className="hero-inner">
          <p className="kicker"><span aria-hidden="true" /> Offline URL analysis</p>
          <h1>Inspect a link<br />before you <em>click.</em></h1>
          <p className="intro">Check a URL for phishing signals. See how its hostname and structure contribute to risk, without visiting the site.</p>
          <form className="scan" ref={form} onSubmit={submit} noValidate>
            <label htmlFor="url">URL to analyze</label>
            <div className="input-row">
              <input ref={input} id="url" value={url} onChange={(event) => setUrl(event.target.value)}
                placeholder="https://example.com" type="text" inputMode="url" autoComplete="off"
                autoCapitalize="off" spellCheck={false} maxLength={2048} disabled={busy}
                aria-describedby={error ? "scan-error" : undefined} />
              <button className="primary" disabled={busy}>{busy ? "Analyzing…" : "Analyze URL"} <span aria-hidden="true">↗</span></button>
            </div>
            {error && <div className="error" id="scan-error" role="alert">{error}
              <button type="button" onClick={() => form.current?.requestSubmit()}>Retry</button></div>}
            <div className="examples"><span>Try an example</span>
              {[
                ["Standard URL", "https://example.com"],
                ["Suspicious pattern", "http://verify.account.portal.example.net/login?next=https%3A%2F%2Fexample.org"],
              ].map(([label, example]) => <button type="button" key={label} disabled={busy}
                onClick={() => { setUrl(example); setError(""); input.current?.focus(); }}>{label}</button>)}
            </div>
          </form>
          <p className="scan-status" role="status">{busy ? "Analyzing the URL." : result ? "Analysis complete. Results follow." : ""}</p>
        </div>
      </div>
      {result && <Results key={JSON.stringify(result)} result={result} />}
      <section className="section" id="method" aria-labelledby="method-heading">
        <p className="kicker">Methodology</p><h2 id="method-heading">How PhishLens assesses a link</h2>
        <div className="method-grid">
          <article className="panel"><h3>Hostname model</h3><p>Machine learning estimates phishing likelihood from hostname features such as length, character patterns and public suffix.</p></article>
          <article className="panel"><h3>Lexical rules</h3><p>Full URL checks flag patterns like embedded destinations, numeric hosts and repeated encoding. Each triggered rule explains its contribution.</p></article>
          <article className="panel"><h3>Combined risk</h3><p>The score uses 60% model probability and 40% rules, with the rule score as a floor. Scores of 30 and 60 mark moderate and high risk.</p></article>
        </div>
        <details onToggle={(event) => { if (event.currentTarget.open && !model && !modelStatus) void loadModel(); }}>
          <summary>Model performance and limitations</summary>
          <p>Evaluation uses one source dataset and holds out registrable domains. The dataset’s composition can still influence results. Real-world prevalence, redirects and page content are outside this evaluation.</p>
          {modelStatus && <p role="status">{modelStatus}</p>}
          {!model && <button className="secondary" onClick={loadModel}>Reload model information</button>}
          {model?.selected && model.test && <>
            <p>{MODEL_NAMES[model.selected.model]} · {model.selected.variant === "without_depth" ? "Without depth features" : "All hostname features"}. Selected by validation F1.</p>
            <div className="metric-table"><table><caption>Held-out test results</caption><thead><tr>
              <th scope="col">Accuracy</th><th scope="col">Precision</th><th scope="col">Recall</th><th scope="col">F1</th><th scope="col">ROC-AUC</th>
            </tr></thead><tbody><tr>
              {[model.test.accuracy, model.test.precision, model.test.recall, model.test.f1, model.test.roc_auc].map((value, index) => <td key={index}>{percent(value)}</td>)}
            </tr></tbody></table></div>
          </>}
        </details>
      </section>
      <section className="section privacy" id="privacy" aria-labelledby="privacy-heading">
        <div><p className="kicker">Privacy</p><h2 id="privacy-heading">The destination stays untouched</h2>
          <p>Your URL is sent to the PhishLens API for analysis. The API reads the URL text and never contacts the destination. Avoid submitting links that contain private tokens.</p>
        </div>
        <div className="panel"><h3>Local history</h3>
          <label className="checkbox"><input type="checkbox" checked={saveHistory} disabled={busy}
            onChange={(event) => setSaveHistory(event.target.checked)} /> Save hostnames and scores in this browser</label>
          {history.length > 0 && <ul className="history">{history.map((entry, index) =>
            <li key={entry.time + index}><span>{entry.hostname}</span><strong>{entry.score}/100</strong></li>)}</ul>}
          <button className="secondary" disabled={!history.length || busy} onClick={() => storeHistory([])}>Clear history</button>
          <p role="status">{historyStatus}</p>
        </div>
      </section>
    </main>
    <footer>PhishLens <span>URL risk analysis</span></footer>
  </>;
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);
