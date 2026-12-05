import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AssetRecord, Contacts, LinksDirectory, Profile } from '@/domain/content/schema'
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
    expect(wrapper.get('h1').text()).toBe('Around the web')
    expect(wrapper.findAll('h2').map((heading) => heading.text())).toEqual(['Community', 'Publications'])
    expect(wrapper.get('a').attributes('href')).toBe('https://example.com/group')
    expect(wrapper.text()).toContain('Community profile.')
    expect(supplied.catalog.links.groups[0]?.id).toBe('publications')
    wrapper.unmount()
  })

  it('chooses a brand by URL even when the visible label uses different wording', () => {
    supplied.catalog.links = {
      schemaVersion: 1,
      groups: [{
        id: 'profiles',
        title: 'Profiles',
        order: 0,
        links: [
          { label: 'My repositories', url: 'https://github.com/account' },
          { label: 'Other profile', url: 'https://github.com.example.com/account' },
        ],
      }],
    }

    const wrapper = mount(LinksPage)
    expect(wrapper.findAll('.platform-mark').map((icon) => icon.attributes('data-platform'))).toEqual([
      'github',
      'generic',
    ])
    expect(wrapper.findAll('a').map((link) => link.text())).toEqual(['My repositories', 'Other profile'])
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
    expect(wrapper.get('h1').text()).toBe('Directory test')
    expect(wrapper.get('.contacts-identity p').text()).toBe('Engineer')
    const cv = wrapper.get('a[target="_blank"]')
    expect(cv.attributes('href')).toBe('/portfolio-engine/media/profile/cv.pdf')
    expect(cv.attributes('rel')).toBe('noopener noreferrer')
    expect(cv.attributes('title')).toBe('Curriculum vitae')
    expect(cv.text()).toContain('Open CV')
    expect(wrapper.findAll('a[href$=".pdf"]')).toHaveLength(1)
    expect(wrapper.find('a[download]').exists()).toBe(false)
    expect(wrapper.findAll('time').map((time) => time.attributes('datetime'))).toEqual(['2026-05-21', '2026-04-15'])
    expect(wrapper.text()).toContain('Riga · Europe/Riga')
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
