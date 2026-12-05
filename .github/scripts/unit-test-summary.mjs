import { readFileSync } from 'node:fs'
import { isAbsolute, relative, sep } from 'node:path'
import { stripVTControlCharacters } from 'node:util'

const [resultsPath, outcome] = process.argv.slice(2)

function readResults(path) {
  const report = JSON.parse(readFileSync(path, 'utf8'))
  const counts = [report?.numPassedTests, report?.numFailedTests, report?.numTotalTests]
  if (!counts.every((count) => Number.isSafeInteger(count) && count >= 0) || !Array.isArray(report?.testResults)) {
    throw new Error('Invalid Vitest report')
  }
  return report
}

const markdownEntities = {
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '|': '&#124;', '\\': '&#92;',
  '[': '&#91;', ']': '&#93;', '`': '&#96;', '*': '&#42;', '_': '&#95;',
}

function cell(value) {
  return stripVTControlCharacters(String(value ?? ''))
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[&<>|\\[\]`*_]/g, (character) => markdownEntities[character]) || '—'
}

function firstLine(messages) {
  return messages
    .flatMap((message) => stripVTControlCharacters(String(message)).split(/\r?\n/))
    .map((line) => line.trim())
    .find(Boolean)?.slice(0, 500)
}

function failedRows(report) {
  const rows = []
  for (const suite of report?.testResults ?? []) {
    const path = suite.name || 'Unknown file'
    const file = (isAbsolute(path) ? relative(process.cwd(), path) : path).split(sep).join('/')
    const failedTests = (suite.assertionResults ?? []).filter(({ status }) => status === 'failed')
    for (const test of failedTests) {
      rows.push([file, test.fullName ?? test.title, firstLine(test.failureMessages ?? [])])
    }
    if (suite.status === 'failed' && failedTests.length === 0) {
      rows.push([file, 'Suite failed before reporting a test failure', firstLine([suite.message ?? ''])])
    }
  }
  return rows
}

let report
try {
  report = readResults(resultsPath)
} catch {
  // A pretest, configuration, or runner error can prevent Vitest from writing JSON.
  if (outcome === 'success') {
    console.error('Unit tests exited successfully, but their results could not be read.')
    process.exitCode = 1
  }
}

if (outcome === 'success' && report) {
  const { numPassedTests: passed, numTotalTests: total } = report
  const count = passed === total ? passed + ' tests' : passed + ' passed, ' + total + ' total'
  console.log('## ✅ All tests passed (' + count + ')')
} else {
  console.log(outcome === 'success' ? '## ❌ Unit test results unavailable' : '## ❌ Unit tests failed')
  console.log()
  console.log('Passed | Failed | Total')
  console.log('---: | ---: | ---:')
  console.log([report?.numPassedTests, report?.numFailedTests, report?.numTotalTests]
    .map((count) => count ?? 'Unavailable').join(' | '))
  console.log()
  console.log('Test file | Failed test | Failure')
  console.log('--- | --- | ---')
  const rows = failedRows(report)
  if (rows.length === 0) {
    const detail = outcome === 'success' ? 'Vitest did not provide a readable results file.' : 'See the unit-test-log artifact.'
    rows.push(['—', 'Test runner or setup', detail])
  }
  for (const row of rows) console.log(row.map(cell).join(' | '))
}
