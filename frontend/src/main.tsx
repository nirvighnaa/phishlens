import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/jetbrains-mono/latin-400.css";
import { useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { AnimatePresence, motion, useIsPresent } from "motion/react";
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from "react-router";
import { Landing } from "./landing";
import { Result } from "./result";
import { ScanLog } from "./scans";
import { ease } from "./ui";
import "./style.css";

function RouteScreen({ location }: { location: ReturnType<typeof useLocation> }) {
  const present = useIsPresent();
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    if (location.pathname !== "/") content.current?.focus({ preventScroll: true });
  }, [location.pathname]);
  return <motion.div ref={content} tabIndex={-1} inert={!present} className="route-screen"
    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
    transition={{ duration: 0.15, ease }}>
    <Routes location={location}>
      <Route path="/" element={<Landing />} />
      <Route path="/result/:id" element={<Result />} />
      <Route path="/history" element={<ScanLog />} />
      <Route path="/dashboard" element={<ScanLog dashboard />} />
      <Route path="*" element={<section className="container-shell page"><h1>Page not found</h1>
        <Link className="button secondary mt-4" to="/">Return to the scanner</Link></section>} />
    </Routes>
  </motion.div>;
}

function App() {
  const location = useLocation();
  return <>
    <header className="header"><div className="container-shell header-inner">
      <Link to="/" className="wordmark">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="M8 3H3v5m13-5h5v5m-5 13h5v-5M3 16v5h5" /><circle cx="12" cy="12" r="4" />
        </svg>PhishLens
      </Link>
      <nav className="nav small" aria-label="Main"><NavLink to="/history">History</NavLink><NavLink to="/dashboard">Dashboard</NavLink></nav>
    </div></header>
    <main className="route-stage"><AnimatePresence initial={false}>
      <RouteScreen key={location.pathname} location={location} />
    </AnimatePresence></main>
    <footer className="footer small"><div className="container-shell flex justify-between gap-4">
      <span>PhishLens</span><span>Phishing URL analysis</span>
    </div></footer>
  </>;
}
const root = document.getElementById("root");
if (root) createRoot(root).render(<BrowserRouter><App /></BrowserRouter>);
