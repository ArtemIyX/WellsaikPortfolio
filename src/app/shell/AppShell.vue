<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import { useNavigation } from '@/app/navigation'
import { catalog } from '@/domain/content/catalog'
import ErrorState from '@/ui/ErrorState.vue'
import Skeleton from '@/ui/Skeleton.vue'
import ActionButton from '@/ui/ActionButton.vue'
import TextLink from '@/ui/TextLink.vue'
import AppHeader from './AppHeader.vue'
import DocumentTabs from './DocumentTabs.vue'
import StatusBar from './StatusBar.vue'
import GalaxyBackground from '@/background/GalaxyBackground.vue'
import type { GalaxyState } from '@/background/GalaxyController'
import ShellSearch from './ShellSearch.vue'
import { documentKey, workspaces } from '@/router/routes'

const route = useRoute()
const navigation = useNavigation()
const stopNavigation = navigation.start()
const scrollRegion = ref<HTMLElement>()
const searchOpen = ref(false)
const galaxy = useTemplateRef<InstanceType<typeof GalaxyBackground>>('galaxy')
const galaxyState = shallowRef<Readonly<GalaxyState>>()

const workspace = computed(() => workspaces.find(({ id }) => id === route.meta.workspace))
const searchAvailable = catalog.projects.length > 0
const activeTab = computed(() => {
  const active = navigation.activeDocument
  return active ? navigation.tabs.find(({ key }) => key === documentKey(active)) : undefined
})

function openSearch(event?: MouseEvent) {
  // Native dialog close restores the invoker, including browsers that do not focus clicked buttons.
  if (event?.currentTarget instanceof HTMLElement) {
    event.currentTarget.focus({ preventScroll: true })
  }
  searchOpen.value = true
}

function onSearchShortcut(event: KeyboardEvent) {
  const target = event.target
  if (
    !searchAvailable || searchOpen.value || event.defaultPrevented || event.repeat ||
    event.isComposing || event.shiftKey || event.altKey ||
    event.ctrlKey === event.metaKey || event.key.toLowerCase() !== 'k' ||
    (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select')))
  ) return

  event.preventDefault()
  openSearch()
}

watch(scrollRegion, (element) => navigation.setScroller(element ?? null))
watch(() => navigation.navigationError, (failed) => {
  if (failed) scrollRegion.value?.querySelector<HTMLElement>('.route-state h1')?.focus({ preventScroll: true })
}, { flush: 'post' })
onMounted(() => window.addEventListener('keydown', onSearchShortcut))
onUnmounted(() => {
  window.removeEventListener('keydown', onSearchShortcut)
  stopNavigation()
})
</script>

<template>
  <div class="shell">
    <GalaxyBackground
      ref="galaxy"
      :prominent="workspace?.id === 'overview'"
      @state-change="galaxyState = $event"
    />

    <a class="skip" href="#main-content" @click.prevent="scrollRegion?.focus()">Skip to content</a>
    <AppHeader :workspace="workspace?.id" :search-available="searchAvailable" @search="openSearch" />
    <DocumentTabs v-if="navigation.tabs.length" :tabs="navigation.tabs" :active-key="activeTab?.key" @close="navigation.closeDocument" />

    <main id="main-content" ref="scrollRegion" class="workspace" tabindex="-1">
      <Skeleton
        v-if="navigation.navigationPending"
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
      <RouterView v-else />
    </main>

    <StatusBar
      :context="activeTab?.title ?? workspace?.label ?? (route.name === 'not-found' ? 'Page not found' : catalog.site.siteName)"
      :motion-paused="galaxyState?.canPause ? galaxyState.paused : undefined"
      @toggle-motion="galaxy?.setPaused(!galaxyState?.paused)"
    />
    <ShellSearch v-if="searchAvailable" v-model:open="searchOpen" />
  </div>
</template>

<style scoped src="./AppShell.css"></style>
