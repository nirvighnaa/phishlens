import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from "react";
import { useNavigate } from "react-router";
import { motion, useIsPresent, useMotionValue, useReducedMotion, useSpring, useScroll, useTransform, type MotionStyle } from "motion/react";
import { OpticalLens } from "./optical-lens";
import { analyzeUrl, exampleUrl, isDemo, normalizeUrl, saveScan } from "./services/api";
import { Button, Card, ease, Input, UrlAnatomy } from "./ui";

const steps = [
  ["Paste a URL", "Enter an HTTP or HTTPS link you want to check."],
  ["Review the signals", "See which parts of the link contributed to the risk assessment."],
  ["Decide what to do", "Use the explanation and safety guidance to verify the destination."],
];
const checks = [
  ["Hostname", "Subdomain depth, IP-based hosts and unusual hostname patterns."],
  ["Path and query", "Credential-related terms, encoded characters and embedded destinations."],
  ["Connection", "Whether the URL uses HTTP or HTTPS."],
];
const statuses = ["Parsing URL", "Checking host", "Scoring"];

function StepIcon({ index }: { index: number }) {
  const paths = ["M5 3h8l3 3v11H5z M8 9h5 M8 12h5", "M12 12l5 5 M13 8a5 5 0 1 1-10 0 5 5 0 0 1 10 0", "M3 10l4 4 10-9"];
  return <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor"
    strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[index]} /></svg>;
}

export function Landing() {
  const reduce = useReducedMotion();
  const present = useIsPresent();
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, { visualDuration: 0.12, bounce: 0 });
  const y = useSpring(rawY, { visualDuration: 0.12, bounce: 0 });
  const tiltX = useTransform(x, [-1, 1], ["-32deg", "32deg"]);
  const tiltY = useTransform(y, [-1, 1], ["22deg", "-22deg"]);
  const hero = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: hero, offset: ["start start", "end start"] });
  const separation = useTransform(scrollYProgress, [0, 0.65], [0, 0.85]);
  const [url, setUrl] = useState("");
  const [scan, setScan] = useState<string | null>(null);
  const [stage, setStage] = useState(0);
  const [status, setStatus] = useState(0);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const active = useRef<AbortController | null>(null);
  const navigate = useNavigate();
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (!present) active.current?.abort();
  }, [present]);
  useEffect(() => {
    if (!scan) return;
    const timers = [
      ...[1, 2, 3].map(step => window.setTimeout(() => setStage(step), step * 150)),
      window.setTimeout(() => setStatus(1), 450),
      window.setTimeout(() => setStatus(2), 900),
    ];
    return () => timers.forEach(window.clearTimeout);
  }, [scan]);

  function positionSpotlight(event: PointerEvent<HTMLElement>) {
    if (reduce || event.pointerType !== "mouse") return;
    const bounds = event.currentTarget.getBoundingClientRect();
    rawX.set(2 * (event.clientX - bounds.left) / bounds.width - 1);
    rawY.set(2 * (event.clientY - bounds.top) / bounds.height - 1);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current) return;
    setError("");
    let clean: string;
    try {
      clean = normalizeUrl(url);
    } catch (failure) {
      setError((failure as Error).message);
      input.current?.focus();
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    setStage(0);
    setStatus(0);
    setScan(clean);
    const minimum = new Promise<void>(resolve => window.setTimeout(resolve, 1400));
    try {
      const [result] = await Promise.all([analyzeUrl(clean, controller.signal), minimum]);
      if (!controller.signal.aborted) {
        saveScan(result);
        navigate("/result/" + result.analysis_id);
      }
    } catch (failure) {
      await minimum;
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Analysis failed.");
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setScan(null);
    }
  }

  const enter = (order: number) => ({
    initial: { opacity: 0, y: reduce ? 0 : 12 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.46, delay: order * 0.08, ease },
  });
  const reveal = (order: number) => ({
    initial: reduce ? false as const : { opacity: 0, y: 20 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 0.15 },
    transition: { duration: reduce ? 0 : 0.55, delay: reduce ? 0 : order * 0.08, ease },
  });

  return <>
    <section ref={hero} className="hero" onPointerMove={positionSpotlight} onPointerLeave={() => { rawX.set(0); rawY.set(0); }}>
      <div className="hero-grid" aria-hidden="true" />
      <div className="container-shell hero-content">
        <div className="scanner-copy">
        <motion.h1 {...enter(0)}>Detect suspicious links before they <em>become a problem.</em></motion.h1>
        <motion.p className="subline" {...enter(1)}>Inspect the hostname with machine learning and check the full URL for phishing patterns. See the evidence before you open the link.</motion.p>
        </div>
        <motion.div className="hero-optics" style={{ "--pointer-x": reduce ? "0deg" : tiltX, "--pointer-y": reduce ? "0deg" : tiltY, "--explode": reduce ? 0 : separation } as MotionStyle}>
          <OpticalLens />
        </motion.div>
        <motion.form className="form" onSubmit={submit} noValidate {...enter(2)}>
          <h2 className="instrument-title">Link inspector
            <svg className="signal-trace" viewBox="0 0 120 30" aria-hidden="true">
              <path d="M0 18h26l5-6 6 12 9-21 8 24 6-9h60" />
              <path className="signal-pulse" d="M0 18h26l5-6 6 12 9-21 8 24 6-9h60" pathLength="100" />
            </svg>
          </h2>
          <label htmlFor="url" className="small">URL to analyze</label>
          <div className="form-row">
            <div className="input-shell">
              <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
                <path d="M8 12l4-4m-6 6-1 1a3 3 0 0 1-4-4l4-4a3 3 0 0 1 4 0m2 6a3 3 0 0 0 4 0l4-4a3 3 0 0 0-4-4l-1 1" transform="translate(1 0) scale(.9)" />
              </svg>
              <Input id="url" ref={input} value={url} onChange={event => setUrl(event.target.value)}
                placeholder="https://example.com" type="text" inputMode="url" autoComplete="off"
                spellCheck={false} maxLength={2048} disabled={!!scan} aria-invalid={!!error}
                aria-describedby={error ? "url-error" : undefined} />
            </div>
            <Button type="submit" animatePress disabled={!!scan}>{scan ? "Analyzing" : "Analyze URL"} <span aria-hidden="true">→</span></Button>
          </div>
          {error && <p className="error small" id="url-error" role="alert">{error}</p>}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button type="button" variant="secondary" className="example small" disabled={!!scan}
              onClick={() => { setUrl(exampleUrl); setError(""); input.current?.focus(); }}>Try an example</Button>
            {isDemo && <span className="small mt-4 text-muted">Demo mode · example URL only</span>}
          </div>
          {!scan && <div className="anatomy-preview">
            <h3>{url ? "URL anatomy" : "Example anatomy"}</h3>
            <UrlAnatomy url={url.trim() || "https://portal.example.com/login"} />
            <p>Focus a segment to inspect its role.</p>
          </div>}
          <span className="sr-only" role="status" aria-live="polite">{scan ? statuses[status] : ""}</span>
          {scan && <Card className="scan-card">
            <motion.div aria-hidden="true" className="scan-line"
              initial={reduce ? { opacity: 0 } : { scaleX: 0 }}
              animate={reduce ? { opacity: 1 } : { scaleX: 1 }}
              transition={{ duration: 0.9, ease }} />
            <p className="small mb-2" aria-hidden="true">{statuses[status]}</p>
            <UrlAnatomy url={scan} stage={stage} />
          </Card>}
        </motion.form>

      </div>
    </section>
    <section className="block-section container-shell">
      <h2>How it works</h2>
      <div className="workflow grid gap-4 md:grid-cols-3">
        {steps.map(([title, detail], index) => <motion.div className="card" key={title} {...reveal(index)}>
          <span className="step-icon"><StepIcon index={index} /></span>
          <h3>{title}</h3><p className="small mt-2">{detail}</p>
        </motion.div>)}
      </div>
    </section>
    <section className="block-section container-shell grid gap-6 md:grid-cols-2">
      <div><h2>What we check</h2><p className="text-muted">The analysis uses the text of the link and the structure of its destination.</p></div>
      <div>{checks.map(([title, detail], index) => <motion.div className="check" key={title} {...reveal(index)}>
        <h3>{title}</h3><p className="small text-muted">{detail}</p>
      </motion.div>)}</div>
    </section>
    <section className="container-shell py-12">
      <Card><h2>Privacy and safety</h2>
        <p className="mt-2">We never visit or execute the submitted URL. Never enter credentials on a suspicious site. Open the service independently using a trusted address.</p>
      </Card>
    </section>
  </>;
}
