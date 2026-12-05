import { createHash } from 'node:crypto'
import MarkdownIt, { type Token } from 'markdown-it'
import sanitizeHtml from 'sanitize-html'
import type { Registry } from '../../src/domain/content/schema'

type AssetRecord = Registry['assets'][number]
export interface MarkdownDocument {
  html: string
  searchText: string
  headings: readonly { id: string; label: string; level: number }[]
}

interface MarkdownContext {
  projectId: string
  source: string
  basePath: string
  assets: ReadonlyMap<string, AssetRecord>
  routePaths: ReadonlySet<string>
}

export const searchBodyLimit = 20_000
const parserOptions = { linkify: false, breaks: false, typographer: false }
const renderer = new MarkdownIt({ ...parserOptions, html: false })
// Detect raw HTML structurally without interpreting literal code samples as HTML.
const sourceParser = new MarkdownIt({ ...parserOptions, html: true })
sourceParser.validateLink = () => true

function excludeHtml(tokens: Token[]): Token[] {
  return tokens.filter((token) => {
    if (token.type === 'html_block' || token.type === 'html_inline') {
      if (/^\s*<!--[\s\S]*?-->\s*$/.test(token.content) && token.content.trim().indexOf('-->', 4) === token.content.trim().length - 3) {
        return false
      }
      throw new Error('Raw HTML is unsupported in Markdown')
    }
    if (token.children) token.children = excludeHtml(token.children)
    return true
  })
}

function visibleText(tokens: readonly Token[]): string {
  return tokens.map((token) => {
    if (token.type === 'text' || token.type === 'code_inline') return token.content
    if (token.type === 'softbreak' || token.type === 'hardbreak') return ' '
    return token.type === 'inline' && token.children ? visibleText(token.children) : ''
  }).join('')
}

export function requirePortfolioCopy(text: string) {
  if (text.includes('\u2014')) throw new Error('Em dashes are unsupported in portfolio copy')
  if (/\bit(?:['’]s|s| is) not\b[^.!?\n]{0,160}\bbut\b/i.test(text)) {
    throw new Error('Use direct portfolio copy without a contrast formula')
  }
}

function headingSlug(label: string) {
  return label.normalize('NFKC').toLowerCase().replace(/[^\p{Letter}\p{Number}]+/gu, '-')
    .replace(/^-+|-+$/g, '').slice(0, 100) || 'section'
}

function validateLink(href: string, context: MarkdownContext, anchors: ReadonlyMap<string, string>) {
  if (href.startsWith('#')) {
    const target = anchors.get(decodeURIComponent(href.slice(1)))
    if (!target) throw new Error(`Unknown document heading: ${href}`)
    return '#' + target
  }

  if (href.startsWith('/') && !href.startsWith('//')) {
    if (!context.routePaths.has(href)) throw new Error(`Unknown portfolio route: ${href}`)
    return context.basePath + href.slice(1)
  }

  let url: URL
  try {
    url = new URL(href)
  } catch {
    throw new Error(`Expected an authored portfolio route, document heading or HTTPS URL: ${href}`)
  }
  if (url.protocol !== 'https:' || !/^https:\/\//i.test(href) || url.username || url.password) {
    throw new Error('Markdown external links require HTTPS without credentials')
  }
  return url.href
}

function configureImagesAndLinks(tokens: readonly Token[], context: MarkdownContext, anchors: ReadonlyMap<string, string>) {
  for (const token of tokens) {
    if (token.type === 'link_open') {
      const href = token.attrGet('href')
      if (typeof href !== 'string') throw new Error('Markdown links require a target')
      token.attrSet('href', validateLink(href, context, anchors))
    }
    if (token.type === 'image') {
      const source = token.attrGet('src')
      if (typeof source !== 'string' || !source.startsWith('asset:')) {
        throw new Error('Markdown images require asset:<AssetId>')
      }
      const asset = context.assets.get(source.slice('asset:'.length))
      if (asset?.kind !== 'image') throw new Error(`Unknown Markdown image asset: ${source}`)
      const alt = visibleText(token.children ?? []).trim()
      if (!alt) throw new Error('Markdown images require descriptive alt text')
      requirePortfolioCopy(alt)
      token.attrSet('src', context.basePath + asset.path)
      token.attrSet('width', String(asset.width))
      token.attrSet('height', String(asset.height))
      token.attrSet('loading', 'lazy')
      token.attrSet('decoding', 'async')
    }
    if (token.children) configureImagesAndLinks(token.children, context, anchors)
  }
}

renderer.renderer.rules.table_open = (tokens, index, options, _env, instance) =>
  '<div class="markdown-table" tabindex="0" role="region" aria-label="Table">' +
    instance.renderToken(tokens, index, options)
renderer.renderer.rules.table_close = () => '</table></div>\n'

const renderImage = renderer.renderer.rules.image
if (renderImage) {
  renderer.renderer.rules.image = (...args) =>
    '<span class="markdown-image-frame" aria-busy="true">' +
    renderImage(...args) +
    '<span class="markdown-image-status" role="status" hidden="hidden">Image could not load.</span></span>'
}

for (const rule of ['fence', 'code_block'] as const) {
  const renderCode = renderer.renderer.rules[rule]
  if (renderCode) {
    renderer.renderer.rules[rule] = (...args) => renderCode(...args).replace(
      /^<pre>/,
      '<pre tabindex="0" role="region" aria-label="Code sample">',
    )
  }
}

export function compileMarkdown(source: string, context: MarkdownContext): MarkdownDocument {
  const tokens = excludeHtml(sourceParser.parse(source, {}))
  if (context.source === 'overview.md' && tokens[0]?.tag !== 'h2') {
    throw new Error('overview.md must start with an H2')
  }

  const prefix = context.projectId + '-' + createHash('sha256').update(context.source).digest('hex').slice(0, 10)
  const anchors = new Map<string, string>()
  const headings: MarkdownDocument['headings'][number][] = []
  const textBlocks: string[] = []
  for (const [index, token] of tokens.entries()) {
    if (token.type === 'inline') {
      const text = visibleText(token.children ?? []).trim()
      requirePortfolioCopy(text)
      if (text) textBlocks.push(text)
    }
    if (token.type !== 'heading_open') continue
    const level = Number(token.tag.slice(1))
    if (level < 2) throw new Error('Project Markdown headings start at H2')
    const label = visibleText(tokens[index + 1]?.children ?? []).trim()
    if (!label) throw new Error('Markdown headings require text')
    const slug = headingSlug(label)
    let anchor = slug
    let duplicate = 2
    while (anchors.has(anchor)) anchor = slug + '-' + duplicate++
    const id = prefix + '-' + anchor
    anchors.set(anchor, id)
    anchors.set(id, id)
    token.attrSet('id', id)
    headings.push({ id, label, level })
  }
  configureImagesAndLinks(tokens, context, anchors)

  const output = renderer.renderer.render(tokens, renderer.options, {})
  const html = sanitizeHtml(output, {
    allowedTags: [
      'h2', 'h3', 'h4', 'h5', 'h6', 'div', 'p', 'br', 'hr', 'ul', 'ol', 'li', 'a', 'img',
      'strong', 'em', 's', 'blockquote', 'pre', 'code', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'span',
    ],
    allowedAttributes: {
      '*': ['id'], a: ['href', 'title'], img: ['src', 'alt', 'title', 'loading', 'decoding', 'width', 'height'],
      code: ['class'], ol: ['start'], div: ['class', 'tabindex', 'role', 'aria-label'],
      pre: ['tabindex', 'role', 'aria-label'],
      span: ['class', 'aria-busy', 'role', 'hidden'],
    },
    allowedSchemes: ['https'],
    allowProtocolRelative: false,
  })
  return { html, headings, searchText: textBlocks.join(' ').slice(0, searchBodyLimit) }
}
