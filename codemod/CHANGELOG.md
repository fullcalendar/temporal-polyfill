
# `temporal-polyfill-codemod` Changelog

## v1.0.1

- FIX: Compatibility with CJS and `require(esm)`
- FIX: `withDayOfMonth` becomes a `.with({ day })` call. It used to import a `temporal-utils` helper that doesn't exist
- FIX: `ZonedDateTime.fromString` keeps its options argument, and `Duration.compare` with an options argument is rewritten instead of skipped
- FIX: Calls and types with no Temporal equivalent, such as `ZonedDateTime.createFormat` and the `ZonedDateTime` `Format` type, leave a warning instead of a broken rewrite
- FIX: Rewrites of `PlainDateFns.subtractWeeks` and `subtractDays` drop an options argument, which they always ignored, instead of passing it to `subtract`

## v1.0.0

- FEATURE: Initial release. [See docs](./README.md) or [how it ties into other packages](../README.md).
