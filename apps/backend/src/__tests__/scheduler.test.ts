import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

// We need to test ScheduleConfig which reads env vars at construction time.
// Import after setting env vars.
let ScheduleConfig: typeof import("../scheduler").ScheduleConfig;

function loadScheduler() {
  // Force re-import with current env
  return vi.importActual("../scheduler") as Promise<typeof import("../scheduler")>;
}

describe("ScheduleConfig", () => {
  const OLD_ENV = { ...process.env };

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...OLD_ENV };
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    process.env = OLD_ENV;
  });

  describe('SCHEDULE_TYPE="always"', () => {
    it("isActiveNow returns true", async () => {
      process.env.SCHEDULE_TYPE = "always";
      const mod = await loadScheduler();
      const cfg = new mod.ScheduleConfig();
      expect(cfg.isActiveNow()).toBe(true);
    });

    it("getNextStart returns null", async () => {
      process.env.SCHEDULE_TYPE = "always";
      const mod = await loadScheduler();
      const cfg = new mod.ScheduleConfig();
      expect(cfg.getNextStart()).toBeNull();
    });

    it("statusMessage returns 'Always monitoring'", async () => {
      process.env.SCHEDULE_TYPE = "always";
      const mod = await loadScheduler();
      const cfg = new mod.ScheduleConfig();
      expect(cfg.statusMessage()).toBe("Always monitoring");
    });
  });

  describe('SCHEDULE_TYPE="weekday"', () => {
    beforeEach(() => {
      process.env.SCHEDULE_TYPE = "weekday";
      process.env.SCHEDULE_START_TIME = "22:00";
      process.env.SCHEDULE_DURATION_MINUTES = "150";
    });

    it("isActiveNow returns true during schedule window on matching weekday", async () => {
      process.env.SCHEDULE_DAYS = "mon,tue";
      // 2026-08-10 (Mon) 22:30 JST = 2026-08-10 13:30 UTC
      const time = new Date("2026-08-10T13:30:00Z");
      vi.setSystemTime(time);

      const mod = await loadScheduler();
      const cfg = new mod.ScheduleConfig();
      expect(cfg.isActiveNow()).toBe(true);
    });

    it("isActiveNow returns false outside schedule window", async () => {
      process.env.SCHEDULE_DAYS = "mon,tue";
      // 2026-08-10 (Mon) 21:00 JST = 2026-08-10 12:00 UTC (1 hour before start)
      const time = new Date("2026-08-10T12:00:00Z");
      vi.setSystemTime(time);

      const mod = await loadScheduler();
      const cfg = new mod.ScheduleConfig();
      expect(cfg.isActiveNow()).toBe(false);
    });

    it("isActiveNow returns false on non-matching weekday", async () => {
      process.env.SCHEDULE_DAYS = "mon,tue";
      // 2026-08-12 (Wed) 22:30 JST = 2026-08-12 13:30 UTC
      const time = new Date("2026-08-12T13:30:00Z");
      vi.setSystemTime(time);

      const mod = await loadScheduler();
      const cfg = new mod.ScheduleConfig();
      expect(cfg.isActiveNow()).toBe(false);
    });

    it("isActiveNow returns true at exact start time", async () => {
      process.env.SCHEDULE_DAYS = "mon,tue";
      // 2026-08-10 (Mon) 22:00 JST = 2026-08-10 13:00 UTC
      const time = new Date("2026-08-10T13:00:00Z");
      vi.setSystemTime(time);

      const mod = await loadScheduler();
      const cfg = new mod.ScheduleConfig();
      expect(cfg.isActiveNow()).toBe(true);
    });

    it("isActiveNow returns false just before start time", async () => {
      process.env.SCHEDULE_DAYS = "mon,tue";
      // 2026-08-10 (Mon) 21:59 JST = 2026-08-10 12:59 UTC
      const time = new Date("2026-08-10T12:59:59Z");
      vi.setSystemTime(time);

      const mod = await loadScheduler();
      const cfg = new mod.ScheduleConfig();
      expect(cfg.isActiveNow()).toBe(false);
    });

    it("getNextStart returns next scheduled time", async () => {
      process.env.SCHEDULE_DAYS = "mon,tue";
      // Wednesday 08-12 01:00 JST = 08-11 16:00 UTC
      // Next matching day after Wed is next Monday at 22:00 JST
      const time = new Date("2026-08-11T16:00:00Z"); // Wed 01:00 JST
      vi.setSystemTime(time);

      const mod = await loadScheduler();
      const cfg = new mod.ScheduleConfig();
      const next = cfg.getNextStart();
      expect(next).not.toBeNull();
      // Next Monday 08-17 22:00 JST = 08-17 13:00 UTC
      expect(next!.toISOString()).toBe("2026-08-17T13:00:00.000Z");
    });

    it("accepts Japanese weekday names", async () => {
      process.env.SCHEDULE_DAYS = "月,火";
      const time = new Date("2026-08-10T13:30:00Z"); // Mon 22:30 JST
      vi.setSystemTime(time);

      const mod = await loadScheduler();
      const cfg = new mod.ScheduleConfig();
      expect(cfg.isActiveNow()).toBe(true);
      expect(cfg.statusMessage()).toContain("Mon,Tue");
    });

    it("empty scheduleDays matches all days", async () => {
      process.env.SCHEDULE_DAYS = "";
      const time = new Date("2026-08-12T13:30:00Z"); // Wed 22:30 JST
      vi.setSystemTime(time);

      const mod = await loadScheduler();
      const cfg = new mod.ScheduleConfig();
      expect(cfg.isActiveNow()).toBe(true);
    });
  });

  describe('SCHEDULE_TYPE="day_of_month"', () => {
    beforeEach(() => {
      process.env.SCHEDULE_TYPE = "day_of_month";
      process.env.SCHEDULE_START_TIME = "22:00";
      process.env.SCHEDULE_DURATION_MINUTES = "150";
    });

    it("isActiveNow returns true on matching day", async () => {
      process.env.SCHEDULE_DAYS = "5,15,25";
      // 2026-08-05 (day 5) 22:30 JST = 2026-08-05 13:30 UTC
      const time = new Date("2026-08-05T13:30:00Z");
      vi.setSystemTime(time);

      const mod = await loadScheduler();
      const cfg = new mod.ScheduleConfig();
      expect(cfg.isActiveNow()).toBe(true);
    });

    it("isActiveNow returns false on non-matching day", async () => {
      process.env.SCHEDULE_DAYS = "5,15,25";
      // 2026-08-06 (day 6) 22:30 JST
      const time = new Date("2026-08-06T13:30:00Z");
      vi.setSystemTime(time);

      const mod = await loadScheduler();
      const cfg = new mod.ScheduleConfig();
      expect(cfg.isActiveNow()).toBe(false);
    });

    it("isActiveNow returns false before schedule start on matching day", async () => {
      process.env.SCHEDULE_DAYS = "5,15,25";
      // 2026-08-05 (day 5) 21:00 JST
      const time = new Date("2026-08-05T12:00:00Z");
      vi.setSystemTime(time);

      const mod = await loadScheduler();
      const cfg = new mod.ScheduleConfig();
      expect(cfg.isActiveNow()).toBe(false);
    });

    it("getNextStart returns correct next date", async () => {
      process.env.SCHEDULE_DAYS = "5,15,25";
      // 2026-08-06 (day 6) 00:00 JST
      const time = new Date("2026-08-05T15:00:00Z");
      vi.setSystemTime(time);

      const mod = await loadScheduler();
      const cfg = new mod.ScheduleConfig();
      const next = cfg.getNextStart();
      expect(next).not.toBeNull();
      // Next should be 08-15 22:00 JST = 08-15 13:00 UTC
      expect(next!.toISOString()).toBe("2026-08-15T13:00:00.000Z");
    });
  });

  describe("durationMinutes", () => {
    it("respects SCHEDULE_DURATION_MINUTES", async () => {
      process.env.SCHEDULE_TYPE = "weekday";
      process.env.SCHEDULE_DAYS = "mon";
      process.env.SCHEDULE_START_TIME = "22:00";
      process.env.SCHEDULE_DURATION_MINUTES = "60";
      // Mon 22:30 JST = active
      const time1 = new Date("2026-08-10T13:30:00Z");
      vi.setSystemTime(time1);

      const mod = await loadScheduler();
      const cfg = new mod.ScheduleConfig();
      expect(cfg.isActiveNow()).toBe(true);
    });

    it("returns false after duration expires", async () => {
      process.env.SCHEDULE_TYPE = "weekday";
      process.env.SCHEDULE_DAYS = "mon";
      process.env.SCHEDULE_START_TIME = "22:00";
      process.env.SCHEDULE_DURATION_MINUTES = "60";
      // Mon 23:30 JST = 1.5 hours after start, beyond 60min duration
      const time = new Date("2026-08-10T14:30:00Z");
      vi.setSystemTime(time);

      const mod = await loadScheduler();
      const cfg = new mod.ScheduleConfig();
      expect(cfg.isActiveNow()).toBe(false);
    });

    it("defaults to 1440 minutes (24 hours)", async () => {
      process.env.SCHEDULE_TYPE = "weekday";
      process.env.SCHEDULE_DAYS = "mon";
      process.env.SCHEDULE_START_TIME = "22:00";
      delete process.env.SCHEDULE_DURATION_MINUTES;
      // Mon 23:30 JST - still within default 1440min
      const time = new Date("2026-08-10T14:30:00Z");
      vi.setSystemTime(time);

      const mod = await loadScheduler();
      const cfg = new mod.ScheduleConfig();
      expect(cfg.durationMinutes).toBe(1440);
      expect(cfg.isActiveNow()).toBe(true);
    });
  });
});
