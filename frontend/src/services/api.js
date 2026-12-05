/** @typedef {{name: string, category: string, triggered: boolean, explanation: string}} Signal */
/** @typedef {{analysis_id: string, url: string, risk_score: number, risk_level: import("../ui").Level, confidence: number|null, prediction: string, signals: Signal[], recommendations: string[], scanned_at: string, source: "demo"|"live", rule_score?: number, technical?: {scheme: string, hostname: string, port: number|null, suffix: string, url_length: number, path_length: number, query_parameter_count: number, has_fragment: boolean}}} Scan */

export const exampleUrl = "http://secure-login.mybank.com.evil-site.test/verify?id=1";
export const isDemo = import.meta.env.MODE === "demo";

/** @type {Omit<Scan, "scanned_at" | "source">} */
const example = {
  analysis_id: "a1b2c3",
  url: exampleUrl,
  risk_score: 78,
  risk_level: "HIGH",
  confidence: 0.86,
  prediction: "phishing",
  signals: [
    { name: "Many subdomains", category: "heuristic", triggered: true, explanation: "The host has 3 subdomains, a common way to imitate a trusted brand." },
    { name: "Not using HTTPS", category: "heuristic", triggered: true, explanation: "The connection is unencrypted, so anything entered could be intercepted." },
    { name: "Credential-related path", category: "heuristic", triggered: true, explanation: "The path contains 'verify', often used on credential-harvesting pages." },
    { name: "IP-based hostname", category: "heuristic", triggered: false, explanation: "The host is a normal domain name, not a raw IP address." },
    { name: "Hostname pattern model", category: "ml", triggered: true, explanation: "The model rates this hostname as unusual for legitimate sites." },
  ],
  recommendations: [
    "Do not enter passwords or payment details on this site.",
    "Open the real site by typing its address yourself.",
    "Report the link if it arrived by email or message.",
  ],
};

const historyKey = isDemo ? "phishlens-demo-scans-v1" : "phishlens-live-scans-v1";
/** @type {Scan[]} */
let scans = [];
try {
  const stored = JSON.parse(sessionStorage.getItem(historyKey) ?? "[]");
  const demos = JSON.parse(localStorage.getItem(historyKey + "-examples") ?? "[]");
  scans = [...(Array.isArray(stored) ? stored : []), ...(Array.isArray(demos) ? demos : [])]
    .filter((entry, index, records) => entry && records.findIndex(other => other?.analysis_id === entry.analysis_id) === index)
    .sort((a, b) => b.scanned_at.localeCompare(a.scanned_at)).slice(0, 100);
} catch {
  // Session storage can be unavailable. The current page session still works.
}

export function getScans() {
  return scans;
}

/** @param {Scan} scan */
export function saveScan(scan) {
  scans = [scan, ...scans.filter(item => item.analysis_id !== scan.analysis_id)].slice(0, 100);
  try {
    sessionStorage.setItem(historyKey, JSON.stringify(scans.filter(item => item.source === "live")));
    localStorage.setItem(historyKey + "-examples", JSON.stringify(scans.filter(item => item.source === "demo")));
  } catch {
    // Keep the record in memory if the browser disallows storage.
  }
}

export function clearScans() {
  scans = [];
  try {
    sessionStorage.removeItem(historyKey);
    localStorage.removeItem(historyKey + "-examples");
  } catch {
    // In-memory records have already been cleared.
  }
}

/** @param {string} raw */
export function normalizeUrl(raw) {
  const input = raw.trim();
  if (!input || input.length > 2048 || /\s/.test(input)) throw new Error("Enter a URL without spaces, up to 2,048 characters.");
  const value = /^[a-z][a-z\d+.-]*:\/\//i.test(input) ? input : "https://" + input;
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("Enter a valid HTTP or HTTPS URL.");
  }
  if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("Only HTTP and HTTPS URLs are supported.");
  if (parsed.username || parsed.password) throw new Error("Remove user information from the URL before submitting.");
  return value;
}

/** @returns {Scan} */
function demoScan() {
  const id = scans.some(scan => scan.analysis_id === example.analysis_id) ? crypto.randomUUID() : example.analysis_id;
  return { ...example, analysis_id: id, scanned_at: new Date().toISOString(), source: "demo" };
}

/** @param {string} url @param {AbortSignal} signal @returns {Promise<Scan>} */
export async function analyzeUrl(url, signal) {
  if (isDemo) {
    if (url !== exampleUrl) throw new Error("Demo mode can only analyze the example URL. Choose ‘Try an example’ to load it.");
    return demoScan();
  }

  const base = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
  let response;
  try {
    response = await fetch(base + "/api/analyze", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }), signal: AbortSignal.any([signal, AbortSignal.timeout(70000)]),
    });
  } catch (error) {
    if (signal.aborted) throw error;
    return demoScan();
  }
  if ([502, 503, 504].includes(response.status)) return demoScan();
  const data = await response.json().catch(() => null);
  if (!data && (response.ok || response.status === 500)) return demoScan();
  if (!response.ok || !data) throw new Error(data?.detail ?? "The analysis service is unavailable.");
  const parsed = new URL(url);
  return {
    analysis_id: crypto.randomUUID(), url: parsed.origin + parsed.pathname + (parsed.search ? "?[redacted]" : ""),
    risk_score: data.risk_score, rule_score: data.rule_score,
    risk_level: data.classification === "moderate" ? "MEDIUM" : data.classification.toUpperCase(),
    confidence: data.ml_phishing_probability, prediction: data.classification,
    signals: data.indicators.map(/** @param {{title: string, explanation: string}} entry */ entry => ({
      name: entry.title, category: "heuristic", triggered: true, explanation: entry.explanation,
    })).concat([
      ["unencrypted", "Transport scheme", "The submitted URL uses HTTPS."],
      ["ip_host", "IP-based hostname", "The host is not a numeric IP address."],
      ["subdomains", "Subdomain depth", "The hostname stayed below the deep-subdomain threshold."],
      ["redirect", "Embedded destination", "The redirect rule found no embedded destination."],
    ].filter(([id]) => !data.indicators.some(/** @param {{id:string}} item */ item => item.id === id))
      .map(([, name, explanation]) => ({ name, explanation, category: "heuristic", triggered: false }))),
    recommendations: data.recommendations, scanned_at: new Date().toISOString(), source: "live",
    technical: data.technical,
  };
}
