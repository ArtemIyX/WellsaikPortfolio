<script setup lang="ts">
import type { Metric } from '@/domain/content/schema'
import TextLink from '@/ui/TextLink.vue'
import { formatAuthoredDate } from '../project-facts'

withDefaults(defineProps<{ metrics: readonly Metric[]; title?: string }>(), { title: 'Metrics' })
</script>

<template>
  <section class="metric-section">
    <h2>{{ title }}</h2>
    <dl class="metric-list">
      <div v-for="(metric, index) in metrics" :key="index" class="metric-row">
        <dt>{{ metric.label }}</dt>
        <dd class="metric-value">{{ metric.value }}</dd>
        <dd class="metric-details">
          <p>{{ metric.context }}</p>
          <p v-if="metric.methodology" class="metric-method">Method: {{ metric.methodology }}</p>
          <p v-if="metric.measurementDate" class="metric-measured">
            Measured
            <time :datetime="metric.measurementDate.value">
              {{ formatAuthoredDate(metric.measurementDate) }}
            </time>
          </p>
          <TextLink v-if="metric.evidence" :href="metric.evidence.url">
            {{ metric.evidence.label }}
          </TextLink>
        </dd>
      </div>
    </dl>
  </section>
</template>

<style scoped src="./ProjectMetrics.css"></style>
