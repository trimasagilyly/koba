import type { ExperimentSpec } from "../../experiments/design.ts";
import type { ExperimentSummary, Manifest, RunRecord, Status } from "../../experiments/store.ts";
import type { MetricDef } from "../../core/metricDefs.ts";
import type { SimConfig } from "../../core/config.ts";

export type { ExperimentSpec, ExperimentSummary, Manifest, RunRecord, SimConfig, Status };
export interface Job { id: string; kind: string; title: string; argv: string[]; target: string | null; log: string; state: "queued" | "running" | "completed" | "failed" | "cancelled" | "interrupted"; createdAt: string; startedAt?: string; endedAt?: string; pid?: number; exitCode?: number }
export interface Finding { id: string; severity: "error" | "warning"; count: number; message: string; examples: string[] }
export interface Dataset {
  dataset_id: string; name: string; kind: string; checksum_sha256: string; raw_checksum_sha256: string | null; rows: number; columns: string[]; symbols: number | null; first_observation: string | null; last_observation: string | null;
  retrieved_at: string; imported_at: string; source: string; license: string; currency: string; price_unit: number; adjustment: string; effective_date: string | null; notes: string;
  missingness: Record<string, number>; quality: { errors: number; warnings: number }; verification: { status: string; by: string | null; evidence: string | null; at: string | null };
}
export interface CalScore { distance: number; z: Record<string, number>; simulated: Record<string, number>; simulated_90: Record<string, [number, number]>; within_critical: boolean }
export interface Calibration {
  id: string; created_at: string; plan: { name: string; symbol: string; splits: Record<Win, [string, string]> }; dataset: { dataset_id: string; source: string; first_observation: string; last_observation: string; notes: string };
  moments: Record<string, string>; n: Record<Win, number>; empirical: Record<Win, Record<string, number>>; moment_se: Record<Win, Record<string, number>>; objective: string; critical_value_95: number; fit: { evaluations: number; best_distance_train: number; best: Record<string, number> };
  identifiability: { parameters: { parameter: string; estimate: number; bounds: [number, number]; approx_se: number; acceptable_range: [number, number]; acceptable_share_of_bounds: number; at_bound: boolean; identified: boolean }[]; fisher_condition_number: number; note: string };
  models: Record<string, { n_free_parameters: number } & Record<Win, CalScore>>; ranking: Record<Win, string[]>;
  verdict: { status: string; failed_moments_test: string[]; test_window_used_before: number; independent_test: boolean; scope: string };
  volume_volatility: { empirical_test: number; abm_mean: number; abm_90: [number, number]; definition: string } | null;
}
type Moments = Record<string, number>;
export interface Assessment { joint_p: number; predictive: { p: number; p_single: Moments }; data_covariance: { p: number; statistic: number; critical_95: number }; observed: Moments; simulated_mean: Moments; simulated_90: Record<string, [number, number]>; untargeted: Record<string, { observed: number; simulated_mean: number; simulated_90: [number, number]; p: number }> }
/** Protocol 2: several model variants on development data. */
export interface Calibration2 {
  schema: string; id: string; created_at: string; plan: { name: string; symbol: string; role: string; fit_window: [string, string]; check_windows: Record<string, [string, string]> }; dataset: { dataset_id: string; source: string }; n: Record<string, number>;
  fits: Record<string, { description: string; objective: number; runs: number; effective_posterior_points: number; stop_reason: string; parameters: { parameter: string; estimate: number; bounds: [number, number]; interval_90: [number, number]; identified: boolean; at_bound: boolean }[] }>; tests: Record<string, Record<string, Assessment>>;
}
/** research/model_status.json (written by hand, checked by a test) with the holdout registry. */
export interface Validity {
  model_version: string; selected_model: string; verdict: string; tone: "good" | "warn" | "crit"; scope: string; evidence: { text: string; file: string }[]; failed: string[]; permitted: string[]; unsupported: string[]; data: string[];
  windows: { family: string; start: string; end: string; state: "spent" | "used for development" | "sealed"; purpose: string }[];
}
export type Win = "train" | "validation" | "test";
export interface Effect { outcome: string; label: string; unit: string; role: "primary" | "secondary"; treatment: string; arm_index: number; cell: string; control_mean: number; treatment_mean: number; relative_pct: number | null; effect: number; sd: number; ci_low: number; ci_high: number; effect_size: number | null; p: number | null; p_adjusted: number | null; p_wilcoxon?: number | null; mde80?: number | null; n: number; adjustment: string }
export interface Interaction { outcome: string; label: string; role: string; treatment: string; factor: string; low: string; high: string; effect_at_low: number; effect_at_high: number; effect: number; ci_low: number; ci_high: number; effect_size: number | null; p_adjusted: number | null; n: number }
export interface Analysis { experiment_id: string; note: string; paired: boolean; control: string; treatments: string[]; runs_analysed: number; runs_excluded_accounting: number; methods: Record<string, string>; effects: Effect[]; interactions: Interaction[]; figures: string[] }
export type Row = Record<string, string | number | null>;
export interface ExperimentDetail { id: string; manifest: Manifest; spec: ExperimentSpec; status: Status | null; analysis: Analysis | null; analysisStale: boolean; metrics: Record<string, MetricDef>; runs: Row[]; groups: Row[]; files: { path: string; size: number }[]; package: { path: string; size: number }[] | null; zip: number | null }
export interface AppState { engine: string; workspace: string; python: { ok: boolean; detail: string }; cores: number; experiments: ExperimentSummary[]; datasets: Dataset[]; calibrations: Calibration[]; calibrations2: Calibration2[]; validity: Validity | null; jobs: Job[]; projects: { name: string; savedAt: string; note: string }[]; plans: string[] }
export interface Project { name: string; savedAt: string; note: string; config: SimConfig; spec: ExperimentSpec }
