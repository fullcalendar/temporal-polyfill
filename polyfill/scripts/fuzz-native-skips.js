/*
Known bugs in native Temporal that scripts/fuzz.js should not report
-----------------------------------------------------------------------------
The fuzz compares the shim with native Temporal, so a native bug shows up as a
mismatch. Each entry here skips one confirmed native bug, on the Node versions
known to have it, for cases its `matches` function recognizes. A predicate must
never excuse a mismatch where the shim is wrong, so each one checks the shim's
result independently rather than trusting it. If a predicate throws, the fuzz
treats the case as not skipped and reports it.

`matches` receives the generator name, the case's arguments, both results (as
compared: a string, or "throws <ErrorClass>"), and the two Temporal namespaces,
`S` for the shim and `N` for native.

Known native bugs with no entry here, because the generators avoid them:

- Node 26.13.1 throws "epoch days exceed maximum range" for non-ISO calendar
  arithmetic within a few years of the date limits, where the shim and the
  spec reference implementation agree. The generators keep non-ISO dates
  between 1900 and 2100.
*/
export const nativeSkips = [
  {
    id: 'rounds-one-step-too-far',
    description:
      'Native rounds a difference one step too far when the remainder below ' +
      'smallestUnit is small: by one increment (P1M becomes P1M1W with ceil, and ' +
      'P31M plus 111 minutes becomes P31M1W with halfExpand), or by one larger ' +
      'unit when the increment is bigger than that unit (2044-02-27 until ' +
      '2057-07-24 in months by 15 becomes P14Y, not P13Y). See ' +
      'tc39/proposal-temporal#3316. Node 26.2.0 passes the test262 ' +
      'exact-multiple-of-larger-unit tests, which are in native.txt.',
    nodeVersions: ['26.13.1'],
    generators: [
      'plainDate-diff',
      'plainDateTime-diff',
      'zonedDateTime-diff',
      'plainYearMonth-diff',
      'duration-round',
    ],
    matches: isNativeOneStepPastCorrectShim,
  },
]

// One step too far
// -----------------------------------------------------------------------------

/*
True only when all of these hold:

0. smallestUnit is a calendar unit (years, months, weeks or days). Only those
   round through the calendar-unit window that native gets wrong. Time units of
   a zoned span round within a day resolved from the wall clock
   (NudgeToZonedTime), which adding candidates to the start can't reproduce.
1. The shim's result equals both implementations' result with roundingMode
   'trunc'. That's the lower rounding candidate, nearer zero, and native's bug
   doesn't affect truncation.
2. Native's result differs from it in exactly one field, by one increment of
   smallestUnit or by one of a larger unit.
3. The rounding mode keeps the lower candidate: the true end lies less than half
   (or the mode's equivalent) of the way from the lower candidate to the next
   one, with both candidates added to the original start.
*/
function isNativeOneStepPastCorrectShim({
  generator,
  args,
  shim,
  native,
  S,
  N,
}) {
  if (shim.startsWith('throws ') || native.startsWith('throws ')) {
    return false
  }
  const span = describeRoundedSpan(generator, args, N)
  if (!span || !calendarUnits.includes(span.smallestUnit)) {
    return false
  }

  // 1. The shim's result is the truncated candidate
  if (
    shim !== span.roundWith(S, 'trunc') ||
    shim !== span.roundWith(N, 'trunc')
  ) {
    return false
  }

  // Work in the direction one→two: since() negates both its result and its
  // rounding mode
  const toOneTwo = (s) =>
    span.isSince ? N.Duration.from(s).negated() : N.Duration.from(s)
  const lower = toOneTwo(shim)
  const nativeDuration = toOneTwo(native)
  const roundingMode = span.isSince
    ? negatedRoundingModes[span.roundingMode] || span.roundingMode
    : span.roundingMode

  // 2. Native is one step past it, in one field
  const increment = span.roundingIncrement
  const smallestIndex = unitsDescending.indexOf(span.smallestUnit)
  const changed = unitsDescending.filter(
    (unit) => nativeDuration[unit] !== lower[unit],
  )
  if (changed.length !== 1) {
    return false
  }
  const unitIndex = unitsDescending.indexOf(changed[0])
  const stepSize = Math.abs(nativeDuration[changed[0]] - lower[changed[0]])
  const isOneStep =
    (unitIndex === smallestIndex && stepSize === increment) ||
    (unitIndex < smallestIndex && stepSize === 1)
  if (!isOneStep) {
    return false
  }

  // 3. The rounding mode keeps the lower candidate. The upper candidate is one
  // increment further from zero, added to the same start.
  const valueSign = lower.sign || nativeDuration.sign
  const upper = lower.with({
    [span.smallestUnit]: lower[span.smallestUnit] + valueSign * increment,
  })
  const lowerEnd = span.start.add(lower)
  const fraction =
    span.measureNs(lowerEnd, span.end) /
    span.measureNs(lowerEnd, span.start.add(upper))

  return (
    fraction >= 0 &&
    fraction < 1 &&
    keepsLowerCandidate(roundingMode, fraction, valueSign)
  )
}

/*
The span a case rounds, how to round it again with another mode, and its
rounding settings with the defaults filled in. Plain values stay plain, since
their range is wider than an Instant's, and are measured with until().
Undefined if the case doesn't round a span.
*/
function describeRoundedSpan(generator, args, N) {
  const options = args.options || {}
  const measureNs = (a, b) =>
    a instanceof N.ZonedDateTime
      ? Number(b.epochNanoseconds - a.epochNanoseconds)
      : a.until(b, { largestUnit: 'hours' }).total('nanoseconds')

  if (generator === 'duration-round') {
    if (!options.relativeTo) {
      return undefined
    }
    const isZoned =
      options.relativeTo.includes('[') && !options.relativeTo.includes('[u-ca=')
    const start = isZoned
      ? N.ZonedDateTime.from(options.relativeTo)
      : N.PlainDate.from(options.relativeTo).toPlainDateTime()
    return {
      start,
      end: start.add(args.duration),
      measureNs,
      isSince: false,
      smallestUnit: options.smallestUnit || 'nanoseconds',
      roundingMode: options.roundingMode || 'halfExpand',
      roundingIncrement: options.roundingIncrement || 1,
      roundWith: (T, roundingMode) =>
        T.Duration.from(args.duration)
          .round({ ...options, roundingMode })
          .toString(),
    }
  }

  const type = diffGeneratorTypes[generator]
  if (!type) {
    return undefined
  }
  const toPoint = (s) => {
    const value = N[type].from(s)
    if (type === 'PlainYearMonth') {
      return value.toPlainDate({ day: 1 }).toPlainDateTime()
    }
    return type === 'PlainDate' ? value.toPlainDateTime() : value
  }
  return {
    start: toPoint(args.one),
    end: toPoint(args.two),
    measureNs,
    isSince: args.method === 'since',
    smallestUnit: options.smallestUnit || defaultSmallestUnits[type],
    roundingMode: options.roundingMode || 'trunc',
    roundingIncrement: options.roundingIncrement || 1,
    roundWith: (T, roundingMode) =>
      T[type]
        .from(args.one)
        [args.method](args.two, { ...options, roundingMode })
        .toString(),
  }
}

const diffGeneratorTypes = {
  'plainDate-diff': 'PlainDate',
  'plainDateTime-diff': 'PlainDateTime',
  'zonedDateTime-diff': 'ZonedDateTime',
  'plainYearMonth-diff': 'PlainYearMonth',
}

const defaultSmallestUnits = {
  PlainDate: 'days',
  PlainDateTime: 'nanoseconds',
  ZonedDateTime: 'nanoseconds',
  PlainYearMonth: 'months',
}

const unitsDescending = [
  'years',
  'months',
  'weeks',
  'days',
  'hours',
  'minutes',
  'seconds',
  'milliseconds',
  'microseconds',
  'nanoseconds',
]

const calendarUnits = ['years', 'months', 'weeks', 'days']

const negatedRoundingModes = {
  ceil: 'floor',
  floor: 'ceil',
  halfCeil: 'halfFloor',
  halfFloor: 'halfCeil',
}

/*
Whether rounding keeps the lower candidate (the one nearer zero) for a value
that lies `fraction` of the way (0 <= fraction < 1) from it to the next
candidate, for a value of sign `valueSign`. Exact ties return false, so they're
never skipped.
*/
function keepsLowerCandidate(roundingMode, fraction, valueSign) {
  if (fraction === 0.5) {
    return false
  }
  switch (roundingMode) {
    case 'trunc':
      return true
    case 'expand':
      return fraction === 0
    // ceil keeps the nearer-zero candidate only for negative values, floor only
    // for positive ones, unless the value is exactly on it
    case 'ceil':
      return valueSign < 0 || fraction === 0
    case 'floor':
      return valueSign > 0 || fraction === 0
    default:
      // The half modes all keep it inside half an increment
      return fraction < 0.5
  }
}
