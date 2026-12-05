import { z } from 'zod'

const text = z.string().trim().min(1)
const optionalText = text.optional()
const optionalTextList = z.array(text).optional()
const version = z.literal(1, { error: 'Use schemaVersion 1 or migrate this document.' })
const order = z.number().int().nonnegative()
const dimension = z.number().int().positive()

export const idSchema = z
  .string()
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use a lowercase, hyphen-separated ID.')

const reservedRoutes = new Set(['404', 'index', 'showcase', 'explorer', 'graph'])
const routeId = idSchema.refine((value) => !reservedRoutes.has(value), {
  error: 'This ID is reserved for routing.',
})

const relativeFilePath = z
  .string()
  .max(320)
  .regex(
    /^(?:[A-Za-z0-9][A-Za-z0-9_-]*\/)*[A-Za-z0-9][A-Za-z0-9_.-]*\.[A-Za-z0-9]+$/,
    'Use a relative ASCII file path with an extension and no hidden or dot segments.',
  )

export const assetIdSchema = relativeFilePath
export const markdownPathSchema = relativeFilePath.refine((value) => value.endsWith('.md'), {
  error: 'Use a local .md file.',
})
export const snippetPathSchema = relativeFilePath.refine((value) => value.startsWith('snippets/'), {
  error: 'Use a local file under snippets/.',
})
export const presentationKeySchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*\/[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    error: 'Use a project-scoped key such as project-id/component-id.',
  })
  .max(161)
  .refine((value) => value.split('/').every((part) => part.length <= 80))

export const httpsUrlSchema = text.refine((value) => {
  const authority = /^https:\/\/([^/?#]+)/i.exec(value)?.[1]
  if (!authority || authority.includes('@')) return false
  for (const character of value) {
    const code = character.charCodeAt(0)
    if (code <= 32 || code === 127 || character === '\\') return false
  }
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.username === '' && url.password === ''
  } catch {
    return false
  }
}, 'Use an HTTPS URL without credentials.')

const httpsOrigin = httpsUrlSchema
  .refine((value) => /^https:\/\/[^/?#]+\/?$/i.test(value), {
    error: 'Use an HTTPS origin without a path, query or fragment.',
  })
  .transform((value) => new URL(value).origin)

const basePath = z
  .string()
  .regex(/^\/(?:[A-Za-z0-9_-][A-Za-z0-9_.-]*\/)?$/, 'Use / or /repository-name/.')

const dateYear = (value: string) => {
  const year = Number(value.slice(0, 4))
  return year >= 1900 && year <= 2200
}

export const dateMarkSchema = z.discriminatedUnion('precision', [
  z.strictObject({
    precision: z.literal('year'),
    value: z
      .string()
      .regex(/^[0-9]{4}$/)
      .refine(dateYear, 'Use a year from 1900 to 2200.'),
  }),
  z.strictObject({
    precision: z.literal('month'),
    value: z
      .string()
      .regex(/^[0-9]{4}-(?:0[1-9]|1[0-2])$/)
      .refine(dateYear, 'Use a year from 1900 to 2200.'),
  }),
])

export type DateMark = z.infer<typeof dateMarkSchema>

function monthBound(date: DateMark, yearBound: 1 | 12) {
  const year = Number(date.value.slice(0, 4))
  const month = date.precision === 'month' ? Number(date.value.slice(5, 7)) : yearBound
  return year * 12 + month - 1
}

export const periodSchema = z
  .strictObject({
    start: dateMarkSchema.optional(),
    end: z.discriminatedUnion('kind', [
      z.strictObject({ kind: z.literal('ongoing') }),
      z.strictObject({ kind: z.literal('ended'), date: dateMarkSchema.optional() }),
    ]),
  })
  .refine(
    ({ start, end }) =>
      !start ||
      end.kind !== 'ended' ||
      !end.date ||
      monthBound(start, 1) <= monthBound(end.date, 12),
    { path: ['end', 'date'], error: 'End date precedes the earliest possible start date.' },
  )

const updatedOn = z.iso.date().refine(dateYear, 'Use a year from 1900 to 2200.').optional()

const seoSchema = z
  .strictObject({
    title: optionalText,
    description: optionalText,
    image: assetIdSchema.optional(),
    imageAlt: optionalText,
  })
  .refine(({ image, imageAlt }) => !imageAlt || Boolean(image), {
    path: ['imageAlt'],
    error: 'Image alt text requires an image.',
  })
const optionalSeo = seoSchema.optional()

export const linkRefSchema = z.strictObject({
  label: text,
  url: httpsUrlSchema,
  description: optionalText,
})

export const imageRefSchema = z.strictObject({
  assetId: assetIdSchema,
  alt: z.string().trim(),
  caption: optionalText,
})

export const videoRefSchema = z
  .strictObject({
    assetId: assetIdSchema,
    title: text,
    poster: assetIdSchema.optional(),
    captions: assetIdSchema.optional(),
    transcript: markdownPathSchema.optional(),
    audio: z.enum(['none', 'ambient', 'meaningful']),
  })
  .refine(({ audio, captions }) => audio !== 'meaningful' || Boolean(captions), {
    path: ['captions'],
    error: 'Video with meaningful audio requires local captions.',
  })

const assetFields = {
  id: assetIdSchema,
  path: z.string(),
  mime: text,
  bytes: dimension,
}

export const assetRecordSchema = z
  .discriminatedUnion('kind', [
    z.strictObject({
      ...assetFields,
      kind: z.literal('image'),
      width: dimension,
      height: dimension,
    }),
    z.strictObject({
      ...assetFields,
      kind: z.literal('video'),
      width: dimension,
      height: dimension,
      durationSeconds: z.number().positive().optional(),
    }),
    z.strictObject({ ...assetFields, kind: z.enum(['pdf', 'captions', 'download']) }),
  ])
  .superRefine(({ id, path, kind, mime }, ctx) => {
    if (path !== `media/${id}`) {
      ctx.addIssue({ code: 'custom', path: ['path'], message: 'Asset path must match media/<id>.' })
    }
    const mimeMatches = {
      image: mime.startsWith('image/'),
      video: mime.startsWith('video/'),
      pdf: mime === 'application/pdf',
      captions: mime === 'text/vtt',
      download: /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(mime),
    }
    if (!mimeMatches[kind]) {
      ctx.addIssue({
        code: 'custom',
        path: ['mime'],
        message: 'MIME type does not match asset kind.',
      })
    }
  })

export const disclosureSchema = z.enum(['public', 'restricted', 'anonymized'])
export const projectKindSchema = z.enum([
  'commercial-game',
  'independent-game',
  'engine-technology',
  'application',
  'library',
  'research',
  'developer-tool',
])
export const projectStatusSchema = z.enum([
  'released',
  'in-development',
  'prototype',
  'archived',
  'maintained',
])

export const technologySchema = z.strictObject({
  id: idSchema,
  label: text,
  kind: z.enum([
    'language',
    'engine',
    'framework',
    'library',
    'discipline',
    'tool',
    'infrastructure',
  ]),
  aliases: optionalTextList,
  description: optionalText,
})

export const categorySchema = z.strictObject({
  id: idSchema,
  label: text,
  order,
  description: optionalText,
  graphOrder: order.optional(),
})

export const siteConfigSchema = z
  .strictObject({
    schemaVersion: version,
    siteName: text,
    publicOrigin: httpsOrigin,
    basePath,
    defaultDescription: text,
    defaultShareImage: assetIdSchema.optional(),
    defaultShareImageAlt: optionalText,
  })
  .refine(
    ({ defaultShareImage, defaultShareImageAlt }) =>
      !defaultShareImageAlt || Boolean(defaultShareImage),
    {
      path: ['defaultShareImageAlt'],
      error: 'Share image alt text requires a share image.',
    },
  )

export const profileSchema = z.strictObject({
  schemaVersion: version,
  name: text,
  title: text,
  biography: text,
  specialization: optionalText,
  location: optionalText,
  timezone: optionalText,
  highlights: z
    .array(
      z.strictObject({
        label: text,
        detail: text,
        roleId: idSchema.optional(),
        projectId: idSchema.optional(),
      }),
    )
    .optional(),
  featuredProjectIds: z.array(idSchema),
  seo: optionalSeo,
})

export const contactsSchema = z.strictObject({
  schemaVersion: version,
  intro: optionalText,
  email: text.pipe(z.email()).optional(),
  availability: z.strictObject({ label: text, detail: optionalText, updatedOn }).optional(),
  professionalLinks: z.array(linkRefSchema).optional(),
  cv: z.strictObject({ assetId: assetIdSchema, label: text, updatedOn }).optional(),
  seo: optionalSeo,
})

export const linksDirectorySchema = z.strictObject({
  schemaVersion: version,
  intro: optionalText,
  groups: z.array(
    z.strictObject({ id: idSchema, title: text, order, links: z.array(linkRefSchema) }),
  ),
  seo: optionalSeo,
})

export const studioSchema = z.strictObject({
  schemaVersion: version,
  id: routeId,
  name: text,
  description: optionalText,
  logo: imageRefSchema.optional(),
  website: httpsUrlSchema.optional(),
  disclosure: disclosureSchema,
  roleIds: z.array(idSchema),
  seo: optionalSeo,
})

export const employmentRoleSchema = z.strictObject({
  schemaVersion: version,
  id: idSchema,
  studioId: idSchema,
  title: text,
  period: periodSchema.optional(),
  summary: optionalText,
  responsibilities: optionalTextList,
  achievements: optionalTextList,
  technologyIds: z.array(idSchema).optional(),
  projectIds: z.array(idSchema).optional(),
  disclosure: disclosureSchema,
})

export const contributionSchema = z.strictObject({
  roleId: idSchema.optional(),
  summary: text,
  responsibilities: optionalTextList,
  achievements: optionalTextList,
})

export const metricSchema = z.strictObject({
  label: text,
  value: text,
  context: text,
  measurementDate: dateMarkSchema.optional(),
  methodology: optionalText,
  evidence: linkRefSchema.optional(),
})

export const projectBlockSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('markdown'), path: markdownPathSchema, title: optionalText }),
  z.strictObject({
    type: z.literal('gallery'),
    images: z.array(imageRefSchema).min(1),
    title: optionalText,
  }),
  z.strictObject({ type: z.literal('video'), video: videoRefSchema }),
  z.strictObject({
    type: z.literal('diagram'),
    title: text,
    image: imageRefSchema,
    description: optionalText,
  }),
  z.strictObject({
    type: z.literal('code'),
    language: text,
    path: snippetPathSchema,
    title: optionalText,
    description: optionalText,
  }),
  z.strictObject({
    type: z.literal('metrics'),
    metrics: z.array(metricSchema).min(1),
    title: optionalText,
  }),
  z.strictObject({
    type: z.literal('contributions'),
    contributions: z.array(contributionSchema).min(1),
    title: optionalText,
  }),
  z.strictObject({
    type: z.literal('links'),
    links: z.array(linkRefSchema).min(1),
    title: optionalText,
  }),
  z.strictObject({ type: z.literal('pdf'), assetId: assetIdSchema, label: text, title: optionalText }),
  z.strictObject({ type: z.literal('custom'), key: presentationKeySchema, title: optionalText }),
])

export const projectPresentationSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('default') }),
  z.strictObject({
    kind: z.literal('markdown'),
    documents: z.array(z.strictObject({ path: markdownPathSchema, title: optionalText })).min(1),
  }),
  z.strictObject({ kind: z.literal('mixed'), blocks: z.array(projectBlockSchema).min(1) }),
  z.strictObject({ kind: z.literal('custom'), key: presentationKeySchema, searchText: optionalText }),
])

export const projectRelationSchema = z.strictObject({
  targetProjectId: idSchema,
  kind: z.enum(['depends-on', 'related-to', 'part-of']),
  label: optionalText,
})

export const projectSchema = z
  .strictObject({
    schemaVersion: version,
    id: routeId,
    title: text,
    summary: text,
    kind: projectKindSchema,
    disclosure: disclosureSchema,
    categoryIds: z.array(idSchema).min(1),
    technologyIds: z.array(idSchema),
    tags: optionalTextList,
    status: projectStatusSchema.optional(),
    period: periodSchema.optional(),
    featuredOrder: order.optional(),
    gridImportance: z.number().positive().optional(),
    gridOrientation: z.enum(['portrait', 'landscape']).optional(),
    placeholderColor: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
    detailLayout: z.literal('technical').optional(),
    catalogCovers: z.strictObject({
      grid: assetIdSchema.optional(),
      list: assetIdSchema.optional(),
    }).optional(),
    cover: imageRefSchema.optional(),
    gallery: z.array(imageRefSchema).min(1).optional(),
    video: videoRefSchema.optional(),
    links: z.array(linkRefSchema).optional(),
    contributions: z.array(contributionSchema).optional(),
    related: z.array(projectRelationSchema).optional(),
    searchText: optionalText,
    presentation: projectPresentationSchema,
    seo: optionalSeo,
  })
  .superRefine(({ id, presentation, detailLayout }, ctx) => {
    if (detailLayout === 'technical' && presentation.kind !== 'custom') {
      ctx.addIssue({
        code: 'custom',
        path: ['detailLayout'],
        message: 'Technical layouts require a custom presentation.',
      })
    }
    const prefix = id + '/'
    if (presentation.kind === 'custom' && !presentation.key.startsWith(prefix)) {
      ctx.addIssue({
        code: 'custom',
        path: ['presentation', 'key'],
        message: 'Custom presentation key must belong to this project.',
      })
    }
    if (presentation.kind === 'mixed') {
      presentation.blocks.forEach((block, index) => {
        if (block.type === 'custom' && !block.key.startsWith(prefix)) {
          ctx.addIssue({
            code: 'custom',
            path: ['presentation', 'blocks', index, 'key'],
            message: 'Custom block key must belong to this project.',
          })
        }
      })
    }
  })

export const registrySchema = z.strictObject({
  schemaVersion: version,
  site: siteConfigSchema,
  profile: profileSchema,
  contacts: contactsSchema,
  links: linksDirectorySchema,
  categories: z.array(categorySchema),
  technologies: z.array(technologySchema),
  studios: z.array(studioSchema),
  roles: z.array(employmentRoleSchema),
  projects: z.array(projectSchema),
  assets: z.array(assetRecordSchema),
})

export type SiteConfig = z.infer<typeof siteConfigSchema>
export type Profile = z.infer<typeof profileSchema>
export type Contacts = z.infer<typeof contactsSchema>
export type LinksDirectory = z.infer<typeof linksDirectorySchema>
export type Category = z.infer<typeof categorySchema>
export type Technology = z.infer<typeof technologySchema>
export type Studio = z.infer<typeof studioSchema>
export type EmploymentRole = z.infer<typeof employmentRoleSchema>
export type Project = z.infer<typeof projectSchema>
export type ProjectKind = z.infer<typeof projectKindSchema>
export type ProjectStatus = z.infer<typeof projectStatusSchema>
export type ProjectBlock = z.infer<typeof projectBlockSchema>
export type ProjectPresentation = z.infer<typeof projectPresentationSchema>
export type ProjectRelation = z.infer<typeof projectRelationSchema>
export type AssetRecord = z.infer<typeof assetRecordSchema>
export type Contribution = z.infer<typeof contributionSchema>
export type Disclosure = z.infer<typeof disclosureSchema>
export type ImageRef = z.infer<typeof imageRefSchema>
export type LinkRef = z.infer<typeof linkRefSchema>
export type Metric = z.infer<typeof metricSchema>
export type Period = z.infer<typeof periodSchema>
export type SeoFields = z.infer<typeof seoSchema>
export type VideoRef = z.infer<typeof videoRefSchema>
export type Registry = z.infer<typeof registrySchema>
