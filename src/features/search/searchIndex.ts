import MiniSearch, { type SearchResult } from 'minisearch'
import type { Technology } from '@/domain/content/schema'
import type { SearchDocument } from '@/domain/content/search-document'
import { normalizeSearchQuery, searchTokens } from './searchTokens'
import type { SearchIndex, SearchHit } from './types'

const techTokenPrefix = 'technology:'
const excerptLimit = 156

interface Alias {
  words: readonly string[]
  term: string
}

function technologyTokenizers(technologies: readonly Technology[]) {
  const phrases = new Map<string, Alias | null>()
  for (const { id, label, aliases } of technologies) {
    for (const spelling of [id, label, ...(aliases ?? [])]) {
      const words = searchTokens(spelling)
      if (!words.length || (words.length === 1 && words[0] === 'c' && id !== 'c')) continue

      const key = words.join(' ')
      const term = techTokenPrefix + id
      const prior = phrases.get(key)
      if (prior === undefined) phrases.set(key, { words, term })
      else if (prior?.term !== term) phrases.set(key, null)
    }
  }

  const byFirst = new Map<string, Alias[]>()
  for (const alias of phrases.values()) {
    const first = alias?.words[0]
    if (!alias || !first) continue
    const entries = byFirst.get(first)
    if (entries) entries.push(alias)
    else byFirst.set(first, [alias])
  }
  for (const choices of byFirst.values()) choices.sort((a, b) => b.words.length - a.words.length)

  function tokenize(text: string, keepSurfaceWords: boolean) {
    const words = searchTokens(text)
    const result = keepSurfaceWords ? [...words] : []
    const aliases = new Set<string>()
    for (let cursor = 0; cursor < words.length;) {
      const word = words[cursor]
      if (!word) break
      const alias = byFirst
        .get(word)
        ?.find(({ words: phrase }) =>
          phrase.every((part, offset) => part === words[cursor + offset]),
        )

      if (alias) {
        aliases.add(alias.term)
        if (!keepSurfaceWords) result.push(alias.term)
        cursor += alias.words.length
      } else {
        if (!keepSurfaceWords) result.push(word)
        cursor += 1
      }
    }

    return keepSurfaceWords ? [...result, ...aliases] : [...new Set(result)]
  }
  return {
    document: (text: string) => tokenize(text, true),
    query: (text: string) => tokenize(text, false),
  }
}

function excerpt(
  text: string,
  terms: ReadonlySet<string>,
  tokenize: (value: string) => string[],
): string | undefined {
  const compact = text.trim().replace(/\s+/gu, ' ')
  if (!compact) return undefined

  let start = 0
  if (terms.size && compact.length > excerptLimit) {
    for (const word of compact.matchAll(/\S+/gu)) {
      if (!tokenize(word[0]).some((token) => terms.has(token))) continue
      if (word.index >= 50) start = compact.lastIndexOf(' ', word.index - 40) + 1
      break
    }
  }

  // At most two UTF-16 units per code point, plus room for a truncation check.
  const available = Array.from(compact.slice(start, start + (excerptLimit + 1) * 2))
  const prefix = start > 0 ? '…' : ''
  const remaining = excerptLimit - prefix.length
  if (available.length <= remaining) return prefix + available.join('')
  return (
    prefix +
    available
      .slice(0, remaining - 1)
      .join('')
      .trimEnd() +
    '…'
  )
}

function hitExcerpt(
  document: SearchDocument,
  match: SearchResult['match'],
  tokenize: (value: string) => string[],
) {
  const entries = Object.entries(match)
  const prominent = entries.some(
    ([, fields]) => fields.includes('title') || fields.includes('summary'),
  )
  const fromBody = entries.flatMap(([term, fields]) => (fields.includes('body') ? [term] : []))
  if (fromBody.length && !prominent) {
    return excerpt(document.body, new Set(fromBody), tokenize)
  }

  return excerpt(document.summary || document.body, new Set(), tokenize)
}

function byId(first: string, second: string) {
  return first === second ? 0 : first < second ? -1 : 1
}

export function createSearchIndex(
  documents: readonly SearchDocument[],
  technologies: readonly Technology[],
): SearchIndex {
  const tokenize = technologyTokenizers(technologies)
  const index = new MiniSearch<SearchDocument>({
    fields: ['title', 'summary', 'categories', 'technologies', 'tags', 'body'],
    tokenize: tokenize.document,
    processTerm: (term) => term,
    searchOptions: {
      combineWith: 'AND',
      boost: { title: 5, categories: 3, technologies: 3, tags: 2, summary: 2, body: 1 },
      tokenize: tokenize.query,
      prefix: (term) =>
        term.length >= 2 &&
        !term.startsWith(techTokenPrefix) &&
        !term.endsWith('++') &&
        !term.endsWith('#') &&
        !/^ue[0-9]+$/u.test(term),
      fuzzy: (term) => (/^[\p{L}\p{N}\p{M}]{5,}$/u.test(term) ? 0.2 : false),
      maxFuzzy: 2,
      weights: { fuzzy: 0.35, prefix: 0.6 },
    },
  })
  index.addAll(documents)
  const source = new Map(
    documents.map((document) => [
      document.id,
      {
        document,
        title: normalizeSearchQuery(document.title),
      },
    ]),
  )

  return {
    search(query): SearchHit[] {
      const exactQuery = normalizeSearchQuery(query)
      const ranked = index.search(exactQuery).flatMap(({ id, score, match }) => {
        if (typeof id !== 'string') return []
        const entry = source.get(id)
        return entry ? [{ ...entry, score, match }] : []
      })
      ranked.sort(
        (a, b) =>
          Number(b.title === exactQuery) - Number(a.title === exactQuery) ||
          b.score - a.score ||
          byId(a.document.id, b.document.id),
      )
      return ranked.map(({ document, match }) => {
        const preview = hitExcerpt(document, match, tokenize.document)
        return { id: document.id, ...(preview ? { excerpt: preview } : {}) }
      })
    },
  }
}
