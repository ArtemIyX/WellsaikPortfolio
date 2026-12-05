// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  collectAssetReferences,
  projectRoleIds,
  validateRelationships,
} from '../../src/domain/content/relationships'
import {
  assetIdSchema,
  assetRecordSchema,
  contactsSchema,
  httpsUrlSchema,
  periodSchema,
  projectSchema,
  registrySchema,
  siteConfigSchema,
  type Project,
  type Registry,
} from '../../src/domain/content/schema'

const minimalProject: Project = {
  schemaVersion: 1,
  id: 'alpha',
  title: 'Alpha fixture',
  summary: 'Test fixture text',
  kind: 'library',
  disclosure: 'public',
  categoryIds: ['tools'],
  technologyIds: [],
  presentation: { kind: 'default' },
}

function fixture(overrides: Partial<Registry> = {}): Registry {
  return registrySchema.parse({
    schemaVersion: 1,
    site: {
      schemaVersion: 1,
      siteName: 'Fixture',
      publicOrigin: 'https://example.test/',
      basePath: '/fixture/',
      defaultDescription: 'Test only',
    },
    profile: {
      schemaVersion: 1,
      name: 'Test fixture',
      title: 'Fixture title',
      biography: 'Fixture biography',
      featuredProjectIds: ['alpha'],
    },
    contacts: { schemaVersion: 1 },
    links: { schemaVersion: 1, groups: [] },
    categories: [{ id: 'tools', label: 'Tools', order: 0 }],
    technologies: [],
    studios: [],
    roles: [],
    projects: [minimalProject],
    assets: [],
    ...overrides,
  })
}

describe('content schema', () => {
  it('normalizes only authoring text and the site origin, preserving optionality', () => {
    const input = fixture()
    expect(input.site.publicOrigin).toBe('https://example.test')
    expect(input.contacts).not.toHaveProperty('cv')
    expect(projectSchema.parse({ ...minimalProject, title: '  Alpha fixture  ' }).title).toBe(
      'Alpha fixture',
    )
    expect(validateRelationships(input)).toEqual([])
  })

  it.each([
    [1.5, 'portrait'],
    [2.5, 'landscape'],
    [0.75, undefined],
  ] as const)('accepts Grid weight %s independently of orientation', (gridImportance, gridOrientation) => {
    const project = projectSchema.parse({ ...minimalProject, gridImportance, gridOrientation })
    expect(project.gridImportance).toBe(gridImportance)
    expect(project.gridOrientation).toBe(gridOrientation)
  })

  it.each([
    { schemaVersion: 2 },
    { id: 'Upper' },
    { id: '404' },
    { title: '' },
    { video: null },
    { gallery: [] },
    { prototype: 'unknown key' },
    { categoryIds: [] },
    { featuredOrder: 1.5 },
    { gridImportance: 0 },
    { gridImportance: -1 },
    { gridImportance: Infinity },
    { gridImportance: '2.5' },
    { presentation: { kind: 'markdown', documents: [{ path: '../draft.md' }] } },
    { presentation: { kind: 'mixed', blocks: [{ type: 'gallery', images: [] }] } },
    { presentation: { kind: 'mixed', blocks: [{ type: 'unknown' }] } },
    { presentation: { kind: 'custom', key: 'other/presentation', searchText: 'Fixture' } },
    { presentation: { kind: 'custom', key: 'alpha/presentation', searchText: '' } },
    { video: { assetId: 'clip.mp4', title: 'Fixture video', audio: 'meaningful' } },
  ])('rejects invalid project input %j', (input) => {
    expect(projectSchema.safeParse({ ...minimalProject, ...input }).success).toBe(false)
  })

  it.each(['public', 'restricted', 'anonymized'])('accepts disclosure %s', (disclosure) => {
    expect(projectSchema.safeParse({ ...minimalProject, disclosure }).success).toBe(true)
  })

  it.each([
    'http://example.test',
    'https://user:pass@example.test',
    'https://example.test\\a',
    'https:////example.test',
    'javascript:void(0)',
  ])('rejects unsupported external URL %s', (value) => {
    expect(httpsUrlSchema.safeParse(value).success).toBe(false)
  })

  it.each([
    '../cover.webp',
    'nested/../cover.webp',
    '/cover.webp',
    '%2e%2e/cover.webp',
    'cover.webp?x',
    'nested\\cover.webp',
  ])('rejects unsafe relative path %s', (value) => {
    expect(assetIdSchema.safeParse(value).success).toBe(false)
  })

  it('keeps possible year-precision intervals and rejects impossible dates', () => {
    expect(
      periodSchema.safeParse({
        start: { precision: 'month', value: '2021-12' },
        end: { kind: 'ended', date: { precision: 'year', value: '2021' } },
      }).success,
    ).toBe(true)
    expect(
      periodSchema.safeParse({
        start: { precision: 'year', value: '2022' },
        end: { kind: 'ended', date: { precision: 'year', value: '2021' } },
      }).success,
    ).toBe(false)
    expect(
      periodSchema.safeParse({
        start: { precision: 'month', value: '2023-13' },
        end: { kind: 'ongoing' },
      }).success,
    ).toBe(false)
    expect(
      contactsSchema.safeParse({
        schemaVersion: 1,
        availability: { label: 'Fixture', updatedOn: '2023-02-29' },
      }).success,
    ).toBe(false)
  })

  it('requires an HTTPS origin and a directory base path', () => {
    const { site } = fixture()
    expect(
      siteConfigSchema.safeParse({ ...site, publicOrigin: 'https://example.test/?preview' })
        .success,
    ).toBe(false)
    expect(siteConfigSchema.safeParse({ ...site, basePath: '/repo/child/' }).success).toBe(false)
    expect(siteConfigSchema.safeParse({ ...site, basePath: '/' }).success).toBe(true)
  })

  it('checks asset manifest kind, MIME and canonical path', () => {
    expect(
      assetRecordSchema.safeParse({
        kind: 'pdf',
        id: 'fixture.pdf',
        path: 'media/fixture.pdf',
        mime: 'image/png',
        bytes: 42,
      }).success,
    ).toBe(false)
    expect(
      assetRecordSchema.safeParse({
        kind: 'image',
        id: 'cover.webp',
        path: 'other/cover.webp',
        mime: 'image/webp',
        bytes: 42,
        width: 100,
        height: 100,
      }).success,
    ).toBe(false)
  })
})

describe('content relationships', () => {
  it('reports both sides of studio membership and detects missing references and ranks', () => {
    const issues = validateRelationships(
      fixture({
        studios: [
          {
            id: 'one',
            schemaVersion: 1,
            name: 'Fixture',
            disclosure: 'anonymized',
            roleIds: ['unknown'],
          },
        ],
        roles: [
          {
            id: 'role',
            schemaVersion: 1,
            studioId: 'one',
            title: 'Fixture role',
            disclosure: 'restricted',
          },
        ],
        projects: [
          { ...minimalProject, featuredOrder: 1, technologyIds: ['unknown'] },
          { ...minimalProject, id: 'beta', featuredOrder: 1 },
        ],
      }),
    )
    expect(issues.map(({ path }) => path)).toEqual(
      expect.arrayContaining([
        ['studios', 0, 'roleIds', 0],
        ['roles', 0, 'studioId'],
        ['projects', 0, 'technologyIds', 0],
        ['projects', 1, 'featuredOrder'],
      ]),
    )
  })

  it('detects duplicates in namespaces and repeated featured references', () => {
    const input = fixture()
    input.profile.featuredProjectIds.push('alpha', 'unknown')
    input.categories.push({ id: 'tools', label: 'Duplicate category', order: 1 })
    input.projects.push(minimalProject)
    const paths = validateRelationships(input).map(({ path }) => path)
    expect(paths).toEqual(
      expect.arrayContaining([
        ['categories', 1, 'id'],
        ['projects', 1, 'id'],
        ['profile', 'featuredProjectIds', 1],
        ['profile', 'featuredProjectIds', 2],
      ]),
    )
  })

  it('derives role IDs from explicit role links and mixed contributions', () => {
    const role = {
      schemaVersion: 1,
      studioId: 'studio',
      title: 'Fixture role',
      disclosure: 'public',
    } as const
    const input = fixture({
      studios: [
        {
          id: 'studio',
          schemaVersion: 1,
          name: 'Fixture studio',
          disclosure: 'public',
          roleIds: ['writer', 'author'],
        },
      ],
      roles: [
        { ...role, id: 'writer', projectIds: ['alpha'] },
        { ...role, id: 'author' },
      ],
      projects: [
        {
          ...minimalProject,
          presentation: {
            kind: 'mixed',
            blocks: [
              { type: 'markdown', path: 'overview.md' },
              {
                type: 'contributions',
                contributions: [{ roleId: 'author', summary: 'Fixture contribution' }],
              },
              { type: 'custom', key: 'alpha/pipeline' },
            ],
          },
        },
      ],
    })
    expect(validateRelationships(input)).toEqual([])
    const [project] = input.projects
    if (!project) throw new Error('Expected a project fixture.')
    expect(projectRoleIds(project, input.roles)).toEqual(['author', 'writer'])
    input.roles = input.roles.map((role) =>
      role.id === 'author' ? { ...role, projectIds: [] } : role,
    )
    expect(validateRelationships(input)).toContainEqual(
      expect.objectContaining({
        path: ['projects', 0, 'presentation', 'blocks', 1, 'contributions', 0, 'roleId'],
        severity: 'error',
      }),
    )
  })

  it('checks nested and root media references against declared asset kinds', () => {
    const input = fixture({
      contacts: { schemaVersion: 1, cv: { assetId: 'preview.webp', label: 'Fixture CV' } },
      projects: [
        {
          ...minimalProject,
          presentation: {
            kind: 'mixed',
            blocks: [
              {
                type: 'diagram',
                title: 'Fixture',
                image: { assetId: 'preview.webp', alt: 'Fixture image' },
              },
              {
                type: 'video',
                video: { assetId: 'fixture.mp4', title: 'Fixture video', audio: 'ambient' },
              },
              { type: 'pdf', assetId: 'preview.webp', label: 'Open whitepaper' },
            ],
          },
        },
      ],
      assets: [
        {
          id: 'preview.webp',
          kind: 'image',
          path: 'media/preview.webp',
          mime: 'image/webp',
          bytes: 42,
          width: 100,
          height: 100,
        },
      ],
    })
    expect(collectAssetReferences(input)).toHaveLength(4)
    expect(validateRelationships(input)).toEqual([
      {
        path: ['contacts', 'cv', 'assetId'],
        message: 'Asset "preview.webp" must be of kind "pdf".',
        severity: 'error',
      },
      {
        path: ['projects', 0, 'presentation', 'blocks', 1, 'video', 'assetId'],
        message: 'Unknown asset "fixture.mp4".',
        severity: 'error',
      },
      {
        path: ['projects', 0, 'presentation', 'blocks', 2, 'assetId'],
        message: 'Asset "preview.webp" must be of kind "pdf".',
        severity: 'error',
      },
    ])
  })

  it('reports reciprocal related-to edges and distinguishes hierarchy and dependency cycles', () => {
    const input = fixture({
      projects: [
        {
          ...minimalProject,
          related: [
            { kind: 'related-to', targetProjectId: 'beta' },
            { kind: 'part-of', targetProjectId: 'beta' },
            { kind: 'depends-on', targetProjectId: 'beta' },
          ],
        },
        {
          ...minimalProject,
          id: 'beta',
          related: [
            { kind: 'related-to', targetProjectId: 'alpha' },
            { kind: 'part-of', targetProjectId: 'alpha' },
            { kind: 'depends-on', targetProjectId: 'alpha' },
            { kind: 'depends-on', targetProjectId: 'beta' },
          ],
        },
      ],
    })
    expect(validateRelationships(input)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          severity: 'error',
          message: expect.stringContaining('Duplicate related-to'),
        }),
        expect.objectContaining({
          severity: 'error',
          message: expect.stringContaining('part-of cycle'),
        }),
        expect.objectContaining({
          severity: 'warning',
          message: expect.stringContaining('depends-on cycle'),
        }),
        expect.objectContaining({
          severity: 'error',
          message: expect.stringContaining('cannot relate to itself'),
        }),
      ]),
    )
  })
})
