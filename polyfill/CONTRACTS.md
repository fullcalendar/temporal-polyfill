# Helper contracts

Shared internal helpers often serve several callers that implement different
spec operations, and each caller can need something different from the same
helper: an early return, a range check, a particular origin. This file records
those needs, so a change that merges helpers or reroutes a caller doesn't
quietly break one of them.

Each row is one helper and the callers whose needs differ. Every row has a
**witness**: an input that tells one caller's need apart from another's,
written as a test. A row without a witness doesn't belong here. The witnesses
for the internal helpers are in
[src/classApi/basic/contracts.test.ts](src/classApi/basic/contracts.test.ts),
one `describe` block per row, titled with the helper's name.

## Contents

- [When to use this file](#when-to-use-this-file)
- [Relative arithmetic](#relative-arithmetic)
- [Rounding](#rounding)
- [Function API, native branch](#function-api-native-branch)
- [Adding a row](#adding-a-row)

## When to use this file

Before any of these changes:

- merging two helpers, or having one call the other;
- moving an early return, a shortcut or a range check into a shared helper, or
  out of one;
- pointing a new caller at an existing helper.

Do this:

1. Find the rows for every helper and caller involved.
2. Check that each caller still gets what its row says, including when it
   returns early, which values it range-checks, and which origin it uses.
3. Run the witnesses:
   `pnpm exec vitest run src/classApi/basic/contracts.test.ts` and any other
   test a row names.
4. If the change gives a caller a new need, add a row and its witness.

Then measure size as described in [SIZE.md](SIZE.md).

## Relative arithmetic

`relativeMath.ts`, `round.ts`, `total.ts`, `durationMath.ts`, `compare.ts` and
`diff.ts`: the paths behind `Duration#round`, `Duration#total` and
`Duration.compare` with a `relativeTo`, and the zoned and plain differences.

| Helper | Callers | What each caller needs | Spec | Witness |
| --- | --- | --- | --- | --- |
| `countDateDurationDays` (`relativeMath.ts`) | `Duration.compare` with a plain `relativeTo` | Only the date after adding years, months and weeks is range-checked. Days and time are counted as exact amounts, never added to the date. The caller then checks the day-and-time total against the max time duration (`validateDurationDayTime`). | DateDurationDays, Add24HourDaysToTimeDuration | `compare({ hours: 3e9 }, { years: 1 })` and `compare({ days: 120_000_000 }, { years: 1 })` are 1 with `relativeTo: '2000-01-01'`. `compare({ years: 1, seconds: Number.MAX_SAFE_INTEGER }, { years: 1 })` throws. `compare({ weeks: 1 }, { months: 1 }, { relativeTo: '+275760-09-13' })` throws. |
| `isUniformUnit` (`relativeMath.ts`) | `compareDurations`, `roundRelativeDuration`, `totalDuration` | Days are uniform (24 hours) unless the `relativeTo` is zoned. With a zoned one, days need the calendar path. All three callers rely on it the same way. | — | Across New York's 23-hour day on 2024-03-10, compared with the same date as a plain `relativeTo`: `compare('P1D', 'PT24H')` is −1 (plain: 0), `PT11H45M` rounded to days is `P1D` (plain: `PT0S`), and `PT12H` totaled in days is 12/23 (plain: 0.5). |
| `spanPlainRelativeDuration` (`relativeMath.ts`), and the zero shortcuts in its callers `roundDuration` (`durationMath.ts`) and `totalDuration` (`total.ts`) | `Duration#round`, `Duration#total` with a plain `relativeTo` | The callers return a zero duration before reaching it, so the origin's midnight isn't range-checked. Any other duration reaches it and range-checks the origin. | DifferencePlainDateTimeWithRounding, DifferencePlainDateTimeWithTotal | At `-271821-04-19`: totaling `PT0S` in seconds is 0 and rounding it gives `PT0S`. Totaling or rounding `PT1S` throws. |
| `spanZonedRelativeDuration` and the zero paths in `durationMath.ts` / `total.ts` | `ZonedDateTime#until`, `Duration#round`, `Duration#total` | At the maximum instant: `until` of equal instants returns zero; a zero duration totaled in days still probes the next day, so it throws; a zero duration rounded with only `largestUnit: 'days'` returns zero. | DifferenceZonedDateTimeWithRounding, DifferenceZonedDateTimeWithTotal | The three cases above, from `Instant.fromEpochNanoseconds(8_640_000_000_000_000_000_000n)` in UTC. |
| `moveRelativeMarkerToEpochNano` (`relativeMath.ts`), and `nudgeZonedTimeDuration` (`round.ts`) | Calendar-unit window probes, zoned time nudges | A zero-length window edge reuses the origin's own epoch instead of rebuilding it from the wall clock, which can land on a different occurrence of a repeated hour. A zoned time nudge does the opposite: it resolves both edges of the final day from the wall clock, to the earlier occurrence of a repeated hour, even when the origin is the later one (07a9be63). | ComputeNudgeWindow, NudgeToCalendarUnit, NudgeToZonedTime | `2024-11-03T01:30-05:00[America/New_York]` until `13:15-05:00` the same day, in days with `halfExpand`, is `PT0S`. Rebuilding the edge from the wall clock would make it 12.75 / 25 of a day and round up. `01:30-05:00` until `2024-11-04T00:36`, in days with smallest minutes, is `PT24H6M`. More in `roundingRegressions.test.ts` ("ZonedDateTime time rounding near a repeated hour"). |
| `diffZonedCalendarUnitsRounded` (`diff.ts`) and the two scalar date paths in `apiHelpers/diffUnitHelpers.ts` | Date-unit and time-unit differences | For date units: read the options, check the time zones match, then take the equal-instants shortcut. Time units allow different time zones. | DifferenceTemporalZonedDateTime | The same instant in Tokyo and UTC: `until` in days throws, in hours gives `PT0S`. The scalar function-API paths are covered by "ZonedDateTime diffs of equal instants in different time zones" in `zonedDateTimeRegressions.test.ts`. Option-read order before the zone check isn't witnessed yet. |

## Rounding

| Helper | Callers | What each caller needs | Spec | Witness |
| --- | --- | --- | --- | --- |
| `roundBigNanoToInc` vs. `roundBigNanoToDayOriginInc` (`round.ts`) | `Duration` rounding vs. `Instant` rounding and string formatting | A duration rounds its own signed amount. An instant rounds on the epoch timeline, counting from the epoch. | RoundTimeDuration, RoundTemporalInstant | At −0.5 seconds with `halfExpand` to a second, a `Duration` gives `-PT1S` and an `Instant` gives the epoch. |
| `roundTimeToInc` (`round.ts`) | `PlainTime#round` and `PlainDateTime#round` vs. `toString` | `round` measures `halfEven` parity within the next larger unit. With formatting increments, counting from midnight gives the same result. | RoundTime | `05:58` rounded to 4 minutes with `halfEven` is `05:56`. |

## Function API, native branch

On hosts with native Temporal, the function API calls native methods through
the wrappers in `src/funcApi/native/`. The witnesses run on whichever branch the
host selects, so CI's Node 26 job checks the native one.

| Helper | Callers | What each caller needs | Spec | Witness |
| --- | --- | --- | --- | --- |
| `refineProps` (`funcApi/native/optionsRefine.ts`) | Native wrappers that change an options or fields object before passing it on: `Duration` `round`/`total`/`compare`, `Instant#toString`, `PlainDate#toZonedDateTime`, `fromFields` for `PlainDate`, `PlainDateTime`, `PlainYearMonth`, `PlainMonthDay` and `ZonedDateTime`, and the `roundTo*` option builders | Both branches accept the same objects and give the same results for enumerable properties, own or inherited through a prototype. A refined property, such as `relativeTo` or `timeZone`, is read from the original object when it isn't enumerable. Each property is read once, and a missing or non-object value passes through so native reports it as usual. Reading options in a different order from the spec is allowed. Known gap: a non-enumerable property that isn't refined, such as `unit`, is dropped by the copy, though native and the shim branch would read it. | — | [src/funcApi/propCopies.test.ts](src/funcApi/propCopies.test.ts), including "non-enumerable refined props", the read-count tests in `duration.test.ts`, `instant.test.ts` and `plainDate.test.ts`, and "Instant.toString options" in `timeZoneId.test.ts`. |

## Adding a row

- Name the helper, with its file, and the callers whose needs differ. Callers
  with the same needs share a row.
- Say what each caller needs in terms of behaviour: when it may return early,
  what it range-checks, which origin or occurrence it uses.
- Name the spec operation each caller implements, where there is one.
- Add the witness to `contracts.test.ts` in a `describe` titled with the
  helper's name, or point to an existing test. Check its expected values
  against native Temporal, and note any native bug the witness depends on.

Areas not covered yet: offset interpretation (`getMatchingInstantFor`,
`getInstantPreferringOffset`, `getSingleInstantFor`) and date movement
(`moveDate` across the add paths and window markers).
