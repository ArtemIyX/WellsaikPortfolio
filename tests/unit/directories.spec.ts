import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AssetRecord, Contacts, LinksDirectory, Profile } from '@/domain/content/schema'
import type { ClipboardWriter } from '@/lib/clipboard'
import ContactsPage from '@/views/ContactsPage.vue'
import LinksPage from '@/views/LinksPage.vue'

const supplied = vi.hoisted(() => ({
  catalog: {
    contacts: {} as Contacts,
    links: {} as LinksDirectory,
    profile: {} as Profile,
  },
  assets: new Map<string, AssetRecord['kind']>(),
}))

vi.mock('@/domain/content/catalog', () => ({
  catalog: supplied.catalog,
  assetRecord: (id: string) => supplied.assets.has(id) ? { kind: supplied.assets.get(id) } : undefined,
  assetUrl: (id: string) => supplied.assets.has(id) ? '/portfolio-engine/media/' + id : undefined,
}))

const email = 'hello+portfolio@example.com'
const documentId = 'profile/cv.pdf'
let savedClipboard: PropertyDescriptor | undefined

function useClipboard(writer: ClipboardWriter) {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: writer })
}

beforeEach(() => {
  supplied.catalog.contacts = { schemaVersion: 1 }
  supplied.catalog.links = { schemaVersion: 1, groups: [] }
  supplied.catalog.profile = {
    schemaVersion: 1,
    name: 'Directory test',
    title: 'Engineer',
    biography: 'Fixture content.',
    featuredProjectIds: [],
  }
  supplied.assets.clear()
  savedClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
})

afterEach(() => {
  if (savedClipboard) Object.defineProperty(navigator, 'clipboard', savedClipboard)
  else Reflect.deleteProperty(navigator, 'clipboard')
  document.getSelection()?.removeAllRanges()
})

describe('Links directory', () => {
  it('orders authored groups and omits groups without links', () => {
    supplied.catalog.links = {
      schemaVersion: 1,
      intro: 'Online directory.',
      groups: [
        { id: 'publications', title: 'Publications', order: 20, links: [{ label: 'Articles', url: 'https://example.com/articles' }] },
        { id: 'empty', title: 'Empty group', order: 0, links: [] },
        { id: 'community', title: 'Community', order: 10, links: [{ label: 'Group profile', url: 'https://example.com/group', description: 'Community profile.' }] },
      ],
    }

    const wrapper = mount(LinksPage)
    expect(wrapper.get('h1').text()).toBe('Links')
    expect(wrapper.findAll('h2').map((heading) => heading.text())).toEqual(['Community', 'Publications'])
    expect(wrapper.get('a').attributes('href')).toBe('https://example.com/group')
    expect(wrapper.text()).toContain('Community profile.')
    expect(supplied.catalog.links.groups[0]?.id).toBe('publications')
    wrapper.unmount()
  })

  it('reports an empty directory without blank sections', () => {
    const wrapper = mount(LinksPage)
    expect(wrapper.text()).toContain('No links are listed.')
    expect(wrapper.find('h2').exists()).toBe(false)
    expect(wrapper.find('a').exists()).toBe(false)
    wrapper.unmount()
  })
})

describe('Contacts directory', () => {
  it('uses native contact and PDF links, preserving authored dates and labels', () => {
    supplied.catalog.contacts = {
      schemaVersion: 1,
      email,
      availability: { label: 'Open to inquiries', detail: 'Professional inquiries only.', updatedOn: '2026-05-21' },
      professionalLinks: [{ label: 'Professional profile', url: 'https://example.com/profile' }],
      cv: { assetId: documentId, label: 'Curriculum vitae', updatedOn: '2026-04-15' },
    }
    supplied.catalog.profile.location = 'Riga'
    supplied.catalog.profile.timezone = 'Europe/Riga'
    supplied.assets.set(documentId, 'pdf')

    const wrapper = mount(ContactsPage)
    expect(wrapper.get('a[href^="mailto:"]').attributes('href')).toBe('mailto:hello%2Bportfolio@example.com')
    expect(wrapper.get('a[href="https://example.com/profile"]').text()).toBe('Professional profile')
    expect(wrapper.get('a[download]').attributes('href')).toBe('/portfolio-engine/media/profile/cv.pdf')
    expect(wrapper.get('a[target="_blank"]').attributes('rel')).toBe('noopener noreferrer')
    expect(wrapper.get('a[target="_blank"]').text()).toBe('Open CV')
    expect(wrapper.findAll('time').map((time) => time.attributes('datetime'))).toEqual(['2026-05-21', '2026-04-15'])
    expect(wrapper.text()).toContain('Riga · Europe/Riga')
    wrapper.unmount()
  })

  it('announces success only after the clipboard write settles', async () => {
    supplied.catalog.contacts.email = email
    let finish: () => void = () => undefined
    const writer = vi.fn<ClipboardWriter['writeText']>(() => new Promise((resolve) => {
      finish = resolve
    }))
    useClipboard({ writeText: writer })

    const wrapper = mount(ContactsPage)
    await wrapper.get('button').trigger('click')
    expect(writer).toHaveBeenCalledWith(email)
    expect(wrapper.get('button').attributes('aria-busy')).toBe('true')
    expect(wrapper.get('[role="status"]').text()).toBe('')

    finish()
    await flushPromises()
    expect(wrapper.get('button').attributes('aria-busy')).toBeUndefined()
    expect(wrapper.get('[role="status"]').text()).toBe('Email copied.')
    wrapper.unmount()
  })

  it('selects the address for manual copying when clipboard permission is denied', async () => {
    supplied.catalog.contacts.email = email
    const writer = vi.fn<ClipboardWriter['writeText']>()
      .mockRejectedValue(new DOMException('Denied', 'NotAllowedError'))
    useClipboard({ writeText: writer })

    const wrapper = mount(ContactsPage, { attachTo: document.body })
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="status"]').text()).toBe(
      'Clipboard access unavailable. Copy the selected address manually.',
    )
    expect(document.getSelection()?.toString()).toBe(email)
    wrapper.unmount()
  })

  it('omits unavailable contact actions and rejects a CV reference of the wrong kind', () => {
    supplied.catalog.contacts.cv = { assetId: documentId, label: 'CV' }
    supplied.assets.set(documentId, 'image')

    const wrapper = mount(ContactsPage)
    expect(wrapper.text()).toContain('No professional contact channels are listed.')
    expect(wrapper.find('a').exists()).toBe(false)
    expect(wrapper.find('button').exists()).toBe(false)
    expect(wrapper.find('time').exists()).toBe(false)
    wrapper.unmount()
  })
})
