import { assetRecord, assetUrl } from '@/domain/content/catalog'
import type { ImageRef } from '@/domain/content/schema'

export function projectImage(image: ImageRef) {
  const record = assetRecord(image.assetId)
  const src = assetUrl(image.assetId)
  if (record?.kind !== 'image' || !src) return undefined

  return {
    ...image,
    src,
    width: record.width,
    height: record.height,
  }
}
