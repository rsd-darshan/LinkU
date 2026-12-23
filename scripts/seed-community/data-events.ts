// Real, researched dates (verified via web search, not fabricated) used to anchor
// decision-day and commencement posts to actual admissions-cycle events.

/** All 8 Ivies release Regular Decision on the same day — "Ivy Day". */
export const IVY_DAY_2026 = new Date("2026-03-26T19:00:00-05:00");
export const IVY_SCHOOLS = [
  "Harvard University", "Yale University", "Princeton University", "Columbia University",
  "Brown University", "Dartmouth College", "Cornell University", "University of Pennsylvania"
];

/** Most schools' ED/EA notifications land in this window; Dec 15 is the most common date. */
export const ED_NOTIFICATION_2025 = new Date("2025-12-15T17:00:00-05:00");

/** Typical non-Ivy Regular Decision window (mid-to-late March), used for schools outside
 * the researched set where an exact date wasn't verified. */
export const GENERIC_RD_WINDOW_START = new Date("2026-03-10T00:00:00-05:00");
export const GENERIC_RD_WINDOW_END = new Date("2026-04-01T00:00:00-05:00");

/** Real, verified 2026 commencement dates for schools where alumni "just graduated" posts
 * should land on the actual date rather than a random one. */
export const COMMENCEMENT_2026: Record<string, Date> = {
  "Harvard University": new Date("2026-05-28T10:00:00-04:00"),
  "MIT": new Date("2026-05-28T09:00:00-04:00"),
  "Yale University": new Date("2026-05-18T10:00:00-04:00"),
  "UC Berkeley": new Date("2026-05-16T10:30:00-07:00"),
  "UCLA": new Date("2026-06-13T09:00:00-07:00"),
  "Stanford University": new Date("2026-06-14T09:15:00-07:00"),
  "Duke University": new Date("2026-05-10T10:00:00-04:00"),
  "Northwestern University": new Date("2026-06-14T10:00:00-05:00"),
  "University of Michigan": new Date("2026-05-02T10:00:00-04:00"),
  "Georgetown University": new Date("2026-05-16T10:00:00-04:00"),
};
