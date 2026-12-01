import type { Temporal as TemporalSpec } from 'temporal-spec'
import type { RoundingMathOptions, RoundingMode } from 'temporal-utils'
import {
  attachDebugString,
  defineTemporalClass,
  forbiddenValueOf,
} from '../../apiHelpers/classStyle'
import { diffZonedDateTimes } from '../../apiHelpers/diffHelpers'
import {
  adaptRecordTimeUnitDiff,
  diffZonedDays,
  diffZonedEpochNanoTimeUnit,
  diffZonedMonths,
  diffZonedWeeks,
  diffZonedYears,
} from '../../apiHelpers/diffUnitHelpers'
import { dateFieldGetters, timeGetters } from '../../apiHelpers/gettersForSlots'
import {
  moveDateByMonths,
  moveDateByYears,
  reversedMove,
} from '../../apiHelpers/moveHelpers'
import {
  moveToDayOfMonth,
  moveToDayOfWeek,
  moveToDayOfYear,
  moveToWeekOfYear,
} from '../../apiHelpers/moveOrdinalHelpers'
import { withZonedDateTimeFields } from '../../apiHelpers/withFields'
import {
  computeCalendarDayOfYear,
  computeCalendarDaysInMonth,
  computeCalendarDaysInYear,
  computeCalendarInLeapYear,
  computeCalendarMonthsInYear,
  computeCalendarWeekOfYear,
  computeCalendarYearOfWeek,
} from '../../internal/calendarDerived'
import { CalendarImpl, getCalendarSlotId } from '../../internal/calendarImpl'
import type { IsoDateTimeInterval } from '../../internal/calendarInterval'
import { toBigInt, toStrictInteger } from '../../internal/cast'
import {
  compareIsoDateFields,
  compareIsoDateTimeFields,
  compareZonedEpochSlots,
  zonedDateTimesEqual,
} from '../../internal/compare'
import {
  zonedDateTimeToDate,
  zonedDateTimeToDateTime,
  zonedDateTimeToInstant,
  zonedDateTimeToTime,
} from '../../internal/convert'
import { refineZonedDateTimeObjectLike } from '../../internal/createFromFields'
import { negateDurationFields } from '../../internal/durationMath'
import { epochNanoToMilli } from '../../internal/epochMath'
import {
  CalendarDateFields,
  CalendarDateTimeFields,
  DateTimeFields,
  TimeFields,
} from '../../internal/fieldTypes'
import { combineDateAndTime } from '../../internal/fieldUtils'
import {
  applyZonedFormatTimeZone,
  checkResolvedCalendarCompatible,
} from '../../internal/intlFormatArgs'
import { transformZonedOptions } from '../../internal/intlFormatOptions'
import { LocalesArg, RawDateTimeFormat } from '../../internal/intlFormatUtils'
import { computeIsoDayOfWeek } from '../../internal/isoCalendarMath'
import {
  formatOffsetNano,
  formatZonedDateTimeIso,
  formatZonedDateTimeIsoAuto,
} from '../../internal/isoFormat'
import { parseZonedDateTime } from '../../internal/isoParse'
import { zonedDateTimeWithPlainTime } from '../../internal/modify'
import {
  moveDateByDays,
  moveDateTimeByNano,
  moveEpochNanoByNano,
  moveZonedEpochSlots,
} from '../../internal/move'
import { refineOverflowOptions } from '../../internal/optionsFieldRefine'
import { refineUnitRoundOptions } from '../../internal/optionsRoundingRefine'
import { refineDirectionOptions } from '../../internal/optionsTransitionRefine'
import {
  alignZonedEpoch,
  computeZonedHoursInDay,
  computeZonedStartOfDay,
  roundZonedEpochToDay,
  roundZonedEpochToInterval,
  roundZonedEpochToTime,
} from '../../internal/round'
import { getZonedTimeZoneId } from '../../internal/slotUtils'
import {
  ZonedEpochNanoFields,
  createZonedEpochNanoSlots,
} from '../../internal/slots'
import { checkEpochNanoInBounds } from '../../internal/temporalLimits'
import { type TimeZone, queryTimeZone } from '../../internal/timeZone'
import { refineTimeZoneId } from '../../internal/timeZoneId'
import {
  getInstantPreferringOffset,
  getSingleInstantFor,
  zonedEpochSlotsToIso,
} from '../../internal/timeZoneMath'
import {
  TimeUnit,
  Unit,
  nanoInHour,
  nanoInMicro,
  nanoInMilli,
  nanoInMinute,
  nanoInSec,
} from '../../internal/units'
import { NumberSign, bindArgs } from '../../internal/utils'
import { ZonedDateTimeFields } from '../commonTypes'
import { ZonedDateTimeRecordBranding } from '../recordBranding'
import type * as RecordTypes from '../recordTypes'
import {
  getZonedDateTimeSlots,
  setZonedDateTimeSlots,
} from '../temporalRecords'
import {
  createShimCalendarStringResolver,
  getCalendarRecordImpl,
  refineShimCalendarArgMaybe,
} from './calendarResolve'
import {
  ShimDurationRecord,
  createShimDurationRecord,
  getShimDurationSlots,
} from './duration'
import { ShimInstantRecord, createShimInstantRecord } from './instant'
import { ShimPlainDateRecord, createShimPlainDateRecord } from './plainDate'
import {
  ShimPlainDateTimeRecord,
  createShimPlainDateTimeRecord,
} from './plainDateTime'
import {
  ShimPlainTimeRecord,
  createShimPlainTimeRecord,
  getShimPlainTimeSlots,
} from './plainTime'

import {
  computeDayCeil,
  computeIsoWeekCeil,
  computeIsoWeekFloor,
  computeIsoWeekInterval,
  computeMonthCeil,
  computeMonthFloor,
  computeMonthInterval,
  computeYearCeil,
  computeYearFloor,
  computeYearInterval,
} from '../../internal/calendarInterval'
import { validateBag } from './temporalRecords'

type ShimZonedDateTimeFields = ZonedDateTimeFields<RecordTypes.CalendarRecord>
type ShimZonedDateTimeSlots = ZonedEpochNanoFields & { calendar: CalendarImpl }

export const getShimZonedDateTimeSlots: (
  record: unknown,
) => ShimZonedDateTimeSlots = getZonedDateTimeSlots

export type ShimZonedDateTimeRecord = InstanceType<
  typeof ShimZonedDateTimeRecord
> &
  RecordTypes.ZonedDateTimeRecord

export const ShimZonedDateTimeRecord = defineTemporalClass(
  ZonedDateTimeRecordBranding,
  class {
    declare readonly [RecordTypes.ZonedDateTimeRecordBrand]: undefined

    get calendarId() {
      return getCalendarSlotId(getShimZonedDateTimeSlots(this).calendar)
    }

    get timeZoneId() {
      return getShimZonedDateTimeSlots(this).timeZone.id
    }

    get epochMilliseconds() {
      return epochNanoToMilli(getShimZonedDateTimeSlots(this).epochNanoseconds)
    }

    get epochNanoseconds() {
      return getShimZonedDateTimeSlots(this).epochNanoseconds
    }

    toJSON() {
      return formatZonedDateTimeIsoAuto(getShimZonedDateTimeSlots(this))
    }

    valueOf(): never {
      return forbiddenValueOf()
    }
  },
  getShimZonedDateTimeIsoSlots,
  dateFieldGetters,
  timeGetters,
)

export function createShimZonedDateTimeRecord(
  slots: ShimZonedDateTimeSlots,
): ShimZonedDateTimeRecord {
  const instance = Object.create(ShimZonedDateTimeRecord.prototype)
  setZonedDateTimeSlots(instance, slots)
  attachDebugString(instance)
  return instance
}

function getShimZonedDateTimeIsoSlots(
  record: unknown,
): CalendarDateTimeFields & { calendar: CalendarImpl } {
  const slots = getShimZonedDateTimeSlots(record)
  return { ...zonedEpochSlotsToIso(slots), calendar: slots.calendar }
}

export function create(
  epochNanoseconds: bigint,
  timeZoneId: string,
  calendar?: RecordTypes.CalendarRecord,
): ShimZonedDateTimeRecord {
  const epochNano = checkEpochNanoInBounds(toBigInt(epochNanoseconds))
  const timeZone = queryTimeZone(refineTimeZoneId(timeZoneId))
  const calendarImpl = refineShimCalendarArgMaybe(calendar)
  return createShimZonedDateTimeRecord(
    createZonedEpochNanoSlots(epochNano, timeZone, calendarImpl),
  )
}

export function fromFields(
  fields: ShimZonedDateTimeFields,
  options?: TemporalSpec.ZonedDateTimeFromOptions,
): ShimZonedDateTimeRecord {
  const inputCalendar = fields.calendar
  const calendarImpl = refineShimCalendarArgMaybe(inputCalendar)
  const resSlots = refineZonedDateTimeObjectLike(
    refineTimeZoneId,
    calendarImpl,
    fields as any,
    options,
  )
  return createShimZonedDateTimeRecord(resSlots)
}

export function fromString(
  s: string,
  getCalendarRecord: (id: string) => RecordTypes.CalendarRecord,
  options?: TemporalSpec.ZonedDateTimeFromOptions,
): ShimZonedDateTimeRecord {
  return createShimZonedDateTimeRecord(
    parseZonedDateTime(
      s,
      createShimCalendarStringResolver(getCalendarRecord),
      options,
    ),
  )
}

export function withFields(
  record: ShimZonedDateTimeRecord,
  mod: Partial<DateTimeFields>,
  options?: TemporalSpec.ZonedDateTimeFromOptions,
): ShimZonedDateTimeRecord {
  const resSlots = withZonedDateTimeFields(
    getShimZonedDateTimeSlots(record),
    validateBag(mod),
    options,
  )
  return createShimZonedDateTimeRecord(resSlots)
}

export function withCalendar(
  record: ShimZonedDateTimeRecord,
  inputCalendar: RecordTypes.CalendarRecord,
): ShimZonedDateTimeRecord {
  const slots = getShimZonedDateTimeSlots(record)
  const calendarImpl = getCalendarRecordImpl(inputCalendar)
  return createShimZonedDateTimeRecord(
    createZonedEpochNanoSlots(
      slots.epochNanoseconds,
      slots.timeZone,
      calendarImpl,
    ),
  )
}

export function withTimeZone(
  record: ShimZonedDateTimeRecord,
  timeZoneId: string,
): ShimZonedDateTimeRecord {
  const slots = getShimZonedDateTimeSlots(record)
  return createShimZonedDateTimeRecord(
    createZonedEpochNanoSlots(
      slots.epochNanoseconds,
      queryTimeZone(refineTimeZoneId(timeZoneId)),
      slots.calendar,
    ),
  )
}

export function withPlainTime(
  record: ShimZonedDateTimeRecord,
  plainTimeRecord?: ShimPlainTimeRecord,
): ShimZonedDateTimeRecord {
  const slots = getShimZonedDateTimeSlots(record)
  const plainTimeSlots =
    plainTimeRecord === undefined
      ? undefined
      : getShimPlainTimeSlots(plainTimeRecord)
  const resSlots = zonedDateTimeWithPlainTime(slots, plainTimeSlots)
  return createShimZonedDateTimeRecord(resSlots)
}

export function offsetNanoseconds(record: ShimZonedDateTimeRecord): number {
  return zonedEpochSlotsToIso(getShimZonedDateTimeSlots(record))
    .offsetNanoseconds
}

export function offset(record: ShimZonedDateTimeRecord): string {
  return formatOffsetNano(offsetNanoseconds(record))
}

export function dayOfWeek(record: ShimZonedDateTimeRecord): number {
  return computeIsoDayOfWeek(
    zonedEpochSlotsToIso(getShimZonedDateTimeSlots(record)),
  )
}

export function daysInWeek(record: ShimZonedDateTimeRecord): number {
  getShimZonedDateTimeSlots(record)
  return 7
}

export function weekOfYear(
  record: ShimZonedDateTimeRecord,
): number | undefined {
  const slots = getShimZonedDateTimeIsoSlots(record)
  return computeCalendarWeekOfYear(slots.calendar, slots)
}

export function yearOfWeek(
  record: ShimZonedDateTimeRecord,
): number | undefined {
  const slots = getShimZonedDateTimeIsoSlots(record)
  return computeCalendarYearOfWeek(slots.calendar, slots)
}

export function dayOfYear(record: ShimZonedDateTimeRecord): number {
  const slots = getShimZonedDateTimeIsoSlots(record)
  return computeCalendarDayOfYear(slots.calendar, slots)
}

export function daysInMonth(record: ShimZonedDateTimeRecord): number {
  const slots = getShimZonedDateTimeIsoSlots(record)
  return computeCalendarDaysInMonth(slots.calendar, slots)
}

export function daysInYear(record: ShimZonedDateTimeRecord): number {
  const slots = getShimZonedDateTimeIsoSlots(record)
  return computeCalendarDaysInYear(slots.calendar, slots)
}

export function monthsInYear(record: ShimZonedDateTimeRecord): number {
  const slots = getShimZonedDateTimeIsoSlots(record)
  return computeCalendarMonthsInYear(slots.calendar, slots)
}

export function inLeapYear(record: ShimZonedDateTimeRecord): boolean {
  const slots = getShimZonedDateTimeIsoSlots(record)
  return computeCalendarInLeapYear(slots.calendar, slots)
}

export function hoursInDay(record: ShimZonedDateTimeRecord): number {
  return computeZonedHoursInDay(getShimZonedDateTimeSlots(record))
}

export function toString(
  record: ShimZonedDateTimeRecord,
  options?: TemporalSpec.ZonedDateTimeToStringOptions,
): string {
  return formatZonedDateTimeIso(getShimZonedDateTimeSlots(record), options)
}

export function toBasicString(record: ShimZonedDateTimeRecord): string {
  return formatZonedDateTimeIsoAuto(getShimZonedDateTimeSlots(record))
}

export function add(
  record: ShimZonedDateTimeRecord,
  durationRecord: ShimDurationRecord,
  options?: TemporalSpec.OverflowOptions,
): ShimZonedDateTimeRecord {
  const slots = getShimZonedDateTimeSlots(record)
  const durationSlots = getShimDurationSlots(durationRecord)
  const resSlots = moveZonedEpochSlots(
    slots,
    durationSlots,
    refineOverflowOptions(options),
  )
  return createShimZonedDateTimeRecord(resSlots)
}

export function subtract(
  record: ShimZonedDateTimeRecord,
  durationRecord: ShimDurationRecord,
  options?: TemporalSpec.OverflowOptions,
): ShimZonedDateTimeRecord {
  const slots = getShimZonedDateTimeSlots(record)
  const durationSlots = getShimDurationSlots(durationRecord)
  const resSlots = moveZonedEpochSlots(
    slots,
    negateDurationFields(durationSlots),
    refineOverflowOptions(options),
  )
  return createShimZonedDateTimeRecord(resSlots)
}

// this is equivalent to Temporal's `until`
export function diff(
  record: ShimZonedDateTimeRecord,
  otherRecord: ShimZonedDateTimeRecord,
  options?: TemporalSpec.RoundingOptionsWithLargestUnit<
    TemporalSpec.DateUnit | TemporalSpec.TimeUnit
  >,
): ShimDurationRecord {
  const slots = getShimZonedDateTimeSlots(record)
  const otherSlots = getShimZonedDateTimeSlots(otherRecord)
  const resSlots = diffZonedDateTimes(false, slots, otherSlots, options)
  return createShimDurationRecord(resSlots)
}

export function startOfDay(
  record: ShimZonedDateTimeRecord,
): ShimZonedDateTimeRecord {
  return createShimZonedDateTimeRecord(
    computeZonedStartOfDay(getShimZonedDateTimeSlots(record)),
  )
}

export function getTimeZoneTransition(
  record: ShimZonedDateTimeRecord,
  options:
    | TemporalSpec.TransitionOptions
    | TemporalSpec.TransitionOptions['direction'],
): ShimZonedDateTimeRecord | null {
  const slots = getShimZonedDateTimeSlots(record)
  const epochNanoseconds = slots.timeZone.getTransition(
    slots.epochNanoseconds,
    refineDirectionOptions(options),
  )
  // Epoch zero is a valid transition; only undefined means no transition.
  return epochNanoseconds !== undefined
    ? createShimZonedDateTimeRecord({ ...slots, epochNanoseconds })
    : null
}

export function equals(
  record: ShimZonedDateTimeRecord,
  otherRecord: ShimZonedDateTimeRecord,
): boolean {
  const slots = getShimZonedDateTimeSlots(record)
  const otherSlots = getShimZonedDateTimeSlots(otherRecord)
  return zonedDateTimesEqual(slots, otherSlots)
}

export function compare(
  record: ShimZonedDateTimeRecord,
  otherRecord: ShimZonedDateTimeRecord,
): NumberSign {
  const slots = getShimZonedDateTimeSlots(record)
  const otherSlots = getShimZonedDateTimeSlots(otherRecord)
  return compareZonedEpochSlots(slots, otherSlots)
}

export function toLocaleString(
  record: ShimZonedDateTimeRecord,
  locales: LocalesArg | undefined = undefined,
  options: Intl.DateTimeFormatOptions = {},
): string {
  const slots = getShimZonedDateTimeSlots(record)
  const format = new RawDateTimeFormat(
    locales,
    applyZonedFormatTimeZone(
      transformZonedOptions(options),
      getZonedTimeZoneId(slots),
    ),
  )
  checkResolvedCalendarCompatible(format, slots)
  return format.format(epochNanoToMilli(slots.epochNanoseconds))
}

export function toInstant(record: ShimZonedDateTimeRecord): ShimInstantRecord {
  const resSlots = zonedDateTimeToInstant(getShimZonedDateTimeSlots(record))
  return createShimInstantRecord(resSlots)
}

export function toPlainDateTime(
  record: ShimZonedDateTimeRecord,
): ShimPlainDateTimeRecord {
  const resSlots = zonedDateTimeToDateTime(getShimZonedDateTimeSlots(record))
  return createShimPlainDateTimeRecord(resSlots)
}

export function toPlainDate(
  record: ShimZonedDateTimeRecord,
): ShimPlainDateRecord {
  const resSlots = zonedDateTimeToDate(getShimZonedDateTimeSlots(record))
  return createShimPlainDateRecord(resSlots)
}

export function toPlainTime(
  record: ShimZonedDateTimeRecord,
): ShimPlainTimeRecord {
  const resSlots = zonedDateTimeToTime(getShimZonedDateTimeSlots(record))
  return createShimPlainTimeRecord(resSlots)
}

// Type the bare global `Temporal` value (module-scoped, NOT `declare global`,
// so it never leaks into a consumer's environment). Lets `toTemporal` build via
// `new Temporal.ZonedDateTime(...)` — smaller than `globalThis.Temporal`, read lazily.
declare const Temporal: { ZonedDateTime: TemporalSpec.ZonedDateTimeConstructor }

export function toTemporal(
  record: ShimZonedDateTimeRecord,
): TemporalSpec.ZonedDateTime {
  const slots = getShimZonedDateTimeSlots(record)
  return new Temporal.ZonedDateTime(
    slots.epochNanoseconds,
    slots.timeZone.id,
    getCalendarSlotId(slots.calendar),
  )
}

// Non-standard: With
// -----------------------------------------------------------------------------

export const withDayOfYear = zonedTransform(moveToDayOfYear)
// Equivalent to ZonedDateTime#with({ day }), which prefers the current offset. The others
// here are equivalent to add(), which resolves the new wall-clock time as 'compatible'.
export const withDayOfMonth = zonedTransform(
  moveToDayOfMonth,
  getInstantPreferringOffset,
)
export const withDayOfWeek = zonedTransform(moveToDayOfWeek)
export const withWeekOfYear = zonedTransform(moveToWeekOfYear)

// Non-standard: Move
// -----------------------------------------------------------------------------

export const addYears = zonedTransform(moveDateByYears)
export const addMonths = zonedTransform(moveDateByMonths)
export const addWeeks = zonedTransform((_calendar, isoDate, weeks: number) =>
  moveDateByDays(isoDate, toStrictInteger(weeks) * 7),
)
export const addDays = zonedTransform((_calendar, isoDate, days: number) =>
  moveDateByDays(isoDate, toStrictInteger(days)),
)
export const addHours = bindArgs(moveByTimeUnit, nanoInHour)
export const addMinutes = bindArgs(moveByTimeUnit, nanoInMinute)
export const addSeconds = bindArgs(moveByTimeUnit, nanoInSec)
export const addMilliseconds = bindArgs(moveByTimeUnit, nanoInMilli)
export const addMicroseconds = bindArgs(moveByTimeUnit, nanoInMicro)
export const addNanoseconds = bindArgs(moveByTimeUnit, 1)

export const subtractYears = reversedMove(addYears)
export const subtractMonths = reversedMove(addMonths)
export const subtractWeeks = reversedMove(addWeeks)
export const subtractDays = reversedMove(addDays)
export const subtractHours = reversedMove(addHours)
export const subtractMinutes = reversedMove(addMinutes)
export const subtractSeconds = reversedMove(addSeconds)
export const subtractMilliseconds = reversedMove(addMilliseconds)
export const subtractMicroseconds = reversedMove(addMicroseconds)
export const subtractNanoseconds = reversedMove(addNanoseconds)

// Non-standard: Round
// -----------------------------------------------------------------------------

export const roundToYear = bindArgs(
  roundToInterval,
  Unit.Year,
  computeYearInterval,
)

export const roundToMonth = bindArgs(
  roundToInterval,
  Unit.Month,
  computeMonthInterval,
)

export const roundToWeek = bindArgs(
  roundToInterval,
  Unit.Week,
  computeIsoWeekInterval,
)

function roundToTimeUnit(
  smallestUnit: TimeUnit,
  record: ShimZonedDateTimeRecord,
  options?: RoundingMathOptions | RoundingMode,
): ShimZonedDateTimeRecord {
  const slots = getShimZonedDateTimeSlots(record)
  // We already hold smallestUnit as a separate arg, so refine the options
  // directly instead of synthesizing a raw options bag for re-parsing.
  const [roundingInc, roundingMode] = refineUnitRoundOptions(
    smallestUnit,
    options,
  )
  return createShimZonedDateTimeRecord(
    createZonedEpochNanoSlots(
      roundZonedEpochToTime(slots, smallestUnit, roundingInc, roundingMode),
      slots.timeZone,
      slots.calendar,
    ),
  )
}

export function roundToDay(
  record: ShimZonedDateTimeRecord,
  options?: RoundingMathOptions | RoundingMode,
): ShimZonedDateTimeRecord {
  const slots = getShimZonedDateTimeSlots(record)
  const [, roundingMode] = refineUnitRoundOptions(Unit.Day, options)
  return createShimZonedDateTimeRecord(
    createZonedEpochNanoSlots(
      roundZonedEpochToDay(slots, roundingMode),
      slots.timeZone,
      slots.calendar,
    ),
  )
}
export const roundToHour = bindArgs(roundToTimeUnit, Unit.Hour)
export const roundToMinute = bindArgs(roundToTimeUnit, Unit.Minute)
export const roundToSecond = bindArgs(roundToTimeUnit, Unit.Second)
export const roundToMillisecond = bindArgs(roundToTimeUnit, Unit.Millisecond)
export const roundToMicrosecond = bindArgs(roundToTimeUnit, Unit.Microsecond)

// Non-standard: Start-of-Unit
// -----------------------------------------------------------------------------

export const startOfYear = aligned(computeYearFloor)
export const startOfMonth = aligned(computeMonthFloor)
export const startOfWeek = aligned(computeIsoWeekFloor)
export const startOfHour = alignedZonedTime((slots) => ({
  hour: slots.hour,
  minute: 0,
  second: 0,
  millisecond: 0,
  microsecond: 0,
  nanosecond: 0,
}))
export const startOfMinute = alignedZonedTime((slots) => ({
  hour: slots.hour,
  minute: slots.minute,
  second: 0,
  millisecond: 0,
  microsecond: 0,
  nanosecond: 0,
}))
export const startOfSecond = alignedZonedTime((slots) => ({
  hour: slots.hour,
  minute: slots.minute,
  second: slots.second,
  millisecond: 0,
  microsecond: 0,
  nanosecond: 0,
}))
export const startOfMillisecond = alignedZonedTime((slots) => ({
  hour: slots.hour,
  minute: slots.minute,
  second: slots.second,
  millisecond: slots.millisecond,
  microsecond: 0,
  nanosecond: 0,
}))
export const startOfMicrosecond = alignedZonedTime((slots) => ({
  hour: slots.hour,
  minute: slots.minute,
  second: slots.second,
  millisecond: slots.millisecond,
  microsecond: slots.microsecond,
  nanosecond: 0,
}))

// Non-standard: End-of-Unit
// -----------------------------------------------------------------------------

export const endOfYear = aligned(computeYearCeil, -1)
export const endOfMonth = aligned(computeMonthCeil, -1)
export const endOfWeek = aligned(computeIsoWeekCeil, -1)
export const endOfDay = aligned(computeDayCeil, -1)
export const endOfHour = alignedZonedTimeEnd(
  (slots) => ({
    hour: slots.hour,
    minute: 0,
    second: 0,
    millisecond: 0,
    microsecond: 0,
    nanosecond: 0,
  }),
  nanoInHour,
)
export const endOfMinute = alignedZonedTimeEnd(
  (slots) => ({
    hour: slots.hour,
    minute: slots.minute,
    second: 0,
    millisecond: 0,
    microsecond: 0,
    nanosecond: 0,
  }),
  nanoInMinute,
)
export const endOfSecond = alignedZonedTimeEnd(
  (slots) => ({
    hour: slots.hour,
    minute: slots.minute,
    second: slots.second,
    millisecond: 0,
    microsecond: 0,
    nanosecond: 0,
  }),
  nanoInSec,
)
export const endOfMillisecond = alignedZonedTimeEnd(
  (slots) => ({
    hour: slots.hour,
    minute: slots.minute,
    second: slots.second,
    millisecond: slots.millisecond,
    microsecond: 0,
    nanosecond: 0,
  }),
  nanoInMilli,
)
export const endOfMicrosecond = alignedZonedTimeEnd(
  (slots) => ({
    hour: slots.hour,
    minute: slots.minute,
    second: slots.second,
    millisecond: slots.millisecond,
    microsecond: slots.microsecond,
    nanosecond: 0,
  }),
  nanoInMicro,
)

// Non-standard: Diffing
// -----------------------------------------------------------------------------

export function diffYears(
  record0: ShimZonedDateTimeRecord,
  record1: ShimZonedDateTimeRecord,
  options?: RoundingMathOptions | RoundingMode,
): number {
  return diffZonedYears(
    getShimZonedDateTimeSlots(record0),
    getShimZonedDateTimeSlots(record1),
    options,
  )
}

export function diffMonths(
  record0: ShimZonedDateTimeRecord,
  record1: ShimZonedDateTimeRecord,
  options?: RoundingMathOptions | RoundingMode,
): number {
  return diffZonedMonths(
    getShimZonedDateTimeSlots(record0),
    getShimZonedDateTimeSlots(record1),
    options,
  )
}

export function diffWeeks(
  record0: ShimZonedDateTimeRecord,
  record1: ShimZonedDateTimeRecord,
  options?: RoundingMathOptions | RoundingMode,
): number {
  return diffZonedWeeks(
    getShimZonedDateTimeSlots(record0),
    getShimZonedDateTimeSlots(record1),
    options,
  )
}

export function diffDays(
  record0: ShimZonedDateTimeRecord,
  record1: ShimZonedDateTimeRecord,
  options?: RoundingMathOptions | RoundingMode,
): number {
  return diffZonedDays(
    getShimZonedDateTimeSlots(record0),
    getShimZonedDateTimeSlots(record1),
    options,
  )
}

const diffRecordTimeUnit = adaptRecordTimeUnitDiff<
  ShimZonedDateTimeRecord,
  ShimZonedDateTimeSlots
>(diffZonedEpochNanoTimeUnit, getShimZonedDateTimeSlots)

export const diffHours = bindArgs(diffRecordTimeUnit, Unit.Hour)
export const diffMinutes = bindArgs(diffRecordTimeUnit, Unit.Minute)
export const diffSeconds = bindArgs(diffRecordTimeUnit, Unit.Second)
export const diffMilliseconds = bindArgs(diffRecordTimeUnit, Unit.Millisecond)
export const diffMicroseconds = bindArgs(diffRecordTimeUnit, Unit.Microsecond)
export const diffNanoseconds = bindArgs(diffRecordTimeUnit, Unit.Nanosecond)

function moveByTimeUnit(
  nanoInUnit: number,
  record: ShimZonedDateTimeRecord,
  units: number,
): ShimZonedDateTimeRecord {
  const slots = getShimZonedDateTimeSlots(record)
  const delta = BigInt(toStrictInteger(units)) * BigInt(nanoInUnit)
  return createShimZonedDateTimeRecord({
    ...slots,
    epochNanoseconds: moveEpochNanoByNano(slots.epochNanoseconds, delta),
  })
}

function roundToInterval(
  unit: Unit,
  computeInterval: (
    calendar: CalendarImpl,
    slots: CalendarDateTimeFields,
  ) => IsoDateTimeInterval,
  record: ShimZonedDateTimeRecord,
  options?: RoundingMathOptions | RoundingMode,
): ShimZonedDateTimeRecord {
  const slots = getShimZonedDateTimeSlots(record)
  const [, roundingMode] = refineUnitRoundOptions(unit, options)
  const epochNanoseconds = roundZonedEpochToInterval(
    computeInterval,
    slots,
    roundingMode,
  )
  return createShimZonedDateTimeRecord({
    ...slots,
    epochNanoseconds: checkEpochNanoInBounds(epochNanoseconds),
  })
}

function aligned(
  computeAlignment: (
    calendar: CalendarImpl,
    record: CalendarDateTimeFields,
  ) => CalendarDateTimeFields,
  nanoDelta = 0,
): (record: ShimZonedDateTimeRecord) => ShimZonedDateTimeRecord {
  return (record) => {
    const slots = getShimZonedDateTimeSlots(record)
    const epochNanoseconds =
      alignZonedEpoch(computeAlignment, slots) + BigInt(nanoDelta)
    return createShimZonedDateTimeRecord({
      ...slots,
      epochNanoseconds: checkEpochNanoInBounds(epochNanoseconds),
    })
  }
}

function alignedZonedTime(
  computeAlignment: (time: TimeFields) => TimeFields,
): (record: ShimZonedDateTimeRecord) => ShimZonedDateTimeRecord {
  return (record) => {
    const slots = getShimZonedDateTimeSlots(record)
    const { timeZone } = slots
    const isoDateTime = zonedEpochSlotsToIso(slots)

    // Sub-day alignment is wall-clock alignment, not exact-time subtraction.
    // Transitions can happen inside an hour/minute/etc, so subtracting the
    // apparent wall-clock remainder would cross gaps/repeats incorrectly.
    const alignedIsoDateTime = combineDateAndTime(
      isoDateTime,
      computeAlignment(isoDateTime),
    )

    // If the aligned wall time is repeated, prefer the current offset so
    // 01:30-05:00 startOfHour stays in the second 01:00 hour. If the aligned
    // wall time is skipped, compatible disambiguation still moves forward.
    const epochNanoseconds = getInstantPreferringOffset(
      timeZone,
      alignedIsoDateTime,
      isoDateTime.offsetNanoseconds,
    )

    return createShimZonedDateTimeRecord({
      ...slots,
      epochNanoseconds: checkEpochNanoInBounds(epochNanoseconds),
    })
  }
}

// Ends before the next wall-clock unit, or at an offset change that leaves the unit
function alignedZonedTimeEnd(
  computeAlignment: (time: TimeFields) => TimeFields,
  nanoInUnit: number,
): (record: ShimZonedDateTimeRecord) => ShimZonedDateTimeRecord {
  return (record) => {
    const slots = getShimZonedDateTimeSlots(record)
    const { timeZone } = slots
    const isoDateTime = zonedEpochSlotsToIso(slots)
    const nextIsoDateTime = moveDateTimeByNano(
      combineDateAndTime(isoDateTime, computeAlignment(isoDateTime)),
      BigInt(nanoInUnit),
    )
    let epochNanoseconds = getInstantPreferringOffset(
      timeZone,
      nextIsoDateTime,
      isoDateTime.offsetNanoseconds,
    )

    if (
      timeZone.getOffsetNanosecondsFor(epochNanoseconds) !==
      isoDateTime.offsetNanoseconds
    ) {
      const transitionEpochNano = timeZone.getTransition(
        slots.epochNanoseconds,
        1,
      )!
      const transitionIsoDateTime = zonedEpochSlotsToIso({
        epochNanoseconds: transitionEpochNano,
        timeZone,
      })
      if (
        transitionIsoDateTime.offsetNanoseconds <
          isoDateTime.offsetNanoseconds ||
        compareIsoDateTimeFields(transitionIsoDateTime, nextIsoDateTime) >= 0
      ) {
        epochNanoseconds = transitionEpochNano
      }
    }

    return createShimZonedDateTimeRecord({
      ...slots,
      epochNanoseconds: checkEpochNanoInBounds(epochNanoseconds - 1n),
    })
  }
}

function zonedTransform<A extends any[]>(
  transformIsoDate: (
    calendar: CalendarImpl,
    isoDate: CalendarDateFields,
    ...args: A
  ) => CalendarDateFields,
  // Passed in, so that the transforms that don't need offset matching don't retain it.
  // Without one, the new wall-clock time resolves as 'compatible'.
  resolveInstant?: (
    timeZone: TimeZone,
    isoDateTime: CalendarDateTimeFields,
    offsetNano: number,
  ) => bigint,
): (record: ShimZonedDateTimeRecord, ...args: A) => ShimZonedDateTimeRecord {
  return (record, ...args) => {
    const slots = getShimZonedDateTimeSlots(record)
    const { calendar, timeZone } = slots
    const isoDateTime = zonedEpochSlotsToIso(slots)
    const isoDate = transformIsoDate(calendar, isoDateTime, ...args)

    // These transforms are date-only operations. Preserve the original
    // wall-clock time while allowing the transform to replace the ISO date.
    const newIsoDateTime = combineDateAndTime(isoDate, isoDateTime)

    // An unchanged date keeps the exact instant, because re-resolving the wall-clock
    // time would move the later occurrence of a repeated hour to the earlier one.
    const epochNanoseconds = !compareIsoDateFields(isoDate, isoDateTime)
      ? slots.epochNanoseconds
      : resolveInstant
        ? resolveInstant(
            timeZone,
            newIsoDateTime,
            isoDateTime.offsetNanoseconds,
          )
        : getSingleInstantFor(timeZone, newIsoDateTime)

    return createShimZonedDateTimeRecord({
      ...slots,
      epochNanoseconds: checkEpochNanoInBounds(epochNanoseconds),
    })
  }
}
