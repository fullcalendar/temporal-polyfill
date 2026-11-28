import { describe, expect, it } from 'vitest'
import { Temporal } from './implementation'

/*
Witnesses for the rows of CONTRACTS.md: one describe block per row, titled with
the helper it guards. Each case tells one caller's requirement apart from a
neighbour's, so a change that merges or reroutes helpers and breaks a caller
fails here. Expected values follow the spec and match native Temporal in
Node 26.13.1.
*/

const { compare } = Temporal.Duration
const minDate = '-271821-04-19'
const maxInstant =
  Temporal.Instant.fromEpochNanoseconds(8_640_000_000_000_000_000_000n)
const newYork = 'America/New_York'

describe('countDateDurationDays', () => {
  it('lets Duration.compare skip range checks on days and time', () => {
    expect(
      compare({ hours: 3e9 }, { years: 1 }, { relativeTo: '2000-01-01' }),
    ).toBe(1)
    expect(
      compare(
        { days: 120_000_000 },
        { years: 1 },
        { relativeTo: '2000-01-01' },
      ),
    ).toBe(1)
  })

  it('leaves the max time duration check to the caller', () => {
    expect(() =>
      compare(
        { years: 1, seconds: Number.MAX_SAFE_INTEGER },
        { years: 1 },
        { relativeTo: '2000-01-01' },
      ),
    ).toThrow(RangeError)
  })

  it('still range-checks the date after years, months and weeks', () => {
    expect(() =>
      compare({ weeks: 1 }, { months: 1 }, { relativeTo: '+275760-09-13' }),
    ).toThrow(RangeError)
  })
})

describe('isUniformUnit', () => {
  it('treats days as 24 hours with a plain relativeTo', () => {
    expect(compare('P1D', 'PT24H', { relativeTo: '2024-03-10' })).toBe(0)
  })

  it('treats days as calendar days with a zoned relativeTo', () => {
    // A 23-hour day in New York
    expect(
      compare('P1D', 'PT24H', { relativeTo: `2024-03-10[${newYork}]` }),
    ).toBe(-1)
  })

  it('applies the same way to Duration#round and Duration#total', () => {
    const roundToDays = (relativeTo: string) =>
      Temporal.Duration.from('PT11H45M')
        .round({ smallestUnit: 'days', relativeTo })
        .toString()
    const totalInDays = (relativeTo: string) =>
      Temporal.Duration.from('PT12H').total({ unit: 'days', relativeTo })

    expect(roundToDays('2024-03-10')).toBe('PT0S')
    expect(roundToDays(`2024-03-10[${newYork}]`)).toBe('P1D')
    expect(totalInDays('2024-03-10')).toBe(0.5)
    expect(totalInDays(`2024-03-10[${newYork}]`)).toBe(12 / 23)
  })
})

describe('spanPlainRelativeDuration', () => {
  // The zero shortcut is in its callers, roundDuration and totalDuration
  it('is skipped for a zero duration, so the origin is not range-checked', () => {
    const zero = Temporal.Duration.from('PT0S')
    expect(zero.total({ unit: 'seconds', relativeTo: minDate })).toBe(0)
    expect(
      zero.round({ smallestUnit: 'seconds', relativeTo: minDate }).toString(),
    ).toBe('PT0S')
  })

  it('range-checks the origin at midnight otherwise', () => {
    const second = Temporal.Duration.from('PT1S')
    expect(() =>
      second.total({ unit: 'seconds', relativeTo: minDate }),
    ).toThrow(RangeError)
    expect(() =>
      second.round({ smallestUnit: 'seconds', relativeTo: minDate }),
    ).toThrow(RangeError)
  })
})

describe('spanZonedRelativeDuration and the zero-duration paths', () => {
  const zonedMax = maxInstant.toZonedDateTimeISO('UTC')
  const zero = Temporal.Duration.from('PT0S')

  it('ZonedDateTime#until returns zero for equal instants', () => {
    expect(zonedMax.until(zonedMax, { largestUnit: 'days' }).toString()).toBe(
      'PT0S',
    )
  })

  it('Duration#total in days still probes the next day', () => {
    expect(() => zero.total({ unit: 'days', relativeTo: zonedMax })).toThrow(
      RangeError,
    )
  })

  it('Duration#round with only largestUnit returns zero', () => {
    expect(
      zero.round({ largestUnit: 'days', relativeTo: zonedMax }).toString(),
    ).toBe('PT0S')
  })
})

describe('moveRelativeMarkerToEpochNano', () => {
  // The span starts in the repeated hour. Rebuilding the zero-length window
  // edge from the wall clock would measure from the earlier 01:30, making the
  // fraction 12.75 / 25 of a day, which rounds up.
  it('reuses the origin for a zero-length window edge', () => {
    expect(
      Temporal.ZonedDateTime.from(`2024-11-03T01:30-05:00[${newYork}]`)
        .until(`2024-11-03T13:15-05:00[${newYork}]`, {
          largestUnit: 'days',
          smallestUnit: 'days',
          roundingMode: 'halfExpand',
        })
        .toString(),
    ).toBe('PT0S')
  })

  it('resolves a time nudge from the wall clock in a repeated hour', () => {
    expect(
      Temporal.ZonedDateTime.from(`2024-11-03T01:30-05:00[${newYork}]`)
        .until(`2024-11-04T00:36[${newYork}]`, {
          largestUnit: 'day',
          smallestUnit: 'minute',
        })
        .toString(),
    ).toBe('PT24H6M')
  })
})

describe('diffZonedCalendarUnitsRounded', () => {
  const tokyoMorning = Temporal.ZonedDateTime.from(
    '2024-01-01T09:00[Asia/Tokyo]',
  )
  const utcMidnight = '2024-01-01T00:00[UTC]'

  it('checks time zones before the equal-instants shortcut for date units', () => {
    // The same instant in two zones
    expect(() =>
      tokyoMorning.until(utcMidnight, { largestUnit: 'days' }),
    ).toThrow(RangeError)
  })

  it('allows different time zones for time units', () => {
    expect(
      tokyoMorning.until(utcMidnight, { largestUnit: 'hours' }).toString(),
    ).toBe('PT0S')
  })
})

describe('roundBigNanoToInc vs roundBigNanoToDayOriginInc', () => {
  it('rounds a Duration half away from zero', () => {
    expect(
      Temporal.Duration.from('-PT0.5S')
        .round({ smallestUnit: 'second', roundingMode: 'halfExpand' })
        .toString(),
    ).toBe('-PT1S')
  })

  it('rounds an Instant on the epoch timeline, counting from the epoch', () => {
    expect(
      Temporal.Instant.fromEpochMilliseconds(-500)
        .round({ smallestUnit: 'second', roundingMode: 'halfExpand' })
        .toString(),
    ).toBe('1970-01-01T00:00:00Z')
  })
})

describe('roundTimeToInc', () => {
  it('measures halfEven parity within the next larger unit', () => {
    expect(
      Temporal.PlainTime.from('05:58')
        .round({
          smallestUnit: 'minute',
          roundingIncrement: 4,
          roundingMode: 'halfEven',
        })
        .toString(),
    ).toBe('05:56:00')
  })
})
