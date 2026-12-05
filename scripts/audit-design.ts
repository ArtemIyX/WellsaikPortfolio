import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export interface DesignIssue {
  file: string
  line: number
  reason: string
}

const gradient = /\b(?:repeating-)?(?:linear|radial|conic)-gradient\(/i
const gradientTokens = new Set([
  '--background-hero-wash',
  '--background-hero-wash-portrait',
  '--background-project-tile',
  '--background-project-tile-caption',
  '--background-wallet-hero',
  '--background-performance-card',
  '--background-performance-drift',
  '--background-performance-sweep',
])

const checks = [
  [/\b(?:backdrop-filter\s*:\s*(?!none\b)[\w-]|(?:gaussian-)?blur\()/gi, 'Avoid blurred surfaces.'],
  [/\b(?:box-shadow|text-shadow)\s*:\s*(?!none\b)[\w-]/gi, 'Use a border or surface contrast.'],
  [/\bgrid-template-columns\s*:[^;{}]*\brepeat\(\s*3\s*,/gi, 'Use one or two editorial columns.'],
  [/[-.\d]+px\b/gi, 'Use an adaptive CSS unit.'],
  [/\bfont(?:-family)?\s*:[^;{}]*\b(?:Inter|Geist?|Grotesk)\b/gi, 'Use approved type families.'],
] as const

function mask(text: string) {
  return text.replace(/[^\n]/g, ' ')
}

export function inspectDesignFile(file: string, input: string): DesignIssue[] {
  const issues: DesignIssue[] = []
  const cssSections = file.endsWith('.vue')
    ? [...input.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/g)].map((match) => ({
        code: match[1] ?? '',
        offset: (match.index ?? 0) + match[0].indexOf('>') + 1,
      }))
    : file.endsWith('.css') ? [{ code: input, offset: 0 }] : []

  function report(offset: number, reason: string) {
    const line = input.slice(0, offset).split('\n').length
    issues.push({ file, line, reason })
  }

  for (const section of cssSections) {
    const css = section.code.replace(/\/\*[\s\S]*?\*\//g, mask)
    for (const [pattern, reason] of checks) {
      for (const match of css.matchAll(pattern)) report(section.offset + (match.index ?? 0), reason)
    }

    for (const declaration of css.matchAll(/(?:[;{]|^)[ \t\n]*([\w-]+)[ \t]*:\s*([^;{}]+)(?=[;}]|$)/gm)) {
      const [full, property = '', value = ''] = declaration
      const offset = section.offset + (declaration.index ?? 0) + full.indexOf(property)
      const paletteFile = file.endsWith('/styles/tokens.css')
      if (gradient.test(value) && !(paletteFile && gradientTokens.has(property))) {
        report(offset, 'Use the approved gradient tokens.')
      }
      if (!paletteFile && (
        /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i.test(value) ||
        /^(?:background(?:-color)?|color|border(?:-color)?|fill|stroke)$/i.test(property) &&
          /\b(?:white|black|red|blue|violet|purple|yellow|orange|green|gray|grey)\b/i.test(value)
      )) report(offset, 'Reference a semantic palette token.')
    }

    for (const match of css.matchAll(/(?:^|})\s*(?:html|body|:root|#app)\s*\{[^}]*?\boverflow(?:-x|-inline)?\s*:\s*(?:hidden|clip)\b/gm)) {
      report(section.offset + (match.index ?? 0), 'Fix root overflow at the layout source.')
    }
  }

  if (/\.(?:ts|vue)$/.test(file)) {
    const code = input.replace(/<!--[\s\S]*?-->/g, mask)
    for (const match of code.matchAll(/(?:from\s+|import\s*(?:\(\s*)?)["'][^"'\n]*(?:lucide|heroicons|iconify)[^"'\n]*["']/gi)) {
      report(match.index ?? 0, 'Use the original local icon registry.')
    }

    if (file.endsWith('.vue')) {
      const templateText = code
        .replace(/<(?:script|style)\b[\s\S]*?<\/(?:script|style)\s*>/g, mask)
        .replace(/\{\{[\s\S]*?\}\}/g, mask)
      for (const match of templateText.matchAll(/\u2014|[\u2705\u2713\u2714]|\p{Extended_Pictographic}/gu)) {
        report(match.index ?? 0, 'Use plain interface copy.')
      }
    }
  }

  return issues
}

async function sourceFiles(directory: string): Promise<string[]> {
  const files: string[] = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name)
    if (entry.isDirectory() && entry.name !== 'generated') files.push(...await sourceFiles(file))
    else if (entry.isFile() && /\.(?:css|vue|ts)$/.test(entry.name)) files.push(file)
  }
  return files.sort()
}

async function main() {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const files = await sourceFiles(path.join(root, 'src'))
  let count = 0

  for (const file of files) {
    const relative = path.relative(root, file).split(path.sep).join('/')
    const issues = inspectDesignFile(relative, await readFile(file, 'utf8'))
    for (const issue of issues) {
      console.error(`${issue.file}:${issue.line}: ${issue.reason}`)
      count += 1
    }
  }

  if (count) process.exitCode = 1
  else console.log('Design source checks passed.')
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main()
}
