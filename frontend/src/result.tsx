import { useEffect, useState } from "react";
import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { Link, useParams } from "react-router";
import { getScans, type Scan } from "./services/api";
import { Badge, Button, Card, ease, UrlAnatomy } from "./ui";

function RiskScore({ score, level }: { score: number; level: Scan["risk_level"] }) {
  const reduce = useReducedMotion();
  const progress = useMotionValue(reduce ? 1 : 0);
  const display = useTransform(progress, value => Math.round(value * score));
  const scaleX = useTransform(progress, value => value * score / 100);
  useEffect(() => {
    if (reduce) {
      progress.set(1);
      return;
    }
    const playback = animate(progress, 1, { duration: 0.9, ease });
    return () => playback.stop();
  }, [progress, reduce]);
  return <div className={`risk-${level.toLowerCase()}`}>
    <div className="flex items-end justify-between gap-4">
      <div>
        <p className="small">Risk score</p>
        <div className="mono mt-1 flex items-baseline gap-2" role="meter" aria-valuemin={0} aria-valuemax={100}
          aria-valuenow={score} aria-label={`Risk score: ${score} out of 100`}>
          <motion.span aria-hidden="true" className="score-number">{display}</motion.span>
          <span aria-hidden="true" className="small text-muted">/ 100</span>
        </div>
      </div>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
        transition={{ duration: 0.2, delay: reduce ? 0 : 0.9, ease }}><Badge level={level} /></motion.div>
    </div>
    <div className="risk-track mt-4" aria-hidden="true">
      <motion.div className="risk-fill" style={{ scaleX }}>
        <motion.div className="risk-fill-color" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          transition={{ duration: reduce ? 0.15 : 0.9, ease }} />
      </motion.div>
    </div>
  </div>;
}

function Technical({ scan }: { scan: Scan }) {
  const parsed = new URL(scan.url);
  const tech = scan.technical;
  const details = [
    ["Scheme", tech?.scheme ?? parsed.protocol.slice(0, -1)],
    ["Hostname", tech?.hostname ?? parsed.hostname],
    ["Port", tech?.port ?? (parsed.port || "Default")],
    ["Public suffix", tech ? tech.suffix || "Unrecognized" : "test"],
    ["URL length", tech?.url_length ?? scan.url.length],
    ["Path length", tech?.path_length ?? parsed.pathname.length],
    ["Query parameters", tech?.query_parameter_count ?? parsed.searchParams.size],
    ["Prediction", scan.prediction],
  ];
  return <dl className="technical-list mt-4">{details.map(([label, value]) =>
    <div key={label}><dt>{label}</dt><dd className="mono">{value}</dd></div>
  )}</dl>;
}

export function Result() {
  const { id } = useParams();
  const reduce = useReducedMotion();
  const [technical, setTechnical] = useState(false);
  const scan = getScans().find(item => item.analysis_id === id);

  if (!scan) return <section className="container-shell page">
    <h1>Scan unavailable</h1>
    <p className="text-muted mt-4">This scan is no longer in this browser tab’s history.</p>
    <Link className="button primary mt-6" to="/">Start a scan</Link>
  </section>;

  return <section className="container-shell page result">
    <div className="page-heading">
      <div><h1>Analysis result</h1><p className="small mt-2 section-note">{scan.source === "demo" ? "Demo result · supplied example data" : "Lexical analysis · submitted URL"}</p></div>
      <Link className="button secondary small" to="/">Analyze another URL</Link>
    </div>
    <Card className="mt-6">
      <h2 className="card-title mb-3">URL anatomy</h2>
      <UrlAnatomy url={scan.url} suffix={scan.technical?.suffix} />
    </Card>
    <div className="result-grid mt-4">
      <Card>
        <RiskScore score={scan.risk_score} level={scan.risk_level} />
        <p className="small mt-4">{scan.source === "demo" ? "Confidence" : "ML phishing estimate"}
          <span className="mono text-text"> · {scan.confidence === null ? "Unavailable" : Math.round(scan.confidence * 100) + "%"}</span>
        </p>
        <p className="small mt-2">{scan.source === "demo" ? "Prediction · " + scan.prediction : "The ML estimate is uncalibrated. The overall score weights it at 60% and rules at 40%, with the rule score as a floor."}</p>
      </Card>
      <Card>
        <h2 className="card-title">Recommendations</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-muted small">
          {scan.recommendations.map(item => <li key={item}>{item}</li>)}
        </ul>
      </Card>
    </div>
    <Card className="mt-4">
      <h2 className="card-title">Evidence behind the score</h2>
      {scan.source === "live" && <p className="mt-2 small">{scan.rule_score === 0
        ? "No lexical rules triggered. The hostname model accounts for this score."
        : "The score combines the hostname model with the URL rules below."}</p>}
      {scan.signals.length ? <ul className="signals">{scan.signals.map((signal, index) =>
        <motion.li key={signal.name} initial={{ opacity: 0, y: reduce ? 0 : 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: (reduce ? 0 : 1.1) + index * 0.06, ease }}>
          <span className={signal.triggered ? "signal-warn" : "signal-ok"}>
            <span className="sr-only">{signal.triggered ? "Triggered" : "Not triggered"}</span>
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              {signal.triggered ? <path d="M10 2l8 15H2z M10 7v5m0 2v1" /> : <path d="M4 10l4 4 8-8" />}
            </svg>
          </span>
          <div><h3>{signal.name}</h3><p className="small">{signal.explanation}</p></div>
        </motion.li>
      )}</ul> : <p className="small mt-3">No configured rules triggered for this URL.</p>}
    </Card>
    <motion.div layout={reduce ? false : "size"} transition={{ duration: 0.28, ease }} className="card mt-4">
      <div className="page-heading">
        <h2 className="card-title">Technical analysis</h2>
        <div role="group" aria-label="Detail level" className="segmented">
          <Button variant="secondary" aria-pressed={!technical} onClick={() => setTechnical(false)}>Basic</Button>
          <Button variant="secondary" aria-pressed={technical} aria-controls="technical" onClick={() => setTechnical(true)}>Technical</Button>
        </div>
      </div>
      <div id="technical"><AnimatePresence initial={false}>
        {technical && <motion.div key="technical" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          transition={{ duration: 0.15, ease }}><Technical scan={scan} /></motion.div>}
      </AnimatePresence></div>
    </motion.div>
    <p className="small text-muted mt-4">Scan ID <span className="mono">{scan.analysis_id}</span></p>
  </section>;
}
