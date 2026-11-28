<!--
NOTE: Links to URLs like
../docs/fns/index.md
./README.md#package-entrypoints
./README.md#supported-environments
don't work in GH release markdown. must be absolute
-->

# `temporal-polyfill` Changelog

## v1.0.9

### 🐛 Bugfixes

- FIX: The shim rounds `Duration#total` and fractional `diff*` results to the nearest representable number, including calendar units with `relativeTo`. For example, totaling 2522 nanoseconds in microseconds now returns `2.522` instead of `2.5220000000000002`. Day totals and `diffDays` also return the whole day count when a skipped local date collapses the interval (#134). Thx @bardrop
- FIX: Named time zone lookups pass IANA-cased identifiers instead of upper-casing them, fixing `RangeError` on React Native's Hermes (iOS) for zones like `US/Mountain` and `Etc/UTC` (#133). Thx @rpinna
- FIX: Clearer errors for mismatched calendars and time zones, which now name both sides, e.g. `PlainYearMonth.from('2024-11').toLocaleString('en')` throws `Mismatching calendars: iso8601 and gregory` instead of `Mismatching Calendars`, and `until`/`since` across time zones throws `Mismatching time zones: UTC and Asia/Tokyo` (#52, #137). Thx @kgram, @gasparoff
- FIX: The `persian` calendar applies the same 78 leap-year corrections as native `Temporal` (and as `Intl.DateTimeFormat` with ICU 77+), from 1502 to 2987 AP (2123 to 3609 CE). Before, each corrected year was a leap year and the year after it started a day late, e.g. 1503 AP now starts on 2124-03-20 instead of 2124-03-21. The corrections add 94 bytes min+gzip to the full global bundle (+0.4%), and nothing to the basic one (#127, #131). Thx @craig-o-curtis
- FIX: In the `chinese` calendar, 2001 `M04L`-29 until 2002 `M05`-01 with `largestUnit: 'year'` returned `P12M2D` instead of `P1Y2D`. The cause was how year counts were checked when the start is in a leap month that the end's year lacks, which also affected `dangi` and `hebrew`. Date diffs now follow the spec's `NonISODateUntil` algorithm, which also shrinks both global bundles by about 155 bytes min+gzip (-0.7%) (#132). Thx @craig-o-curtis
- FIX: `PlainYearMonth.from('2019-11').add({ months: 1, days: 1 })` returned `2019-12` instead of throwing a `RangeError`. Only a duration whose largest unit was below months was rejected, so weeks, days or time alongside years or months were silently dropped. `add` and `subtract` now reject them, as in the spec, and the error names the largest such unit (#129). Thx @chinmayajha
- FIX: `Duration.compare({ hours: 3e9 }, { years: 1 }, { relativeTo: '2000-01-01' })` threw a `RangeError` instead of returning `1`. With a `PlainDate` relativeTo, compare added the whole duration to the date, so days or time past the date limits threw. It now follows the spec's `DateDurationDays`: only years, months and weeks are added to the date, and days and time are compared as exact amounts, which still throw past the maximum duration (#130). Thx @chinmayajha
- FIX: With native `Temporal` (Node 26+), the function API ignored options and fields inherited through a prototype. For example, `PlainDateFns.fromFields(Object.create({ year: 2024, month: 1, day: 2 }))` failed, and `roundTo*` dropped an inherited `roundingMode`. Some wrappers also read an option twice, such as `relativeTo` in `DurationFns.round`. Both branches of the function API now accept the same objects, and each property is read once
- FIX: With a `relativeTo`, `Duration#round` to a `largestUnit` of milliseconds, microseconds or nanoseconds could round very large durations to the wrong increment: past about 104 days in nanoseconds, 285 years in microseconds, or 285,000 years in milliseconds. It converted the whole duration into that one unit before rounding, which loses precision past 2^53, and now rounds the exact amount
- FIX: With a `relativeTo`, `Duration#total` in milliseconds or microseconds could return the number next to the correct one for durations past the same sizes. It also converted the whole duration into that one unit first, and now totals the exact amount

### 📝 Documentation

- The [minimum browser versions](https://github.com/fullcalendar/temporal-polyfill/blob/main/polyfill/README.md#supported-environments) now match the published code, which has used ES2020 syntax since v1.0.1: Chrome 80, Firefox 74, and Edge 80. Transpiling to an older target supports Chrome 71, Firefox 68, and Edge 79 (#135). Thx @arthurschreiber

## v1.0.8

### 🐛 Bugfixes

- FIX: Time zone changes before 1847 are found, such as `Asia/Manila` on 1844-12-31, which also corrects `hoursInDay` and `toZonedDateTime` around them (#126, #114). Thx @gesposito
- FIX: `getTimeZoneTransition('previous')` finds the right transition from far-future dates, whatever today's date is (#125, #113). Thx @gesposito

### ⚡ Performance

- `ZonedDateTime` construction and conversion are faster, as time zone lookups are now cached by raw ID (#115). Thx @gesposito
- Internal caches now start over at 10,000 entries, limiting their memory use

## v1.0.7

### 🎉 6 Million Weekly Downloads

`temporal-polyfill` has passed 6 million downloads a week! Thank you to everyone using it, reporting issues and sending fixes.

### 📉 Size Wins

- Smaller global IIFE bundles after min+gzip, mainly from smaller string parsing:
  - Basic (`global.js`): 19,450 → 19,172 bytes (−1.4%)
  - Full (`full/global.js`): 23,280 → 23,020 bytes (−1.1%)

### 🐛 Bugfixes

Wider usage has brought reports of more rare cases, so most of these fixes are for corner cases.

- FIX: Pre-1970 values round to the correct boundary in `Instant#round`, `Instant#toString` and `ZonedDateTime#toString` (#110, #117, #111). Thx @vera-rubin
- FIX: `ZonedDateTime` `until`/`since` and function API diffs reject equal instants in different time zones for date units (#112)
- FIX: Temporal strings with malformed or misplaced annotations are rejected, such as `2024-10-03[]` (#119)
- FIX: `ZonedDateTime.from` accepts in-range values near the `Instant` limits, such as a `Z` string at either end (#120)
- FIX: Two offset changes close together in a time zone keep the offset between them, such as `Africa/Casablanca` in Ramadan, and `getTimeZoneTransition` finds both (#121)
- FIX: `Temporal.Now` uses `UTC` when the host reports no system time zone through `Intl` (#122)
- FIX: `ZonedDateTime#withPlainTime` picks the earlier occurrence of a repeated hour, regardless of the current offset (#123)
- FIX: Unminified builds no longer compute a debug string for every object on Node and similar hosts, which makes creating objects faster there (#116)
- FIX: Better correctness in these other areas:
  - Rounding, including `halfEven` ties with a `roundingIncrement`, `Duration#toString` with negative or very large values, and `-0` results
  - Repeated and skipped times in `ZonedDateTime` and the function API, such as `until`/`since`, `round` and `startOf*`/`endOf*`
  - String validation, including UTC offsets, discarded offsets, non-ISO calendars and `withCalendar`/`withTimeZone` arguments
  - Dates at the limits of the supported range
  - Function API agreement with the class API, with and without native Temporal
  - `getTimeZoneTransition` search, and Chinese and Dangi leap-month arithmetic

## v1.0.6

### 🐛 Bugfixes

- FIX: Load-time `ReferenceError: Cannot access '...' before initialization` under ESM loaders that wrap modules, such as OpenTelemetry's `import-in-the-middle` (#107, #108). Thx @noahsilas
- FIX: Clearer error for disallowed duration units, e.g. `instant.add({ days: 1 })` throws `Invalid unit: days; must be between nanoseconds-hours` instead of `Cannot use large units` (#85, #109). Thx @cpruijsen

## v1.0.5

### 📉 Size Wins

- Smaller global IIFE bundles after min+gzip:
  - Basic (`global.js`): 19,532 → 19,433 bytes (−0.5%)
  - Full (`full/global.js`): 23,378 → 23,276 bytes (−0.4%)
- Tree-shakeable API imports are 27.30% smaller on average after min+gzip. Highlights:
  - `DurationFns.sign`: 880 → 186 bytes (−79%)
  - `ZonedDateTimeFns.compare`: 950 → 268 bytes (−72%)
  - `PlainDateFns.toPlainYearMonth`: 2,808 → 1,194 bytes (−57%)

### 🐛 Tree-Shakeable API Correctness Fixes

- FIX: Tree-shakeable API year/month rounding and alignment helpers use correct non-ISO calendar boundaries instead of mixing calendar year/month values with ISO fields
- FIX: `ZonedDateTimeFns.getTimeZoneTransition` preserves transitions at epoch nanoseconds `0n` instead of returning `null`, in both class-based and tree-shakeable APIs
- FIX: Improve behavioral parity between the tree-shakeable and class-based APIs:
  - `diffYears`/`Months`/`Weeks`/`Days`:
    - `ZonedDateTime` handles equal instants, fractional units, DST transitions, skipped dates, rounding, and calendar validation (#103, #104), thx @Pawel-IT
    - `PlainDateTime` includes time remainders and uses correct relative calendar-unit rounding, floating-point precision, calendar validation, and range validation
    - `PlainDate` uses correct relative calendar-unit rounding, floating-point precision, calendar validation, and range validation
    - `PlainYearMonth` ignores the internal reference ISO day, uses month precision, and handles rounding and range boundaries correctly
  - `diffHours`/`Minutes`/`Seconds`/`Milliseconds`/`Microseconds`/`Nanoseconds`
    - `PlainTime` preserves fractional precision and return positive zero for results that round to zero

## v1.0.4

- FIX: `/full` entrypoint not deferring to native Temporal (#102), thx @leemr
- FIX: Tree-shakeable API not CJS-friendly (`require(esm)`), via `temporal-utils` (#101), thx @connor-baer

## v1.0.3

- FIX: Regression with `package.json#exports` where require(esm) from cjs would not work in v1 (#99, #62)
- TASK: Update to latest test262 (no modifications required)

## v1.0.2

- TASK: Update to latest spec (2026-07-27) (#94, #3)
- FIX: `Duration.from` doesn't reject some invalid strings (#65, #96), thx @apoorva-01
- FIX: Intl export runtime value (#97) (via `temporal-spec`)
- FEATURE: Reduce min+gzip size by ~0.3%

## v1.0.1

### ✨ Features

- Tree-shakeable API 🌳 [See docs](https://github.com/fullcalendar/temporal-polyfill/blob/main/docs/fns/index.md)
- Uses native Temporal when available (prior versions never did)
- New `/implementation` and `/shim` entrypoints for finer control over native vs. polyfilled. [See docs](https://github.com/fullcalendar/temporal-polyfill/blob/main/polyfill/README.md#package-entrypoints)
- Smaller global bundle: 20,212 B → 19,594 B (-3%)
- Conformance
  - Conformance with latest spec (June 2026)
  - Accurate method descriptors: `function.length` and non-constructable
  - Better non-ISO calendar system conformance — calendar math is now algorithmic where possible instead of relying on faulty Intl-scraped data (credit to [@internationalized/date]). Requires different entrypoints. See Upgrade Notes below

### 💥 Breaking

- `iso8601` and `gregory` work as before, but other calendars now need a different entrypoint. See Upgrade Notes below
- Raised minimum browser support; BigInt now required. See [support matrix](https://github.com/fullcalendar/temporal-polyfill/blob/main/polyfill/README.md#supported-environments)
- Raised minimum Node.js support to 16
- Dropped CJS; ESM and global IIFE only
- `global.min.js` is no longer in the NPM package, but remains on the jsdelivr CDN ([like this](https://cdn.jsdelivr.net/npm/temporal-polyfill@1.0.1/global.min.js)), which auto-minifies

### 🛠️ Upgrade Notes

If you use any of the following calendar systems, please use the `/full/` entrypoints now: `buddhist`, `chinese`, `coptic`, `dangi`, `ethiopic`, `ethioaa`, `hebrew`, `indian`, `islamic-civil`, `islamic-tbla`, `islamic-umalqura`, `japanese`, `persian`, and `roc`.

```diff
- import 'temporal-polyfill/global'
+ import 'temporal-polyfill/full/global'

- import { Temporal } from 'temporal-polyfill'
+ import { Temporal } from 'temporal-polyfill/full'
```

### 🐛 Bugfixes

- `Temporal.Duration.round()` no longer throws for zero durations with `relativeTo` (#87)
- `Temporal.Duration.prototype.total()` now returns `0` for blank durations with `relativeTo` instead of throwing (#55)
- `Temporal.Duration.from()` no longer double-rounds huge subsecond values, fixing false out-of-range errors and microsecond stringification (#92)
- Day rounding no longer drops tiny sub-day remainders on large `Temporal.Duration` / `Temporal.PlainDateTime` diffs, so `ceil` rounds up correctly when just past a whole day (#84)
- `Temporal.PlainMonthDay.prototype.toLocaleString()` no longer includes the internal reference year in date styles (#75)
- `Temporal.PlainDate.prototype.withCalendar()` now keeps the correct Buddhist month for historical ISO dates like 1582-01-01 (#74)
- `Intl.DateTimeFormat.prototype.formatToParts()` now formats polyfilled `Temporal.PlainTime` in Node 22 instead of throwing `TypeError: Cannot use valueOf` (#95)
- `Temporal.ZonedDateTime.from()` now accepts Brazilian wall times near close-together 2000 offset transitions, e.g. `America/Noronha` and `America/Boa_Vista` (#73)
- `Temporal.ZonedDateTime.from()` no longer clamps future offset calculations, preserving the `+02:00` summer offset for future `Europe/Berlin` dates like 2044-06-10 (#49)
- `Duration.toLocaleString`'s options argument has incorrect type definition (#59) (via `temporal-spec`)

### 🔢 Version Number

This first real 1.0 release is numbered 1.0.1 because 1.0.0 was accidentally published as a blank package years ago (related to #88).

[@internationalized/date]: https://github.com/adobe/react-spectrum/tree/main/packages/@internationalized/date

## v0.3.2 (2026-03-10)

- feature: function API in dist, though poorly documented and in alpha
- fix: incorrect placement of `/*@__PURE__*/` (#90)

## v0.3.1 (2026-03-09)

- feature: More readable objects on console (#46)
- feature: support require(esm) in Node.js to avoid dual package hazard (#62)
- fix: use `new Date()` for `maxPossibleTransition` malfunctions in some environments (#83)
- fix: Duration toLocaleString uses DateTimeFormatOptions (#80)
- fix: ZonedDateTime should not be considered Formattable (#78)
- fix: stop using locale `en-GB` for computations, not present in some environments (#76)
- fix: result of `Temporal.Now.timeZoneId()` should not be cached (#63)

## v0.3.0 (2025-03-28)

- Updated to March 2025 version of Temporal spec (#47). Including but not limited to:
  - timeZones can ONLY be strings; no longer accepts custom objects
  - calendars can ONLY be strings; no longer accepts custom objects
  - `Temporal.TimeZone` class removed; most functionality exists on `Temporal.ZonedDateTime`
    - Added `zonedDateTime.getTimeZoneTransition()`
  - `Temporal.Calendar` class removed; all functionality exists on Plain/Zoned types
  - `.getISOFields()` methods removed on all Plain/Zoned types
  - Better conformance for `Intl.DateTimeFormat`
  - Many removals, with alternatives:

```js
// Temporal.Now

❌ Temporal.Now.zonedDateTime(calendar)
✅ Temporal.Now.zonedDateTimeISO().withCalendar(calendar)

❌ Temporal.Now.plainDateTime(calendar)
✅ Temporal.Now.plainDateTimeISO().withCalendar(calendar)

❌ Temporal.Now.plainDate(calendar)
✅ Temporal.Now.plainDateISO().withCalendar(calendar)

// Temporal.Instant

❌ Temporal.Instant.fromEpochSeconds(seconds)
✅ Temporal.Instant.fromEpochMilliseconds(seconds * 1000)

❌ Temporal.Instant.fromEpochMicroseconds(micro)
✅ Temporal.Instant.fromEpochNanoseconds(micro * 1000n)

❌ instant.epochSeconds
✅ instant.epochMilliseconds / 1000

❌ instant.epochMicroseconds
✅ instant.epochNanoseconds / 1000n

❌ instant.toZonedDateTime()
✅ instant.toZonedDateTimeISO().withCalendar(cal)

// Temporal.ZonedDateTime

❌ zonedDateTime.epochSeconds
✅ zonedDateTime.epochMilliseconds / 1000

❌ zonedDateTime.epochMicroseconds
✅ zonedDateTime.epochNanoseconds / 1000n

❌ zonedDateTime.withPlainDate(plainDate)
✅ plainDate.toZonedDateTime({
     plainTime: zonedDateTime,
     timeZone: zonedDateTime.timeZone,
   })

❌ zonedDateTime.toPlainYearMonth()
✅ zonedDateTime.toPlainDate().toPlainYearMonth()

❌ zonedDateTime.toPlainMonthDay()
✅ zonedDateTime.toPlainDate().toPlainMonthDay()

// Temporal.PlainDateTime

❌ plainDateTime.toPlainYearMonth()
✅ plainDateTime.toPlainDate().toPlainYearMonth()

❌ plainDateTime.toPlainMonthDay()
✅ plainDateTime.toPlainDate().toPlainMonthDay()

❌ plainDateTime.withPlainDate(plainDate)
✅ plainDate.toPlainDateTime(plainDateTime)

// Temporal.PlainTime

❌ plainTime.toPlainDateTime(plainDate)
✅ plainDate.toPlainDateTime(plainTime)

❌ plainTime.toZonedDateTime({ plainDate, timeZone })
✅ plainDate.toZonedDateTime({ plainTime, timeZone })
```

[Learn more about these breaking changes &raquo;](https://github.com/js-temporal/temporal-polyfill/blob/main/CHANGELOG.md#050)

## v0.2.5 (2024-05-30)

- conformance to latest spec (May 2024)
- fix: Chrome on Android reporting wrong era for islamic calendars (#39)
- fix: Bug with eras on Firefox 96 - 105
  (https://bugzilla.mozilla.org/show_bug.cgi?id=1752253)

## v0.2.4 (2024-04-05)

- conformance to latest spec (Apr 2024)
- fix: Typescript error when using CommonJS module outputs (#35)
- fix: PlainTime.toString() throws error with SWC minifier (#36)
- fix: temporal-spec types updated for weekOfYear/yearOfWeek

## v0.2.3 (2024-03-01)

- fix: more readable error message when no valid fields specified (#30)
- fix: more readable error message when unit is out of range
- fix: non-iso/gregory calendars dayOfYear/weekOfYear off-by-one
- conformance to latest spec
  - yearOfWeek/weekOfYear should return undefined for non-iso/gregory calendars
  - updates to since/until algorithm
  - more validation of custom timeZones' returned instants
  - more validation of Duration units, max values
  - prevent legacy ICU time zone IDs
  - don't normalize the islamicc calenadar name to islamic-civil

## v0.2.2 (2024-02-20)

- fix: when importing `'temporal-polyfill'` or `'temporal-polyfill/impl'`,
  the symbol `DateTimeFormat` is exported when in fact `Intl` should be exported
  according to the `temporal-spec` package. (#28)
  Potentially BREAKING CHANGE for vanilla JS users importing `DateTimeFormat`.
- fix: closed off potential attack vector for ReDoS attacks on regular
  expressions that parse ISO datetime strings (76a6aca)

## v0.2.1 (2024-02-05)

- fix: `dayOfWeek`/`yearOfWeek`/`weekOfYear` incorrectly using local time (#26, #27)
- fix: Compliant string-level normalization of time zone IDs (mentioned in #3)
- fix: `DateTimeFormat` constructor cannot be invoked without `new` (#25)
- fix: `DateTimeFormat::format` correctly implemented as bound getter
- fix: `Duration::toLocaleString` falls back to `toString`
- feature: better tree-shakability for ESM

## v0.2.0 (2024-01-07)

- Updated with latest [test262](https://github.com/tc39/test262) conformance tests (Nov 2023) (#3).
All tests passing barring intentional deviations from spec, documented in [README](README.md).
- Breaking changes include all those [mentioned here](https://github.com/js-temporal/temporal-polyfill/blob/main/CHANGELOG.md#044)
and [normative changes](https://github.com/tc39/proposal-temporal/issues/2628) introduced between May 2023 - Nov 2023,
most notably changes to "user-visible operations".
- Size of minified+gzipped bundle increased from 17.3 kB -> 20.0 kB due to stricter compliance with latest spec.
- In NPM directory, all files are now top-level as opposed to within `dist/`. Thus, the [jsDelivr URL](https://cdn.jsdelivr.net/npm/temporal-polyfill@0.2.0/global.min.js) has changed.
- Fixed bugs: #9, #12, #13, #21
- Improved README content, including comparison with @js-temporal (#22)
- Renamed github repo to fullcalendar/temporal-polyfill

## v0.1.1 (2023-02-15)

- fix: upgrade temporal-spec, which is now compatible with moduleResolution:node16 (#17 cont'd)
- fix: don't fallback to native Temporal implementation for ponyfill (#19 cont'd)

## v0.1.0 (2023-02-09)

- fix: Support TypeScript 4.7 moduleResolution:node16 (#17)
- fix: Avoiding fallback to native Temporal implementation (#19)

## v0.0.8 (2022-08-24)

- Support environments without BigInt. See browser version matrix in README.
- Fixed TypeScript syntax error in `temporal-spec/index.d.ts` (#10)
- Fixed missing .d.ts files for environments that don't support export maps.

## v0.0.7 (2022-05-06)

- BREAKING: side-effect-free entrypoint now exports named exports instead of default `Temporal`
  - No longer works: `import Temporal from 'temporal-polyfill'`
  - Works: `import { Temporal } from 'temporal-polyfill'`
  - Allows access to `Intl` side-effect-free export
- Uses types created by TC39 Committee

## v0.0.6 (2022-04-06)

- Improved spec-compliance. Passes all tests from @js-temporal/polyfill repo.

## v0.0.5 (2022-03-16)

- Intl.DateTimeFormat correctly polyfilled to customize output based on Temporal type
- fixes to TimeZone object

## v0.0.4 (2022-03-10)

- improved support for non-ISO calendars
- fixed `Now` methods returning wrong results (#5)
