import { describe, expect, it } from 'vitest'
import * as CalendarFns from './calendar'
import * as DurationFns from './duration'
import * as InstantFns from './instant'
import * as PlainDateFns from './plainDate'
import * as PlainTimeFns from './plainTime'
import { withCountedOption } from './testUtils'
import * as ZonedDateTimeFns from './zonedDateTime'

/*
Where the native branch copies an options or fields object before handing it to
native Temporal (see refineProps in native/optionsRefine.ts), both branches must still accept
the same objects. Properties inherited through a prototype count like own ones,
and the property being refined is read only once. These run on whichever branch
the host selects.
*/

const inherit = <O extends object>(props: O): O => Object.create(props)
const relativeTo = PlainDateFns.create(2024, 1, 1)
const month = DurationFns.fromFields({ months: 1 })

describe('inherited options', () => {
  it('reach Duration.round, total and compare', () => {
    expect(
      DurationFns.toString(
        DurationFns.round(
          month,
          inherit({ largestUnit: 'days' as const, relativeTo }),
        ),
      ),
    ).toBe('P31D')
    expect(
      DurationFns.total(month, inherit({ unit: 'days' as const, relativeTo })),
    ).toBe(31)
    expect(
      DurationFns.compare(
        month,
        DurationFns.fromFields({ days: 30 }),
        inherit({ relativeTo }),
      ),
    ).toBe(1)
  })

  it('reach PlainDate.toZonedDateTime', () => {
    const zdt = PlainDateFns.toZonedDateTime(
      relativeTo,
      inherit({ timeZone: 'UTC', plainTime: PlainTimeFns.create(12) }),
    )
    expect(ZonedDateTimeFns.toString(zdt)).toBe(
      '2024-01-01T12:00:00+00:00[UTC]',
    )
  })

  it('reach the roundTo* functions', () => {
    const instant = InstantFns.fromEpochMilliseconds(90_000)
    expect(
      InstantFns.toString(
        InstantFns.roundToMinute(
          instant,
          inherit({ roundingMode: 'floor' as const }),
        ),
      ),
    ).toBe('1970-01-01T00:01:00Z')
    expect(
      PlainDateFns.toString(
        PlainDateFns.roundToMonth(
          PlainDateFns.create(2024, 1, 20),
          inherit({ roundingMode: 'floor' as const }),
        ),
      ),
    ).toBe('2024-01-01')
  })
})

describe('inherited fields', () => {
  it('reach PlainDate.fromFields', () => {
    expect(
      PlainDateFns.toString(
        PlainDateFns.fromFields(
          inherit({
            calendar: CalendarFns.getBasic('iso8601'),
            year: 2024,
            month: 1,
            day: 2,
          }),
        ),
      ),
    ).toBe('2024-01-02')
  })

  it('reach ZonedDateTime.fromFields', () => {
    const zdt = ZonedDateTimeFns.fromFields(
      inherit({ timeZone: 'UTC', year: 2024, month: 1, day: 2 }),
    )
    expect(ZonedDateTimeFns.toString(zdt)).toBe(
      '2024-01-02T00:00:00+00:00[UTC]',
    )
  })
})

describe('refined props are read once', () => {
  it('in PlainDate.fromFields', () => {
    const [fields, getReadCount] = withCountedOption(
      { year: 2024, month: 1, day: 2 },
      'calendar',
      CalendarFns.getBasic('iso8601'),
    )
    PlainDateFns.fromFields(fields as any)
    expect(getReadCount()).toBe(1)
  })

  // An enumerable refined prop is in the copy even when undefined, so it
  // isn't read again from the original
  it('when an enumerable refined prop is undefined', () => {
    const [fields, getReadCount] = withCountedOption(
      { year: 2024, month: 1, day: 2 },
      'calendar',
      undefined,
    )
    PlainDateFns.fromFields(fields as any)
    expect(getReadCount()).toBe(1)
  })

  it('in ZonedDateTime.fromFields', () => {
    const [fields, getReadCount] = withCountedOption(
      { year: 2024, month: 1, day: 2 },
      'timeZone',
      'UTC',
    )
    ZonedDateTimeFns.fromFields(fields as any)
    expect(getReadCount()).toBe(1)
  })

  it('in the calendar roundTo* functions', () => {
    const [options, getReadCount] = withCountedOption(
      {},
      'roundingIncrement',
      1,
    )
    PlainDateFns.roundToMonth(PlainDateFns.create(2024, 1, 20), options)
    expect(getReadCount()).toBe(1)
  })
})

// The copy only keeps enumerable props, so a refined prop that isn't
// enumerable has to be read from the original object
describe('non-enumerable refined props', () => {
  const hidden = <O extends object>(props: O): O => {
    const proto = {}
    for (const [key, value] of Object.entries(props)) {
      Object.defineProperty(proto, key, { value, enumerable: false })
    }
    return Object.create(proto)
  }

  it('reach Duration.total as relativeTo', () => {
    const options = Object.assign(hidden({ relativeTo }), {
      unit: 'days' as const,
    })
    expect(DurationFns.total(month, options)).toBe(31)
  })

  it('reach ZonedDateTime.fromFields as timeZone', () => {
    const fields = Object.assign(hidden({ timeZone: 'UTC' }), {
      year: 2024,
      month: 1,
      day: 2,
    })
    expect(
      ZonedDateTimeFns.toString(ZonedDateTimeFns.fromFields(fields as any)),
    ).toBe('2024-01-02T00:00:00+00:00[UTC]')
  })

  it('are read once', () => {
    let readCount = 0
    const options = Object.defineProperty(
      { unit: 'days' as const },
      'relativeTo',
      {
        enumerable: false,
        get() {
          readCount++
          return relativeTo
        },
      },
    )
    DurationFns.total(month, options)
    expect(readCount).toBe(1)
  })
})
