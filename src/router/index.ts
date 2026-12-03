import {
  createRouter,
  createWebHistory,
  type RouteLocationRaw,
  type RouteRecordRaw,
  type RouterHistory,
} from 'vue-router'
import { catalog, routeMetadata } from '@/domain/content/catalog'
import { parseProjectQuery, serializeProjectQuery } from './project-query'
import { updateRouteHead } from './route-head'
import { documentFromRoute, routeForDocument, routeForWorkspace, workspaces } from './routes'

const routeLoadTimeoutMs = 12_000

function loadView<T>(load: () => Promise<T>) {
  return async () => {
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Timed out loading the requested page.')), routeLoadTimeoutMs)
      })
      return await Promise.race([load(), deadline])
    } finally {
      clearTimeout(timer)
    }
  }
}

const pages = {
  overview: loadView(() => import('@/views/OverviewPage.vue')),
  career: loadView(() => import('@/views/CareerPage.vue')),
  projects: loadView(() => import('@/views/ProjectsPage.vue')),
  links: loadView(() => import('@/views/LinksPage.vue')),
  contacts: loadView(() => import('@/views/ContactsPage.vue')),
}

const routes: RouteRecordRaw[] = [
  ...workspaces.map(
    ({ id, path }) =>
      ({
        name: id,
        path,
        component: pages[id],
        meta: { workspace: id },
      }) satisfies RouteRecordRaw,
  ),
  {
    name: 'studio',
    path: '/career/studios/:studioId/',
    component: loadView(() => import('@/views/StudioPage.vue')),
    meta: { workspace: 'career' },
  },
  {
    name: 'project',
    path: '/projects/:projectId/',
    component: loadView(() => import('@/views/ProjectDetailPage.vue')),
    meta: { workspace: 'projects' },
  },
  {
    name: 'not-found',
    path: '/:pathMatch(.*)*',
    component: loadView(() => import('@/views/NotFoundPage.vue')),
  },
]

function pathSegment(segment: string) {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

export function createPortfolioRouter(
  history: RouterHistory,
  content = catalog,
  metadata = routeMetadata,
) {
  const router = createRouter({
    history,
    routes,
    // Focus and scrolling depend on the shell's active scroll container.
    scrollBehavior: () => false,
  })
  const documents = {
    project: new Set(content.projects.map(({ id }) => id)),
    studio: new Set(content.studios.map(({ id }) => id)),
  }
  const filters = {
    categoryIds: new Set(content.categories.map(({ id }) => id)),
    technologyIds: new Set(content.technologies.map(({ id }) => id)),
    kinds: new Set(content.projects.map(({ kind }) => kind)),
    statuses: new Set(content.projects.flatMap(({ status }) => (status ? [status] : []))),
  }

  router.beforeEach((to) => {
    const doc = documentFromRoute(to)
    let target: RouteLocationRaw
    if (doc) {
      if (!documents[doc.kind].has(doc.id)) {
        return {
          name: 'not-found',
          params: { pathMatch: to.path.slice(1).split('/').map(pathSegment) },
          query: to.query,
          hash: to.hash,
        }
      }
      target = { ...routeForDocument(doc), query: to.query, hash: to.hash }
    } else if (to.meta.workspace) {
      const query =
        to.name === 'projects'
          ? serializeProjectQuery(parseProjectQuery(to.query, filters))
          : to.query
      target = { ...routeForWorkspace(to.meta.workspace, query), hash: to.hash }
    } else {
      return
    }

    if (router.resolve(target).fullPath !== to.fullPath) return target
  })

  const headByPath = new Map(metadata.map((entry) => [entry.path, entry]))
  const notFoundTitle = 'Page not found | ' + content.site.siteName
  let previousPath: string | undefined
  router.afterEach((to, _from, failure) => {
    if (failure || typeof document === 'undefined' || to.path === previousPath) return
    previousPath = to.path
    updateRouteHead(document, headByPath.get(to.path), notFoundTitle)
  })

  return router
}

export default createPortfolioRouter(createWebHistory(import.meta.env.BASE_URL))
