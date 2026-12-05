import { assetRecord, assetUrl } from '@/domain/content/catalog'
import type { Contacts } from '@/domain/content/schema'

const platforms = [
  { icon: 'linkedin', domains: ['linkedin.com'] },
  { icon: 'github', domains: ['github.com'] },
  { icon: 'discord', domains: ['discord.com', 'discord.gg', 'discordapp.com'] },
  { icon: 'steam', domains: ['steamcommunity.com', 'steampowered.com'] },
  { icon: 'telegram', domains: ['t.me', 'telegram.me', 'telegram.org'] },
] as const

export function directoryIcon(url: string) {
  const host = new URL(url).hostname
  return platforms.find(({ domains }) =>
    domains.some((domain) => host === domain || host.endsWith('.' + domain)),
  )?.icon ?? 'generic'
}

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
