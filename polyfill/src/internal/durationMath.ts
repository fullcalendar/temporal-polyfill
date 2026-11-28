import type { Temporal } from 'temporal-spec'
import {
  bigNanoInHour,
  bigNanoInMicro,
  bigNanoInMilli,
  bigNanoInMinute,
  bigNanoInSec,
  bigNanoInUtcDay,
} from './bigNano'
import {
  DurationCalendarFieldName,
  DurationFields,
  DurationTimeFields,
  durationCalendarFieldNamesAsc,
  durationDateFieldNamesAsc,
  durationFieldDefaults,
  durationFieldNamesAsc,
} from './durationFields'
import * as errorMessages from './errorMessages'
import { Overflow } from './optionsModel'
import { refineDurationRoundOptions } from './optionsRoundingRefine'
import {
  RelativeToSlots,
  isZonedEpochSlots,
  spanRelativeDuration,
} from './relativeMath'
import { roundDayTimeDuration, roundRelativeDuration } from './round'
import { createDurationSlots } from './slots'
import type { DurationRoundingOptions } from './temporalSpecHelpers'
import { nanoToGivenFields } from './unitMath'
import {
  DayTimeUnit,
  TimeUnit,
  Unit,
  nanoInSec,
  nanoInUtcDay,
  unitNanoMap,
} from './units'
import { NumberSign, clampEntity, divTrunc, throwRangeError } from './utils'

const maxCalendarUnit = 2 ** 32 - 1 // inclusive
const maxDurationSeconds = 2 ** 53

// Adding
// -----------------------------------------------------------------------------

export function addDurationsWithoutRelativeTo(
  doSubtract: boolean,
  slots: DurationFields,
  otherSlots: DurationFields,
): DurationFields & { sign: NumberSign } {
  const maxUnit = Math.max(
    getMaxDurationUnit(slots),
    getMaxDurationUnit(otherSlots),
  ) as Unit

  // Without relativeTo, days are treated as exactly 24 hours, but weeks and
  // larger have no fixed length. Throws if the largest unit exceeds days
  clampEntity(
    'unit',
    maxUnit,
    Unit.Nanosecond,
    Unit.Day,
    Overflow.Reject,
    durationFieldNamesAsc,
  )

  return addDayTimeDurationsChecked(
    doSubtract,
    slots,
    otherSlots,
    maxUnit as DayTimeUnit,
  )
}

function addDayTimeDurationsChecked(
  doSubtract: boolean,
  slots: DurationFields,
  otherSlots: DurationFields,
  maxUnit: DayTimeUnit,
): DurationFields & { sign: NumberSign } {
  // Duration addition only supports day-and-smaller units. Calendar units
  // cannot be balanced without a reference date, which this operation does
  // not accept.
  return createDurationSlots(
    validateDurationFields(
      addDayTimeDurations(
        slots,
        otherSlots,
        maxUnit as DayTimeUnit, // largestUnit
        doSubtract,
      ),
    ),
  )
}

function addDayTimeDurations(
  a: DurationFields,
  b: DurationFields,
  largestUnit: DayTimeUnit,
  doSubtract?: boolean,
): DurationFields {
  const bigNano0 = durationDayTimeToBigNano(a)
  const bigNano1 = durationDayTimeToBigNano(b)
  const combined = bigNano0 + bigNano1 * BigInt(doSubtract ? -1 : 1)

  if (!Number.isFinite(Number(combined / bigNanoInUtcDay))) {
    throwRangeError(errorMessages.outOfBoundsDate)
  }

  return {
    ...durationFieldDefaults,
    ...nanoToDurationDayTimeFields(combined, largestUnit),
  }
}

// Rounding
// -----------------------------------------------------------------------------

export function roundDuration<RA>(
  refineRelativeTo: (relativeToArg?: RA) => RelativeToSlots | undefined,
  slots: DurationFields & { sign: NumberSign }, // could get returned :(
  options:
    | DurationRoundingOptions<RA>
    | Temporal.PluralizeUnit<'day' | Temporal.TimeUnit>,
): DurationFields & { sign: NumberSign } {
  const durationLargestUnit = getMaxDurationUnit(slots)
  const [
    largestUnit,
    smallestUnit,
    roundingInc,
    roundingMode,
    relativeToSlots,
  ] = refineDurationRoundOptions(options, durationLargestUnit, refineRelativeTo)

  const maxUnit = Math.max(durationLargestUnit, largestUnit)

  // Without a relativeTo, day-and-smaller durations can round as fixed 24-hour
  // math. Any supplied relativeTo must stay observable, especially for zoned
  // day lengths.
  if (!relativeToSlots && maxUnit <= Unit.Day) {
    return createDurationSlots(
      validateDurationFields(
        roundDayTimeDuration(
          slots,
          largestUnit as DayTimeUnit,
          smallestUnit as DayTimeUnit,
          roundingInc,
          roundingMode,
        ),
      ),
    )
  }

  if (!relativeToSlots) {
    throwRangeError(errorMessages.missingRelativeTo)
  }

  const isZoned = isZonedEpochSlots(relativeToSlots)

  // Equal plain date-times and equal instants have an explicit zero-difference
  // path in the spec. A zoned difference whose largest unit is day or larger
  // instead enters relative rounding, where even zero can probe the next date
  // boundary and discover that it lies outside the Instant range.
  if (!slots.sign && (!isZoned || largestUnit < Unit.Day)) {
    return slots
  }

  // Balance sub-second largest units only up to seconds. Duration fields are
  // float64, and a valid time duration is under 2^53 seconds, so a seconds
  // field is always exact, but one huge millisecond, microsecond or nanosecond
  // field would lose digits before rounding.
  const [balancedDuration, endEpochNano, relativeOps] = spanRelativeDuration(
    relativeToSlots,
    slots,
    Math.max(largestUnit, Unit.Second),
  )

  return createDurationSlots(
    largestUnit < Unit.Second
      ? // The balanced fields then stop at seconds, not at largestUnit.
        // roundRelativeDuration can't take them: it returns its input as is
        // when rounding to 1 nanosecond, and its nudge only overwrites fields
        // up to largestUnit. This rounds the exact total and converts it to
        // largestUnit once, at the end (the spec's RoundTimeDuration, then
        // TemporalDurationFromInternal).
        roundDayTimeDuration(
          balancedDuration,
          largestUnit as DayTimeUnit,
          smallestUnit as DayTimeUnit,
          roundingInc,
          roundingMode,
        )
      : roundRelativeDuration(
          balancedDuration,
          endEpochNano,
          largestUnit,
          smallestUnit,
          roundingInc,
          roundingMode,
          relativeOps,
          isZoned,
        ),
  )
}

// Sign / Abs / Blank
// -----------------------------------------------------------------------------

export function absDuration(
  slots: DurationFields & { sign: NumberSign }, // could get returned :(
): DurationFields & { sign: NumberSign } {
  if (slots.sign === -1) {
    return negateDuration(slots)
  }
  return slots
}

export function negateDuration(
  slots: DurationFields,
): DurationFields & { sign: NumberSign } {
  return createDurationSlots(negateDurationFields(slots))
}

export function negateDurationFields(fields: DurationFields): DurationFields {
  const res = {} as DurationFields

  for (const fieldName of durationFieldNamesAsc) {
    res[fieldName] = fields[fieldName] * -1 || 0
  }

  return res
}

export function computeDurationSign(
  fields: DurationFields,
  fieldNames = durationFieldNamesAsc,
): NumberSign {
  let sign: NumberSign = 0

  for (const fieldName of fieldNames) {
    const fieldSign = Math.sign(fields[fieldName]) as NumberSign

    if (fieldSign) {
      if (sign && sign !== fieldSign) {
        throwRangeError(errorMessages.forbiddenDurationSigns)
      }
      sign = fieldSign
    }
  }

  return sign
}

export function validateDurationFields(fields: DurationFields): DurationFields {
  for (const calendarUnit of durationCalendarFieldNamesAsc) {
    validateDurationCalendarUnit(calendarUnit, fields[calendarUnit])
  }

  validateDurationDayTime(fields)

  return fields
}

/*
Checks that the days and time together stay within the max time duration, and
returns that total in nanoseconds. Duration time values may exceed
MAX_SAFE_INTEGER only as a fractional seconds tail, so this validates the
balanced whole-second part.
*/
export function validateDurationDayTime(fields: DurationFields): bigint {
  const bigNano = durationDayTimeToBigNano(fields)
  validateDurationTimeUnit(Number(bigNano / bigNanoInSec))
  return bigNano
}

// Fixed-unit APIs use this without constructing a complete Duration record.
export function validateDurationCalendarUnit(
  unit: DurationCalendarFieldName,
  value: number,
): number {
  return clampEntity(
    unit,
    value,
    -maxCalendarUnit,
    maxCalendarUnit,
    Overflow.Reject,
  )
}

export function validateDurationTimeUnit(n: number): void {
  if (!Number.isSafeInteger(n)) {
    throwRangeError(errorMessages.outOfBoundsDuration)
  }
}

// Field -> Nanosecond Conversions
// -----------------------------------------------------------------------------

export function durationOnlyTimeToBigNano(fields: DurationFields): bigint {
  // Only Instant math converts this way. Without a time zone, even days have
  // no fixed length (DST), so throws if the largest unit exceeds hours
  clampEntity(
    'unit',
    getMaxDurationUnit(fields),
    Unit.Nanosecond,
    Unit.Hour,
    Overflow.Reject,
    durationFieldNamesAsc,
  )

  return durationTimeToBigNano(fields)
}

export function durationDayTimeToBigNano(fields: DurationFields): bigint {
  return BigInt(fields.days) * bigNanoInUtcDay + durationTimeToBigNano(fields)
}

export function durationTimeToBigNano(fields: DurationFields): bigint {
  return (
    BigInt(fields.hours) * bigNanoInHour +
    BigInt(fields.minutes) * bigNanoInMinute +
    durationSubMinuteToBigNano(fields)
  )
}

export function durationSubMinuteToBigNano(fields: DurationFields): bigint {
  return (
    BigInt(fields.seconds) * bigNanoInSec +
    BigInt(fields.milliseconds) * bigNanoInMilli +
    BigInt(fields.microseconds) * bigNanoInMicro +
    BigInt(fields.nanoseconds)
  )
}

// Nanosecond -> Field Conversions
// -----------------------------------------------------------------------------

export function nanoToDurationDayTimeFields(
  largeNano: bigint,
): { days: number } & DurationTimeFields
export function nanoToDurationDayTimeFields(
  largeNano: bigint,
  largestUnit?: DayTimeUnit,
): Partial<DurationFields>
export function nanoToDurationDayTimeFields(
  bigNano: bigint,
  largestUnit: DayTimeUnit = Unit.Day,
): Partial<DurationFields> {
  const days = Number(bigNano / bigNanoInUtcDay)
  const timeNano = Number(bigNano % bigNanoInUtcDay)
  const unitNano = unitNanoMap[largestUnit]
  const largestUnitVal =
    largestUnit <= Unit.Second
      ? Number(bigNano / BigInt(unitNano))
      : days * (nanoInUtcDay / unitNano) + divTrunc(timeNano, unitNano)

  // Duration fields are stored as float64 values. The conversion above may
  // produce an unsafe-but-finite integer Number for millisecond/microsecond/
  // nanosecond largest units, which is allowed. What is not allowed is a
  // returned largest field whose Number value has rounded up to the 2^53-second
  // boundary.
  if (!Number.isFinite(largestUnitVal)) {
    throwRangeError(errorMessages.outOfBoundsDate)
  }

  if (
    largestUnit <= Unit.Second &&
    Math.abs(largestUnitVal) / (nanoInSec / unitNanoMap[largestUnit]) >=
      maxDurationSeconds
  ) {
    throwRangeError(errorMessages.outOfBoundsDate)
  }

  const dayTimeFields = nanoToGivenFields(
    timeNano,
    largestUnit,
    durationFieldNamesAsc,
  )
  dayTimeFields[durationFieldNamesAsc[largestUnit]] = largestUnitVal

  return dayTimeFields
}

export function nanoToDurationTimeFields(nano: number): DurationTimeFields
export function nanoToDurationTimeFields(
  nano: number,
  largestUnit: TimeUnit,
): Partial<DurationTimeFields>
export function nanoToDurationTimeFields(
  nano: number,
  largestUnit: TimeUnit = Unit.Hour,
): Partial<DurationTimeFields> {
  return nanoToGivenFields(
    nano,
    largestUnit,
    durationFieldNamesAsc as (keyof DurationTimeFields)[],
  )
}

// Utils
// -----------------------------------------------------------------------------

export function durationHasDateParts(fields: DurationFields): boolean {
  return Boolean(computeDurationSign(fields, durationDateFieldNamesAsc))
}

// The largest nonzero unit, searching down from `unit`. Returns nanoseconds when
// every unit searched is zero, so callers that need to know whether any unit is
// set must check that unit's field.
export function getMaxDurationUnit(
  fields: DurationFields,
  unit: Unit = Unit.Year,
): Unit {
  for (; unit > Unit.Nanosecond; unit--) {
    if (fields[durationFieldNamesAsc[unit]]) {
      break
    }
  }

  return unit
}
