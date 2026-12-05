import type {
  AssetRecord,
  Contribution,
  EmploymentRole,
  Project,
  Registry,
  SeoFields,
  VideoRef,
} from './schema'

export type ContentPath = (string | number)[]

export interface ContentIssue {
  path: ContentPath
  message: string
  severity: 'error' | 'warning'
}

interface AssetReference {
  path: ContentPath
  assetId: string
  kind: AssetRecord['kind']
}

export function collectAssetReferences(registry: Registry): AssetReference[] {
  const references: AssetReference[] = []
  const add = (assetId: string | undefined, kind: AssetReference['kind'], path: ContentPath) => {
    if (assetId !== undefined) references.push({ path, assetId, kind })
  }
  const seo = (fields: SeoFields | undefined, path: ContentPath) => {
    add(fields?.image, 'image', [...path, 'image'])
  }
  const video = (fields: VideoRef | undefined, path: ContentPath) => {
    add(fields?.assetId, 'video', [...path, 'assetId'])
    add(fields?.poster, 'image', [...path, 'poster'])
    add(fields?.captions, 'captions', [...path, 'captions'])
  }

  add(registry.site.defaultShareImage, 'image', ['site', 'defaultShareImage'])
  add(registry.contacts.cv?.assetId, 'pdf', ['contacts', 'cv', 'assetId'])
  seo(registry.profile.seo, ['profile', 'seo'])
  seo(registry.contacts.seo, ['contacts', 'seo'])
  seo(registry.links.seo, ['links', 'seo'])

  registry.studios.forEach((studio, index) => {
    add(studio.logo?.assetId, 'image', ['studios', index, 'logo', 'assetId'])
    seo(studio.seo, ['studios', index, 'seo'])
  })

  registry.projects.forEach((project, index) => {
    const path = ['projects', index]
    add(project.cover?.assetId, 'image', [...path, 'cover', 'assetId'])
    add(project.catalogCovers?.grid, 'image', [...path, 'catalogCovers', 'grid'])
    add(project.catalogCovers?.list, 'image', [...path, 'catalogCovers', 'list'])
    project.gallery?.forEach((image, imageIndex) => {
      add(image.assetId, 'image', [...path, 'gallery', imageIndex, 'assetId'])
    })
    video(project.video, [...path, 'video'])
    seo(project.seo, [...path, 'seo'])
    if (project.presentation.kind !== 'mixed') return

    project.presentation.blocks.forEach((block, blockIndex) => {
      const blockPath = [...path, 'presentation', 'blocks', blockIndex]
      if (block.type === 'gallery') {
        block.images.forEach((image, imageIndex) => {
          add(image.assetId, 'image', [...blockPath, 'images', imageIndex, 'assetId'])
        })
      }
      if (block.type === 'diagram')
        add(block.image.assetId, 'image', [...blockPath, 'image', 'assetId'])
      if (block.type === 'video') video(block.video, [...blockPath, 'video'])
      if (block.type === 'pdf') add(block.assetId, 'pdf', [...blockPath, 'assetId'])
    })
  })

  return references
}

function visitContributions(
  project: Project,
  visit: (contribution: Contribution, path: ContentPath) => void,
) {
  project.contributions?.forEach((row, index) => visit(row, ['contributions', index]))
  if (project.presentation.kind !== 'mixed') return

  project.presentation.blocks.forEach((block, index) => {
    if (block.type !== 'contributions') return
    block.contributions.forEach((row, rowIndex) => {
      visit(row, ['presentation', 'blocks', index, 'contributions', rowIndex])
    })
  })
}

export function projectRoleIds(project: Project, roles: readonly EmploymentRole[]): string[] {
  const ids = new Set(
    roles.filter((role) => role.projectIds?.includes(project.id)).map((role) => role.id),
  )
  visitContributions(project, ({ roleId }) => {
    if (roleId) ids.add(roleId)
  })
  return [...ids].sort()
}

type Report = (path: ContentPath, message: string, severity?: ContentIssue['severity']) => void

function indexById<T extends { id: string }>(
  rows: readonly T[],
  path: ContentPath,
  report: Report,
): Map<string, T> {
  const result = new Map<string, T>()
  rows.forEach((row, index) => {
    if (result.has(row.id)) {
      report([...path, index, 'id'], `Duplicate ID "${row.id}".`)
      return
    }
    result.set(row.id, row)
  })
  return result
}

function verifyRefs(
  ids: readonly string[] | undefined,
  index: ReadonlyMap<string, unknown>,
  namespace: string,
  path: ContentPath,
  report: Report,
) {
  const seen = new Set<string>()
  ids?.forEach((id, position) => {
    if (seen.has(id)) report([...path, position], `Duplicate ${namespace} reference "${id}".`)
    if (!index.has(id)) report([...path, position], `Unknown ${namespace} "${id}".`)
    seen.add(id)
  })
}

function checkRelationCycles(
  projects: readonly Project[],
  kind: 'part-of' | 'depends-on',
  report: Report,
) {
  const indices = new Map(projects.map((project, index) => [project.id, index]))
  const visited = new Set<string>()
  const active = new Set<string>()

  function visit(project: Project, index: number) {
    if (visited.has(project.id)) return
    visited.add(project.id)
    active.add(project.id)
    project.related?.forEach((edge, position) => {
      if (edge.kind !== kind || edge.targetProjectId === project.id) return
      if (active.has(edge.targetProjectId)) {
        const severity = kind === 'part-of' ? 'error' : 'warning'
        report(
          ['projects', index, 'related', position, 'targetProjectId'],
          `"${project.id}" to "${edge.targetProjectId}" closes a ${kind} cycle.`,
          severity,
        )
        return
      }
      const targetIndex = indices.get(edge.targetProjectId)
      const target = targetIndex === undefined ? undefined : projects[targetIndex]
      if (target && targetIndex !== undefined) visit(target, targetIndex)
    })
    active.delete(project.id)
  }

  projects.forEach(visit)
}

export function validateRelationships(registry: Registry): ContentIssue[] {
  const issues: ContentIssue[] = []
  const report: Report = (path, message, severity = 'error') =>
    issues.push({ path, message, severity })
  const studios = indexById(registry.studios, ['studios'], report)
  const roles = indexById(registry.roles, ['roles'], report)
  const projects = indexById(registry.projects, ['projects'], report)
  const categories = indexById(registry.categories, ['categories'], report)
  const technologies = indexById(registry.technologies, ['technologies'], report)
  const assets = indexById(registry.assets, ['assets'], report)
  indexById(registry.links.groups, ['links', 'groups'], report)

  // Media IDs become file paths. Case-only duplicates are ambiguous on Windows.
  const paths = new Set<string>()
  registry.assets.forEach((asset, index) => {
    const path = asset.id.toLowerCase()
    if (paths.has(path))
      report(['assets', index, 'id'], `Duplicate normalized asset ID "${asset.id}".`)
    paths.add(path)
  })

  collectAssetReferences(registry).forEach(({ assetId, kind, path }) => {
    const asset = assets.get(assetId)
    if (!asset) report(path, `Unknown asset "${assetId}".`)
    else if (asset.kind !== kind) report(path, `Asset "${assetId}" must be of kind "${kind}".`)
  })

  verifyRefs(
    registry.profile.featuredProjectIds,
    projects,
    'project',
    ['profile', 'featuredProjectIds'],
    report,
  )
  registry.profile.highlights?.forEach(({ roleId, projectId }, index) => {
    if (roleId && !roles.has(roleId))
      report(['profile', 'highlights', index, 'roleId'], `Unknown role "${roleId}".`)
    if (projectId && !projects.has(projectId)) {
      report(['profile', 'highlights', index, 'projectId'], `Unknown project "${projectId}".`)
    }
  })

  registry.studios.forEach((studio, index) => {
    const path = ['studios', index, 'roleIds']
    verifyRefs(studio.roleIds, roles, 'role', path, report)
    studio.roleIds.forEach((id, position) => {
      const role = roles.get(id)
      if (role && role.studioId !== studio.id) {
        report([...path, position], `Role "${id}" belongs to studio "${role.studioId}".`)
      }
    })
  })

  registry.roles.forEach((role, index) => {
    const path = ['roles', index]
    const studio = studios.get(role.studioId)
    if (!studio) report([...path, 'studioId'], `Unknown studio "${role.studioId}".`)
    else if (!studio.roleIds.includes(role.id)) {
      report([...path, 'studioId'], `Studio "${studio.id}" must list role "${role.id}".`)
    }
    verifyRefs(role.projectIds, projects, 'project', [...path, 'projectIds'], report)
    verifyRefs(role.technologyIds, technologies, 'technology', [...path, 'technologyIds'], report)
  })

  const featuredRanks = new Map<number, string>()
  const relations = new Set<string>()
  const usedCategories = new Set<string>()

  registry.projects.forEach((project, index) => {
    const path = ['projects', index]
    verifyRefs(project.categoryIds, categories, 'category', [...path, 'categoryIds'], report)
    verifyRefs(
      project.technologyIds,
      technologies,
      'technology',
      [...path, 'technologyIds'],
      report,
    )
    project.categoryIds.forEach((id) => usedCategories.add(id))

    if (project.featuredOrder !== undefined) {
      const existing = featuredRanks.get(project.featuredOrder)
      if (existing)
        report([...path, 'featuredOrder'], `Featured rank is already used by "${existing}".`)
      else featuredRanks.set(project.featuredOrder, project.id)
    }

    visitContributions(project, ({ roleId }, contributionPath) => {
      if (!roleId) return
      const role = roles.get(roleId)
      const rolePath = [...path, ...contributionPath, 'roleId']
      if (!role) report(rolePath, `Unknown role "${roleId}".`)
      else if (role.projectIds !== undefined && !role.projectIds.includes(project.id)) {
        report(rolePath, `Role "${roleId}" projectIds does not list project "${project.id}".`)
      }
    })

    project.related?.forEach((edge, position) => {
      const target = edge.targetProjectId
      const relationPath = [...path, 'related', position, 'targetProjectId']
      if (target === project.id) report(relationPath, 'A project cannot relate to itself.')
      if (!projects.has(target)) report(relationPath, `Unknown project "${target}".`)
      const endpoints = [project.id, target]
      if (edge.kind === 'related-to') endpoints.sort()
      const key = [edge.kind, ...endpoints].join(':')
      if (relations.has(key))
        report(relationPath, `Duplicate ${edge.kind} relationship to "${target}".`)
      relations.add(key)
    })
  })

  checkRelationCycles(registry.projects, 'part-of', report)
  checkRelationCycles(registry.projects, 'depends-on', report)

  registry.categories.forEach((category, index) => {
    if (!usedCategories.has(category.id)) {
      report(['categories', index, 'id'], `Category "${category.id}" has no projects.`, 'warning')
    }
  })

  return issues
}
