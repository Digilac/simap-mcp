/**
 * Dates as simap uses them: calendar days and deadlines in Swiss time.
 */

const ZURICH = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Zurich",
  dateStyle: "short",
  timeStyle: "short",
});

/** `YYYY-MM-DD HH:mm` in Europe/Zurich, whatever the time zone of the machine. */
export function zurichDateTime(date: Date): string {
  return ZURICH.format(date);
}

/** `YYYY-MM-DD` in Europe/Zurich. */
export function zurichDate(date: Date): string {
  return zurichDateTime(date).slice(0, 10);
}

/** A date alone, or a date and time with its offset, as simap sends them. */
const SIMAP_DATE = /^\d{4}-\d{2}-\d{2}(T.+(Z|[+-]\d{2}:\d{2}))?$/;

/**
 * The day of a deadline and the calendar days left until it, both in Swiss
 * time. A deadline without a time runs until the end of its day. Undefined
 * when `deadline` is not a date simap would send.
 */
export function timeLeft(
  deadline: string,
  now: Date
): { day: string; left: string } | undefined {
  const parsed = new Date(deadline);
  if (!SIMAP_DATE.test(deadline) || Number.isNaN(parsed.getTime())) return undefined;

  const hasTime = deadline.includes("T");
  const day = hasTime ? zurichDate(parsed) : deadline;
  // Both days are read as UTC midnights: a clock change cannot skew the count.
  const days = (Date.parse(day) - Date.parse(zurichDate(now))) / 86_400_000;

  if (days < 0 || (hasTime && parsed <= now)) return { day, left: "passed" };
  if (days === 0) return { day, left: "today" };
  return { day, left: days === 1 ? "1 day left" : `${days} days left` };
}
