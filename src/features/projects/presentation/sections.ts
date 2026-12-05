import type { EmploymentRole, ImageRef, Project, ProjectBlock } from '@/domain/content/schema'

export type DocumentSection =
  | ProjectBlock
  | { type: 'cover'; image: ImageRef }
  | { type: 'roles'; roles: readonly EmploymentRole[] }

export function projectSections(
  project: Readonly<Project>,
  roles: readonly EmploymentRole[],
): readonly DocumentSection[] {
  const { presentation } = project
  if (presentation.kind === 'mixed') return presentation.blocks
  if (presentation.kind === 'custom') return [{ type: 'custom', key: presentation.key }]

  const sections: DocumentSection[] = []
  if (presentation.kind === 'markdown') {
    for (const document of presentation.documents) sections.push({ type: 'markdown', ...document })
  }
  if (project.cover && !project.gallery?.some(({ assetId }) => assetId === project.cover?.assetId)) {
    sections.push({ type: 'cover', image: project.cover })
  }
  if (project.contributions?.length) {
    sections.push({ type: 'contributions', contributions: project.contributions })
  }
  const otherRoles = roles.filter(
    ({ id }) => !project.contributions?.some(({ roleId }) => roleId === id),
  )
  if (otherRoles.length) sections.push({ type: 'roles', roles: otherRoles })
  if (project.gallery?.length) sections.push({ type: 'gallery', images: project.gallery })
  if (project.video) sections.push({ type: 'video', video: project.video })
  if (project.links?.length) sections.push({ type: 'links', links: project.links })
  return sections
}
