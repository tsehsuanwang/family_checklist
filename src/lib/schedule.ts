export interface SpecialDay {
  id: string;
  family_id: string;
  starts_on: string;
  ends_on: string;
  /** 0 = Sunday ... 6 = Saturday. null means the day is off: no routines. */
  acts_like_day: number | null;
  /** Only for days off: the day counts as 100% complete instead of not counting. */
  counts_as_complete: boolean;
  label: string | null;
  created_at: string;
}

export const SPECIAL_DAY_COLUMNS = "id, family_id, starts_on, ends_on, acts_like_day, counts_as_complete, label, created_at";

export interface ScheduledAssignment {
  starts_on: string;
  ends_on: string | null;
  days_of_week: number[] | null;
}

export const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Today's date in the device's own time zone, as YYYY-MM-DD. */
export const toDateString = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

export const getToday = () => toDateString(new Date());

export const getDateDaysAgo = (daysAgo: number) => {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - daysAgo);
  return toDateString(date);
};

const dayOfWeekOf = (date: string) => new Date(`${date}T00:00:00`).getDay();

/**
 * The special day covering this date, if any. When several overlap, the one
 * added most recently wins, so a parent can carve a single day out of a longer
 * break (for example one school day in the middle of a holiday week).
 */
export const findSpecialDay = (date: string, specialDays: SpecialDay[]) =>
  specialDays
    .filter((day) => day.starts_on <= date && day.ends_on >= date)
    .sort((left, right) => right.created_at.localeCompare(left.created_at))[0];

/** The weekday whose routines run on this date, or null if it is a day off. */
export const effectiveDayOfWeek = (date: string, specialDays: SpecialDay[]) => {
  const specialDay = findSpecialDay(date, specialDays);
  if (!specialDay) return dayOfWeekOf(date);
  return specialDay.acts_like_day;
};

export const isScheduledOn = (assignment: ScheduledAssignment, date: string, specialDays: SpecialDay[]) => {
  if (assignment.starts_on > date) return false;
  if (assignment.ends_on && assignment.ends_on < date) return false;
  const day = effectiveDayOfWeek(date, specialDays);
  return day !== null && (assignment.days_of_week || []).includes(day);
};

/** True when this date is excused: no routines, but it counts as 100% done. */
export const isExcusedOn = (date: string, specialDays: SpecialDay[]) => {
  const specialDay = findSpecialDay(date, specialDays);
  return Boolean(specialDay && specialDay.acts_like_day === null && specialDay.counts_as_complete);
};

/** A short description for parents, e.g. "Day off" or "Like a Saturday". */
export const describeSpecialDay = (day: Pick<SpecialDay, "acts_like_day" | "counts_as_complete">) => {
  if (day.acts_like_day !== null) return `Like a ${WEEKDAY_NAMES[day.acts_like_day]}`;
  return day.counts_as_complete ? "Day off, counts as 100%" : "Day off";
};
