<script setup lang="ts">
defineOptions({ name: 'UiSkeleton' })

withDefaults(
  defineProps<{ label?: string; layout?: 'page' | 'document' | 'list' | 'media' }>(),
  { label: 'Loading', layout: 'page' },
)
</script>

<template>
  <div class="skeleton" :data-layout="layout">
    <span class="visually-hidden" role="status">{{ label }}</span>
    <div class="skeleton-pending" aria-busy="true">
      <div class="skeleton-geometry" aria-hidden="true">
        <template v-if="layout === 'media'">
          <span class="skeleton-block"></span>
        </template>
        <template v-else>
          <span v-if="layout !== 'list'" class="skeleton-title"></span>
          <span class="skeleton-line"></span>
          <span class="skeleton-line"></span>
          <span class="skeleton-line skeleton-line-short"></span>
          <span v-if="layout === 'document'" class="skeleton-line"></span>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped src="./Skeleton.css"></style>
