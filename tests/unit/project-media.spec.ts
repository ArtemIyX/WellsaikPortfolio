import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import type { VideoRef } from '@/domain/content/schema'
import ProjectVideo from '@/features/projects/media/ProjectVideo.vue'
import { copyText, type ClipboardWriter } from '@/lib/clipboard'
import CatalogProjectPreview from '@/views/CatalogProjectPreview.vue'
import { resolveProjectPreview } from '@/views/project-preview'

const fixtureVideo: VideoRef = {
  assetId: 'projects/fixture-renderer/pipeline.webm',
  title: 'Pipeline preview',
  captions: 'projects/fixture-renderer/pipeline.en.vtt',
  audio: 'meaningful',
}

describe('project media', () => {
  it('only mounts an authored demo player after the visitor requests it', async () => {
    const preview = resolveProjectPreview({ preview: { kind: 'video', video: fixtureVideo } })
    if (!preview) throw new Error('Expected the authored fixture demo.')
    const wrapper = mount(CatalogProjectPreview, { props: { preview } })
    try {
      expect(wrapper.find('video').exists()).toBe(false)
      await wrapper.get('button').trigger('click')
      expect(wrapper.get('video').attributes('src')).toContain('pipeline.webm')
      expect(wrapper.get('video').attributes('autoplay')).toBeUndefined()
      expect(wrapper.get('track').attributes('kind')).toBe('captions')
    } finally {
      wrapper.unmount()
    }
  })

  it('moves from metadata loading to a playable video and offers a genuine retry on error', async () => {
    const wrapper = mount(ProjectVideo, {
      props: { video: fixtureVideo },
      slots: { transcript: '<p>Fixture transcript</p>' },
    })
    const video = wrapper.get('video')
    expect(video.attributes('autoplay')).toBeUndefined()
    expect(video.attributes('controls')).toBeDefined()
    expect(video.attributes('preload')).toBe('metadata')
    expect(video.attributes('width')).toBe('480')
    expect(video.attributes('height')).toBe('270')
    expect(wrapper.get('track').attributes('kind')).toBe('captions')
    expect(wrapper.get('details summary').text()).toBe('Transcript')
    expect(wrapper.text()).not.toContain('Loading video')
    await video.trigger('loadstart')
    expect(wrapper.text()).toContain('Loading video')
    await video.trigger('suspend')
    expect(wrapper.text()).not.toContain('Loading video')
    await video.trigger('loadstart')

    await video.trigger('loadedmetadata')
    expect(wrapper.text()).not.toContain('Loading video')
    await video.trigger('error')
    expect(wrapper.find('video').exists()).toBe(false)
    expect(wrapper.get('[role="status"]').text()).toBe('Video could not load.')
    expect(wrapper.get('details').text()).toContain('Fixture transcript')

    await wrapper.get('button').trigger('click')
    const retry = wrapper.get('video')
    expect(retry.element).not.toBe(video.element)
    await retry.trigger('loadstart')
    expect(wrapper.text()).toContain('Loading video')
    await retry.trigger('loadedmetadata')
    expect(wrapper.text()).not.toContain('Loading video')
    expect(retry.attributes('controls')).toBeDefined()
    wrapper.unmount()
  })

  it('recovers when a genuine metadata request stalls without a browser error', async () => {
    vi.useFakeTimers()
    try {
      const wrapper = mount(ProjectVideo, {
        props: { video: fixtureVideo },
        slots: { transcript: '<p>Fixture transcript</p>' },
      })

      await vi.advanceTimersByTimeAsync(12_000)
      expect(wrapper.find('video').exists()).toBe(true)
      const video = wrapper.get('video')
      await video.trigger('loadstart')
      await video.trigger('suspend')
      expect(wrapper.text()).not.toContain('Loading video')
      Object.defineProperty(video.element, 'paused', { configurable: true, value: false })
      await video.trigger('play')
      await video.trigger('suspend')
      await vi.advanceTimersByTimeAsync(11_999)
      expect(wrapper.text()).toContain('Loading video')
      await vi.advanceTimersByTimeAsync(1)
      expect(wrapper.get('[role="status"]').text()).toBe('Video could not load.')
      expect(wrapper.get('details').text()).toContain('Fixture transcript')

      await wrapper.get('button').trigger('click')
      await wrapper.get('video').trigger('loadstart')
      await wrapper.get('video').trigger('loadedmetadata')
      await vi.advanceTimersByTimeAsync(12_000)
      expect(wrapper.find('video').exists()).toBe(true)
      expect(wrapper.text()).not.toContain('Loading video')
      wrapper.unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  it('omits a media section for an unresolved local asset', () => {
    const wrapper = mount(ProjectVideo, {
      props: { video: { ...fixtureVideo, assetId: 'media-not-in-fixture.webm' } },
    })
    expect(wrapper.find('section').exists()).toBe(false)
    wrapper.unmount()
  })
})

describe('clipboard', () => {
  it('resolves success only after the injected writer finishes', async () => {
    let complete: () => void = () => undefined
    const writer = vi.fn<ClipboardWriter['writeText']>(() => new Promise((resolve) => {
      complete = resolve
    }))
    const observed = vi.fn<(copied: boolean) => void>()
    const attempt = copyText('int stage_count() { return 2; }', { writeText: writer }).then(observed)

    await flushPromises()
    expect(observed).not.toHaveBeenCalled()
    complete()
    await attempt
    expect(writer).toHaveBeenCalledWith('int stage_count() { return 2; }')
    expect(observed).toHaveBeenCalledWith(true)
  })

  it('reports an injected clipboard denial as a failure', async () => {
    const writer = vi.fn<ClipboardWriter['writeText']>()
      .mockRejectedValue(new DOMException('Denied', 'NotAllowedError'))
    await expect(copyText('payload', { writeText: writer })).resolves.toBe(false)
  })
})
