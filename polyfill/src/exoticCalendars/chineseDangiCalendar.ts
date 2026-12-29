import { ExoticCalendarWithoutId } from '../internal/calendarImpl'
import {
  type IntlScrapedCalendarConfig,
  createIntlScrapedCalendar,
} from './utils/intlScrapedCalendar'

// Month-day slots store a canonical reference date, not the user-supplied year.
// For Chinese/Dangi leap months, Temporal uses a modern reference table rather
// than blindly accepting every historical Intl result. A value of 0 means that
// monthCode has no accepted month-day leap-month reference row; 29 means that
// days 1-29 are accepted as leap month-days, but day 30 constrains to the
// corresponding common month. Month codes omitted from this table are accepted
// according to normal calendar lookup.
const monthDayLeapMonthMaxDays: Record<number, number> = {
  1: 0,
  2: 29,
  8: 29,
  9: 29,
  10: 29,
  11: 29,
  12: 0,
}

// Parallel to month codes M01L-M12L. Most leap months use a modern 29-day year
// (day < 30) and an older 30-day year (day >= 30); M11L splits at day 29
// (2033 vs 2034). M01L and M12L have no day-30 year in ICU4C, so both tables
// carry their 29-day leap year.
const monthDayLeapMonthShortSearchYears = [
  1651, 1947, 1966, 1963, 1971, 1960, 1968, 1957, 2014, 1984, 2033, 1890,
]

const monthDayLeapMonthLongSearchYears = [
  1651, 1765, 1955, 1944, 1952, 1941, 1938, 1718, 2014, 1984, 2034, 1890,
]

const commonScrapedCalendarConfig: IntlScrapedCalendarConfig = {
  leapMonthMeta: 13,
  monthDayLeapMonthMaxDays,
  // When a Chinese/Dangi month-day leap month-day falls outside the
  // accepted leap reference table, Temporal constrains through the
  // corresponding common month. Common lunisolar months top out at 30 days.
  monthDayCommonMonthMaxDay: 30,
  getMonthDaySearchStartYear: getChineseDangiMonthDaySearchStartYear,
}

export function createChineseDangiCalendar(
  canonicalId: string,
): ExoticCalendarWithoutId {
  return createIntlScrapedCalendar(canonicalId, commonScrapedCalendarConfig)
}

function getChineseDangiMonthDaySearchStartYear(
  monthCodeNumber: number,
  isLeapMonth: boolean,
  day: number,
): number {
  if (!isLeapMonth) {
    return 1972
  }
  if (day >= 30 || (monthCodeNumber === 11 && day >= 29)) {
    return monthDayLeapMonthLongSearchYears[monthCodeNumber - 1] ?? 1972
  }
  return monthDayLeapMonthShortSearchYears[monthCodeNumber - 1] ?? 1972
}
