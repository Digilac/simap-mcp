/**
 * Tests for deadlines counted in Swiss calendar days.
 */

import { describe, it, expect } from "vitest";
import { timeLeft, zurichDate, zurichDateTime } from "../../src/utils/dates.js";

describe("zurichDateTime", () => {
  it("uses Swiss time in winter and in summer", () => {
    expect(zurichDateTime(new Date("2026-12-22T13:05:00Z"))).toBe("2026-12-22 14:05");
    expect(zurichDateTime(new Date("2026-07-01T13:05:00Z"))).toBe("2026-07-01 15:05");
  });

  it("changes day at midnight in Zurich, not in UTC", () => {
    expect(zurichDate(new Date("2026-12-22T22:59:00Z"))).toBe("2026-12-22");
    expect(zurichDate(new Date("2026-12-22T23:00:00Z"))).toBe("2026-12-23");
  });
});

describe("timeLeft", () => {
  const now = new Date("2026-12-22T14:00:00+01:00");

  it.each([
    ["2027-02-10T12:00:00+01:00", "2027-02-10", "50 days left"],
    ["2026-12-23T08:00:00+01:00", "2026-12-23", "1 day left"],
    ["2026-12-22T17:00:00+01:00", "2026-12-22", "today"],
    // Passed to the minute, on the day itself.
    ["2026-12-22T14:00:00+01:00", "2026-12-22", "passed"],
    ["2026-12-21T23:59:00+01:00", "2026-12-21", "passed"],
    // The offset decides the day: this is the 23rd in Zurich.
    ["2026-12-22T23:30:00Z", "2026-12-23", "1 day left"],
    // Without a time, the whole day counts.
    ["2027-01-25", "2027-01-25", "34 days left"],
    ["2026-12-22", "2026-12-22", "today"],
    ["2026-12-21", "2026-12-21", "passed"],
    // Across both clock changes of a year.
    ["2027-12-22", "2027-12-22", "365 days left"],
  ])("%s", (deadline, day, left) => {
    expect(timeLeft(deadline, now)).toEqual({ day, left });
  });

  // Without an offset, the result would depend on the time zone of the machine.
  it.each(["", "soon", "2027-13-45", "2027-02-10T12:00:00", "10.02.2027"])(
    "ignores %j, which simap does not send",
    (deadline) => {
      expect(timeLeft(deadline, now)).toBeUndefined();
    }
  );
});
