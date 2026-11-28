import { calendarUntilByOracle } from './fuzz-oracle.js'
import {
  allUnits,
  dateUnits,
  leapMonthCalendars,
  randomDuration,
  randomPlainDate,
  randomPlainDateTime,
  randomRoundingOptions,
  randomTimeString,
  randomZonedDateTime,
  roundingModes,
  sharedRuleCalendars,
  timeUnits,
  timeZones,
} from './fuzz-random.js'

/*
Generators for scripts/fuzz.js
-----------------------------------------------------------------------------
Each generator has:

- `make(r, N)`: builds one case's arguments from the random source `r`, as
  plain data. `N` is native Temporal, available for picking realistic inputs.
- `run(T, args)`: performs the operation with the Temporal namespace `T` (native
  or the shim) and returns a string or a number to compare.
- `reference` (optional): 'oracle' to compare the shim against `oracle(T, args)`
  run on the shim itself, instead of against native.

Keep each `run` to one operation, so an early exception can't hide a later one.
*/

const pickCalendar = (r) =>
  r.chance(0.6) ? 'iso8601' : r.pick(sharedRuleCalendars)

const untilOrSince = (r) => (r.chance(0.5) ? 'until' : 'since')
const addOrSubtract = (r) => (r.chance(0.5) ? 'add' : 'subtract')
const maybe = (r, probability, value) =>
  r.chance(probability) ? value : undefined

export const generators = [
  // PlainDate
  {
    name: 'plainDate-diff',
    make(r, N) {
      const calendar = pickCalendar(r)
      return {
        method: untilOrSince(r),
        one: randomPlainDate(r, N, calendar),
        two: randomPlainDate(r, N, calendar),
        options: randomRoundingOptions(r, dateUnits),
      }
    },
    run: (T, a) =>
      T.PlainDate.from(a.one)[a.method](a.two, a.options).toString(),
  },
  {
    name: 'plainDate-add',
    make(r, N) {
      const calendar = pickCalendar(r)
      return {
        method: addOrSubtract(r),
        date: randomPlainDate(r, N, calendar),
        duration: randomDuration(r, dateUnits, calendar === 'iso8601'),
        options: { overflow: r.pick(['constrain', 'reject']) },
      }
    },
    run: (T, a) =>
      T.PlainDate.from(a.date)[a.method](a.duration, a.options).toString(),
  },
  // PlainDateTime
  {
    name: 'plainDateTime-diff',
    make(r, N) {
      const calendar = pickCalendar(r)
      return {
        method: untilOrSince(r),
        one: randomPlainDateTime(r, N, calendar),
        two: randomPlainDateTime(r, N, calendar),
        options: randomRoundingOptions(r, allUnits),
      }
    },
    run: (T, a) =>
      T.PlainDateTime.from(a.one)[a.method](a.two, a.options).toString(),
  },
  {
    name: 'plainDateTime-add',
    make(r, N) {
      const calendar = pickCalendar(r)
      return {
        method: addOrSubtract(r),
        dateTime: randomPlainDateTime(r, N, calendar),
        duration: randomDuration(r, allUnits, calendar === 'iso8601'),
        options: { overflow: r.pick(['constrain', 'reject']) },
      }
    },
    run: (T, a) =>
      T.PlainDateTime.from(a.dateTime)
        [a.method](a.duration, a.options)
        .toString(),
  },
  {
    name: 'plainDateTime-round',
    make(r, N) {
      return {
        dateTime: randomPlainDateTime(r, N),
        options: {
          smallestUnit: r.pick(['days', ...timeUnits]),
          roundingMode: maybe(r, 0.7, r.pick(roundingModes)),
          roundingIncrement: maybe(r, 0.4, r.pick([1, 2, 3, 5, 10, 15, 30])),
        },
      }
    },
    run: (T, a) => T.PlainDateTime.from(a.dateTime).round(a.options).toString(),
  },
  // ZonedDateTime
  {
    name: 'zonedDateTime-from',
    make(r, N) {
      // A wall-clock time near a transition, with a possibly stale offset
      const zoned = randomZonedDateTime(r, N)
      const bracket = zoned.indexOf('[')
      const local = zoned.slice(0, bracket).replace(/[+-]\d\d:\d\d$/, '')
      const offset = r.pick([
        '',
        zoned.slice(bracket - 6, bracket),
        '+00:00',
        '-05:00',
      ])
      return {
        string: local + offset + zoned.slice(bracket),
        options: {
          offset: maybe(r, 0.7, r.pick(['use', 'ignore', 'prefer', 'reject'])),
          disambiguation: maybe(
            r,
            0.7,
            r.pick(['compatible', 'earlier', 'later', 'reject']),
          ),
        },
      }
    },
    run: (T, a) => T.ZonedDateTime.from(a.string, a.options).toString(),
  },
  {
    name: 'zonedDateTime-diff',
    make(r, N) {
      const timeZone = r.pick(timeZones)
      return {
        method: untilOrSince(r),
        one: randomZonedDateTime(r, N, timeZone),
        two: randomZonedDateTime(r, N, timeZone),
        options: randomRoundingOptions(r, allUnits),
      }
    },
    run: (T, a) =>
      T.ZonedDateTime.from(a.one)[a.method](a.two, a.options).toString(),
  },
  {
    name: 'zonedDateTime-add',
    make(r, N) {
      return {
        method: addOrSubtract(r),
        zoned: randomZonedDateTime(r, N),
        duration: randomDuration(r),
        options: { overflow: r.pick(['constrain', 'reject']) },
      }
    },
    run: (T, a) =>
      T.ZonedDateTime.from(a.zoned)[a.method](a.duration, a.options).toString(),
  },
  {
    name: 'zonedDateTime-round',
    make(r, N) {
      return {
        zoned: randomZonedDateTime(r, N),
        options: {
          smallestUnit: r.pick(['days', ...timeUnits]),
          roundingMode: maybe(r, 0.7, r.pick(roundingModes)),
          roundingIncrement: maybe(r, 0.4, r.pick([1, 2, 3, 5, 10, 15, 30])),
        },
      }
    },
    run: (T, a) => T.ZonedDateTime.from(a.zoned).round(a.options).toString(),
  },
  {
    name: 'zonedDateTime-with',
    make(r, N) {
      return {
        zoned: randomZonedDateTime(r, N),
        fields: r.pick([
          { hour: r.int(0, 23) },
          { minute: r.int(0, 59) },
          { day: r.int(1, 31) },
          { hour: r.int(0, 23), minute: r.int(0, 59) },
        ]),
        options: {
          offset: maybe(r, 0.7, r.pick(['use', 'ignore', 'prefer', 'reject'])),
          disambiguation: maybe(
            r,
            0.7,
            r.pick(['compatible', 'earlier', 'later', 'reject']),
          ),
        },
      }
    },
    run: (T, a) =>
      T.ZonedDateTime.from(a.zoned).with(a.fields, a.options).toString(),
  },
  {
    name: 'zonedDateTime-getters',
    make(r, N) {
      return {
        zoned: randomZonedDateTime(r, N),
        getter: r.pick([
          'hoursInDay',
          'startOfDay',
          'nextTransition',
          'previousTransition',
          'offset',
        ]),
      }
    },
    run(T, a) {
      const zoned = T.ZonedDateTime.from(a.zoned)
      switch (a.getter) {
        case 'startOfDay':
          return zoned.startOfDay().toString()
        case 'nextTransition':
          return String(zoned.getTimeZoneTransition('next'))
        case 'previousTransition':
          return String(zoned.getTimeZoneTransition('previous'))
        default:
          return String(zoned[a.getter])
      }
    },
  },
  // Instant
  {
    name: 'instant-diff',
    make(r, N) {
      return {
        method: untilOrSince(r),
        one: toInstantString(randomZonedDateTime(r, N)),
        two: toInstantString(randomZonedDateTime(r, N)),
        options: randomRoundingOptions(r, timeUnits),
      }
    },
    run: (T, a) => T.Instant.from(a.one)[a.method](a.two, a.options).toString(),
  },
  {
    name: 'instant-round',
    make(r, N) {
      return {
        instant: toInstantString(randomZonedDateTime(r, N)),
        options: {
          smallestUnit: r.pick(timeUnits),
          roundingMode: maybe(r, 0.7, r.pick(roundingModes)),
          roundingIncrement: maybe(r, 0.4, r.pick([1, 2, 3, 5, 10, 15, 30])),
        },
      }
    },
    run: (T, a) => T.Instant.from(a.instant).round(a.options).toString(),
  },
  {
    name: 'instant-toString',
    make(r, N) {
      return {
        instant: toInstantString(randomZonedDateTime(r, N)),
        options: {
          timeZone: maybe(r, 0.6, r.pick(timeZones)),
          fractionalSecondDigits: maybe(r, 0.4, r.pick(['auto', 0, 3, 9])),
          smallestUnit: maybe(
            r,
            0.2,
            r.pick(['minute', 'second', 'millisecond']),
          ),
          roundingMode: maybe(r, 0.4, r.pick(roundingModes)),
        },
      }
    },
    run: (T, a) => T.Instant.from(a.instant).toString(a.options),
  },
  // Duration
  {
    name: 'duration-round',
    make(r, N) {
      const relativeTo = randomRelativeTo(r, N)
      return {
        duration: randomDuration(r, allUnits, isIsoRelativeTo(relativeTo)),
        options: { ...randomRoundingOptions(r, allUnits), relativeTo },
      }
    },
    run: (T, a) => T.Duration.from(a.duration).round(a.options).toString(),
  },
  {
    name: 'duration-total',
    make(r, N) {
      const relativeTo = randomRelativeTo(r, N)
      return {
        duration: randomDuration(r, allUnits, isIsoRelativeTo(relativeTo)),
        options: { unit: r.pick(allUnits), relativeTo },
      }
    },
    run: (T, a) => T.Duration.from(a.duration).total(a.options),
  },
  {
    name: 'duration-compare',
    make(r, N) {
      const relativeTo = randomRelativeTo(r, N)
      const allowLarge = isIsoRelativeTo(relativeTo)
      return {
        one: randomDuration(r, allUnits, allowLarge),
        two: randomDuration(r, allUnits, allowLarge),
        options: { relativeTo },
      }
    },
    run: (T, a) => String(T.Duration.compare(a.one, a.two, a.options)),
  },
  // PlainYearMonth, PlainTime
  {
    name: 'plainYearMonth-diff',
    make(r, N) {
      return {
        method: untilOrSince(r),
        one: randomPlainDate(r, N).slice(0, -3),
        two: randomPlainDate(r, N).slice(0, -3),
        options: randomRoundingOptions(r, ['years', 'months']),
      }
    },
    run: (T, a) =>
      T.PlainYearMonth.from(a.one)[a.method](a.two, a.options).toString(),
  },
  {
    name: 'plainYearMonth-add',
    make(r, N) {
      return {
        method: addOrSubtract(r),
        yearMonth: randomPlainDate(r, N).slice(0, -3),
        // Mostly years and months. Smaller units must throw (#129)
        duration: randomDuration(
          r,
          r.chance(0.8) ? ['years', 'months'] : allUnits,
        ),
        options: { overflow: r.pick(['constrain', 'reject']) },
      }
    },
    run: (T, a) =>
      T.PlainYearMonth.from(a.yearMonth)
        [a.method](a.duration, a.options)
        .toString(),
  },
  {
    name: 'plainTime-diff',
    make(r) {
      return {
        method: untilOrSince(r),
        one: randomTimeString(r),
        two: randomTimeString(r),
        options: randomRoundingOptions(r, timeUnits),
      }
    },
    run: (T, a) =>
      T.PlainTime.from(a.one)[a.method](a.two, a.options).toString(),
  },
  {
    name: 'plainTime-round',
    make(r) {
      return {
        time: randomTimeString(r),
        options: {
          smallestUnit: r.pick(timeUnits),
          roundingMode: maybe(r, 0.7, r.pick(roundingModes)),
          roundingIncrement: maybe(r, 0.4, r.pick([1, 2, 3, 5, 10, 15, 30])),
        },
      }
    },
    run: (T, a) => T.PlainTime.from(a.time).round(a.options).toString(),
  },
  // Calendar-unit differences in leap-month calendars, checked against a
  // literal transcription of the spec's loops on the shim's own calendar data
  {
    name: 'calendarDiff-oracle',
    reference: 'oracle',
    make(r) {
      // Within the years both implementations' calendar data cover
      const pad = (n) => String(n).padStart(2, '0')
      return {
        calendar: r.pick(leapMonthCalendars),
        one: `${r.int(1900, 2100)}-${pad(r.int(1, 12))}-${pad(r.int(1, 28))}`,
        spanDays: r.int(-1500, 1500),
        largestUnit: r.pick(['years', 'months']),
      }
    },
    run(T, a) {
      const [one, two] = oracleEndpoints(T, a)
      return one.until(two, { largestUnit: a.largestUnit }).toString()
    },
    oracle(T, a) {
      const [one, two] = oracleEndpoints(T, a)
      return calendarUntilByOracle(T, a.calendar, one, two, a.largestUnit)
    },
  },
]

// A relativeTo for Duration methods: none, a PlainDate or a ZonedDateTime
function randomRelativeTo(r, N) {
  const roll = r.next()
  if (roll < 0.2) {
    return undefined
  }
  if (roll < 0.6) {
    return randomPlainDate(r, N, pickCalendar(r))
  }
  return randomZonedDateTime(r, N)
}

// Whether a relativeTo string is missing or uses the ISO calendar
function isIsoRelativeTo(relativeTo) {
  return !relativeTo?.includes('[u-ca=')
}

// Strips the zone annotation, leaving a string any Instant parser accepts
function toInstantString(zonedString) {
  return zonedString.slice(0, zonedString.indexOf('['))
}

function oracleEndpoints(T, a) {
  const one = T.PlainDate.from(a.one).withCalendar(a.calendar)
  return [one, one.add({ days: a.spanDays })]
}
