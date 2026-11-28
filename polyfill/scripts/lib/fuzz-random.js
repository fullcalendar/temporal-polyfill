// Seeded randomness and input builders for scripts/fuzz.js
// -----------------------------------------------------------------------------
// Every case gets its own generator, seeded from (seed, generator name, case
// index), so any single case replays without running the ones before it.

export function createCaseRandom(seed, generatorName, caseIndex) {
  return createRandom(hashString(`${seed}:${generatorName}:${caseIndex}`))
}

// mulberry32, wrapped with the helpers the generators use
export function createRandom(seed) {
  let state = seed >>> 0

  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  const int = (min, max) => min + Math.floor(next() * (max - min + 1))
  const chance = (probability) => next() < probability
  const pick = (items) => items[Math.floor(next() * items.length)]

  return { next, int, chance, pick }
}

function hashString(s) {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  }
  return h >>> 0
}

// Inputs
// -----------------------------------------------------------------------------
// Builders return strings, numbers and plain objects only, so each case can be
// printed and handed unchanged to every implementation. Some use native
// Temporal (`N`) to pick realistic values, such as instants near a time zone
// transition. That only shapes the inputs; nothing is compared there.

export const dateUnits = ['years', 'months', 'weeks', 'days']
export const timeUnits = [
  'hours',
  'minutes',
  'seconds',
  'milliseconds',
  'microseconds',
  'nanoseconds',
]
export const allUnits = [...dateUnits, ...timeUnits]

export const roundingModes = [
  'ceil',
  'floor',
  'expand',
  'trunc',
  'halfCeil',
  'halfFloor',
  'halfExpand',
  'halfTrunc',
  'halfEven',
]

// Calendars whose data both implementations compute from the same rules.
// chinese, dangi and islamic-umalqura are left out: the shim reads them from
// the host's Intl (ICU4C) while native uses ICU4X, so their dates differ by
// design (see the README). They're covered by the oracle generator instead.
export const sharedRuleCalendars = [
  'iso8601',
  'gregory',
  'buddhist',
  'japanese',
  'roc',
  'hebrew',
  'persian',
  'indian',
  'coptic',
  'ethiopic',
  'ethioaa',
  'islamic-civil',
  'islamic-tbla',
]

// Calendars with leap months, for the oracle generator
export const leapMonthCalendars = ['chinese', 'dangi', 'hebrew']

export const timeZones = [
  'UTC',
  'America/New_York',
  'America/Sao_Paulo',
  'America/St_Johns',
  'Europe/London',
  'Europe/Dublin',
  'Africa/Casablanca',
  'Asia/Kolkata',
  'Asia/Kathmandu',
  'Australia/Lord_Howe',
  'Pacific/Apia',
  'Pacific/Chatham',
  '+05:30',
  '-08:00',
]

// The ISO date limits, -271821-04-19 and +275760-09-13, as epoch days. Instants
// span one day less on each side.
const minEpochDays = -100_000_001
const maxEpochDays = 100_000_000
const maxInstantDays = 100_000_000
const nsPerDay = 86_400_000_000_000n

// Mostly 1900 to 2100, sometimes within days of the range limits. Non-ISO
// calendars stay within 1900 to 2100: near the limits, native Node 26.13.1
// throws for their arithmetic (see fuzz-native-skips.js)
export function randomEpochDays(r, calendar = 'iso8601') {
  if (calendar === 'iso8601' && r.chance(0.05)) {
    return r.chance(0.5)
      ? minEpochDays + r.int(0, 40)
      : maxEpochDays - r.int(0, 40)
  }
  return r.int(-25567, 47482)
}

export function randomPlainDate(r, N, calendar = 'iso8601') {
  const isoDate = epochDaysToIsoString(N, randomEpochDays(r, calendar))
  return calendar === 'iso8601' ? isoDate : `${isoDate}[u-ca=${calendar}]`
}

export function randomTimeString(r) {
  const pad = (n, width = 2) => String(n).padStart(width, '0')
  let s = `${pad(r.int(0, 23))}:${pad(r.int(0, 59))}`
  if (r.chance(0.7)) {
    s += `:${pad(r.int(0, 59))}`
    if (r.chance(0.5)) {
      s += `.${pad(r.int(0, 999_999_999), 9)}`
    }
  }
  return s
}

export function randomPlainDateTime(r, N, calendar = 'iso8601') {
  const isoDate = epochDaysToIsoString(N, randomEpochDays(r, calendar))
  const s = `${isoDate}T${randomTimeString(r)}`
  return calendar === 'iso8601' ? s : `${s}[u-ca=${calendar}]`
}

// An exact instant in a zone: near a real transition 45% of the time (when the
// zone has any), near the epoch 15%, near the range limits 5%, otherwise
// roughly 1900 to 2100
export function randomZonedDateTime(r, N, timeZone = r.pick(timeZones)) {
  return epochNsToZonedString(N, randomEpochNs(r, N, timeZone), timeZone)
}

export function randomEpochNs(r, N, timeZone) {
  // Sub-second digits, sometimes on a millisecond or microsecond boundary or
  // halfway to one, so rounding sees remainders and ties
  return clampEpochNs(
    randomWholeSecondEpochNs(r, N, timeZone) + randomSubsecondNs(r),
  )
}

function randomSubsecondNs(r) {
  const roll = r.next()
  if (roll < 0.2) {
    return 0n
  }
  if (roll < 0.35) {
    return BigInt(r.int(0, 999) * 1_000_000 + r.pick([0, 500_000]))
  }
  if (roll < 0.5) {
    return BigInt(r.int(0, 999_999) * 1_000 + r.pick([0, 500]))
  }
  return BigInt(r.int(0, 999_999_999))
}

const maxEpochNs = BigInt(maxInstantDays) * nsPerDay

function clampEpochNs(epochNs) {
  return epochNs > maxEpochNs
    ? maxEpochNs
    : epochNs < -maxEpochNs
      ? -maxEpochNs
      : epochNs
}

function randomWholeSecondEpochNs(r, N, timeZone) {
  const roll = r.next()
  if (roll < 0.45) {
    const transition = findTransitionNear(r, N, timeZone)
    if (transition !== undefined) {
      return (
        transition +
        BigInt(r.int(-48, 48)) * 3_600_000_000_000n +
        BigInt(r.int(-3_600, 3_600)) * 1_000_000_000n
      )
    }
  }
  if (roll < 0.6) {
    return BigInt(r.int(-1_000_000, 1_000_000)) * 1_000_000_000n
  }
  if (roll < 0.65) {
    const inset = BigInt(r.int(0, 10 * 86_400)) * 1_000_000_000n
    return r.chance(0.5) ? -maxEpochNs + inset : maxEpochNs - inset
  }
  return (
    BigInt(r.int(-25567, 47482)) * nsPerDay +
    BigInt(r.int(0, 86_399)) * 1_000_000_000n
  )
}

function findTransitionNear(r, N, timeZone) {
  const from = BigInt(r.int(-25567, 47482)) * nsPerDay
  const zoned =
    N.Instant.fromEpochNanoseconds(from).toZonedDateTimeISO(timeZone)
  const transition = zoned.getTimeZoneTransition(
    r.chance(0.5) ? 'next' : 'previous',
  )
  return transition ? transition.epochNanoseconds : undefined
}

// A duration whose fields all share a sign. Mostly small, with an occasional
// field large enough to reach the range limits, unless `allowLarge` is false.
// Pass false for non-ISO origins, which must stay away from the date limits
// (see randomEpochDays).
export function randomDuration(r, units = allUnits, allowLarge = true) {
  const sign = r.chance(0.5) ? 1 : -1
  const fields = {}
  // Always at least one field, since Duration.from({}) throws
  const required = r.pick(units)
  for (const unit of units) {
    if (unit === required || r.chance(0.4)) {
      const isDateUnit = dateUnits.includes(unit)
      const size =
        allowLarge && r.chance(0.05)
          ? r.int(0, isDateUnit ? 300_000 : 2 ** 40)
          : r.int(unit === required ? 1 : 0, isDateUnit ? 40 : 200)
      if (size) {
        fields[unit] = sign * size
      }
    }
  }
  return fields
}

// Rounding options with a smallest and largest unit from `units`, now and then
// left out or inverted so invalid combinations are compared too
export function randomRoundingOptions(r, units) {
  const options = {}
  const largest = r.int(0, units.length - 1)
  const smallest = r.int(largest, units.length - 1)
  if (r.chance(0.8)) {
    options.largestUnit = r.chance(0.1) ? 'auto' : units[largest]
  }
  if (r.chance(0.6)) {
    options.smallestUnit = r.chance(0.03)
      ? units[Math.max(0, largest - 1)]
      : units[smallest]
  }
  if (r.chance(0.6)) {
    options.roundingMode = r.pick(roundingModes)
  }
  if (r.chance(0.3)) {
    options.roundingIncrement = r.pick([1, 2, 3, 5, 10, 15, 30, 100])
  }
  return options
}

function epochDaysToIsoString(N, epochDays) {
  return N.PlainDate.from('1970-01-01').add({ days: epochDays }).toString()
}

function epochNsToZonedString(N, epochNs, timeZone) {
  try {
    return N.Instant.fromEpochNanoseconds(epochNs)
      .toZonedDateTimeISO(timeZone)
      .toString()
  } catch {
    // Past the instant limits, which the inset can reach in offset zones
    return N.Instant.fromEpochNanoseconds(0n)
      .toZonedDateTimeISO(timeZone)
      .toString()
  }
}
