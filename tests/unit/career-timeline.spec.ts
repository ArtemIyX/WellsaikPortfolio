import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import CareerTimeline from '../../src/features/career/CareerTimeline.vue'
import { timelineMaxZoom, type TimelineModel } from '../../src/features/career/timelineMath'
import type { TimelineViewport } from '../../src/features/career/useTimelineViewport'

enableAutoUnmount(afterEach)

const first = 2020 * 12
const model: TimelineModel = {
  start: first,
  end: first + 48,
  laneCount: 2,
  items: [
    {
      id: 'role:engineer',
      kind: 'role',
      roleId: 'engineer',
      title: 'Systems engineer',
      studioName: 'Test studio',
      periodLabel: '2020 to Nov 2022',
      start: first,
      end: first + 35,
      startUncertain: { start: first, end: first + 12 },
      lane: 0,
    },
    {
      id: 'project:renderer:engineer',
      kind: 'project',
      roleId: 'engineer',
      title: 'Renderer project',
      studioName: 'Test studio',
      periodLabel: 'Mar 2020 to Dec 2021',
      start: first + 2,
      end: first + 24,
      lane: 1,
    },
  ],
}

function renderTimeline(
  viewport?: TimelineViewport,
  selectedRoleId?: string,
  source: TimelineModel = model,
) {
  const view = mount(CareerTimeline, { attachTo: document.body, props: { model: source, viewport, selectedRoleId } })
  const scroller = view.get<HTMLDivElement>('[role="region"]')
  const track = view.get<HTMLDivElement>('.timeline-track')
  let width = 320
  Object.defineProperties(scroller.element, {
    clientWidth: { get: () => width },
    scrollWidth: { get: () => Math.round(width * Number.parseFloat(track.element.style.inlineSize) / 100) },
  })
  function resize(nextWidth: number) {
    width = nextWidth
    window.dispatchEvent(new Event('resize'))
  }
  resize(width)
  return { view, scroller, track, resize }
}

describe('Career timeline', () => {
  it('uses the supplied lanes and authored period labels, including year uncertainty', async () => {
    const { view, scroller } = renderTimeline(undefined, 'engineer')
    await flushPromises()
    const role = view.get<HTMLButtonElement>('[data-kind="role"]')
    const project = view.get<HTMLButtonElement>('[data-kind="project"]')

    expect(scroller.attributes('aria-label')).toBe('Employment timeline chart')
    expect(scroller.attributes('tabindex')).toBe('0')
    expect(role.attributes('aria-label')).toContain('Systems engineer, Test studio, 2020 to Nov 2022')
    expect(role.attributes('aria-label')).toContain('Year-only dates are approximate')
    expect(project.attributes('aria-label')).toContain('Mar 2020 to Dec 2021')
    expect(project.attributes('aria-label')).not.toContain('approximate')
    expect(role.attributes('aria-pressed')).toBe('true')
    expect(role.element.style.gridRow).toBe('1')
    expect(project.element.style.gridRow).toBe('2')
    expect(role.findAll('.timeline-uncertainty')).toHaveLength(1)
    expect(project.find('.timeline-uncertainty').exists()).toBe(false)
    expect(view.get('.timeline-legend').text()).toContain('Approximate year')
    await project.trigger('click')
    expect(view.emitted('select-role')).toEqual([['engineer']])
  })

  it('zooms around the chart center, keeps control focus, and fits without a restore echo', async () => {
    const { view, scroller, track } = renderTimeline()
    await flushPromises()
    expect(view.get('.timeline-actions button').attributes('aria-disabled')).toBe('true')
    const zoomIn = view.get<HTMLButtonElement>('.timeline-actions button:nth-child(2)')
    zoomIn.element.focus()
    await zoomIn.trigger('click')
    await flushPromises()

    expect(document.activeElement).toBe(zoomIn.element)
    expect(track.element.style.inlineSize).toBe('150%')
    expect(scroller.element.scrollLeft).toBe(80)
    expect(view.emitted('viewport-change')).toEqual([[{ zoom: 1.5, scrollLeft: 80 }]])

    await view.setProps({ viewport: { zoom: 1.5, scrollLeft: 80 } })
    await scroller.trigger('scroll')
    expect(view.emitted('viewport-change')).toHaveLength(1)

    const fit = view.get<HTMLButtonElement>('.timeline-actions button:nth-child(3)')
    fit.element.focus()
    await fit.trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(fit.element)
    expect(track.element.style.inlineSize).toBe('100%')
    expect(scroller.element.scrollLeft).toBe(0)
    expect(view.emitted('viewport-change')).toEqual([
      [{ zoom: 1.5, scrollLeft: 80 }],
      [{ zoom: 1, scrollLeft: 0 }],
    ])
  })

  it('restores initial and later snapshots without notifying the parent again', async () => {
    const { view, scroller, track } = renderTimeline({ zoom: 2, scrollLeft: 120 })
    await flushPromises()
    expect(track.element.style.inlineSize).toBe('200%')
    expect(scroller.element.scrollLeft).toBe(120)
    await scroller.trigger('scroll')
    expect(view.emitted('viewport-change')).toBeUndefined()

    await view.setProps({ viewport: { zoom: 100, scrollLeft: 5000 } })
    await flushPromises()
    expect(track.element.style.inlineSize).toBe(timelineMaxZoom * 100 + '%')
    expect(scroller.element.scrollLeft).toBe(320 * (timelineMaxZoom - 1))
    expect(view.get('.timeline-actions button:nth-child(2)').attributes('aria-disabled')).toBe('true')
    await scroller.trigger('scroll')
    expect(view.emitted('viewport-change')).toBeUndefined()
  })

  it('pans only in the focused scroller, reports native scroll, and leaves vertical keys alone', async () => {
    const { view, scroller } = renderTimeline({ zoom: 2, scrollLeft: 20 })
    await flushPromises()
    const right = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })
    const down = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })
    scroller.element.focus()
    scroller.element.dispatchEvent(right)
    scroller.element.dispatchEvent(down)

    expect(right.defaultPrevented).toBe(true)
    expect(down.defaultPrevented).toBe(false)
    expect(scroller.element.scrollLeft).toBe(100)
    expect(view.emitted('viewport-change')).toEqual([[{ zoom: 2, scrollLeft: 100 }]])

    const nestedRight = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })
    view.get('[data-kind="role"]').element.dispatchEvent(nestedRight)
    expect(nestedRight.defaultPrevented).toBe(false)
    expect(scroller.element.scrollLeft).toBe(100)

    scroller.element.scrollLeft = 155
    await scroller.trigger('scroll')
    expect(view.emitted('viewport-change')).toEqual([
      [{ zoom: 2, scrollLeft: 100 }],
      [{ zoom: 2, scrollLeft: 155 }],
    ])
  })

  it('keeps a true one-month band and provides a readable selection control even at maximum zoom', async () => {
    const short = {
      id: 'role:short',
      kind: 'role',
      roleId: 'short',
      title: 'Release engineer',
      studioName: 'Test studio',
      periodLabel: 'Feb 2020',
      start: first + 1,
      end: first + 2,
      lane: 0,
    } as const
    const source: TimelineModel = { start: first, end: first + 480, laneCount: 1, items: [short] }
    const { view } = renderTimeline({ zoom: timelineMaxZoom, scrollLeft: 0 }, 'short', source)
    await flushPromises()

    const band = view.get<HTMLElement>('.timeline-marker')
    const control = view.get('.timeline-entry')
    expect(band.element.tagName).toBe('SPAN')
    expect(band.attributes('aria-hidden')).toBe('true')
    expect(Number.parseFloat(band.element.style.getPropertyValue('--segment-width'))).toBeCloseTo(100 / 480)
    expect(control.element.tagName).toBe('BUTTON')
    expect(control.text()).toContain('Release engineer')
    expect(control.text()).toContain('Feb 2020')
    expect(control.attributes('aria-pressed')).toBe('true')
    await control.trigger('click')
    expect(view.emitted('select-role')).toEqual([['short']])
  })

  it('keeps a focused entry operable when resize moves it into the readable list', async () => {
    const { view, resize } = renderTimeline()
    await flushPromises()
    expect(view.find('.timeline-entries').exists()).toBe(false)
    const project = view.get<HTMLButtonElement>('button[data-kind="project"]')
    project.element.focus()
    resize(180)
    await flushPromises()
    const readable = view.get<HTMLButtonElement>('.timeline-entry[data-timeline-control="project:renderer:engineer"]')
    expect(readable.text()).toContain('Renderer project')
    expect(document.activeElement).toBe(readable.element)
  })

  it('omits the timeline when no authored period can be plotted', () => {
    const view = mount(CareerTimeline, {
      props: { model: { ...model, items: [], laneCount: 0 } },
    })
    expect(view.find('[role="region"]').exists()).toBe(false)
    expect(view.text()).toBe('')
  })
})
