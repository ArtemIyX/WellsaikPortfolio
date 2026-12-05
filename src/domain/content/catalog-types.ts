import type { ImageRef, Project, Registry, VideoRef } from './schema'

export type ProjectPreview =
  | { kind: 'image'; image: ImageRef }
  | { kind: 'video'; video: VideoRef }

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
  | 'gridImportance'
  | 'gridOrientation'
  | 'placeholderColor'
  | 'detailLayout'
  | 'catalogCovers'
  | 'cover'
  | 'links'
> & {
  tags: NonNullable<Project['tags']>
  related: NonNullable<Project['related']>
  roleIds: readonly string[]
  preview?: ProjectPreview
  featuredCompanion?: ImageRef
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
