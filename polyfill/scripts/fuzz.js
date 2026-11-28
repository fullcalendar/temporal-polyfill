#!/usr/bin/env node

/*
Differential fuzz: compares the forced shim with native Temporal
-----------------------------------------------------------------------------
Each generator in lib/fuzz-generators.js builds random cases as plain data and
runs one operation on both implementations. A case's result is its value as a
string, or the class of the error it threw. Results must match exactly, except
for known native bugs listed in fuzz-native-skips.js, on the Node versions that
have them. One generator compares the shim with a spec-loop oracle instead.

Native Temporal needs Node 26 or later. Like the other test runners, this reruns
itself under FUZZ_NODE_VERSION, which defaults to the version CI uses. Build
first: the shim is loaded from dist/full/implementation.js.

  pnpm run fuzz [--seed S] [--count N] [--only gen1,gen2] [--case gen:index]
                [--out mismatches.json]

Every case can be replayed on its own with --seed and --case, as printed with
each mismatch.
*/

import { existsSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { dirname, join as joinPaths } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { nativeSkips } from './fuzz-native-skips.js'
import { generators } from './lib/fuzz-generators.js'
import { createCaseRandom } from './lib/fuzz-random.js'
import { rerunUnderRequestedTestNode } from './lib/utils.js'

// Keep in step with the Node 26 entry in .github/workflows/ci.yml
const defaultNodeVersion = '26.13.1'
const maxPrintedMismatches = 20

const scriptsDir = dirname(fileURLToPath(import.meta.url))

if (
  !(await rerunUnderRequestedTestNode(
    process.env.FUZZ_NODE_VERSION ||
      (globalThis.Temporal ? undefined : defaultNodeVersion),
    process.argv.slice(1),
  ))
) {
  await main()
}

async function main() {
  const { values } = parseArgs({
    options: {
      seed: { type: 'string' },
      count: { type: 'string', default: '200' },
      only: { type: 'string' },
      case: { type: 'string' },
      out: { type: 'string' },
    },
  })

  const native = globalThis.Temporal
  if (!native) {
    throw new Error(
      `Node ${process.versions.node} has no native Temporal. ` +
        'Set FUZZ_NODE_VERSION to Node 26 or later.',
    )
  }

  const shimPath = joinPaths(scriptsDir, '../dist/full/implementation.js')
  if (!existsSync(shimPath)) {
    throw new Error(
      'dist/full/implementation.js is missing. Run pnpm run build',
    )
  }
  const shim = (await import(pathToFileURL(shimPath).href)).Temporal
  const implementations = { shim, native }

  const seed = values.seed ?? String(Math.floor(Math.random() * 2 ** 31))
  const count = parseCount(values.count, 1, '--count')
  const plan = createPlan(values, count)
  const nodeVersion = process.versions.node
  const skips = nativeSkips.filter((skip) =>
    skip.nodeVersions.includes(nodeVersion),
  )

  console.log(
    `Fuzzing with Node ${nodeVersion}, seed ${seed}, ` +
      `${plan.length} generator(s)`,
  )

  const stats = []
  const mismatches = []

  for (const { generator, caseIndexes } of plan) {
    const stat = {
      generator: generator.name,
      cases: 0,
      matched: 0,
      bothThrew: 0,
      skipped: 0,
      mismatched: 0,
    }
    stats.push(stat)

    for (const caseIndex of caseIndexes) {
      const r = createCaseRandom(seed, generator.name, caseIndex)
      const args = generator.make(r, native)
      const run = (implementationName, caseArgs) =>
        evaluate(() =>
          generator.run(implementations[implementationName], caseArgs),
        )

      const shimResult = run('shim', args)
      const otherResult =
        generator.reference === 'oracle'
          ? evaluate(() => generator.oracle(shim, args))
          : run('native', args)
      stat.cases++

      if (shimResult === otherResult) {
        stat[shimResult.startsWith('throws ') ? 'bothThrew' : 'matched']++
        continue
      }

      const skip =
        generator.reference !== 'oracle' &&
        skips.find(
          (s) =>
            s.generators.includes(generator.name) &&
            matchesSafely(s, {
              generator: generator.name,
              args,
              shim: shimResult,
              native: otherResult,
              S: shim,
              N: native,
            }),
        )
      if (skip) {
        stat.skipped++
        continue
      }

      stat.mismatched++
      mismatches.push({
        generator: generator.name,
        caseIndex,
        args,
        shim: shimResult,
        [generator.reference || 'native']: otherResult,
      })
    }
  }

  console.table(stats)
  printMismatches(mismatches, seed)

  if (values.out) {
    const report = { seed, nodeVersion, mismatches }
    await writeFile(values.out, JSON.stringify(report, null, 2) + '\n')
  }
  if (mismatches.length) {
    process.exitCode = 1
  }
}

// Which generators and case indexes to run
function createPlan(values, count) {
  if (values.case !== undefined) {
    const parts = values.case.split(':')
    if (parts.length !== 2) {
      throw new Error('--case takes <generator>:<index>')
    }
    return [
      {
        generator: findGenerator(parts[0]),
        caseIndexes: [parseCount(parts[1], 0, 'The case index')],
      },
    ]
  }

  const names = values.only !== undefined ? values.only.split(',') : undefined
  const chosen = names ? names.map(findGenerator) : generators
  const caseIndexes = Array.from({ length: count }, (_, i) => i)
  return chosen.map((generator) => ({ generator, caseIndexes }))
}

function parseCount(s, min, label) {
  const n = Number(s)
  if (!Number.isSafeInteger(n) || n < min || !/^\d+$/.test(s)) {
    throw new Error(`${label} must be an integer of at least ${min}, not ${s}`)
  }
  return n
}

// A skip whose predicate throws doesn't apply, so the mismatch is reported
function matchesSafely(skip, context) {
  try {
    return skip.matches(context)
  } catch {
    return false
  }
}

function findGenerator(name) {
  const generator = generators.find((g) => g.name === name)
  if (!generator) {
    throw new Error(
      `Unknown generator ${name}. Known: ${generators
        .map((g) => g.name)
        .join(', ')}`,
    )
  }
  return generator
}

// A result as a string: the value, or the class of the error it threw.
// Error messages differ between implementations, so they aren't compared.
function evaluate(operation) {
  try {
    const value = operation()
    return typeof value === 'number' ? String(value) : value
  } catch (error) {
    return `throws ${error?.constructor?.name ?? typeof error}`
  }
}

function printMismatches(mismatches, seed) {
  if (!mismatches.length) {
    console.log('No mismatches')
    return
  }

  console.log(`\n${mismatches.length} mismatch(es):`)
  for (const mismatch of mismatches.slice(0, maxPrintedMismatches)) {
    const { generator, caseIndex, ...details } = mismatch
    console.log(
      `\n${generator} #${caseIndex}: ` +
        `pnpm run fuzz --seed ${seed} --case ${generator}:${caseIndex}`,
    )
    console.log(JSON.stringify(details, null, 2))
  }
  if (mismatches.length > maxPrintedMismatches) {
    console.log(
      `\n...and ${mismatches.length - maxPrintedMismatches} more (use --out)`,
    )
  }
}
