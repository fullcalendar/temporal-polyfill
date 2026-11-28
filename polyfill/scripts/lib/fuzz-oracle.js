/*
A literal transcription of the spec's calendar-unit difference, for checking
the shim's closed form (diffCalendarDates) in leap-month calendars
-----------------------------------------------------------------------------
NonISODateUntil counts whole years one at a time, then whole months, until the
next candidate would surpass the end date (NonISODateSurpasses). This does the
same, slowly, using only public Temporal calls on the implementation `T`. So it
runs on the shim's own calendar data, and differences between hosts' Chinese
and Dangi data don't matter.
*/
export function calendarUntilByOracle(T, calendar, one, two, largestUnit) {
  const sign = -T.PlainDate.compare(one, two)
  if (!sign) {
    return 'PT0S'
  }

  const cal = createCalendarQueries(T, calendar)
  const surpasses = (years, months, days) =>
    nonIsoDateSurpasses(cal, sign, one, two, years, months, days)

  let years = 0
  if (largestUnit === 'years') {
    for (let candidate = sign; !surpasses(candidate, 0, 0); candidate += sign) {
      years = candidate
    }
  }

  let months = 0
  for (
    let candidate = sign;
    !surpasses(years, candidate, 0);
    candidate += sign
  ) {
    months = candidate
  }

  // Adding days is exact, so count them from the date the years and months
  // reach, then confirm one more day would surpass
  const { year, month } = cal.balanceYearMonth(
    one.year + years,
    cal.monthCodeToOrdinal(one.year + years, one.monthCode) + months,
  )
  const reached = T.PlainDate.from({
    calendar,
    year,
    month,
    day: Math.min(one.day, cal.daysInMonth(year, month)),
  })
  const days = reached.until(two, { largestUnit: 'days' }).days
  if (
    surpasses(years, months, days) ||
    !surpasses(years, months, days + sign)
  ) {
    throw new Error('Oracle day count is inconsistent')
  }

  return T.Duration.from({ years, months, days }).toString()
}

// NonISODateSurpasses: first by monthCode, in string order, then by the
// constrained ordinal month, then by the day after adding days
function nonIsoDateSurpasses(cal, sign, one, two, years, months, days) {
  const year0 = one.year + years
  if (compareSurpasses(sign, year0, one.monthCode, one.day, two)) {
    return true
  }

  const moved = cal.balanceYearMonth(
    year0,
    cal.monthCodeToOrdinal(year0, one.monthCode) + months,
  )
  if (compareSurpasses(sign, moved.year, moved.month, one.day, two)) {
    return true
  }
  if (!days) {
    return false
  }

  const day = Math.min(one.day, cal.daysInMonth(moved.year, moved.month))
  const end = cal.createDate(moved.year, moved.month, day).add({ days })
  return compareSurpasses(sign, end.year, end.month, end.day, two)
}

// CompareSurpasses, with the month given as an ordinal or a monthCode
function compareSurpasses(sign, year, monthOrCode, day, target) {
  if (year !== target.year) {
    return sign * (year - target.year) > 0
  }
  if (typeof monthOrCode === 'string') {
    if (monthOrCode !== target.monthCode) {
      return sign > 0
        ? monthOrCode > target.monthCode
        : target.monthCode > monthOrCode
    }
  } else if (monthOrCode !== target.month) {
    return sign * (monthOrCode - target.month) > 0
  }
  return sign * (day - target.day) > 0
}

function createCalendarQueries(T, calendar) {
  const createDate = (year, month, day) =>
    T.PlainDate.from({ calendar, year, month, day })
  const monthsInYear = (year) => createDate(year, 1, 1).monthsInYear

  return {
    createDate,
    daysInMonth: (year, month) => createDate(year, month, 1).daysInMonth,
    // ConstrainMonthCode then MonthCodeToOrdinal
    monthCodeToOrdinal: (year, monthCode) =>
      T.PlainDate.from(
        { calendar, year, monthCode, day: 1 },
        { overflow: 'constrain' },
      ).month,
    balanceYearMonth(year, month) {
      while (month <= 0) {
        year--
        month += monthsInYear(year)
      }
      for (let n; month > (n = monthsInYear(year)); year++) {
        month -= n
      }
      return { year, month }
    },
  }
}
