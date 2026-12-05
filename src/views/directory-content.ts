import { assetRecord, assetUrl } from '@/domain/content/catalog'
import type { Contacts } from '@/domain/content/schema'

const dateLabel = new Intl.DateTimeFormat('en', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC',
})

export function directoryDate(date: string): string {
  return dateLabel.format(new Date(date + 'T00:00:00Z'))
}

export function curriculumVitaeUrl(cv: Contacts['cv']): string | undefined {
  return cv && assetRecord(cv.assetId)?.kind === 'pdf' ? assetUrl(cv.assetId) : undefined
}

export function emailLink(email: string): string {
  return 'mailto:' + encodeURIComponent(email).replace('%40', '@')
}
