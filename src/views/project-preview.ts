import { assetRecord, assetUrl } from '@/domain/content/catalog'
import type { ProjectSummary } from '@/domain/content/catalog-types'
import type { ImageRef, VideoRef } from '@/domain/content/schema'

type CatalogPreview =
  | { kind: 'image'; image: ImageRef; source: string }
  | { kind: 'video'; video: VideoRef }

export function resolveProjectPreview(project: Pick<ProjectSummary, 'cover' | 'preview'>): CatalogPreview | undefined {
  const image = project.cover ?? (project.preview?.kind === 'image' ? project.preview.image : undefined)
  if (image) {
    const source = assetUrl(image.assetId)
    return source ? { kind: 'image', image, source } : undefined
  }

  const video = project.preview?.kind === 'video' ? project.preview.video : undefined
  if (video && assetRecord(video.assetId)?.kind === 'video') return { kind: 'video', video }
}
