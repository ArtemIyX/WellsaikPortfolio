import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import ActionButton from '../../src/ui/ActionButton.vue'
import BaseDialog from '../../src/ui/BaseDialog.vue'
import ErrorState from '../../src/ui/ErrorState.vue'
import MediaFigure from '../../src/ui/MediaFigure.vue'
import PageHeading from '../../src/ui/PageHeading.vue'
import Skeleton from '../../src/ui/Skeleton.vue'
import TextLink from '../../src/ui/TextLink.vue'

describe('visual system primitives', () => {
  it('preserves the busy button label and suppresses repeated activation', async () => {
    const wrapper = mount(ActionButton, { props: { busy: true }, slots: { default: 'Copy email' } })
    const button = wrapper.get('button')
    expect(button.text()).toBe('Copy email')
    expect(button.attributes('aria-busy')).toBe('true')
    expect(button.attributes('disabled')).toBeUndefined()
    await button.trigger('click')
    expect(wrapper.emitted('click')).toBeUndefined()

    await wrapper.setProps({ busy: false })
    await button.trigger('click')
    expect(wrapper.emitted('click')).toHaveLength(1)
  })

  it('renders actual headings and a safe native external link', () => {
    const heading = mount(PageHeading, { props: { title: 'Overview', headingId: 'page' } })
    expect(heading.get('h1').attributes()).toMatchObject({ id: 'page', tabindex: '-1' })
    expect(heading.text()).toBe('Overview')
    const link = mount(TextLink, { props: { href: 'https://example.test/', target: '_blank' }, slots: { default: 'Open' } })
    expect(link.get('a').attributes('rel')).toBe('noopener noreferrer')
  })

  it('announces one loading label and separates an error action from the alert', () => {
    const pending = mount(Skeleton, { props: { label: 'Loading project', layout: 'document' } })
    expect(pending.findAll('[role="status"]')).toHaveLength(1)
    expect(pending.get('[role="status"]').text()).toBe('Loading project')
    expect(pending.find('[aria-busy="true"] [aria-hidden="true"]').exists()).toBe(true)
    const error = mount(ErrorState, {
      props: { title: 'Project could not load' },
      slots: { default: '<button>Try again</button>' },
    })
    expect(error.get('[role="alert"]').text()).toBe('Project could not load')
    expect(error.get('button').text()).toBe('Try again')
  })

  it('shows image loading only until the native load event and responds to a new source', async () => {
    const media = mount(MediaFigure, { props: { src: '/first.webp', alt: 'First view', width: 900, height: 600 } })
    expect(media.find('[aria-busy="true"]').exists()).toBe(true)
    expect(media.get('img').attributes()).toMatchObject({ width: '900', height: '600', alt: 'First view' })
    await media.get('img').trigger('load')
    expect(media.find('[aria-busy="true"]').exists()).toBe(false)
    expect(media.find('figcaption').exists()).toBe(false)

    await media.setProps({ src: '/next.webp' })
    expect(media.find('[aria-busy="true"]').exists()).toBe(true)
    await media.get('img').trigger('error')
    expect(media.find('img').exists()).toBe(false)
    expect(media.get('[role="status"]').text()).toBe('Image could not load.')
  })

  it('uses the native modal and synchronizes the open model on dismissal', async () => {
    const host = mount(BaseDialog, { props: { title: 'Search', open: false, description: 'Find a project' } })
    const dialog = host.get<HTMLDialogElement>('dialog')
    const show = vi.fn<() => void>(() => {
      dialog.element.open = true
    })
    const close = vi.fn<() => void>(() => {
      dialog.element.open = false
    })
    Object.assign(dialog.element, { showModal: show, close })
    await host.setProps({ open: true })
    await nextTick()
    expect(show).toHaveBeenCalledOnce()
    expect(dialog.attributes('aria-labelledby')).toBe(host.get('h2').attributes('id'))
    await dialog.trigger('cancel')
    expect(host.emitted('update:open')).toEqual([[false]])
    await host.setProps({ open: false })
    expect(close).toHaveBeenCalledOnce()
  })
})
