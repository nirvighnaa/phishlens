export type Indicator = { id: string; title: string; explanation: string; points: number };
export type Analysis = {
  risk_score: number;
  classification: "low" | "moderate" | "high";
  ml_phishing_probability: number | null;
  rule_score: number;
  indicators: Indicator[];
  technical: {
    hostname: string; scheme: string; port: number | null; suffix: string;
    url_length: number; path_length: number; query_parameter_count: number; has_fragment: boolean;
  };
  recommendations: string[];
};
type Evaluation = {
  accuracy: number; precision: number; recall: number; f1: number;
  roc_auc: number; confusion_matrix: number[][];
};
type Candidate = { model: string; variant: string; features: string[]; validation: Evaluation };
export type ModelInfo = {
  available: boolean; selected: Candidate | null; candidates: Candidate[];
  test: Evaluation | null; split: string | null; selection: string | null;
};

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const base = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
  const response = await fetch(base + path, { ...init, signal: AbortSignal.timeout(70000) });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(typeof error?.detail === "string" ? error.detail : "The service could not complete the request.");
  }
  return response.json();
}

export const analyze = (url: string) => request<Analysis>("/api/analyze", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }),
});
