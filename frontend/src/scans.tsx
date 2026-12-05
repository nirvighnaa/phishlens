import { useState } from "react";
import { Link } from "react-router";
import { clearScans, getScans, isDemo, type Scan } from "./services/api";
import { Badge, Button, Card, levels, UrlAnatomy } from "./ui";

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function ScanTable({ scans }: { scans: Scan[] }) {
  if (!scans.length) return <Card className="empty">
    <h2 className="card-title">No scans yet</h2>
    <p className="mt-2 small">Analyze a URL to see its result here.</p>
    <Link className="button primary small mt-4" to="/">Start a scan</Link>
  </Card>;
  return <div className="table-shell">
    <table className="scan-table small">
      <caption className="sr-only">Recent scans</caption>
      <thead><tr><th scope="col">URL</th><th scope="col">Risk</th><th scope="col">Score</th><th scope="col">Time</th></tr></thead>
      <tbody>{scans.map(scan =>
        <tr key={scan.analysis_id}>
          <td><strong className="history-host">{new URL(scan.url).hostname}</strong><UrlAnatomy url={scan.url} suffix={scan.technical?.suffix} compact />
            <Link to={"/result/" + scan.analysis_id} className="result-link"
              aria-label={`View result for ${new URL(scan.url).hostname}`}>{scan.source === "demo" ? "View demo result" : "View result"} <span aria-hidden="true">→</span></Link>
          </td>
          <td><Badge level={scan.risk_level} /></td>
          <td><span className="mono">{scan.risk_score}</span><span className="text-muted"> / 100</span></td>
          <td><time className="text-muted" dateTime={scan.scanned_at}>{dateTime.format(new Date(scan.scanned_at))}</time></td>
        </tr>
      )}</tbody>
    </table>
  </div>;
}

export function ScanLog({ dashboard = false }: { dashboard?: boolean }) {
  const [scans, setScans] = useState(getScans);
  const [cleared, setCleared] = useState(false);
  const counts = levels.map(level => scans.filter(scan => scan.risk_level === level).length);
  return <section className="container-shell page">
    <div className="page-heading">
      <div>
        <h1>{dashboard ? "Dashboard" : "History"}</h1>
        <p className="small mt-2 text-muted">{isDemo ? "Demonstration scans saved in this browser." : "Scan records in this browser tab. Query values are redacted."}</p>
      </div>
      <Link className="button secondary small" to="/">New scan</Link>
    </div>
    {dashboard && <>
      <dl className="stats mt-6">
        <div className="card"><dt className="small">Total</dt><dd className="mono">{scans.length}</dd></div>
        {levels.map((level, index) => <div className={`card risk-${level.toLowerCase()}`} key={level}>
          <dt className="small capitalize">{level.toLowerCase()}</dt><dd className="mono">{counts[index]}</dd>
        </div>)}
      </dl>
      <Card className="mt-4">
        <h2 className="card-title">Risk distribution</h2>
        {!scans.length ? <p className="small mt-2">Distribution appears after your first scan.</p> : <>
          <div className="distribution mt-4" aria-hidden="true">{levels.map((level, index) =>
            counts[index] > 0 && <span key={level} className={`risk-${level.toLowerCase()}`}
              style={{ flexGrow: counts[index] }} />)}</div>
          <ul className="flex flex-wrap gap-x-6 gap-y-2 mt-3 small">
            {levels.map((level, index) => <li key={level} className="capitalize text-muted">
              {level.toLowerCase()} <span className="mono text-text ml-1">{counts[index]}</span>
            </li>)}
          </ul>
        </>}
      </Card>
    </>}
    <div className="page-heading mt-8 mb-4">
      <h2 className="card-title">Recent scans</h2>
      {!dashboard && scans.length > 0 && <Button variant="secondary" className="small" onClick={() => {
        clearScans();
        setScans(getScans());
        setCleared(true);
      }}>Clear history</Button>}
      {cleared && <p className="sr-only" role="status">History cleared.</p>}
    </div>
    <ScanTable scans={scans} />
  </section>;
}
