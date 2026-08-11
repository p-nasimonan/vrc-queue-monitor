import { describe, it, expect } from "vitest";
import { computeMetric, eventDateJst } from "../api";

describe("computeMetric", () => {
  it("returns nUsers and queueSize when no override needed", () => {
    const result = computeMetric(10, 0, 80, 0);
    expect(result).toEqual({ currentUsers: 10, effectiveQueue: 0 });
  });

  it("falls back to legacyCurrentUsers when nUsers is 0", () => {
    // When API returns 0 for nUsers but we have a legacy count, use legacy
    const result = computeMetric(0, 5, 80, 42);
    expect(result).toEqual({ currentUsers: 42, effectiveQueue: 5 });
  });

  it("does not fall back when both nUsers and legacy are 0", () => {
    const result = computeMetric(0, 0, 80, 0);
    expect(result).toEqual({ currentUsers: 0, effectiveQueue: 0 });
  });

  it("does not fall back when nUsers is non-zero even with legacy", () => {
    // nUsers > 0 takes priority over legacy, but queue correction still applies
    const result = computeMetric(30, 5, 80, 99);
    expect(result).toEqual({ currentUsers: 80, effectiveQueue: 5 });
  });

  it("caps currentUsers at capacity and computes effectiveQueue from overflow", () => {
    // 85 users in an 80-capacity instance = 80 current + 5 queue
    const result = computeMetric(85, 0, 80, 0);
    expect(result).toEqual({ currentUsers: 80, effectiveQueue: 5 });
  });

  it("caps at capacity even with legacy (nUsers non-zero)", () => {
    const result = computeMetric(100, 3, 80, 50);
    expect(result).toEqual({ currentUsers: 80, effectiveQueue: 20 });
  });

  it("returns nUsers as-is when nUsers <= capacity with no queue", () => {
    const result = computeMetric(40, 0, 80, 0);
    expect(result).toEqual({ currentUsers: 40, effectiveQueue: 0 });
  });

  it("handles capacity = 0 (unlimited)", () => {
    const result = computeMetric(100, 10, 0, 0);
    expect(result).toEqual({ currentUsers: 100, effectiveQueue: 10 });
  });

  it("handles capacity = 0 with legacy fallback", () => {
    const result = computeMetric(0, 10, 0, 50);
    expect(result).toEqual({ currentUsers: 50, effectiveQueue: 10 });
  });

  it("legacy fallback does not cap at capacity", () => {
    // Legacy values are not capped - only nUsers-based values are
    const result = computeMetric(0, 0, 80, 100);
    expect(result).toEqual({ currentUsers: 100, effectiveQueue: 0 });
  });

  it("corrects nUsers to capacity when queue is active but nUsers below capacity", () => {
    // queue_size > 0 means instance should be full, correct nUsers
    const result = computeMetric(30, 5, 80, 0);
    expect(result).toEqual({ currentUsers: 80, effectiveQueue: 5 });
  });

  it("does not correct when no queue", () => {
    const result = computeMetric(30, 0, 80, 0);
    expect(result).toEqual({ currentUsers: 30, effectiveQueue: 0 });
  });
});

describe("eventDateJst", () => {
  it("returns en-CA format date in JST", () => {
    // 2026-03-15 21:00 UTC = 2026-03-16 06:00 JST
    const date = new Date("2026-03-15T21:00:00Z");
    expect(eventDateJst(date)).toBe("2026-03-16");
  });

  it("returns same date when UTC time is during JST daytime", () => {
    // 2026-08-10 05:00 UTC = 2026-08-10 14:00 JST
    const date = new Date("2026-08-10T05:00:00Z");
    expect(eventDateJst(date)).toBe("2026-08-10");
  });

  it("handles midnight boundary (UTC→JST crosses date line)", () => {
    // 2026-08-10 15:00 UTC = 2026-08-11 00:00 JST
    const date = new Date("2026-08-10T15:00:00Z");
    expect(eventDateJst(date)).toBe("2026-08-11");
  });

  it("handles New Year boundary", () => {
    // 2025-12-31 15:00 UTC = 2026-01-01 00:00 JST
    const date = new Date("2025-12-31T15:00:00Z");
    expect(eventDateJst(date)).toBe("2026-01-01");
  });
});
