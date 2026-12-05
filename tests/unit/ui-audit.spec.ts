// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { inspectDesignFile } from '../../scripts/audit-design'

describe('design source checks', () => {
  it('accepts palette tokens with adaptive sizing and fine-pointer hover', () => {
    const css = `
      .row { color: var(--color-text); margin: 1rem; }
      @media (hover: hover) and (pointer: fine) {
        .row:hover { border-color: var(--color-accent); }
      }
    `
    expect(inspectDesignFile('src/ui/row.css', css)).toEqual([])
    expect(inspectDesignFile('src/styles/tokens.css', ':root { --ink: #101012; }')).toEqual([])
    expect(inspectDesignFile('src/styles/tokens.css', ':root { --background-hero-wash: linear-gradient(transparent, var(--color-button)); }')).toEqual([])
    expect(inspectDesignFile('src/styles/tokens.css', ':root { --arbitrary: linear-gradient(transparent, var(--color-button)); }')).toHaveLength(1)
  })

  it('reports forbidden styling in inline Vue styles with source lines', () => {
    const issues = inspectDesignFile('src/ui/Row.vue', `<template><p>Example</p></template>
<style scoped>
.row { color: #fff; padding: 12px; }
.row { backdrop-filter: blur(1rem); box-shadow: 0 0 1rem currentColor; }
.row { background: radial-gradient(currentColor, transparent); }
.row { grid-template-columns: repeat(3, 1fr); font-family: Geist, sans-serif; }
</style>`)
    expect(issues.map(({ line }) => line)).toEqual(expect.arrayContaining([3, 4, 5, 6]))
    expect(issues.map(({ reason }) => reason)).toEqual(expect.arrayContaining([
      'Reference a semantic palette token.',
      'Use an adaptive CSS unit.',
      'Avoid blurred surfaces.',
      'Use a border or surface contrast.',
      'Use the approved gradient tokens.',
      'Use one or two editorial columns.',
      'Use approved type families.',
    ]))
  })

  it('flags root overflow hiding, glyphs in copy and third-party icon imports', () => {
    expect(inspectDesignFile('src/styles/base.css', 'body { overflow-x: hidden; }')).toHaveLength(1)
    const source = `<script setup>import { X } from 'lucide-vue-next'</script>
<template><p>Gallery \u2014 details \u2713</p></template>`
    expect(inspectDesignFile('src/Row.vue', source).map(({ line }) => line)).toEqual([1, 2, 2])
  })
})
