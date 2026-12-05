import type { Project, Registry } from './schema'

export type ProjectSummary = Pick<
  Project,
  | 'id'
  | 'title'
  | 'summary'
  | 'kind'
  | 'disclosure'
  | 'categoryIds'
  | 'technologyIds'
  | 'status'
  | 'period'
  | 'featuredOrder'
  | 'cover'
> & {
  tags: NonNullable<Project['tags']>
  related: NonNullable<Project['related']>
  roleIds: readonly string[]
}

export type PortfolioCatalog = Omit<Registry, 'assets' | 'projects'> & {
  projects: ProjectSummary[]
}

export interface RouteMetadata {
  path: string
  title: string
  description: string
  canonical: string
  imageUrl?: string
  imageAlt?: string
}
