<script setup lang="ts">
import type { CustomPresentationProps } from '@/domain/content/document-types'
import TechnicalWorkflowLayout from '@/features/projects/TechnicalWorkflowLayout.vue'

defineOptions({ name: 'LocFlowUnrealPresentation' })
defineProps<CustomPresentationProps>()

const facts = [
  'Unreal Engine 5.7',
  'Editor Plugin',
  'UTF-8 CSV',
  'String Tables',
  'Translation Validation',
  'Archive Backups',
]
</script>

<template>
  <TechnicalWorkflowLayout
    :project="project"
    layout="loc"
    intro="Move String Table translations between Unreal and a spreadsheet. Validate the returned CSV and apply approved changes to the culture archive."
    :facts="facts"
  >
    <section class="surface flow-strip" aria-labelledby="loc-flow">
      <h2 id="loc-flow">A translation round trip</h2>
      <ol role="list">
        <li><strong>Gather</strong><span>Generate the manifest and culture archive.</span></li>
        <li><strong>Export</strong><span>Choose a target, table, and non-native culture.</span></li>
        <li>
          <strong>Validate</strong><span>Review row-level diagnostics and planned changes.</span>
        </li>
        <li><strong>Apply</strong><span>Back up and verify the replacement archive.</span></li>
        <li><strong>Compile</strong><span>Generate runtime localization resources.</span></li>
      </ol>
    </section>
    <section class="examples" aria-labelledby="loc-checks">
      <h2 id="loc-checks">What validation catches</h2>
      <dl class="ledger">
        <div>
          <dt>Source changed after export</dt>
          <dd>Re-export from the current gathered data when the source fingerprint differs.</dd>
        </div>
        <div>
          <dt>Format argument changed</dt>
          <dd>
            Preserve named arguments such as <code>{PlayerName}</code> and keep rich-text tags
            balanced.
          </dd>
        </div>
        <div>
          <dt>Translation left empty</dt>
          <dd>The current archive translation remains in place.</dd>
        </div>
      </dl>
    </section>
    <aside class="surface annotation">
      <h2>Archive write boundary</h2>
      <p>
        The import compares the archive fingerprint, creates a backup, and reloads the serialized
        candidate before replacement. A stale archive must be validated again.
      </p>
    </aside>
  </TechnicalWorkflowLayout>
</template>
