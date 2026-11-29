import { RoundingMathOptions, RoundingMode } from './utils'

type DiffFunc<
  T extends
    | Temporal.Instant
    | Temporal.PlainTime
    | Temporal.PlainYearMonth
    | Temporal.PlainDate
    | Temporal.PlainDateTime
    | Temporal.ZonedDateTime =
    | Temporal.Instant
    | Temporal.PlainTime
    | Temporal.PlainYearMonth
    | Temporal.PlainDate
    | Temporal.PlainDateTime
    | Temporal.ZonedDateTime,
> = {
  (date0: T, date1: T, options?: RoundingMode | RoundingMathOptions): number
}

function createDiffFunc(unit: PluralOnlyUnit): DiffFunc {
  return (
    date0: any,
    date1: any,
    options?: RoundingMode | RoundingMathOptions,
  ) => {
    const normOptions = normalizeDiffOptions(options)

    // TODO: throw error if unit impossible for input-types?
    // like diffing years for PlainTime?

    // Any rounding option selects the rounded path, where the requested unit
    // is both largest and smallest. An increment alone then rounds at that
    // unit with until()'s default `trunc` mode, matching native defaults.
    // Otherwise the result is an exact fractional total.
    if (
      normOptions.roundingMode ||
      normOptions.roundingIncrement !== undefined
    ) {
      return date0.until(date1, {
        ...normOptions,
        largestUnit: unit,
        smallestUnit: unit,
      })[unit]
    }

    // Time units diff with hours as the largest unit. Diffing straight into a
    // sub-second unit would put the whole span in one float64 field, which
    // loses digits past 2^53 before the total is taken. Every field of an
    // hours-balanced span is exact, and total() then divides the exact sum.
    // The elapsed time, and so the total, is the same for any time unit.
    const duration = date0.until(date1, {
      largestUnit: isTimeUnit(unit) ? 'hours' : unit,
    })

    // Equal inputs total to zero. Short-circuit before involving relativeTo,
    // whose validation and unit-window probing can throw at the boundaries.
    if (duration.blank) {
      return 0
    }

    // Time-unit helpers produce pure elapsed-time totals. This keeps Instant
    // and PlainTime valid because neither can be used as a `relativeTo` value.
    if (isTimeUnit(unit)) {
      return duration.total(unit)
    }

    // Date-bearing objects need `relativeTo` so totals account for calendar
    // units and, for ZonedDateTime, time-zone transitions. PlainYearMonth has
    // month precision, so day 1 gives Duration.total a concrete date anchor.
    const relativeTo = (
      !('day' in date0) && 'toPlainDate' in date0
        ? date0.toPlainDate({ day: 1 })
        : date0
    ) as Temporal.PlainDate | Temporal.PlainDateTime | Temporal.ZonedDateTime

    return duration.total({ unit, relativeTo })
  }
}

// TODO: more DRY with elsewhere?
function isTimeUnit(unit: PluralOnlyUnit): unit is TimeUnit {
  return (
    unit === 'hours' ||
    unit === 'minutes' ||
    unit === 'seconds' ||
    unit === 'milliseconds' ||
    unit === 'microseconds' ||
    unit === 'nanoseconds'
  )
}

export const diffYears = createDiffFunc('years') as DiffFunc<
  | Temporal.PlainYearMonth
  | Temporal.PlainDate
  | Temporal.PlainDateTime
  | Temporal.ZonedDateTime
>
export const diffMonths = createDiffFunc('months') as DiffFunc<
  | Temporal.PlainYearMonth
  | Temporal.PlainDate
  | Temporal.PlainDateTime
  | Temporal.ZonedDateTime
>
export const diffWeeks = createDiffFunc('weeks') as DiffFunc<
  Temporal.PlainDate | Temporal.PlainDateTime | Temporal.ZonedDateTime
>
export const diffDays = createDiffFunc('days') as DiffFunc<
  Temporal.PlainDate | Temporal.PlainDateTime | Temporal.ZonedDateTime
>
export const diffHours = createDiffFunc('hours') as DiffFunc<
  | Temporal.Instant
  | Temporal.PlainTime
  | Temporal.PlainDateTime
  | Temporal.ZonedDateTime
>
export const diffMinutes = createDiffFunc('minutes') as DiffFunc<
  | Temporal.Instant
  | Temporal.PlainTime
  | Temporal.PlainDateTime
  | Temporal.ZonedDateTime
>
export const diffSeconds = createDiffFunc('seconds') as DiffFunc<
  | Temporal.Instant
  | Temporal.PlainTime
  | Temporal.PlainDateTime
  | Temporal.ZonedDateTime
>
export const diffMilliseconds = createDiffFunc('milliseconds') as DiffFunc<
  | Temporal.Instant
  | Temporal.PlainTime
  | Temporal.PlainDateTime
  | Temporal.ZonedDateTime
>
export const diffMicroseconds = createDiffFunc('microseconds') as DiffFunc<
  | Temporal.Instant
  | Temporal.PlainTime
  | Temporal.PlainDateTime
  | Temporal.ZonedDateTime
>
export const diffNanoseconds = createDiffFunc('nanoseconds') as DiffFunc<
  | Temporal.Instant
  | Temporal.PlainTime
  | Temporal.PlainDateTime
  | Temporal.ZonedDateTime
>

// Options
// -----------------------------------------------------------------------------

type PluralOnlyUnit = 'years' | 'months' | 'weeks' | 'days' | TimeUnit

type TimeUnit =
  | 'hours'
  | 'minutes'
  | 'seconds'
  | 'milliseconds'
  | 'microseconds'
  | 'nanoseconds'

function normalizeDiffOptions(
  options: RoundingMode | RoundingMathOptions | undefined,
): RoundingMathOptions {
  return typeof options === 'string' ? { roundingMode: options } : options || {}
}
