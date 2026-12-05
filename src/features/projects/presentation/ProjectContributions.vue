<script setup lang="ts">
import { computed } from 'vue'
import type { Contribution, EmploymentRole } from '@/domain/content/schema'

const props = withDefaults(
  defineProps<{ contributions: readonly Contribution[]; roles?: readonly EmploymentRole[]; title?: string }>(),
  { roles: () => [], title: 'Contributions' },
)

const rolesById = computed(() => new Map(props.roles.map((role) => [role.id, role.title])))
</script>

<template>
  <section class="contributions-section">
    <h2>{{ title }}</h2>
    <ul class="contributions-list">
      <li v-for="(contribution, index) in contributions" :key="index" class="contribution">
        <h3 v-if="contribution.roleId && rolesById.has(contribution.roleId)">
          {{ rolesById.get(contribution.roleId) }}
        </h3>
        <p>{{ contribution.summary }}</p>
        <div v-if="contribution.responsibilities?.length" class="contribution-detail">
          <p>Responsibilities</p>
          <ul>
            <li v-for="(item, itemIndex) in contribution.responsibilities" :key="itemIndex">{{ item }}</li>
          </ul>
        </div>
        <div v-if="contribution.achievements?.length" class="contribution-detail">
          <p>Achievements</p>
          <ul>
            <li v-for="(item, itemIndex) in contribution.achievements" :key="itemIndex">{{ item }}</li>
          </ul>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped src="./ProjectContributions.css"></style>
