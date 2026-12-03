type GraphCanvas = typeof import('./ProjectGraphCanvas.vue')['default']

export class GraphLoadTimeout extends Error {}

let loaded: GraphCanvas | undefined
let pending: Promise<GraphCanvas> | undefined

export function readyGraphCanvas(): GraphCanvas | undefined {
  return loaded
}

export function loadGraphCanvas(): Promise<GraphCanvas> {
  if (loaded) return Promise.resolve(loaded)
  if (pending) return pending

  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new GraphLoadTimeout('Project graph took too long to load.')), 12_000)
  })
  const attempt = Promise.race([import('./ProjectGraphCanvas.vue'), deadline])
    .then(({ default: canvas }) => {
      loaded = canvas
      return canvas
    })
    .finally(() => {
      clearTimeout(timer)
      if (pending === attempt) pending = undefined
    })

  pending = attempt
  return attempt
}
