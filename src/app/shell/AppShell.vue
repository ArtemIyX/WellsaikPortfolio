<script setup lang="ts">
import { computed, onMounted, onUnmounted, provide, ref, shallowRef, useTemplateRef, watch, watchPostEffect } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import { useNavigation } from '@/app/navigation'
import { trackActionNavigationKey } from '@/app/navigation/action-navigation'
import { catalog } from '@/domain/content/catalog'
import ErrorState from '@/ui/ErrorState.vue'
import Skeleton from '@/ui/Skeleton.vue'
import ActionButton from '@/ui/ActionButton.vue'
import TextLink from '@/ui/TextLink.vue'
import AppHeader from './AppHeader.vue'
import DocumentTabs from './DocumentTabs.vue'
import StatusBar from './StatusBar.vue'
import GalaxyBackground from '@/background/GalaxyBackground.vue'
import { documentKey, workspaces } from '@/router/routes'

const route = useRoute()
const router = useRouter()
const initialRoute = router.resolve(router.options.history.location)
const initialWorkspace = initialRoute.meta.workspace
const navigation = useNavigation()
provide(trackActionNavigationKey, navigation.trackActionNavigation)
const stopNavigation = navigation.start()
const scrollRegion = ref<HTMLElement>()
const mainContent = ref<HTMLElement>()
const header = useTemplateRef<InstanceType<typeof AppHeader>>('header')
const tabs = useTemplateRef<HTMLElement>('tabs')
const opening = ref(true)
const openingOverview = computed(() =>
  opening.value && initialRoute.name === 'overview' && !navigation.navigationError &&
  (!route.matched.length || route.name === 'overview'),
)

function finishOpening() {
  opening.value = false
}

function finishOpeningAfterAnimation(event: AnimationEvent) {
  const target = event.target
  if (target === scrollRegion.value || (target instanceof HTMLElement && target.hasAttribute('data-opening-end'))) {
    finishOpening()
  }
}

function revealFocusedControl(event: FocusEvent) {
  if (event.target instanceof HTMLElement && event.target.tabIndex >= 0) finishOpening()
}

onMounted(() => {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) finishOpening()
})

const workspace = computed(() => workspaces.find(({ id }) => id === route.meta.workspace))
const previousWorkTitle = shallowRef<string>()
watch(() => route.name, (current, previous) => {
  const switchesWorkspaces =
    (current === 'career' && previous === 'projects') ||
    (current === 'projects' && previous === 'career')
  previousWorkTitle.value = switchesWorkspaces
    ? workspaces.find(({ id }) => id === previous)?.label
    : undefined
})

const prominentGalaxy = computed(() =>
  (route.matched.length ? route.meta.workspace : initialWorkspace) === 'overview',
)
const routeSkeletonDelayMs = 180
const routeLoading = computed(() =>
  !navigation.navigationError && !navigation.actionNavigationPending &&
  (navigation.navigationPending || !route.matched.length),
)
const showRouteSkeleton = ref(false)
watch(
  [routeLoading, () => navigation.navigationError],
  ([loading], [, recovering], onCleanup) => {
    showRouteSkeleton.value = loading && recovering === true
    if (!loading || recovering) return
    const timer = window.setTimeout(() => { showRouteSkeleton.value = true }, routeSkeletonDelayMs)
    onCleanup(() => window.clearTimeout(timer))
  },
  { immediate: true },
)
const activeTab = computed(() => {
  const active = navigation.activeDocument
  return active ? navigation.tabs.find(({ key }) => key === documentKey(active)) : undefined
})

watch(scrollRegion, (element) => navigation.setScroller(element ?? null))
watchPostEffect((onCleanup) => {
  const workspaceRegion = scrollRegion.value
  const headerElement: unknown = header.value?.$el
  const tabsElement = tabs.value
  if (!workspaceRegion || !(headerElement instanceof HTMLElement)) return

  const measureChrome = () => {
    workspaceRegion.style.setProperty('--workspace-chrome-size', `${workspaceRegion.offsetTop}px`)
  }
  measureChrome()
  if (typeof ResizeObserver === 'undefined') return
  const observer = new ResizeObserver(measureChrome)
  observer.observe(headerElement)
  if (tabsElement) observer.observe(tabsElement)
  onCleanup(() => observer.disconnect())
})
watch(() => navigation.navigationError, (failed) => {
  if (failed) mainContent.value?.querySelector<HTMLElement>('.route-state h1')?.focus({ preventScroll: true })
}, { flush: 'post' })
onUnmounted(stopNavigation)
</script>

<template>
  <div
    class="shell"
    :data-opening="opening || undefined"
    :data-opening-overview="openingOverview || undefined"
    @focusin="revealFocusedControl"
    @keydown="finishOpening"
    @pointerdown="finishOpening"
  >
    <GalaxyBackground :prominent="prominentGalaxy" />

    <a class="skip" href="#main-content" @click.prevent="mainContent?.focus()">Skip to content</a>
    <AppHeader ref="header" class="shell-header" :workspace="workspace?.id" />
    <div ref="tabs" class="shell-tabs">
      <DocumentTabs v-if="navigation.tabs.length" :tabs="navigation.tabs" :active-key="activeTab?.key" @close="navigation.closeDocument" />
    </div>

    <div
      ref="scrollRegion"
      class="workspace-scroll"
      @animationend="finishOpeningAfterAnimation"
      @animationcancel="finishOpeningAfterAnimation"
    >
      <main
        id="main-content"
        ref="mainContent"
        class="workspace"
        :class="{ 'workspace-centered': workspace?.id === 'links' || workspace?.id === 'contacts' }"
        tabindex="-1"
      >
        <Skeleton
          v-if="showRouteSkeleton"
          label="Loading workspace"
          :layout="activeTab ? 'document' : 'page'"
          class="route-state"
        />
        <ErrorState
          v-else-if="navigation.navigationError"
          title="Page unavailable"
          description="Try opening this page again."
          class="route-state"
          page-heading
        >
          <ActionButton variant="secondary" @click="navigation.retryNavigation">Retry</ActionButton>
          <TextLink
            v-if="navigation.reopenHref"
            variant="quiet"
            :href="navigation.reopenHref"
            @click="navigation.reopenNavigation"
          >
            Reopen page
          </TextLink>
        </ErrorState>
        <RouterView v-if="!navigation.navigationError" v-slot="{ Component }">
          <div v-show="!showRouteSkeleton" class="workspace-route">
            <component :is="Component" v-bind="previousWorkTitle ? { previousTitle: previousWorkTitle } : {}" />
          </div>
        </RouterView>
      </main>

      <StatusBar
        v-if="route.matched.length || navigation.navigationError"
        class="shell-status"
        :context="activeTab?.title ?? workspace?.label ?? (route.name === 'not-found' ? 'Page not found' : catalog.site.siteName)"
      />
    </div>
  </div>
</template>

<style scoped src="./AppShell.css"></style>
