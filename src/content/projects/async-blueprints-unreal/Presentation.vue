<script setup lang="ts">
import type { CustomPresentationProps } from '@/domain/content/document-types'
import CompactPluginLayout from '@/features/projects/CompactPluginLayout.vue'

defineOptions({ name: 'AsyncBlueprintsUnrealPresentation' })
defineProps<CustomPresentationProps>()
</script>

<template>
  <CompactPluginLayout
    :project="project"
    class="plugin-async-blueprints"
    example-title="Worker threads in Unreal"
    example-description="Follow the same score calculation in C++ and Blueprint. The plugin adds the worker-thread step to the Blueprint graph."
    workflow="Ordinary Blueprint graph execution runs on the game thread. The plugin adds an Async node so the Blueprint graph can schedule its own work on a worker thread. Use Async Task to send the next step back to the game thread."
    use-case="Send self-contained calculations, such as ranking scores from a copy of the input, to a worker. Apply the result to widgets or actors on the game thread. Keep worker data valid until the task finishes."
  >
    <div class="thread-compare">
      <section class="thread-side" aria-labelledby="thread-cpp">
        <h3 id="thread-cpp">C++</h3>
        <p>
          Unreal exposes APIs to dispatch work to a worker thread and return to the game thread.
        </p>
        <pre
          class="cpp-code"
          tabindex="0"
          aria-label="C++ example"
        ><code><span class="code-call">Async</span>(EAsyncExecution::ThreadPool,
    [Values]()
    {
        <span class="code-key">const auto</span> Scores = RankScores(Values);

        <span class="code-call">AsyncTask</span>(ENamedThreads::GameThread,
            [Scores]()
            {
                UpdateScoreWidget(Scores);
            });
    });</code></pre>
      </section>
      <section class="thread-side" aria-labelledby="thread-blueprint">
        <h3 id="thread-blueprint">Blueprint</h3>
        <p>
          Ordinary Blueprint graph logic runs on the game thread. The plugin adds
          <strong>Async</strong> and <strong>Async Task</strong> nodes to switch threads.
        </p>
        <ol class="blueprint-graph" aria-label="Example Blueprint graph">
          <li>
            <div class="graph-node plugin-node">
              <strong>Async</strong><span>Thread Pool</span><i aria-hidden="true"></i>
            </div>
          </li>
          <li>
            <div class="graph-node function-node">
              <strong>Rank Scores</strong><span>Worker thread</span><i aria-hidden="true"></i>
            </div>
          </li>
          <li>
            <div class="graph-node plugin-node">
              <strong>Async Task</strong><span>Game Thread</span><i aria-hidden="true"></i>
            </div>
          </li>
          <li>
            <div class="graph-node function-node">
              <strong>Update Score Widget</strong><span>Game thread</span><i aria-hidden="true"></i>
            </div>
          </li>
        </ol>
      </section>
    </div>
  </CompactPluginLayout>
</template>
