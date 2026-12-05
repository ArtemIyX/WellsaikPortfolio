// @vitest-environment node
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { buildContent } from '../../scripts/content/build'
import { contentPaths } from '../../scripts/content/files'

const fixture = fileURLToPath(new URL('../fixtures/content', import.meta.url))
const canonicalRoot = 'https://fixture.example.com/portfolio-engine/'

describe('generated workspace metadata', () => {
  let checkout: string
  let paths: ReturnType<typeof contentPaths>

  beforeEach(async () => {
    checkout = await mkdtemp(path.join(os.tmpdir(), 'portfolio-metadata-'))
    paths = contentPaths(checkout, 'fixture')
    await cp(fixture, paths.source, { recursive: true })
  })

  afterEach(async () => {
    await rm(checkout, { recursive: true, force: true })
  })

  async function generatedRoutes(): Promise<unknown> {
    await buildContent(checkout, 'fixture', 'generate')
    return JSON.parse(await readFile(path.join(paths.output, 'route-manifest.json'), 'utf8'))
  }

  async function amend(filename: string, fields: Record<string, unknown>) {
    const source = path.join(paths.source, filename)
    const original: unknown = JSON.parse(await readFile(source, 'utf8'))
    if (typeof original !== 'object' || original === null || Array.isArray(original)) {
      throw new Error('Expected object fixture in ' + filename)
    }
    await writeFile(source, JSON.stringify({ ...original, ...fields }))
  }

  it('emits distinct nested-base workspace metadata without a guessed share image', async () => {
    const routes = await generatedRoutes()
    expect(routes).toEqual(
      expect.arrayContaining([
        {
          path: '/',
          title: 'Portfolio Engine browser fixture',
          description:
            'A portfolio fixture used to exercise application navigation and content rendering.',
          canonical: canonicalRoot,
        },
        {
          path: '/links/',
          title: 'Around the web | Portfolio Engine browser fixture',
          description: 'A link directory fixture.',
          canonical: canonicalRoot + 'links/',
        },
        {
          path: '/contacts/',
          title: 'Contacts | Portfolio Engine browser fixture',
          description: 'A recruiter contact fixture.',
          canonical: canonicalRoot + 'contacts/',
        },
      ]),
    )
    if (!Array.isArray(routes)) throw new Error('Expected route metadata array.')
    for (const route of routes) {
      expect(route).toHaveProperty(
        'canonical',
        expect.stringMatching(
          /^https:\/\/fixture\.example\.com\/portfolio-engine\/(?:[a-z0-9-]+\/)*$/,
        ),
      )
    }
  })

  it('prefers authored per-page title and description and uses only approved share assets', async () => {
    const fallbackId = 'projects/fixture-renderer/diagram.svg'
    const linksImage = 'projects/fixture-renderer/target-layout.svg'
    await amend('site.json', {
      defaultShareImage: fallbackId,
      defaultShareImageAlt: 'Approved fixture default image',
    })
    await amend('profile.json', {
      seo: { title: 'Fixture portfolio SEO title', description: 'Authored Overview description.' },
    })
    await amend('links.json', {
      seo: {
        title: 'Fixture links SEO title',
        description: 'Authored Links description.',
        image: linksImage,
      },
    })
    await amend('contacts.json', {
      seo: { title: 'Fixture contacts SEO title', description: 'Authored Contacts description.' },
    })

    expect(await generatedRoutes()).toEqual(
      expect.arrayContaining([
        {
          path: '/',
          title: 'Fixture portfolio SEO title',
          description: 'Authored Overview description.',
          canonical: canonicalRoot,
          imageUrl: canonicalRoot + 'media/' + fallbackId,
          imageAlt: 'Approved fixture default image',
        },
        {
          path: '/links/',
          title: 'Fixture links SEO title',
          description: 'Authored Links description.',
          canonical: canonicalRoot + 'links/',
          imageUrl: canonicalRoot + 'media/' + linksImage,
        },
        {
          path: '/contacts/',
          title: 'Fixture contacts SEO title',
          description: 'Authored Contacts description.',
          canonical: canonicalRoot + 'contacts/',
          imageUrl: canonicalRoot + 'media/' + fallbackId,
          imageAlt: 'Approved fixture default image',
        },
      ]),
    )
  })
})
