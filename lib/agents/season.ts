import { IVY_DAY_2026, IVY_SCHOOLS, ED_NOTIFICATION_2025, COMMENCEMENT_2026 } from "../../scripts/seed-community/data-events";

export type SeasonContext = {
  /** Short label for logging. */
  label: string;
  /** Natural-language sentence handed to the LLM so generated content matches the real
   * calendar — never fabricated, just "what point in the academic year is it right now". */
  detail: string;
  isDecisionSeason: boolean;
  isEdDecisionSeason: boolean;
  isCommencementSeason: boolean;
  isApplicationDeadlineSeason: boolean;
};

const MONTH_CONTEXT: SeasonContext[] = [
  { label: "January — RD crunch", detail: "it's early January; RD application deadlines (most commonly Jan 1) just passed or are landing this week, and spring semester is starting back up", isDecisionSeason: false, isEdDecisionSeason: false, isCommencementSeason: false, isApplicationDeadlineSeason: true },
  { label: "February — decision wait", detail: "it's February; RD applications are all in and everyone's just waiting, spring semester is in full swing", isDecisionSeason: false, isEdDecisionSeason: false, isCommencementSeason: false, isApplicationDeadlineSeason: false },
  { label: "March — decision season", detail: "it's March, the height of Regular Decision notification season — most schools release decisions in the last two weeks of March, with Ivy Day (all 8 Ivies on the same day) typically the last Thursday of March", isDecisionSeason: true, isEdDecisionSeason: false, isCommencementSeason: false, isApplicationDeadlineSeason: false },
  { label: "April — commitment season", detail: "it's April; admitted students are visiting campuses and weighing offers ahead of the May 1 National College Decision Day deadline", isDecisionSeason: false, isEdDecisionSeason: false, isCommencementSeason: false, isApplicationDeadlineSeason: false },
  { label: "May — finals & commencement", detail: "it's May; National College Decision Day (May 1) just passed, finals are happening, and commencement ceremonies are starting for graduating seniors", isDecisionSeason: false, isEdDecisionSeason: false, isCommencementSeason: true, isApplicationDeadlineSeason: false },
  { label: "June — early summer", detail: "it's June; the school year just ended, more commencements are wrapping up, and students are starting summer internships or programs", isDecisionSeason: false, isEdDecisionSeason: false, isCommencementSeason: true, isApplicationDeadlineSeason: false },
  { label: "July — mid-summer", detail: "it's mid-summer; students are deep into internships, summer programs, or just relaxing before fall — the next admissions cycle hasn't started yet, rising seniors are starting to think about where to apply", isDecisionSeason: false, isEdDecisionSeason: false, isCommencementSeason: false, isApplicationDeadlineSeason: false },
  { label: "August — back to school", detail: "it's August; move-in and back-to-school season, fall semester is starting, and seniors are finalizing their college lists and starting applications", isDecisionSeason: false, isEdDecisionSeason: false, isCommencementSeason: false, isApplicationDeadlineSeason: false },
  { label: "September — fall crunch begins", detail: "it's September; fall semester is in full swing and seniors applying Early Decision/Early Action are deep in essay-writing mode ahead of the common November 1 deadline", isDecisionSeason: false, isEdDecisionSeason: false, isCommencementSeason: false, isApplicationDeadlineSeason: false },
  { label: "October — ED/EA deadline crunch", detail: "it's October; Early Decision and Early Action deadlines (most commonly November 1) are bearing down, so applicants are in a final essay-polishing scramble", isDecisionSeason: false, isEdDecisionSeason: false, isCommencementSeason: false, isApplicationDeadlineSeason: true },
  { label: "November — ED/EA submitted, RD looming", detail: "it's November; ED/EA applications just got submitted (Nov 1 deadline), the wait for December decisions has begun, and Regular Decision deadlines (commonly Jan 1) are the next thing on the calendar", isDecisionSeason: false, isEdDecisionSeason: false, isCommencementSeason: false, isApplicationDeadlineSeason: false },
  { label: "December — ED/EA decisions", detail: "it's December; Early Decision/Early Action notifications are landing (most commonly mid-December, around Dec 15), finals are happening, and it's winter break for most students", isDecisionSeason: false, isEdDecisionSeason: true, isCommencementSeason: false, isApplicationDeadlineSeason: false },
];

function isWithinDays(now: Date, target: Date, days: number): boolean {
  return Math.abs(now.getTime() - target.getTime()) <= days * 24 * 3600 * 1000;
}

/** Base month-shaped context, evergreen across years — used for any date not close to one of
 * the specific researched anchors below. */
export function getAcademicSeasonContext(now: Date): SeasonContext {
  return MONTH_CONTEXT[now.getMonth()];
}

/**
 * If `now` happens to land near one of the specific, researched real-world dates already
 * anchoring the seed data (Ivy Day 2026, Dec 15 2025 ED notifications, 2026 commencements),
 * return an extra-precise sentence for that exact event instead of the generic month
 * description. Returns null outside those windows — never fabricates a date.
 */
export function getPreciseEventContext(now: Date): string | null {
  if (isWithinDays(now, IVY_DAY_2026, 2)) {
    return `today is Ivy Day (or within a day or two of it) — all 8 Ivy League schools (${IVY_SCHOOLS.join(", ")}) release Regular Decision results on the same day, so this is peak "I got in / waitlisted / rejected" post energy for Ivy applicants specifically`;
  }
  if (isWithinDays(now, ED_NOTIFICATION_2025, 2)) {
    return "today is (or is within a day or two of) the most common Early Decision/Early Action notification date (Dec 15) — ED/EA applicants are getting results right now";
  }
  for (const [uni, date] of Object.entries(COMMENCEMENT_2026)) {
    if (isWithinDays(now, date, 2)) {
      return `today is (or is within a day or two of) ${uni}'s commencement — graduating seniors there are finishing up finals/graduation`;
    }
  }
  return null;
}

/** Single natural-language sentence for prompt context: precise anchor if one applies right
 * now, otherwise the evergreen month-based description. */
export function describeCurrentMoment(now: Date = new Date()): string {
  return getPreciseEventContext(now) ?? getAcademicSeasonContext(now).detail;
}
