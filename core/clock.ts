/** Deterministic market clock. Simulated time only: never reads the wall clock. */
import type { SimConfig } from "./config.ts";

export type SessionType = "auction" | "continuous";
export interface SessionSpec { name: string; start: string; end: string; type: SessionType }

export const parseTime = (s: string): number => {
  const m = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(s);
  if (!m) throw new Error(`invalid time "${s}" (expected HH:MM)`);
  return +m[1] * 3600 + +m[2] * 60 + +(m[3] ?? 0);
};
export const formatTime = (sec: number) => [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60].map((x) => String(x).padStart(2, "0")).join(":");

/** `n` consecutive trading dates from `start` inclusive, skipping weekends and listed holidays. */
export function tradingDates(start: string, holidays: readonly string[], n: number): string[] {
  const skip = new Set(holidays), out: string[] = [];
  const d = new Date(`${start}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) throw new Error(`invalid start date "${start}"`);
  while (out.length < n) {
    const iso = d.toISOString().slice(0, 10), dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6 && !skip.has(iso)) out.push(iso);
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export class MarketClock {
  readonly dates: string[];
  readonly stepsPerDay: number;
  readonly stepMinutes: number;
  readonly totalSteps: number;
  /** Per step-of-day lookup tables. */
  readonly secOfDay: Int32Array; readonly sessionIdx: Uint8Array; readonly lastOfSession: Uint8Array;
  readonly sessions: SessionSpec[];
  readonly continuousStepsPerDay: number;

  constructor(cfg: SimConfig) {
    this.sessions = cfg.sessions; this.stepMinutes = cfg.stepSeconds / 60;
    const secs: number[] = [], idx: number[] = [], last: number[] = [];
    cfg.sessions.forEach((s, i) => {
      const a = parseTime(s.start), b = parseTime(s.end);
      for (let t = a; t < b; t += cfg.stepSeconds) { secs.push(t); idx.push(i); last.push(t + cfg.stepSeconds >= b ? 1 : 0); }
    });
    this.secOfDay = Int32Array.from(secs); this.sessionIdx = Uint8Array.from(idx); this.lastOfSession = Uint8Array.from(last);
    this.stepsPerDay = secs.length;
    this.continuousStepsPerDay = idx.filter((i) => cfg.sessions[i].type === "continuous").length;
    this.dates = tradingDates(cfg.calendar.startDate, cfg.calendar.holidays, cfg.calendar.tradingDays);
    this.totalSteps = this.stepsPerDay * cfg.calendar.tradingDays;
  }
  day(step: number) { return Math.floor(step / this.stepsPerDay); }
  sod(step: number) { return step % this.stepsPerDay; }
  timestamp(step: number) { return `${this.dates[this.day(step)]}T${formatTime(this.secOfDay[this.sod(step)])}`; }
}

/** When does an asset traded on `day` become available? Returns [day, secondOfDay]; [day,-1] = immediately. */
export interface SettlementLeg { lagDays: number; availableAt: "open" | string }
export function settlementDue(leg: SettlementLeg, day: number): [number, number] {
  if (leg.lagDays === 0) return [day, -1];
  return [day + leg.lagDays, leg.availableAt === "open" ? 0 : parseTime(leg.availableAt)];
}
