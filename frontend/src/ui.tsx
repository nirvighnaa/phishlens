import { motion, useReducedMotion, type HTMLMotionProps } from "motion/react";
import type { ComponentProps, ReactNode } from "react";

export const ease = [0.22, 1, 0.36, 1] as const;
export const levels = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export type Level = typeof levels[number];

export function Button({ variant = "primary", className = "", animatePress = false, ...props }:
  HTMLMotionProps<"button"> & { variant?: "primary" | "secondary"; animatePress?: boolean }) {
  const reduce = useReducedMotion();
  const canAnimate = animatePress && !reduce && !props.disabled;
  return <motion.button className={`button ${variant} ${className}`}
    whileHover={canAnimate ? { y: -1 } : undefined}
    whileTap={canAnimate ? { scale: 0.98 } : undefined}
    transition={{ duration: 0.15, ease }} {...props} />;
}

export function Input(props: ComponentProps<"input">) {
  return <input {...props} className="url-input" />;
}

export function Badge({ level }: { level: Level }) {
  return <span className={`badge risk-${level.toLowerCase()}`}>{level.toLowerCase()}</span>;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{children}</div>;
}

const segmentHints = {
  scheme: "Scheme · the protocol used to open the link",
  subdomain: "Subdomain · a label before the registered domain",
  domain: "Registered domain · the main destination name",
  tld: "Top-level domain or public suffix",
  path: "Path · the page or resource requested",
  query: "Query · parameters sent with the request",
  fragment: "Fragment · a location inside the page",
};

export function UrlAnatomy({ url, suffix, stage, compact = false }: {
  url: string; suffix?: string; stage?: number; compact?: boolean;
}) {
  const reduced = useReducedMotion();
  const [prefix, rest] = url.includes("://")
    ? [url.slice(0, url.indexOf("://") + 3), url.slice(url.indexOf("://") + 3)]
    : ["", url];
  const parts = /^([^/?#]*)([^?#]*)(\?[^#]*)?(#.*)?$/.exec(rest);
  const [, authority = "", path = "", query = "", fragment = ""] = parts ?? [];
  const host = authority.replace(/:\d+$/, "");
  const port = authority.slice(host.length);
  const labels = host.split(".");
  const suffixLabels = suffix ? suffix.split(".").length : 1;
  const domainIndex = host.startsWith("[") || /^\d+(\.\d+){3}$/.test(host)
    ? -1 : labels.length - suffixLabels - 1;
  const subdomain = domainIndex > 0 ? labels.slice(0, domainIndex).join(".") + "." : "";
  const domain = domainIndex < 0 ? host : labels[domainIndex];
  const tld = domainIndex < 0 ? "" : "." + labels.slice(domainIndex + 1).join(".");
  const segments = [
    ["scheme", prefix, 0], ["subdomain", subdomain, 1], ["domain", domain, 1],
    ["tld", tld + port, 1], ["path", path, 2], ["query", query, 3], ["fragment", fragment, 3],
  ] as const;
  return <span className={`anatomy ${compact ? "compact" : ""}`}>
    {segments.filter(([, value]) => value).map(([key, value, step]) =>
      <motion.span key={key} className={`segment segment-${key}`} tabIndex={stage === undefined ? 0 : undefined}
        aria-label={`${value}. ${segmentHints[key]}`}
        initial={false} animate={{ opacity: stage === undefined || stage >= step ? 1 : 0.48 }}
        transition={{ duration: reduced ? 0.15 : 0.18, ease }}>
        {value}<span className="segment-tip" aria-hidden="true">{segmentHints[key]}</span>
      </motion.span>)}
  </span>;
}
