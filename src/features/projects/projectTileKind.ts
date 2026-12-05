import type { ProjectKind } from '@/domain/content/schema'

export const projectTileKinds = {
  games: 'Games',
  applications: 'Applications',
  tools: 'Tools',
  engineering: 'Engineering',
} as const

export const projectTileKind = {
  'commercial-game': 'games',
  'independent-game': 'games',
  'engine-technology': 'engineering',
  application: 'applications',
  library: 'tools',
  research: 'engineering',
  'developer-tool': 'tools',
} as const satisfies Record<ProjectKind, keyof typeof projectTileKinds>
