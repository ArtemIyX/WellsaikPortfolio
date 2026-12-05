// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { ProjectSummary } from '../../src/domain/content/catalog-types'
import type { EmploymentRole, Studio, Technology } from '../../src/domain/content/schema'
import {
  buildCareerEntries,
  buildCareerStudios,
  chronologicalRoles,
  formatCareerPeriod,
} from '../../src/features/career/careerModel'

const year = (value: string) => ({ precision: 'year', value }) as const
const month = (value: string) => ({ precision: 'month', value }) as const
const ended = (date: ReturnType<typeof year> | ReturnType<typeof month>) =>
  ({ kind: 'ended', date }) as const
const ongoing = { kind: 'ongoing' } as const

describe('career dates', () => {
  it('preserves the authored date precision and collapses identical dates', () => {
    expect(formatCareerPeriod({ start: year('2024'), end: ended(year('2025')) })).toBe('2024 to 2025')
    expect(formatCareerPeriod({ start: month('2024-03'), end: ended(month('2024-03')) })).toBe('Mar 2024')
    expect(formatCareerPeriod({ start: year('2024'), end: ended(month('2024-03')) })).toBe('2024 to Mar 2024')
    expect(formatCareerPeriod({ start: month('2024-11'), end: ended(year('2024')) })).toBe('Nov 2024 to 2024')
  })

  it('keeps partially dated and ongoing roles without inventing their missing endpoints', () => {
    const start = month('2024-11')
    expect(formatCareerPeriod({ start, end: ongoing })).toBe('Nov 2024 to Present')
    expect(formatCareerPeriod({ start, end: { kind: 'ended' } })).toBe('Started Nov 2024')
    expect(formatCareerPeriod({ end: ended(year('2025')) })).toBe('Ended 2025')
    expect(formatCareerPeriod({ end: ongoing })).toBe('Present')
    expect(formatCareerPeriod(undefined)).toBeUndefined()
  })
})

describe('career catalog', () => {
  function studio(id: string, roleIds: string[]): Studio {
    return { schemaVersion: 1, id, name: id + ' fixture', disclosure: 'public', roleIds }
  }

  function role(
    id: string,
    studioId: string,
    fields: Partial<EmploymentRole> = {},
  ): EmploymentRole {
    return {
      schemaVersion: 1,
      id,
      studioId,
      title: id + ' fixture',
      disclosure: 'public',
      ...fields,
    }
  }

  function project(id: string, fields: Partial<ProjectSummary> = {}): ProjectSummary {
    return {
      id,
      title: id + ' fixture',
      summary: 'Test fixture',
      kind: 'commercial-game',
      disclosure: 'public',
      categoryIds: ['projects'],
      technologyIds: [],
      tags: [],
      related: [],
      roleIds: [],
      ...fields,
    }
  }

  const cpp: Technology = { id: 'cpp', label: 'C++', kind: 'language' }

  it('orders studios and roles by known starts and joins explicit projects and technology', () => {
    const content = {
      studios: [
        studio('undated-z', ['no-date-z']),
        studio('studio-new', ['newer']),
        studio('studio-old', ['unknown', 'older', 'earliest']),
        studio('undated-a', ['no-date-a']),
      ],
      roles: [
        role('older', 'studio-old', {
          period: { start: month('2020-07'), end: ended(year('2022')) },
          technologyIds: ['cpp'],
          projectIds: ['typed', 'explicit'],
        }),
        role('earliest', 'studio-old', {
          period: { start: month('2020-02'), end: ended(month('2020-09')) },
        }),
        role('unknown', 'studio-old'),
        role('no-date-z', 'undated-z'),
        role('no-date-a', 'undated-a'),
        role('newer', 'studio-new', { period: { start: year('2023'), end: ongoing } }),
      ],
      projects: [
        project('typed', { roleIds: ['older'] }),
        project('explicit', { roleIds: ['older'] }),
      ],
      technologies: [cpp],
    }
    const studios = buildCareerStudios(content)
    expect(studios.map(({ studio }) => studio.id)).toEqual([
      'studio-new', 'studio-old', 'undated-a', 'undated-z',
    ])
    const olderStudio = studios[1]
    if (!olderStudio) throw new Error('Expected the older studio fixture.')
    expect(olderStudio.roles.map(({ role }) => role.id)).toEqual(['older', 'earliest', 'unknown'])
    expect(chronologicalRoles(olderStudio.roles).map(({ role }) => role.id)).toEqual([
      'earliest', 'older', 'unknown',
    ])
    expect(olderStudio.roles[0]?.projects.map(({ id }) => id)).toEqual(['explicit', 'typed'])
    expect(olderStudio.roles[0]?.technologies).toEqual([cpp])
  })

  it('orders overlapping roles across studios and keeps projects and their dates with each matching role', () => {
    const ownPeriod = { start: month('2021-06'), end: ended(month('2021-08')) }
    const model = buildCareerEntries({
      studios: [studio('first', ['alpha', 'latest']), studio('second', ['beta'])],
      roles: [
        role('alpha', 'first', { period: { start: year('2020'), end: ended(year('2022')) } }),
        role('latest', 'first', { period: { start: year('2022'), end: ongoing } }),
        role('beta', 'second', { period: { start: year('2021'), end: ended(year('2023')) } }),
      ],
      projects: [
        project('linked', { period: ownPeriod, roleIds: ['beta', 'alpha'] }),
        project('personal', { kind: 'independent-game', period: ownPeriod, roleIds: ['alpha'] }),
        project('no-role', { period: ownPeriod }),
        project('no-project-dates', { roleIds: ['alpha'] }),
      ],
      technologies: [],
    })
    expect(model.datedRoles.map(({ studio, entry }) => [studio.id, entry.role.id, entry.periodLabel])).toEqual([
      ['first', 'latest', '2022 to Present'],
      ['second', 'beta', '2021 to 2023'],
      ['first', 'alpha', '2020 to 2022'],
    ])
    expect(model.datedRoles[1]?.entry.projects).toMatchObject([{ id: 'linked', period: ownPeriod }])
    const alpha = model.datedRoles[2]?.entry.projects
    expect(alpha?.map(({ id }) => id)).toEqual(['linked', 'no-project-dates', 'personal'])
    expect(formatCareerPeriod(alpha?.[0]?.period)).toBe('Jun 2021 to Aug 2021')
    expect(formatCareerPeriod(alpha?.[1]?.period)).toBeUndefined()
  })

  it('separates fully undated roles and studios without roles while retaining partial dates', () => {
    const model = buildCareerEntries({
      studios: [
        studio('studio', ['unknown', 'started', 'ended', 'ongoing']),
        studio('no-roles', []),
      ],
      roles: [
        role('unknown', 'studio'),
        role('started', 'studio', { period: { start: year('2024'), end: { kind: 'ended' } } }),
        role('ended', 'studio', { period: { end: ended(year('2025')) } }),
        role('ongoing', 'studio', { period: { end: ongoing } }),
      ],
      projects: [],
      technologies: [],
    })
    expect(model.datedRoles.map(({ entry: { role, periodLabel } }) => [role.id, periodLabel])).toEqual([
      ['ongoing', 'Present'], ['ended', 'Ended 2025'], ['started', 'Started 2024'],
    ])
    expect(model.undatedRoles.map(({ entry }) => entry.role.id)).toEqual(['unknown'])
    expect(model.studiosWithoutRoles.map(({ id }) => id)).toEqual(['no-roles'])
  })
})
