import type { LocationQueryRaw, RouteLocationNormalized } from 'vue-router'

export const linksPageTitle = 'Around the web'

export const workspaces = [
  { id: 'overview', label: 'Overview', path: '/' },
  { id: 'career', label: 'Career', path: '/career/' },
  { id: 'projects', label: 'Projects', path: '/projects/' },
  { id: 'links', label: 'Links', path: '/links/' },
  { id: 'contacts', label: 'Contacts', path: '/contacts/' },
] as const

export type Workspace = (typeof workspaces)[number]['id']
export type DocumentRef = { kind: 'project' | 'studio'; id: string }

declare module 'vue-router' {
  interface RouteMeta {
    workspace?: Workspace
  }
}

export function routeForWorkspace(name: Workspace, query?: LocationQueryRaw) {
  return query ? { name, query } : { name }
}

export function routeForProject(projectId: string) {
  return { name: 'project', params: { projectId } } as const
}

export function routeForStudio(studioId: string) {
  return { name: 'studio', params: { studioId } } as const
}

export function routeForDocument(document: DocumentRef) {
  return document.kind === 'project' ? routeForProject(document.id) : routeForStudio(document.id)
}

export function documentKey(document: DocumentRef) {
  return document.kind + ':' + document.id
}

export function documentFromRoute(
  route: Pick<RouteLocationNormalized, 'name' | 'params'>,
): DocumentRef | null {
  if (route.name === 'project' && typeof route.params.projectId === 'string') {
    return { kind: 'project', id: route.params.projectId }
  }
  if (route.name === 'studio' && typeof route.params.studioId === 'string') {
    return { kind: 'studio', id: route.params.studioId }
  }
  return null
}

export function documentWorkspace(document: DocumentRef): 'projects' | 'career' {
  return document.kind === 'project' ? 'projects' : 'career'
}
