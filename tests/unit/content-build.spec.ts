// @vitest-environment node
import { cp, mkdir, mkdtemp, readFile, readdir, rename, rm, stat, symlink, utimes, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { buildContent } from '../../scripts/content/build'
import { contentPaths } from '../../scripts/content/files'
import { compileMarkdown } from '../../scripts/content/markdown'

const fixture = fileURLToPath(new URL('../fixtures/content', import.meta.url))

describe('content build', () => {
  let checkout: string
  let paths: ReturnType<typeof contentPaths>
  beforeEach(async () => {
    checkout = await mkdtemp(path.join(os.tmpdir(), 'portfolio-content-'))
    paths = contentPaths(checkout, 'fixture')
    await cp(fixture, paths.source, { recursive: true })
  })
  afterEach(async () => {
    await rm(checkout, { recursive: true, force: true })
  })
  const readOutput = (name: string) => readFile(path.join(paths.output, name), 'utf8')

  it('produces deterministic, disjoint catalog, loaders, assets, routes and search documents', async () => {
    expect(await buildContent(checkout, 'fixture', 'validate')).toMatchObject({ projects: 4, assets: 6 })
    expect(await readdir(path.dirname(paths.output)).catch(() => [])).toEqual([])
    await buildContent(checkout, 'fixture', 'generate')
    const catalog = await readOutput('catalog.json')
    expect(catalog).toContain('"roleIds": [')
    expect(catalog).not.toContain('Rendering pass test metadata')
    expect(catalog).not.toContain('"presentation"')
    expect(catalog).not.toContain('Empty group')
    const search = await readOutput('search-documents.json')
    expect(search).toContain('C++')
    expect(search).toContain('Visual comparison interface')
    expect(search).not.toContain('Private test marker')
    expect(search).not.toContain('struct Frame')
    const routes = await readOutput('route-manifest.json')
    expect(routes).toContain('https://fixture.example.com/portfolio-engine/career/studios/fixture-studio/')
    const assets = await readOutput('asset-manifest.json')
    expect(assets).toContain('"width": 640')
    expect(assets).toContain('application/pdf')
    const loaders = await readOutput('presentation-loaders.ts')
    expect(loaders).toContain('"fixture-renderer/steps": () => import(')
    expect(loaders).toContain('"fixture-visualizer/presentation": () => import(')
    const docs = await readOutput('project-documents/fixture-renderer.json')
    expect(docs).toContain('/portfolio-engine/media/projects/fixture-renderer/diagram.svg')
    expect(docs).toContain('/portfolio-engine/projects/fixture-toolkit/')
    expect(docs).toContain('markdown-table')
    expect(docs).toContain('The geometry pass prepares data for the lighting pass.')
    expect(assets).toContain('video/webm')
    expect(assets).toContain('text/vtt')
    expect(docs).not.toContain('Private test marker')
    const caseStudy = await readOutput('project-documents/fixture-case-study.json')
    const ids = [...caseStudy.matchAll(/"id": "(fixture-case-study-[^"]+)"/g)].map((match) => match[1])
    expect(new Set(ids).size).toBe(2)

    const generatedCatalog = path.join(paths.output, 'catalog.json')
    const timestamp = new Date('2020-01-01T00:00:00Z')
    await utimes(generatedCatalog, timestamp, timestamp)
    await buildContent(checkout, 'fixture', 'generate')
    expect((await stat(generatedCatalog)).mtimeMs).toBe(timestamp.getTime())
    expect(await readOutput('catalog.json')).toBe(catalog)
    expect(await readOutput('route-manifest.json')).toBe(routes)
    expect(await readOutput('project-documents/fixture-renderer.json')).toBe(docs)
    expect(await readOutput('presentation-loaders.ts')).toBe(loaders)
  })

  it('rejects invalid authored input without replacing a valid output', async () => {
    await buildContent(checkout, 'fixture', 'generate')
    const before = await readOutput('catalog.json')
    const document = path.join(paths.source, 'projects', 'fixture-renderer', 'overview.md')
    await writeFile(document, '## Pipeline\n\n[Unsafe](javascript:alert(1))')
    await expect(buildContent(checkout, 'fixture', 'generate')).rejects.toThrow(/overview\.md: .*HTTPS/)
    expect(await readOutput('catalog.json')).toBe(before)
    expect(await readdir(path.dirname(paths.output))).toEqual(['fixture'])
  })

  it('removes all stale route, detail, search and custom loader references after deletion', async () => {
    await buildContent(checkout, 'fixture', 'generate')
    const project = path.join(paths.source, 'projects', 'fixture-visualizer')
    await rename(project, path.join(paths.source, 'projects', '.fixture-visualizer'))
    const profile = path.join(paths.source, 'profile.json')
    await writeFile(profile, (await readFile(profile, 'utf8')).replace(',\n    "fixture-visualizer"', ''))
    await buildContent(checkout, 'fixture', 'generate')
    await expect(readOutput('project-details/fixture-visualizer.json')).rejects.toThrow(/ENOENT/)
    for (const file of ['catalog.json', 'route-manifest.json', 'search-documents.json', 'presentation-loaders.ts']) {
      expect(await readOutput(file)).not.toContain('fixture-visualizer')
    }
  })

  it('keeps test sources out of production and requires an actual production origin', async () => {
    await expect(buildContent(checkout, 'production', 'generate')).rejects.toThrow(
      'src/content/profile.json: Required source file is missing',
    )
    expect(await readdir(path.dirname(paths.output)).catch(() => [])).toEqual([])
    const production = contentPaths(checkout, 'production')
    await cp(paths.source, production.source, { recursive: true })
    await cp(paths.media, production.media, { recursive: true })
    await expect(buildContent(checkout, 'production', 'validate')).rejects.toThrow('actual HTTPS site origin')
  })

  it('reports malformed source IDs while excluding drafts and unrelated entries', async () => {
    const draft = path.join(paths.source, 'projects', 'drafts')
    await mkdir(draft)
    await writeFile(path.join(draft, 'project.json'), 'Unpublished draft')
    await writeFile(path.join(paths.source, 'roles', '.draft.json'), 'Unpublished draft')
    await writeFile(path.join(paths.source, 'projects', 'author-notes.md'), 'Source notes')
    await expect(buildContent(checkout, 'fixture', 'validate')).resolves.toMatchObject({ projects: 4 })

    const project = path.join(paths.source, 'projects', 'Invalid-Project')
    await mkdir(project)
    await writeFile(path.join(project, 'project.json'), '{}')
    await writeFile(path.join(paths.source, 'roles', 'wrong_role.json'), '{}')
    await writeFile(path.join(paths.source, 'studios', 'wrong-extension.JSON'), '{}')
    await expect(buildContent(checkout, 'fixture', 'validate')).rejects.toThrow(
      /projects\/Invalid-Project: Use a lowercase,[\s\S]*studios\/wrong-extension\.JSON:[\s\S]*roles\/wrong_role\.json:/,
    )
  })

  it('fails unsupported asset signatures, unsafe SVG and missing project files', async () => {
    const pdf = path.join(paths.media, 'profile', 'fixture-cv.pdf')
    await writeFile(pdf, 'This file is not a PDF.')
    await expect(buildContent(checkout, 'fixture', 'generate')).rejects.toThrow(/fixture-cv\.pdf: File signature/)
    await cp(path.join(fixture, 'public/media/profile/fixture-cv.pdf'), pdf)
    const diagram = path.join(paths.media, 'projects', 'fixture-renderer', 'diagram.svg')
    await writeFile(diagram, '<svg xmlns="http://www.w3.org/2000/svg"><script></script></svg>')
    await expect(buildContent(checkout, 'fixture', 'generate')).rejects.toThrow(/Unsupported SVG element: script/)
    await cp(path.join(fixture, 'public/media/projects/fixture-renderer/diagram.svg'), diagram)
    const key = path.join(paths.source, 'projects', 'fixture-renderer', 'components', 'steps.vue')
    await rm(key)
    await expect(buildContent(checkout, 'fixture', 'generate')).rejects.toThrow(/presentation:fixture-renderer\/steps/)
    expect(await readdir(path.dirname(paths.output)).catch(() => [])).toEqual([])
  })

  it('reads actual local video dimensions and rejects a mismatched container', async () => {
    // Two 16x16 VP8 frames generated with Chromium MediaRecorder.
    const webm =
      'GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZwEAAAAAAAGjEU2bdLlNu4tTq4QVSalmU6yBbk27i1OrhBZUrmtTrIGTTbuLU6uEH0O2dVOsgdRNu4xTq4QcU7trU6yCAZHsrgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmoCrXsYMPQkBEiYRC5JmaTYCGQ2hyb21lV0GGQ2hyb21lFlSua7yuuteBAXPFhw2mdFWIPceDgQFV7oEBhoVWX1ZQOOCdsIEQuoEQU8CBAVWwkFWxgQFVuYECVbqBDVW7gQEfQ7Z1AQAAAAAAALHngQCg2qGvgQAAADACAJ0BKhAAEAAABwiFhYiZhIgBJBATp6N4QP7/ncgcjsIbsOXXFzZDeAB1oaampO6BAaWfEAIAnQEqEAAQAAAHCIWFiJmEiAEkEABgawD+/7qDAKDQoa+BAHIAcQIAABAJIADAOwD+AP4Ag1P/LNQAAP76uT//fQC3Ofv+TD/3+q8X8D/1wHWhmaaX7oEBpZLRAQAAEAkgAMAAwsF/oABAAAD7gQAcU7trjbuLs4EAt4b3gQHxgdQ='
    const clip = path.join(paths.media, 'clip.webm')
    await writeFile(clip, Buffer.from(webm, 'base64'))
    expect(await buildContent(checkout, 'fixture', 'generate')).toMatchObject({ assets: 7 })
    const assets = await readOutput('asset-manifest.json')
    expect(assets).toContain('"mime": "video/webm"')
    expect(assets).toContain('"width": 16')
    expect(assets).toContain('"height": 16')

    await rename(clip, path.join(paths.media, 'clip.mp4'))
    await expect(buildContent(checkout, 'fixture', 'generate')).rejects.toThrow(/Expected mp4 video/)
    expect(await readOutput('asset-manifest.json')).toBe(assets)
  })

  it('rejects directory junctions and symlinks before reading assets', async () => {
    const target = path.join(checkout, 'outside-approved-media')
    await mkdir(target)
    const linked = path.join(paths.media, 'junction')
    await symlink(target, linked, process.platform === 'win32' ? 'junction' : 'dir')
    await expect(buildContent(checkout, 'fixture', 'validate')).rejects.toThrow(/Symbolic links are unsupported/)
  })
})

describe('Markdown validation', () => {
  const context = {
    projectId: 'example',
    source: 'overview.md',
    basePath: '/nested/',
    routePaths: new Set(['/projects/']),
    assets: new Map(),
  }

  it.each([
    ['<script src="https://example.com"></script>', 'Raw HTML'],
    ['<img src=x onerror=alert(1)>', 'Raw HTML'],
    ['[Unsafe](javascript:alert(1))', 'require HTTPS'],
    ['[Unsafe](//example.com)', 'Expected an authored portfolio route'],
    ['[Unknown](/draft/)', 'Unknown portfolio route'],
    ['[Bad anchor](#no-match)', 'Unknown document heading'],
    ['![Remote image](https://example.com/image.jpg)', 'require asset:'],
    ['![Unknown image](asset:missing.svg)', 'Unknown Markdown image asset'],
  ])('rejects %s', (source, message) => {
    expect(() => compileMarkdown('## Heading\n\n' + source, context)).toThrow(message)
  })

  it('retains escaped literal code and safe links', () => {
    const source = '## Heading\n\n[Projects](/projects/)\n\n' +
      '```html\n<script src="https://example.com"></script>\n```'
    const result = compileMarkdown(source, context)
    expect(result.html).toContain('href="/nested/projects/"')
    expect(result.html).toContain('&lt;script')
    expect(result.html).not.toContain('<script')
    expect(result.searchText).not.toContain('https://example.com')
  })
})
