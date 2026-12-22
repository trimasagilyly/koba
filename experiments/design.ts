/** Experiment specification -> validated, fully enumerated list of runs. Pure; no I/O. */
import { configHash, diffConfigs, OPTIONAL_PATHS, validateConfig, withOverrides, type SimConfig } from "../core/config.ts";
import { hashObject } from "../core/hash.ts";
import { METRICS } from "../core/metricDefs.ts";
import { preset } from "../core/presets.ts";
import { deriveSeed } from "../core/rng.ts";
import { ENGINE_VERSION } from "../core/version.ts";

export const EXPERIMENT_SCHEMA = "polisim.experiment/1";
type Overrides = Record<string, unknown>;
export interface Arm { label: string; set: Overrides }
export interface Factor { name: string; levels: { label: string; set: Overrides }[] }
export interface ScenarioNode { label: string; set?: Overrides; children?: ScenarioNode[] }
export interface ExperimentSpec {
  schema: typeof EXPERIMENT_SCHEMA; slug: string; title: string; hypothesis: string;
  /** controlled: arms may differ only in `treatmentVariables`. behavioural: bundled responses are deliberate. */
  kind: "controlled" | "behavioural" | "exploratory";
  base: { preset?: string; config?: SimConfig; set?: Overrides };
  control: Arm; treatments: Arm[];
  /** Config path prefixes the arms are allowed to change. */
  treatmentVariables: string[];
  factors: Factor[];
  /** Branching scenarios; every root-to-leaf path becomes one level of a factor named "scenario". */
  scenarioTree?: ScenarioNode;
  /** For 2-level factors, e.g. ["D=ABC"]: letters refer to factors in order. Omit for a full factorial. */
  fraction?: string[];
  /**
   * Days simulated before measurement. "common": every arm continues from the market state produced under the control rule (effect of a change of rule).
   * "own": each arm warms up under its own rule (comparison of two established regimes). Omit for a start from the endowment.
   */
  warmup?: { days: number; state: "common" | "own" };
  replications: number; masterSeed: number;
  /** Same seeds across arms and cells (paired design). */
  commonRandomNumbers: boolean;
  primaryOutcomes: string[]; secondaryOutcomes?: string[];
}
export interface PlannedRun { runId: string; cell: number; cellLabel: string; arm: string; armIndex: number; replication: number; seed: number; factors: Record<string, string>; config: SimConfig; configHash: string }
export interface Plan { experimentId: string; spec: ExperimentSpec; cells: { index: number; label: string; factors: Record<string, string>; coded: number[] }[]; runs: PlannedRun[]; differences: { path: string; control: unknown; treatments: Record<string, unknown> }[]; aliases: string[] }

export function flattenTree(root: ScenarioNode): Factor {
  const levels: Factor["levels"] = [];
  const walk = (n: ScenarioNode, path: string[], set: Overrides) => {
    const p = [...path, n.label], s = { ...set, ...(n.set ?? {}) };
    if (n.children?.length) n.children.forEach((c) => walk(c, p, s)); else levels.push({ label: p.slice(1).join(" > ") || p[0], set: s });
  };
  walk(root, [], {});
  return { name: "scenario", levels };
}
/** Values of the control arm at every path where an arm differs from it, so that warm-up runs under the control rule. */
function controlValues(control: SimConfig, arm: SimConfig): Overrides {
  const out: Overrides = {}, at = (p: string) => p.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], control);
  for (const d of diffConfigs(control, arm)) { const root = OPTIONAL_PATHS.find((p) => d.path === p || d.path.startsWith(`${p}.`)); if (root) out[root] = at(root) ?? null; else out[d.path] = d.a; }
  return out;
}
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** The id covers everything that determines results, so different experiments can never overwrite each other. */
export const experimentId = (spec: ExperimentSpec) => `${spec.slug}-${hashObject({ spec, engine: ENGINE_VERSION }).slice(0, 12)}`;

export function buildPlan(spec: ExperimentSpec): Plan {
  const errors: string[] = [];
  if (spec.schema !== EXPERIMENT_SCHEMA) errors.push(`schema: expected ${EXPERIMENT_SCHEMA}`);
  if (!/^[a-z0-9][a-z0-9-]{0,50}$/.test(spec.slug ?? "")) errors.push("slug: lowercase letters, digits and hyphens (max 51)");
  if (!spec.hypothesis?.trim()) errors.push("hypothesis: required - state it before running");
  if (!Number.isInteger(spec.replications) || spec.replications < 1 || spec.replications > 10000) errors.push("replications: integer 1..10000");
  if (!Number.isInteger(spec.masterSeed) || spec.masterSeed < 0 || spec.masterSeed > 4294967295) errors.push("masterSeed: 32-bit unsigned integer");
  if (spec.warmup && (!Number.isInteger(spec.warmup.days) || spec.warmup.days < 1 || !["common", "own"].includes(spec.warmup.state))) errors.push('warmup: needs whole days >= 1 and state "common" or "own"');
  if (!spec.primaryOutcomes?.length) errors.push("primaryOutcomes: declare at least one in advance");
  for (const o of [...(spec.primaryOutcomes ?? []), ...(spec.secondaryOutcomes ?? [])]) if (!METRICS[o.split(".")[0]]) errors.push(`outcome "${o}" is not a defined metric`);
  if (!spec.treatments?.length) errors.push("treatments: at least one required");
  if (errors.length) throw new Error(`Invalid experiment:\n- ${errors.join("\n- ")}`);
  const arms = [spec.control, ...spec.treatments];
  if (new Set(arms.map((a) => a.label)).size !== arms.length) errors.push("arm labels must be unique");
  const base = withOverrides(spec.base.config ?? preset(spec.base.preset ?? "vn-baseline"), spec.base.set ?? {});
  const factors = [...(spec.factors ?? []), ...(spec.scenarioTree ? [flattenTree(spec.scenarioTree)] : [])];
  for (const f of factors) if (!f.levels?.length || new Set(f.levels.map((l) => l.label)).size !== f.levels.length) errors.push(`factor "${f.name}": needs at least one level, with unique labels`);
  if (new Set(factors.map((f) => f.name)).size !== factors.length) errors.push("factor names must be unique");
  if (errors.length) throw new Error(`Invalid experiment:\n- ${errors.join("\n- ")}`);

  let combos: number[][] = [[]];
  for (const f of factors) combos = combos.flatMap((c) => f.levels.map((_, i) => [...c, i]));
  const letters = factors.map((_, i) => String.fromCharCode(65 + i)), aliases: string[] = [];
  for (const g of spec.fraction ?? []) {
    const m = /^([A-Z])=(-?)([A-Z]{2,})$/.exec(g);
    if (!m || [m[1], ...m[3]].some((l) => !letters.includes(l))) throw new Error(`fraction generator "${g}" is invalid; use e.g. "D=ABC" with letters ${letters.join("")}`);
    if (factors.some((f, i) => [m[1], ...m[3]].includes(letters[i]) && f.levels.length !== 2)) throw new Error("fractional designs require 2-level factors");
    const code = (c: number[], l: string) => (c[letters.indexOf(l)] ? 1 : -1), sign = m[2] ? -1 : 1;
    combos = combos.filter((c) => code(c, m[1]) === sign * [...m[3]].reduce((p, l) => p * code(c, l), 1));
    aliases.push(`I = ${m[2]}${[m[1], ...m[3]].sort().join("")}: ${m[1]} is confounded with ${m[2]}${m[3]}`);
  }
  const cells = combos.map((c, index) => ({ index, coded: c, factors: Object.fromEntries(factors.map((f, i) => [f.name, f.levels[c[i]].label])), label: factors.map((f, i) => `${f.name}=${f.levels[c[i]].label}`).join("; ") || "all" }));
  const diffs = new Map<string, Plan["differences"][number]>(), runs: PlannedRun[] = [];
  for (const cell of cells) {
    const cellCfg = withOverrides(base, Object.assign({}, ...factors.map((f, i) => f.levels[cell.coded[i]].set)));
    const cfgs = arms.map((a) => withOverrides(cellCfg, a.set));
    arms.forEach((a, i) => {
      validateConfig(cfgs[i]).forEach((e) => errors.push(`cell "${cell.label}", arm "${a.label}": ${e}`));
      for (const d of diffConfigs(cfgs[0], cfgs[i])) {
        const e = diffs.get(d.path) ?? { path: d.path, control: d.a, treatments: {} }; e.treatments[a.label] = d.b; diffs.set(d.path, e);
        if (spec.kind === "controlled" && !spec.treatmentVariables.some((p) => d.path === p || d.path.startsWith(`${p}.`))) errors.push(`CONFOUNDED: arm "${a.label}" changes "${d.path}", which is not a declared treatment variable. Declare it, remove it, or use kind "behavioural".`);
      }
    });
    if (cfgs.slice(1).some((c) => configHash(c) === configHash(cfgs[0]))) errors.push(`cell "${cell.label}": a treatment is identical to the control`);
    if (spec.warmup) cfgs.map((c) => (spec.warmup!.state === "common" ? controlValues(cfgs[0], c) : {})).forEach((set, i) => { const c = cfgs[i]; c.warmup = { days: spec.warmup!.days, set }; validateConfig(c).forEach((e) => errors.push(`cell "${cell.label}", arm "${arms[i].label}": ${e}`)); });
    if (errors.length) break;
    for (let r = 0; r < spec.replications; r++) {
      arms.forEach((a, armIndex) => {
        const seed = spec.commonRandomNumbers ? deriveSeed(spec.masterSeed, r) : deriveSeed(spec.masterSeed, r, 1 + cell.index * arms.length + armIndex);
        const config = { ...cfgs[armIndex], seed, name: `${spec.slug} / ${a.label} / ${cell.label}` };
        runs.push({ runId: `c${String(cell.index).padStart(3, "0")}-${slugify(a.label) || `arm${armIndex}`}-r${String(r).padStart(4, "0")}`, cell: cell.index, cellLabel: cell.label, arm: a.label, armIndex, replication: r, seed, factors: cell.factors, config, configHash: configHash(config) });
      });
    }
  }
  if (errors.length) throw new Error(`Invalid experiment:\n- ${[...new Set(errors)].slice(0, 12).join("\n- ")}`);
  if (new Set(runs.map((r) => r.runId)).size !== runs.length) throw new Error("Invalid experiment:\n- arm labels collide after normalisation; make them more distinct");
  return { experimentId: experimentId(spec), spec, cells, runs, differences: [...diffs.values()], aliases };
}
